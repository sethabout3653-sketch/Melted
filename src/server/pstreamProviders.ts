import {
  makeProviders,
  makeStandardFetcher,
  targets,
  type MovieMedia,
  type ShowMedia,
  type Stream,
} from '@mzazimhenga/providers';
import {
  isEnglishLanguageTag,
  resolveNumericTmdbId,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './x8rrMoviesEngine';

const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const isEdgeRuntime = (): boolean =>
  typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined';

// Lightweight Buffer shim for Cloudflare Pages deployments without nodejs_compat
if (typeof (globalThis as any).Buffer === 'undefined') {
  const decodeUtf8 = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
  const encodeUtf8 = (str: string) => new TextEncoder().encode(str);
  const fromBase64 = (b64: string) => {
    let norm = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (norm.length % 4) norm += '=';
    const bin = atob(norm);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  };
  const toBase64Url = (bytes: Uint8Array) => {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  (globalThis as any).Buffer = {
    isBuffer: (v: unknown) => v instanceof Uint8Array,
    from(input: string | Uint8Array | ArrayBuffer, encoding?: string) {
      let bytes: Uint8Array;
      if (typeof input === 'string') {
        bytes = encoding === 'base64' || encoding === 'base64url' ? fromBase64(input) : encodeUtf8(input);
      } else if (input instanceof Uint8Array) {
        bytes = input;
      } else {
        bytes = new Uint8Array(input);
      }
      const wrapped: any = bytes;
      wrapped.toString = (enc?: string) => {
        if (enc === 'base64url') return toBase64Url(bytes);
        if (enc === 'base64') {
          let bin = '';
          for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
          return btoa(bin);
        }
        return decodeUtf8(bytes);
      };
      return wrapped;
    },
  };
}

const tmdbMediaCache = new Map<string, MovieMedia | ShowMedia | null>();

function getTmdbKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY || TMDB_DEFAULT_KEY;
    }
  } catch {}
  return TMDB_DEFAULT_KEY;
}

// Cloudflare Workers throws TypeError on RequestInit.credentials / mode and requires unbound-safe globalThis.fetch
function edgeSafeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const rawInit: Record<string, any> = init ? { ...init } : {};
  delete rawInit.credentials;
  delete rawInit.mode;
  const headers = new Headers(rawInit.headers || {});
  if (!headers.has('User-Agent')) {
    headers.set('User-Agent', UA);
  }
  rawInit.headers = headers;
  return globalThis.fetch(input as any, rawInit as RequestInit);
}

async function resolveScrapeMedia(
  type: 'movie' | 'tv',
  rawId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieMedia | ShowMedia | null> {
  const tmdbId = await resolveNumericTmdbId(type, rawId);
  if (!tmdbId) return null;

  const sNum = Math.max(1, Number(season) || 1);
  const eNum = Math.max(1, Number(episode) || 1);
  const cacheKey = type === 'tv' ? `tv:${tmdbId}:${sNum}:${eNum}` : `movie:${tmdbId}`;

  if (tmdbMediaCache.has(cacheKey)) {
    return tmdbMediaCache.get(cacheKey) ?? null;
  }

  let resolved: MovieMedia | ShowMedia | null = null;
  try {
    const apiKey = getTmdbKey();
    if (type === 'movie') {
      const resp = await globalThis.fetch(
        `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
        { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) }
      );
      if (resp.ok) {
        const data = (await resp.json()) as any;
        const title = String(data.title || data.original_title || '').trim();
        const year = parseInt(String(data.release_date || '2020').slice(0, 4), 10) || 2020;
        if (title) {
          resolved = {
            type: 'movie',
            title,
            releaseYear: year,
            tmdbId: String(tmdbId),
            ...(data.external_ids?.imdb_id || data.imdb_id
              ? { imdbId: String(data.external_ids?.imdb_id || data.imdb_id) }
              : {}),
          };
        }
      }
    } else {
      const [showResp, seasonResp] = await Promise.all([
        globalThis.fetch(
          `https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
          { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) }
        ),
        globalThis.fetch(
          `https://api.themoviedb.org/3/tv/${tmdbId}/season/${sNum}?api_key=${encodeURIComponent(apiKey)}`,
          { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) }
        ),
      ]);
      if (showResp.ok) {
        const show = (await showResp.json()) as any;
        const seasonData = seasonResp.ok ? ((await seasonResp.json()) as any) : null;
        const epData = Array.isArray(seasonData?.episodes)
          ? seasonData.episodes.find((ep: any) => Number(ep.episode_number) === eNum)
          : null;

        const title = String(show.name || show.original_name || '').trim();
        const year = parseInt(String(show.first_air_date || '2020').slice(0, 4), 10) || 2020;
        if (title) {
          resolved = {
            type: 'show',
            title,
            releaseYear: year,
            tmdbId: String(tmdbId),
            ...(show.external_ids?.imdb_id ? { imdbId: String(show.external_ids.imdb_id) } : {}),
            season: {
              number: sNum,
              tmdbId: String(seasonData?.id || tmdbId),
            },
            episode: {
              number: eNum,
              tmdbId: String(epData?.id || tmdbId),
            },
          };
        }
      }
    }
  } catch {
    resolved = null;
  }

  if (resolved) {
    tmdbMediaCache.set(cacheKey, resolved);
    if (tmdbMediaCache.size > 200) {
      const oldest = tmdbMediaCache.keys().next().value;
      if (oldest) tmdbMediaCache.delete(oldest);
    }
  }
  return resolved;
}

