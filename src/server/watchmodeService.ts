// Server-side catalog, search, and metadata powered by TMDB API v3
// while preserving Watchmode CDN pictures, Metahub clean textless artwork, and Watchmode streaming source IDs.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const WATCHMODE_BASE = 'https://api.watchmode.com/v1';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const DEFAULT_TMDB_API_KEY = 'e378bd904d6b4952f9261f8f27882a9c';

// Maps Watchmode Genre IDs (used by UI filters) -> TMDB Movie / TV Genre IDs
const WATCHMODE_TO_TMDB_MOVIE_GENRE: Record<string, string> = {
  '1': '28',      // Action
  '2': '12',      // Adventure
  '3': '16',      // Animation
  '4': '35',      // Comedy
  '5': '80',      // Crime
  '6': '99',      // Documentary
  '7': '18',      // Drama
  '8': '10751',   // Family
  '9': '14',      // Fantasy
  '10': '36',     // History
  '11': '27',     // Horror
  '12': '10402',  // Music
  '13': '9648',   // Mystery
  '14': '10749',  // Romance
  '15': '878',    // Sci-Fi
  '17': '53',     // Thriller
  '18': '10752',  // War
  '19': '37',     // Western
  '38': '10770',  // TV Movie
  '39': '28',     // Action & Adventure -> Action
  '40': '878',    // Sci-Fi & Fantasy -> Sci-Fi
};

const WATCHMODE_TO_TMDB_TV_GENRE: Record<string, string> = {
  '1': '10759',   // Action -> Action & Adventure
  '2': '10759',   // Adventure -> Action & Adventure
  '3': '16',      // Animation
  '4': '35',      // Comedy
  '5': '80',      // Crime
  '6': '99',      // Documentary
  '7': '18',      // Drama
  '8': '10751',   // Family
  '9': '10765',   // Fantasy -> Sci-Fi & Fantasy
  '11': '9648',   // Horror -> Mystery (TV has no Horror genre ID)
  '13': '9648',   // Mystery
  '14': '18',     // Romance -> Drama
  '15': '10765',  // Sci-Fi -> Sci-Fi & Fantasy
  '17': '80,9648',// Thriller -> Crime / Mystery
  '21': '10762',  // Kids
  '22': '10763',  // News
  '23': '10764',  // Reality
  '39': '10759',
  '40': '10765',
  '41': '10768',
  // Direct TMDB movie IDs passed cleanly if ever requested for TV
  '28': '10759',
  '12': '10759',
  '878': '10765',
  '27': '9648',
  '53': '80',
};

// Maps Watchmode Source IDs (used by MovieView provider tiles) -> TMDB US Watch Provider IDs
const WATCHMODE_SOURCE_TO_TMDB_PROVIDER: Record<string, string> = {
  '372': '337',              // Disney+
  '157': '15',               // Hulu
  '387': '1899',             // Max
  '203': '8',                // Netflix
  '26': '9',                 // Prime Video
  '371': '350',              // Apple TV+
  '444': '531|2303|2616',    // Paramount+
  '455': '531|2303|2616',
  '444,455': '531|2303|2616',
  '388': '386|387',          // Peacock
  '389': '386|387',
  '388,389': '386|387',
  '79': '283',               // Crunchyroll
  '80': '283',
  '79,80': '283',
};

// Reverse map TMDB Watch Provider ID -> Watchmode Source ID & friendly name
const TMDB_PROVIDER_TO_WATCHMODE: Record<number, { sourceId: number; name: string }> = {
  337: { sourceId: 372, name: 'Disney+' },
  15: { sourceId: 157, name: 'Hulu' },
  1899: { sourceId: 387, name: 'Max' },
  8: { sourceId: 203, name: 'Netflix' },
  9: { sourceId: 26, name: 'Prime Video' },
  10: { sourceId: 26, name: 'Prime Video' },
  350: { sourceId: 371, name: 'Apple TV+' },
  2: { sourceId: 349, name: 'Apple TV' },
  531: { sourceId: 444, name: 'Paramount+' },
  2303: { sourceId: 444, name: 'Paramount+' },
  2616: { sourceId: 444, name: 'Paramount+' },
  386: { sourceId: 388, name: 'Peacock' },
  387: { sourceId: 388, name: 'Peacock' },
  283: { sourceId: 79, name: 'Crunchyroll' },
  7: { sourceId: 398, name: 'Fandango at Home' },
  3: { sourceId: 140, name: 'Google Play Movies' },
  192: { sourceId: 168, name: 'YouTube' },
};

export class WatchmodeConfigError extends Error {
  statusCode = 503;
  constructor(message = 'Catalog API key is not configured.') {
    super(message);
    this.name = 'WatchmodeConfigError';
  }
}

export class WatchmodeUpstreamError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'WatchmodeUpstreamError';
    this.statusCode = statusCode;
  }
}

function getWatchmodeApiKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env?.WATCHMODE_API_KEY) {
      return process.env.WATCHMODE_API_KEY.trim();
    }
  } catch {}
  return '';
}

function getTmdbApiKey(): string {
  try {
    if (typeof process !== 'undefined') {
      const k = process.env?.TMDB_API_KEY || process.env?.VITE_TMDB_API_KEY;
      if (k && k.trim()) return k.trim();
    }
  } catch {}
  return DEFAULT_TMDB_API_KEY;
}

export function isWatchmodeConfigured(): boolean {
  return Boolean(getTmdbApiKey() || getWatchmodeApiKey());
}

function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function safeWatchmodeImageUrl(raw: unknown): string | null {
  return safeHttpUrl(raw);
}

function buildWatchmodeCdnPoster(wmId: number): string | null {
  return Number.isFinite(wmId) && wmId > 0 ? `https://cdn.watchmode.com/posters/0${wmId}_poster_w342.jpg` : null;
}

function buildWatchmodeCdnBackdrop(wmId: number): string | null {
  return Number.isFinite(wmId) && wmId > 0 ? `https://cdn.watchmode.com/backdrops/0${wmId}_bd_w780.jpg` : null;
}

function isTmdbImageUrl(u: string | null | undefined): boolean {
  return Boolean(u && /image\.tmdb\.org/i.test(u));
}

function buildWatchmodeArtworkProxy(
  primary: string | null,
  wmId?: number,
  kind: 'poster' | 'backdrop' = 'poster',
  fallback?: string | null
): string | null {
  if (!primary) return null;
  if (primary.startsWith('/api/watchmode/artwork')) return primary;
  const qs = new URLSearchParams({ u: primary });
  if (wmId && Number.isFinite(wmId) && wmId > 0) {
    qs.set('wm', String(wmId));
    qs.set('kind', kind);
  }
  if (fallback && fallback !== primary && !isTmdbImageUrl(fallback) && /^https?:\/\//i.test(fallback)) {
    qs.set('fb', fallback);
  }
  return `/api/watchmode/artwork?${qs.toString()}`;
}

function buildTitleLogoProxy(imdbId?: string, tmdbId?: number | string): string | null {
  const cleanImdb = imdbId && /^tt\d{4,12}$/i.test(imdbId) ? imdbId.toLowerCase() : null;
  const tmdbNum = tmdbId ? Number(tmdbId) : null;
  const hasTmdb = tmdbNum && Number.isFinite(tmdbNum) && tmdbNum > 0;

  if (cleanImdb) {
    const qs = new URLSearchParams({
      u: `https://live.metahub.space/logo/medium/${cleanImdb}/img`,
      fb: hasTmdb
        ? `https://images.metahub.space/logo/medium/tmdb:${tmdbNum}/img`
        : `https://images.metahub.space/logo/medium/${cleanImdb}/img`,
    });
    return `/api/watchmode/artwork?${qs.toString()}`;
  }

  if (hasTmdb) {
    const qs = new URLSearchParams({
      u: `https://images.metahub.space/logo/medium/tmdb:${tmdbNum}/img`,
      fb: `https://live.metahub.space/logo/medium/tmdb:${tmdbNum}/img`,
    });
    return `/api/watchmode/artwork?${qs.toString()}`;
  }

  return null;
}

function buildCatalogArtworkUrl(opts: {
  imdbId?: string | null;
  wmId?: number | null;
  tmdbId?: number | null;
  rawBackdrop?: string | null;
}): string | null {
  const wmId = opts.wmId && Number.isFinite(Number(opts.wmId)) && Number(opts.wmId) > 0 ? Number(opts.wmId) : 0;
  const imdbId = opts.imdbId && /^tt\d{4,12}$/i.test(opts.imdbId) ? opts.imdbId.toLowerCase() : null;
  const tmdbId = opts.tmdbId && Number.isFinite(Number(opts.tmdbId)) && Number(opts.tmdbId) > 0 ? Number(opts.tmdbId) : 0;

  if (wmId === 1168153 || imdbId === 'tt0099785') {
    return '/assets/aistudio/bCFhGBYSLFSVdZmBZ6sENhMmi2Z_5a92530f.jpg';
  }

  const wmCdnPoster = wmId ? buildWatchmodeCdnPoster(wmId) : null;
  const wmCdnBackdrop = wmId ? buildWatchmodeCdnBackdrop(wmId) : null;
  const metahubBg = imdbId ? `https://live.metahub.space/background/medium/${imdbId}/img` : null;
  const metahubBgAlt = imdbId ? `https://images.metahub.space/background/medium/${imdbId}/img` : null;
  const safeRaw = opts.rawBackdrop && !isTmdbImageUrl(opts.rawBackdrop) ? safeHttpUrl(opts.rawBackdrop) : null;
  const tmdbMetahub = tmdbId ? `https://images.metahub.space/background/medium/tmdb:${tmdbId}/img` : null;

  const primary = metahubBg || wmCdnBackdrop || safeRaw || wmCdnPoster || tmdbMetahub;
  const fallback =
    wmCdnBackdrop && wmCdnBackdrop !== primary
      ? wmCdnBackdrop
      : metahubBgAlt && metahubBgAlt !== primary
        ? metahubBgAlt
        : wmCdnPoster && wmCdnPoster !== primary
          ? wmCdnPoster
          : tmdbMetahub && tmdbMetahub !== primary
            ? tmdbMetahub
            : null;

  return buildWatchmodeArtworkProxy(primary, wmId || undefined, 'backdrop', fallback);
}

export type StreamingArtProvider = 'disney+' | 'hulu' | 'max' | 'netflix' | 'paramount+' | 'appletv';

export async function resolveStreamingArtworkBatch(
  _entries: Array<{ id?: string | number; wmId?: number | null; type?: 'movie' | 'tv' }>,
  _preferProvider?: string | null
): Promise<
  Record<
    string,
    {
      backdrop_path: string;
      provider_artwork_url: string;
      provider_artwork_source: StreamingArtProvider;
    }
  >
> {
  return {};
}

export function getCachedWatchmodeArtworkUrl(wmId: number, _kind: 'poster' | 'backdrop' = 'poster'): string | null {
  if (!Number.isFinite(wmId) || wmId <= 0) return null;
  const cachedRaw = getCachedWatchmodeDetailRaw(wmId, false);
  const imdbId =
    (cachedRaw?.imdb_id && /^tt\d{4,12}$/i.test(cachedRaw.imdb_id) ? String(cachedRaw.imdb_id).toLowerCase() : null) ||
    idLookupCache.get(`wm:${wmId}`)?.imdbId ||
    null;
  if (imdbId) return `https://live.metahub.space/background/medium/${imdbId}/img`;
  return buildWatchmodeCdnBackdrop(wmId) || buildWatchmodeCdnPoster(wmId);
}

function normalizeDateIso(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return null;
}

function isTvType(rawType: unknown): boolean {
  const t = String(rawType || '').toLowerCase();
  return t === 'tv' || t === 'tv_series' || t === 'tv_miniseries' || t === 'tv_special' || t === 'tvseries';
}

