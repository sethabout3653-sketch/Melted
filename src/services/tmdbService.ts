// Full Watchmode API client service (via server-side /api/watchmode/* proxy).
// Keeps WATCHMODE_API_KEY strictly on the server while preserving drop-in TMDBMedia types for playback & UI.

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

export interface TMDBMedia {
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
  media_type?: 'movie' | 'tv';
  release_date?: string;
  first_air_date?: string;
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
    poster_path: string | null;
    overview?: string;
    air_date?: string;
  }[];
}

export interface TMDBEpisode {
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
  constructor(message = 'Watchmode API key is not configured. Set WATCHMODE_API_KEY in Settings -> Secrets.') {
    super(message);
    this.name = 'WatchmodeNotConfiguredError';
  }
}

export const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';

function normalizeImageUrl(path: string | null | undefined, size: string, fallback: string): string {
  if (!path) return fallback;
  const s = String(path).trim();
  if (!s) return fallback;
  if (/^https?:\/\//i.test(s)) {
    return s.replace(/\/t\/p\/w\d+\//, `/t/p/${size}/`);
  }
  if (s.startsWith('/')) {
    return `${IMAGE_BASE_URL}/${size}${s}`;
  }
  return fallback;
}

export const getPosterUrl = (path: string | null, size: string = 'w500') =>
  normalizeImageUrl(path, size, '/placeholder-poster.svg');

export const getBackdropUrl = (path: string | null, size: string = 'w1280') =>
  normalizeImageUrl(path, size, '/placeholder-poster.svg');

const CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
const CATALOG_STALE_MS = 30 * 24 * 60 * 60 * 1000;
const DETAIL_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SEARCH_TTL_MS = 2 * 60 * 60 * 1000;
const LS_CATALOG_PREFIX = 'wm_cat_v1:';
const LS_DETAIL_PREFIX = 'wm_det_v1:';
const LS_SEARCH_PREFIX = 'wm_srch_v1:';

const catalogMemCache = new Map<string, { at: number; items: TMDBMedia[]; hasMore: boolean }>();
const detailMemCache = new Map<string, { at: number; item: TMDBMedia }>();
const searchMemCache = new Map<string, { at: number; results: TMDBMedia[]; hasMore: boolean; totalResults: number }>();
const seasonMemCache = new Map<string, { at: number; episodes: TMDBEpisode[] }>();
const castMemCache = new Map<string, { at: number; cast: CastMember[] }>();
const recsMemCache = new Map<string, { at: number; items: TMDBMedia[] }>();
const wmIdByCardId = new Map<string, number>();
const inflightRequests = new Map<string, Promise<any>>();
let tabsWarmed = false;
let lastPrefetchDetailAt = 0;

function readDetailFromStorage(key: string): { at: number; item: TMDBMedia } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LS_DETAIL_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; item: TMDBMedia };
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

function saveDetailEntry(key: string, item: TMDBMedia): void {
  rememberWmIds([item]);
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
): { at: number; results: TMDBMedia[]; hasMore: boolean; totalResults: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LS_SEARCH_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; results: TMDBMedia[]; hasMore: boolean; totalResults: number };
    if (!parsed || !Array.isArray(parsed.results) || Date.now() - parsed.at > CATALOG_STALE_MS) {
      window.localStorage.removeItem(LS_SEARCH_PREFIX + key);
      return null;
    }
    rememberWmIds(parsed.results);
    searchMemCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function saveSearchEntry(key: string, results: TMDBMedia[], hasMore: boolean, totalResults: number): void {
  rememberWmIds(results);
  const entry = { at: Date.now(), results, hasMore, totalResults };
  searchMemCache.set(key, entry);
  if (typeof window !== 'undefined' && results.length > 0) {
    try {
      window.localStorage.setItem(LS_SEARCH_PREFIX + key, JSON.stringify(entry));
    } catch {}
  }
}

