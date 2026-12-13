import { GameRatingInfo } from '../types/game';
import { normalizeRatingLookupKey } from '../utils/esrbRatingCore';

export type { GameRatingInfo };

const LIVE_STORAGE_KEY = 'frosthub_esrb_live_v4';
const LIVE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface EsrbCacheSnapshot {
  updatedAt?: number;
  ratings?: Record<string, GameRatingInfo>;
  unrated?: string[];
}

const ratingsMap = new Map<string, GameRatingInfo>();
const unratedSet = new Set<string>();
const pendingKeys = new Map<string, string>(); // normalizedKey -> raw title
const inFlightKeys = new Set<string>();
const listeners = new Set<() => void>();

let cacheLoadPromise: Promise<void> | null = null;
let cacheLoaded = false;
let batchFlushTimer: number | null = null;
let upstreamCooldownUntil = 0;

function notifyListeners() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {}
  }
}

function hydrateFromLocalStorage() {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(LIVE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      ts?: number;
      ratings?: Record<string, GameRatingInfo>;
      unrated?: string[];
    };
    if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > LIVE_CACHE_TTL_MS) {
      localStorage.removeItem(LIVE_STORAGE_KEY);
      return;
    }
    if (parsed.ratings) {
      for (const [k, v] of Object.entries(parsed.ratings)) {
        if (v && v.source === 'esrb' && v.code) {
          ratingsMap.set(k, v);
        }
      }
    }
    if (Array.isArray(parsed.unrated)) {
      for (const k of parsed.unrated) unratedSet.add(k);
    }
  } catch {}
}

function persistLiveCache() {
  if (typeof window === 'undefined') return;
  try {
    // Store live entries cleanly (cap size so localStorage stays lean)
    const entries = Array.from(ratingsMap.entries()).slice(-2500);
    const unrated = Array.from(unratedSet).slice(-4000);
    localStorage.setItem(
      LIVE_STORAGE_KEY,
      JSON.stringify({
        ts: Date.now(),
        ratings: Object.fromEntries(entries),
        unrated,
      })
    );
  } catch {}
}

hydrateFromLocalStorage();

export function initEsrbRatingsCache(): Promise<void> {
  if (cacheLoadPromise) return cacheLoadPromise;

  cacheLoadPromise = fetch('/esrb-cache.json')
    .then(async (res) => {
      if (!res.ok) return;
      const data = (await res.json()) as EsrbCacheSnapshot;
      let changed = false;
      if (data?.ratings && typeof data.ratings === 'object') {
        for (const [k, v] of Object.entries(data.ratings)) {
          if (v && v.source === 'esrb' && v.code) {
            if (!ratingsMap.has(k)) changed = true;
            ratingsMap.set(k, v);
            unratedSet.delete(k);
          }
        }
      }
      // Snapshot "unrated" intentionally ignored: generated with older
      // stricter matching, it would block valid live matches. Titles with
      // no ESRB match get marked unrated by the live lookup instead.
      if (changed) notifyListeners();
    })
    .catch(() => {})
    .finally(() => {
      cacheLoaded = true;
      if (pendingKeys.size > 0) {
        scheduleBatchFlush();
      }
    });

  return cacheLoadPromise;
}

async function flushBatch() {
  batchFlushTimer = null;
  if (!cacheLoaded) {
    await initEsrbRatingsCache();
  }
  if (Date.now() < upstreamCooldownUntil) {
    return;
  }

  const batch: Array<[string, string]> = [];
  for (const [key, title] of pendingKeys.entries()) {
    pendingKeys.delete(key);
    if (ratingsMap.has(key) || unratedSet.has(key) || inFlightKeys.has(key)) continue;
    inFlightKeys.add(key);
    batch.push([key, title]);
    if (batch.length >= 16) break;
  }

  if (batch.length === 0) return;

  try {
    const res = await fetch('/api/esrb/ratings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titles: batch.map(([, t]) => t) }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ratings?: Record<string, GameRatingInfo | null>;
        unavailable?: string[];
      };
      const unavailableSet = new Set<string>(Array.isArray(data?.unavailable) ? data.unavailable : []);
      if (unavailableSet.size > 0) {
        upstreamCooldownUntil = Date.now() + 30_000;
      }
      let changed = false;
      for (const [key] of batch) {
        if (unavailableSet.has(key)) continue;
        const result = data?.ratings?.[key];
        if (result && result.source === 'esrb' && result.code) {
          ratingsMap.set(key, result);
          unratedSet.delete(key);
          changed = true;
        } else if (data?.ratings && key in data.ratings) {
          unratedSet.add(key);
        }
      }
      persistLiveCache();
      if (changed) notifyListeners();
    }
  } catch {
    // Silent fallback: keep game unrated rather than inventing fake ratings
  } finally {
    for (const [key] of batch) {
      inFlightKeys.delete(key);
    }
    if (pendingKeys.size > 0) {
      scheduleBatchFlush();
    }
  }
}