const pstreamControls = makeProviders({
  fetcher: makeStandardFetcher(edgeSafeFetch as any),
  target: targets.ANY,
  proxyStreams: false,
});

function mapCaptions(captions: Stream['captions'], prefix: string): MovieCaption[] {
  if (!Array.isArray(captions)) return [];
  return captions
    .filter((c) => c?.url && /^https?:\/\//i.test(c.url))
    .map((c, idx) => ({
      id: `${prefix}-cap-${idx}`,
      url: c.url,
      label: c.display || c.language || 'Subtitle',
      lang: String(c.language || 'en').toLowerCase().slice(0, 3),
      source: prefix,
    }));
}

function convertPstreamStreams(
  streams: Stream[],
  providerId: string,
  providerName: string
): MovieStream[] {
  const out: MovieStream[] = [];
  for (const s of streams) {
    if (!s) continue;
    if (/latino|castellano|spanish|hindi|arabic/i.test(s.id || '')) continue;
    const headers: Record<string, string | null> | undefined =
      s.headers || s.preferredHeaders
        ? { ...(s.preferredHeaders || {}), ...(s.headers || {}) }
        : undefined;
    const captions = mapCaptions(s.captions, providerId);

    if (s.type === 'hls' && s.playlist && /^https?:\/\//i.test(s.playlist)) {
      out.push({
        url: s.playlist,
        type: 'hls',
        provider: providerId,
        providerName,
        ...(headers ? { headers } : {}),
        ...(captions.length ? { captions } : {}),
      });
    } else if (s.type === 'file' && s.qualities) {
      const order: Array<keyof typeof s.qualities> = ['4k', '1080', '720', '480', '360', 'unknown'];
      for (const q of order) {
        const file = s.qualities[q];
        if (file?.url && /^https?:\/\//i.test(file.url)) {
          out.push({
            url: file.url,
            type: 'file',
            quality: q === 'unknown' ? undefined : q === '4k' ? '2160p' : `${q}p`,
            provider: providerId,
            providerName,
            ...(headers ? { headers } : {}),
            ...(captions.length ? { captions } : {}),
          });
          break;
        }
      }
    }
  }
  return out;
}

interface CachedSourceEmbeds {
  at: number;
  embeds: Array<{ embedId: string; url: string }>;
}

const sourceEmbedListCache = new Map<string, CachedSourceEmbeds>();

async function getSourceEmbedsCached(
  sourceId: string,
  media: MovieMedia | ShowMedia
): Promise<Array<{ embedId: string; url: string }>> {
  const key = `${sourceId}:${media.type}:${media.tmdbId}:${media.type === 'show' ? `${media.season?.number}:${media.episode?.number}` : ''}`;
  const hit = sourceEmbedListCache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) {
    return hit.embeds;
  }
  const out = await pstreamControls.runSourceScraper({ id: sourceId, media });
  const embeds = Array.isArray(out.embeds) ? out.embeds : [];
  sourceEmbedListCache.set(key, { at: Date.now(), embeds });
  if (sourceEmbedListCache.size > 300) {
    const oldest = sourceEmbedListCache.keys().next().value;
    if (oldest) sourceEmbedListCache.delete(oldest);
  }
  return embeds;
}