function rememberWmIds(items: TMDBMedia[] | null | undefined): void {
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

function readCatalogFromStorage(key: string): { at: number; items: TMDBMedia[]; hasMore: boolean } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LS_CATALOG_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; items: TMDBMedia[]; hasMore: boolean };
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    if (Date.now() - parsed.at > CATALOG_STALE_MS) {
      window.localStorage.removeItem(LS_CATALOG_PREFIX + key);
      return null;
    }
    rememberWmIds(parsed.items);
    catalogMemCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function saveCatalogEntry(key: string, items: TMDBMedia[], hasMore: boolean): void {
  rememberWmIds(items);
  const entry = { at: Date.now(), items, hasMore };
  catalogMemCache.set(key, entry);
  // Persist page-1 snapshots so reloads render instantly in 0ms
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
        JSON.stringify({ at: entry.at, items: compact, hasMore })
      );
    } catch {}
  }
}

function getCatalogEntry(key: string): { at: number; items: TMDBMedia[]; hasMore: boolean; fresh: boolean } | null {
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
      let msg = 'Watchmode API key is not configured. Set WATCHMODE_API_KEY in Settings -> Secrets.';
      try {
        const body = await resp.json();
        if (body?.error) msg = String(body.error);
      } catch {}
      throw new WatchmodeNotConfiguredError(msg);
    }
    if (!resp.ok) {
      let msg = `Watchmode request failed (${resp.status})`;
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
  tab: 'all' | 'movies' | 'tv' | 'top_rated',
  genreId: number | string | null,
  providerId: string | null,
  page = 1
): string {
  return `list:${tab}:${genreId ?? 'all'}:${providerId ?? 'all'}:${page}`;
}

export const preloadImages = (items: TMDBMedia[], limit = 20) => {
  if (typeof window === 'undefined' || !Array.isArray(items)) return;
  items.slice(0, limit).forEach((item) => {
    if (item.poster_path) {
      const img = new Image();
      img.src = getPosterUrl(item.poster_path, 'w342');
    }
  });
};

export async function resolveTmdbId(id: string | number, _mediaType: 'movie' | 'tv'): Promise<string | null> {
  const str = String(id || '').trim();
  if (!str) return null;
  return str;
}

export async function getRealContentRating(id: string | number, mediaType: 'movie' | 'tv'): Promise<string | null> {
  const details = mediaType === 'tv' ? await tmdbService.getTVDetails(id) : await tmdbService.getMovieDetails(id);
  return details?.content_rating || null;
}

