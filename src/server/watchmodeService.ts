// Full server-side Watchmode API service (https://api.watchmode.com/v1/)
// Keeps WATCHMODE_API_KEY strictly on the server via process.env.WATCHMODE_API_KEY.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { getCachedTmdbImagesForImdbId, lookupTmdbImagesForImdbId } from './tmdbImages';

const WATCHMODE_BASE = 'https://api.watchmode.com/v1';

const VALID_SORT_BY = new Set([
  'relevance_desc',
  'relevance_asc',
  'popularity_desc',
  'popularity_asc',
  'release_date_desc',
  'release_date_asc',
  'title_desc',
  'title_asc',
]);

const VALID_TYPES = new Set([
  'movie',
  'tv_series',
  'tv_special',
  'tv_miniseries',
  'short_film',
]);

// Maps legacy TMDB genre IDs to Watchmode genre IDs so any existing bookmark/filter keeps working.
const TMDB_TO_WATCHMODE_GENRE: Record<string, string> = {
  '28': '1',     // Action
  '12': '2',     // Adventure
  '16': '3',     // Animation
  '35': '4',     // Comedy
  '80': '5',     // Crime
  '99': '6',     // Documentary
  '18': '7',     // Drama
  '10751': '8',  // Family
  '14': '9',     // Fantasy
  '36': '10',    // History
  '27': '11',    // Horror
  '10402': '12', // Music
  '9648': '13',  // Mystery
  '10749': '14', // Romance
  '878': '15',   // Science Fiction
  '53': '17',    // Thriller
  '10752': '18', // War
  '37': '19',    // Western
  '10759': '39', // Action & Adventure
  '10762': '21', // Kids
  '10763': '22', // News
  '10764': '23', // Reality
  '10765': '40', // Sci-Fi & Fantasy
  '10766': '25', // Soap
  '10767': '26', // Talk
  '10768': '41', // War & Politics
  '10770': '38', // TV Movie
};

// Maps legacy TMDB watch provider IDs to Watchmode source IDs.
const TMDB_TO_WATCHMODE_PROVIDER: Record<string, string> = {
  '337': '372',            // Disney+
  '15': '157',             // Hulu
  '386': '388,389',        // Peacock
  '387': '388,389',        // Peacock Premium
  '386|387': '388,389',    // Peacock
  '283': '79,80',          // Crunchyroll
  '8': '203',              // Netflix
  '9': '26',               // Prime Video
  '1899': '387',           // Max (HBO Max)
  '350': '522',            // Apple TV+
  '2303': '444,455',       // Paramount+
  '2616': '444,455',
  '582': '444,455',
  '2303|2616|582': '444,455',
};

export class WatchmodeConfigError extends Error {
  statusCode = 503;
  constructor(message = 'Watchmode API key is not configured. Set WATCHMODE_API_KEY in Settings -> Secrets.') {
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

export function isWatchmodeConfigured(): boolean {
  return Boolean(getWatchmodeApiKey());
}

function getWatchmodeApiKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env?.WATCHMODE_API_KEY) {
      return process.env.WATCHMODE_API_KEY.trim();
    }
  } catch {}
  return '';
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

