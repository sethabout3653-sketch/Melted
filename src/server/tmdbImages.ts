// Server-side TMDB image enrichment keyed by canonical IMDb IDs (tt...).
// Prefers TMDB English (iso_639_1 === 'en') key-art posters that feature the clean official title
// while rejecting promotional/cinema text overlays ("Only in Cinemas", "Coming Soon", etc.).

import type { ImdbTitleCard } from './imdbScraperService';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const DEFAULT_TMDB_KEY = 'e378bd904d6b4952f9261f8f27882a9c';

function getTmdbKey(): string {
  try {
    if (typeof process !== 'undefined') {
      const k = process.env?.TMDB_API_KEY || process.env?.VITE_TMDB_API_KEY;
      if (k && k.trim()) return k.trim();
    }
  } catch {}
  return DEFAULT_TMDB_KEY;
}

export interface TmdbImagePair {
  poster: string | null;
  backdrop: string | null;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const imageCache = new Map<string, { at: number; value: TmdbImagePair }>();
const inflight = new Map<string, Promise<TmdbImagePair>>();

interface TmdbImgItem {
  file_path?: string | null;
  iso_639_1?: string | null;
  width?: number;
  height?: number;
  vote_average?: number;
  vote_count?: number;
}

function pickEnglishTitlePoster(list: TmdbImgItem[] | undefined, fallback: string | null): string | null {
  if (!Array.isArray(list) || list.length === 0) return fallback;
  // Filter for English posters which contain the official movie title
  const enPosters = list.filter((x) => x?.file_path && x.iso_639_1 === 'en');
  if (enPosters.length > 0) {
    enPosters.sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0) || (b.vote_average || 0) - (a.vote_average || 0));
    return enPosters[0].file_path || fallback;
  }
  // Fallback to textless if no English poster exists
  const textless = list.filter((x) => x?.file_path && !x.iso_639_1);
  if (textless.length > 0) {
    textless.sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0));
    return textless[0].file_path || fallback;
  }
  return list[0]?.file_path || fallback;
}

function pickCleanBackdrop(list: TmdbImgItem[] | undefined, fallback: string | null): string | null {
  if (!Array.isArray(list) || list.length === 0) return fallback;
  // For backdrops, prefer textless (iso_639_1 === null) so covers are clean scene photos without cinema text
  const textless = list.filter((x) => x?.file_path && !x.iso_639_1);
  if (textless.length > 0) {
    textless.sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0));
    return textless[0].file_path || fallback;
  }
  return list[0]?.file_path || fallback;
}

export async function lookupTmdbImagesForImdbId(imdbId: string): Promise<TmdbImagePair> {
  const clean = String(imdbId || '').trim().toLowerCase();
  if (!/^tt\d{4,10}$/i.test(clean)) return { poster: null, backdrop: null };

  const cached = imageCache.get(clean);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.value;
  }

  const existing = inflight.get(clean);
  if (existing) return existing;

  const p = (async (): Promise<TmdbImagePair> => {
    try {
      const apiKey = getTmdbKey();
      const findUrl = `${TMDB_BASE}/find/${encodeURIComponent(clean)}?api_key=${encodeURIComponent(apiKey)}&external_source=imdb_id`;
      const resp = await fetch(findUrl, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(2500),
      });
      if (!resp.ok) {
        return { poster: null, backdrop: null };
      }
      const data = (await resp.json()) as {
        movie_results?: Array<{ id?: number; poster_path?: string | null; backdrop_path?: string | null }>;
        tv_results?: Array<{ id?: number; poster_path?: string | null; backdrop_path?: string | null }>;
      };
      const movieMatch = data.movie_results?.[0];
      const tvMatch = data.tv_results?.[0];
      const match = movieMatch || tvMatch || null;
      const mediaType = movieMatch ? 'movie' : tvMatch ? 'tv' : null;

      let poster = match?.poster_path || null;
      let backdrop = match?.backdrop_path || null;

      if (match?.id && mediaType) {
        try {
          const imgUrl = `${TMDB_BASE}/${mediaType}/${match.id}/images?api_key=${encodeURIComponent(apiKey)}&include_image_language=en,null`;
          const imgResp = await fetch(imgUrl, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(2200),
          });
          if (imgResp.ok) {
            const imgData = (await imgResp.json()) as {
              posters?: TmdbImgItem[];
              backdrops?: TmdbImgItem[];
            };
            poster = pickEnglishTitlePoster(imgData.posters, poster);
            backdrop = pickCleanBackdrop(imgData.backdrops, backdrop);
          }
        } catch {}
      }

      const value: TmdbImagePair = { poster, backdrop };
      imageCache.set(clean, { at: Date.now(), value });
      if (imageCache.size > 2500) {
        const oldest = imageCache.keys().next().value;
        if (oldest) imageCache.delete(oldest);
      }
      return value;
    } catch {
      return { poster: null, backdrop: null };
    } finally {
      inflight.delete(clean);
    }
  })();

  inflight.set(clean, p);
  return p;
}

export async function enrichCardsWithTmdbImages<T extends ImdbTitleCard>(
  cards: T[],
  softTimeoutMs = 2600
): Promise<T[]> {
  if (!Array.isArray(cards) || cards.length === 0) return cards;

  const CONCURRENCY = 16;
  let index = 0;
  const work = async () => {
    while (index < cards.length) {
      const i = index++;
      const card = cards[i];
      if (card?.id) {
        await lookupTmdbImagesForImdbId(card.id);
      }
    }
  };

  const workers = Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, cards.length) }, () => work())
  );

  await Promise.race([
    workers,
    new Promise<void>((resolve) => setTimeout(resolve, softTimeoutMs)),
  ]);

  return cards.map((card) => {
    const clean = String(card?.id || '').trim().toLowerCase();
    const hit = imageCache.get(clean)?.value;
    if (!hit) return card;
    return {
      ...card,
      image: hit.poster || card.image,
      backdrop: hit.backdrop || card.backdrop || hit.poster || card.image,
    };
  });
}
