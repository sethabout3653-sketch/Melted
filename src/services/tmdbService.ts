// Real TMDB Service with MPAA / TV Content Ratings, Cast, Credits, Episode Thumbnails, and Valid Title Filtering
const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
export const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';

export interface TMDBMedia {
  id: string; // TMDB ID (numeric string e.g. "27205", or legacy "tt..." resolved cleanly)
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
  id: number;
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
  results: any[];
  total_pages: number;
  total_results: number;
}

export const getPosterUrl = (path: string | null, size: 'w185' | 'w342' | 'w500' | 'original' = 'w500') => {
  if (!path) return 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80';
  if (path.startsWith('http')) return path;
  return `${IMAGE_BASE_URL}/${size}${path}`;
};

export const getBackdropUrl = (path: string | null, size: 'w780' | 'w1280' | 'original' = 'original') => {
  if (!path) return 'https://images.unsplash.com/photo-1574267432553-4b4628081c31?auto=format&fit=crop&w=1200&q=80';
  if (path.startsWith('http')) return path;
  return `${IMAGE_BASE_URL}/${size}${path}`;
};

const imdbToTmdbCache = new Map<string, number>();
const contentRatingCache = new Map<string, string | null>();
const tvSeasonCache = new Map<string, { at: number; episodes: TMDBEpisode[] }>();

export async function resolveTmdbId(id: string | number, mediaType: 'movie' | 'tv'): Promise<number | null> {
  const strId = String(id).trim();
  if (!strId) return null;
  if (!strId.startsWith('tt')) {
    const num = Number(strId);
    return !isNaN(num) && num > 0 ? num : null;
  }
  const cacheKey = `${mediaType}:${strId}`;
  if (imdbToTmdbCache.has(cacheKey)) return imdbToTmdbCache.get(cacheKey)!;
  try {
    const resp = await fetch(`${TMDB_BASE_URL}/find/${encodeURIComponent(strId)}?api_key=${TMDB_DEFAULT_KEY}&external_source=imdb_id`);
    if (resp.ok) {
      const data = await resp.json();
      const found =
        mediaType === 'tv'
          ? data?.tv_results?.[0]?.id
          : data?.movie_results?.[0]?.id;
      if (found) {
        imdbToTmdbCache.set(cacheKey, found);
        return found;
      }
    }
  } catch {}
  return null;
}

export function extractMovieMpaaRating(releaseDatesResult: any): string | null {
  const countries: any[] = releaseDatesResult?.results || [];
  if (!Array.isArray(countries) || countries.length === 0) return null;

  const us = countries.find((c) => c.iso_3166_1 === 'US');
  if (us && Array.isArray(us.release_dates)) {
    // Prefer Theatrical (3), Digital (4), Physical (5), Limited (2), Premiere (1)
    const priorityTypes = [3, 4, 5, 2, 1, 6];
    for (const type of priorityTypes) {
      const match = us.release_dates.find((d: any) => d.type === type && d.certification && d.certification.trim());
      if (match) return match.certification.trim();
    }
    const anyUs = us.release_dates.find((d: any) => d.certification && d.certification.trim());
    if (anyUs) return anyUs.certification.trim();
  }

  return null;
}

export function extractTvContentRating(contentRatingsResult: any): string | null {
  const results: any[] = contentRatingsResult?.results || [];
  if (!Array.isArray(results) || results.length === 0) return null;
  const us = results.find((r) => r.iso_3166_1 === 'US' && r.rating && String(r.rating).trim());
  if (us) return String(us.rating).trim();
  return null;
}

/**
 * Filter out fake/placeholder/unreleased/non-playable titles from TMDB results.
 */
export function isValidPlayableMedia(item: any): boolean {
  if (!item) return false;
  if (item.media_type === 'person') return false;
  const title = item.title || item.name;
  if (!title || !String(title).trim()) return false;
  if (!item.poster_path) return false;

  // Exclude far-future unreleased titles that have no streams anywhere
  const dateStr = item.release_date || item.first_air_date;
  if (dateStr) {
    const releaseMs = Date.parse(dateStr);
    const cutoffMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
    if (!isNaN(releaseMs) && releaseMs > cutoffMs) {
      return false;
    }
  } else if ((item.vote_count ?? 0) < 5) {
    // No release date and practically zero votes => placeholder/fake entry
    return false;
  }

  // Filter out empty zero-vote/zero-rating obscure stubs
  if ((item.vote_count ?? 0) === 0 && (item.vote_average ?? 0) === 0 && (item.popularity ?? 0) < 10) {
    return false;
  }

  return true;
}

