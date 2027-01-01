// Real intro, recap, and credits timestamp resolver.
// Uses server-side /api/skip-segments (IntroDB + IntroHater + SkipDB) so CORS never breaks it,
// and never fabricates or guesses timestamps when none exist.

export interface SkipRange {
  start: number; // seconds
  end: number;   // seconds
}

export interface MediaSkipSegments {
  intro: SkipRange | null;
  recap: SkipRange | null;
  preview?: SkipRange | null;
  credits: SkipRange | null;
  postCredits?: SkipRange | null;
  source?: string | null;
  precision?: 'consensus' | 'single' | null;
}

const EMPTY_SEGMENTS: MediaSkipSegments = {
  intro: null,
  recap: null,
  preview: null,
  credits: null,
  postCredits: null,
  source: null,
  precision: null,
};

const imdbCache = new Map<string, string | null>();
const segmentsCache = new Map<string, { data: MediaSkipSegments; expiresAt: number }>();

async function resolveImdbId(titleOrImdbId: string | number, isTV: boolean, imdbHint?: string | null): Promise<string | null> {
  const hint = String(imdbHint || '').trim();
  if (/^tt\d{4,12}$/i.test(hint)) return hint.toLowerCase();

  const raw = String(titleOrImdbId || '').trim();
  if (!raw) return null;
  if (/^tt\d{4,12}$/i.test(raw)) return raw.toLowerCase();

  const cacheKey = `${isTV ? 'tv' : 'movie'}:${raw}`;
  if (imdbCache.has(cacheKey)) return imdbCache.get(cacheKey) ?? null;

  try {
    const endpoint = `/api/watchmode/details/${encodeURIComponent(raw)}?type=${isTV ? 'tv' : 'movie'}&include_sources=0`;
    const r = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const data = await r.json();
    const imdbId =
      typeof data?.imdb_id === 'string' && /^tt\d{4,12}$/i.test(data.imdb_id)
        ? data.imdb_id.toLowerCase()
        : null;
    imdbCache.set(cacheKey, imdbId);
    return imdbId;
  } catch {
    return null;
  }
}

export async function fetchSkipSegments(
  tmdbOrImdbId: string | number,
  isTV: boolean,
  season = 1,
  episode = 1,
  options?: { imdbIdHint?: string | null; tmdbIdHint?: string | number | null; durationSec?: number }
): Promise<MediaSkipSegments> {
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  // 15-second duration bucket so SkipDB's stream-aware offset matcher stays tightly synced
  const durBucket = options?.durationSec && options.durationSec > 60 ? Math.round(options.durationSec / 15) : 0;
  const cacheKey = `${isTV ? 'tv' : 'movie'}:${tmdbOrImdbId}:${isTV ? `${s}:${e}` : 'm'}:${durBucket}`;
  const cached = segmentsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const rawTmdbCandidate = String(options?.tmdbIdHint ?? tmdbOrImdbId ?? '').trim();
  const tmdbId = /^\d+$/.test(rawTmdbCandidate) && Number(rawTmdbCandidate) > 0 ? rawTmdbCandidate : null;
  const imdbId = await resolveImdbId(tmdbOrImdbId, isTV, options?.imdbIdHint);
  if (!imdbId && !tmdbId) return EMPTY_SEGMENTS;

  try {
    const params = new URLSearchParams({
      type: isTV ? 'tv' : 'movie',
      season: String(s),
      episode: String(e),
    });
    if (imdbId) params.set('imdbId', imdbId);
    if (tmdbId) params.set('tmdbId', tmdbId);
    if (options?.durationSec && Number.isFinite(options.durationSec) && options.durationSec > 60) {
      params.set('duration', String(Math.round(options.durationSec)));
    }
    const r = await fetch(`/api/skip-segments?${params.toString()}`, {
      signal: AbortSignal.timeout(7000),
    });
    if (!r.ok) return EMPTY_SEGMENTS;
    const d = await r.json();
    const result: MediaSkipSegments = {
      intro: d?.intro && Number.isFinite(d.intro.start) && Number.isFinite(d.intro.end) ? d.intro : null,
      recap: d?.recap && Number.isFinite(d.recap.start) && Number.isFinite(d.recap.end) ? d.recap : null,
      preview: d?.preview && Number.isFinite(d.preview.start) && Number.isFinite(d.preview.end) ? d.preview : null,
      credits: d?.credits && Number.isFinite(d.credits.start) && Number.isFinite(d.credits.end) ? d.credits : null,
      postCredits: d?.postCredits && Number.isFinite(d.postCredits.start) && Number.isFinite(d.postCredits.end) ? d.postCredits : null,
      source: typeof d?.source === 'string' ? d.source : null,
      precision: d?.precision === 'consensus' || d?.precision === 'single' ? d.precision : null,
    };
    if (
      result.credits &&
      result.postCredits &&
      result.postCredits.start > result.credits.start + 2 &&
      result.credits.end > result.postCredits.start
    ) {
      result.credits = { start: result.credits.start, end: result.postCredits.start };
    }
    const hasAny = Boolean(result.intro || result.recap || result.preview || result.credits || result.postCredits);
    segmentsCache.set(cacheKey, {
      data: result,
      expiresAt: Date.now() + (hasAny ? 1000 * 60 * 60 * 6 : 1000 * 60),
    });
    return result;
  } catch {
    return EMPTY_SEGMENTS;
  }
}

/**
 * Inspect real embedded HTML5 / HLS chapter tracks for intro, recap, or credits cues.
 * Never fabricates timestamps — only reads real track cues provided by the stream.
 */
export function extractChapterSkipSegments(video: HTMLVideoElement | null): MediaSkipSegments {
  if (!video || !video.textTracks) return EMPTY_SEGMENTS;
  let intro: SkipRange | null = null;
  let recap: SkipRange | null = null;
  let preview: SkipRange | null = null;
  let credits: SkipRange | null = null;
  let postCredits: SkipRange | null = null;

  for (let i = 0; i < video.textTracks.length; i++) {
    const track = video.textTracks[i];
    if (track.kind !== 'chapters' || !track.cues) continue;
    for (let j = 0; j < track.cues.length; j++) {
      const cue = track.cues[j] as VTTCue;
      const label = String(cue.text || '').toLowerCase();
      const s = Number(cue.startTime);
      const e = Number(cue.endTime);
      if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s + 2) continue;
      if (!intro && /\b(intro|opening|title sequence|theme song|op)\b/.test(label)) {
        intro = { start: s, end: e };
      } else if (!recap && /\b(recap|previously on)\b/.test(label)) {
        recap = { start: s, end: e };
      } else if (!preview && /\b(preview|next time)\b/.test(label)) {
        preview = { start: s, end: e };
      } else if (!postCredits && /\b(post[\s-]?credits?|after[\s-]?credits?|mid[\s-]?credits?|stinger)\b/.test(label)) {
        postCredits = { start: s, end: e };
      } else if (!credits && /\b(credits|outro|end credits|ending|ed)\b/.test(label)) {
        credits = { start: s, end: e };
      }
    }
  }

  if (credits && postCredits && postCredits.start > credits.start + 2 && credits.end > postCredits.start) {
    credits = { start: credits.start, end: postCredits.start };
  }

  return {
    intro,
    recap,
    preview,
    credits,
    postCredits,
    source: intro || recap || preview || credits || postCredits ? 'chapters' : null,
  };
}
