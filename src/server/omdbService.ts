// OMDb API service (https://www.omdbapi.com/)
// Keeps the API key strictly server-side (OMDB_API_KEY env var with configured fallback).

import type { ImdbEpisodeItem, ImdbTitleCard, ImdbTitleDetails } from './imdbScraperService';

const OMDB_BASE = 'https://www.omdbapi.com/';

function getOmdbApiKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env?.OMDB_API_KEY) {
      return process.env.OMDB_API_KEY.trim();
    }
  } catch {}
  return '163a1b4c';
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const omdbCache = new Map<string, { at: number; value: unknown }>();

function getCached<T>(key: string): T | null {
  const hit = omdbCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value as T;
  return null;
}

function setCached(key: string, value: unknown): void {
  omdbCache.set(key, { at: Date.now(), value });
  if (omdbCache.size > 400) {
    const oldest = omdbCache.keys().next().value;
    if (oldest) omdbCache.delete(oldest);
  }
}

function cleanPoster(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s === 'N/A' || !/^https?:\/\//i.test(s)) return null;
  return s;
}

function parseRuntimeSeconds(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const m = raw.match(/(\d+)\s*min/i);
  if (!m) return null;
  const mins = Number(m[1]);
  return Number.isFinite(mins) && mins > 0 ? mins * 60 : null;
}

function parseReleasedIso(raw: unknown, yearFallback?: string | null): string | null {
  if (typeof raw === 'string' && raw !== 'N/A') {
    const ms = Date.parse(raw);
    if (!Number.isNaN(ms)) {
      return new Date(ms).toISOString().slice(0, 10);
    }
  }
  const yMatch = String(yearFallback || '').match(/^(\d{4})/);
  return yMatch ? `${yMatch[1]}-01-01` : null;
}

function parseYearRange(raw: unknown): { year: number | null; endYear: number | null } {
  const s = String(raw || '');
  const m = s.match(/^(\d{4})(?:\s*[–-]\s*(\d{4})?)?/);
  if (!m) return { year: null, endYear: null };
  return {
    year: Number(m[1]) || null,
    endYear: m[2] ? Number(m[2]) || null : null,
  };
}

