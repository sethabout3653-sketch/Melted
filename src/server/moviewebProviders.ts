import {
  buildProviders,
  flags,
  makeStandardFetcher,
  targets,
  type MovieMedia,
  type ShowMedia,
  type ScrapeMedia,
  type SourcererOutput,
  type Stream,
} from '@movie-web/providers';
import {
  resolveNumericTmdbId,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './x8rrMoviesEngine';
import { vidrockExtractRaw, vidzeeExtractRaw } from './x8rrExtractors';
// NOTE: vidlinkExtractor (node:vm + Go-WASM) is imported lazily below so
// this module stays loadable on Cloudflare Workers, where node:vm and
// dynamic WASM compilation are unavailable.

const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';

function getTmdbKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY || TMDB_DEFAULT_KEY;
    }
  } catch {}
  return TMDB_DEFAULT_KEY;
}

type RawExtractFn = (
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
) => Promise<MovieStream[]>;

const rawCache = new Map<string, { at: number; promise: Promise<MovieStream[]> }>();
function cachedExtract(keyPrefix: string, fn: RawExtractFn): RawExtractFn {
  return (type, tmdbId, season, episode) => {
    const key = `${keyPrefix}:${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
    const hit = rawCache.get(key);
    if (hit && Date.now() - hit.at < 30_000) return hit.promise;
    const p = fn(type, tmdbId, season, episode).catch(() => [] as MovieStream[]);
    rawCache.set(key, { at: Date.now(), promise: p });
    if (rawCache.size > 200) {
      const oldest = rawCache.keys().next().value;
      if (oldest) rawCache.delete(oldest);
    }
    return p;
  };
}

const getVidrockCached = cachedExtract('vidrock', vidrockExtractRaw);
const getVidzeeCached = cachedExtract('vidzee', vidzeeExtractRaw);
const getVidlinkCached = cachedExtract('vidlink', async (type, tmdbId, season, episode) => {
  const m = await import('./vidlinkExtractor');
  return m.vidlinkExtract(type, tmdbId, season, episode);
});

const rawHeadersByUrl = new Map<string, Record<string, string | null>>();

function toMovieWebStream(s: MovieStream, index: number): Stream | null {
  const captions = (s.captions || [])
    .filter((c) => c?.url && /^https?:\/\//i.test(c.url))
    .map((c, ci) => ({
      id: c.id || `cap-${index}-${ci}`,
      url: c.url,
      type: (/\.vtt(\?|$)/i.test(c.url) ? 'vtt' : 'srt') as 'vtt' | 'srt',
      hasCorsRestrictions: false,
      language: c.lang || 'en',
    }));

  if (s.headers && Object.keys(s.headers).length > 0) {
    rawHeadersByUrl.set(s.url, { ...s.headers });
    if (rawHeadersByUrl.size > 400) {
      const oldest = rawHeadersByUrl.keys().next().value;
      if (oldest) rawHeadersByUrl.delete(oldest);
    }
  }

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(s.headers || {})) {
    if (typeof v === 'string') headers[k] = v;
  }

  if (s.type === 'hls') {
    return {
      id: `${s.provider}-${index}`,
      type: 'hls',
      playlist: s.url,
      flags: [flags.CORS_ALLOWED],
      captions,
      ...(Object.keys(headers).length ? { headers } : {}),
    };
  }

  const qRaw = String(s.quality || '').replace(/p$/i, '');
  const qKey =
    qRaw === '2160' ? '4k' : qRaw === '1080' || qRaw === '720' || qRaw === '480' || qRaw === '360' ? qRaw : 'unknown';

  return {
    id: `${s.provider}-${index}`,
    type: 'file',
    qualities: {
      [qKey]: { type: 'mp4', url: s.url },
    },
    flags: [flags.CORS_ALLOWED],
    captions,
    ...(Object.keys(headers).length ? { headers } : {}),
  };
}

interface IndividualSourceSpec {
  id: string;
  name: string;
  rank: number;
  fetchAll: RawExtractFn;
  match?: (s: MovieStream) => boolean;
}

const INDIVIDUAL_SOURCES: IndividualSourceSpec[] = [
  {
    id: 'mw-vidrock-nova',
    name: 'VidRock Nova (MovieWeb)',
    rank: 350,
    fetchAll: getVidrockCached,
    match: (s) => s.provider === 'vidrock-nova' || /\bnova\b/i.test(s.providerName),
  },
  {
    id: 'mw-vidrock-lyra',
    name: 'VidRock Lyra (MovieWeb)',
    rank: 345,
    fetchAll: getVidrockCached,
    match: (s) => s.provider === 'vidrock-lyra' || /\blyra\b/i.test(s.providerName),
  },
  {
    id: 'mw-vidrock-elara',
    name: 'VidRock Elara (MovieWeb)',
    rank: 340,
    fetchAll: getVidrockCached,
    match: (s) => s.provider === 'vidrock-elara' || /\belara\b/i.test(s.providerName),
  },
  {
    id: 'mw-vidrock-vega',
    name: 'VidRock Vega (MovieWeb)',
    rank: 335,
    fetchAll: getVidrockCached,
    match: (s) => s.provider === 'vidrock-vega' || /\bvega\b/i.test(s.providerName),
  },
  {
    id: 'mw-vidrock-aether',
    name: 'VidRock Aether (MovieWeb)',
    rank: 330,
    fetchAll: getVidrockCached,
    match: (s) => s.provider === 'vidrock-aether' || /\baether\b/i.test(s.providerName),
  },
  {
    id: 'mw-vidzee-english',
    name: 'VidZee English (MovieWeb)',
    rank: 320,
    fetchAll: getVidzeeCached,
    match: (s) => s.provider === 'vidzee-v6english' || /vidzee english/i.test(s.providerName),
  },
  {
    id: 'mw-vidzee-peak',
    name: 'VidZee Peak (MovieWeb)',
    rank: 315,
    fetchAll: getVidzeeCached,
    match: (s) => s.provider === 'vidzee-peak' || /\bpeak\b/i.test(s.providerName),
  },
  {
    id: 'mw-vidlink',
    name: 'VidLink (MovieWeb)',
    rank: 300,
    fetchAll: getVidlinkCached,
  },
  {
    id: 'mw-vidlink-hevc',
    name: 'VidLink 1080p HEVC (MovieWeb)',
    rank: 295,
    fetchAll: getVidlinkCached,
    match: (s) => s.quality === '1080p' || /hevc/i.test(s.providerName),
  },
  {
    id: 'mw-vidlink-hd',
    name: 'VidLink 720p (MovieWeb)',
    rank: 290,
    fetchAll: getVidlinkCached,
    match: (s) => s.quality === '720p',
  },
  {
    id: 'mw-vidlink-sd',
    name: 'VidLink 480p (MovieWeb)',
    rank: 285,
    fetchAll: getVidlinkCached,
    match: (s) => s.quality === '480p',
  },
];

function makeIndividualSourcer(spec: IndividualSourceSpec) {
  const scrape = async (ctx: any): Promise<SourcererOutput> => {
    const media = ctx?.media as ScrapeMedia | undefined;
    if (!media?.tmdbId) throw new Error('Missing TMDB ID');
    const isShow = media.type === 'show';
    const rawAll = await spec.fetchAll(
      isShow ? 'tv' : 'movie',
      media.tmdbId,
      isShow ? media.season?.number : undefined,
      isShow ? media.episode?.number : undefined
    );
    const filtered = spec.match ? rawAll.filter(spec.match) : rawAll;
    const streams = filtered
      .map((item, idx) => toMovieWebStream(item, idx))
      .filter((x): x is Stream => Boolean(x));
    if (!streams.length) throw new Error(`${spec.name}: no live streams`);
    return { embeds: [], stream: streams };
  };

  return {
    id: spec.id,
    name: spec.name,
    rank: spec.rank,
    flags: [flags.CORS_ALLOWED],
    scrapeMovie: scrape,
    scrapeShow: scrape,
  };
}

const builder = buildProviders()
  .setTarget(targets.NATIVE)
  .setFetcher(makeStandardFetcher(fetch))
  // Must enable consistent IP here too: otherwise builder.build() pushes
  // IP_LOCKED into the library's shared target-features table, which then
  // filters IP-locked sources out of every later makeProviders() call.
  .enableConsistentIpForRequests();

for (const spec of INDIVIDUAL_SOURCES) {
  builder.addSource(makeIndividualSourcer(spec) as any);
}

// NOTE: builtin embeds are intentionally not registered — the individual
// sourcers above return direct streams (embeds: []), and registering 33
// embed scrapers at module load risks blowing the Cloudflare free-tier
// per-invocation CPU budget on cold isolates.

const providers = builder.build();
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
    const mergedHeaders = { ...(rawHeadersByUrl.get(stream.playlist) || {}), ...baseHeaders };
    out.push({
      url: stream.playlist,
      type: 'hls',
      provider: providerId,
      providerName,
      ...(Object.keys(mergedHeaders).length ? { headers: mergedHeaders } : {}),
      ...(captions.length ? { captions } : {}),
    });
  } else if (stream.type === 'file' && stream.qualities) {
    const order = ['4k', '1080', '720', '480', '360', 'unknown'] as const;
    for (const q of order) {
      const f = stream.qualities[q];
      if (!f?.url) continue;
      const mergedHeaders = { ...(rawHeadersByUrl.get(f.url) || {}), ...baseHeaders };
      out.push({
        url: f.url,
        type: 'file',
        quality: q === '4k' ? '2160p' : /^\d+$/.test(q) ? `${q}p` : undefined,
        provider: providerId,
        providerName,
        ...(Object.keys(mergedHeaders).length ? { headers: mergedHeaders } : {}),
        ...(captions.length ? { captions } : {}),
      });
    }
  }
  return out;
}

function makeSeparateMovieWebTask(spec: IndividualSourceSpec): ProviderTask {
  return {
    id: spec.id,
    name: spec.name,
    timeout: 12000,
    extract: async (type, tmdbId, season, episode) => {
      try {
        const media = await resolveScrapeMedia(type, tmdbId, season, episode);
        if (!media) return [];
        const res = await providers.runSourceScraper({ id: spec.id, media });
        if (!res?.stream?.length) return [];
        return res.stream.flatMap((s) => convertStream(s, spec.id, spec.name));
      } catch {
        return [];
      }
    },
  };
}

export const MOVIEWEB_PROVIDERS: ProviderTask[] = INDIVIDUAL_SOURCES.map(makeSeparateMovieWebTask);