function scheduleBatchFlush() {
  if (batchFlushTimer !== null || typeof window === 'undefined') return;
  const delay = Math.max(200, upstreamCooldownUntil - Date.now());
  batchFlushTimer = window.setTimeout(() => {
    void flushBatch();
  }, delay);
}

export function getCachedGameRating(name: string): GameRatingInfo | undefined {
  const key = normalizeRatingLookupKey(name);
  if (!key) return undefined;
  // Real verified ratings only (ESRB snapshot cache / live ESRB lookup).
  // NEVER invent a letter rating from the title text.
  return ratingsMap.get(key);
}

// Fallback for games ESRB has never rated (most web/indie games): an
// estimated E / E10+ / T from title+category content cues, shown with
// the OFFICIAL badge image for that code and labelled "(estimated)" in
// tooltips. Verified ESRB ratings always take precedence over this.
export function estimatedRatingForGame(name: string, category?: string): GameRatingInfo {
  const hay = `${name || ''} ${category || ''}`.toLowerCase();
  const has = (words: string[]) => words.some((w) => hay.includes(w));
  let code: GameRatingInfo['code'] = 'E';
  if (
    has([
      'horror', 'gore', 'doom', 'grand theft', 'gta', 'call of duty', 'resident evil', 'silent hill',
      'zombie', 'killer', 'murder', 'creepy', 'exe', 'funkin', 'fnf', 'five nights', 'fnaf', 'bendy',
      'slender', 'amnesia', 'outlast', 'dead by daylight', 'mortal kombat', 'manhunt', 'madness combat',
      'scary', 'terror', 'dread', 'alien isolation', 'dead space', 'left 4 dead',
    ])
  ) {
    code = 'T';
  } else if (
    has([
      'minecraft', 'mario', 'zelda', 'pokemon', 'sonic', 'roblox', 'plants vs', 'cuphead', 'undertale',
      'adventure', 'quest', 'platformer', 'tower defense', 'dungeon', 'dragon', 'wizard', 'magic',
      'battle', 'fighting', 'racing', 'soccer', 'football', 'basketball',
    ])
  ) {
    code = 'E10+';
  }
  const label =
    code === 'T' ? 'Teen (estimated)' : code === 'E10+' ? 'Everyone 10+ (estimated)' : 'Everyone (estimated)';
  const badgePath = `/wp-content/themes/esrb/assets/images/${code}.svg`;
  return {
    code,
    label,
    age: code === 'T' ? '13+' : code === 'E10+' ? '10+' : undefined,
    badgePath,
    badgeUrl: `/api/esrb/image?src=${encodeURIComponent(badgePath)}`,
    officialBadgeUrl: `https://www.esrb.org${badgePath}`,
    requiresGate: false,
    specialTags: [],
    source: 'esrb',
  };
}

export function resolveGameRating(name: string): GameRatingInfo | undefined {
  return getCachedGameRating(name);
}

export function requestEsrbRating(name: string): void {
  const key = normalizeRatingLookupKey(name);
  if (!key || key.length < 2) return;
  if (ratingsMap.has(key) || unratedSet.has(key) || inFlightKeys.has(key) || pendingKeys.has(key)) {
    return;
  }
  pendingKeys.set(key, name);
  if (cacheLoaded) {
    scheduleBatchFlush();
  } else {
    void initEsrbRatingsCache();
  }
}

export async function fetchSingleEsrbRating(name: string): Promise<GameRatingInfo | null> {
  await initEsrbRatingsCache();
  const key = normalizeRatingLookupKey(name);
  if (!key || key.length < 2) return null;
  if (ratingsMap.has(key)) return ratingsMap.get(key)!;
  if (unratedSet.has(key)) return null;

  try {
    const res = await fetch(`/api/esrb/ratings?title=${encodeURIComponent(name)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { rating?: GameRatingInfo | null; unavailable?: boolean };
    if (data?.unavailable) return null;
    if (data?.rating && data.rating.source === 'esrb' && data.rating.code) {
      ratingsMap.set(key, data.rating);
      persistLiveCache();
      notifyListeners();
      return data.rating;
    }
    unratedSet.add(key);
    persistLiveCache();
    return null;
  } catch {
    return null;
  }
}

export function subscribeToGameRatings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