function parseRating(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseVotes(raw: unknown): number {
  if (typeof raw !== 'string') return 0;
  const n = Number(raw.replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export async function omdbRawQuery(params: Record<string, string>): Promise<any> {
  const qs = new URLSearchParams({ apikey: getOmdbApiKey(), ...params });
  const cacheKey = `raw:${qs.toString()}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const resp = await fetch(`${OMDB_BASE}?${qs.toString()}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!resp.ok) {
    throw new Error(`OMDb HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as any;
  if (data && data.Response === 'True') {
    setCached(cacheKey, data);
  }
  return data;
}

export async function omdbGetTitleDetails(imdbId: string): Promise<ImdbTitleDetails | null> {
  const cleanId = String(imdbId || '').trim().toLowerCase();
  if (!/^tt\d{4,10}$/i.test(cleanId)) return null;

  const cacheKey = `details:${cleanId}`;
  const cached = getCached<ImdbTitleDetails>(cacheKey);
  if (cached) return cached;

  const d = await omdbRawQuery({ i: cleanId, plot: 'full' });
  if (!d || d.Response !== 'True' || !d.imdbID) return null;

  const isSeries = d.Type === 'series';
  const { year, endYear } = parseYearRange(d.Year);
  const totalSeasons = isSeries ? Math.max(0, Number(d.totalSeasons) || 0) : 0;
  const seasons = totalSeasons > 0 ? Array.from({ length: totalSeasons }, (_, i) => i + 1) : [];
  const image = cleanPoster(d.Poster);
  const actors = typeof d.Actors === 'string' && d.Actors !== 'N/A'
    ? d.Actors.split(',').map((a: string) => a.trim()).filter(Boolean)
    : [];
  const genres = typeof d.Genre === 'string' && d.Genre !== 'N/A'
    ? d.Genre.split(',').map((g: string) => g.trim()).filter(Boolean)
    : [];
  const languages = typeof d.Language === 'string' && d.Language !== 'N/A'
    ? d.Language.split(',').map((l: string) => ({ id: l.trim().slice(0, 2).toLowerCase(), text: l.trim() })).filter((l: { text: string }) => l.text)
    : [];

  const details: ImdbTitleDetails = {
    id: String(d.imdbID),
    title: String(d.Title || 'Untitled'),
    original_title: String(d.Title || 'Untitled'),
    type: isSeries ? 'tvSeries' : 'movie',
    is_series: isSeries,
    year,
    end_year: endYear,
    image,
    backdrop: image,
    rating: parseRating(d.imdbRating),
    vote_count: parseVotes(d.imdbVotes),
    runtime_seconds: parseRuntimeSeconds(d.Runtime),
    plot: d.Plot && d.Plot !== 'N/A' ? String(d.Plot) : '',
    genres,
    release_date: parseReleasedIso(d.Released, d.Year),
    certificate: d.Rated && d.Rated !== 'N/A' ? String(d.Rated) : null,
    spoken_languages: languages,
    cast: actors.map((name: string, idx: number) => ({
      id: `omdb-${cleanId}-${idx}`,
      name,
      character: '',
      image: null,
    })),
    recommendations: [],
    seasons,
    episode_count: 0,
    is_ongoing: isSeries && !endYear,
  };

  setCached(cacheKey, details);
  return details;
}

export async function omdbSearchTitles(params: {
  query: string;
  type?: 'movie' | 'tv' | '';
  page?: number;
}): Promise<{
  count: number;
  totalResults: number;
  hasMore: boolean;
  page: number;
  results: ImdbTitleCard[];
}> {
  const query = String(params.query || '').trim();
  const page = Math.max(1, Number(params.page) || 1);
  if (!query) {
    return { count: 0, totalResults: 0, hasMore: false, page, results: [] };
  }

  if (/^tt\d{4,10}$/i.test(query)) {
    const one = await omdbGetTitleDetails(query);
    const results = one ? [one] : [];
    return {
      count: results.length,
      totalResults: results.length,
      hasMore: false,
      page: 1,
      results,
    };
  }

  const queryParams: Record<string, string> = { s: query, page: String(page) };
  if (params.type === 'movie') queryParams.type = 'movie';
  else if (params.type === 'tv') queryParams.type = 'series';

  const d = await omdbRawQuery(queryParams);
  if (!d || d.Response !== 'True' || !Array.isArray(d.Search)) {
    return { count: 0, totalResults: 0, hasMore: false, page, results: [] };
  }

  const seen = new Set<string>();
  const results: ImdbTitleCard[] = [];
  for (const item of d.Search) {
    const id = String(item?.imdbID || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (item.Type !== 'movie' && item.Type !== 'series') continue;
    const isSeries = item.Type === 'series';
    const { year, endYear } = parseYearRange(item.Year);
    results.push({
      id,
      title: String(item.Title || 'Untitled'),
      original_title: String(item.Title || 'Untitled'),
      type: isSeries ? 'tvSeries' : 'movie',
      is_series: isSeries,
      year,
      end_year: endYear,
      image: cleanPoster(item.Poster),
      rating: 0,
      vote_count: 0,
      runtime_seconds: null,
      plot: '',
      genres: [],
    });
  }

  const totalResults = Number(d.totalResults) || results.length;
  return {
    count: results.length,
    totalResults,
    hasMore: page * 10 < totalResults,
    page,
    results,
  };
}

export async function omdbGetSeasonEpisodes(
  imdbId: string,
  season: number | string
): Promise<{
  id: string;
  title: string;
  totalSeasons: number;
  results: ImdbEpisodeItem[];
} | null> {
  const cleanId = String(imdbId || '').trim().toLowerCase();
  if (!/^tt\d{4,10}$/i.test(cleanId)) return null;
  const sNum = Math.max(1, Number(season) || 1);

  const d = await omdbRawQuery({ i: cleanId, Season: String(sNum) });
  if (!d || d.Response !== 'True') return null;

  const episodes: ImdbEpisodeItem[] = (Array.isArray(d.Episodes) ? d.Episodes : [])
    .map((ep: any) => {
      const epNum = Number(ep?.Episode);
      if (!Number.isFinite(epNum) || epNum <= 0) return null;
      return {
        id: String(ep.imdbID || `${cleanId}-s${sNum}e${epNum}`),
        title: String(ep.Title || `Episode ${epNum}`),
        season: sNum,
        episode: epNum,
        release_date: ep.Released && ep.Released !== 'N/A' ? String(ep.Released) : null,
        plot: '',
        rating: ep.imdbRating && ep.imdbRating !== 'N/A' ? Number(ep.imdbRating) || null : null,
        image: null,
      } satisfies ImdbEpisodeItem;
    })
    .filter((x: ImdbEpisodeItem | null): x is ImdbEpisodeItem => Boolean(x))
    .sort((a: ImdbEpisodeItem, b: ImdbEpisodeItem) => a.episode - b.episode);

  return {
    id: cleanId,
    title: String(d.Title || ''),
    totalSeasons: Number(d.totalSeasons) || 1,
    results: episodes,
  };
}