export const tmdbService = {
  getWatchmodeStatus: async (): Promise<{ configured: boolean }> => {
    try {
      return await apiGet<{ configured: boolean }>('/api/watchmode/status');
    } catch {
      return { configured: false };
    }
  },

  getInstantFeedSnapshot: (
    tab: 'all' | 'movies' | 'tv' | 'top_rated',
    genreId: number | string | null,
    query: string,
    providerId: string | null = null
  ): TMDBMedia[] | null => {
    if (query.trim()) return null;
    const key = buildListKey(tab, genreId, providerId, 1);
    const hit = getCatalogEntry(key);
    if (hit) return hit.items;
    return null;
  },

  rememberWatchmodeId: (media: TMDBMedia | null | undefined) => {
    if (media) rememberWmIds([media]);
  },

  prefetchDetails: (id: string | number, mediaType: 'movie' | 'tv' = 'movie') => {
    const cacheKey = `${mediaType}:${String(id)}`;
    if (detailMemCache.has(cacheKey) || readDetailFromStorage(cacheKey)) return;
    const now = Date.now();
    if (now - lastPrefetchDetailAt < 250) return;
    lastPrefetchDetailAt = now;
    if (mediaType === 'tv') void tmdbService.getTVDetails(id).catch(() => {});
    else void tmdbService.getMovieDetails(id).catch(() => {});
  },

  prefetchProvider: (
    providerId: string,
    tab: 'all' | 'movies' | 'tv' | 'top_rated' = 'all',
    genreId: number | string | null = null
  ) => {
    const key = buildListKey(tab, genreId, providerId, 1);
    if (catalogMemCache.has(key) || readCatalogFromStorage(key)) return;
    if (tab === 'all') {
      void tmdbService.discoverByProviderAll(providerId, 1, genreId).catch(() => {});
    } else {
      void tmdbService.discoverByProvider(providerId, tab === 'tv' ? 'tv' : 'movie', 1, genreId).catch(() => {});
    }
  },

  warmTabsInBackground: () => {
    if (tabsWarmed) return;
    tabsWarmed = true;
    void tmdbService.getPopularMovies(1).catch(() => {});
    void tmdbService.getPopularTV(1).catch(() => {});
    void tmdbService.getTopRatedMovies(1).catch(() => {});
  },

  getTrending: async (
    mediaType: 'all' | 'movie' | 'tv' = 'all',
    _timeWindow?: string,
    page = 1
  ): Promise<TMDBMedia[]> => {
    const tab = mediaType === 'tv' ? 'tv' : mediaType === 'movie' ? 'movies' : 'all';
    const key = buildListKey(tab, null, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const types = mediaType === 'tv' ? 'tv' : mediaType === 'movie' ? 'movie' : 'all';
    const data = await apiGet<{ titles: TMDBMedia[]; page: number; total_pages: number }>(
      `/api/watchmode/list?types=${encodeURIComponent(types)}&sort_by=popularity_desc&page=${page}&limit=24`
    );
    const items = Array.isArray(data.titles) ? data.titles : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore);
    return items;
  },

  getPopularMovies: async (page = 1): Promise<TMDBMedia[]> => {
    const key = buildListKey('movies', null, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const data = await apiGet<{ titles: TMDBMedia[]; page: number; total_pages: number }>(
      `/api/watchmode/list?types=movie&sort_by=popularity_desc&page=${page}&limit=24`
    );
    const items = Array.isArray(data.titles) ? data.titles : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore);
    return items;
  },

  getPopularTV: async (page = 1): Promise<TMDBMedia[]> => {
    const key = buildListKey('tv', null, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const data = await apiGet<{ titles: TMDBMedia[]; page: number; total_pages: number }>(
      `/api/watchmode/list?types=tv&sort_by=popularity_desc&page=${page}&limit=24`
    );
    const items = Array.isArray(data.titles) ? data.titles : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore);
    return items;
  },

  getTopRatedMovies: async (page = 1): Promise<TMDBMedia[]> => {
    const key = buildListKey('top_rated', null, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const data = await apiGet<{ titles: TMDBMedia[]; page: number; total_pages: number }>(
      `/api/watchmode/list?types=movie&sort_by=relevance_desc&page=${page}&limit=24`
    );
    const items = Array.isArray(data.titles) ? data.titles : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore);
    return items;
  },

  getReleases: async (types: 'all' | 'movie' | 'tv' = 'all', sourceIds?: string, limit = 24): Promise<TMDBMedia[]> => {
    const qs = new URLSearchParams({ types, limit: String(limit) });
    if (sourceIds) qs.set('source_ids', sourceIds);
    const data = await apiGet<{ releases: TMDBMedia[] }>(`/api/watchmode/releases?${qs.toString()}`);
    return Array.isArray(data.releases) ? data.releases : [];
  },

  discoverByGenre: async (
    genreId: number | string,
    mediaType: 'movie' | 'tv' = 'movie',
    page = 1
  ): Promise<TMDBMedia[]> => {
    const tab = mediaType === 'tv' ? 'tv' : 'movies';
    const key = buildListKey(tab, genreId, null, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const data = await apiGet<{ titles: TMDBMedia[]; page: number; total_pages: number }>(
      `/api/watchmode/list?types=${mediaType}&genres=${encodeURIComponent(String(genreId))}&sort_by=popularity_desc&page=${page}&limit=24`
    );
    const items = Array.isArray(data.titles) ? data.titles : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore);
    return items;
  },

  discoverByProvider: async (
    providerId: string | number,
    mediaType: 'movie' | 'tv' = 'movie',
    page = 1,
    genreId: number | string | null = null
  ): Promise<TMDBMedia[]> => {
    const tab = mediaType === 'tv' ? 'tv' : 'movies';
    const provStr = String(providerId);
    const key = buildListKey(tab, genreId, provStr, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const qs = new URLSearchParams({
      types: mediaType,
      source_ids: provStr,
      sort_by: 'popularity_desc',
      page: String(page),
      limit: '24',
    });
    if (genreId !== null && genreId !== undefined) qs.set('genres', String(genreId));

    const data = await apiGet<{ titles: TMDBMedia[]; page: number; total_pages: number }>(
      `/api/watchmode/list?${qs.toString()}`
    );
    const items = Array.isArray(data.titles) ? data.titles : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore);
    return items;
  },

  discoverByProviderAll: async (
    providerId: string | number,
    page = 1,
    genreId: number | string | null = null
  ): Promise<TMDBMedia[]> => {
    const provStr = String(providerId);
    const key = buildListKey('all', genreId, provStr, page);
    const hit = getCatalogEntry(key);
    if (hit?.fresh) return hit.items;

    const qs = new URLSearchParams({
      types: 'all',
      source_ids: provStr,
      sort_by: 'popularity_desc',
      page: String(page),
      limit: '24',
    });
    if (genreId !== null && genreId !== undefined) qs.set('genres', String(genreId));

    const data = await apiGet<{ titles: TMDBMedia[]; page: number; total_pages: number }>(
      `/api/watchmode/list?${qs.toString()}`
    );
    const items = Array.isArray(data.titles) ? data.titles : [];
    const hasMore = (data.page || page) < (data.total_pages || 1);
    saveCatalogEntry(key, items, hasMore);
    return items;
  },

  searchMulti: async (query: string, page = 1, tab: 'all' | 'movies' | 'tv' = 'all'): Promise<TMDBMedia[]> => {
    const res = await tmdbService.searchMultiPaginated(query, page, tab);
    return res.results;
  },

  searchMultiPaginated: async (
    query: string,
    page = 1,
    tab: 'all' | 'movies' | 'tv' = 'all'
  ): Promise<{ results: TMDBMedia[]; hasMore: boolean; totalResults: number }> => {
    const clean = query.trim();
    if (!clean) return { results: [], hasMore: false, totalResults: 0 };

    const typeParam = tab === 'movies' ? 'movie' : tab === 'tv' ? 'tv' : 'all';
    const cacheKey = `${typeParam}:${page}:${clean.toLowerCase()}`;
    const hit = searchMemCache.get(cacheKey) || readSearchFromStorage(cacheKey);
    const qs = new URLSearchParams({ q: clean, type: typeParam, page: String(page) });
    const reqUrl = `/api/watchmode/search?${qs.toString()}`;

    if (hit) {
      if (Date.now() - hit.at > SEARCH_TTL_MS) {
        void apiGet<{ results: TMDBMedia[]; hasMore: boolean; totalResults: number }>(reqUrl)
          .then((data) => {
            const results = Array.isArray(data.results) ? data.results : [];
            saveSearchEntry(cacheKey, results, Boolean(data.hasMore), Number(data.totalResults) || results.length);
          })
          .catch(() => {});
      }
      return { results: hit.results, hasMore: hit.hasMore, totalResults: hit.totalResults };
    }

    const data = await apiGet<{ results: TMDBMedia[]; hasMore: boolean; totalResults: number }>(reqUrl);
    const results = Array.isArray(data.results) ? data.results : [];
    const hasMore = Boolean(data.hasMore);
    const totalResults = Number(data.totalResults) || results.length;
    saveSearchEntry(cacheKey, results, hasMore, totalResults);
    return { results, hasMore, totalResults };
  },

  getMovieDetails: async (id: string | number): Promise<TMDBMedia | null> => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return null;
    const cacheKey = `movie:${cleanId}`;
    const hit = detailMemCache.get(cacheKey) || readDetailFromStorage(cacheKey);
    const reqUrl = `/api/watchmode/details/${encodeURIComponent(cleanId)}?type=movie&include_sources=1${getWmIdQuery(cleanId)}`;
    if (hit) {
      if (Date.now() - hit.at > DETAIL_TTL_MS) {
        void apiGet<TMDBMedia>(reqUrl).then((data) => { if (data) saveDetailEntry(cacheKey, data); }).catch(() => {});
      }
      return hit.item;
    }

    try {
      const data = await apiGet<TMDBMedia>(reqUrl);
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

  getTVDetails: async (id: string | number): Promise<TMDBMedia | null> => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return null;
    const cacheKey = `tv:${cleanId}`;
    const hit = detailMemCache.get(cacheKey) || readDetailFromStorage(cacheKey);
    const reqUrl = `/api/watchmode/details/${encodeURIComponent(cleanId)}?type=tv&include_sources=1${getWmIdQuery(cleanId)}`;
    if (hit) {
      if (Date.now() - hit.at > DETAIL_TTL_MS) {
        void apiGet<TMDBMedia>(reqUrl).then((data) => { if (data) saveDetailEntry(cacheKey, data); }).catch(() => {});
      }
      return hit.item;
    }

    try {
      const data = await apiGet<TMDBMedia>(reqUrl);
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
      `/api/watchmode/title/${encodeURIComponent(cleanId)}/sources?type=${hint}&regions=${encodeURIComponent(regions)}${getWmIdQuery(cleanId)}`
    );
    return Array.isArray(data.sources) ? data.sources : [];
  },

  getWatchmodeSources: async (regions = 'US') => {
    const data = await apiGet<{ sources: any[] }>(`/api/watchmode/sources?regions=${encodeURIComponent(regions)}`);
    return Array.isArray(data.sources) ? data.sources : [];
  },

  getTVSeason: async (tvId: string | number, seasonNumber: number): Promise<{ episodes: TMDBEpisode[] }> => {
    const cleanId = String(tvId || '').trim();
    if (!cleanId) return { episodes: [] };
    const cacheKey = `${cleanId}:s${seasonNumber}`;
    const hit = seasonMemCache.get(cacheKey);
    if (hit && Date.now() - hit.at < DETAIL_TTL_MS) {
      return { episodes: hit.episodes };
    }

    try {
      const data = await apiGet<{ episodes: TMDBEpisode[] }>(
        `/api/watchmode/title/${encodeURIComponent(cleanId)}/episodes?type=tv&season=${encodeURIComponent(String(seasonNumber))}${getWmIdQuery(cleanId)}`
      );
      const episodes = Array.isArray(data.episodes) ? data.episodes : [];
      seasonMemCache.set(cacheKey, { at: Date.now(), episodes });
      return { episodes };
    } catch (err) {
      if (err instanceof WatchmodeNotConfiguredError) throw err;
      return { episodes: [] };
    }
  },

  getGenres: async (_mediaType: 'movie' | 'tv' = 'movie') => {
    try {
      return await apiGet<{ genres: { id: number; name: string; tmdb_id?: number }[] }>('/api/watchmode/genres');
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
        `/api/watchmode/title/${encodeURIComponent(cleanId)}/cast-crew?type=${mediaType}${getWmIdQuery(cleanId)}`
      );
      const cast = Array.isArray(data.cast) ? data.cast : [];
      castMemCache.set(cacheKey, { at: Date.now(), cast });
      return cast;
    } catch {
      return [];
    }
  },

  getContentRating: getRealContentRating,

  getRecommendations: async (id: string | number, mediaType: 'movie' | 'tv' = 'movie'): Promise<TMDBMedia[]> => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return [];
    const cacheKey = `${mediaType}:${cleanId}`;
    const hit = recsMemCache.get(cacheKey);
    if (hit && Date.now() - hit.at < DETAIL_TTL_MS) return hit.items;
    try {
      const data = await apiGet<{ results: TMDBMedia[] }>(
        `/api/watchmode/title/${encodeURIComponent(cleanId)}/similar?type=${mediaType}&limit=10${getWmIdQuery(cleanId)}`
      );
      const items = Array.isArray(data.results) ? data.results : [];
      rememberWmIds(items);
      recsMemCache.set(cacheKey, { at: Date.now(), items });
      return items;
    } catch {
      return [];
    }
  },

  getMediaImages: async (id: string | number, mediaType: 'movie' | 'tv' = 'movie'): Promise<string[]> => {
    const details = mediaType === 'tv' ? await tmdbService.getTVDetails(id) : await tmdbService.getMovieDetails(id);
    if (!details) return [];
    return [details.backdrop_path || details.poster_path || ''].filter(Boolean);
  },
};

export const imdbService = tmdbService;