function upgradeTmdbImageUrl(raw: unknown, targetSize: string): string | null {
  const safe = safeHttpUrl(raw);
  if (!safe) return null;
  return safe.replace(/\/t\/p\/w\d+\//, `/t/p/${targetSize}/`);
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

// Outbound Watchmode concurrency limiter & 429 cooldown state
const MAX_WM_CONCURRENCY = 3;
const WM_MIN_GAP_MS = 80;
let wmActiveRequests = 0;
let wmLastDispatchAt = 0;
let wmRateLimitUntil = 0;
let wmConsecutive429s = 0;
const wmQueue: Array<() => void> = [];

function isWatchmodeCoolingDown(): boolean {
  return Date.now() < wmRateLimitUntil;
}

function noteWatchmode429(retryAfterHeader?: string | null): number {
  wmConsecutive429s = Math.min(wmConsecutive429s + 1, 6);
  let waitMs = Math.min(60_000, 5_000 * Math.pow(2, wmConsecutive429s - 1));
  if (retryAfterHeader) {
    const secs = Number(retryAfterHeader);
    if (Number.isFinite(secs) && secs > 0) {
      waitMs = Math.min(60_000, Math.max(1000, secs * 1000));
    } else {
      const parsed = Date.parse(retryAfterHeader);
      if (!Number.isNaN(parsed) && parsed > Date.now()) {
        waitMs = Math.min(60_000, Math.max(1000, parsed - Date.now()));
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
      if (gap > 0) {
        setTimeout(resolve, gap);
      } else {
        resolve();
      }
    };
    if (wmActiveRequests < MAX_WM_CONCURRENCY && wmQueue.length === 0) {
      start();
    } else {
      wmQueue.push(start);
    }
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
  // Re-insert so Map iteration order stays LRU-friendly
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
  if (!Number.isFinite(wmId) || wmId <= 0) return;
  const mediaType: 'movie' | 'tv' = isTvType(item.tmdb_type || item.type) ? 'tv' : 'movie';
  const imdbId = item.imdb_id && /^tt\d{4,12}$/i.test(item.imdb_id) ? item.imdb_id.toLowerCase() : null;
  const tmdbNum = item.tmdb_id && Number.isFinite(Number(item.tmdb_id)) && Number(item.tmdb_id) > 0 ? Number(item.tmdb_id) : null;
  const rec = { at: Date.now(), wmId, tmdbId: tmdbNum, imdbId, mediaType };
  idLookupCache.set(`wm:${wmId}`, rec);
  if (imdbId) idLookupCache.set(`imdb:${imdbId}`, rec);
  if (tmdbNum) {
    idLookupCache.set(`tmdb:${mediaType}:${tmdbNum}`, rec);
    idLookupCache.set(`tmdb:any:${tmdbNum}`, rec);
  }
  if (idLookupCache.size > 5000) {
    const oldest = idLookupCache.keys().next().value;
    if (oldest) idLookupCache.delete(oldest);
  }
}

async function fetchAndCacheWatchmode<T>(urlStr: string, cacheKey: string, apiKey: string, ttl: number): Promise<T> {
  const existing = inflight.get(cacheKey);
  if (existing) return existing as Promise<T>;

  const p = runInWmQueue(async (): Promise<T> => {
    const stale = getCacheEntry<T>(cacheKey);
    const maxAttempts = 3;
    let lastError: WatchmodeUpstreamError | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt > 0 && isWatchmodeCoolingDown()) {
        const waitLeft = wmRateLimitUntil - Date.now();
        if (waitLeft > 0 && waitLeft <= 6_000) {
          await sleep(waitLeft);
        } else {
          break;
        }
      }

      let resp: Response;
      try {
        resp = await fetch(urlStr, {
          headers: {
            'X-API-Key': apiKey,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(10000),
        });
      } catch (err: any) {
        if (stale) return stale.value;
        lastError = new WatchmodeUpstreamError(err?.message || 'Watchmode network error', 502);
        if (attempt < maxAttempts - 1) {
          await sleep(400 * (attempt + 1));
          continue;
        }
        throw lastError;
      }

      if (resp.status === 429) {
        const waitMs = noteWatchmode429(resp.headers.get('retry-after'));
        if (stale) return stale.value;
        lastError = new WatchmodeUpstreamError('Watchmode rate limit reached; serving cached catalog', 429);
        if (attempt < maxAttempts - 1 && waitMs <= 6_000) {
          await sleep(waitMs);
          continue;
        }
        throw lastError;
      }

      if (!resp.ok) {
        if (stale && resp.status >= 500) return stale.value;
        let msg = `Watchmode request failed (${resp.status})`;
        try {
          const body = (await resp.json()) as any;
          if (body?.statusMessage) msg = String(body.statusMessage);
          else if (body?.error) msg = String(body.error);
        } catch {}
        throw new WatchmodeUpstreamError(msg, resp.status === 404 ? 404 : resp.status === 429 ? 429 : 502);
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
  if (!apiKey) {
    throw new WatchmodeConfigError();
  }

  const url = new URL(`${WATCHMODE_BASE}${pathStr}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      url.searchParams.set(k, String(v));
    }
  }
  const cacheKey = url.pathname + url.search;
  const cached = getCacheEntry<T>(cacheKey);
  if (cached) {
    // Stale-while-revalidate: serve instantly and refresh quietly only when not rate-limited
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

// Local cached-catalog fallback when Watchmode temporarily returns 429 or is in cooldown
function collectCachedRawTitles(filterTypes?: string): any[] {
  ensureWmDiskLoaded();
  const allowedTypes = filterTypes ? new Set(filterTypes.split(',')) : null;
  const seen = new Set<number>();
  const out: any[] = [];
  const push = (item: any) => {
    const id = Number(item?.id);
    if (!id || seen.has(id)) return;
    if (allowedTypes && allowedTypes.size > 0) {
      const t = String(item?.type || (isTvType(item?.tmdb_type || item?.type) ? 'tv_series' : 'movie')).toLowerCase();
      if (!allowedTypes.has(t)) return;
    }
    seen.add(id);
    out.push(item);
  };
  for (const [key, entry] of apiCache.entries()) {
    const val = entry?.value;
    if (!val) continue;
    if (key.startsWith('/list-titles/') && Array.isArray(val.titles)) {
      for (const t of val.titles) push(t);
    } else if (key.startsWith('/releases/') && Array.isArray(val.releases)) {
      for (const r of val.releases) push(r);
    } else if (key.startsWith('/autocomplete-search/') && Array.isArray(val.results)) {
      for (const r of val.results) if (r?.result_type === 'title' || r?.title || r?.name) push(r);
    } else if (key.startsWith('/title/') && key.includes('/details/') && val.id) {
      push(val);
    }
  }
  return out;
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
  media_type: 'movie' | 'tv';
  release_date?: string;
  first_air_date?: string;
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

export async function getWatchmodeGenres(): Promise<{ id: number; name: string; tmdb_id: number }[]> {
  const data = await watchmodeFetch<any[]>('/genres/', {}, TTL.GENRES);
  return Array.isArray(data)
    ? data.map((g) => ({
        id: Number(g.id),
        name: String(g.name || ''),
        tmdb_id: Number(g.tmdb_id || 0),
      }))
    : [];
}

export async function getWatchmodeSourcesCatalog(regions = 'US'): Promise<any[]> {
  const cleanRegions = sanitizeRegions(regions);
  const data = await watchmodeFetch<any[]>('/sources/', { regions: cleanRegions }, TTL.SOURCES_LIST);
  if (!Array.isArray(data)) return [];
  return data.map((s) => ({
    id: Number(s.id),
    name: String(s.name || ''),
    type: String(s.type || ''),
    logo_100px: safeHttpUrl(s.logo_100px),
    regions: Array.isArray(s.regions) ? s.regions : [],
  }));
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

function sanitizeSourceIds(raw?: string): string | undefined {
  if (!raw) return undefined;
  const s = String(raw).trim();
  if (!s) return undefined;
  if (TMDB_TO_WATCHMODE_PROVIDER[s]) return TMDB_TO_WATCHMODE_PROVIDER[s];
  const parts = s
    .split(/[,|]/)
    .map((p) => p.trim())
    .filter((p) => /^\d{1,6}$/.test(p));
  if (parts.length === 0) return undefined;
  return parts.map((p) => TMDB_TO_WATCHMODE_PROVIDER[p] || p).join(',');
}

function sanitizeGenreIds(raw?: string): string | undefined {
  if (!raw) return undefined;
  const parts = String(raw)
    .split(',')
    .map((p) => p.trim())
    .filter((p) => /^\d{1,6}$/.test(p));
  if (parts.length === 0) return undefined;
  return parts.map((p) => TMDB_TO_WATCHMODE_GENRE[p] || p).join(',');
}

function sanitizeTypes(raw?: string): string {
  const parts = String(raw || '')
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);

  const mapped: string[] = [];
  for (const p of parts) {
    if (p === 'tv' || p === 'series') {
      mapped.push('tv_series', 'tv_miniseries');
    } else if (p === 'movies') {
      mapped.push('movie');
    } else if (p === 'all') {
      mapped.push('movie', 'tv_series', 'tv_miniseries');
    } else if (VALID_TYPES.has(p)) {
      mapped.push(p);
    }
  }
  const uniq = Array.from(new Set(mapped));
  return uniq.length > 0 ? uniq.join(',') : 'movie,tv_series,tv_miniseries';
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
    if (map.size > 0) {
      sourceLogoCache.set(cleanRegions, { at: Date.now(), map });
    }
  } catch {}
  return map;
}

function getCachedWatchmodeDetailRaw(wmId: number, requireSources = false): any | null {
  ensureWmDiskLoaded();
  const prefix = `/title/${wmId}/details/`;
  let fallback: any | null = null;
  for (const [key, entry] of apiCache.entries()) {
    if (key.startsWith(prefix) && Date.now() - entry.at < Math.max(entry.ttl, STALE_MAX_MS)) {
      if (Array.isArray(entry.value?.sources)) return entry.value;
      fallback = entry.value;
    }
  }
  return requireSources ? null : fallback;
}

function formatWatchmodeDetail(d: any, sourceLogoMap?: Map<number, string>): WatchmodeTitleSummary {
  const mediaType: 'movie' | 'tv' = isTvType(d?.tmdb_type || d?.type) ? 'tv' : 'movie';
  const wmId = Number(d.id);
  const tmdbNum = d.tmdb_id && Number.isFinite(Number(d.tmdb_id)) && Number(d.tmdb_id) > 0 ? Number(d.tmdb_id) : undefined;
  const imdbId = d.imdb_id && /^tt\d{4,12}$/i.test(d.imdb_id) ? String(d.imdb_id) : undefined;
  const canonicalId = String(tmdbNum || imdbId || wmId);
  const releaseIso = normalizeDateIso(d.release_date) || (d.year ? `${d.year}-01-01` : undefined);

  rememberIdLinks({ id: wmId, watchmode_id: wmId, imdb_id: imdbId, tmdb_id: tmdbNum, type: mediaType });

  const tmdbImgs = getCachedTmdbImagesForImdbId(imdbId);
  const poster =
    tmdbImgs?.poster ||
    upgradeTmdbImageUrl(d.posterLarge, 'w500') ||
    upgradeTmdbImageUrl(d.poster, 'w500') ||
    safeHttpUrl(d.posterMedium) ||
    null;
  const backdrop =
    tmdbImgs?.backdrop ||
    upgradeTmdbImageUrl(d.backdrop, 'w1280') ||
    poster;

  const genreIds = Array.isArray(d.genres) ? d.genres : [];
  const genreNames = Array.isArray(d.genre_names) ? d.genre_names : [];
  const genres = genreNames.map((name: string, i: number) => ({
    id: Number(genreIds[i] || i + 1),
    name: String(name),
  }));

  const sources = formatSourcesArray(d.sources, sourceLogoMap);
  const maxSourceSeasons = sources.reduce((m, s) => Math.max(m, s.seasons || 0), 0);
  const maxSourceEpisodes = sources.reduce((m, s) => Math.max(m, s.episodes || 0), 0);

  return {
    id: canonicalId,
    watchmode_id: wmId,
    imdb_id: imdbId,
    tmdb_id: tmdbNum,
    title: String(d.title || d.original_title || 'Untitled'),
    name: String(d.title || d.original_title || 'Untitled'),
    original_title: d.original_title ? String(d.original_title) : undefined,
    original_name: d.original_title ? String(d.original_title) : undefined,
    overview: String(d.plot_overview || ''),
    poster_path: poster,
    backdrop_path: backdrop,
    media_type: mediaType,
    release_date: mediaType === 'movie' ? releaseIso : undefined,
    first_air_date: mediaType === 'tv' ? releaseIso : undefined,
    end_year: typeof d.end_year === 'number' ? d.end_year : null,
    vote_average: typeof d.user_rating === 'number' ? d.user_rating : 0,
    vote_count: 0,
    critic_score: typeof d.critic_score === 'number' ? d.critic_score : null,
    popularity: typeof d.popularity_percentile === 'number' ? d.popularity_percentile : undefined,
    content_rating: d.us_rating ? String(d.us_rating) : d.content_ratings?.US ? String(d.content_ratings.US) : null,
    genres,
    runtime: typeof d.runtime_minutes === 'number' && d.runtime_minutes > 0 ? d.runtime_minutes : undefined,
    number_of_seasons: mediaType === 'tv' && maxSourceSeasons > 0 ? maxSourceSeasons : undefined,
    number_of_episodes: mediaType === 'tv' && maxSourceEpisodes > 0 ? maxSourceEpisodes : undefined,
    networks: Array.isArray(d.network_names) ? d.network_names.map(String) : undefined,
    trailer: safeHttpUrl(d.trailer),
    trailer_thumbnail: safeHttpUrl(d.trailer_thumbnail),
    will_you_like_this: d.will_you_like_this ? String(d.will_you_like_this) : null,
    review_summary: d.review_summary ? String(d.review_summary) : null,
    similar_titles: Array.isArray(d.similar_titles) ? d.similar_titles.map(Number).filter((n: number) => Number.isFinite(n) && n > 0) : [],
    sources,
  };
}

async function enrichSummaryCards(rawItems: any[]): Promise<WatchmodeTitleSummary[]> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return [];

  const cards = rawItems.map((item) => {
    const wmId = Number(item.id);
    const mediaType: 'movie' | 'tv' = isTvType(item.tmdb_type || item.type) ? 'tv' : 'movie';
    const tmdbNum = item.tmdb_id && Number.isFinite(Number(item.tmdb_id)) && Number(item.tmdb_id) > 0 ? Number(item.tmdb_id) : undefined;
    const imdbId = item.imdb_id && /^tt\d{4,12}$/i.test(item.imdb_id) ? String(item.imdb_id) : undefined;
    const canonicalId = String(tmdbNum || imdbId || wmId);
    const yearStr = item.year ? `${item.year}-01-01` : undefined;
    rememberIdLinks({ id: wmId, watchmode_id: wmId, imdb_id: imdbId, tmdb_id: tmdbNum, type: mediaType });

    const cachedDetail = getCachedWatchmodeDetailRaw(wmId);
    if (cachedDetail) {
      return formatWatchmodeDetail(cachedDetail);
    }

    const rawPoster = item.poster_url || item.image_url || item.poster;
    const poster = upgradeTmdbImageUrl(rawPoster, 'w342');
    const summary: WatchmodeTitleSummary = {
      id: canonicalId,
      watchmode_id: wmId,
      imdb_id: imdbId,
      tmdb_id: tmdbNum,
      title: String(item.title || item.name || 'Untitled'),
      name: String(item.title || item.name || 'Untitled'),
      overview: '',
      poster_path: poster,
      backdrop_path: upgradeTmdbImageUrl(item.backdrop, 'w1280') || null,
      media_type: mediaType,
      release_date: mediaType === 'movie' ? (normalizeDateIso(item.source_release_date) || yearStr) : undefined,
      first_air_date: mediaType === 'tv' ? (normalizeDateIso(item.source_release_date) || yearStr) : undefined,
      vote_average: typeof item.user_rating === 'number' ? item.user_rating : 0,
      vote_count: 0,
      popularity: typeof item.popularity_percentile === 'number' ? item.popularity_percentile : undefined,
    };
    return summary;
  });

  // Enrich missing posters/backdrops in one fast parallel wave without blocking on extra /images calls.
  const needingArt = cards.filter((c) => c.imdb_id && (!c.poster_path || !c.backdrop_path));
  if (needingArt.length > 0) {
    const CONCURRENCY = Math.min(24, needingArt.length);
    let idx = 0;
    const worker = async () => {
      while (idx < needingArt.length) {
        const current = needingArt[idx++];
        if (!current?.imdb_id) continue;
        try {
          const imgs = await lookupTmdbImagesForImdbId(current.imdb_id, true);
          if (!current.poster_path && imgs.poster) current.poster_path = imgs.poster;
          if (!current.backdrop_path && imgs.backdrop) current.backdrop_path = imgs.backdrop;
        } catch {}
      }
    };
    await Promise.race([
      Promise.all(Array.from({ length: CONCURRENCY }, () => worker())),
      new Promise<void>((resolve) => setTimeout(resolve, 1800)),
    ]);
  }

  return cards;
}

export async function resolveWatchmodeId(
  idOrExternal: string | number,
  hintType?: 'movie' | 'tv' | 'auto',
  directWmId?: string | number | null
): Promise<number | null> {
  ensureWmDiskLoaded();
  if (directWmId !== undefined && directWmId !== null) {
    const parsedDirect = Number(directWmId);
    if (Number.isFinite(parsedDirect) && parsedDirect > 0) {
      return parsedDirect;
    }
  }

  const raw = String(idOrExternal || '').trim();
  if (!raw) return null;

  // 1. IMDb ID (tt...)
  if (/^tt\d{4,12}$/i.test(raw)) {
    const lower = raw.toLowerCase();
    const cached = idLookupCache.get(`imdb:${lower}`);
    if (cached && Date.now() - cached.at < TTL.ID_MAP) return cached.wmId;
    const reqKey = `imdb:${lower}`;
    const existing = resolveInflight.get(reqKey);
    if (existing) return existing;
    const p = (async () => {
      const data = await watchmodeFetch<{ title_results?: any[] }>(
        '/search/',
        { search_field: 'imdb_id', search_value: lower },
        TTL.ID_MAP
      );
      const match = data?.title_results?.[0];
      if (match?.id) {
        rememberIdLinks(match);
        scheduleWmDiskSave();
        return Number(match.id);
      }
      return null;
    })().finally(() => resolveInflight.delete(reqKey));
    resolveInflight.set(reqKey, p);
    return p;
  }

  if (!/^\d{1,12}$/.test(raw)) return null;
  const num = Number(raw);

  // 2. Check cached mappings first (explicit Watchmode ID or TMDB ID)
  if (hintType === 'movie' || hintType === 'tv') {
    const tmdbHit = idLookupCache.get(`tmdb:${hintType}:${num}`);
    if (tmdbHit && Date.now() - tmdbHit.at < TTL.ID_MAP) return tmdbHit.wmId;
  }
  const wmHit = idLookupCache.get(`wm:${num}`);
  if (wmHit && Date.now() - wmHit.at < TTL.ID_MAP) return wmHit.wmId;
  const anyTmdbHit = idLookupCache.get(`tmdb:any:${num}`);
  if (anyTmdbHit && Date.now() - anyTmdbHit.at < TTL.ID_MAP) return anyTmdbHit.wmId;

  const reqKey = `${hintType || 'auto'}:${raw}`;
  const existing = resolveInflight.get(reqKey);
  if (existing) return existing;

  const p = (async () => {
    // 3. Query Watchmode search by TMDB ID using hintType first (so ID collisions between TMDB & Watchmode never mismatch)
    const fields: string[] =
      hintType === 'tv'
        ? ['tmdb_tv_id', 'tmdb_movie_id']
        : ['tmdb_movie_id', 'tmdb_tv_id'];

    for (const field of fields) {
      try {
        const data = await watchmodeFetch<{ title_results?: any[] }>(
          '/search/',
          { search_field: field, search_value: raw },
          TTL.ID_MAP
        );
        const match = data?.title_results?.[0];
        if (match?.id) {
          rememberIdLinks(match);
          scheduleWmDiskSave();
          return Number(match.id);
        }
      } catch {}
    }

    // 4. Finally treat numeric ID as a direct Watchmode ID (e.g. 3173903 for Breaking Bad)
    return num;
  })().finally(() => resolveInflight.delete(reqKey));

  resolveInflight.set(reqKey, p);
  return p;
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
  const page = Math.max(1, Math.min(100, Number(params.page) || 1));
  const limit = Math.max(1, Math.min(50, Number(params.limit) || 24));
  const sortBy = params.sortBy && VALID_SORT_BY.has(params.sortBy) ? params.sortBy : 'popularity_desc';
  const types = sanitizeTypes(params.types);
  const genres = sanitizeGenreIds(params.genres);
  const sourceIds = sanitizeSourceIds(params.sourceIds);
  const regions = sanitizeRegions(params.regions);

  try {
    const data = await watchmodeFetch<{
      titles?: any[];
      page?: number;
      total_pages?: number;
      total_results?: number;
    }>(
      '/list-titles/',
      {
        types,
        sort_by: sortBy,
        genres,
        source_ids: sourceIds,
        regions: sourceIds ? regions : undefined,
        page,
        limit,
      },
      TTL.LIST
    );

    const rawTitles = Array.isArray(data?.titles) ? data.titles : [];
    const titles = await enrichSummaryCards(rawTitles);

    return {
      titles,
      page: Number(data?.page || page),
      total_pages: Number(data?.total_pages || 1),
      total_results: Number(data?.total_results || titles.length),
    };
  } catch (err) {
    if (err instanceof WatchmodeConfigError) throw err;
    const pool = collectCachedRawTitles(types);
    if (pool.length === 0) throw err;
    const start = (page - 1) * limit;
    const slice = pool.slice(start, start + limit);
    const titles = await enrichSummaryCards(slice);
    return {
      titles,
      page,
      total_pages: Math.max(1, Math.ceil(pool.length / limit)),
      total_results: pool.length,
    };
  }
}

export async function getWatchmodeReleases(params: {
  types?: string;
  limit?: number;
  regions?: string;
  sourceIds?: string;
}): Promise<{ releases: WatchmodeTitleSummary[] }> {
  const limit = Math.max(1, Math.min(50, Number(params.limit) || 24));
  const types = sanitizeTypes(params.types);
  const regions = sanitizeRegions(params.regions);
  const sourceIds = sanitizeSourceIds(params.sourceIds);

  const data = await watchmodeFetch<{ releases?: any[] }>(
    '/releases/',
    { types, limit, regions, source_ids: sourceIds },
    TTL.RELEASES
  );

  const seen = new Set<number>();
  const deduped: any[] = [];
  for (const r of Array.isArray(data?.releases) ? data.releases : []) {
    const id = Number(r?.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    deduped.push(r);
  }
  const releases = await enrichSummaryCards(deduped);
  return { releases };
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
  const clean = String(params.query || '').trim().slice(0, 120);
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

  const t = String(params.type || 'all').toLowerCase();
  // Watchmode autocomplete-search search_type: 2=all titles, 3=movies, 4=TV
  const searchType = t === 'movie' || t === 'movies' ? 3 : t === 'tv' || t === 'series' ? 4 : 2;

  try {
    const autoData = await watchmodeFetch<{ results?: any[] }>(
      '/autocomplete-search/',
      { search_value: clean, search_type: searchType },
      TTL.SEARCH
    );

    const rawResults = Array.isArray(autoData?.results)
      ? autoData.results.filter((r) => r?.result_type === 'title' || (!r?.result_type && r?.id))
      : [];

    if (rawResults.length > 0) {
      const results = await enrichSummaryCards(rawResults);
      return { results, hasMore: false, totalResults: results.length };
    }

    // Fallback to full name search if autocomplete returns nothing
    const typesFilter = t === 'movie' || t === 'movies' ? 'movie' : t === 'tv' || t === 'series' ? 'tv_series,tv_miniseries' : undefined;
    const fullData = await watchmodeFetch<{ title_results?: any[] }>(
      '/search/',
      { search_field: 'name', search_value: clean, types: typesFilter },
      TTL.SEARCH
    );
    const fullResults = await enrichSummaryCards(Array.isArray(fullData?.title_results) ? fullData.title_results : []);
    return { results: fullResults, hasMore: false, totalResults: fullResults.length };
  } catch (err) {
    if (err instanceof WatchmodeConfigError) throw err;
    const typesFilter = t === 'movie' || t === 'movies' ? 'movie' : t === 'tv' || t === 'series' ? 'tv_series,tv_miniseries' : undefined;
    const needle = clean.toLowerCase();
    const matches = collectCachedRawTitles(typesFilter).filter((item) => {
      const title = String(item?.title || item?.name || '').toLowerCase();
      return title.includes(needle);
    });
    const results = await enrichSummaryCards(matches.slice(0, 24));
    return { results, hasMore: false, totalResults: results.length };
  }
}

export async function getWatchmodeTitleDetails(
  idOrExternal: string | number,
  hintType?: 'movie' | 'tv',
  includeSources = true,
  regions = 'US',
  directWmId?: string | number | null
): Promise<WatchmodeTitleSummary | null> {
  const wmId = await resolveWatchmodeId(idOrExternal, hintType, directWmId);
  if (!wmId) return null;

  try {
    const cachedRaw = getCachedWatchmodeDetailRaw(wmId, includeSources);
    const detailsPromise = cachedRaw
      ? Promise.resolve(cachedRaw)
      : watchmodeFetch<any>(
          `/title/${wmId}/details/`,
          includeSources ? { append_to_response: 'sources', regions: sanitizeRegions(regions) } : {},
          TTL.DETAILS
        );
    const logoMapPromise = includeSources ? getSourceLogoMap(regions) : Promise.resolve(undefined);
    const seasonsPromise =
      hintType === 'tv' ? getWatchmodeTitleSeasons(wmId, 'tv', wmId).catch(() => []) : Promise.resolve(null);

    const [raw, sourceLogoMap, prefetchedSeasons] = await Promise.all([
      detailsPromise,
      logoMapPromise,
      seasonsPromise,
    ]);
    if (!raw || !raw.id) return null;
    const formatted = formatWatchmodeDetail(raw, sourceLogoMap);

    // Ensure the detail view uses the exact same official TMDB poster/backdrop as the grid card
    if (formatted.imdb_id && !getCachedTmdbImagesForImdbId(formatted.imdb_id)) {
      try {
        const imgs = await lookupTmdbImagesForImdbId(formatted.imdb_id, true);
        if (imgs.poster) formatted.poster_path = imgs.poster;
        if (imgs.backdrop) formatted.backdrop_path = imgs.backdrop;
      } catch {}
    }

    // Attach season summaries for TV shows using Watchmode /seasons/ (cached 6h)
    if (formatted.media_type === 'tv') {
      try {
        const seasons = prefetchedSeasons ?? (await getWatchmodeTitleSeasons(wmId, 'tv', wmId));
        if (seasons.length > 0) {
          formatted.seasons = seasons;
          const regularSeasons = seasons.filter((s) => s.season_number > 0);
          formatted.number_of_seasons = regularSeasons.length || seasons.length;
          formatted.number_of_episodes = regularSeasons.reduce((sum, s) => sum + s.episode_count, 0);
        }
      } catch {}
    }

    return formatted;
  } catch (err: any) {
    if (err instanceof WatchmodeUpstreamError && err.statusCode === 404) return null;
    if (!(err instanceof WatchmodeConfigError)) {
      const anyCached = getCachedWatchmodeDetailRaw(wmId, false);
      if (anyCached && anyCached.id) {
        return formatWatchmodeDetail(anyCached);
      }
    }
    throw err;
  }
}

export async function getWatchmodeTitleSources(
  idOrExternal: string | number,
  regions = 'US',
  hintType?: 'movie' | 'tv',
  directWmId?: string | number | null
): Promise<WatchmodeSourceItem[]> {
  const wmId = await resolveWatchmodeId(idOrExternal, hintType, directWmId);
  if (!wmId) return [];

  const cleanRegions = sanitizeRegions(regions);
  const cachedWithSources = getCachedWatchmodeDetailRaw(wmId, true);
  if (cachedWithSources?.sources) {
    const logoMap = await getSourceLogoMap(cleanRegions);
    return formatSourcesArray(cachedWithSources.sources as any[], logoMap);
  }
  try {
    const [raw, logoMap] = await Promise.all([
      watchmodeFetch<any[]>(`/title/${wmId}/sources/`, { regions: cleanRegions }, TTL.TITLE_SOURCES),
      getSourceLogoMap(cleanRegions),
    ]);
    return formatSourcesArray(raw, logoMap);
  } catch (err) {
    if (err instanceof WatchmodeConfigError) throw err;
    return [];
  }
}

export async function getWatchmodeTitleSeasons(
  idOrExternal: string | number,
  hintType: 'movie' | 'tv' = 'tv',
  directWmId?: string | number | null
): Promise<NonNullable<WatchmodeTitleSummary['seasons']>> {
  const wmId = await resolveWatchmodeId(idOrExternal, hintType, directWmId);
  if (!wmId) return [];

  const raw = await watchmodeFetch<any[]>(`/title/${wmId}/seasons/`, {}, TTL.SEASONS);
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => ({
      id: Number(s?.id || s?.number || 0),
      name: String(s?.name || `Season ${s?.number ?? 1}`),
      season_number: Number(s?.number ?? 0),
      episode_count: Number(s?.episode_count || 0),
      poster_path: upgradeTmdbImageUrl(s?.poster_url, 'w342'),
      overview: s?.overview ? String(s.overview) : '',
      air_date: normalizeDateIso(s?.air_date) || '',
    }))
    .sort((a, b) => a.season_number - b.season_number);
}

export async function getWatchmodeTitleEpisodes(
  idOrExternal: string | number,
  seasonNumber?: number,
  hintType: 'movie' | 'tv' = 'tv',
  directWmId?: string | number | null
): Promise<WatchmodeEpisode[]> {
  const wmId = await resolveWatchmodeId(idOrExternal, hintType, directWmId);
  if (!wmId) return [];

  const raw = await watchmodeFetch<any[]>(`/title/${wmId}/episodes/`, {}, TTL.EPISODES);
  if (!Array.isArray(raw)) return [];

  const filtered =
    typeof seasonNumber === 'number' && Number.isFinite(seasonNumber)
      ? raw.filter((ep) => Number(ep?.season_number) === seasonNumber)
      : raw;

  return filtered
    .map((ep) => ({
      id: ep?.id || `${wmId}-s${ep?.season_number}e${ep?.episode_number}`,
      name: String(ep?.name || `Episode ${ep?.episode_number || 1}`),
      overview: ep?.overview ? String(ep.overview) : '',
      episode_number: Number(ep?.episode_number || 1),
      season_number: Number(ep?.season_number || seasonNumber || 1),
      still_path: upgradeTmdbImageUrl(ep?.thumbnail_url, 'w780'),
      air_date: normalizeDateIso(ep?.release_date) || '',
      runtime: typeof ep?.runtime_minutes === 'number' && ep.runtime_minutes > 0 ? ep.runtime_minutes : undefined,
      vote_average: undefined,
      imdb_id: ep?.imdb_id ? String(ep.imdb_id) : null,
      sources: formatSourcesArray(ep?.sources),
    }))
    .sort((a, b) => a.season_number - b.season_number || a.episode_number - b.episode_number);
}

export async function getWatchmodeTitleCastCrew(
  idOrExternal: string | number,
  hintType?: 'movie' | 'tv',
  directWmId?: string | number | null
): Promise<WatchmodeCastMember[]> {
  const wmId = await resolveWatchmodeId(idOrExternal, hintType, directWmId);
  if (!wmId) return [];

  const raw = await watchmodeFetch<any[]>(`/title/${wmId}/cast-crew/`, {}, TTL.CAST);
  if (!Array.isArray(raw)) return [];

  const castOnly = raw.filter((p) => String(p?.type || '').toLowerCase() === 'cast');
  const pool = castOnly.length > 0 ? castOnly : raw;

  return pool
    .sort((a, b) => (Number(a?.order) || 999) - (Number(b?.order) || 999))
    .slice(0, 12)
    .map((p) => ({
      id: Number(p?.person_id || 0),
      name: String(p?.full_name || 'Unknown'),
      character: String(p?.role || p?.type || ''),
      type: String(p?.type || 'Cast'),
      profile_path: upgradeTmdbImageUrl(p?.headshot_url, 'w185'),
      episode_count: typeof p?.episode_count === 'number' ? p.episode_count : undefined,
      order: typeof p?.order === 'number' ? p.order : undefined,
    }));
}

export async function getWatchmodeSimilarTitles(
  idOrExternal: string | number,
  hintType?: 'movie' | 'tv',
  limit = 10,
  directWmId?: string | number | null
): Promise<WatchmodeTitleSummary[]> {
  const wmIdResolved = await resolveWatchmodeId(idOrExternal, hintType, directWmId);
  if (!wmIdResolved) return [];
  const cachedRaw = getCachedWatchmodeDetailRaw(wmIdResolved, false);
  const similarIds: number[] = Array.isArray(cachedRaw?.similar_titles)
    ? cachedRaw.similar_titles.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
    : (await getWatchmodeTitleDetails(wmIdResolved, hintType, false, 'US', wmIdResolved))?.similar_titles || [];

  const ids = similarIds.slice(0, Math.max(1, Math.min(10, limit)));
  if (ids.length === 0) return [];

  // Serve cached similar titles immediately and cap outbound uncached fetches to avoid 429 bursts
  const cachedHits: WatchmodeTitleSummary[] = [];
  const missingIds: number[] = [];
  for (const wmId of ids) {
    const hit = getCachedWatchmodeDetailRaw(wmId, false);
    if (hit && hit.id) cachedHits.push(formatWatchmodeDetail(hit));
    else missingIds.push(wmId);
  }

  if (missingIds.length === 0 || isWatchmodeCoolingDown()) {
    return cachedHits;
  }

  const fetchBatch = missingIds.slice(0, 4);
  const settled = await Promise.allSettled(
    fetchBatch.map((wmId) =>
      watchmodeFetch<any>(
        `/title/${wmId}/details/`,
        { append_to_response: 'sources', regions: 'US' },
        TTL.DETAILS
      ).then((d) => (d && d.id ? formatWatchmodeDetail(d) : null))
    )
  );
  const fetched = settled
    .map((r) => (r.status === 'fulfilled' ? r.value : null))
    .filter((x): x is WatchmodeTitleSummary => Boolean(x));
  return [...cachedHits, ...fetched];
}
