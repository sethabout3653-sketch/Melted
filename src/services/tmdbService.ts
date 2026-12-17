// TMDB / OMDb Catalog & Metadata Service with instant memory + localStorage
// Stale-While-Revalidate caching, resized poster image URLs, and hover prefetching.

const TMDB_API_KEY = 'e378bd904d6b4952f9261f8f27882a9c';
export const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/';

export interface TMDBMedia {
  id: string | number;
  imdb_id?: string;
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
  vote_average: number;
  vote_count: number;
  popularity?: number;
  content_rating?: string | null;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  runtime?: number;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  status?: string;
  seasons?: {
    id: number;
    name: string;
    season_number: number;
    episode_count: number;
    poster_path: string | null;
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
}

export interface TMDBResponse {
  page: number;
  results: TMDBMedia[];
  total_pages: number;
  total_results: number;
}

export const getPosterUrl = (path: string | null, size: 'w185' | 'w342' | 'w500' | 'original' = 'w500') => {
  if (!path) return 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80';
  if (path.startsWith('http')) return path;
  return `${IMAGE_BASE_URL}${size}${path.startsWith('/') ? '' : '/'}${path}`;
};

export const getBackdropUrl = (path: string | null, size: 'w780' | 'w1280' | 'original' = 'original') => {
  if (!path) return 'https://images.unsplash.com/photo-1574267432553-4b4628081c31?auto=format&fit=crop&w=1200&q=80';
  if (path.startsWith('http')) return path;
  return `${IMAGE_BASE_URL}${size}${path.startsWith('/') ? '' : '/'}${path}`;
};

// Instant in-memory + localStorage SWR cache for TMDB catalogs
const CATALOG_LS_PREFIX = 'frosthub_tmdb_cat_v1:';
const CATALOG_TTL_MS = 15 * 60 * 1000;
const catalogMemCache = new Map<string, { at: number; items: TMDBMedia[] }>();
const feedInflight = new Map<string, Promise<TMDBMedia[]>>();

function readCatalogCache(key: string): { at: number; items: TMDBMedia[]; fresh: boolean } | null {
  const mem = catalogMemCache.get(key);
  if (mem) {
    return { at: mem.at, items: mem.items, fresh: Date.now() - mem.at < CATALOG_TTL_MS };
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CATALOG_LS_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; items: TMDBMedia[] };
    if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
      catalogMemCache.set(key, parsed);
      return { at: parsed.at, items: parsed.items, fresh: Date.now() - parsed.at < CATALOG_TTL_MS };
    }
  } catch {}
  return null;
}

function writeCatalogCache(key: string, items: TMDBMedia[]): void {
  if (!items.length) return;
  const entry = { at: Date.now(), items };
  catalogMemCache.set(key, entry);
  if (catalogMemCache.size > 24) {
    const oldest = catalogMemCache.keys().next().value;
    if (oldest) catalogMemCache.delete(oldest);
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CATALOG_LS_PREFIX + key, JSON.stringify({ at: entry.at, items: items.slice(0, 40) }));
    } catch {}
  }
}

const preloadedImageUrls = new Set<string>();

export function preloadImages(items: TMDBMedia[], limit = 20): void {
  if (typeof window === 'undefined' || !Array.isArray(items) || items.length === 0) return;
  const slice = items.slice(0, limit);
  for (let i = 0; i < slice.length; i++) {
    const item = slice[i];
    if (item.poster_path) {
      const url = getPosterUrl(item.poster_path, 'w342');
      if (!preloadedImageUrls.has(url)) {
        preloadedImageUrls.add(url);
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
      }
    }
    if (i < 2 && item.backdrop_path && item.backdrop_path !== item.poster_path) {
      const bUrl = getBackdropUrl(item.backdrop_path, 'w1280');
      if (!preloadedImageUrls.has(bUrl)) {
        preloadedImageUrls.add(bUrl);
        const bImg = new Image();
        bImg.decoding = 'async';
        bImg.src = bUrl;
      }
    }
  }
  if (preloadedImageUrls.size > 400) {
    preloadedImageUrls.clear();
  }
}

