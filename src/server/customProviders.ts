// Custom provider controls built with buildProviders() containing ONLY
// scraper sources (addSource). No direct embeds are registered.
//
// Allowed servers:
//   Cinesrc, FlixHQ, VidFast, VidCore, VidUp, VidLink, Hexa

import {
  buildProviders,
  flags,
  makeStandardFetcher,
  targets,
  type MovieMedia,
  type ScrapeMedia,
  type ShowMedia,
  type SourcererOutput,
  type Stream,
} from '@movie-web/providers';
import type { MovieStream, ProviderTask } from './x8rrMoviesEngine';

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
  return fetch(String(url), { ...init, signal });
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
    ...(captions.length ? { captions } : {}),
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

// --- Individual scraper implementations (direct streams, no embeds) ---

const scrapeCinesrc: ExtractFn = async (type, tmdbId, season, episode) => {
  if (isEdgeRuntime()) return [];
  const m = await import('./cinesrcProvider');
  return m.cinesrcExtract(type, tmdbId, season, episode);
};

const scrapeFlixHq: ExtractFn = async (type, tmdbId, season, episode) => {
  const { VIDNEST_PROVIDERS } = await import('./vidnestExtractors');
  const task = VIDNEST_PROVIDERS.find((t: any) => t.id === 'vn-flixhq');
  if (!task) return [];
  return task.extract(type, tmdbId, season, episode);
};

const scrapeVidLink: ExtractFn = async (type, tmdbId, season, episode) => {
  const out: MovieStream[] = [];
  try {
    if (!isEdgeRuntime()) {
      const m = await import('./vidlinkExtractor');
      const streams = await m.vidlinkExtract(type, tmdbId, season, episode);
      out.push(...(Array.isArray(streams) ? streams : []));
    }
  } catch {}
  if (!out.length) {
    try {
      const { VIDNEST_PROVIDERS } = await import('./vidnestExtractors');
      const task = VIDNEST_PROVIDERS.find((t: any) => t.id === 'vn-vidlink');
      if (task) out.push(...(await task.extract(type, tmdbId, season, episode)));
    } catch {}
  }
  return out;
};