export async function getRealContentRating(id: string | number, mediaType: 'movie' | 'tv'): Promise<string | null> {
  const cacheKey = `${mediaType}:${id}`;
  if (contentRatingCache.has(cacheKey)) {
    return contentRatingCache.get(cacheKey)!;
  }
  try {
    const numericId = await resolveTmdbId(id, mediaType);
    if (!numericId) {
      contentRatingCache.set(cacheKey, null);
      return null;
    }
    const url =
      mediaType === 'movie'
        ? `${TMDB_BASE_URL}/movie/${numericId}/release_dates?api_key=${TMDB_DEFAULT_KEY}`
        : `${TMDB_BASE_URL}/tv/${numericId}/content_ratings?api_key=${TMDB_DEFAULT_KEY}`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 3500) : null;
    try {
      const resp = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (resp.ok) {
        const data = await resp.json();
        const rating = mediaType === 'movie' ? extractMovieMpaaRating(data) : extractTvContentRating(data);
        contentRatingCache.set(cacheKey, rating);
        return rating;
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  } catch {}
  return null;
}

export async function mapAndEnrichTmdbItems(rawItems: any[], forcedType?: 'movie' | 'tv'): Promise<TMDBMedia[]> {
  const valid = (rawItems || []).filter((item) => {
    if (!isValidPlayableMedia(item)) return false;
    if (forcedType && item.media_type && item.media_type !== forcedType) return false;
    return true;
  });
  const mapped: TMDBMedia[] = valid.map((item) => {
    const mType: 'movie' | 'tv' =
      forcedType ||
      (item.media_type === 'tv' || item.media_type === 'movie'
        ? item.media_type
        : item.first_air_date && !item.release_date
          ? 'tv'
          : !item.title && item.name
            ? 'tv'
            : 'movie');
    return {
      ...item,
      id: String(item.id),
      media_type: mType,
      content_rating: item.content_rating ?? null,
    };
  });

  // Fetch real MPAA / US TV content ratings in calm batches (cached in memory)
  const batchSize = 6;
  for (let i = 0; i < mapped.length; i += batchSize) {
    const batch = mapped.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (item) => {
        if (item.content_rating) return;
        const rating = await getRealContentRating(item.id, item.media_type === 'tv' ? 'tv' : 'movie');
        item.content_rating = rating;
      })
    );
  }

  return mapped;
}