async function cachedPage1Feed(key: string, fetcher: () => Promise<TMDBMedia[]>): Promise<TMDBMedia[]> {
  const hit = readCatalogCache(key);
  if (hit?.fresh) {
    preloadImages(hit.items, 15);
    return hit.items;
  }
  const existing = feedInflight.get(key);
  if (existing) return existing;

  const promise = fetcher()
    .then((items) => {
      if (items.length > 0) {
        writeCatalogCache(key, items);
        preloadImages(items, 15);
      }
      return items;
    })
    .finally(() => feedInflight.delete(key));
  feedInflight.set(key, promise);

  if (hit && hit.items.length > 0) {
    preloadImages(hit.items, 15);
    return hit.items;
  }
  return promise;
}

const detailsCache = new Map<string, { at: number; data: any }>();
const detailsInflight = new Map<string, Promise<any | null>>();
const tvSeasonCache = new Map<string, { at: number; episodes: TMDBEpisode[] }>();

async function fetchTmdbDetailsRaw(mediaType: 'movie' | 'tv', id: string | number): Promise<any | null> {
  const clean = String(id || '').trim();
  if (!clean) return null;
  const key = `${mediaType}:${clean}`;
  const hit = detailsCache.get(key);
  if (hit && Date.now() - hit.at < 15 * 60 * 1000) return hit.data;
  const inflight = detailsInflight.get(key);
  if (inflight) return inflight;

  const p = fetch(`https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(clean)}?api_key=${encodeURIComponent(TMDB_API_KEY)}&append_to_response=external_ids,watch/providers`)
    .then(async (resp) => {
      if (!resp.ok) return null;
      const data = await resp.json();
      detailsCache.set(key, { at: Date.now(), data });
      return data;
    })
    .catch(() => null)
    .finally(() => detailsInflight.delete(key));
  detailsInflight.set(key, p);
  return p;
}

export async function resolveTmdbId(id: string | number, _mediaType: 'movie' | 'tv'): Promise<string | null> {
  const strId = String(id || '').trim();
  if (/^tt\d+$/i.test(strId)) {
    try {
      const resp = await fetch(`https://api.themoviedb.org/3/find/${encodeURIComponent(strId)}?api_key=${encodeURIComponent(TMDB_API_KEY)}&external_source=imdb_id`);
      if (resp.ok) {
        const data = await resp.json();
        const matched = data?.movie_results?.[0]?.id || data?.tv_results?.[0]?.id;
        if (matched) return String(matched);
      }
    } catch {}
  }
  return strId || null;
}

export async function getRealContentRating(id: string | number, mediaType: 'movie' | 'tv'): Promise<string | null> {
  const cleanId = await resolveTmdbId(id, mediaType);
  if (!cleanId) return null;
  try {
    const resp = await fetch(`https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(cleanId)}/release_dates?api_key=${encodeURIComponent(TMDB_API_KEY)}`);
    if (resp.ok) {
      const data = await resp.json();
      const results = data?.results || [];
      const us = results.find((r: any) => r.iso_3166_1 === 'US') || results[0];
      const cert = us?.release_dates?.find((d: any) => d.certification)?.certification;
      if (cert) return cert;
    }
  } catch {}
  return null;
}

let warmedAllTabs = false;