interface CacheEntry<T> {
  at: number;
  ttl: number;
  value: T;
}

const TTL = {
  GENRES: 30 * 24 * 60 * 60 * 1000,
  SOURCES_LIST: 30 * 24 * 60 * 60 * 1000,
  ID_MAP: 30 * 24 * 60 * 60 * 1000,
  DETAILS: 7 * 24 * 60 * 60 * 1000,
  TITLE_SOURCES: 7 * 24 * 60 * 60 * 1000,
  SEASONS: 3 * 24 * 60 * 60 * 1000,
  EPISODES: 3 * 24 * 60 * 60 * 1000,
  CAST: 7 * 24 * 60 * 60 * 1000,
  LIST: 6 * 60 * 60 * 1000,
  RELEASES: 6 * 60 * 60 * 1000,
  SEARCH: 2 * 60 * 60 * 1000,
};

const STALE_MAX_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_MEM_CACHE = 8000;
const MAX_DISK_API_ENTRIES = 4000;
const MAX_DISK_ID_ENTRIES = 15000;

function resolveWmCacheFile(): string {
  const localDir = path.join(process.cwd(), '.cache');
  try {
    fs.mkdirSync(localDir, { recursive: true });
    return path.join(localDir, 'frosthub-watchmode-cache.json');
  } catch {
    return path.join(os.tmpdir(), 'frosthub-watchmode-cache.json');
  }
}

const WM_DISK_CACHE_FILE = resolveWmCacheFile();
const WM_TMP_FALLBACK_FILE = path.join(os.tmpdir(), 'frosthub-watchmode-cache.json');

const apiCache = new Map<string, CacheEntry<any>>();
const inflight = new Map<string, Promise<any>>();
const resolveInflight = new Map<string, Promise<number | null>>();
const idLookupCache = new Map<string, { at: number; wmId: number; tmdbId?: number | null; imdbId?: string | null; mediaType?: 'movie' | 'tv' }>();
const sourceLogoCache = new Map<string, { at: number; map: Map<number, string> }>();

let wmDiskLoaded = false;
let wmDiskSaveTimer: ReturnType<typeof setTimeout> | null = null;

// Watchmode outbound limiter (used strictly for optional source / Watchmode CDN ID enrichment)
const MAX_WM_CONCURRENCY = 2;
const WM_MIN_GAP_MS = 180;
let wmActiveRequests = 0;
let wmLastDispatchAt = 0;
let wmRateLimitUntil = 0;
let wmConsecutive429s = 0;
const wmQueue: Array<() => void> = [];

function isWatchmodeCoolingDown(): boolean {
  return Date.now() < wmRateLimitUntil;
}

function noteWatchmode429(retryAfterHeader?: string | null): number {
  wmConsecutive429s = Math.min(wmConsecutive429s + 1, 5);
  let waitMs = Math.min(30_000, 3_000 * Math.pow(2, wmConsecutive429s - 1));
  if (retryAfterHeader) {
    const secs = Number(retryAfterHeader);
    if (Number.isFinite(secs) && secs > 0) {
      waitMs = Math.min(30_000, Math.max(1000, secs * 1000));
    } else {
      const parsed = Date.parse(retryAfterHeader);
      if (!Number.isNaN(parsed) && parsed > Date.now()) {
        waitMs = Math.min(30_000, Math.max(1000, parsed - Date.now()));
      }
    }
  }
  wmRateLimitUntil = Math.max(wmRateLimitUntil, Date.now() + waitMs);
  return waitMs;
}

function drainWmQueue(): void {
  while (wmActiveRequests < MAX_WM_CONCURRENCY && wmQueue.length > 0) {
    const next = wmQueue.shift();
    if (!next) break;
    next();
  }
}

async function runInWmQueue<T>(fn: () => Promise<T>): Promise<T> {
  await new Promise<void>((resolve) => {
    const start = () => {
      wmActiveRequests++;
      const now = Date.now();
      const gap = Math.max(0, WM_MIN_GAP_MS - (now - wmLastDispatchAt));
      wmLastDispatchAt = now + gap;
      if (gap > 0) setTimeout(resolve, gap);
      else resolve();
    };
    if (wmActiveRequests < MAX_WM_CONCURRENCY && wmQueue.length === 0) start();
    else wmQueue.push(start);
  });
  try {
    return await fn();
  } finally {
    wmActiveRequests = Math.max(0, wmActiveRequests - 1);
    drainWmQueue();
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function ensureWmDiskLoaded(): void {
  if (wmDiskLoaded) return;
  wmDiskLoaded = true;
  const candidates =
    WM_DISK_CACHE_FILE === WM_TMP_FALLBACK_FILE
      ? [WM_DISK_CACHE_FILE]
      : [WM_DISK_CACHE_FILE, WM_TMP_FALLBACK_FILE];
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as {
        api?: Record<string, CacheEntry<any>>;
        ids?: Record<string, { at: number; wmId: number; tmdbId?: number | null; imdbId?: string | null; mediaType?: 'movie' | 'tv' }>;
      };
      const now = Date.now();
      if (raw?.api) {
        for (const [k, v] of Object.entries(raw.api)) {
          if (v && typeof v.at === 'number' && typeof v.ttl === 'number' && now - v.at < Math.max(v.ttl, STALE_MAX_MS)) {
            if (!apiCache.has(k)) apiCache.set(k, v);
          }
        }
      }
      if (raw?.ids) {
        for (const [k, v] of Object.entries(raw.ids)) {
          if (v && typeof v.at === 'number' && v.wmId && now - v.at < TTL.ID_MAP) {
            if (!idLookupCache.has(k)) idLookupCache.set(k, v);
          }
        }
      }
    } catch {}
  }
}

function scheduleWmDiskSave(): void {
  if (wmDiskSaveTimer) return;
  wmDiskSaveTimer = setTimeout(() => {
    wmDiskSaveTimer = null;
    try {
      const apiObj: Record<string, CacheEntry<any>> = {};
      for (const [k, v] of Array.from(apiCache.entries()).slice(-MAX_DISK_API_ENTRIES)) {
        apiObj[k] = v;
      }
      const idObj: Record<string, any> = {};
      for (const [k, v] of Array.from(idLookupCache.entries()).slice(-MAX_DISK_ID_ENTRIES)) {
        idObj[k] = v;
      }
      fs.writeFile(WM_DISK_CACHE_FILE, JSON.stringify({ api: apiObj, ids: idObj }), () => {});
    } catch {}
  }, 2000);
  if (typeof (wmDiskSaveTimer as any).unref === 'function') {
    (wmDiskSaveTimer as any).unref();
  }
}

function getCacheEntry<T>(key: string): { value: T; fresh: boolean } | null {
  ensureWmDiskLoaded();
  const entry = apiCache.get(key);
  if (!entry) return null;
  const age = Date.now() - entry.at;
  if (age > Math.max(entry.ttl, STALE_MAX_MS)) {
    apiCache.delete(key);
    return null;
  }
  return { value: entry.value as T, fresh: age <= entry.ttl };
}

function setCached<T>(key: string, value: T, ttl: number): void {
  apiCache.delete(key);
  apiCache.set(key, { at: Date.now(), ttl, value });
  while (apiCache.size > MAX_MEM_CACHE) {
    const oldest = apiCache.keys().next().value;
    if (!oldest) break;
    apiCache.delete(oldest);
  }
  scheduleWmDiskSave();
}

function rememberIdLinks(item: {
  id?: number | string;
  watchmode_id?: number | string;
  imdb_id?: string | null;
  tmdb_id?: number | string | null;
  tmdb_type?: string | null;
  type?: string | null;
}) {
  ensureWmDiskLoaded();
  const wmId = Number(item.watchmode_id ?? item.id);
  const mediaType: 'movie' | 'tv' = isTvType(item.tmdb_type || item.type) ? 'tv' : 'movie';
  const imdbId = item.imdb_id && /^tt\d{4,12}$/i.test(item.imdb_id) ? item.imdb_id.toLowerCase() : null;
  const tmdbNum = item.tmdb_id && Number.isFinite(Number(item.tmdb_id)) && Number(item.tmdb_id) > 0 ? Number(item.tmdb_id) : null;
  if (Number.isFinite(wmId) && wmId > 0) {
    const rec = { at: Date.now(), wmId, tmdbId: tmdbNum, imdbId, mediaType };
    idLookupCache.set(`wm:${wmId}`, rec);
    if (imdbId) idLookupCache.set(`imdb:${imdbId}`, rec);
    if (tmdbNum) {
      idLookupCache.set(`tmdb:${mediaType}:${tmdbNum}`, rec);
      idLookupCache.set(`tmdb:any:${tmdbNum}`, rec);
    }
  }
  if (idLookupCache.size > 12000) {
    const oldest = idLookupCache.keys().next().value;
    if (oldest) idLookupCache.delete(oldest);
  }
}

async function fetchAndCacheWatchmode<T>(urlStr: string, cacheKey: string, apiKey: string, ttl: number): Promise<T> {
  const existing = inflight.get(cacheKey);
  if (existing) return existing as Promise<T>;

  const p = runInWmQueue(async (): Promise<T> => {
    const stale = getCacheEntry<T>(cacheKey);
    const maxAttempts = 2;
    let lastError: WatchmodeUpstreamError | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let resp: Response;
      try {
        resp = await fetch(urlStr, {
          headers: { 'X-API-Key': apiKey, Accept: 'application/json' },
          signal: AbortSignal.timeout(7000),
        });
      } catch (err: any) {
        if (stale) return stale.value;
        lastError = new WatchmodeUpstreamError(err?.message || 'Watchmode network error', 502);
        if (attempt < maxAttempts - 1) {
          await sleep(300);
          continue;
        }
        throw lastError;
      }

      if (resp.status === 429) {
        noteWatchmode429(resp.headers.get('retry-after'));
        if (stale) return stale.value;
        throw new WatchmodeUpstreamError('Watchmode rate limit reached', 429);
      }

      if (!resp.ok) {
        if (stale && resp.status >= 500) return stale.value;
        throw new WatchmodeUpstreamError(`Watchmode request failed (${resp.status})`, resp.status === 404 ? 404 : 502);
      }

      wmConsecutive429s = 0;
      const data = (await resp.json()) as T;
      setCached(cacheKey, data, ttl);
      return data;
    }

    if (stale) return stale.value;
    throw lastError || new WatchmodeUpstreamError('Watchmode temporarily unavailable', 429);
  }).finally(() => {
    inflight.delete(cacheKey);
  });

  inflight.set(cacheKey, p);
  return p;
}

