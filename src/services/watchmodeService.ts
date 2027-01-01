// Client catalog service powered by TMDB (via server-side /api/tmdb/* proxy).
// Preserves Watchmode CDN artwork proxy (/api/watchmode/artwork & /api/watchmode/logo).

export interface WatchmodeSource {
  source_id: number;
  name: string;
  type: 'sub' | 'free' | 'tve' | 'rent' | 'buy' | string;
  region: string;
  web_url: string | null;
  format: string | null;
  price: number | null;
  seasons?: number | null;
  episodes?: number | null;
  logo_100px?: string | null;
}

export interface WatchmodeMedia {
  id: string | number;
  watchmode_id?: number;
  imdb_id?: string;
  tmdb_id?: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  tagline?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  logo_path?: string | null;
  provider_artwork_url?: string | null;
  provider_artwork_source?: string | null;
  media_type?: 'movie' | 'tv';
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
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  runtime?: number;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  status?: string;
  in_production?: boolean;
  last_air_date?: string | null;
  tvdb_id?: number | null;
  last_episode_to_air?: { season_number: number; episode_number: number; name?: string; air_date?: string } | null;
  next_episode_to_air?: { season_number: number; episode_number: number; name?: string; air_date?: string } | null;
  networks?: string[];
  trailer?: string | null;
  trailer_thumbnail?: string | null;
  will_you_like_this?: string | null;
  review_summary?: string | null;
  similar_titles?: number[];
  sources?: WatchmodeSource[];
  seasons?: {
    id: number;
    name: string;
    season_number: number;
    episode_count: number;
    aired_episode_count?: number;
    poster_path: string | null;
    overview?: string;
    air_date?: string;
    is_special?: boolean;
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
  episode_type?: string;
  is_aired?: boolean;
  imdb_id?: string | null;
  sources?: WatchmodeSource[];
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  type?: string;
  profile_path: string | null;
  episode_count?: number;
}

export class WatchmodeNotConfiguredError extends Error {
  constructor(message = 'TMDB API key is not configured on the server.') {
    super(message);
    this.name = 'WatchmodeNotConfiguredError';
  }
}

export const FALLBACK_POSTER_URL = '/placeholder-poster.svg';

function normalizeWatchmodeImageUrl(path: string | null | undefined, fallback: string): string {
  if (!path) return fallback;
  const s = String(path).trim();
  if (!s) return fallback;
  if (s.startsWith('/placeholder-') || s.startsWith('/api/watchmode/artwork') || s.startsWith('/assets/')) return s;
  if (/^https?:\/\//i.test(s)) return `/api/watchmode/artwork?u=${encodeURIComponent(s)}`;
  return fallback;
}

export const getPosterUrl = (path: string | null | undefined, _size?: string) =>
  normalizeWatchmodeImageUrl(path, FALLBACK_POSTER_URL);

export const getBackdropUrl = (path: string | null | undefined, _size?: string) =>
  normalizeWatchmodeImageUrl(path, FALLBACK_POSTER_URL);

/**
 * Returns the clean, textless (no baked-in title logo) TMDB artwork URL via /api/tmdb/textless,
 * falling back seamlessly to the provided poster/backdrop URL when unavailable.
 */
export const getTextlessArtworkUrl = (
  item: {
    id?: number | string | null;
    tmdb_id?: number | string | null;
    media_type?: 'movie' | 'tv' | string;
    title?: string | null;
    first_air_date?: string | null;
  } | null | undefined,
  kind: 'poster' | 'backdrop',
  fallbackPath: string | null | undefined
): string | null => {
  const fbUrl = normalizeWatchmodeImageUrl(fallbackPath, '');
  const rawTmdb = item?.tmdb_id ?? item?.id;
  const tmdbStr = rawTmdb != null ? String(rawTmdb).trim() : '';
  if (!/^\d+$/.test(tmdbStr) || Number(tmdbStr) <= 0) {
    return fbUrl || null;
  }
  const isTV =
    item?.media_type === 'tv' ||
    (item?.media_type !== 'movie' && !item?.title && Boolean(item?.first_air_date));
  const qs = new URLSearchParams({
    tmdb: tmdbStr,
    type: isTV ? 'tv' : 'movie',
    kind,
    v: '2',
  });
  if (fbUrl) qs.set('fb', fbUrl);
  return `/api/tmdb/textless?${qs.toString()}`;
};

export const getTitleLogoUrl = (
  item: {
    logo_path?: string | null;
    imdb_id?: string | null;
    tmdb_id?: number | string | null;
    id?: number | string | null;
    media_type?: 'movie' | 'tv' | string;
    title?: string | null;
    name?: string | null;
    poster_path?: string | null;
    backdrop_path?: string | null;
  } | null | undefined
): string | null => {
  if (!item) return null;
  if (
    item.logo_path &&
    (item.logo_path.startsWith('/api/watchmode/artwork') || item.logo_path.startsWith('/api/watchmode/logo')) &&
    !item.logo_path.includes('tmdb%3A')
  ) {
    return item.logo_path;
  }
  const rawImdb = typeof item.imdb_id === 'string' ? item.imdb_id.trim().toLowerCase() : '';
  const artImdb = (`${item.backdrop_path || ''} ${item.poster_path || ''}`.match(/\b(tt\d{5,12})\b/i) || [])[1]?.toLowerCase() || '';
  const imdb = /^tt\d{4,12}$/.test(rawImdb) ? rawImdb : artImdb;
  const tmdbNum = Number(item.tmdb_id ?? item.id);
  const type = item.media_type === 'tv' ? 'tv' : item.media_type === 'movie' ? 'movie' : '';
  const title = (item.title || item.name || '').trim();
  const params = new URLSearchParams();
  if (imdb) params.set('imdb', imdb);
  if (Number.isFinite(tmdbNum) && tmdbNum > 0) params.set('tmdb', String(tmdbNum));
  if (type) params.set('type', type);
  if (title) params.set('title', title);
  if (params.toString()) {
    return `/api/watchmode/logo?${params.toString()}`;
  }
  return null;
};

/**
 * Verified multi-CDN mirrors for movie/TV posters, thumbnails & backdrops:
 * 1. media.themoviedb.org (official TMDB CDN mirror)
 * 2. wsrv.nl (global Cloudflare-backed WebP image CDN)
 * 3. images.weserv.nl (Weserv edge CDN mirror)
 * 4. i0.wp.com (Automattic Photon global CDN edge 0)
 * 5. i1.wp.com (Automattic Photon global CDN edge 1)
 * 6. images.metahub.space & live.metahub.space (IMDb poster/background CDN)
 */
export const ARTWORK_IMAGE_CDNS = [
  'https://media.themoviedb.org',
  'https://wsrv.nl',
  'https://images.weserv.nl',
  'https://i0.wp.com',
  'https://i1.wp.com',
  'https://images.metahub.space',
  'https://live.metahub.space',
] as const;

export function getArtworkCdnUrls(
  rawUrl: string | null | undefined,
  opts?: { kind?: 'poster' | 'backdrop'; imdbId?: string | null }
): string[] {
  const s = String(rawUrl || '').trim();
  if (!s || s.startsWith('/placeholder-')) return [];
  let originUrl = s;
  if (s.startsWith('/api/watchmode/artwork')) {
    try {
      const u = new URL(s, 'http://localhost').searchParams.get('u');
      if (u && /^https?:\/\//i.test(u)) originUrl = u;
    } catch {}
  }
  if (!/^https?:\/\//i.test(originUrl)) return [];

  const urls: string[] = [];
  const push = (u: string) => {
    if (u && !urls.includes(u)) urls.push(u);
  };

  let parsed: URL | null = null;
  try {
    parsed = new URL(originUrl);
  } catch {}

  if (parsed && (parsed.hostname === 'image.tmdb.org' || parsed.hostname === 'media.themoviedb.org')) {
    const mirrorHost = parsed.hostname === 'image.tmdb.org' ? 'media.themoviedb.org' : 'image.tmdb.org';
    const canonical = `https://image.tmdb.org${parsed.pathname}${parsed.search}`;
    push(`https://${mirrorHost}${parsed.pathname}${parsed.search}`);
    push(`https://wsrv.nl/?url=${encodeURIComponent(canonical)}&output=webp&q=85`);
    push(`https://images.weserv.nl/?url=${encodeURIComponent(canonical)}&output=webp&q=85`);
    push(`https://i0.wp.com/image.tmdb.org${parsed.pathname}`);
    push(`https://i1.wp.com/image.tmdb.org${parsed.pathname}`);
  } else if (parsed) {
    push(`https://wsrv.nl/?url=${encodeURIComponent(originUrl)}&output=webp&q=85`);
    push(`https://images.weserv.nl/?url=${encodeURIComponent(originUrl)}&output=webp&q=85`);
    push(`https://i0.wp.com/${parsed.hostname}${parsed.pathname}${parsed.search}`);
    push(`https://i1.wp.com/${parsed.hostname}${parsed.pathname}${parsed.search}`);
  }

  const imdb =
    (opts?.imdbId && /^tt\d{4,12}$/i.test(opts.imdbId.trim()) ? opts.imdbId.trim().toLowerCase() : null) ||
    (originUrl.match(/\b(tt\d{5,12})\b/i) || [])[1]?.toLowerCase() ||
    null;
  if (imdb) {
    const folder = opts?.kind === 'backdrop' ? 'background' : 'poster';
    push(`https://images.metahub.space/${folder}/medium/${imdb}/img`);
    push(`https://live.metahub.space/${folder}/medium/${imdb}/img`);
  }

  return urls;
}

export function handleWatchmodeImgError(
  e: { currentTarget: HTMLImageElement },
  rawUrl?: string | null
): void {
  const img = e.currentTarget;
  if (!img) return;
  const candidate = String(rawUrl || img.dataset.wmRaw || img.getAttribute('src') || '').trim();
  const isBackdrop =
    img.dataset.wmKind === 'backdrop' ||
    (img.clientWidth > 0 && img.clientHeight > 0 && img.clientWidth / img.clientHeight > 1.25);

  if (!img.dataset.wmProxyTried && /^https?:\/\//i.test(candidate)) {
    img.dataset.wmProxyTried = '1';
    img.src = `/api/watchmode/artwork?u=${encodeURIComponent(candidate)}`;
    return;
  }

  const cdnList = getArtworkCdnUrls(candidate, { kind: isBackdrop ? 'backdrop' : 'poster' });
  const nextIdx = Number(img.dataset.wmCdnIdx || '0');
  if (nextIdx < cdnList.length) {
    img.dataset.wmCdnIdx = String(nextIdx + 1);
    img.src = cdnList[nextIdx];
    return;
  }

  if (!img.getAttribute('src')?.includes('placeholder-poster')) {
    img.src = FALLBACK_POSTER_URL;
  }
}

const CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
const CATALOG_STALE_MS = 30 * 24 * 60 * 60 * 1000; // Max 30-day cache per Watchmode terms
const DETAIL_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SEARCH_TTL_MS = 2 * 60 * 60 * 1000;
const LS_CATALOG_PREFIX = 'wm_cat_v21:';
const LS_DETAIL_PREFIX = 'wm_det_v21:';
const LS_SEARCH_PREFIX = 'wm_srch_v22:';
const LS_ARTWORK_KEY = 'wm_art_v17';
const LS_STREAM_ART_KEY = 'wm_stream_art_v1';
const LS_RECENT_SEARCHES_KEY = 'frosthub_recent_searches_v1';

export interface StreamingArtworkOverride {
  backdrop_path: string;
  provider_artwork_url: string;
  provider_artwork_source?: string | null;
  at?: number;
}

let streamArtLoaded = false;
const streamArtMem = new Map<string, StreamingArtworkOverride>();

function ensureStreamArtLoaded(): void {
  if (streamArtLoaded || typeof window === 'undefined') return;
  streamArtLoaded = true;
  try {
    const ls = window.localStorage;
    ls.removeItem(LS_STREAM_ART_KEY);
    const toRemove: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (!k) continue;
      if (
        (k.startsWith('wm_cat_') && !k.startsWith(LS_CATALOG_PREFIX)) ||
        (k.startsWith('wm_det_') && !k.startsWith(LS_DETAIL_PREFIX)) ||
        (k.startsWith('wm_srch_') && !k.startsWith(LS_SEARCH_PREFIX)) ||
        (k.startsWith('wm_art_') && k !== LS_ARTWORK_KEY) ||
        k.startsWith('wm_stream_art_')
      ) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) ls.removeItem(k);
  } catch {}
}

function persistStreamArt(_updates: Record<string, StreamingArtworkOverride>): void {
  ensureStreamArtLoaded();
}

const getCatalogPageLimit = () => 24;

const catalogMemCache = new Map<string, { at: number; items: WatchmodeMedia[]; hasMore: boolean; totalResults?: number }>();
const detailMemCache = new Map<string, { at: number; item: WatchmodeMedia }>();
const searchMemCache = new Map<string, { at: number; results: WatchmodeMedia[]; hasMore: boolean; totalResults: number }>();
const seasonMemCache = new Map<string, { at: number; episodes: WatchmodeEpisode[] }>();
const castMemCache = new Map<string, { at: number; cast: CastMember[] }>();
const recsMemCache = new Map<string, { at: number; items: WatchmodeMedia[] }>();
const wmIdByCardId = new Map<string, number>();
const inflightRequests = new Map<string, Promise<any>>();
let tabsWarmed = false;
let lastPrefetchDetailAt = 0;

interface CachedArtworkEntry {
  at: number;
  poster?: string | null;
  backdrop?: string | null;
}

let artworkMapLoaded = false;
const artworkByWmId = new Map<number, CachedArtworkEntry>();

function ensureArtworkMapLoaded(): void {
  if (artworkMapLoaded || typeof window === 'undefined') return;
  artworkMapLoaded = true;
  try {
    const raw = window.localStorage.getItem(LS_ARTWORK_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedArtworkEntry>;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed || {})) {
      const id = Number(k);
      if (Number.isFinite(id) && id > 0 && v && now - v.at <= CATALOG_STALE_MS) {
        artworkByWmId.set(id, v);
      }
    }
  } catch {}
}

function saveArtworkForItems(items: WatchmodeMedia[] | null | undefined): void {
  if (!Array.isArray(items) || typeof window === 'undefined') return;
  ensureArtworkMapLoaded();
  let changed = false;
  const now = Date.now();
  for (const it of items) {
    const wmId = Number(it?.watchmode_id);
    if (!Number.isFinite(wmId) || wmId <= 0) continue;
    if (it.poster_path || it.backdrop_path) {
      artworkByWmId.set(wmId, {
        at: now,
        poster: it.poster_path || null,
        backdrop: it.backdrop_path || it.poster_path || null,
      });
      changed = true;
    }
  }
  if (changed) {
    try {
      const obj: Record<string, CachedArtworkEntry> = {};
      const entries = Array.from(artworkByWmId.entries()).slice(-500);
      for (const [id, v] of entries) obj[String(id)] = v;
      window.localStorage.setItem(LS_ARTWORK_KEY, JSON.stringify(obj));
    } catch {}
  }
}

function applyCachedArtwork(items: WatchmodeMedia[]): WatchmodeMedia[] {
  ensureArtworkMapLoaded();
  return items.map((it) => {
    const wmId = Number(it?.watchmode_id);
    if (!Number.isFinite(wmId) || wmId <= 0) return it;
    const cached = artworkByWmId.get(wmId);
    if (!cached) return it;
    if (it.poster_path && it.backdrop_path) return it;
    return {
      ...it,
      poster_path: it.poster_path || cached.poster || null,
      backdrop_path: it.backdrop_path || cached.backdrop || it.poster_path || cached.poster || null,
    };
  });
}

function readDetailFromStorage(key: string): { at: number; item: WatchmodeMedia } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LS_DETAIL_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; item: WatchmodeMedia };
    if (!parsed?.item || Date.now() - parsed.at > CATALOG_STALE_MS) {
      window.localStorage.removeItem(LS_DETAIL_PREFIX + key);
      return null;
    }
    rememberWmIds([parsed.item]);
    detailMemCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function saveDetailEntry(key: string, item: WatchmodeMedia): void {
  rememberWmIds([item]);
  saveArtworkForItems([item]);
  const entry = { at: Date.now(), item };
  detailMemCache.set(key, entry);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LS_DETAIL_PREFIX + key, JSON.stringify(entry));
    } catch {}
  }
}

