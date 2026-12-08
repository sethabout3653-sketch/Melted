import {
  makeProviders,
  makeStandardFetcher,
  targets,
  type ScrapeMedia,
  type Stream,
  type SourcererOutput,
} from '@mzazimhenga/providers';
import {
  isEnglishLanguageTag,
  resolveNumericTmdbId,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './x8rrMoviesEngine';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';
const METADATA_TTL = 60 * 60 * 1000;
const PSTREAM_REQUEST_TIMEOUT = 10_000;
const PSTREAM_SCRAPER_TIMEOUT = 16_000;

const pstreamMediaCache = new Map<string, { at: number; media: ScrapeMedia }>();

function getEnvVar(name: string): string | undefined {
  try {
    return typeof process !== 'undefined' && process.env ? process.env[name] : undefined;
  } catch {
    return undefined;
  }
}

const pstreamFetch: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers);
  if (!headers.has('user-agent')) {
    headers.set('User-Agent', UA);
  }
  const timeoutSignal = AbortSignal.timeout(PSTREAM_REQUEST_TIMEOUT);
  const signal = init?.signal
    ? AbortSignal.any([init.signal, timeoutSignal])
    : timeoutSignal;

  return fetch(input, {
    ...init,
    headers,
    signal,
    redirect: 'follow',
  });
};

let pstreamControlsInstance: ReturnType<typeof makeProviders> | null = null;

function getPstreamControls() {
  if (!pstreamControlsInstance) {
    pstreamControlsInstance = makeProviders({
      fetcher: makeStandardFetcher(pstreamFetch as any),
      target: targets.NATIVE,
      consistentIpForRequests: true,
      proxyStreams: false,
    });
  }
  return pstreamControlsInstance;
}

const DISALLOWED_EMBED_REGEX = /(latino|spanish|espanol|castellano|japanese|hindi|allmovies|arabic|wecima)/i;