async function watchmodeFetch<T>(pathStr: string, params: Record<string, string | number | undefined>, ttl: number): Promise<T> {
  const apiKey = getWatchmodeApiKey();
  if (!apiKey) throw new WatchmodeConfigError();

  const url = new URL(`${WATCHMODE_BASE}${pathStr}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      url.searchParams.set(k, String(v));
    }
  }
  const cacheKey = url.pathname + url.search;
  const cached = getCacheEntry<T>(cacheKey);
  if (cached) {
    if (!cached.fresh && !inflight.has(cacheKey) && !isWatchmodeCoolingDown()) {
      void fetchAndCacheWatchmode<T>(url.toString(), cacheKey, apiKey, ttl).catch(() => {});
    }
    return cached.value;
  }

  if (isWatchmodeCoolingDown()) {
    throw new WatchmodeUpstreamError('Watchmode cooling down after 429', 429);
  }

  return fetchAndCacheWatchmode<T>(url.toString(), cacheKey, apiKey, ttl);
}

async function tmdbFetch<T>(
  pathStr: string,
  params: Record<string, string | number | undefined> = {},
  ttl = TTL.LIST
): Promise<T> {
  const apiKey = getTmdbApiKey();
  const url = new URL(`${TMDB_BASE}${pathStr}`);
  url.searchParams.set('api_key', apiKey);
  if (!url.searchParams.has('language')) url.searchParams.set('language', 'en-US');
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      url.searchParams.set(k, String(v));
    }
  }
  // Never store API key in cache key
  const cleanUrlForKey = new URL(url.toString());
  cleanUrlForKey.searchParams.delete('api_key');
  const cacheKey = `/tmdb_v3${cleanUrlForKey.pathname}${cleanUrlForKey.search}`;

  const cached = getCacheEntry<T>(cacheKey);
  if (cached) {
    if (!cached.fresh && !inflight.has(cacheKey)) {
      void fetch(url.toString(), { signal: AbortSignal.timeout(6000) })
        .then(async (r) => {
          if (r.ok) {
            const json = (await r.json()) as T;
            setCached(cacheKey, json, ttl);
          }
        })
        .catch(() => {});
    }
    return cached.value;
  }

  const existing = inflight.get(cacheKey);
  if (existing) return existing as Promise<T>;

  const p = (async (): Promise<T> => {
    const resp = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) {
      throw new WatchmodeUpstreamError(`TMDB request failed (${resp.status})`, resp.status === 404 ? 404 : 502);
    }
    const data = (await resp.json()) as T;
    setCached(cacheKey, data, ttl);
    return data;
  })().finally(() => {
    inflight.delete(cacheKey);
  });

  inflight.set(cacheKey, p);
  return p;
}

function getCachedWatchmodeDetailRaw(wmId: number, requireSources = false): any | null {
  ensureWmDiskLoaded();
  const prefixV1 = `/v1/title/${wmId}/details/`;
  const prefixLegacy = `/title/${wmId}/details/`;
  let fallback: any | null = null;
  for (const [key, entry] of apiCache.entries()) {
    if (
      (key.startsWith(prefixV1) || key.startsWith(prefixLegacy)) &&
      Date.now() - entry.at < Math.max(entry.ttl, STALE_MAX_MS)
    ) {
      if (Array.isArray(entry.value?.sources)) return entry.value;
      fallback = entry.value;
    }
  }
  return requireSources ? null : fallback;
}

export interface WatchmodeSourceItem {
  source_id: number;
  name: string;
  type: string;
  region: string;
  web_url: string | null;
  format: string | null;
  price: number | null;
  seasons?: number | null;
  episodes?: number | null;
  logo_100px?: string | null;
}

export interface WatchmodeTitleSummary {
  id: string;
  watchmode_id: number;
  imdb_id?: string;
  tmdb_id?: number;
  title: string;
  name: string;
  original_title?: string;
  original_name?: string;
  tagline?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  logo_path?: string | null;
  provider_artwork_url?: string | null;
  provider_artwork_source?: StreamingArtProvider | null;
  media_type: 'movie' | 'tv';
  release_date?: string;
  first_air_date?: string;
  digital_release_date?: string | null;
  theatrical_release_date?: string | null;
  end_year?: number | null;
  vote_average: number;
  vote_count: number;
  critic_score?: number | null;
  popularity?: number;
  content_rating?: string | null;
  genres?: { id: number; name: string }[];
  runtime?: number;
  number_of_seasons?: number;
  number_of_episodes?: number;
  networks?: string[];
  trailer?: string | null;
  trailer_thumbnail?: string | null;
  will_you_like_this?: string | null;
  review_summary?: string | null;
  similar_titles?: number[];
  sources?: WatchmodeSourceItem[];
  seasons?: {
    id: number;
    name: string;
    season_number: number;
    episode_count: number;
    poster_path: string | null;
    overview?: string;
    air_date?: string;
  }[];
}

export interface WatchmodeEpisode {
  id: number | string;
  name: string;
  overview: string;
  episode_number: number;
  season_number: number;
  still_path: string | null;
  air_date: string;
  runtime?: number;
  vote_average?: number;
  imdb_id?: string | null;
  sources?: WatchmodeSourceItem[];
}

export interface WatchmodeCastMember {
  id: number;
  name: string;
  character: string;
  type: 'Cast' | 'Crew' | string;
  profile_path: string | null;
  episode_count?: number;
  order?: number;
}

// Strict filter eliminating fake stubs, DVD mini-collections, special editions, audiobooks, fan videos & YouTube filler
const NON_MOVIE_JUNK_TITLE_RE =
  /\b(the\s+musical|musical|special\s+edition|collector'?s?\s+edition|anniversary\s+edition|extended\s+(?:cut|edition)|director'?s?\s+cut|mini[\s-]movies?|movie\s+collection|mini\s+movie\s+collections?|bonus\s+(?:features?|disc|content)|making\s+(?:of|the|season\b)|behind\s+the\s+scenes|featurette|fan\s+(?:film|edit|cut)|unofficial|read[\s-]along|audiobook|sing[\s-]along|let'?s\s+play|stage\s+show|live\s+on\s+stage|theatre\s+version|stage\s+version|fireplace|yule\s+log|official\s+podcast)\b/i;

function isNonMovieOrJunkTitle(title: string | undefined | null): boolean {
  if (!title) return true;
  const cleaned = String(title).replace(/[\u200e\u200f\ufeff]/g, '').trim();
  if (!cleaned) return true;
  return NON_MOVIE_JUNK_TITLE_RE.test(cleaned);
}

function isAuthenticCinemaEntry(
  item: {
    title?: string;
    voteCount?: number;
    popularity?: number;
    hasPoster?: boolean;
    hasBackdrop?: boolean;
    releaseDate?: string;
  },
  allowSearchRelaxed = false
): boolean {
  if (!item.title || isNonMovieOrJunkTitle(item.title)) return false;
  if (!item.hasPoster) return false;
  if (!allowSearchRelaxed && !item.hasBackdrop) return false;
  if (!item.releaseDate) return false;

  const vc = item.voteCount ?? 0;
  const pop = item.popularity ?? 0;
  const todayIso = new Date().toISOString().slice(0, 10);
  const rel = item.releaseDate.slice(0, 10);

  // Exclude unverified future placeholder entries with 0 votes
  if (rel > todayIso && vc < 5 && pop < 20) return false;

  // On explicit user search, allow real TV/game shows (e.g. Wheel of Fortune, Jeopardy!,
  // Family Feud, The Price Is Right) and classic/niche movies that have artwork + real audience activity.
  if (allowSearchRelaxed) {
    if (vc >= 15 || pop >= 6) return true;
    if (item.hasBackdrop && (vc >= 5 || pop >= 3)) return true;
    return false;
  }

  // Exclude YouTube uploads, obscure home videos, VHS storybooks, TV one-off filler on curated shelves:
  // require >= 100 real audience votes, or recent release (within 21 days) with >= 25 votes & >= 18 popularity.
  if (vc >= 100) return true;

  const relMs = Date.parse(rel);
  if (!Number.isNaN(relMs)) {
    const daysSinceRelease = (Date.now() - relMs) / 86_400_000;
    if (daysSinceRelease >= -14 && daysSinceRelease <= 21 && vc >= 25 && pop >= 18) {
      return true;
    }
  }
  return false;
}

function normalizeTitleDedupeKey(raw: string): string {
  return String(raw || '')
    .replace(/[\u200e\u200f\ufeff]/g, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function dedupeDominantTitles(items: WatchmodeTitleSummary[]): WatchmodeTitleSummary[] {
  const maxVotesByKey = new Map<string, number>();
  for (const item of items) {
    const k = `${item.media_type}:${normalizeTitleDedupeKey(item.title || item.name)}`;
    const prev = maxVotesByKey.get(k) || 0;
    if ((item.vote_count || 0) > prev) maxVotesByKey.set(k, item.vote_count || 0);
  }
  return items.filter((item) => {
    const k = `${item.media_type}:${normalizeTitleDedupeKey(item.title || item.name)}`;
    const maxV = maxVotesByKey.get(k) || 0;
    const vc = item.vote_count || 0;
    // Keep any major hit (>= 500 votes, e.g. both 1966 and 2000 Grinch), drop small homonyms (< 12% of hit's votes)
    if (maxV >= 500 && vc < 400 && vc < maxV * 0.12) return false;
    return true;
  });
}

function lookupCachedIdsForTmdb(tmdbId: number, mediaType: 'movie' | 'tv'): { wmId: number; imdbId?: string } {
  ensureWmDiskLoaded();
  const byTyped = idLookupCache.get(`tmdb:${mediaType}:${tmdbId}`);
  const byAny = idLookupCache.get(`tmdb:any:${tmdbId}`);
  const hit = byTyped || byAny;
  const cachedExt = getCacheEntry<{ imdb_id?: string }>(`/tmdb/${mediaType}/${tmdbId}/external_ids`);
  const imdbId = hit?.imdbId || cachedExt?.value?.imdb_id || undefined;
  return {
    wmId: hit?.wmId || 0,
    imdbId: imdbId && /^tt\d{4,12}$/i.test(imdbId) ? imdbId.toLowerCase() : undefined,
  };
}

async function fetchTmdbImdbId(tmdbId: number, mediaType: 'movie' | 'tv'): Promise<string | undefined> {
  if (!tmdbId || tmdbId <= 0) return undefined;
  const cacheKey = `/tmdb/${mediaType}/${tmdbId}/external_ids`;
  const hit = getCacheEntry<{ imdb_id?: string }>(cacheKey);
  if (hit && hit.fresh) return hit.value?.imdb_id;
  try {
    const json = await tmdbFetch<{ imdb_id?: string | null }>(`/${mediaType}/${tmdbId}/external_ids`, {}, TTL.DETAILS);
    const imdb = json?.imdb_id && /^tt\d{4,12}$/i.test(json.imdb_id) ? json.imdb_id.toLowerCase() : undefined;
    setCached(cacheKey, { imdb_id: imdb }, TTL.DETAILS);
    return imdb;
  } catch {
    return hit?.value?.imdb_id;
  }
}

async function enrichTmdbCards(
  rawResults: any[],
  forcedType?: 'movie' | 'tv',
  resolveMissingImdbLimit = 18,
  allowSearchRelaxed = false
): Promise<WatchmodeTitleSummary[]> {
  if (!Array.isArray(rawResults) || rawResults.length === 0) return [];

  const parsed = rawResults
    .map((r) => {
      const mt: 'movie' | 'tv' = forcedType || (r?.media_type === 'tv' || (!r?.title && r?.first_air_date) ? 'tv' : 'movie');
      const tmdbId = Number(r?.id ?? r?.tmdbId);
      const title = String(r?.title || r?.name || '').replace(/[\u200e\u200f\ufeff]/g, '').trim();
      const releaseDate = normalizeDateIso(mt === 'tv' ? (r?.first_air_date ?? r?.releaseDate) : (r?.release_date ?? r?.releaseDate)) || undefined;
      return {
        tmdbId,
        mediaType: mt,
        title,
        originalTitle: String(r?.original_title || r?.original_name || r?.originalTitle || '').trim() || undefined,
        overview: String(r?.overview || ''),
        releaseDate,
        voteAverage: typeof r?.vote_average === 'number' ? r.vote_average : typeof r?.voteAverage === 'number' ? r.voteAverage : 0,
        voteCount: typeof r?.vote_count === 'number' ? r.vote_count : typeof r?.voteCount === 'number' ? r.voteCount : 0,
        popularity: typeof r?.popularity === 'number' ? r.popularity : 0,
        hasPoster: r?.hasPoster !== undefined ? Boolean(r.hasPoster) : Boolean(r?.poster_path),
        hasBackdrop: r?.hasBackdrop !== undefined ? Boolean(r.hasBackdrop) : Boolean(r?.backdrop_path),
      };
    })
    .filter((item) => item.tmdbId > 0 && isAuthenticCinemaEntry(item, allowSearchRelaxed));

  // Deduplicate by mediaType:tmdbId
  const uniqueMap = new Map<string, typeof parsed[number]>();
  for (const item of parsed) {
    const key = `${item.mediaType}:${item.tmdbId}`;
    if (!uniqueMap.has(key)) uniqueMap.set(key, item);
  }
  const unique = Array.from(uniqueMap.values());

  // Resolve IMDb IDs in parallel for items missing from idLookupCache so Watchmode CDN + Metahub art work for every card
  const missingImdb = unique.filter((it) => !lookupCachedIdsForTmdb(it.tmdbId, it.mediaType).imdbId).slice(0, resolveMissingImdbLimit);
  if (missingImdb.length > 0) {
    await Promise.race([
      Promise.allSettled(
        missingImdb.map(async (it) => {
          const imdb = await fetchTmdbImdbId(it.tmdbId, it.mediaType).catch(() => undefined);
          if (imdb) {
            const existing = lookupCachedIdsForTmdb(it.tmdbId, it.mediaType);
            if (existing.wmId) {
              rememberIdLinks({ id: existing.wmId, watchmode_id: existing.wmId, imdb_id: imdb, tmdb_id: it.tmdbId, type: it.mediaType });
            }
          }
        })
      ),
      new Promise<void>((r) => setTimeout(r, 1400)),
    ]);
  }

  return unique.map((item) => {
    const { wmId, imdbId } = lookupCachedIdsForTmdb(item.tmdbId, item.mediaType);
    const cachedWmRaw = wmId ? getCachedWatchmodeDetailRaw(wmId, false) : null;
    const art = buildCatalogArtworkUrl({
      imdbId: imdbId || cachedWmRaw?.imdb_id,
      wmId,
      tmdbId: item.tmdbId,
      rawBackdrop: cachedWmRaw?.backdrop,
    });

    return {
      id: String(item.tmdbId),
      watchmode_id: wmId,
      imdb_id: imdbId,
      tmdb_id: item.tmdbId,
      title: item.title,
      name: item.title,
      original_title: item.originalTitle,
      original_name: item.originalTitle,
      overview: item.overview,
      poster_path: art,
      backdrop_path: art,
      logo_path: buildTitleLogoProxy(imdbId, item.tmdbId),
      provider_artwork_url: null,
      provider_artwork_source: null,
      media_type: item.mediaType,
      release_date: item.mediaType === 'movie' ? item.releaseDate : undefined,
      first_air_date: item.mediaType === 'tv' ? item.releaseDate : undefined,
      vote_average: item.voteAverage,
      vote_count: item.voteCount,
      popularity: item.popularity,
      critic_score: typeof cachedWmRaw?.critic_score === 'number' ? cachedWmRaw.critic_score : null,
      content_rating: cachedWmRaw?.us_rating ? String(cachedWmRaw.us_rating) : null,
    };
  });
}

function mapWatchmodeGenreParamToTmdb(raw: string | undefined, target: 'movie' | 'tv'): string | undefined {
  if (!raw) return undefined;
  const map = target === 'tv' ? WATCHMODE_TO_TMDB_TV_GENRE : WATCHMODE_TO_TMDB_MOVIE_GENRE;
  const parts = String(raw)
    .split(',')
    .map((p) => p.trim())
    .filter((p) => /^\d{1,6}$/.test(p));
  if (parts.length === 0) return undefined;
  const out = parts.map((p) => map[p] || p).join(',');
  return out || undefined;
}

function mapWatchmodeSourceParamToTmdb(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const s = String(raw).trim();
  if (!s) return undefined;
  if (WATCHMODE_SOURCE_TO_TMDB_PROVIDER[s]) return WATCHMODE_SOURCE_TO_TMDB_PROVIDER[s];
  const mapped = s
    .split(/[,|]/)
    .map((p) => p.trim())
    .filter((p) => /^\d{1,6}$/.test(p))
    .map((p) => WATCHMODE_SOURCE_TO_TMDB_PROVIDER[p] || p);
  return mapped.length > 0 ? Array.from(new Set(mapped)).join('|') : undefined;
}

export async function getWatchmodeGenres(): Promise<{ id: number; name: string; tmdb_id: number }[]> {
  return [
    { id: 1, name: 'Action', tmdb_id: 28 },
    { id: 2, name: 'Adventure', tmdb_id: 12 },
    { id: 3, name: 'Animation', tmdb_id: 16 },
    { id: 4, name: 'Comedy', tmdb_id: 35 },
    { id: 5, name: 'Crime', tmdb_id: 80 },
    { id: 6, name: 'Documentary', tmdb_id: 99 },
    { id: 7, name: 'Drama', tmdb_id: 18 },
    { id: 8, name: 'Family', tmdb_id: 10751 },
    { id: 9, name: 'Fantasy', tmdb_id: 14 },
    { id: 11, name: 'Horror', tmdb_id: 27 },
    { id: 13, name: 'Mystery', tmdb_id: 9648 },
    { id: 14, name: 'Romance', tmdb_id: 10749 },
    { id: 15, name: 'Science Fiction', tmdb_id: 878 },
    { id: 17, name: 'Thriller', tmdb_id: 53 },
  ];
}

export async function getWatchmodeSourcesCatalog(regions = 'US'): Promise<any[]> {
  if (getWatchmodeApiKey() && !isWatchmodeCoolingDown()) {
    try {
      const data = await watchmodeFetch<any[]>('/sources/', { regions }, TTL.SOURCES_LIST);
      if (Array.isArray(data)) {
        return data.map((s) => ({
          id: Number(s.id),
          name: String(s.name || ''),
          type: String(s.type || ''),
          logo_100px: safeHttpUrl(s.logo_100px),
          regions: Array.isArray(s.regions) ? s.regions : [],
        }));
      }
    } catch {}
  }
  return [];
}

function sanitizeRegions(raw?: string): string {
  const cleaned = String(raw || 'US')
    .toUpperCase()
    .split(',')
    .map((r) => r.trim())
    .filter((r) => /^[A-Z]{2}$/.test(r))
    .slice(0, 5);
  return cleaned.length > 0 ? cleaned.join(',') : 'US';
}

function formatSourcesArray(rawSources: any[] | undefined, sourceLogoMap?: Map<number, string>): WatchmodeSourceItem[] {
  if (!Array.isArray(rawSources)) return [];
  const seen = new Set<string>();
  const out: WatchmodeSourceItem[] = [];
  for (const s of rawSources) {
    const sid = Number(s?.source_id);
    if (!Number.isFinite(sid) || sid <= 0) continue;
    const type = String(s?.type || '');
    const region = String(s?.region || 'US');
    const dedupeKey = `${sid}:${type}:${region}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({
      source_id: sid,
      name: String(s?.name || 'Streaming'),
      type,
      region,
      web_url: safeHttpUrl(s?.web_url),
      format: s?.format ? String(s.format) : null,
      price: typeof s?.price === 'number' ? s.price : null,
      seasons: typeof s?.seasons === 'number' ? s.seasons : null,
      episodes: typeof s?.episodes === 'number' ? s.episodes : null,
      logo_100px: sourceLogoMap?.get(sid) || null,
    });
  }
  const typeRank: Record<string, number> = { sub: 0, free: 1, tve: 2, rent: 3, buy: 4 };
  out.sort((a, b) => (typeRank[a.type] ?? 9) - (typeRank[b.type] ?? 9));
  return out;
}