function readSearchFromStorage(
  key: string
): { at: number; results: WatchmodeMedia[]; hasMore: boolean; totalResults: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LS_SEARCH_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; results: WatchmodeMedia[]; hasMore: boolean; totalResults: number };
    if (!parsed || !Array.isArray(parsed.results) || Date.now() - parsed.at > CATALOG_STALE_MS) {
      window.localStorage.removeItem(LS_SEARCH_PREFIX + key);
      return null;
    }
    rememberWmIds(parsed.results);
    const results = applyCachedArtwork(parsed.results);
    const entry = { ...parsed, results };
    searchMemCache.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

function saveSearchEntry(key: string, results: WatchmodeMedia[], hasMore: boolean, totalResults: number): void {
  rememberWmIds(results);
  saveArtworkForItems(results);
  const entry = { at: Date.now(), results, hasMore, totalResults };
  searchMemCache.set(key, entry);
  if (typeof window !== 'undefined' && results.length > 0) {
    try {
      window.localStorage.setItem(LS_SEARCH_PREFIX + key, JSON.stringify(entry));
    } catch {}
  }
}

function rememberWmIds(items: WatchmodeMedia[] | null | undefined): void {
  if (!Array.isArray(items)) return;
  for (const item of items) {
    const wm = Number(item?.watchmode_id);
    if (item && Number.isFinite(wm) && wm > 0) {
      wmIdByCardId.set(String(item.id), wm);
      if (item.imdb_id) wmIdByCardId.set(String(item.imdb_id).toLowerCase(), wm);
      wmIdByCardId.set(String(wm), wm);
    }
  }
}

