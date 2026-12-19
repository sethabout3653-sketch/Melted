// Real intro, recap, and credits timestamp resolver
// Combines IntroDB (api.introdb.app) and SkipDB (skipdb.tv) with TMDB->IMDb resolution.

export interface SkipRange {
  start: number; // seconds
  end: number;   // seconds
}

export interface MediaSkipSegments {
  intro: SkipRange | null;
  recap: SkipRange | null;
  credits: SkipRange | null;
}

const EMPTY_SEGMENTS: MediaSkipSegments = {
  intro: null,
  recap: null,
  credits: null,
};

const TMDB_API_KEY =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_TMDB_API_KEY) ||
  'e378bd904d6b4952f9261f8f27882a9c';

const imdbCache = new Map<string, string | null>();
const segmentsCache = new Map<string, MediaSkipSegments>();

function toValidRange(startSec: unknown, endSec: unknown): SkipRange | null {
  const s = Number(startSec);
  const e = Number(endSec);
  if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e <= s + 2) return null;
  return { start: s, end: e };
}

function fromMsRange(obj: any): SkipRange | null {
  if (!obj || typeof obj !== 'object') return null;
  if (typeof obj.start_sec === 'number' && typeof obj.end_sec === 'number') {
    return toValidRange(obj.start_sec, obj.end_sec);
  }
  if (typeof obj.start_ms === 'number' && typeof obj.end_ms === 'number') {
    return toValidRange(obj.start_ms / 1000, obj.end_ms / 1000);
  }
  return null;
}

async function resolveImdbId(tmdbOrImdbId: string | number, isTV: boolean): Promise<string | null> {
  const raw = String(tmdbOrImdbId || '').trim();
  if (!raw) return null;
  if (/^tt\d+$/i.test(raw)) return raw.toLowerCase();

  const cacheKey = `${isTV ? 'tv' : 'movie'}:${raw}`;
  if (imdbCache.has(cacheKey)) return imdbCache.get(cacheKey) ?? null;

  try {
    const endpoint = isTV
      ? `https://api.themoviedb.org/3/tv/${encodeURIComponent(raw)}/external_ids?api_key=${encodeURIComponent(TMDB_API_KEY)}`
      : `https://api.themoviedb.org/3/movie/${encodeURIComponent(raw)}/external_ids?api_key=${encodeURIComponent(TMDB_API_KEY)}`;
    const r = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) {
      imdbCache.set(cacheKey, null);
      return null;
    }
    const data = await r.json();
    const imdbId = typeof data?.imdb_id === 'string' && /^tt\d+$/i.test(data.imdb_id)
      ? data.imdb_id.toLowerCase()
      : null;
    imdbCache.set(cacheKey, imdbId);
    return imdbId;
  } catch {
    imdbCache.set(cacheKey, null);
    return null;
  }
}

async function fetchIntroDb(imdbId: string, isTV: boolean, season: number, episode: number): Promise<MediaSkipSegments> {
  if (!isTV) return EMPTY_SEGMENTS;
  try {
    const url = `https://api.introdb.app/segments?imdb_id=${encodeURIComponent(imdbId)}&season=${season}&episode=${episode}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return EMPTY_SEGMENTS;
    const d = await r.json();
    return {
      intro: fromMsRange(d?.intro),
      recap: fromMsRange(d?.recap),
      credits: fromMsRange(d?.outro),
    };
  } catch {
    return EMPTY_SEGMENTS;
  }
}

async function fetchSkipDb(imdbId: string, isTV: boolean, season: number, episode: number): Promise<MediaSkipSegments> {
  try {
    const url = isTV
      ? `https://skipdb.tv/api/segments?imdb_id=${encodeURIComponent(imdbId)}&season=${season}&episode=${episode}`
      : `https://skipdb.tv/api/segments?imdb_id=${encodeURIComponent(imdbId)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return EMPTY_SEGMENTS;
    const d = await r.json();
    const segs = d?.segments || {};
    return {
      intro: fromMsRange(segs.intro),
      recap: fromMsRange(segs.recap),
      credits: fromMsRange(segs.outro),
    };
  } catch {
    return EMPTY_SEGMENTS;
  }
}

export async function fetchSkipSegments(
  tmdbOrImdbId: string | number,
  isTV: boolean,
  season = 1,
  episode = 1
): Promise<MediaSkipSegments> {
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  const cacheKey = `${isTV ? 'tv' : 'movie'}:${tmdbOrImdbId}:${isTV ? `${s}:${e}` : 'm'}`;
  const cached = segmentsCache.get(cacheKey);
  if (cached) return cached;

  const imdbId = await resolveImdbId(tmdbOrImdbId, isTV);
  if (!imdbId) {
    segmentsCache.set(cacheKey, EMPTY_SEGMENTS);
    return EMPTY_SEGMENTS;
  }

  const [introDbRes, skipDbRes] = await Promise.all([
    fetchIntroDb(imdbId, isTV, s, e),
    fetchSkipDb(imdbId, isTV, s, e),
  ]);

  const merged: MediaSkipSegments = {
    intro: introDbRes.intro ?? skipDbRes.intro,
    recap: introDbRes.recap ?? skipDbRes.recap,
    credits: introDbRes.credits ?? skipDbRes.credits,
  };

  segmentsCache.set(cacheKey, merged);
  return merged;
}