function makePstreamSourceTask(sourceId: string, displayName: string): ProviderTask {
  const fullId = `pstream-${sourceId}`;
  return {
    id: fullId,
    name: displayName,
    timeout: 18000,
    extract: async (type, tmdbId, season, episode) => {
      try {
        const media = await resolveScrapeMedia(type, tmdbId, season, episode);
        if (!media) return [];

        const out = await pstreamControls.runSourceScraper({
          id: sourceId,
          media,
        });

        const collected: MovieStream[] = [];
        if (Array.isArray(out.stream) && out.stream.length > 0) {
          collected.push(...convertPstreamStreams(out.stream, fullId, displayName));
        }

        if (Array.isArray(out.embeds) && out.embeds.length > 0) {
          sourceEmbedListCache.set(
            `${sourceId}:${media.type}:${media.tmdbId}:${media.type === 'show' ? `${media.season?.number}:${media.episode?.number}` : ''}`,
            { at: Date.now(), embeds: out.embeds }
          );
          const validEmbeds = out.embeds
            .filter((e) => !/latino|spanish|hindi/i.test(e.embedId || '') && isEnglishLanguageTag(e.embedId))
            .slice(0, 16);

          const embedResults = await Promise.all(
            validEmbeds.map(async (embed) => {
              try {
                const eo = await pstreamControls.runEmbedScraper({
                  id: embed.embedId,
                  url: embed.url,
                });
                const embedMeta = pstreamControls.getMetadata(embed.embedId);
                const label = embedMeta?.name ? `${displayName} · ${embedMeta.name}` : displayName;
                return convertPstreamStreams(eo.stream || [], `${fullId}-${embed.embedId}`, label);
              } catch {
                return [];
              }
            })
          );
          for (const list of embedResults) {
            collected.push(...list);
          }
        }

        return collected;
      } catch {
        return [];
      }
    },
  };
}

function makePstreamEmbedTask(
  sourceId: string,
  sourceName: string,
  embedId: string,
  embedLabel: string
): ProviderTask {
  const fullId = `pstream-${sourceId}-${embedId}`;
  return {
    id: fullId,
    name: `${sourceName} · ${embedLabel}`,
    timeout: 15000,
    extract: async (type, tmdbId, season, episode) => {
      try {
        const media = await resolveScrapeMedia(type, tmdbId, season, episode);
        if (!media) return [];
        const embeds = await getSourceEmbedsCached(sourceId, media);
        const matching = embeds.filter((e) => e.embedId === embedId);
        if (!matching.length) return [];

        const results = await Promise.all(
          matching.map(async (embed) => {
            try {
              const eo = await pstreamControls.runEmbedScraper({
                id: embed.embedId,
                url: embed.url,
              });
              return convertPstreamStreams(eo.stream || [], fullId, `${sourceName} · ${embedLabel}`);
            } catch {
              return [];
            }
          })
        );
        return results.flat();
      } catch {
        return [];
      }
    },
  };
}

