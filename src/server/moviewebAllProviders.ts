// All @movie-web/providers sources registered the documented way
// (makeProviders + runAll per source) as individual provider tasks. Each
// source is searched as its own Cloudflare-safe job (separate invocation)
// with a hard fetcher timeout; dead upstream sites simply return [].
import {
  makeProviders,
  makeStandardFetcher,
  targets,
  type MovieMedia,
  type ShowMedia,
  type ScrapeMedia,
  type Stream,
} from '@movie-web/providers';
import {
  resolveNumericTmdbId,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './providers';

const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';

function getTmdbKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY || TMDB_DEFAULT_KEY;
    }
  } catch {}
  return TMDB_DEFAULT_KEY;
}

const mediaCache = new Map<string, { at: number; media: ScrapeMedia | null }>();

async function resolveScrapeMedia(
  type: 'movie' | 'tv',
  rawId: string,
  season?: number | string,
  episode?: number | string
): Promise<ScrapeMedia | null> {
  const tmdbId = await resolveNumericTmdbId(type, rawId);
  if (!tmdbId) return null;

  const sNum = Math.max(1, Number(season) || 1);
  const eNum = Math.max(1, Number(episode) || 1);
  const cacheKey = `${type}:${tmdbId}:${type === 'tv' ? `${sNum}:${eNum}` : ''}`;
  const hit = mediaCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 3600_000) return hit.media;

  const apiKey = getTmdbKey();
  try {
    if (type === 'movie') {
      const r = await fetch(
        `https://api.themoviedb.org/3/movie/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (!r.ok) return null;
      const d = (await r.json()) as any;
      const media: MovieMedia = {
        type: 'movie',
        title: String(d.title || d.original_title || `Movie ${tmdbId}`),
        releaseYear: Number(String(d.release_date || '2024').slice(0, 4)) || 2024,
        tmdbId: String(tmdbId),
        ...(d.external_ids?.imdb_id || d.imdb_id ? { imdbId: String(d.external_ids?.imdb_id || d.imdb_id) } : {}),
      };
      mediaCache.set(cacheKey, { at: Date.now(), media });
      return media;
    }

    const [showRes, seasonRes] = await Promise.all([
      fetch(
        `https://api.themoviedb.org/3/tv/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
        { signal: AbortSignal.timeout(7000) }
      ),
      fetch(
        `https://api.themoviedb.org/3/tv/${encodeURIComponent(tmdbId)}/season/${sNum}?api_key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(7000) }
      ),
    ]);
    if (!showRes.ok) return null;
    const show = (await showRes.json()) as any;
    const seasonData = seasonRes.ok ? ((await seasonRes.json()) as any) : null;
    const epObj = Array.isArray(seasonData?.episodes)
      ? seasonData.episodes.find((ep: any) => Number(ep.episode_number) === eNum)
      : null;

    const media: ShowMedia = {
      type: 'show',
      title: String(show.name || show.original_name || `Show ${tmdbId}`),
      releaseYear: Number(String(show.first_air_date || '2024').slice(0, 4)) || 2024,
      tmdbId: String(tmdbId),
      ...(show.external_ids?.imdb_id ? { imdbId: String(show.external_ids.imdb_id) } : {}),
      season: {
        number: sNum,
        tmdbId: String(seasonData?.id || tmdbId),
        ...(seasonData?.name ? { title: String(seasonData.name) } : {}),
      },
      episode: {
        number: eNum,
        tmdbId: String(epObj?.id || tmdbId),
      },
    };
    mediaCache.set(cacheKey, { at: Date.now(), media });
    return media;
  } catch {
    return null;
  }
}

function convertStream(stream: Stream, providerId: string, providerName: string): MovieStream[] {
  const baseHeaders: Record<string, string | null> = {
    ...(stream.preferredHeaders || {}),
    ...(stream.headers || {}),
  };

  const captions: MovieCaption[] = (stream.captions || [])
    .filter((c) => c?.url && /^https?:\/\//i.test(c.url))
    .map((c, idx) => ({
      id: c.id || `${providerId}-cap-${idx}`,
      url: c.url,
      label: c.language || 'Caption',
      lang: (c.language || 'en').toLowerCase().slice(0, 3),
      source: providerId,
    }));

  const out: MovieStream[] = [];
  if (stream.type === 'hls' && stream.playlist) {
    out.push({
      url: stream.playlist,
      type: 'hls',
      provider: providerId,
      providerName,
      ...(Object.keys(baseHeaders).length ? { headers: baseHeaders } : {}),
      ...(captions.length ? { captions } : {}),
    });
  } else if (stream.type === 'file' && stream.qualities) {
    const order = ['4k', '1080', '720', '480', '360', 'unknown'] as const;
    for (const q of order) {
      const f = stream.qualities[q];
      if (!f?.url) continue;
      out.push({
        url: f.url,
        type: 'file',
        quality: q === '4k' ? '2160p' : /^\d+$/.test(q) ? `${q}p` : undefined,
        provider: providerId,
        providerName,
        ...(Object.keys(baseHeaders).length ? { headers: baseHeaders } : {}),
        ...(captions.length ? { captions } : {}),
      });
    }
  }
  return out;
}

// Documented setup (@movie-web/providers quick start): makeProviders with
// the standard fetcher. proxyStreams expands target features to 'any' and
// externalSources:'all' registers the full pool. The fetcher wrapper adds
// a hard 6s timeout per request so dead/slow upstream sites can't hang a
// Cloudflare invocation or burn the subrequest budget.
import { fastFetch } from './providers';

const timeoutFetch = (url: any, init: any = {}) => {
  try {
    const timeoutSignal = AbortSignal.timeout(7000);
    const signal = init.signal && typeof (AbortSignal as any).any === 'function'
      ? (AbortSignal as any).any([init.signal, timeoutSignal])
      : timeoutSignal;
    return fastFetch(String(url), { ...init, signal });
  } catch {
    return fastFetch(String(url), init);
  }
};
const providers = makeProviders({
  fetcher: makeStandardFetcher(timeoutFetch as any) as any,
  target: targets.NATIVE,
  // consistentIp: our extractor + stream proxy share the same egress IP
  // per deployment, and this also registers IP_LOCKED-flagged sources
  // (lookmovie/hdrezka/tugaflix/vidsrcto) that the default filtering drops.
  consistentIpForRequests: true,
  externalSources: 'all',
} as any);

function makeAllSourceTask(spec: { id: string; name: string }): ProviderTask {
  const providerId = `mwsrc-${spec.id}`;
  return {
    id: providerId,
    name: spec.name,
    timeout: 20000,
    extract: async (type, tmdbId, season, episode) => {
      try {
        const media = await resolveScrapeMedia(type, tmdbId, season, episode);
        if (!media) return [];
        // Per-source isolation (runAll would fall through to other sources
        // and mislabel their streams): run this source only, then resolve
        // its embeds through the runner when it returns embed pages.
        const res: any = await providers.runSourceScraper({ id: spec.id, media } as any);
        const direct: any[] = res?.stream || [];
        if (direct.length) return direct.flatMap((s: any) => convertStream(s, providerId, spec.name));
        if (!Array.isArray(res?.embeds) || !res.embeds.length) return [];
        // Label embed-resolved streams by their actual host ("Server
        // UpCloud", "Server VidCloud", ...) like source sites present them.
        const EMBED_DISPLAY: Record<string, string> = {
          upcloud: 'UpCloud', vidcloud: 'VidCloud', vidplay: 'VidPlay', filemoon: 'FileMoon',
          streamwish: 'StreamWish', streamsb: 'StreamSB', voe: 'Voe', dood: 'DoodStream',
          dropload: 'DropLoad', filelions: 'FileLions', mixdrop: 'MixDrop', mp4upload: 'Mp4Upload',
          streamtape: 'StreamTape', turbovid: 'TurboVid', upstream: 'UpStream', vidmoly: 'Vidmoly',
          vidcore: 'Vidcore', frostcloud: 'FrostCloud', streambucket: 'StreamBucket', wootly: 'Wootly', vtube: 'VTube',
          hydrax: 'HydraX', closeload: 'CloseLoad', ridoo: 'Ridoo',
        };
        const out: MovieStream[] = [];
        for (const emb of res.embeds.slice(0, 4)) {
          try {
            const er: any = await providers.runEmbedScraper({ id: emb.embedId, url: emb.url, media } as any);
            const list: any[] = er?.stream || [];
            if (!list.length) continue;
            let metaName: string | undefined;
            try { metaName = providers.getMetadata(emb.embedId)?.name; } catch {}
            const display = EMBED_DISPLAY[String(emb.embedId).toLowerCase()] || metaName || String(emb.embedId);
            const serverName = `Server ${display}`;
            const serverId = `${providerId}-${String(emb.embedId).replace(/[^a-z0-9]+/gi, '').toLowerCase()}`;
            out.push(...list.flatMap((s: any) => convertStream(s, serverId, serverName)));
          } catch {}
        }
        return out;
      } catch {
        return [];
      }
    },
  };
}

const collectedEmbedsCache = new Map<
  string,
  { at: number; promise: Promise<Array<{ embedId: string; url: string; media: ScrapeMedia }>> }
>();

function collectEmbedsForMedia(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<Array<{ embedId: string; url: string; media: ScrapeMedia }>> {
  const key = `${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  const hit = collectedEmbedsCache.get(key);
  if (hit && Date.now() - hit.at < 120_000) return hit.promise;
  const p = (async () => {
    const media = await resolveScrapeMedia(type, tmdbId, season, episode);
    if (!media) return [];
    const topSourceIds = ['flixhq', 'zoechip', 'lookmovie', 'soapertv', 'ee3', 'fsharetv', 'ridomovies', 'mp4hydra'];
    const embeds: Array<{ embedId: string; url: string; media: ScrapeMedia }> = [];
    for (let i = 0; i < topSourceIds.length; i += 3) {
      const batch = topSourceIds.slice(i, i + 3);
      await Promise.all(
        batch.map(async (sid) => {
          try {
            const res: any = await providers.runSourceScraper({ id: sid, media } as any);
            for (const emb of res?.embeds || []) {
              if (emb?.embedId && emb?.url) embeds.push({ embedId: String(emb.embedId), url: String(emb.url), media });
            }
          } catch {}
        })
      );
      if (embeds.length >= 6) break;
    }
    return embeds;
  })();
  collectedEmbedsCache.set(key, { at: Date.now(), promise: p });
  if (collectedEmbedsCache.size > 100) {
    const oldest = collectedEmbedsCache.keys().next().value;
    if (oldest) collectedEmbedsCache.delete(oldest);
  }
  return p;
}

function makeAllEmbedTask(spec: { id: string; name: string }): ProviderTask {
  const providerId = `mwemb-${spec.id}`;
  const displayName = `Server ${spec.name || spec.id}`;
  return {
    id: providerId,
    name: displayName,
    timeout: 12000,
    extract: async (type, tmdbId, season, episode) => {
      try {
        const embeds = await collectEmbedsForMedia(type, tmdbId, season, episode);
        const matches = embeds.filter((e) => e.embedId.toLowerCase() === spec.id.toLowerCase()).slice(0, 2);
        if (!matches.length) return [];
        const out: MovieStream[] = [];
        for (const m of matches) {
          try {
            const er: any = await providers.runEmbedScraper({ id: m.embedId, url: m.url, media: m.media } as any);
            const list: any[] = er?.stream || [];
            out.push(...list.flatMap((s: any) => convertStream(s, providerId, displayName)));
          } catch {}
        }
        return out;
      } catch {
        return [];
      }
    },
  };
}

const EXCLUDED_NON_ENGLISH_MW =
  /\b(hdrezka|tugaflix|frembed|wiflix|coflix|filmo|french|francais|français|france|vf|vostfr|hindi|spanish|latino|castellano|arabic|german|italian|portuguese|russian|turkish|korean|japanese|chinese|wecima|kinokrad|nsbx|redstar|whvx|tasf|m4ufree|goojara|nites|gomovies|kissasian|remotestream|smashystream|bombtheirish)\b/i;

export const MOVIEWEB_ALL_TASKS: ProviderTask[] = [
  ...providers
    .listSources()
    .filter((s: any) => !EXCLUDED_NON_ENGLISH_MW.test(`${s.id || ''} ${s.name || ''}`))
    .map((s: any) => makeAllSourceTask({ id: String(s.id), name: String(s.name || s.id) })),
  ...providers
    .listEmbeds()
    .filter((e: any) => !EXCLUDED_NON_ENGLISH_MW.test(`${e.id || ''} ${e.name || ''}`))
    .map((e: any) => makeAllEmbedTask({ id: String(e.id), name: String(e.name || e.id) })),
];

