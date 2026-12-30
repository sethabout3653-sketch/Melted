// Custom provider controls built with buildProviders() containing ONLY
// scraper sources (addSource). No direct embeds are registered.
//
// Allowed servers:
//   Cinesrc, FlixHQ, VidFast, VidCore, VidUp, VidLink, Hexa

import {
  buildProviders,
  fastFetch,
  flags,
  makeStandardFetcher,
  targets,
  type MovieMedia,
  type MovieStream,
  type ProviderTask,
  type ScrapeMedia,
  type ShowMedia,
  type SourcererOutput,
  type Stream,
} from './providers';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';

function getTmdbKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY || TMDB_DEFAULT_KEY;
    }
  } catch {}
  return TMDB_DEFAULT_KEY;
}

function isEdgeRuntime(): boolean {
  try {
    return typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined';
  } catch {
    return false;
  }
}

const timeoutFetch = (url: any, init: any = {}) => {
  const timeoutSignal = AbortSignal.timeout(8000);
  const signal =
    init.signal && typeof (AbortSignal as any).any === 'function'
      ? (AbortSignal as any).any([init.signal, timeoutSignal])
      : timeoutSignal;
  return fastFetch(String(url), { ...init, signal });
};

const rawHeadersByUrl = new Map<string, Record<string, string | null>>();

