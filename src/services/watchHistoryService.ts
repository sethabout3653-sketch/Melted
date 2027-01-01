import { db, auth } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, setDoc, onSnapshot } from 'firebase/firestore';
import { getEffectiveUserId } from './favoritesService';

// Persistent watch progress service for movies and TV shows
// Persists locally in localStorage AND syncs across sessions via Firestore + /api/watch-history

export interface WatchProgressItem {
  id: string; // e.g. "movie-12345" or "tv-12345-1-1"
  tmdbId: string | number;
  imdbId?: string | null;
  logoPath?: string | null;
  mediaType: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  season?: number;
  episode?: number;
  currentTime: number;
  duration: number;
  progress: number; // percentage 0 - 100
  isUpNext?: boolean;
  creditsStart?: number;
  updatedAt: number;
}

interface WatchHistoryEnvelope {
  items: WatchProgressItem[];
  removedIds: Record<string, number>;
  updatedAt: number;
}

const STORAGE_KEY = 'frosthub_continue_watching_v4';
const LEGACY_STORAGE_KEY = 'frosted_continue_watching_v3';
const REMOVED_KEY = 'frosthub_continue_watching_removed_v1';
const UPDATED_AT_KEY = 'frosthub_continue_watching_updated_v1';
const MAX_ITEMS = 500;
const MIN_CONTINUE_WATCHING_SEC = 30;

let remoteSyncTimer: number | null = null;
let cachedItems: WatchProgressItem[] | null = null;
let cachedRemoved: Record<string, number> | null = null;
let cachedUpdatedAt: number | null = null;

function readRemovedIds(): Record<string, number> {
  if (cachedRemoved !== null) return cachedRemoved;
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(REMOVED_KEY) || localStorage.getItem('frosted_continue_watching_removed_v1');
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      cachedRemoved = parsed;
      return cachedRemoved!;
    }
  } catch {}
  cachedRemoved = {};
  return cachedRemoved;
}

function readUpdatedAt(): number {
  if (cachedUpdatedAt !== null) return cachedUpdatedAt;
  if (typeof window === 'undefined') return 0;
  try {
    const val = Number(localStorage.getItem(UPDATED_AT_KEY) || localStorage.getItem('frosted_continue_watching_updated_v1') || 0);
    cachedUpdatedAt = Number.isFinite(val) && val > 0 ? val : 0;
    return cachedUpdatedAt;
  } catch {
    cachedUpdatedAt = 0;
    return 0;
  }
}