function getWmIdQuery(id: string | number): string {
  const str = String(id || '').trim();
  const hit = wmIdByCardId.get(str) || wmIdByCardId.get(str.toLowerCase());
  return hit ? `&wm_id=${hit}` : '';
}

function readCatalogFromStorage(key: string): { at: number; items: WatchmodeMedia[]; hasMore: boolean; totalResults?: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LS_CATALOG_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; items: WatchmodeMedia[]; hasMore: boolean; totalResults?: number };
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    if (Date.now() - parsed.at > CATALOG_STALE_MS) {
      window.localStorage.removeItem(LS_CATALOG_PREFIX + key);
      return null;
    }
    rememberWmIds(parsed.items);
    const items = applyCachedArtwork(parsed.items);
    const entry = { ...parsed, items };
    catalogMemCache.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

function saveCatalogEntry(key: string, items: WatchmodeMedia[], hasMore: boolean, totalResults?: number): void {
  rememberWmIds(items);
  saveArtworkForItems(items);
  const entry = { at: Date.now(), items, hasMore, totalResults };
  catalogMemCache.set(key, entry);
  if (typeof window !== 'undefined' && key.endsWith(':1') && items.length > 0) {
    try {
      const compact = items.slice(0, 24).map((it) => ({
        id: it.id,
        watchmode_id: it.watchmode_id,
        imdb_id: it.imdb_id,
        tmdb_id: it.tmdb_id,
        title: it.title,
        name: it.name,
        overview: it.overview,
        poster_path: it.poster_path,
        backdrop_path: it.backdrop_path,
        media_type: it.media_type,
        release_date: it.release_date,
        first_air_date: it.first_air_date,
        vote_average: it.vote_average,
        vote_count: it.vote_count,
        popularity: it.popularity,
      }));
      window.localStorage.setItem(
        LS_CATALOG_PREFIX + key,
        JSON.stringify({ at: entry.at, items: compact, hasMore, totalResults })
      );
    } catch {}
  }
}

function getCatalogEntry(key: string): { at: number; items: WatchmodeMedia[]; hasMore: boolean; totalResults?: number; fresh: boolean } | null {
  const mem = catalogMemCache.get(key) || readCatalogFromStorage(key);
  if (!mem) return null;
  const age = Date.now() - mem.at;
  if (age > CATALOG_STALE_MS) {
    catalogMemCache.delete(key);
    return null;
  }
  return { ...mem, fresh: age <= CATALOG_TTL_MS };
}

