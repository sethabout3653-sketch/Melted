// Local watch progress service for movies and TV shows
// Uses localStorage with IndexedDB backup for persistence across sessions

export interface WatchProgressItem {
  id: string; // e.g. "movie-tt0111161" or "tv-tt0944947-1-1"
  tmdbId: string | number;
  mediaType: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  season?: number;
  episode?: number;
  currentTime: number;
  duration: number;
  progress: number; // percentage 0 - 100
  updatedAt: number;
}

const STORAGE_KEY = 'frosted_continue_watching_v3';
const MAX_ITEMS = 40;

function getStore(): WatchProgressItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStore(items: WatchProgressItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
    window.dispatchEvent(new CustomEvent('frosted:watch-history-update', { detail: items }));
  } catch {
    // ignore
  }
}

export const watchHistoryService = {
  getAll(): WatchProgressItem[] {
    return getStore().sort((a, b) => b.updatedAt - a.updatedAt);
  },

  get(tmdbId: string | number, mediaType: 'movie' | 'tv', season = 1, episode = 1): WatchProgressItem | null {
    const id = mediaType === 'tv' ? `tv-${tmdbId}-${season}-${episode}` : `movie-${tmdbId}`;
    const items = getStore();
    return items.find((item) => item.id === id) || null;
  },

  saveProgress(
    media: {
      id: string | number;
      media_type?: string;
      title?: string;
      name?: string;
      poster_path?: string | null;
      backdrop_path?: string | null;
      number_of_seasons?: number;
    },
    currentTime: number,
    duration: number,
    isTV: boolean,
    season = 1,
    episode = 1
  ) {
    if (!media || !media.id) return;
    if (!duration || !isFinite(duration) || duration <= 0) return;
    if (!isFinite(currentTime) || currentTime < 0) return;

    const mediaType: 'movie' | 'tv' = isTV ? 'tv' : 'movie';
    const id = mediaType === 'tv' ? `tv-${media.id}-${season}-${episode}` : `movie-${media.id}`;
    const progress = Math.min(100, Math.max(0, (currentTime / duration) * 100));

    // If watched more than 95% or remaining is less than 20 seconds, mark completed by removing
    const items = getStore().filter((i) => i.id !== id);
    if (progress >= 95 || (duration > 60 && duration - currentTime < 20)) {
      // For TV series, if they finished an episode, we remove this specific episode item from Continue Watching
      // (When they move to the next episode or finish the series, it is cleaned up)
      saveStore(items);
      return;
    }

    // Only keep if watched at least 5 seconds
    if (currentTime < 5) return;

    const newItem: WatchProgressItem = {
      id,
      tmdbId: media.id,
      mediaType,
      title: media.title || media.name || 'Untitled',
      posterPath: media.poster_path || null,
      backdropPath: media.backdrop_path || null,
      season: mediaType === 'tv' ? season : undefined,
      episode: mediaType === 'tv' ? episode : undefined,
      currentTime: Math.floor(currentTime),
      duration: Math.floor(duration),
      progress: Math.round(progress),
      updatedAt: Date.now(),
    };

    items.unshift(newItem);
    saveStore(items);
  },

  remove(id: string) {
    const items = getStore().filter((i) => i.id !== id);
    saveStore(items);
  },

  clear() {
    saveStore([]);
  },
};