function toLibraryStream(s: MovieStream, providerId: string, index: number): Stream | null {
  if (!s?.url || !/^https?:\/\//i.test(s.url)) return null;
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(s.headers || {})) {
    if (typeof v === 'string') headers[k] = v;
  }
  rawHeadersByUrl.set(s.url, { ...(s.headers || {}) });
  if (rawHeadersByUrl.size > 500) {
    const oldest = rawHeadersByUrl.keys().next().value;
    if (oldest) rawHeadersByUrl.delete(oldest);
  }

  const captions = (s.captions || [])
    .filter((c) => c?.url && /^https?:\/\//i.test(c.url))
    .map((c, ci) => ({
      id: c.id || `${providerId}-${index}-${ci}`,
      url: c.url,
      type: (/\.vtt(\?|$)/i.test(c.url) ? 'vtt' : 'srt') as 'vtt' | 'srt',
      hasCorsRestrictions: false,
      language: c.lang || 'en',
    }));

  if (s.type === 'hls') {
    return {
      id: `${providerId}-${index}`,
      type: 'hls',
      playlist: s.url,
      flags: [flags.CORS_ALLOWED],
      captions,
      ...(Object.keys(headers).length ? { headers } : {}),
    } as Stream;
  }

  const qRaw = String(s.quality || '').replace(/p$/i, '');
  const qKey =
    qRaw === '2160' || qRaw.toLowerCase() === '4k'
      ? '4k'
      : ['1080', '720', '480', '360'].includes(qRaw)
        ? qRaw
        : 'unknown';

  return {
    id: `${providerId}-${index}`,
    type: 'file',
    qualities: {
      [qKey]: { type: 'mp4', url: s.url },
    },
    flags: [flags.CORS_ALLOWED],
    captions,
    ...(Object.keys(headers).length ? { headers } : {}),
  } as unknown as Stream;
}

function fromLibraryStream(s: any, providerId: string, providerName: string): MovieStream[] {
  const h: Record<string, string> = { ...(s.headers || {}), ...(s.preferredHeaders || {}) };
  const captions: MovieStream['captions'] = (s.captions || [])
    .filter((c: any) => c?.url)
    .map((c: any, i: number) => ({
      id: String(c.id || `${providerId}-cap-${i}`),
      url: String(c.url),
      label: String(c.language || 'English'),
      lang: String(c.language || 'en'),
      source: providerId,
    }));
  const common = {
    provider: providerId,
    providerName,
    ...(Object.keys(h).length ? { headers: h } : {}),
    ...(captions?.length ? { captions } : {}),
  };
  if (s.type === 'hls' && s.playlist) {
    return [{ ...common, url: String(s.playlist), type: 'hls' as const }];
  }
  if (s.qualities && typeof s.qualities === 'object') {
    return Object.entries(s.qualities).map(([q, v]: [string, any]) => ({
      ...common,
      url: String(v?.url || ''),
      type: 'file' as const,
      quality: q === '4k' ? '4K' : q === 'unknown' ? undefined : `${q}p`,
    })).filter((x) => x.url);
  }
  return [];
}

const mediaCache = new Map<string, { at: number; media: ScrapeMedia | null }>();

async function resolveScrapeMedia(
  type: 'movie' | 'tv',
  rawId: string,
  season?: number | string,
  episode?: number | string
): Promise<ScrapeMedia | null> {
  const tmdbId = String(rawId || '').trim();
  if (!/^\d+$/.test(tmdbId)) return null;
  const sNum = Math.max(1, Number(season) || 1);
  const eNum = Math.max(1, Number(episode) || 1);
  const cacheKey = `${type}:${tmdbId}:${type === 'tv' ? `${sNum}:${eNum}` : ''}`;
  const hit = mediaCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 3600_000) return hit.media;

  try {
    const apiKey = getTmdbKey();
    if (type === 'movie') {
      const r = await fetch(
        `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!r.ok) throw new Error('tmdb ' + r.status);
      const d: any = await r.json();
      const media: MovieMedia = {
        type: 'movie',
        title: String(d.title || d.original_title || `Movie ${tmdbId}`),
        releaseYear: Number(String(d.release_date || '2024').slice(0, 4)) || 2024,
        tmdbId,
        ...(d.external_ids?.imdb_id || d.imdb_id ? { imdbId: String(d.external_ids?.imdb_id || d.imdb_id) } : {}),
      };
      mediaCache.set(cacheKey, { at: Date.now(), media });
      return media;
    }
    const r = await fetch(
      `https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!r.ok) throw new Error('tmdb ' + r.status);
    const d: any = await r.json();
    const media: ShowMedia = {
      type: 'show',
      title: String(d.name || d.original_name || `Show ${tmdbId}`),
      releaseYear: Number(String(d.first_air_date || '2024').slice(0, 4)) || 2024,
      tmdbId,
      ...(d.external_ids?.imdb_id ? { imdbId: String(d.external_ids.imdb_id) } : {}),
      season: { number: sNum, tmdbId: String(d.id || tmdbId) },
      episode: { number: eNum, tmdbId: String(d.id || tmdbId) },
    };
    mediaCache.set(cacheKey, { at: Date.now(), media });
    return media;
  } catch {
    // TMDB unavailable: still run the scraper with minimal media info.
  }
  const fallback: ScrapeMedia =
    type === 'tv'
      ? {
          type: 'show',
          title: `Show ${tmdbId}`,
          releaseYear: 2024,
          tmdbId,
          season: { number: sNum, tmdbId },
          episode: { number: eNum, tmdbId },
        } as ShowMedia
      : {
          type: 'movie',
          title: `Movie ${tmdbId}`,
          releaseYear: 2024,
          tmdbId,
        } as MovieMedia;
  return fallback;
}

type ExtractFn = (type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string) => Promise<MovieStream[]>;

function mergeUniqueStreams(list: MovieStream[], providerId: string, providerName: string): MovieStream[] {
  const seen = new Set<string>();
  const out: MovieStream[] = [];
  for (const s of list) {
    if (!s?.url || !/^https?:\/\//i.test(s.url)) continue;
    if (seen.has(s.url)) continue;
    seen.add(s.url);
    out.push({ ...s, provider: providerId, providerName });
  }
  return out;
}

export const SCRAPER_DEFS: Array<{
  id: string;
  name: string;
  rank: number;
  run: ExtractFn;
}> = [];

// Custom builder preserved without duplicate or broken upstream loops.
const builder = buildProviders()
  .setTarget(targets.NATIVE)
  .setFetcher(makeStandardFetcher(timeoutFetch as any) as any)
  .enableConsistentIpForRequests();

export const CUSTOM_PROVIDERS = builder.build();

export const CUSTOM_PROVIDER_TASKS: ProviderTask[] = [];

// Live list of configured server IDs and names for /api/sources.
export function listConfiguredSources(): Array<{ id: string; name: string }> {
  return SCRAPER_DEFS.map((d) => ({ id: d.id, name: d.name }));
}