export async function resolvePstreamMedia(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<ScrapeMedia | null> {
  const cleanId = await resolveNumericTmdbId(type, tmdbId);
  if (!cleanId) return null;

  const cleanSeason = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const cleanEpisode = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cacheKey = `${type}:${cleanId}:${cleanSeason ?? ''}:${cleanEpisode ?? ''}`;
  const cached = pstreamMediaCache.get(cacheKey);
  if (cached && Date.now() - cached.at < METADATA_TTL) {
    return cached.media;
  }

  const apiKey = getEnvVar('TMDB_API_KEY') || getEnvVar('VITE_TMDB_API_KEY') || TMDB_DEFAULT_KEY;

  try {
    const detailUrl = `https://api.themoviedb.org/3/${type}/${encodeURIComponent(cleanId)}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`;
    const detailResp = await fetch(detailUrl, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });

    let title = `TMDB #${cleanId}`;
    let releaseYear = new Date().getFullYear();
    let imdbId: string | undefined;

    if (detailResp.ok) {
      const data = (await detailResp.json()) as Record<string, any>;
      title = String(data.title || data.name || data.original_title || data.original_name || title).trim();
      const rawDate = String(data.release_date || data.first_air_date || '');
      const parsedYear = parseInt(rawDate.slice(0, 4), 10);
      if (Number.isFinite(parsedYear) && parsedYear > 1900) {
        releaseYear = parsedYear;
      }
      const extImdb = data.external_ids?.imdb_id || data.imdb_id;
      if (typeof extImdb === 'string' && /^tt\d+$/i.test(extImdb)) {
        imdbId = extImdb;
      }
    }

    let media: ScrapeMedia;
    if (type === 'movie') {
      media = {
        type: 'movie',
        tmdbId: cleanId,
        title,
        releaseYear,
        ...(imdbId ? { imdbId } : {}),
      };
    } else {
      let seasonTmdbId = cleanId;
      let episodeTmdbId = cleanId;
      try {
        const seasonUrl = `https://api.themoviedb.org/3/tv/${encodeURIComponent(cleanId)}/season/${cleanSeason}?api_key=${encodeURIComponent(apiKey)}`;
        const seasonResp = await fetch(seasonUrl, {
          headers: { 'User-Agent': UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(6000),
        });
        if (seasonResp.ok) {
          const sData = (await seasonResp.json()) as Record<string, any>;
          if (sData?.id) seasonTmdbId = String(sData.id);
          const eps = Array.isArray(sData?.episodes) ? sData.episodes : [];
          const epMatch = eps.find((ep: any) => Number(ep?.episode_number) === cleanEpisode);
          if (epMatch?.id) episodeTmdbId = String(epMatch.id);
        }
      } catch {
        // Fallback to numeric show tmdbId when season/episode sub-IDs aren't needed
      }

      media = {
        type: 'show',
        tmdbId: cleanId,
        title,
        releaseYear,
        ...(imdbId ? { imdbId } : {}),
        season: {
          number: cleanSeason!,
          tmdbId: seasonTmdbId,
        },
        episode: {
          number: cleanEpisode!,
          tmdbId: episodeTmdbId,
        },
      };
    }

    if (pstreamMediaCache.size > 300) {
      const oldest = pstreamMediaCache.keys().next().value;
      if (oldest) pstreamMediaCache.delete(oldest);
    }
    pstreamMediaCache.set(cacheKey, { at: Date.now(), media });
    return media;
  } catch {
    return null;
  }
}

function mapQualityLabel(q: string): string | undefined {
  if (!q || q === 'unknown') return undefined;
  if (q === '4k') return '4K';
  if (/^\d+$/.test(q)) return `${q}p`;
  return q;
}

function convertPstreamCaptions(sourceId: string, stream: Stream): MovieCaption[] {
  if (!Array.isArray(stream.captions) || stream.captions.length === 0) return [];
  const out: MovieCaption[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < stream.captions.length; i++) {
    const cap = stream.captions[i];
    if (!cap || typeof cap.url !== 'string' || !/^https?:\/\//i.test(cap.url)) continue;
    if (seen.has(cap.url)) continue;
    seen.add(cap.url);
    const langCode = String(cap.language || 'und').trim().toLowerCase();
    const label = String(cap.display || langCode.toUpperCase() || `Subtitle ${i + 1}`).trim();
    out.push({
      id: `pstream-${sourceId}-${cap.id || i}`,
      url: cap.url,
      label,
      lang: langCode === 'eng' ? 'en' : langCode,
      source: `pstream:${sourceId}`,
    });
  }

  return out;
}

function mergeStreamHeaders(stream: Stream): Record<string, string | null> | undefined {
  const merged: Record<string, string | null> = {
    ...(stream.preferredHeaders || {}),
    ...(stream.headers || {}),
  };
  return Object.keys(merged).length > 0 ? merged : undefined;
}

function convertPstreamStream(
  providerId: string,
  providerName: string,
  raw: Stream
): MovieStream[] {
  const headers = mergeStreamHeaders(raw);
  const captions = convertPstreamCaptions(providerId, raw);

  if (raw.type === 'hls') {
    if (!raw.playlist || !/^https?:\/\//i.test(raw.playlist)) return [];
    return [
      {
        url: raw.playlist,
        type: 'hls',
        provider: providerId,
        providerName,
        englishVerified: true,
        ...(headers ? { headers } : {}),
        ...(captions.length ? { captions } : {}),
      },
    ];
  }

  if (raw.type === 'file' && raw.qualities) {
    const qualityOrder = ['4k', '1080', '720', '480', '360', 'unknown'] as const;
    const results: MovieStream[] = [];
    const seenUrls = new Set<string>();
    for (const qKey of qualityOrder) {
      const entry = raw.qualities[qKey];
      if (!entry || typeof entry.url !== 'string' || !/^https?:\/\//i.test(entry.url)) continue;
      if (seenUrls.has(entry.url)) continue;
      seenUrls.add(entry.url);
      results.push({
        url: entry.url,
        type: 'file',
        provider: providerId,
        providerName,
        quality: mapQualityLabel(qKey),
        englishVerified: true,
        ...(headers ? { headers } : {}),
        ...(captions.length ? { captions } : {}),
      });
    }
    return results;
  }

  return [];
}

function formatEmbedDisplayName(embedId: string): string {
  const controls = getPstreamControls();
  const meta = controls.getMetadata(embedId);
  if (meta?.name) return meta.name;
  const cleaned = embedId.replace(/^[^-]+-/, '').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : embedId;
}

function createPstreamSourceTask(
  sourceId: string,
  displayName: string,
  options?: { tvOnly?: boolean }
): ProviderTask {
  const providerId = `pstream-${sourceId}`;
  const providerName = `P-Stream · ${displayName}`;

  return {
    id: providerId,
    name: providerName,
    timeout: PSTREAM_SCRAPER_TIMEOUT,
    async extract(type, tmdbId, season, episode): Promise<MovieStream[]> {
      if (options?.tvOnly && type !== 'tv') return [];
      const media = await resolvePstreamMedia(type, tmdbId, season, episode);
      if (!media) return [];

      const controls = getPstreamControls();
      let sourceOut: SourcererOutput | null = null;
      try {
        sourceOut = await controls.runSourceScraper({
          id: sourceId,
          media,
        });
      } catch {
        return [];
      }

      if (!sourceOut) return [];

      const collected: MovieStream[] = [];

      if (Array.isArray(sourceOut.stream) && sourceOut.stream.length > 0) {
        for (const s of sourceOut.stream) {
          collected.push(...convertPstreamStream(providerId, providerName, s));
        }
      }

      if (Array.isArray(sourceOut.embeds) && sourceOut.embeds.length > 0) {
        const eligibleEmbeds = sourceOut.embeds
          .filter(
            (em) =>
              em &&
              typeof em.embedId === 'string' &&
              typeof em.url === 'string' &&
              !DISALLOWED_EMBED_REGEX.test(em.embedId) &&
              isEnglishLanguageTag(em.embedId)
          )
          .slice(0, 4);

        const embedResults = await Promise.all(
          eligibleEmbeds.map(async (em) => {
            try {
              const emOut = await controls.runEmbedScraper({
                id: em.embedId,
                url: em.url,
              });
              const emStreams = Array.isArray(emOut?.stream) ? emOut.stream : [];
              const emLabel = `${providerName} (${formatEmbedDisplayName(em.embedId)})`;
              return emStreams.flatMap((s) => convertPstreamStream(providerId, emLabel, s));
            } catch {
              return [] as MovieStream[];
            }
          })
        );
        for (const list of embedResults) {
          collected.push(...list);
        }
      }

      return collected;
    },
  };
}

export const PSTREAM_MOVIE_PROVIDERS: ProviderTask[] = [
  createPstreamSourceTask('lookmovie', 'LookMovie'),
  createPstreamSourceTask('ridomovies', 'RidoMovies'),
  createPstreamSourceTask('fsharetv', 'FshareTV'),
  createPstreamSourceTask('cloudnestra', 'Cloudnestra'),
  createPstreamSourceTask('vidnest', 'Vidnest'),
  createPstreamSourceTask('rgshows', 'RGShows'),
  createPstreamSourceTask('hdrezka', 'HDRezka'),
  createPstreamSourceTask('tugaflix', 'Tugaflix'),
  createPstreamSourceTask('zunime', 'Zunime', { tvOnly: true }),
  createPstreamSourceTask('animetsu', 'Animetsu', { tvOnly: true }),
];