function normalizeItem(raw: any): WatchProgressItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const mediaType: 'movie' | 'tv' = raw.mediaType === 'tv' ? 'tv' : 'movie';
  const tmdbId = raw.tmdbId ?? raw.id;
  if (!tmdbId) return null;
  const season = mediaType === 'tv' ? Number(raw.season) || 1 : undefined;
  const episode = mediaType === 'tv' ? Number(raw.episode) || 1 : undefined;
  const rawId = String(raw.id || '');
  const baseTmdbId = rawId.startsWith('movie-') ? rawId.replace('movie-', '') : rawId.startsWith('tv-') ? rawId.replace('tv-', '').split('-')[0] : String(tmdbId);
  const id = mediaType === 'tv' ? `tv-${baseTmdbId}` : `movie-${baseTmdbId}`;
  const duration = Number(raw.duration);
  const currentTime = Number(raw.currentTime);
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(currentTime) || currentTime < 0) {
    return null;
  }
  const posterPath = raw.posterPath ? String(raw.posterPath) : null;
  const backdropPath = raw.backdropPath ? String(raw.backdropPath) : null;
  const artCombined = `${posterPath || ''} ${backdropPath || ''}`;
  const extractedImdb = (artCombined.match(/\b(tt\d{5,12})\b/i) || [])[1]?.toLowerCase() || null;
  const imdbId = raw.imdbId && /^tt\d{4,12}$/i.test(String(raw.imdbId))
    ? String(raw.imdbId).toLowerCase()
    : extractedImdb;
  const logoPath = raw.logoPath ? String(raw.logoPath) : null;
  const isUpNext = mediaType === 'tv' && Boolean(raw.isUpNext);
  const creditsStartRaw = Number(raw.creditsStart);
  const creditsStart = Number.isFinite(creditsStartRaw) && creditsStartRaw > 60 ? Math.floor(creditsStartRaw) : undefined;
  const progress = isUpNext ? 0 : Math.min(100, Math.max(0, Math.round((currentTime / duration) * 100)));
  return {
    id,
    tmdbId: String(baseTmdbId),
    ...(imdbId ? { imdbId } : {}),
    ...(logoPath ? { logoPath } : {}),
    mediaType,
    title: String(raw.title || 'Untitled'),
    posterPath,
    backdropPath,
    ...(mediaType === 'tv' ? { season, episode } : {}),
    currentTime: Math.floor(currentTime),
    duration: Math.floor(duration),
    progress,
    ...(isUpNext ? { isUpNext: true } : {}),
    ...(creditsStart ? { creditsStart } : {}),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

function deduplicateItems(items: WatchProgressItem[]): WatchProgressItem[] {
  const byId = new Map<string, WatchProgressItem>();
  for (const item of items) {
    const prev = byId.get(item.id);
    if (!prev || item.updatedAt > prev.updatedAt) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_ITEMS);
}

function getStore(): WatchProgressItem[] {
  if (cachedItems !== null) return cachedItems;
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      cachedItems = [];
      return cachedItems;
    }
    const parsed = JSON.parse(raw);
    const cleaned = Array.isArray(parsed)
      ? parsed.map(normalizeItem).filter((x): x is WatchProgressItem => x !== null)
      : [];
    cachedItems = deduplicateItems(cleaned);
    return cachedItems;
  } catch {
    cachedItems = [];
    return cachedItems;
  }
}

function dispatchUpdate(items: WatchProgressItem[]) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('frosted:watch-history-update', { detail: items }));
}

function writeLocalEnvelope(items: WatchProgressItem[], removedIds: Record<string, number>, updatedAt: number) {
  const trimmed = deduplicateItems(items);
  cachedItems = trimmed;
  cachedRemoved = removedIds;
  cachedUpdatedAt = updatedAt;

  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    localStorage.setItem(REMOVED_KEY, JSON.stringify(removedIds));
    localStorage.setItem(UPDATED_AT_KEY, String(updatedAt));
  } catch {
    // ignore quota errors
  }
  dispatchUpdate(trimmed);
}