// VidFast scraper: pulls the VidFast player payload through MadPlay's nsapi
// fetcher (same upstream as Vidfast on p-stream) and reads the HLS url.
const scrapeVidFast: ExtractFn = async (type, tmdbId, season, episode) => {
  const isShow = type !== 'movie';
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  const vfPath = isShow ? `https://vidfast.pro/tv/${tmdbId}/${s}/${e}` : `https://vidfast.pro/movie/${tmdbId}`;
  const url = `https://madplay.site/api/nsapi/test?url=${encodeURIComponent(vfPath)}`;
  const r = await fetch(url, {
    headers: {
      referer: 'https://madplay.site/',
      origin: 'https://madplay.site',
      'User-Agent': UA,
      accept: 'application/json',
    },
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) return [];
  const data: any = await r.json();
  const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  const out: MovieStream[] = [];
  for (const row of rows) {
    const u = row?.url || row?.playlist || row?.file;
    if (typeof u !== 'string' || !/^https?:\/\//i.test(u)) continue;
    const hdrs = row?.headers && typeof row.headers === 'object' ? row.headers : {};
    const h: Record<string, string | null> = { Referer: 'https://vidfast.pro/', Origin: 'https://vidfast.pro' };
    for (const [k, v] of Object.entries(hdrs)) if (typeof v === 'string') h[k] = v;
    out.push({
      url: u,
      type: 'hls',
      quality: row?.quality ? String(row.quality) : undefined,
      provider: 'vidfast',
      providerName: 'VidFast',
      headers: h,
    });
  }
  return out;
};

// CinemaOS-backed direct service scrapers (reads service sources JSON).
const CINEMAOS_API = 'https://cinemaos-v3.vercel.app/api/neo/backendfetch';
async function scrapeCinemaOsService(
  serviceNames: string[],
  providerId: string,
  providerName: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const isShow = type !== 'movie';
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  const out: MovieStream[] = [];
  for (const service of serviceNames) {
    try {
      const qs = new URLSearchParams({
        requestID: isShow ? 'tvVideoProvider' : 'movieVideoProvider',
        id: String(tmdbId),
        service,
      });
      if (isShow) {
        qs.set('season', String(s));
        qs.set('episode', String(e));
      }
      const r = await fetch(`${CINEMAOS_API}?${qs.toString()}`, {
        headers: { 'User-Agent': UA, accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) continue;
      const data: any = await r.json().catch(() => null);
      const sources = data?.data?.sources || data?.sources || [];
      if (Array.isArray(sources)) {
        for (const src of sources) {
          const u = src?.url || src?.directUrl || src?.playlist;
          if (typeof u !== 'string' || !/^https?:\/\//i.test(u)) continue;
          const q = String(src?.quality || src?.qualityLabel || '');
          const isHls = /m3u8/i.test(u) || src?.type === 'hls';
          out.push({
            url: u,
            type: isHls ? 'hls' : 'file',
            quality: q && !q.includes('p') ? `${q}p` : q || undefined,
            provider: providerId,
            providerName,
            headers: src?.headers && typeof src.headers === 'object' ? src.headers : undefined,
          });
        }
      }
      if (out.length) break;
    } catch {}
  }
  return out;
}

const scrapeVidCore: ExtractFn = (type, tmdbId, season, episode) =>
  scrapeCinemaOsService(['vidcore'], 'vidcore', 'VidCore', type, tmdbId, season, episode);

const scrapeVidUp: ExtractFn = (type, tmdbId, season, episode) =>
  scrapeCinemaOsService(['vidup'], 'vidup', 'VidUp', type, tmdbId, season, episode);

const HEXA_SERVERS = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india'];
const scrapeHexa: ExtractFn = async (type, tmdbId, season, episode) => {
  const direct = await scrapeCinemaOsService(['hexa'], 'hexa', 'Hexa', type, tmdbId, season, episode);
  if (direct.length) return direct;
  // Hexa's named CinemaOS slots return direct HLS links under megacloud referer.
  const found = await scrapeCinemaOsService(HEXA_SERVERS, 'hexa', 'Hexa', type, tmdbId, season, episode);
  return found.map((s) => ({
    ...s,
    headers: { ...(s.headers || {}), Referer: 'https://megacloud.store/', Origin: 'https://megacloud.store' },
  }));
};

export const SCRAPER_DEFS: Array<{
  id: string;
  name: string;
  rank: number;
  run: ExtractFn;
}> = [
  { id: 'cinesrc', name: 'Cinesrc', rank: 900, run: scrapeCinesrc },
  { id: 'flixhq', name: 'FlixHQ', rank: 890, run: scrapeFlixHq },
  { id: 'vidfast', name: 'VidFast', rank: 880, run: scrapeVidFast },
  { id: 'vidcore', name: 'VidCore', rank: 870, run: scrapeVidCore },
  { id: 'vidup', name: 'VidUp', rank: 860, run: scrapeVidUp },
  { id: 'vidlink', name: 'VidLink', rank: 850, run: scrapeVidLink },
  { id: 'hexa', name: 'Hexa', rank: 840, run: scrapeHexa },
];

function makeCustomSource(def: { id: string; name: string; rank: number; run: ExtractFn }) {
  const scrape = async (ctx: any): Promise<SourcererOutput> => {
    const media: ScrapeMedia | undefined = ctx?.media;
    const rawTmdb = media?.tmdbId;
    if (!rawTmdb) throw new Error('Missing TMDB ID');
    const isShow = media.type === 'show';
    const resolved =
      (await resolveScrapeMedia(isShow ? 'tv' : 'movie', rawTmdb, isShow ? media.season?.number : undefined, isShow ? media.episode?.number : undefined)) ||
      media;
    const season = resolved.type === 'show' ? resolved.season?.number : undefined;
    const episode = resolved.type === 'show' ? resolved.episode?.number : undefined;
    ctx?.progress?.(20);
    const found = await def.run(isShow ? 'tv' : 'movie', resolved.tmdbId, season, episode);
    ctx?.progress?.(80);
    const streams = mergeUniqueStreams(found || [], def.id, def.name)
      .map((s, i) => toLibraryStream(s, def.id, i))
      .filter((x): x is Stream => Boolean(x));
    if (!streams.length) throw new Error(`${def.name}: no streams`);
    // Only direct streams; never return embeds.
    return { embeds: [], stream: streams };
  };

  return {
    id: def.id,
    name: def.name,
    rank: def.rank,
    flags: [flags.CORS_ALLOWED],
    scrapeMovie: scrape,
    scrapeShow: scrape,
  };
}

// Only the chosen scrapers are added via addSource(); addBuiltinProviders()
// and addEmbed() are intentionally never called.
const builder = buildProviders()
  .setTarget(targets.NATIVE)
  .setFetcher(makeStandardFetcher(timeoutFetch as any) as any)
  .enableConsistentIpForRequests();

for (const def of SCRAPER_DEFS) {
  builder.addSource(makeCustomSource(def) as any);
}

export const CUSTOM_PROVIDERS = builder.build();

export const CUSTOM_PROVIDER_TASKS: ProviderTask[] = SCRAPER_DEFS.map((def) => ({
  id: def.id,
  name: def.name,
  timeout: 22_000,
  extract: async (type, tmdbId, season, episode) => {
    try {
      const media = await resolveScrapeMedia(type, tmdbId, season, episode);
      if (!media) return [];
      const res: any = await CUSTOM_PROVIDERS.runSourceScraper({ id: def.id, media } as any);
      const list: any[] = Array.isArray(res?.stream) ? res.stream : [];
      const out: MovieStream[] = [];
      for (const s of list) out.push(...fromLibraryStream(s, def.id, def.name));
      return mergeUniqueStreams(out, def.id, def.name);
    } catch {
      return [];
    }
  },
}));

// Live list of configured server IDs and names for /api/sources.
export function listConfiguredSources(): Array<{ id: string; name: string }> {
  return SCRAPER_DEFS.map((d) => ({ id: d.id, name: d.name }));
}
