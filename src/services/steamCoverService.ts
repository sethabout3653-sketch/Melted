import { normalizeRatingLookupKey, cleanGameTitleForEsrbQuery } from '../utils/esrbRatingCore';

// Real cover art enrichment: for games with no real cover upstream
// (empty / placeholder / generated), look up the actual Steam store
// capsule. Results (including "no match") are cached in localStorage so
// each title is only fetched once. Never invents imagery.
const STORAGE_KEY = 'frosthub_steam_covers_v2';

const cache = new Map<string, string | null>();
const pending = new Map<string, string>();
const inflight = new Set<string>();
const listeners = new Set<() => void>();
let flushTimer: number | null = null;

function loadCache() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { covers?: Record<string, string | null> };
    if (parsed?.covers) {
      for (const [k, v] of Object.entries(parsed.covers)) cache.set(k, v ?? null);
    }
  } catch {}
}
loadCache();

function persistCache() {
  try {
    const entries = Array.from(cache.entries()).slice(-600);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ts: Date.now(), covers: Object.fromEntries(entries) }));
  } catch {}
}

function notify() {
  listeners.forEach((l) => {
    try { l(); } catch {}
  });
}

export function getCachedSteamCover(name: string): string | null {
  const key = normalizeRatingLookupKey(name);
  if (!key) return null;
  return cache.get(key) || null;
}

export function subscribeSteamCovers(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function normalizeForMatch(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function fetchSteamCover(title: string): Promise<string | null> {
  const q = cleanGameTitleForEsrbQuery(title).trim();
  if (!q) return null;
  // Via same-origin proxy: store.steampowered.com sends no CORS headers.
  const res = await fetch(`/api/steam-cover?title=${encodeURIComponent(q)}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;
  const data: any = await res.json().catch(() => null);
  const items: any[] = Array.isArray(data?.items) ? data.items : [];
  if (!items.length) return null;
  const qn = normalizeForMatch(q);
  const stripEdition = (s: string) =>
    s
      .replace(/\b(deluxe|complete|ultimate|definitive|enhanced|remastered|remake|hd|vr|dx|goty|collection|trilogy|anniversary|special|digital|bundle|edition|version)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  // Exact (or edition-stripped exact) match only — never guess with the
  // top search hit, which is often a different game (DLC/spin-off).
  const pick =
    items.find((i) => normalizeForMatch(String(i.name || '')) === qn) ||
    items.find((i) => stripEdition(normalizeForMatch(String(i.name || ''))) === stripEdition(qn));
  const url = pick?.tiny_image || pick?.capsule_image || null;
  return url ? String(url) : null;
}

async function flushBatch() {
  flushTimer = null;
  const batch: Array<[string, string]> = [];
  for (const [key, title] of pending.entries()) {
    pending.delete(key);
    if (cache.has(key) || inflight.has(key)) continue;
    inflight.add(key);
    batch.push([key, title]);
    if (batch.length >= 24) break;
  }
  if (!batch.length) return;
  let changed = false;
  for (let i = 0; i < batch.length; i += 6) {
    const slice = batch.slice(i, i + 6);
    await Promise.all(
      slice.map(async ([key, title]) => {
        try {
          const url = await fetchSteamCover(title);
          cache.set(key, url);
          if (url) changed = true;
        } catch {
          cache.set(key, null);
        } finally {
          inflight.delete(key);
        }
      })
    );
  }
  persistCache();
  if (changed) notify();
  if (pending.size > 0) scheduleFlush();
}

function scheduleFlush() {
  if (flushTimer !== null || typeof window === 'undefined') return;
  flushTimer = window.setTimeout(() => { void flushBatch(); }, 250);
}

export function requestSteamCover(name: string): void {
  const key = normalizeRatingLookupKey(name);
  if (!key || cache.has(key) || inflight.has(key) || pending.has(key)) return;
  pending.set(key, name);
  scheduleFlush();
}