async function pushRemoteEnvelope(envelope: WatchHistoryEnvelope): Promise<void> {
  const userId = getEffectiveUserId();
  const payload = {
    userId,
    items: envelope.items.slice(0, MAX_ITEMS),
    removedIds: envelope.removedIds,
    updatedAt: envelope.updatedAt,
  };

  try {
    const histDoc = doc(db, 'user_watch_history', userId);
    await setDoc(histDoc, payload);
  } catch {
    // Firestore offline or unauthenticated fallback stays silent
  }

  try {
    await fetch('/api/watch-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    // ignore network errors
  }
}

function scheduleRemoteSync(immediate = false) {
  if (typeof window === 'undefined') return;
  if (remoteSyncTimer !== null) {
    window.clearTimeout(remoteSyncTimer);
    remoteSyncTimer = null;
  }

  const envelope: WatchHistoryEnvelope = {
    items: getStore(),
    removedIds: readRemovedIds(),
    updatedAt: readUpdatedAt() || Date.now(),
  };

  if (immediate) {
    void pushRemoteEnvelope(envelope);
    return;
  }

  remoteSyncTimer = window.setTimeout(() => {
    remoteSyncTimer = null;
    void pushRemoteEnvelope({
      items: getStore(),
      removedIds: readRemovedIds(),
      updatedAt: readUpdatedAt() || Date.now(),
    });
  }, 1500);
}

function mergeRemoteEnvelope(remoteRaw: any) {
  if (!remoteRaw || typeof remoteRaw !== 'object') return;

  const remoteItemsRaw = Array.isArray(remoteRaw.items) ? remoteRaw.items : [];
  const remoteItems = remoteItemsRaw
    .map(normalizeItem)
    .filter((x: WatchProgressItem | null): x is WatchProgressItem => x !== null);
  const remoteRemoved: Record<string, number> =
    remoteRaw.removedIds && typeof remoteRaw.removedIds === 'object' ? remoteRaw.removedIds : {};

  const localItems = getStore();
  const localRemoved = readRemovedIds();

  // Combine tombstones keeping the latest removal timestamp per id
  const mergedRemoved: Record<string, number> = { ...localRemoved };
  for (const [id, ts] of Object.entries(remoteRemoved)) {
    const numTs = Number(ts);
    if (Number.isFinite(numTs) && numTs > (mergedRemoved[id] || 0)) {
      mergedRemoved[id] = numTs;
    }
  }

  // Merge items by id keeping whichever copy has the newer updatedAt (unless explicitly removed later)
  const byId = new Map<string, WatchProgressItem>();
  for (const item of [...localItems, ...remoteItems]) {
    const removedAt = mergedRemoved[item.id] || 0;
    if (removedAt > item.updatedAt) continue;
    const prev = byId.get(item.id);
    if (!prev || item.updatedAt > prev.updatedAt) {
      byId.set(item.id, item);
    }
  }

  const mergedList = Array.from(byId.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_ITEMS);

  const localSerialized = JSON.stringify(localItems.map((i) => `${i.id}:${i.currentTime}:${i.updatedAt}`));
  const mergedSerialized = JSON.stringify(mergedList.map((i) => `${i.id}:${i.currentTime}:${i.updatedAt}`));
  const maxUpdated = Math.max(
    readUpdatedAt(),
    Number(remoteRaw.updatedAt) || 0,
    ...mergedList.map((i) => i.updatedAt),
    0
  );

  if (localSerialized !== mergedSerialized) {
    writeLocalEnvelope(mergedList, mergedRemoved, maxUpdated || Date.now());
  }

  // If local has newer items not yet in remote, push merged result back once
  const remoteUpdated = Number(remoteRaw.updatedAt) || 0;
  if (localItems.length > 0 && readUpdatedAt() > remoteUpdated) {
    void pushRemoteEnvelope({
      items: mergedList,
      removedIds: mergedRemoved,
      updatedAt: maxUpdated || Date.now(),
    });
  }
}

function scheduleUpNextSuggestions(mediaId: string | number, mediaType: 'movie' | 'tv') {
  setTimeout(() => {
    window.dispatchEvent(new CustomEvent('up-next-suggestions', { detail: { mediaId, mediaType } }));
  }, 3000);
}

function saveStore(items: WatchProgressItem[], removedIds = readRemovedIds(), immediateRemote = false) {
  const now = Date.now();
  writeLocalEnvelope(items, removedIds, now);
  scheduleRemoteSync(immediateRemote);
}

export const watchHistoryService = {
  getAll(): WatchProgressItem[] {
    const seenImdb = new Set<string>();
    return [...getStore()]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((item) => {
        if (item.mediaType === 'movie' && item.progress >= 96 && item.duration - item.currentTime < 180) {
          return false;
        }
        const visible = item.isUpNext === true || item.currentTime >= MIN_CONTINUE_WATCHING_SEC;
        if (!visible) return false;
        if (item.imdbId) {
          const key = `${item.mediaType}:${item.imdbId}`;
          if (seenImdb.has(key)) return false;
          seenImdb.add(key);
        }
        return true;
      });
  },

  getLatest(tmdbId: string | number, mediaType: 'movie' | 'tv'): WatchProgressItem | null {
    const id = mediaType === 'tv' ? `tv-${tmdbId}` : `movie-${tmdbId}`;
    return getStore().find((item) => item.id === id) || null;
  },

  get(tmdbId: string | number, mediaType: 'movie' | 'tv', season = 1, episode = 1): WatchProgressItem | null {
    const id = mediaType === 'tv' ? `tv-${tmdbId}` : `movie-${tmdbId}`;
    const items = getStore();

    if (mediaType === 'tv') {
      try {
        const epKey = `frosthub_tv_ep_prog_${tmdbId}_s${season}_e${episode}`;
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(epKey) : null;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.currentTime === 'number' && parsed.currentTime >= 0) {
            const parent = items.find((item) => item.id === id);
            return {
              id,
              tmdbId: String(tmdbId),
              mediaType: 'tv',
              title: parent?.title || 'Untitled',
              posterPath: parent?.posterPath || null,
              backdropPath: parent?.backdropPath || null,
              season,
              episode,
              currentTime: parsed.currentTime,
              duration: parsed.duration || 0,
              progress: parsed.progress || 0,
              updatedAt: parsed.updatedAt || Date.now(),
            };
          }
        }
      } catch {}

      // If no per-episode record, only match top-level store item if season AND episode match exactly
      const showItem = items.find((item) => item.id === id);
      if (
        showItem &&
        Number(showItem.season ?? 1) === Number(season) &&
        Number(showItem.episode ?? 1) === Number(episode)
      ) {
        return showItem;
      }
      return null;
    }

    return items.find((item) => item.id === id) || null;
  },

  saveProgress(
    media: {
      id: string | number;
      imdb_id?: string | null;
      logo_path?: string | null;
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
    episode = 1,
    options?: {
      forceImmediate?: boolean;
      allowResetToZero?: boolean;
      isEnded?: boolean;
      creditsStart?: number | null;
      creditsEnd?: number | null;
      hasPostCredits?: boolean;
    }
  ) {
    if (!media || !media.id) return;
    if (!duration || !isFinite(duration) || duration <= 0) return;
    if (!isFinite(currentTime) || currentTime < 0) return;

    const mediaType: 'movie' | 'tv' = isTV ? 'tv' : 'movie';
    const id = mediaType === 'tv' ? `tv-${media.id}` : `movie-${media.id}`;
    const progress = Math.min(100, Math.max(0, (currentTime / duration) * 100));

    const currentItems = getStore();
    const existingItem = currentItems.find((i) => i.id === id);

    // Save per-episode independent progress for TV (skip very short accidental watches)
    if (mediaType === 'tv') {
      try {
        const epKey = `frosthub_tv_ep_prog_${media.id}_s${season}_e${episode}`;
        if (options?.allowResetToZero) {
          localStorage.removeItem(epKey);
        } else if (
          (options?.isEnded && duration > 180) ||
          (progress >= 98 && duration > 300 && duration - currentTime < 12)
        ) {
          localStorage.setItem(
            epKey,
            JSON.stringify({
              currentTime: 0,
              duration: Math.floor(duration),
              progress: 100,
              updatedAt: Date.now(),
            })
          );
        } else if (currentTime >= MIN_CONTINUE_WATCHING_SEC) {
          localStorage.setItem(
            epKey,
            JSON.stringify({
              currentTime: Math.floor(currentTime),
              duration: Math.floor(duration),
              progress: Math.round(progress),
              updatedAt: Date.now(),
            })
          );
        }
      } catch {}
    }

    // Smart completion: triggers on playback end, real end-credits (unless a post-credits scene follows), or near-end progress
    const creditsStart =
      typeof options?.creditsStart === 'number' && Number.isFinite(options.creditsStart) && options.creditsStart > 60
        ? options.creditsStart
        : existingItem?.creditsStart;
    const creditsEnd =
      typeof options?.creditsEnd === 'number' && Number.isFinite(options.creditsEnd) && options.creditsEnd > 60
        ? options.creditsEnd
        : undefined;
    const hasPostCredits = Boolean(
      options?.hasPostCredits || (creditsEnd && duration > 60 && duration - creditsEnd >= 12)
    );
    const pastPostCreditsEnd = Boolean(
      hasPostCredits && creditsEnd && duration > 180 && currentTime >= Math.max(creditsEnd + 5, duration - 12)
    );
    const hitRealCredits = Boolean(!hasPostCredits && creditsStart && duration > 180 && currentTime >= creditsStart + 5);
    const hitNearEndWithoutPostCredits = Boolean(
      !hasPostCredits && progress >= 95 && duration > 300 && duration - currentTime < 150
    );
    if (
      (options?.isEnded && duration > 180) ||
      pastPostCreditsEnd ||
      hitRealCredits ||
      hitNearEndWithoutPostCredits
    ) {
      if (mediaType === 'tv') {
        const removed = { ...readRemovedIds() };
        delete removed[id];
        const extractedImdb =
          (media.imdb_id && /^tt\d{4,12}$/i.test(media.imdb_id) ? media.imdb_id.toLowerCase() : null) ||
          existingItem?.imdbId ||
          (`${media.poster_path || ''} ${media.backdrop_path || ''}`.match(/\b(tt\d{5,12})\b/i) || [])[1]?.toLowerCase() ||
          null;
        const newItem: WatchProgressItem = {
          id,
          tmdbId: String(media.id),
          ...(extractedImdb ? { imdbId: extractedImdb } : {}),
          ...(media.logo_path || existingItem?.logoPath ? { logoPath: media.logo_path || existingItem?.logoPath } : {}),
          mediaType: 'tv',
          title: media.title || media.name || existingItem?.title || 'Untitled',
          posterPath: media.poster_path || existingItem?.posterPath || null,
          backdropPath: media.backdrop_path || existingItem?.backdropPath || null,
          season,
          episode: episode + 1,
          currentTime: 0,
          duration: Math.floor(duration),
          progress: 0,
          isUpNext: true,
          updatedAt: Date.now(),
        };
        const nextItems = [newItem, ...currentItems.filter((i) => i.id !== id)];
        saveStore(nextItems, removed, Boolean(options?.forceImmediate));
        // Schedule up-next suggestions after a delay
        scheduleUpNextSuggestions(media.id, 'tv');
        return;
      }

      // For movies: mark as finished and schedule up-next suggestions
      const removed = { ...readRemovedIds(), [id]: Date.now() };
      saveStore(
        currentItems.filter((i) => i.id !== id),
        removed,
        Boolean(options?.forceImmediate)
      );
      // Schedule up-next suggestions after a delay
      scheduleUpNextSuggestions(media.id, 'movie');
      return;
    }

    // Do not show movies/shows in Continue Watching when only watched briefly (< 30s)
    const isSameEpisode =
      !existingItem ||
      mediaType === 'movie' ||
      (Number(existingItem.season ?? 1) === Number(season) && Number(existingItem.episode ?? 1) === Number(episode));
    if (currentTime < MIN_CONTINUE_WATCHING_SEC) {
      if (options?.allowResetToZero && existingItem) {
        const removed = { ...readRemovedIds(), [id]: Date.now() };
        saveStore(
          currentItems.filter((i) => i.id !== id),
          removed,
          true
        );
        return;
      }
      if (existingItem && isSameEpisode && existingItem.currentTime >= MIN_CONTINUE_WATCHING_SEC) {
        return;
      }
      return;
    }

    const removed = { ...readRemovedIds() };
    delete removed[id];

    const extractedImdb =
      (media.imdb_id && /^tt\d{4,12}$/i.test(media.imdb_id) ? media.imdb_id.toLowerCase() : null) ||
      existingItem?.imdbId ||
      (`${media.poster_path || ''} ${media.backdrop_path || ''}`.match(/\b(tt\d{5,12})\b/i) || [])[1]?.toLowerCase() ||
      null;
    const newItem: WatchProgressItem = {
      id,
      tmdbId: String(media.id),
      ...(extractedImdb ? { imdbId: extractedImdb } : {}),
      ...(media.logo_path || existingItem?.logoPath ? { logoPath: media.logo_path || existingItem?.logoPath } : {}),
      mediaType,
      title: media.title || media.name || existingItem?.title || 'Untitled',
      posterPath: media.poster_path || existingItem?.posterPath || null,
      backdropPath: media.backdrop_path || existingItem?.backdropPath || null,
      season: mediaType === 'tv' ? season : undefined,
      episode: mediaType === 'tv' ? episode : undefined,
      currentTime: Math.floor(currentTime),
      duration: Math.floor(duration),
      progress: Math.round(progress),
      ...(creditsStart ? { creditsStart: Math.floor(creditsStart) } : {}),
      updatedAt: Date.now(),
    };

    const nextItems = [newItem, ...currentItems.filter((i) => i.id !== id)];
    saveStore(nextItems, removed, Boolean(options?.forceImmediate));
  },

  flushRemoteSync() {
    scheduleRemoteSync(true);
  },

  // Schedule up-next suggestions to be shown after finishing content
  scheduleUpNextSuggestions(mediaId: string, mediaType: 'movie' | 'tv') {
    // Use setTimeout to delay suggestions so current playback can complete
    setTimeout(() => {
      // This will be consumed by the UI component that reads continueWatchingList
      // The UI can check for upNextSuggestions flag or reload continue watching
      window.dispatchEvent(new CustomEvent('up-next-suggestions', { detail: { mediaId, mediaType } }));
    }, 3000);
  },

  remove(id: string) {
    const removed = { ...readRemovedIds(), [id]: Date.now() };
    const items = getStore().filter((i) => i.id !== id);
    if (typeof localStorage !== 'undefined' && id.startsWith('tv-')) {
      try {
        const prefix = `frosthub_tv_ep_prog_${id.slice(3)}_`;
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.startsWith(prefix)) localStorage.removeItem(k);
        }
      } catch {}
    }
    saveStore(items, removed, true);
  },

  clear() {
    const removed: Record<string, number> = { ...readRemovedIds() };
    const now = Date.now();
    for (const item of getStore()) {
      removed[item.id] = now;
    }
    if (typeof localStorage !== 'undefined') {
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.startsWith('frosthub_tv_ep_prog_')) localStorage.removeItem(k);
        }
      } catch {}
    }
    saveStore([], removed, true);
  },

  subscribeWatchHistory(onUpdate: (items: WatchProgressItem[]) => void): () => void {
    const handleLocal = () => {
      onUpdate(watchHistoryService.getAll());
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        cachedItems = null;
        cachedRemoved = null;
        cachedUpdatedAt = null;
        onUpdate(watchHistoryService.getAll());
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('frosted:watch-history-update', handleLocal);
      window.addEventListener('storage', handleStorage);
    }

    let unsubFirestore: (() => void) | null = null;
    let activeSyncedUserId = '';

    const attachRemoteForUser = (userId: string) => {
      if (!userId || userId === activeSyncedUserId) return;
      activeSyncedUserId = userId;
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }

      fetch(`/api/watch-history?userId=${encodeURIComponent(userId)}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) {
            mergeRemoteEnvelope(data);
          }
        })
        .catch(() => {});

      try {
        const histDoc = doc(db, 'user_watch_history', userId);
        unsubFirestore = onSnapshot(
          histDoc,
          (snapshot) => {
            if (snapshot.exists()) {
              mergeRemoteEnvelope(snapshot.data());
            } else {
              const localItems = getStore();
              if (localItems.length > 0) {
                void pushRemoteEnvelope({
                  items: localItems,
                  removedIds: readRemovedIds(),
                  updatedAt: readUpdatedAt() || Date.now(),
                });
              }
            }
          },
          () => {}
        );
      } catch {
        // ignore firestore init errors
      }
    };

    attachRemoteForUser(getEffectiveUserId());
    const unsubAuth = onAuthStateChanged(auth, () => {
      attachRemoteForUser(getEffectiveUserId());
    });

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('frosted:watch-history-update', handleLocal);
        window.removeEventListener('storage', handleStorage);
      }
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  },
};