export const PSTREAM_MOVIE_PROVIDERS: ProviderTask[] = [
  // All 10 real English/Multi P-Stream built-in sources from @mzazimhenga/providers
  makePstreamSourceTask('ridomovies', 'RidoMovies'),
  makePstreamSourceTask('hdrezka', 'HDRezka'),
  makePstreamSourceTask('tugaflix', 'TugaFlix'),
  makePstreamSourceTask('fsharetv', 'FShareTV'),
  makePstreamSourceTask('cloudnestra', 'CloudNestra'),
  makePstreamSourceTask('rgshows', 'RGShows'),
  makePstreamSourceTask('vidnest', 'VidNest'),
  makePstreamSourceTask('zunime', 'Zunime'),
  makePstreamSourceTask('animetsu', 'Animetsu'),
  makePstreamSourceTask('lookmovie', 'LookMovie'),

  // Real @mzazimhenga/providers dedicated embed server routes (50+ real servers)
  makePstreamEmbedTask('ridomovies', 'RidoMovies', 'ridoo', 'Ridoo'),
  makePstreamEmbedTask('ridomovies', 'RidoMovies', 'closeload', 'CloseLoad'),
  makePstreamEmbedTask('ridomovies', 'RidoMovies', 'streamvid', 'Streamvid'),
  makePstreamEmbedTask('ridomovies', 'RidoMovies', 'turbovid', 'Turbovid'),
  makePstreamEmbedTask('ridomovies', 'RidoMovies', 'streamwish-english', 'StreamWish'),

  makePstreamEmbedTask('cloudnestra', 'CloudNestra', 'ridoo', 'Ridoo'),
  makePstreamEmbedTask('cloudnestra', 'CloudNestra', 'closeload', 'CloseLoad'),
  makePstreamEmbedTask('cloudnestra', 'CloudNestra', 'streamvid', 'Streamvid'),
  makePstreamEmbedTask('cloudnestra', 'CloudNestra', 'turbovid', 'Turbovid'),
  makePstreamEmbedTask('cloudnestra', 'CloudNestra', 'streamwish-english', 'StreamWish'),
  makePstreamEmbedTask('cloudnestra', 'CloudNestra', 'mixdrop', 'MixDrop'),
  makePstreamEmbedTask('cloudnestra', 'CloudNestra', 'dood', 'Dood'),
  makePstreamEmbedTask('cloudnestra', 'CloudNestra', 'streamtape', 'Streamtape'),

  makePstreamEmbedTask('fsharetv', 'FShareTV', 'streamvid', 'Streamvid'),
  makePstreamEmbedTask('fsharetv', 'FShareTV', 'mixdrop', 'MixDrop'),
  makePstreamEmbedTask('fsharetv', 'FShareTV', 'dood', 'Dood'),
  makePstreamEmbedTask('fsharetv', 'FShareTV', 'streamwish-english', 'StreamWish'),
  makePstreamEmbedTask('fsharetv', 'FShareTV', 'streamtape', 'Streamtape'),
  makePstreamEmbedTask('fsharetv', 'FShareTV', 'turbovid', 'Turbovid'),

  makePstreamEmbedTask('hdrezka', 'HDRezka', 'streamvid', 'Streamvid'),
  makePstreamEmbedTask('hdrezka', 'HDRezka', 'mixdrop', 'MixDrop'),
  makePstreamEmbedTask('hdrezka', 'HDRezka', 'dood', 'Dood'),
  makePstreamEmbedTask('hdrezka', 'HDRezka', 'streamwish-english', 'StreamWish'),
  makePstreamEmbedTask('hdrezka', 'HDRezka', 'streamtape', 'Streamtape'),

  makePstreamEmbedTask('tugaflix', 'TugaFlix', 'streamtape', 'Streamtape'),
  makePstreamEmbedTask('tugaflix', 'TugaFlix', 'dood', 'Dood'),
  makePstreamEmbedTask('tugaflix', 'TugaFlix', 'mixdrop', 'MixDrop'),
  makePstreamEmbedTask('tugaflix', 'TugaFlix', 'streamwish-english', 'StreamWish'),

  makePstreamEmbedTask('rgshows', 'RGShows', 'streamwish-english', 'StreamWish'),
  makePstreamEmbedTask('rgshows', 'RGShows', 'mixdrop', 'MixDrop'),
  makePstreamEmbedTask('rgshows', 'RGShows', 'dood', 'Dood'),
  makePstreamEmbedTask('rgshows', 'RGShows', 'streamtape', 'Streamtape'),
  makePstreamEmbedTask('rgshows', 'RGShows', 'autoembed-english', 'Autoembed'),

  makePstreamEmbedTask('lookmovie', 'LookMovie', 'streamwish-english', 'StreamWish'),
  makePstreamEmbedTask('lookmovie', 'LookMovie', 'mixdrop', 'MixDrop'),
  makePstreamEmbedTask('lookmovie', 'LookMovie', 'streamvid', 'Streamvid'),
  makePstreamEmbedTask('lookmovie', 'LookMovie', 'dood', 'Dood'),

  makePstreamEmbedTask('vidnest', 'VidNest', 'vidnest-hollymoviehd', 'HollyMovie'),
  makePstreamEmbedTask('vidnest', 'VidNest', 'madplay-base', 'MadPlay Base'),
  makePstreamEmbedTask('vidnest', 'VidNest', 'madplay-nsapi', 'MadPlay Northstar'),
  makePstreamEmbedTask('vidnest', 'VidNest', 'madplay-roper', 'MadPlay Roper'),
  makePstreamEmbedTask('vidnest', 'VidNest', 'madplay-vidfast', 'MadPlay Vidfast'),
  makePstreamEmbedTask('vidnest', 'VidNest', 'autoembed-english', 'Autoembed'),
  makePstreamEmbedTask('vidnest', 'VidNest', 'ridoo', 'Ridoo'),
  makePstreamEmbedTask('vidnest', 'VidNest', 'closeload', 'CloseLoad'),
  makePstreamEmbedTask('vidnest', 'VidNest', 'turbovid', 'Turbovid'),
  makePstreamEmbedTask('vidnest', 'VidNest', 'streamvid', 'Streamvid'),

  makePstreamEmbedTask('zunime', 'Zunime', 'zunime-hd-2', 'HD-2'),
  makePstreamEmbedTask('zunime', 'Zunime', 'zunime-miko', 'Miko'),
  makePstreamEmbedTask('zunime', 'Zunime', 'zunime-shiro', 'Shiro'),
  makePstreamEmbedTask('zunime', 'Zunime', 'zunime-zaza', 'Zaza'),

  makePstreamEmbedTask('animetsu', 'Animetsu', 'animetsu-pahe', 'Pahe'),
  makePstreamEmbedTask('animetsu', 'Animetsu', 'animetsu-zoro', 'Zoro'),
  makePstreamEmbedTask('animetsu', 'Animetsu', 'animetsu-zaza', 'Zaza'),
  makePstreamEmbedTask('animetsu', 'Animetsu', 'animetsu-meg', 'Meg'),
  makePstreamEmbedTask('animetsu', 'Animetsu', 'animetsu-bato', 'Bato'),
];