async function apiGet<T>(path: string): Promise<T> {
  const existing = inflightRequests.get(path);
  if (existing) return existing as Promise<T>;

  const p = (async (): Promise<T> => {
    const resp = await fetch(path, { headers: { Accept: 'application/json' } });
    if (resp.status === 503) {
      let msg = 'TMDB API key is not configured on the server.';
      try {
        const body = await resp.json();
        if (body?.error) msg = String(body.error);
      } catch {}
      throw new WatchmodeNotConfiguredError(msg);
    }
    if (!resp.ok) {
      let msg = `TMDB request failed (${resp.status})`;
      try {
        const body = await resp.json();
        if (body?.error) msg = String(body.error);
      } catch {}
      throw new Error(msg);
    }
    return (await resp.json()) as T;
  })().finally(() => {
    inflightRequests.delete(path);
  });

  inflightRequests.set(path, p);
  return p;
}

function resolveMediaTypeHint(id: string | number, fallback?: 'movie' | 'tv'): 'movie' | 'tv' | undefined {
  const str = String(id || '').trim();
  const cachedMovie = detailMemCache.get(`movie:${str}`);
  const cachedTv = detailMemCache.get(`tv:${str}`);
  if (fallback === 'tv' && cachedTv) return 'tv';
  if (fallback === 'movie' && cachedMovie) return 'movie';
  return fallback;
}

function buildListKey(
  tab: 'all' | 'movies' | 'tv' | 'anime' | 'top_rated',
  genreId: number | string | null,
  providerId: string | null,
  page = 1
): string {
  return `list:${tab}:${genreId ?? 'all'}:${providerId ?? 'all'}:${page}`;
}

export const preloadImages = (items: WatchmodeMedia[], limit = 6) => {
  if (typeof window === 'undefined' || !Array.isArray(items)) return;
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite')) {
    return;
  }
  const safeLimit = Math.min(limit, 6);
  items.slice(0, safeLimit).forEach((item) => {
    const art = item.backdrop_path || item.poster_path;
    if (art) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = getBackdropUrl(art);
    }
    const logo = getTitleLogoUrl(item);
    if (logo) {
      const logoImg = new Image();
      logoImg.referrerPolicy = 'no-referrer';
      logoImg.src = logo;
    }
  });
};

export async function getRealContentRating(id: string | number, mediaType: 'movie' | 'tv'): Promise<string | null> {
  const details = mediaType === 'tv' ? await watchmodeService.getTVDetails(id) : await watchmodeService.getMovieDetails(id);
  return details?.content_rating || null;
}

export function tokenizeMatchQuery(raw: string): string[] {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function parseClientSearchQuery(raw: string): {
  clean: string;
  titleQuery: string;
  targetYear: number | null;
  qTokens: string[];
} {
  const clean = String(raw || '').trim().slice(0, 120);
  const tokens = tokenizeMatchQuery(clean);
  if (tokens.length >= 2) {
    const yearIdx = tokens.findIndex((t) => /^(19\d{2}|20[0-3]\d)$/.test(t));
    if (yearIdx >= 0) {
      const targetYear = Number(tokens[yearIdx]);
      const rest = tokens.filter((_, idx) => idx !== yearIdx);
      if (rest.length > 0) {
        return { clean, titleQuery: rest.join(' '), targetYear, qTokens: rest };
      }
    }
  }
  return { clean, titleQuery: clean, targetYear: null, qTokens: tokens };
}

function damerauLevenshteinClient(a: string, b: string, maxDist = 2): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[la][lb];
}

function fuzzyClientTokenSim(word: string, qt: string): number {
  if (!word || !qt) return 0;
  if (word === qt) return 1;
  if (word.startsWith(qt)) return 0.94;
  if (qt.length >= 3 && word.includes(qt)) return 0.72;
  if (qt.length < 4) return 0;
  const maxEdits = qt.length <= 6 ? 1 : 2;
  if (qt.length <= 5 && word[0] !== qt[0]) return 0;
  const fullDist = damerauLevenshteinClient(word, qt, maxEdits);
  if (fullDist <= maxEdits) return fullDist === 1 ? 0.68 : 0.54;
  if (word.length > qt.length) {
    for (const sliceLen of [qt.length, qt.length + 1]) {
      if (sliceLen <= word.length) {
        if (damerauLevenshteinClient(word.slice(0, sliceLen), qt, 1) <= 1 && word[0] === qt[0]) {
          return 0.6;
        }
      }
    }
  }
  return 0;
}

export function scorePartialTitleMatch(title: string | null | undefined, query: string): number {
  const { qTokens } = parseClientSearchQuery(query);
  if (qTokens.length === 0) return 0;
  const cleanTitle = String(title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanTitle) return 0;
  const words = cleanTitle.split(' ');
  const cleanQuery = qTokens.join(' ');
  const articleStripped = cleanTitle.replace(/^(the|a|an)\s+/, '').trim();
  const compactTitle = cleanTitle.replace(/\s+/g, '');
  const compactArticle = articleStripped.replace(/\s+/g, '');
  const compactQuery = qTokens.join('');

  if (cleanTitle === cleanQuery) return 1200;
  if (articleStripped && articleStripped === cleanQuery) return 1140;
  if (compactTitle === compactQuery || (compactArticle && compactArticle === compactQuery)) return 1080;
  if (cleanTitle.startsWith(cleanQuery) && words.length <= qTokens.length + 1) return 960;
  if (articleStripped && articleStripped.startsWith(cleanQuery) && articleStripped.split(' ').length <= qTokens.length + 1) {
    return 930;
  }
  if (compactQuery.length >= 4 && (compactTitle.startsWith(compactQuery) || compactArticle.startsWith(compactQuery))) {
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
    let bestSim = 0;
    let bestIdx = -1;
    for (let i = 0; i < words.length; i++) {
      const sim = fuzzyClientTokenSim(words[i], qt);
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
    if (qTokens.length === 1 && compactTitle.includes(qt)) {
      fuzzyUsed++;
      fuzzySum += 0.7;
      continue;
    }
    return 0;
  }

  if (exactOrPrefixHits === 0 && fuzzyUsed === qTokens.length && qTokens.length > 1) {
    if (fuzzySum / qTokens.length < 0.62) return 0;
  }

  let score = exactOrPrefixHits * 175 + fuzzySum * 90 - fuzzyUsed * 35;
  if (inOrder) score += 105;
  if (words[0]?.startsWith(qTokens[0]) || articleStripped.startsWith(qTokens[0])) score += 85;
  if (cleanTitle.includes(cleanQuery)) score += 170;
  else if (compactQuery.length >= 5 && compactTitle.includes(compactQuery)) score += 135;
  score -= Math.min(160, Math.max(0, words.length - qTokens.length) * 20);
  return Math.max(35, Math.round(score));
}

function collectAllCachedClientMedia(): WatchmodeMedia[] {
  const map = new Map<string, WatchmodeMedia>();
  const push = (it: WatchmodeMedia | null | undefined) => {
    if (!it || (!it.title && !it.name)) return;
    const mt = it.media_type === 'tv' ? 'tv' : 'movie';
    const key = `${mt}:${it.tmdb_id || it.watchmode_id || it.id}`;
    const existing = map.get(key);
    if (!existing || (!existing.overview && it.overview)) {
      map.set(key, it);
    }
  };
  for (const entry of catalogMemCache.values()) {
    entry.items?.forEach(push);
  }
  for (const entry of detailMemCache.values()) {
    push(entry.item);
  }
  for (const entry of searchMemCache.values()) {
    entry.results?.forEach(push);
  }
  if (typeof window !== 'undefined' && map.size < 40) {
    try {
      const ls = window.localStorage;
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (!k) continue;
        if (k.startsWith(LS_CATALOG_PREFIX) || k.startsWith(LS_SEARCH_PREFIX)) {
          const parsed = JSON.parse(ls.getItem(k) || 'null');
          const list = parsed?.items || parsed?.results;
          if (Array.isArray(list)) list.forEach(push);
        }
      }
    } catch {}
  }
  return Array.from(map.values());
}