export const tmdbService = {
  getInstantFeedSnapshot: (
    tab: 'all' | 'movies' | 'tv' | 'top_rated',
    genreId: number | null,
    query: string,
    providerId: string | null = null
  ): TMDBMedia[] | null => {
    if (query.trim()) return null;
    const key =
      providerId !== null
        ? `provider:${tab === 'tv' ? 'tv' : tab === 'movies' || tab === 'top_rated' ? 'movie' : 'all'}:${providerId}:${genreId ?? 'all'}`
        : genreId !== null
          ? `genre:${tab === 'tv' ? 'tv' : 'movie'}:${genreId}`
          : tab === 'all'
            ? 'trending:all'
            : tab === 'movies'
              ? 'popular:movies'
              : tab === 'tv'
                ? 'popular:tv'
                : 'top:movies';
    return readCatalogCache(key)?.items || null;
  },

  prefetchDetails: (id: string | number, mediaType: 'movie' | 'tv' = 'movie') => {
    void fetchTmdbDetailsRaw(mediaType, id);
  },

  prefetchProvider: (
    providerId: string,
    tab: 'all' | 'movies' | 'tv' | 'top_rated' = 'all',
    genreId: number | null = null
  ) => {
    if (tab === 'tv') {
      void tmdbService.discoverByProvider(providerId, 'tv', 1, genreId);
    } else if (tab === 'movies' || tab === 'top_rated') {
      void tmdbService.discoverByProvider(providerId, 'movie', 1, genreId);
    } else {
      void tmdbService.discoverByProviderAll(providerId, 1, genreId);
    }
  },

  warmTabsInBackground: () => {
    if (warmedAllTabs) return;
    warmedAllTabs = true;
    const kick = () => {
      void tmdbService.getPopularMovies(1);
      void tmdbService.getPopularTV(1);
      void tmdbService.getTopRatedMovies(1);
      const topProviders = ['337', '15', '386|387', '283', '8', '9', '1899', '350', '2303|2616|582'];
      topProviders.forEach((pid, idx) => {
        setTimeout(() => {
          void tmdbService.discoverByProviderAll(pid, 1, null);
        }, idx * 120);
      });
    };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (window as any).requestIdleCallback(kick, { timeout: 1200 });
    } else if (typeof window !== 'undefined') {
      setTimeout(kick, 300);
    }
  },

  getTrending: async (
    mediaType: 'all' | 'movie' | 'tv' = 'all',
    timeWindow: 'day' | 'week' = 'week',
    page = 1
  ): Promise<TMDBMedia[]> => {
    const load = async () => {
      const resp = await fetch(`https://api.themoviedb.org/3/trending/${mediaType}/${timeWindow}?api_key=${encodeURIComponent(TMDB_API_KEY)}&page=${page}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.results || []).map((item: any) => ({
        ...item,
        media_type: item.media_type || (mediaType === 'tv' ? 'tv' : 'movie'),
      }));
    };
    try {
      return page === 1 ? await cachedPage1Feed(`trending:${mediaType}`, load) : await load();
    } catch {
      return [];
    }
  },

  getPopularMovies: async (page = 1): Promise<TMDBMedia[]> => {
    const load = async () => {
      const resp = await fetch(`https://api.themoviedb.org/3/movie/popular?api_key=${encodeURIComponent(TMDB_API_KEY)}&page=${page}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.results || []).map((item: any) => ({ ...item, media_type: 'movie' }));
    };
    try {
      return page === 1 ? await cachedPage1Feed('popular:movies', load) : await load();
    } catch {
      return [];
    }
  },

  getPopularTV: async (page = 1): Promise<TMDBMedia[]> => {
    const load = async () => {
      const resp = await fetch(`https://api.themoviedb.org/3/tv/popular?api_key=${encodeURIComponent(TMDB_API_KEY)}&page=${page}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.results || []).map((item: any) => ({ ...item, media_type: 'tv' }));
    };
    try {
      return page === 1 ? await cachedPage1Feed('popular:tv', load) : await load();
    } catch {
      return [];
    }
  },

  getTopRatedMovies: async (page = 1): Promise<TMDBMedia[]> => {
    const load = async () => {
      const resp = await fetch(`https://api.themoviedb.org/3/movie/top_rated?api_key=${encodeURIComponent(TMDB_API_KEY)}&page=${page}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.results || []).map((item: any) => ({ ...item, media_type: 'movie' }));
    };
    try {
      return page === 1 ? await cachedPage1Feed('top:movies', load) : await load();
    } catch {
      return [];
    }
  },

  discoverByGenre: async (genreId: number | string, mediaType: 'movie' | 'tv' = 'movie', page = 1): Promise<TMDBMedia[]> => {
    const load = async () => {
      const resp = await fetch(`https://api.themoviedb.org/3/discover/${mediaType}?api_key=${encodeURIComponent(TMDB_API_KEY)}&with_genres=${genreId}&page=${page}&sort_by=popularity.desc`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.results || []).map((item: any) => ({ ...item, media_type: mediaType }));
    };
    try {
      return page === 1 ? await cachedPage1Feed(`genre:${mediaType}:${genreId}`, load) : await load();
    } catch {
      return [];
    }
  },

  discoverByProvider: async (
    providerId: number | string,
    mediaType: 'movie' | 'tv' = 'movie',
    page = 1,
    genreId: number | null = null
  ): Promise<TMDBMedia[]> => {
    const genreParam = genreId !== null ? `&with_genres=${encodeURIComponent(String(genreId))}` : '';
    const load = async () => {
      const resp = await fetch(
        `https://api.themoviedb.org/3/discover/${mediaType}?api_key=${encodeURIComponent(TMDB_API_KEY)}&with_watch_providers=${encodeURIComponent(String(providerId))}&watch_region=US${genreParam}&page=${page}&sort_by=popularity.desc`
      );
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.results || []).map((item: any) => ({ ...item, media_type: mediaType }));
    };
    try {
      return page === 1 ? await cachedPage1Feed(`provider:${mediaType}:${providerId}:${genreId ?? 'all'}`, load) : await load();
    } catch {
      return [];
    }
  },

  discoverByProviderAll: async (
    providerId: number | string,
    page = 1,
    genreId: number | null = null
  ): Promise<TMDBMedia[]> => {
    const load = async () => {
      const [m, t] = await Promise.all([
        tmdbService.discoverByProvider(providerId, 'movie', page, genreId),
        tmdbService.discoverByProvider(providerId, 'tv', page, genreId),
      ]);
      return [...m, ...t].sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    };
    try {
      return page === 1 ? await cachedPage1Feed(`provider:all:${providerId}:${genreId ?? 'all'}`, load) : await load();
    } catch {
      return [];
    }
  },

  searchMulti: async (query: string, page = 1, tab: 'all' | 'movies' | 'tv' = 'all'): Promise<TMDBMedia[]> => {
    const resp = await tmdbService.searchMultiPaginated(query, page, tab);
    return resp.results;
  },

  searchMultiPaginated: async (
    query: string,
    page = 1,
    tab: 'all' | 'movies' | 'tv' = 'all'
  ): Promise<{ results: TMDBMedia[]; hasMore: boolean; totalResults: number }> => {
    const clean = query.trim();
    if (!clean) return { results: [], hasMore: false, totalResults: 0 };
    try {
      const endpoint = tab === 'movies' ? 'search/movie' : tab === 'tv' ? 'search/tv' : 'search/multi';
      const resp = await fetch(`https://api.themoviedb.org/3/${endpoint}?api_key=${encodeURIComponent(TMDB_API_KEY)}&query=${encodeURIComponent(clean)}&page=${page}`);
      if (!resp.ok) return { results: [], hasMore: false, totalResults: 0 };
      const data = await resp.json();
      const results: TMDBMedia[] = (data.results || []).map((item: any) => ({
        ...item,
        media_type: item.media_type || (tab === 'movies' ? 'movie' : tab === 'tv' ? 'tv' : 'movie'),
      }));
      return {
        results,
        hasMore: page < (data.total_pages || 1),
        totalResults: Number(data?.total_results || results.length),
      };
    } catch {
      return { results: [], hasMore: false, totalResults: 0 };
    }
  },

  getMovieDetails: async (id: string | number): Promise<TMDBMedia | null> => {
    const cleanId = await resolveTmdbId(id, 'movie');
    if (!cleanId) return null;
    const data = await fetchTmdbDetailsRaw('movie', cleanId);
    if (!data) return null;
    return { ...data, media_type: 'movie', imdb_id: data.external_ids?.imdb_id || data.imdb_id };
  },

  getTVDetails: async (id: string | number): Promise<TMDBMedia | null> => {
    const cleanId = await resolveTmdbId(id, 'tv');
    if (!cleanId) return null;
    const data = await fetchTmdbDetailsRaw('tv', cleanId);
    if (!data) return null;
    return { ...data, media_type: 'tv', imdb_id: data.external_ids?.imdb_id || data.imdb_id };
  },

  getTVSeason: async (tvId: string | number, seasonNumber: number): Promise<{ episodes: TMDBEpisode[] }> => {
    try {
      const cleanId = await resolveTmdbId(tvId, 'tv');
      if (!cleanId) return { episodes: [] };
      const sNum = Math.max(1, Number(seasonNumber) || 1);
      const cacheKey = `tv_season:${cleanId}:${sNum}`;
      const cached = tvSeasonCache.get(cacheKey);
      if (cached && Date.now() - cached.at < 15 * 60 * 1000) {
        return { episodes: cached.episodes };
      }

      const resp = await fetch(`https://api.themoviedb.org/3/tv/${encodeURIComponent(cleanId)}/season/${sNum}?api_key=${encodeURIComponent(TMDB_API_KEY)}`);
      if (!resp.ok) return { episodes: [] };
      const data = await resp.json();
      const eps: TMDBEpisode[] = (data.episodes || []).map((e: any) => ({
        id: e.id,
        name: e.name || `Episode ${e.episode_number}`,
        overview: e.overview || '',
        episode_number: Number(e.episode_number),
        season_number: Number(e.season_number || sNum),
        still_path: e.still_path || null,
        air_date: e.air_date || '',
        runtime: e.runtime || undefined,
        vote_average: e.vote_average || undefined,
      }));
      tvSeasonCache.set(cacheKey, { at: Date.now(), episodes: eps });
      return { episodes: eps };
    } catch {
      return { episodes: [] };
    }
  },

  getGenres: async (mediaType: 'movie' | 'tv' = 'movie') => {
    try {
      const resp = await fetch(`https://api.themoviedb.org/3/genre/${mediaType}/list?api_key=${encodeURIComponent(TMDB_API_KEY)}`);
      if (resp.ok) return await resp.json();
    } catch {}
    return { genres: [] };
  },

  getCredits: async (
    id: string | number,
    mediaType: 'movie' | 'tv' = 'movie'
  ): Promise<{ id: number; name: string; character: string; profile_path: string | null }[]> => {
    try {
      const cleanId = await resolveTmdbId(id, mediaType);
      if (!cleanId) return [];
      const resp = await fetch(`https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(cleanId)}/credits?api_key=${encodeURIComponent(TMDB_API_KEY)}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.cast || []).slice(0, 10).map((c: any) => ({
        id: c.id,
        name: c.name || '',
        character: c.character || '',
        profile_path: c.profile_path || null,
      }));
    } catch {
      return [];
    }
  },

  getContentRating: getRealContentRating,

  getRecommendations: async (id: string | number, mediaType: 'movie' | 'tv' = 'movie'): Promise<TMDBMedia[]> => {
    try {
      const cleanId = await resolveTmdbId(id, mediaType);
      if (!cleanId) return [];
      const resp = await fetch(`https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(cleanId)}/recommendations?api_key=${encodeURIComponent(TMDB_API_KEY)}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.results || []).slice(0, 12).map((item: any) => ({ ...item, media_type: mediaType }));
    } catch {
      return [];
    }
  },

  getMediaImages: async (
    id: string | number,
    mediaType: 'movie' | 'tv' = 'movie',
    season?: number,
    episode?: number
  ): Promise<string[]> => {
    try {
      const cleanId = await resolveTmdbId(id, mediaType);
      if (!cleanId) return [];
      const urls: string[] = [];
      if (mediaType === 'tv' && season && episode) {
        const { episodes } = await tmdbService.getTVSeason(cleanId, season);
        const ep = episodes.find((x) => x.episode_number === episode);
        if (ep?.still_path) urls.push(`${IMAGE_BASE_URL}original${ep.still_path}`);
      }
      const details = await fetchTmdbDetailsRaw(mediaType, cleanId);
      if (details?.backdrop_path) urls.push(`${IMAGE_BASE_URL}original${details.backdrop_path}`);
      if (details?.poster_path) urls.push(`${IMAGE_BASE_URL}w780${details.poster_path}`);
      return [...new Set(urls)];
    } catch {
      return [];
    }
  },
};

export const imdbService = tmdbService;