export const tmdbService = {
  getTrending: async (mediaType: 'all' | 'movie' | 'tv' = 'all', timeWindow: 'day' | 'week' = 'week', page = 1): Promise<TMDBMedia[]> => {
    const resp = await fetch(`${TMDB_BASE_URL}/trending/${mediaType}/${timeWindow}?api_key=${TMDB_DEFAULT_KEY}&page=${page}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    return mapAndEnrichTmdbItems(data.results || []);
  },

  getPopularMovies: async (page = 1): Promise<TMDBMedia[]> => {
    const resp = await fetch(`${TMDB_BASE_URL}/movie/popular?api_key=${TMDB_DEFAULT_KEY}&page=${page}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    return mapAndEnrichTmdbItems(data.results || [], 'movie');
  },

  getPopularTV: async (page = 1): Promise<TMDBMedia[]> => {
    try {
      const resp = await fetch(`${TMDB_BASE_URL}/tv/popular?api_key=${TMDB_DEFAULT_KEY}&page=${page}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return mapAndEnrichTmdbItems(data.results || [], 'tv');
    } catch {
      return [];
    }
  },

  getTopRatedMovies: async (page = 1): Promise<TMDBMedia[]> => {
    try {
      const resp = await fetch(`${TMDB_BASE_URL}/movie/top_rated?api_key=${TMDB_DEFAULT_KEY}&page=${page}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return mapAndEnrichTmdbItems(data.results || [], 'movie');
    } catch {
      return [];
    }
  },

  discoverByGenre: async (genreId: number, mediaType: 'movie' | 'tv' = 'movie', page = 1): Promise<TMDBMedia[]> => {
    try {
      const resp = await fetch(
        `${TMDB_BASE_URL}/discover/${mediaType}?api_key=${TMDB_DEFAULT_KEY}&with_genres=${genreId}&sort_by=popularity.desc&page=${page}`
      );
      if (!resp.ok) return [];
      const data = await resp.json();
      return mapAndEnrichTmdbItems(data.results || [], mediaType);
    } catch {
      return [];
    }
  },

  searchMulti: async (query: string, page = 1, tab: 'all' | 'movies' | 'tv' = 'all'): Promise<TMDBMedia[]> => {
    if (!query.trim()) return [];
    try {
      const endpoint = tab === 'movies' ? 'search/movie' : tab === 'tv' ? 'search/tv' : 'search/multi';
      const resp = await fetch(
        `${TMDB_BASE_URL}/${endpoint}?api_key=${TMDB_DEFAULT_KEY}&query=${encodeURIComponent(query.trim())}&page=${page}&include_adult=false`
      );
      if (!resp.ok) return [];
      const data = await resp.json();
      const forced = tab === 'movies' ? 'movie' : tab === 'tv' ? 'tv' : undefined;
      return mapAndEnrichTmdbItems(data.results || [], forced);
    } catch {
      return [];
    }
  },

  searchMultiPaginated: async (
    query: string,
    page = 1,
    tab: 'all' | 'movies' | 'tv' = 'all'
  ): Promise<{ results: TMDBMedia[]; hasMore: boolean; totalResults: number }> => {
    if (!query.trim()) return { results: [], hasMore: false, totalResults: 0 };
    try {
      const endpoint = tab === 'movies' ? 'search/movie' : tab === 'tv' ? 'search/tv' : 'search/multi';
      const resp = await fetch(
        `${TMDB_BASE_URL}/${endpoint}?api_key=${TMDB_DEFAULT_KEY}&query=${encodeURIComponent(query.trim())}&page=${page}&include_adult=false`
      );
      if (!resp.ok) return { results: [], hasMore: false, totalResults: 0 };
      const data = await resp.json();
      const forced = tab === 'movies' ? 'movie' : tab === 'tv' ? 'tv' : undefined;
      const results = await mapAndEnrichTmdbItems(data.results || [], forced);
      return {
        results,
        hasMore: (data.page || 1) < (data.total_pages || 1),
        totalResults: data.total_results || results.length,
      };
    } catch {
      return { results: [], hasMore: false, totalResults: 0 };
    }
  },

  getMovieDetails: async (id: string | number): Promise<TMDBMedia | null> => {
    const numericId = await resolveTmdbId(id, 'movie');
    if (!numericId) return null;
    const resp = await fetch(
      `${TMDB_BASE_URL}/movie/${numericId}?api_key=${TMDB_DEFAULT_KEY}&append_to_response=release_dates,recommendations,similar`
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const rating = extractMovieMpaaRating(data.release_dates);
    contentRatingCache.set(`movie:${numericId}`, rating);
    return {
      ...data,
      id: String(data.id),
      media_type: 'movie',
      first_air_date: undefined,
      seasons: undefined,
      content_rating: rating,
    };
  },

  getTVDetails: async (id: string | number): Promise<TMDBMedia | null> => {
    const numericId = await resolveTmdbId(id, 'tv');
    if (!numericId) return null;
    const resp = await fetch(
      `${TMDB_BASE_URL}/tv/${numericId}?api_key=${TMDB_DEFAULT_KEY}&append_to_response=content_ratings,recommendations,similar`
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const rating = extractTvContentRating(data.content_ratings);
    contentRatingCache.set(`tv:${numericId}`, rating);
    const validSeasons = Array.isArray(data.seasons)
      ? [...data.seasons]
          .filter((s: any) => s && Number(s.season_number) > 0 && (Number(s.episode_count) > 0 || data.number_of_seasons === 1))
          .sort((a: any, b: any) => Number(a.season_number) - Number(b.season_number))
      : [];
    const totalSeasons = validSeasons.length > 0 ? validSeasons[validSeasons.length - 1].season_number : (data.number_of_seasons || 1);
    return {
      ...data,
      id: String(data.id),
      media_type: 'tv',
      release_date: undefined,
      seasons: validSeasons,
      number_of_seasons: totalSeasons,
      content_rating: rating,
    };
  },

  getTVSeason: async (tvId: string | number, seasonNumber: number): Promise<{ episodes: TMDBEpisode[] }> => {
    try {
      const numericId = await resolveTmdbId(tvId, 'tv');
      if (!numericId) return { episodes: [] };
      const cacheKey = `tv_season:${numericId}:${seasonNumber}`;
      const cached = tvSeasonCache.get(cacheKey);
      if (cached && Date.now() - cached.at < 15 * 60 * 1000) {
        return { episodes: cached.episodes };
      }
      const resp = await fetch(`${TMDB_BASE_URL}/tv/${numericId}/season/${Math.max(0, seasonNumber)}?api_key=${TMDB_DEFAULT_KEY}`);
      if (resp.ok) {
        const data = await resp.json();
        const eps: TMDBEpisode[] = (data.episodes || [])
          .filter((e: any) => e && typeof e.episode_number === 'number' && e.episode_number > 0)
          .map((e: any) => ({
            id: e.id,
            name: e.name || `Episode ${e.episode_number}`,
            overview: e.overview || '',
            episode_number: Number(e.episode_number),
            season_number: Number(e.season_number ?? seasonNumber),
            still_path: e.still_path || null,
            air_date: e.air_date || '',
            runtime: e.runtime || undefined,
            vote_average: e.vote_average || undefined,
          }))
          // Strictly sort by canonical TMDB episode number ascending (overriding any broadcast/streaming air schedules like Disney+ or Hulu)
          .sort((a: TMDBEpisode, b: TMDBEpisode) => a.episode_number - b.episode_number);

        tvSeasonCache.set(cacheKey, { at: Date.now(), episodes: eps });
        return { episodes: eps };
      }
    } catch {}
    return { episodes: [] };
  },

  getGenres: async (mediaType: 'movie' | 'tv' = 'movie') => {
    const resp = await fetch(`${TMDB_BASE_URL}/genre/${mediaType}/list?api_key=${TMDB_DEFAULT_KEY}`);
    if (resp.ok) return resp.json();
    return { genres: [] };
  },

  getCredits: async (id: string | number, mediaType: 'movie' | 'tv' = 'movie'): Promise<{ id: number; name: string; character: string; profile_path: string | null }[]> => {
    try {
      const numericId = await resolveTmdbId(id, mediaType);
      if (!numericId) return [];
      const resp = await fetch(`${TMDB_BASE_URL}/${mediaType}/${numericId}/credits?api_key=${TMDB_DEFAULT_KEY}`);
      if (resp.ok) {
        const data = await resp.json();
        return (data.cast || []).slice(0, 10).map((c: any) => ({
          id: c.id,
          name: c.name,
          character: c.character || c.roles?.[0]?.character || '',
          profile_path: c.profile_path || null,
        }));
      }
    } catch {}
    return [];
  },

  getContentRating: getRealContentRating,

  getRecommendations: async (id: string | number, mediaType: 'movie' | 'tv' = 'movie'): Promise<TMDBMedia[]> => {
    try {
      const numericId = await resolveTmdbId(id, mediaType);
      if (!numericId) return [];
      const resp = await fetch(`${TMDB_BASE_URL}/${mediaType}/${numericId}/recommendations?api_key=${TMDB_DEFAULT_KEY}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return mapAndEnrichTmdbItems((data.results || []).slice(0, 12), mediaType);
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
      const numericId = await resolveTmdbId(id, mediaType);
      if (!numericId) return [];
      const urls: string[] = [];
      const seen = new Set<string>();
      const pushPath = (filePath?: string | null) => {
        if (!filePath || seen.has(filePath)) return;
        seen.add(filePath);
        urls.push(`${IMAGE_BASE_URL}/w780${filePath}`);
      };

      if (mediaType === 'tv' && season && episode) {
        try {
          const epResp = await fetch(
            `${TMDB_BASE_URL}/tv/${numericId}/season/${season}/episode/${episode}/images?api_key=${TMDB_DEFAULT_KEY}`
          );
          if (epResp.ok) {
            const epData = await epResp.json();
            const stills = Array.isArray(epData.stills) ? epData.stills : [];
            stills
              .slice()
              .sort((a: any, b: any) => (b.vote_average || 0) - (a.vote_average || 0))
              .slice(0, 8)
              .forEach((s: any) => pushPath(s.file_path));
          }
        } catch {}
      }

      if (urls.length < 8) {
        const resp = await fetch(
          `${TMDB_BASE_URL}/${mediaType}/${numericId}/images?api_key=${TMDB_DEFAULT_KEY}&include_image_language=en,null`
        );
        if (resp.ok) {
          const data = await resp.json();
          const backdrops = Array.isArray(data.backdrops) ? data.backdrops : [];
          backdrops
            .slice()
            .sort((a: any, b: any) => (b.vote_average || 0) - (a.vote_average || 0))
            .slice(0, 12)
            .forEach((b: any) => pushPath(b.file_path));
        }
      }

      return urls.slice(0, 12);
    } catch {
      return [];
    }
  }
};