export const watchmodeService = {
  getWatchmodeStatus: async (): Promise<{ configured: boolean }> => {
    try {
      return await apiGet<{ configured: boolean }>('/api/tmdb/status');
    } catch {
      return { configured: false };
    }
  },

  getInstantFeedSnapshot: (
    tab: 'all' | 'movies' | 'tv' | 'anime' | 'top_rated',
    genreId: number | string | null,
    query: string,
    providerId: string | null = null
  ): WatchmodeMedia[] | null => {
    if (query.trim()) {
      const instant = watchmodeService.searchCachedTitles(query, tab === 'top_rated' ? 'all' : tab);
      return instant.length > 0 ? instant : null;
    }
    const key = buildListKey(tab, genreId, providerId, 1);
    const hit = getCatalogEntry(key);
    if (hit) return hit.items;
    return null;
  },

  searchCachedTitles: (
    query: string,
    tab: 'all' | 'movies' | 'tv' | 'anime' | 'top_rated' = 'all'
  ): WatchmodeMedia[] => {
    const { clean, titleQuery, targetYear } = parseClientSearchQuery(query);
    if (!clean) return [];
    const searchStr = titleQuery || clean;
    const pool = collectAllCachedClientMedia().filter((item) => {
      if (tab === 'movies') return item.media_type === 'movie' || (!item.first_air_date && Boolean(item.title));
      if (tab === 'tv') return item.media_type === 'tv' || Boolean(item.first_air_date && !item.title);
      if (tab === 'anime') return Array.isArray(item.genre_ids) && item.genre_ids.includes(16);
      return true;
    });
    const JUNK_RE =
      /\b(the\s+musical|musical|special\s+edition|collector'?s?\s+edition|anniversary\s+edition|extended\s+(?:cut|edition)|director'?s?\s+cut|mini[\s-]movies?|movie\s+collection|mini\s+movie\s+collections?|bonus\s+(?:features?|disc|content)|making\s+(?:of|the|season\b)|behind\s+the\s+scenes|featurette|fan\s+(?:film|edit|cut)|unofficial|read[\s-]along|audiobook|sing[\s-]along|let'?s\s+play|stage\s+show|live\s+on\s+stage|theatre\s+version|stage\s+version|fireplace|yule\s+log|official\s+podcast)\b/i;
    const scored = pool
      .filter((item) => {
        const t = String(item.title || item.name || '');
        if (!t || JUNK_RE.test(t)) return false;
        const vc = item.vote_count || 0;
        const pop = item.popularity || 0;
        return vc >= 100 || (vc >= 25 && pop >= 18) || (Boolean(item.overview) && pop >= 10 && Boolean(item.imdb_id));
      })
      .map((item) => ({
        item,
        score: Math.max(
          scorePartialTitleMatch(item.title || item.name, searchStr),
          scorePartialTitleMatch(item.original_title || item.original_name, searchStr)
        ),
      }))
      .filter((entry) => entry.score > 0);
    const hasYearHit =
      targetYear !== null &&
      scored.some((e) => Number((e.item.release_date || e.item.first_air_date || '').slice(0, 4)) === targetYear);
    scored.sort((a, b) => {
      const rank = (e: { item: WatchmodeMedia; score: number }) => {
        const tier = e.score >= 1060 ? 3 : e.score >= 320 ? 2 : 1;
        const pop = Math.min(240, e.item.popularity || 0);
        const voteBonus = Math.min(180, Math.log10((e.item.vote_count || 0) + 1) * 42);
        let yearBoost = 0;
        if (targetYear !== null) {
          const yr = Number((e.item.release_date || e.item.first_air_date || '').slice(0, 4));
          if (yr === targetYear) yearBoost = 850;
          else if (yr && Math.abs(yr - targetYear) === 1) yearBoost = 160;
          else if (hasYearHit) yearBoost = -260;
        }
        return tier * 240 + yearBoost + pop * 3.4 + voteBonus + e.score * 0.22;
      };
      return rank(b) - rank(a);
    });
    return applyCachedArtwork(scored.slice(0, 24).map((e) => e.item));
  },

  getRecentSearches: (): string[] => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(LS_RECENT_SEARCHES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()).slice(0, 8) : [];
    } catch {
      return [];
    }
  },

  recordRecentSearch: (query: string): string[] => {
    const clean = String(query || '').trim();
    if (!clean || clean.length < 2 || typeof window === 'undefined') return [];
    const prev = watchmodeService.getRecentSearches();
    const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    try {
      window.localStorage.setItem(LS_RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {}
    return next;
  },

  removeRecentSearch: (query: string): string[] => {
    if (typeof window === 'undefined') return [];
    const next = watchmodeService.getRecentSearches().filter((x) => x.toLowerCase() !== query.trim().toLowerCase());
    try {
      window.localStorage.setItem(LS_RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {}
    return next;
  },

  getPopularSearchCandidates: (
    tab: 'all' | 'movies' | 'tv' | 'anime' | 'top_rated' = 'all'
  ): WatchmodeMedia[] => {
    const pool = collectAllCachedClientMedia().filter((item) => {
      if (tab === 'movies') return item.media_type === 'movie';
      if (tab === 'tv') return item.media_type === 'tv';
      if (tab === 'anime') return Array.isArray(item.genre_ids) && item.genre_ids.includes(16);
      return true;
    });
    pool.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    return applyCachedArtwork(pool.slice(0, 14));
  },

  rememberWatchmodeId: (media: WatchmodeMedia | null | undefined) => {
    if (media) rememberWmIds([media]);
  },

  prefetchDetails: (id: string | number, mediaType: 'movie' | 'tv' = 'movie') => {
    const cacheKey = `${mediaType}:${String(id)}`;
    if (detailMemCache.has(cacheKey) || readDetailFromStorage(cacheKey)) return;
    const now = Date.now();
    if (now - lastPrefetchDetailAt < 250) return;
    lastPrefetchDetailAt = now;
    if (mediaType === 'tv') void watchmodeService.getTVDetails(id).catch(() => {});
    else void watchmodeService.getMovieDetails(id).catch(() => {});
  },

  prefetchProvider: (
    providerId: string,
    tab: 'all' | 'movies' | 'tv' | 'anime' | 'top_rated' = 'all',
    genreId: number | string | null = null
  ) => {
    const key = buildListKey(tab, genreId, providerId, 1);
    if (catalogMemCache.has(key) || readCatalogFromStorage(key)) return;
    if (tab === 'all' || tab === 'top_rated') {
      void watchmodeService
        .discoverByProviderAll(providerId, 1, genreId, tab === 'top_rated' ? 'relevance_desc' : 'popularity_desc')
        .catch(() => {});
    } else if (tab === 'anime') {
      void watchmodeService.discoverByProvider(providerId, 'anime', 1, genreId).catch(() => {});
    } else {
      void watchmodeService.discoverByProvider(providerId, tab === 'tv' ? 'tv' : 'movie', 1, genreId).catch(() => {});
    }
  },

  warmTabsInBackground: () => {
    if (tabsWarmed || typeof window === 'undefined') return;
    tabsWarmed = true;
    const run = async () => {
      try { await watchmodeService.getPopularMovies(1); } catch {}
      try { await watchmodeService.getPopularTV(1); } catch {}
      try { await watchmodeService.getPopularAnime(1); } catch {}
      try { await watchmodeService.getTopRatedMovies(1); } catch {}
    };
    window.setTimeout(() => {
      if (typeof (window as any).requestIdleCallback === 'function') {
        (window as any).requestIdleCallback(() => void run(), { timeout: 2500 });
      } else {
        void run();
      }
    }, 1200);
  },

  getCatalogMeta: (
    tab: 'all' | 'movies' | 'tv' | 'anime' | 'top_rated',
    genreId: number | string | null = null,
    providerId: string | null = null,
    page = 1
  ): { hasMore: boolean; totalResults?: number } | null => {
    const key = buildListKey(tab, genreId, providerId, page);
    const hit = catalogMemCache.get(key) || readCatalogFromStorage(key);
    return hit ? { hasMore: hit.hasMore, totalResults: hit.totalResults } : null;
  },

  getTrending: async (
    mediaType: 'all' | 'movie' | 'tv' = 'all',
    _timeWindow?: string,
    page = 1
  ): Promise<WatchmodeMedia[]> => {
    const tab = mediaType === 'tv' ? 'tv' : mediaType === 'movie' ? 'movies' : 'all';
    const key = buildListKey(tab, null, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const types = mediaType === 'tv' ? 'tv' : mediaType === 'movie' ? 'movies' : 'all';
    const limit = getCatalogPageLimit();
    const data = await apiGet<{ titles: WatchmodeMedia[]; page: number; total_pages: number; total_results?: number }>(
      `/api/tmdb/list?types=${encodeURIComponent(types)}&sort_by=popularity_desc&page=${page}&limit=${limit}`
    );
    const items = Array.isArray(data.titles) ? applyCachedArtwork(data.titles) : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore, data.total_results);
    return items;
  },

  getPopularMovies: async (page = 1): Promise<WatchmodeMedia[]> => {
    const key = buildListKey('movies', null, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const limit = getCatalogPageLimit();
    const data = await apiGet<{ titles: WatchmodeMedia[]; page: number; total_pages: number; total_results?: number }>(
      `/api/tmdb/list?types=movies&sort_by=popularity_desc&page=${page}&limit=${limit}`
    );
    const items = Array.isArray(data.titles) ? applyCachedArtwork(data.titles) : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore, data.total_results);
    return items;
  },

  getPopularTV: async (page = 1): Promise<WatchmodeMedia[]> => {
    const key = buildListKey('tv', null, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const limit = getCatalogPageLimit();
    const data = await apiGet<{ titles: WatchmodeMedia[]; page: number; total_pages: number; total_results?: number }>(
      `/api/tmdb/list?types=tv&sort_by=popularity_desc&page=${page}&limit=${limit}`
    );
    const items = Array.isArray(data.titles) ? applyCachedArtwork(data.titles) : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore, data.total_results);
    return items;
  },

  getPopularAnime: async (page = 1): Promise<WatchmodeMedia[]> => {
    const key = buildListKey('anime', null, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const limit = getCatalogPageLimit();
    const data = await apiGet<{ titles: WatchmodeMedia[]; page: number; total_pages: number; total_results?: number }>(
      `/api/tmdb/list?types=anime&sort_by=popularity_desc&page=${page}&limit=${limit}`
    );
    const items = Array.isArray(data.titles) ? applyCachedArtwork(data.titles) : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore, data.total_results);
    return items;
  },

  getTopRatedMovies: async (page = 1): Promise<WatchmodeMedia[]> => {
    const key = buildListKey('top_rated', null, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const limit = getCatalogPageLimit();
    const data = await apiGet<{ titles: WatchmodeMedia[]; page: number; total_pages: number; total_results?: number }>(
      `/api/tmdb/list?types=all&sort_by=relevance_desc&page=${page}&limit=${limit}`
    );
    const items = Array.isArray(data.titles) ? applyCachedArtwork(data.titles) : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore, data.total_results);
    return items;
  },

  getReleases: async (types: 'all' | 'movie' | 'tv' | 'anime' = 'all', sourceIds?: string, limit = 48): Promise<WatchmodeMedia[]> => {
    const qs = new URLSearchParams({ types, limit: String(limit) });
    if (sourceIds) qs.set('source_ids', sourceIds);
    const data = await apiGet<{ releases: WatchmodeMedia[] }>(`/api/tmdb/releases?${qs.toString()}`);
    const items = Array.isArray(data.releases) ? applyCachedArtwork(data.releases) : [];
    saveArtworkForItems(items);
    return items;
  },

  discoverByGenre: async (
    genreId: number | string,
    mediaType: 'movie' | 'tv' | 'all' | 'anime' = 'movie',
    page = 1
  ): Promise<WatchmodeMedia[]> => {
    const tab = mediaType === 'tv' ? 'tv' : mediaType === 'anime' ? 'anime' : mediaType === 'all' ? 'all' : 'movies';
    const key = buildListKey(tab, genreId, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const limit = getCatalogPageLimit();
    const data = await apiGet<{ titles: WatchmodeMedia[]; page: number; total_pages: number; total_results?: number }>(
      `/api/tmdb/list?types=${mediaType}&genres=${encodeURIComponent(String(genreId))}&sort_by=popularity_desc&page=${page}&limit=${limit}`
    );
    const items = Array.isArray(data.titles) ? applyCachedArtwork(data.titles) : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore, data.total_results);
    return items;
  },

  discoverByProvider: async (
    providerId: string | number,
    mediaType: 'movie' | 'tv' | 'anime' = 'movie',
    page = 1,
    genreId: number | string | null = null,
    sortBy: 'popularity_desc' | 'relevance_desc' = 'popularity_desc'
  ): Promise<WatchmodeMedia[]> => {
    const tab = mediaType === 'tv' ? 'tv' : mediaType === 'anime' ? 'anime' : 'movies';
    const provStr = String(providerId);
    const key = buildListKey(sortBy === 'relevance_desc' && mediaType === 'movie' ? 'top_rated' : tab, genreId, provStr, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const limit = getCatalogPageLimit();
    const qs = new URLSearchParams({
      types: mediaType,
      source_ids: provStr,
      sort_by: sortBy,
      page: String(page),
      limit: String(limit),
    });
    if (genreId !== null && genreId !== undefined) qs.set('genres', String(genreId));

    const data = await apiGet<{ titles: WatchmodeMedia[]; page: number; total_pages: number; total_results?: number }>(
      `/api/tmdb/list?${qs.toString()}`
    );
    const items = Array.isArray(data.titles) ? applyCachedArtwork(data.titles) : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore, data.total_results);
    return items;
  },

  discoverByProviderAll: async (
    providerId: string | number,
    page = 1,
    genreId: number | string | null = null,
    sortBy: 'popularity_desc' | 'relevance_desc' = 'popularity_desc'
  ): Promise<WatchmodeMedia[]> => {
    const provStr = String(providerId);
    const key = buildListKey(sortBy === 'relevance_desc' ? 'top_rated' : 'all', genreId, provStr, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const limit = getCatalogPageLimit();
    const qs = new URLSearchParams({
      types: 'all',
      source_ids: provStr,
      sort_by: sortBy,
      page: String(page),
      limit: String(limit),
    });
    if (genreId !== null && genreId !== undefined) qs.set('genres', String(genreId));

    const data = await apiGet<{ titles: WatchmodeMedia[]; page: number; total_pages: number; total_results?: number }>(
      `/api/tmdb/list?${qs.toString()}`
    );
    const items = Array.isArray(data.titles) ? applyCachedArtwork(data.titles) : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore, data.total_results);
    return items;
  },

  searchMulti: async (query: string, page = 1, tab: 'all' | 'movies' | 'tv' | 'anime' = 'all'): Promise<WatchmodeMedia[]> => {
    const res = await watchmodeService.searchMultiPaginated(query, page, tab);
    return res.results;
  },

  searchMultiPaginated: async (
    query: string,
    page = 1,
    tab: 'all' | 'movies' | 'tv' | 'anime' = 'all'
  ): Promise<{ results: WatchmodeMedia[]; hasMore: boolean; totalResults: number }> => {
    const clean = query.trim();
    if (!clean) return { results: [], hasMore: false, totalResults: 0 };

    const typeParam = tab === 'movies' ? 'movie' : tab === 'tv' ? 'tv' : tab === 'anime' ? 'anime' : 'all';
    const cacheKey = `${typeParam}:${page}:${clean.toLowerCase()}`;
    const hit = searchMemCache.get(cacheKey) || readSearchFromStorage(cacheKey);
    const qs = new URLSearchParams({ q: clean, type: typeParam, page: String(page) });
    const reqUrl = `/api/tmdb/search?${qs.toString()}`;

    if (hit) {
      if (Date.now() - hit.at > SEARCH_TTL_MS) {
        void apiGet<{ results: WatchmodeMedia[]; hasMore: boolean; totalResults: number }>(reqUrl)
          .then((data) => {
            const results = Array.isArray(data.results) ? applyCachedArtwork(data.results) : [];
            saveSearchEntry(cacheKey, results, Boolean(data.hasMore), Number(data.totalResults) || results.length);
          })
          .catch(() => {});
      }
      return { results: hit.results, hasMore: hit.hasMore, totalResults: hit.totalResults };
    }

    const data = await apiGet<{ results: WatchmodeMedia[]; hasMore: boolean; totalResults: number }>(reqUrl);
    const results = Array.isArray(data.results) ? applyCachedArtwork(data.results) : [];
    const hasMore = Boolean(data.hasMore);
    const totalResults = Number(data.totalResults) || results.length;
    saveSearchEntry(cacheKey, results, hasMore, totalResults);
    return { results, hasMore, totalResults };
  },

  getMovieDetails: async (id: string | number): Promise<WatchmodeMedia | null> => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return null;
    const cacheKey = `movie:${cleanId}`;
    const hit = detailMemCache.get(cacheKey) || readDetailFromStorage(cacheKey);
    const reqUrl = `/api/tmdb/details/${encodeURIComponent(cleanId)}?type=movie&include_sources=1${getWmIdQuery(cleanId)}`;
    if (hit) {
      if (Date.now() - hit.at > DETAIL_TTL_MS) {
        void apiGet<WatchmodeMedia>(reqUrl).then((data) => { if (data) saveDetailEntry(cacheKey, data); }).catch(() => {});
      }
      return hit.item;
    }

    try {
      const data = await apiGet<WatchmodeMedia>(reqUrl);
      if (data) {
        saveDetailEntry(cacheKey, data);
        return data;
      }
      return null;
    } catch (err) {
      if (err instanceof WatchmodeNotConfiguredError) throw err;
      return null;
    }
  },

  getTVDetails: async (id: string | number): Promise<WatchmodeMedia | null> => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return null;
    const cacheKey = `tv:${cleanId}`;
    const hit = detailMemCache.get(cacheKey) || readDetailFromStorage(cacheKey);
    const reqUrl = `/api/tmdb/details/${encodeURIComponent(cleanId)}?type=tv&include_sources=1${getWmIdQuery(cleanId)}`;
    if (hit) {
      // Refresh TV details in the background much sooner so airing seasons/episodes stay in sync with servers
      if (Date.now() - hit.at > 15 * 60 * 1000) {
        void apiGet<WatchmodeMedia>(reqUrl).then((data) => { if (data) saveDetailEntry(cacheKey, data); }).catch(() => {});
      }
      return hit.item;
    }

    try {
      const data = await apiGet<WatchmodeMedia>(reqUrl);
      if (data) {
        saveDetailEntry(cacheKey, data);
        return data;
      }
      return null;
    } catch (err) {
      if (err instanceof WatchmodeNotConfiguredError) throw err;
      return null;
    }
  },

  getTitleSources: async (
    id: string | number,
    mediaType: 'movie' | 'tv' = 'movie',
    regions = 'US'
  ): Promise<WatchmodeSource[]> => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return [];
    const hint = resolveMediaTypeHint(cleanId, mediaType) || mediaType;
    const data = await apiGet<{ sources: WatchmodeSource[] }>(
      `/api/tmdb/title/${encodeURIComponent(cleanId)}/sources?type=${hint}&regions=${encodeURIComponent(regions)}${getWmIdQuery(cleanId)}`
    );
    return Array.isArray(data.sources) ? data.sources : [];
  },

  getWatchmodeSources: async (regions = 'US') => {
    const data = await apiGet<{ sources: any[] }>(`/api/tmdb/sources?regions=${encodeURIComponent(regions)}`);
    return Array.isArray(data.sources) ? data.sources : [];
  },

  getTVSeason: async (tvId: string | number, seasonNumber: number, bypassCache = false): Promise<{ episodes: WatchmodeEpisode[] }> => {
    const cleanId = String(tvId || '').trim();
    if (!cleanId) return { episodes: [] };
    const cacheKey = `tv:${cleanId}:s${seasonNumber}`;
    const hit = seasonMemCache.get(cacheKey);
    const SEASON_TTL_MS = 10 * 60 * 1000;
    if (!bypassCache && hit && hit.episodes.length > 0 && Date.now() - hit.at < SEASON_TTL_MS) {
      return { episodes: hit.episodes };
    }

    try {
      const data = await apiGet<{ episodes: WatchmodeEpisode[] }>(
        `/api/tmdb/title/${encodeURIComponent(cleanId)}/episodes?type=tv&season=${encodeURIComponent(String(seasonNumber))}${bypassCache ? '&refresh=1' : ''}${getWmIdQuery(cleanId)}`
      );
      const episodes = Array.isArray(data.episodes) ? data.episodes : [];
      if (episodes.length > 0) {
        seasonMemCache.set(cacheKey, { at: Date.now(), episodes });
      }
      return { episodes };
    } catch (err) {
      if (err instanceof WatchmodeNotConfiguredError) throw err;
      return { episodes: [] };
    }
  },

  getGenres: async (_mediaType: 'movie' | 'tv' = 'movie') => {
    try {
      return await apiGet<{ genres: { id: number; name: string }[] }>('/api/tmdb/genres');
    } catch {
      return {
        genres: [
          { id: 1, name: 'Action' },
          { id: 2, name: 'Adventure' },
          { id: 3, name: 'Animation' },
          { id: 4, name: 'Comedy' },
          { id: 5, name: 'Crime' },
          { id: 6, name: 'Documentary' },
          { id: 7, name: 'Drama' },
          { id: 8, name: 'Family' },
          { id: 9, name: 'Fantasy' },
          { id: 11, name: 'Horror' },
          { id: 13, name: 'Mystery' },
          { id: 14, name: 'Romance' },
          { id: 15, name: 'Science Fiction' },
          { id: 17, name: 'Thriller' },
        ],
      };
    }
  },

  getCredits: async (id: string | number, mediaType: 'movie' | 'tv' = 'movie'): Promise<CastMember[]> => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return [];
    const cacheKey = `${mediaType}:${cleanId}`;
    const hit = castMemCache.get(cacheKey);
    if (hit && Date.now() - hit.at < DETAIL_TTL_MS) return hit.cast;

    try {
      const data = await apiGet<{ cast: CastMember[] }>(
        `/api/tmdb/title/${encodeURIComponent(cleanId)}/cast-crew?type=${mediaType}${getWmIdQuery(cleanId)}`
      );
      const cast = Array.isArray(data.cast) ? data.cast : [];
      castMemCache.set(cacheKey, { at: Date.now(), cast });
      return cast;
    } catch {
      return [];
    }
  },

  getContentRating: getRealContentRating,

  getRecommendations: async (id: string | number, mediaType: 'movie' | 'tv' = 'movie'): Promise<WatchmodeMedia[]> => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return [];
    const cacheKey = `${mediaType}:${cleanId}`;
    const hit = recsMemCache.get(cacheKey);
    if (hit && Date.now() - hit.at < DETAIL_TTL_MS) return hit.items;
    try {
      const data = await apiGet<{ results: WatchmodeMedia[] }>(
        `/api/tmdb/title/${encodeURIComponent(cleanId)}/similar?type=${mediaType}&limit=10${getWmIdQuery(cleanId)}`
      );
      const items = Array.isArray(data.results) ? applyCachedArtwork(data.results) : [];
      rememberWmIds(items);
      saveArtworkForItems(items);
      recsMemCache.set(cacheKey, { at: Date.now(), items });
      return items;
    } catch {
      return [];
    }
  },

  getMediaImages: async (id: string | number, mediaType: 'movie' | 'tv' = 'movie'): Promise<string[]> => {
    const details = mediaType === 'tv' ? await watchmodeService.getTVDetails(id) : await watchmodeService.getMovieDetails(id);
    if (!details) return [];
    return [details.provider_artwork_url || details.backdrop_path || details.poster_path || ''].filter(Boolean);
  },

  getCachedStreamingArtworkMap: (): Record<string, StreamingArtworkOverride> => {
    ensureStreamArtLoaded();
    const out: Record<string, StreamingArtworkOverride> = {};
    for (const [k, v] of streamArtMem.entries()) out[k] = v;
    return out;
  },

  saveStreamingArtworkEntry: (
    item: Pick<WatchmodeMedia, 'id' | 'watchmode_id' | 'tmdb_id' | 'imdb_id' | 'provider_artwork_url' | 'backdrop_path' | 'provider_artwork_source'>
  ): void => {
    if (!item?.provider_artwork_url) return;
    const payload: StreamingArtworkOverride = {
      backdrop_path: item.backdrop_path || item.provider_artwork_url,
      provider_artwork_url: item.provider_artwork_url,
      provider_artwork_source: item.provider_artwork_source || null,
    };
    const updates: Record<string, StreamingArtworkOverride> = {};
    if (item.id !== undefined && item.id !== null) updates[String(item.id)] = payload;
    if (item.watchmode_id) updates[String(item.watchmode_id)] = payload;
    if (item.tmdb_id) updates[String(item.tmdb_id)] = payload;
    if (item.imdb_id) updates[String(item.imdb_id)] = payload;
    persistStreamArt(updates);
  },

  resolveStreamingArtworkBatch: async (
    _items: Array<{ id: string | number; watchmode_id?: number; media_type?: 'movie' | 'tv'; provider_artwork_url?: string | null }>,
    _preferProvider?: string | null,
    _onChunk?: (updates: Record<string, StreamingArtworkOverride>) => void
  ): Promise<Record<string, StreamingArtworkOverride>> => {
    ensureStreamArtLoaded();
    return {};
  },
};

export interface TitleReleaseAvailability {
  unavailable: boolean;
  waitDateLabel: string;
  message: string;
  subMessage: string;
  reason: 'unreleased' | 'no_digital_sources' | null;
}

export function getTitleReleaseAvailability(
  _media: WatchmodeMedia | null | undefined,
  _explicitSources?: WatchmodeSource[]
): TitleReleaseAvailability {
  return {
    unavailable: false,
    waitDateLabel: '',
    message: '',
    subMessage: '',
    reason: null,
  };
}