async function getSourceLogoMap(regions = 'US'): Promise<Map<number, string>> {
  const cleanRegions = sanitizeRegions(regions);
  const cached = sourceLogoCache.get(cleanRegions);
  if (cached && Date.now() - cached.at < TTL.SOURCES_LIST) return cached.map;

  const map = new Map<number, string>();
  try {
    const list = await getWatchmodeSourcesCatalog(cleanRegions);
    for (const s of list) {
      if (s.id && s.logo_100px) map.set(s.id, s.logo_100px);
    }
    if (map.size > 0) sourceLogoCache.set(cleanRegions, { at: Date.now(), map });
  } catch {}
  return map;
}

function formatTmdbWatchProvidersToSources(
  providersData: any,
  region = 'US',
  sourceLogoMap?: Map<number, string>
): WatchmodeSourceItem[] {
  const reg = providersData?.results?.[region] || providersData?.results?.US;
  if (!reg) return [];
  const rawLink = safeHttpUrl(reg.link);
  const out: WatchmodeSourceItem[] = [];
  const seen = new Set<string>();

  const pushBucket = (list: any[] | undefined, type: string) => {
    if (!Array.isArray(list)) return;
    for (const p of list) {
      const pid = Number(p?.provider_id);
      if (!pid) continue;
      const mapped = TMDB_PROVIDER_TO_WATCHMODE[pid];
      const sid = mapped ? mapped.sourceId : 100000 + pid;
      const name = mapped ? mapped.name : String(p?.provider_name || 'Streaming');
      const key = `${sid}:${type}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        source_id: sid,
        name,
        type,
        region,
        web_url: rawLink,
        format: 'HD',
        price: null,
        logo_100px: sourceLogoMap?.get(sid) || null,
      });
    }
  };

  pushBucket(reg.flatrate, 'sub');
  pushBucket(reg.free, 'free');
  pushBucket(reg.ads, 'free');
  pushBucket(reg.rent, 'rent');
  pushBucket(reg.buy, 'buy');
  return out;
}

export async function listWatchmodeTitles(params: {
  types?: string;
  sortBy?: string;
  genres?: string;
  sourceIds?: string;
  regions?: string;
  page?: number;
  limit?: number;
}): Promise<{
  titles: WatchmodeTitleSummary[];
  page: number;
  total_pages: number;
  total_results: number;
}> {
  const page = Math.max(1, Math.min(500, Number(params.page) || 1));
  const limit = Math.max(1, Math.min(100, Number(params.limit) || 24));
  const rawType = String(params.types || 'all').toLowerCase();
  const isMovieOnly = rawType.includes('movie') && !rawType.includes('tv') && !rawType.includes('all');
  const isTvOnly = (rawType === 'tv' || rawType.includes('tv_series')) && !rawType.includes('movie') && !rawType.includes('all');
  const sortTopRated = params.sortBy === 'relevance_desc' || params.sortBy === 'vote_average_desc';

  const watchProvider = mapWatchmodeSourceParamToTmdb(params.sourceIds);
  const region = sanitizeRegions(params.regions).split(',')[0] || 'US';

  let rawPool: any[] = [];
  let totalPages = 1;
  let totalResults = 0;

  if (!params.genres && !watchProvider && !sortTopRated && !isMovieOnly && !isTvOnly) {
    // Default "For you" feed -> TMDB Trending All Week
    const data = await tmdbFetch<{ results?: any[]; total_pages?: number; total_results?: number }>(
      '/trending/all/week',
      { page },
      TTL.LIST
    );
    rawPool = (Array.isArray(data?.results) ? data.results : []).filter(
      (r) => r?.media_type === 'movie' || r?.media_type === 'tv'
    );
    totalPages = Number(data?.total_pages || 1);
    totalResults = Number(data?.total_results || rawPool.length);
  } else if (isMovieOnly) {
    const movieGenres = mapWatchmodeGenreParamToTmdb(params.genres, 'movie');
    const data = await tmdbFetch<{ results?: any[]; total_pages?: number; total_results?: number }>(
      '/discover/movie',
      {
        page,
        sort_by: sortTopRated ? 'vote_average.desc' : 'popularity.desc',
        'vote_count.gte': sortTopRated ? 400 : 100,
        with_genres: movieGenres,
        with_watch_providers: watchProvider,
        watch_region: watchProvider ? region : undefined,
        include_adult: 'false',
      },
      TTL.LIST
    );
    rawPool = (Array.isArray(data?.results) ? data.results : []).map((r) => ({ ...r, media_type: 'movie' }));
    totalPages = Number(data?.total_pages || 1);
    totalResults = Number(data?.total_results || rawPool.length);
  } else if (isTvOnly) {
    const tvGenres = mapWatchmodeGenreParamToTmdb(params.genres, 'tv');
    const data = await tmdbFetch<{ results?: any[]; total_pages?: number; total_results?: number }>(
      '/discover/tv',
      {
        page,
        sort_by: sortTopRated ? 'vote_average.desc' : 'popularity.desc',
        'vote_count.gte': sortTopRated ? 250 : 100,
        with_genres: tvGenres,
        with_watch_providers: watchProvider,
        watch_region: watchProvider ? region : undefined,
        include_adult: 'false',
      },
      TTL.LIST
    );
    rawPool = (Array.isArray(data?.results) ? data.results : []).map((r) => ({ ...r, media_type: 'tv' }));
    totalPages = Number(data?.total_pages || 1);
    totalResults = Number(data?.total_results || rawPool.length);
  } else {
    // Mixed Movie + TV feed (Top Rated, Genre filter across all, or Provider filter across all)
    const movieGenres = mapWatchmodeGenreParamToTmdb(params.genres, 'movie');
    const tvGenres = mapWatchmodeGenreParamToTmdb(params.genres, 'tv');
    const [mData, tvData] = await Promise.all([
      tmdbFetch<{ results?: any[]; total_pages?: number; total_results?: number }>(
        sortTopRated && !movieGenres && !watchProvider ? '/movie/top_rated' : '/discover/movie',
        {
          page,
          sort_by: sortTopRated ? 'vote_average.desc' : 'popularity.desc',
          'vote_count.gte': sortTopRated ? 400 : 100,
          with_genres: movieGenres,
          with_watch_providers: watchProvider,
          watch_region: watchProvider ? region : undefined,
          include_adult: 'false',
        },
        TTL.LIST
      ).catch(() => null),
      tmdbFetch<{ results?: any[]; total_pages?: number; total_results?: number }>(
        sortTopRated && !tvGenres && !watchProvider ? '/tv/top_rated' : '/discover/tv',
        {
          page,
          sort_by: sortTopRated ? 'vote_average.desc' : 'popularity.desc',
          'vote_count.gte': sortTopRated ? 250 : 100,
          with_genres: tvGenres,
          with_watch_providers: watchProvider,
          watch_region: watchProvider ? region : undefined,
          include_adult: 'false',
        },
        TTL.LIST
      ).catch(() => null),
    ]);
    const mRows = (Array.isArray(mData?.results) ? mData!.results : []).map((r) => ({ ...r, media_type: 'movie' }));
    const tRows = (Array.isArray(tvData?.results) ? tvData!.results : []).map((r) => ({ ...r, media_type: 'tv' }));
    const maxLen = Math.max(mRows.length, tRows.length);
    for (let i = 0; i < maxLen; i++) {
      if (mRows[i]) rawPool.push(mRows[i]);
      if (tRows[i]) rawPool.push(tRows[i]);
    }
    rawPool.sort((a, b) =>
      sortTopRated
        ? (b.vote_average || 0) - (a.vote_average || 0)
        : (b.popularity || 0) - (a.popularity || 0)
    );
    totalPages = Math.max(Number(mData?.total_pages || 1), Number(tvData?.total_pages || 1));
    totalResults = Number(mData?.total_results || 0) + Number(tvData?.total_results || 0);
  }

  const enriched = await enrichTmdbCards(rawPool.slice(0, limit + 8), undefined, 24);
  const titles = enriched.slice(0, limit);

  return {
    titles,
    page,
    total_pages: Math.max(1, totalPages),
    total_results: totalResults || titles.length,
  };
}

export async function getWatchmodeReleases(params: {
  types?: string;
  limit?: number;
  regions?: string;
  sourceIds?: string;
}): Promise<{ releases: WatchmodeTitleSummary[] }> {
  const limit = Math.max(1, Math.min(60, Number(params.limit) || 24));
  const rawType = String(params.types || 'all').toLowerCase();
  const [mRes, tvRes] = await Promise.all([
    rawType === 'tv'
      ? Promise.resolve(null)
      : tmdbFetch<{ results?: any[] }>('/movie/now_playing', { page: 1, region: 'US' }, TTL.RELEASES).catch(() => null),
    rawType === 'movie' || rawType === 'movies'
      ? Promise.resolve(null)
      : tmdbFetch<{ results?: any[] }>('/tv/on_the_air', { page: 1 }, TTL.RELEASES).catch(() => null),
  ]);
  const pool = [
    ...(Array.isArray(mRes?.results) ? mRes!.results.map((r) => ({ ...r, media_type: 'movie' })) : []),
    ...(Array.isArray(tvRes?.results) ? tvRes!.results.map((r) => ({ ...r, media_type: 'tv' })) : []),
  ].sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

  const releases = (await enrichTmdbCards(pool.slice(0, limit + 6), undefined, 24)).slice(0, limit);
  return { releases };
}

function normalizeSearchTokens(raw: string): string[] {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function parseSearchQueryParts(raw: string): {
  clean: string;
  titleQuery: string;
  targetYear: number | null;
  qTokens: string[];
} {
  const clean = String(raw || '').trim().slice(0, 120);
  const tokens = normalizeSearchTokens(clean);
  if (tokens.length >= 2) {
    const yearIdx = tokens.findIndex((t) => /^(19\d{2}|20[0-3]\d)$/.test(t));
    if (yearIdx >= 0) {
      const targetYear = Number(tokens[yearIdx]);
      const rest = tokens.filter((_, idx) => idx !== yearIdx);
      if (rest.length > 0) {
        return {
          clean,
          titleQuery: rest.join(' '),
          targetYear,
          qTokens: rest,
        };
      }
    }
  }
  return {
    clean,
    titleQuery: clean,
    targetYear: null,
    qTokens: tokens,
  };
}

function damerauLevenshtein(a: string, b: string, maxDist = 2): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist && i < la) {
      // Allow trailing insertions/deletions only if bounded
    }
  }
  return dp[la][lb];
}

function fuzzyTokenSimilarity(word: string, qt: string): number {
  if (!word || !qt) return 0;
  if (word === qt) return 1;
  if (word.startsWith(qt)) return 0.94;
  if (qt.length >= 3 && word.includes(qt)) return 0.72;
  if (qt.length < 4) return 0;

  const maxEdits = qt.length <= 6 ? 1 : 2;
  // Require first letter match for short tokens to prevent false positives (e.g. "bar" vs "car")
  if (qt.length <= 5 && word[0] !== qt[0]) return 0;

  const fullDist = damerauLevenshtein(word, qt, maxEdits);
  if (fullDist <= maxEdits) {
    return fullDist === 1 ? 0.68 : 0.54;
  }

  // Compare against prefix of longer word (e.g. "avend" vs prefix of "avengers")
  if (word.length > qt.length) {
    for (const sliceLen of [qt.length, qt.length + 1]) {
      if (sliceLen <= word.length) {
        const pref = word.slice(0, sliceLen);
        const prefDist = damerauLevenshtein(pref, qt, 1);
        if (prefDist <= 1 && word[0] === qt[0]) {
          return 0.6;
        }
      }
    }
  }
  return 0;
}

function scorePartialTitleMatch(title: string, altTitle: string | undefined, query: string): number {
  const { qTokens } = parseSearchQueryParts(query);
  if (qTokens.length === 0) return 0;

  const scoreSingle = (text: string): number => {
    const cleanText = String(text || '')
      .replace(/[\u200e\u200f\ufeff]/g, '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) return 0;
    const words = cleanText.split(' ');
    const cleanQuery = qTokens.join(' ');
    const articleStripped = cleanText.replace(/^(the|a|an)\s+/, '').trim();
    const compactText = cleanText.replace(/\s+/g, '');
    const compactArticle = articleStripped.replace(/\s+/g, '');
    const compactQuery = qTokens.join('');

    if (cleanText === cleanQuery) return 1200;
    if (articleStripped && articleStripped === cleanQuery) return 1140;
    if (compactText === compactQuery || (compactArticle && compactArticle === compactQuery)) return 1080;
    if (cleanText.startsWith(cleanQuery) && words.length <= qTokens.length + 1) return 960;
    if (articleStripped && articleStripped.startsWith(cleanQuery) && articleStripped.split(' ').length <= qTokens.length + 1) {
      return 930;
    }
    if (compactQuery.length >= 4 && (compactText.startsWith(compactQuery) || compactArticle.startsWith(compactQuery))) {
      return 860;
    }

    let exactOrPrefixHits = 0;
    let fuzzySum = 0;
    let fuzzyUsed = 0;
    let lastWordIdx = -1;
    let inOrder = true;

    for (const qt of qTokens) {
      let matchedIdx = words.findIndex((w, idx) => idx > lastWordIdx && w.startsWith(qt));
      if (matchedIdx >= 0) {
        exactOrPrefixHits++;
        fuzzySum += words[matchedIdx] === qt ? 1.0 : 0.94;
        lastWordIdx = matchedIdx;
        continue;
      }

      matchedIdx = words.findIndex((w) => w.startsWith(qt));
      if (matchedIdx >= 0) {
        exactOrPrefixHits++;
        fuzzySum += words[matchedIdx] === qt ? 1.0 : 0.92;
        inOrder = false;
        continue;
      }

      // Check substring or typo-tolerant match across words
      let bestSim = 0;
      let bestIdx = -1;
      for (let i = 0; i < words.length; i++) {
        const sim = fuzzyTokenSimilarity(words[i], qt);
        if (sim > bestSim) {
          bestSim = sim;
          bestIdx = i;
        }
      }

      if (bestSim > 0 && bestIdx >= 0) {
        fuzzyUsed++;
        fuzzySum += bestSim;
        if (bestIdx <= lastWordIdx) inOrder = false;
        lastWordIdx = bestIdx;
        continue;
      }

      if (qTokens.length === 1 && compactText.includes(qt)) {
        fuzzyUsed++;
        fuzzySum += 0.7;
        continue;
      }

      return 0;
    }

    // Reject weak fuzzy-only hits on tiny titles if none matched cleanly unless full condensed similarity is strong
    if (exactOrPrefixHits === 0 && fuzzyUsed === qTokens.length && qTokens.length > 1) {
      if (fuzzySum / qTokens.length < 0.62) return 0;
    }

    let score = exactOrPrefixHits * 175 + fuzzySum * 90 - fuzzyUsed * 35;
    if (inOrder) score += 105;
    if (words[0]?.startsWith(qTokens[0]) || articleStripped.startsWith(qTokens[0])) score += 85;
    if (cleanText.includes(cleanQuery)) score += 170;
    else if (compactQuery.length >= 5 && compactText.includes(compactQuery)) score += 135;
    score -= Math.min(160, Math.max(0, words.length - qTokens.length) * 20);
    return Math.max(35, Math.round(score));
  };

  let best = Math.max(scoreSingle(title), altTitle ? scoreSingle(altTitle) : 0);

  // Full condensed typo fallback (e.g. "interstelar" -> "interstellar", "spiderman" -> "spider-man")
  if (best === 0 && qTokens.length <= 2) {
    const compactQ = qTokens.join('');
    if (compactQ.length >= 6) {
      const checkCompact = (txt: string | undefined): number => {
        if (!txt) return 0;
        const cTxt = txt
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '');
        if (!cTxt || cTxt[0] !== compactQ[0]) return 0;
        const d = damerauLevenshtein(cTxt, compactQ, 2);
        return d <= 2 ? (d === 1 ? 620 : 440) : 0;
      };
      best = Math.max(checkCompact(title), checkCompact(altTitle));
    }
  }

  return best;
}

export async function searchWatchmodeTitles(params: {
  query: string;
  type?: 'all' | 'movie' | 'movies' | 'tv' | '';
  page?: number;
}): Promise<{
  results: WatchmodeTitleSummary[];
  hasMore: boolean;
  totalResults: number;
}> {
  const { clean, titleQuery, targetYear, qTokens } = parseSearchQueryParts(params.query);
  if (!clean) return { results: [], hasMore: false, totalResults: 0 };

  // Direct IMDb ID lookup
  if (/^tt\d{4,12}$/i.test(clean)) {
    const detail = await getWatchmodeTitleDetails(clean, undefined, true);
    return {
      results: detail ? [detail] : [],
      hasMore: false,
      totalResults: detail ? 1 : 0,
    };
  }

  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = 24;
  const t = String(params.type || 'all').toLowerCase();
  const typeKind: 'all' | 'movie' | 'tv' =
    t === 'movie' || t === 'movies' ? 'movie' : t === 'tv' || t === 'series' ? 'tv' : 'all';

  const searchStr = titleQuery || clean;
  const compactQuery = qTokens.join('');
  const significantTokens = qTokens.filter((tok) => tok.length >= 3);
  const primaryTokensToProbe = significantTokens.slice(0, 2);
  const endpoint = typeKind === 'movie' ? '/search/movie' : typeKind === 'tv' ? '/search/tv' : '/search/multi';

  // Primary TMDB title searches (+ year-pinned when year is provided)
  const primaryCalls: Promise<any>[] = [
    tmdbFetch<{ results?: any[] }>(
      endpoint,
      {
        query: searchStr,
        include_adult: 'false',
        page,
        ...(targetYear && typeKind === 'movie' ? { primary_release_year: targetYear } : {}),
        ...(targetYear && typeKind === 'tv' ? { first_air_date_year: targetYear } : {}),
      },
      TTL.SEARCH
    ).catch(() => null),
    page === 1
      ? tmdbFetch<{ results?: any[] }>(endpoint, { query: searchStr, include_adult: 'false', page: 2 }, TTL.SEARCH).catch(() => null)
      : Promise.resolve(null),
  ];

  // When searching with a year across "all" (movie+tv), /search/multi ignores year filters, so also query movie+tv with explicit year
  if (page === 1 && targetYear && typeKind === 'all') {
    primaryCalls.push(
      tmdbFetch<{ results?: any[] }>(
        '/search/movie',
        { query: searchStr, primary_release_year: targetYear, include_adult: 'false', page: 1 },
        TTL.SEARCH
      ).catch(() => null),
      tmdbFetch<{ results?: any[] }>(
        '/search/tv',
        { query: searchStr, first_air_date_year: targetYear, include_adult: 'false', page: 1 },
        TTL.SEARCH
      ).catch(() => null)
    );
  }

  // Probe individual words on multi-word queries so partial/reordered/second-word matches work even when TMDB exact phrase misses
  if (page === 1 && qTokens.length > 1) {
    for (const tok of primaryTokensToProbe) {
      if (tok !== searchStr.toLowerCase()) {
        primaryCalls.push(
          tmdbFetch<{ results?: any[] }>(endpoint, { query: tok, include_adult: 'false', page: 1 }, TTL.SEARCH).catch(() => null)
        );
      }
    }
  }

  // Also search spaced version of merged compound words (e.g. "spiderman" -> "spider man") or query person search
  if (page === 1 && qTokens.length === 1 && compactQuery.length >= 7 && compactQuery.endsWith('man')) {
    primaryCalls.push(
      tmdbFetch<{ results?: any[] }>(
        endpoint,
        { query: `${compactQuery.slice(0, -3)} man`, include_adult: 'false', page: 1 },
        TTL.SEARCH
      ).catch(() => null)
    );
  }

  const responses = await Promise.all(primaryCalls);
  const fullPage = responses[0];

  const rawRows: any[] = [];
  const personHits: any[] = [];

  const collectRows = (rows: any[] | undefined, forcedMt?: 'movie' | 'tv') => {
    if (!Array.isArray(rows)) return;
    for (const r of rows) {
      const inferredMt =
        forcedMt ||
        r?.media_type ||
        (r?.first_air_date && !r?.title ? 'tv' : r?.title || r?.release_date ? 'movie' : typeKind === 'tv' ? 'tv' : 'movie');
      if (inferredMt === 'person') {
        personHits.push(r);
        if (Array.isArray(r?.known_for)) {
          for (const kf of r.known_for) {
            const kmt = kf?.media_type || (kf?.first_air_date && !kf?.title ? 'tv' : 'movie');
            if ((kmt === 'movie' || kmt === 'tv') && (typeKind === 'all' || typeKind === kmt)) {
              rawRows.push({ ...kf, media_type: kmt });
            }
          }
        }
        continue;
      }
      if (inferredMt !== 'movie' && inferredMt !== 'tv') continue;
      if (typeKind === 'movie' && inferredMt !== 'movie') continue;
      if (typeKind === 'tv' && inferredMt !== 'tv') continue;
      rawRows.push({ ...r, media_type: inferredMt });
    }
  };

  for (const res of responses) {
    collectRows(res?.results);
  }

  // Check if query matches a person (actor/director) strongly or if title results are sparse on page 1
  const personCreditScoreByKey = new Map<string, number>();
  if (page === 1) {
    let peopleToInspect = personHits.slice(0, 2);
    if (peopleToInspect.length === 0 && rawRows.length < 4 && qTokens.length >= 1 && qTokens.length <= 4 && !targetYear) {
      const pRes = await tmdbFetch<{ results?: any[] }>(
        '/search/person',
        { query: searchStr, include_adult: 'false', page: 1 },
        TTL.SEARCH
      ).catch(() => null);
      if (Array.isArray(pRes?.results)) {
        peopleToInspect = pRes.results.slice(0, 2);
      }
    }

    const strongPeople = peopleToInspect.filter((p) => {
      const nameScore = scorePartialTitleMatch(String(p?.name || ''), undefined, searchStr);
      return nameScore >= 320 && Number(p?.id) > 0;
    });

    if (strongPeople.length > 0) {
      const creditsResults = await Promise.all(
        strongPeople.map((p) =>
          tmdbFetch<{ cast?: any[]; crew?: any[] }>(`/person/${p.id}/combined_credits`, {}, TTL.CAST)
            .then((c) => ({ person: p, credits: c }))
            .catch(() => null)
        )
      );

      for (const entry of creditsResults) {
        if (!entry?.credits) continue;
        const pScore = scorePartialTitleMatch(String(entry.person?.name || ''), undefined, searchStr);
        const castList = Array.isArray(entry.credits.cast) ? entry.credits.cast : [];
        const crewList = Array.isArray(entry.credits.crew)
          ? entry.credits.crew.filter((c) => c?.job === 'Director' || c?.department === 'Directing')
          : [];

        const combined = [
          ...castList
            .filter((c) => {
              const ch = String(c?.character || '').toLowerCase();
              if (/\b(self|himself|herself|archive\s+footage)\b/.test(ch)) return false;
              return true;
            })
            .slice(0, 60),
          ...crewList.slice(0, 25),
        ];

        for (const c of combined) {
          const mt = c?.media_type;
          if (mt !== 'movie' && mt !== 'tv') continue;
          if (typeKind === 'movie' && mt !== 'movie') continue;
          if (typeKind === 'tv' && mt !== 'tv') continue;
          const id = Number(c?.id);
          if (!id) continue;
          const key = `${mt}:${id}`;
          const billingBoost = typeof c?.order === 'number' && c.order <= 5 ? 140 : 0;
          const creditRank = pScore * 0.45 + billingBoost;
          if ((personCreditScoreByKey.get(key) || 0) < creditRank) {
            personCreditScoreByKey.set(key, creditRank);
          }
          rawRows.push({ ...c, media_type: mt });
        }
      }
    }
  }

  // Count how many direct strong authentic title matches we already found
  const strongDirectHits = rawRows.filter((r) => {
    const vc = typeof r?.vote_count === 'number' ? r.vote_count : 0;
    if (vc < 20 || !r?.poster_path) return false;
    const t = String(r?.title || r?.name || '');
    const alt = r?.original_title || r?.original_name;
    return scorePartialTitleMatch(t, alt, searchStr) >= 340;
  }).length;

  // Typo / partial-word fallback: if direct queries lacked strong authentic matches (e.g. "strnger things", "interstelar", "avend dooms"),
  // probe shortened prefixes and top trending/popular/top_rated pools so fuzzy matching catches famous misspelled titles!
  if (page === 1 && strongDirectHits < 3 && personCreditScoreByKey.size === 0) {
    const stemSet = new Set<string>();
    for (const tok of qTokens) {
      if (tok.length >= 6) {
        stemSet.add(tok.slice(0, 6));
      }
      if (tok.length >= 5) {
        stemSet.add(tok.slice(0, 4));
      }
      if (qTokens.length >= 2 && tok.length >= 5) {
        stemSet.add(tok.slice(0, 3));
      }
    }
    const stemCalls = Array.from(stemSet)
      .slice(0, 4)
      .map((stem) =>
        tmdbFetch<{ results?: any[] }>(endpoint, { query: stem, include_adult: 'false', page: 1 }, TTL.SEARCH)
          .then((res) => ({ res, forcedMt: typeKind === 'all' ? undefined : typeKind }))
          .catch(() => null)
      );

    const poolCalls: Promise<{ res: any; forcedMt?: 'movie' | 'tv' } | null>[] = [
      tmdbFetch<{ results?: any[] }>('/trending/all/week', { page: 1 }, TTL.LIST)
        .then((res) => ({ res, forcedMt: undefined }))
        .catch(() => null),
      ...(typeKind !== 'tv'
        ? [
            tmdbFetch<{ results?: any[] }>('/movie/top_rated', { page: 1 }, TTL.LIST)
              .then((res) => ({ res, forcedMt: 'movie' as const }))
              .catch(() => null),
            tmdbFetch<{ results?: any[] }>('/movie/popular', { page: 1 }, TTL.LIST)
              .then((res) => ({ res, forcedMt: 'movie' as const }))
              .catch(() => null),
          ]
        : []),
      ...(typeKind !== 'movie'
        ? [
            tmdbFetch<{ results?: any[] }>('/tv/top_rated', { page: 1 }, TTL.LIST)
              .then((res) => ({ res, forcedMt: 'tv' as const }))
              .catch(() => null),
            tmdbFetch<{ results?: any[] }>('/tv/popular', { page: 1 }, TTL.LIST)
              .then((res) => ({ res, forcedMt: 'tv' as const }))
              .catch(() => null),
          ]
        : []),
    ];

    const fbResults = await Promise.all([...stemCalls, ...poolCalls]);
    for (const item of fbResults) {
      if (item?.res?.results) {
        collectRows(item.res.results, item.forcedMt);
      }
    }
  }

  // Also scan previously fetched authentic TMDB items in memory cache for instant prefix & typo matches
  ensureWmDiskLoaded();
  for (const [k, entry] of apiCache.entries()) {
    if (!k.startsWith('/tmdb_v3/')) continue;
    const arr = Array.isArray(entry?.value?.results) ? entry.value.results : [];
    for (const r of arr) {
      const mt =
        r?.media_type ||
        (r?.first_air_date && !r?.title ? 'tv' : k.includes('/tv') && !k.includes('/movie') ? 'tv' : 'movie');
      if (mt !== 'movie' && mt !== 'tv') continue;
      if (typeKind === 'movie' && mt !== 'movie') continue;
      if (typeKind === 'tv' && mt !== 'tv') continue;
      const tTitle = String(r?.title || r?.name || '');
      if (scorePartialTitleMatch(tTitle, r?.original_title || r?.original_name, searchStr) > 0) {
        rawRows.push({ ...r, media_type: mt });
      }
    }
  }

  // Enrich authentic TMDB items (relaxed on explicit user search so TV/game shows like Wheel of Fortune are always found)
  let candidates = await enrichTmdbCards(rawRows, typeKind === 'all' ? undefined : typeKind, 24, true);

  // Retain candidates matching the title OR matched via actor/director credits
  candidates = candidates.filter((card) => {
    const tScore = scorePartialTitleMatch(card.title, card.original_title, searchStr);
    const key = `${card.media_type}:${card.tmdb_id || card.id}`;
    const pScore = personCreditScoreByKey.get(key) || 0;
    return tScore > 0 || pScore > 0 || card.title.toLowerCase().includes(searchStr.toLowerCase());
  });

  // Drop small obscure same-name copies when a famous blockbuster shares the same title
  candidates = dedupeDominantTitles(candidates);

  // Check if any candidate matches the targetYear when user typed a year
  const hasExactYearHit =
    targetYear !== null &&
    candidates.some((c) => {
      const yr = Number((c.release_date || c.first_air_date || '').slice(0, 4));
      return yr === targetYear;
    });

  // Balanced Netflix-grade relevance + audience popularity ranking
  const matchTier = (card: WatchmodeTitleSummary): number => {
    const s = scorePartialTitleMatch(card.title, card.original_title, searchStr);
    if (s >= 1060) return 3; // Exact / "The ..." / condensed exact ("spiderman" === "Spider-Man")
    if (s >= 320) return 2;  // Strong multi-token, prefix, or single-edit typo on full title
    if (s > 0) return 1;     // Partial / multi-token fuzzy match
    return 0;                // Person credit match (e.g. Adam Sandler filmography)
  };

  const rankValue = (card: WatchmodeTitleSummary): number => {
    const mScore = scorePartialTitleMatch(card.title, card.original_title, searchStr);
    const key = `${card.media_type}:${card.tmdb_id || card.id}`;
    const pScore = personCreditScoreByKey.get(key) || 0;
    const tier = matchTier(card);

    const pop = Math.min(240, card.popularity || 0);
    const vc = card.vote_count || 0;
    const voteBonus = Math.min(180, Math.log10(vc + 1) * 42);
    const ratingBonus = card.vote_average ? Math.min(24, card.vote_average * 2.4) : 0;

    let yearBoost = 0;
    if (targetYear !== null) {
      const yr = Number((card.release_date || card.first_air_date || '').slice(0, 4));
      if (yr === targetYear) yearBoost = 850;
      else if (yr && Math.abs(yr - targetYear) === 1) yearBoost = 160;
      else if (hasExactYearHit) yearBoost = -260;
    }

    // Modern/blockbuster tie-break: strong titles with all words matched + huge votes/popularity
    // naturally beat obscure 1967 cartoons with only 150 votes!
    return (
      tier * 240 +
      yearBoost +
      pop * 3.4 +
      voteBonus +
      ratingBonus +
      mScore * 0.22 +
      pScore * 0.35
    );
  };

  candidates.sort((a, b) => rankValue(b) - rankValue(a));

  const totalResults = candidates.length;
  const paged = page === 1 ? candidates.slice(0, pageSize) : candidates;

  return {
    results: paged,
    hasMore: page === 1 ? totalResults > paged.length : Boolean(fullPage?.results?.length && paged.length >= pageSize),
    totalResults,
  };
}

export async function resolveWatchmodeId(
  idOrExternal: string | number,
  hintType?: 'movie' | 'tv' | 'auto',
  directWmId?: string | number | null
): Promise<number | null> {
  ensureWmDiskLoaded();
  if (directWmId !== undefined && directWmId !== null) {
    const parsedDirect = Number(directWmId);
    if (Number.isFinite(parsedDirect) && parsedDirect > 0) return parsedDirect;
  }
  const raw = String(idOrExternal || '').trim();
  if (!raw) return null;
  if (/^tt\d{4,12}$/i.test(raw)) {
    const hit = idLookupCache.get(`imdb:${raw.toLowerCase()}`);
    if (hit) return hit.wmId;
    if (getWatchmodeApiKey() && !isWatchmodeCoolingDown()) {
      try {
        const d = await watchmodeFetch<{ title_results?: any[] }>(
          '/search/',
          { search_field: 'imdb_id', search_value: raw.toLowerCase() },
          TTL.ID_MAP
        );
        if (d?.title_results?.[0]?.id) {
          rememberIdLinks(d.title_results[0]);
          return Number(d.title_results[0].id);
        }
      } catch {}
    }
    return null;
  }
  if (!/^\d{1,12}$/.test(raw)) return null;
  const num = Number(raw);
  if (hintType === 'movie' || hintType === 'tv') {
    const hit = idLookupCache.get(`tmdb:${hintType}:${num}`);
    if (hit) return hit.wmId;
  }
  const anyHit = idLookupCache.get(`tmdb:any:${num}`) || idLookupCache.get(`wm:${num}`);
  if (anyHit) return anyHit.wmId;

  if (getWatchmodeApiKey() && !isWatchmodeCoolingDown()) {
    const key = `${hintType || 'auto'}:${raw}`;
    if (resolveInflight.has(key)) return resolveInflight.get(key)!;
    const p = (async () => {
      const fields = hintType === 'tv' ? ['tmdb_tv_id', 'tmdb_movie_id'] : ['tmdb_movie_id', 'tmdb_tv_id'];
      for (const field of fields) {
        try {
          const d = await watchmodeFetch<{ title_results?: any[] }>('/search/', { search_field: field, search_value: raw }, TTL.ID_MAP);
          if (d?.title_results?.[0]?.id) {
            rememberIdLinks(d.title_results[0]);
            return Number(d.title_results[0].id);
          }
        } catch {}
      }
      return null;
    })().finally(() => resolveInflight.delete(key));
    resolveInflight.set(key, p);
    return p;
  }
  return null;
}

async function resolveTmdbTarget(
  idOrExternal: string | number,
  hintType?: 'movie' | 'tv'
): Promise<{ tmdbId: number; mediaType: 'movie' | 'tv'; wmId: number; imdbId?: string } | null> {
  ensureWmDiskLoaded();
  const raw = String(idOrExternal || '').trim();
  if (!raw) return null;

  // 1. IMDb ID (tt...)
  if (/^tt\d{4,12}$/i.test(raw)) {
    const lower = raw.toLowerCase();
    const cached = idLookupCache.get(`imdb:${lower}`);
    if (cached?.tmdbId && cached.mediaType) {
      return { tmdbId: cached.tmdbId, mediaType: cached.mediaType, wmId: cached.wmId, imdbId: lower };
    }
    try {
      const found = await tmdbFetch<{ movie_results?: any[]; tv_results?: any[] }>(
        `/find/${lower}`,
        { external_source: 'imdb_id' },
        TTL.ID_MAP
      );
      const mHit = found?.movie_results?.[0];
      const tHit = found?.tv_results?.[0];
      if (hintType === 'tv' && tHit?.id) return { tmdbId: Number(tHit.id), mediaType: 'tv', wmId: cached?.wmId || 0, imdbId: lower };
      if (mHit?.id) return { tmdbId: Number(mHit.id), mediaType: 'movie', wmId: cached?.wmId || 0, imdbId: lower };
      if (tHit?.id) return { tmdbId: Number(tHit.id), mediaType: 'tv', wmId: cached?.wmId || 0, imdbId: lower };
    } catch {}
    return null;
  }

  if (!/^\d{1,12}$/.test(raw)) return null;
  const num = Number(raw);

  // If this numeric ID is explicitly a known Watchmode-only ID (e.g. from older saved bookmark)
  const wmHit = idLookupCache.get(`wm:${num}`);
  if (wmHit?.tmdbId && !idLookupCache.has(`tmdb:movie:${num}`) && !idLookupCache.has(`tmdb:tv:${num}`)) {
    const mt = wmHit.mediaType || hintType || 'movie';
    return { tmdbId: wmHit.tmdbId, mediaType: mt, wmId: num, imdbId: wmHit.imdbId || undefined };
  }

  const preferredType: 'movie' | 'tv' = hintType || 'movie';
  const lookup = lookupCachedIdsForTmdb(num, preferredType);
  return { tmdbId: num, mediaType: preferredType, wmId: lookup.wmId, imdbId: lookup.imdbId };
}

function extractUsContentRating(d: any, mediaType: 'movie' | 'tv'): string | null {
  if (mediaType === 'movie') {
    const results = Array.isArray(d?.release_dates?.results) ? d.release_dates.results : [];
    const us = results.find((r: any) => r?.iso_3166_1 === 'US');
    const cert = us?.release_dates?.find((rd: any) => rd?.certification)?.certification;
    return cert ? String(cert).trim() : null;
  }
  const results = Array.isArray(d?.content_ratings?.results) ? d.content_ratings.results : [];
  const us = results.find((r: any) => r?.iso_3166_1 === 'US');
  return us?.rating ? String(us.rating).trim() : null;
}

function extractTmdbReleaseTimeline(d: any): { theatrical: string | null; digital: string | null } {
  const results = Array.isArray(d?.release_dates?.results) ? d.release_dates.results : [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const pickDates = (list: Array<{ type?: number; release_date?: string }>) => {
    const theatricals: string[] = [];
    const limitedTheatricals: string[] = [];
    const digitals: string[] = [];
    for (const entry of list) {
      const iso = normalizeDateIso(entry?.release_date);
      if (!iso) continue;
      if (entry?.type === 3) theatricals.push(iso);
      else if (entry?.type === 2 || entry?.type === 1) limitedTheatricals.push(iso);
      else if (entry?.type === 4) digitals.push(iso);
    }
    theatricals.sort();
    limitedTheatricals.sort();
    digitals.sort();
    const futureDigital = digitals.find((iso) => iso > todayIso) || null;
    return {
      theatrical: theatricals[0] || limitedTheatricals[0] || null,
      digital: futureDigital || digitals[0] || null,
    };
  };
  const us = results.find((r: any) => r?.iso_3166_1 === 'US');
  const usDates = us?.release_dates ? pickDates(us.release_dates) : { theatrical: null, digital: null };
  let theatrical = usDates.theatrical;
  let digital = usDates.digital;
  if (!theatrical || !digital) {
    for (const r of results) {
      if (!Array.isArray(r?.release_dates)) continue;
      const dp = pickDates(r.release_dates);
      if (!theatrical && dp.theatrical) theatrical = dp.theatrical;
      if (!digital && dp.digital) digital = dp.digital;
      if (theatrical && digital) break;
    }
  }
  return { theatrical, digital };
}

export async function getWatchmodeTitleDetails(
  idOrExternal: string | number,
  hintType?: 'movie' | 'tv',
  includeSources = true,
  regions = 'US',
  directWmId?: string | number | null
): Promise<WatchmodeTitleSummary | null> {
  const resolved = await resolveTmdbTarget(idOrExternal, hintType);
  if (!resolved) return null;

  let { tmdbId, mediaType } = resolved;
  const cleanRegion = sanitizeRegions(regions).split(',')[0] || 'US';

  const append =
    mediaType === 'movie'
      ? 'external_ids,release_dates,videos,watch/providers'
      : 'external_ids,content_ratings,videos,watch/providers';

  let d: any = null;
  try {
    d = await tmdbFetch<any>(`/${mediaType}/${tmdbId}`, { append_to_response: append }, TTL.DETAILS);
  } catch (err: any) {
    // If hintType defaulted to movie for a TV ID, try the opposite type
    if (!hintType && err instanceof WatchmodeUpstreamError && err.statusCode === 404) {
      const altType: 'movie' | 'tv' = mediaType === 'movie' ? 'tv' : 'movie';
      const altAppend =
        altType === 'movie'
          ? 'external_ids,release_dates,videos,watch/providers'
          : 'external_ids,content_ratings,videos,watch/providers';
      try {
        d = await tmdbFetch<any>(`/${altType}/${tmdbId}`, { append_to_response: altAppend }, TTL.DETAILS);
        mediaType = altType;
      } catch {
        return null;
      }
    } else if (err instanceof WatchmodeUpstreamError && err.statusCode === 404) {
      return null;
    } else {
      throw err;
    }
  }

  if (!d || !d.id) return null;

  const rawImdb = d?.imdb_id || d?.external_ids?.imdb_id;
  const imdbId = rawImdb && /^tt\d{4,12}$/i.test(String(rawImdb)) ? String(rawImdb).toLowerCase() : resolved.imdbId;

  // Resolve Watchmode ID for Watchmode CDN fallback pictures & Watchmode source links
  let wmId = Number(directWmId) || resolved.wmId || lookupCachedIdsForTmdb(tmdbId, mediaType).wmId || 0;
  if (!wmId && getWatchmodeApiKey() && !isWatchmodeCoolingDown()) {
    wmId = (await resolveWatchmodeId(tmdbId, mediaType, null).catch(() => null)) || 0;
  }
  if (wmId) {
    rememberIdLinks({ id: wmId, watchmode_id: wmId, imdb_id: imdbId, tmdb_id: tmdbId, type: mediaType });
  }

  const cachedWmDetail = wmId ? getCachedWatchmodeDetailRaw(wmId, includeSources) : null;
  const sourceLogoMap = includeSources ? await getSourceLogoMap(cleanRegion) : undefined;

  let sources: WatchmodeSourceItem[] = [];
  if (includeSources) {
    if (Array.isArray(cachedWmDetail?.sources) && cachedWmDetail.sources.length > 0) {
      sources = formatSourcesArray(cachedWmDetail.sources, sourceLogoMap);
    } else if (wmId && getWatchmodeApiKey() && !isWatchmodeCoolingDown()) {
      try {
        const wmSources = await watchmodeFetch<any[]>(`/title/${wmId}/sources/`, { regions: cleanRegion }, TTL.TITLE_SOURCES);
        sources = formatSourcesArray(wmSources, sourceLogoMap);
      } catch {}
    }
    if (sources.length === 0) {
      sources = formatTmdbWatchProvidersToSources(d?.['watch/providers'], cleanRegion, sourceLogoMap);
    }
  }

  const art = buildCatalogArtworkUrl({
    imdbId,
    wmId,
    tmdbId,
    rawBackdrop: cachedWmDetail?.backdrop,
  });

  const relDates = mediaType === 'movie' ? extractTmdbReleaseTimeline(d) : { theatrical: null, digital: null };
  const releaseIso = normalizeDateIso(mediaType === 'tv' ? d.first_air_date : d.release_date) || relDates.theatrical || undefined;

  const trailerObj = Array.isArray(d?.videos?.results)
    ? d.videos.results.find((v: any) => v?.site === 'YouTube' && (v?.type === 'Trailer' || v?.type === 'Teaser'))
    : null;
  const trailerUrl = trailerObj?.key ? `https://www.youtube.com/watch?v=${trailerObj.key}` : null;

  const seasons =
    mediaType === 'tv' && Array.isArray(d?.seasons)
      ? d.seasons
          .filter((s: any) => typeof s?.season_number === 'number' && s.season_number >= 0)
          .map((s: any) => ({
            id: Number(s.id || s.season_number),
            name: String(s.name || `Season ${s.season_number}`),
            season_number: Number(s.season_number),
            episode_count: Number(s.episode_count || 0),
            poster_path: s.poster_path
              ? buildWatchmodeArtworkProxy(`https://image.tmdb.org/t/p/w342${s.poster_path}`)
              : art,
            overview: String(s.overview || ''),
            air_date: normalizeDateIso(s.air_date) || '',
          }))
          .sort((a: any, b: any) => a.season_number - b.season_number)
      : undefined;

  const runtimeVal =
    mediaType === 'movie'
      ? typeof d.runtime === 'number' && d.runtime > 0
        ? d.runtime
        : undefined
      : Array.isArray(d.episode_run_time) && typeof d.episode_run_time[0] === 'number'
        ? d.episode_run_time[0]
        : undefined;

  const titleStr = String(d.title || d.name || d.original_title || d.original_name || 'Untitled').replace(/[\u200e\u200f\ufeff]/g, '').trim();

  return {
    id: String(tmdbId),
    watchmode_id: wmId,
    imdb_id: imdbId,
    tmdb_id: tmdbId,
    title: titleStr,
    name: titleStr,
    original_title: d.original_title || d.original_name || undefined,
    original_name: d.original_name || d.original_title || undefined,
    tagline: d.tagline ? String(d.tagline) : undefined,
    overview: String(d.overview || cachedWmDetail?.plot_overview || ''),
    poster_path: art,
    backdrop_path: art,
    logo_path: buildTitleLogoProxy(imdbId, tmdbId),
    provider_artwork_url: null,
    provider_artwork_source: null,
    media_type: mediaType,
    release_date: mediaType === 'movie' ? releaseIso : undefined,
    first_air_date: mediaType === 'tv' ? releaseIso : undefined,
    digital_release_date: relDates.digital,
    theatrical_release_date: relDates.theatrical,
    end_year: mediaType === 'tv' && d.last_air_date ? Number(String(d.last_air_date).slice(0, 4)) || null : null,
    vote_average: typeof d.vote_average === 'number' ? d.vote_average : 0,
    vote_count: typeof d.vote_count === 'number' ? d.vote_count : 0,
    critic_score: typeof cachedWmDetail?.critic_score === 'number' ? cachedWmDetail.critic_score : null,
    popularity: typeof d.popularity === 'number' ? d.popularity : undefined,
    content_rating: extractUsContentRating(d, mediaType) || (cachedWmDetail?.us_rating ? String(cachedWmDetail.us_rating) : null),
    genres: Array.isArray(d.genres) ? d.genres.map((g: any) => ({ id: Number(g.id), name: String(g.name) })) : [],
    runtime: runtimeVal,
    number_of_seasons: mediaType === 'tv' ? (typeof d.number_of_seasons === 'number' ? d.number_of_seasons : seasons?.filter((s: any) => s.season_number > 0).length) : undefined,
    number_of_episodes: mediaType === 'tv' ? (typeof d.number_of_episodes === 'number' ? d.number_of_episodes : undefined) : undefined,
    networks: Array.isArray(d.networks) ? d.networks.map((n: any) => String(n.name)) : undefined,
    trailer: trailerUrl,
    trailer_thumbnail: null,
    similar_titles: [],
    sources,
    seasons,
  };
}

export async function getWatchmodeTitleSources(
  idOrExternal: string | number,
  regions = 'US',
  hintType?: 'movie' | 'tv',
  directWmId?: string | number | null
): Promise<WatchmodeSourceItem[]> {
  const details = await getWatchmodeTitleDetails(idOrExternal, hintType, true, regions, directWmId);
  return details?.sources || [];
}

export async function getWatchmodeTitleSeasons(
  idOrExternal: string | number,
  _hintType: 'movie' | 'tv' = 'tv',
  directWmId?: string | number | null
): Promise<NonNullable<WatchmodeTitleSummary['seasons']>> {
  const details = await getWatchmodeTitleDetails(idOrExternal, 'tv', false, 'US', directWmId);
  return details?.seasons || [];
}

export async function getWatchmodeTitleEpisodes(
  idOrExternal: string | number,
  seasonNumber?: number,
  _hintType: 'movie' | 'tv' = 'tv',
  directWmId?: string | number | null
): Promise<WatchmodeEpisode[]> {
  const resolved = await resolveTmdbTarget(idOrExternal, 'tv');
  if (!resolved) return [];
  const sNum = typeof seasonNumber === 'number' && Number.isFinite(seasonNumber) ? seasonNumber : 1;

  try {
    const raw = await tmdbFetch<{ episodes?: any[] }>(`/tv/${resolved.tmdbId}/season/${sNum}`, {}, TTL.EPISODES);
    const episodes = Array.isArray(raw?.episodes) ? raw.episodes : [];
    const wmId = Number(directWmId) || resolved.wmId || 0;
    return episodes
      .map((ep) => {
        const stillProxy = ep?.still_path
          ? buildWatchmodeArtworkProxy(`https://image.tmdb.org/t/p/w500${ep.still_path}`)
          : buildCatalogArtworkUrl({ imdbId: resolved.imdbId, wmId, tmdbId: resolved.tmdbId });
        return {
          id: ep?.id || `${resolved.tmdbId}-s${ep?.season_number}e${ep?.episode_number}`,
          name: String(ep?.name || `Episode ${ep?.episode_number || 1}`),
          overview: String(ep?.overview || ''),
          episode_number: Number(ep?.episode_number || 1),
          season_number: Number(ep?.season_number ?? sNum),
          still_path: stillProxy,
          air_date: normalizeDateIso(ep?.air_date) || '',
          runtime: typeof ep?.runtime === 'number' && ep.runtime > 0 ? ep.runtime : undefined,
          vote_average: typeof ep?.vote_average === 'number' ? ep.vote_average : undefined,
          imdb_id: null,
        };
      })
      .sort((a, b) => a.season_number - b.season_number || a.episode_number - b.episode_number);
  } catch {
    return [];
  }
}

export async function getWatchmodeTitleCastCrew(
  idOrExternal: string | number,
  hintType?: 'movie' | 'tv',
  _directWmId?: string | number | null
): Promise<WatchmodeCastMember[]> {
  const resolved = await resolveTmdbTarget(idOrExternal, hintType);
  if (!resolved) return [];

  try {
    const raw = await tmdbFetch<{ cast?: any[] }>(`/${resolved.mediaType}/${resolved.tmdbId}/credits`, {}, TTL.CAST);
    const cast = Array.isArray(raw?.cast) ? raw.cast : [];
    return cast
      .sort((a, b) => (Number(a?.order) || 999) - (Number(b?.order) || 999))
      .slice(0, 12)
      .map((p) => ({
        id: Number(p?.id || 0),
        name: String(p?.name || 'Unknown'),
        character: String(p?.character || ''),
        type: 'Cast',
        profile_path: p?.profile_path
          ? buildWatchmodeArtworkProxy(`https://image.tmdb.org/t/p/w185${p.profile_path}`)
          : null,
        order: typeof p?.order === 'number' ? p.order : undefined,
      }));
  } catch {
    return [];
  }
}

export async function getWatchmodeSimilarTitles(
  idOrExternal: string | number,
  hintType?: 'movie' | 'tv',
  limit = 10,
  _directWmId?: string | number | null
): Promise<WatchmodeTitleSummary[]> {
  const resolved = await resolveTmdbTarget(idOrExternal, hintType);
  if (!resolved) return [];

  try {
    const [recs, sim] = await Promise.all([
      tmdbFetch<{ results?: any[] }>(`/${resolved.mediaType}/${resolved.tmdbId}/recommendations`, { page: 1 }, TTL.DETAILS).catch(() => null),
      tmdbFetch<{ results?: any[] }>(`/${resolved.mediaType}/${resolved.tmdbId}/similar`, { page: 1 }, TTL.DETAILS).catch(() => null),
    ]);
    const pool = [
      ...(Array.isArray(recs?.results) ? recs!.results : []),
      ...(Array.isArray(sim?.results) ? sim!.results : []),
    ];
    const cards = await enrichTmdbCards(pool, resolved.mediaType, limit + 4);
    return cards.slice(0, Math.max(1, Math.min(20, limit)));
  } catch {
    return [];
  }
}

if (typeof setTimeout !== 'undefined') {
  const timer = setTimeout(() => {
    void (async () => {
      try {
        await listWatchmodeTitles({ types: 'all', sortBy: 'popularity_desc', page: 1, limit: 24 });
        await listWatchmodeTitles({ types: 'movies', sortBy: 'popularity_desc', page: 1, limit: 24 });
        await listWatchmodeTitles({ types: 'tv', sortBy: 'popularity_desc', page: 1, limit: 24 });
      } catch {}
    })();
  }, 1500);
  if (typeof (timer as any).unref === 'function') (timer as any).unref();
}
