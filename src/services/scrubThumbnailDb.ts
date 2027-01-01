// Persistent scrubbing thumbnail database powered by Dexie.js (IndexedDB) on the client
// and LMDB (Lightning Memory-Mapped Database) on the server via /api/scrub-thumbnails.
// Compound [mediaKey+bucket] indexing delivers instant sorted frame lookups across reloads
// and replays without touching Firestore quotas or 1MB document limits.

import Dexie, { type Table } from 'dexie';

export type ScrubDrawable = HTMLCanvasElement | ImageBitmap;

export interface ScrubFrameEntry {
  bucket: number;
  time: number;
  drawable: ScrubDrawable;
}

export interface ServerScrubIndex {
  mediaKey: string;
  buckets: number[];
  times: Record<number, number>;
}

const DB_NAME = 'frosted_scrub_thumbs_dexie_v1';
const MAX_MEDIA_ENTRIES = 50;
const MAX_TOTAL_FRAMES = 8000;
const UPLOAD_FLUSH_MS = 4000;
const UPLOAD_BATCH_LIMIT = 20;
const MAX_FRAME_BYTES = 34 * 1024;

interface StoredFrameRecord {
  key: string; // `${mediaKey}|${bucket}`
  mediaKey: string;
  bucket: number;
  time: number;
  blob: Blob;
  updatedAt: number;
}

interface StoredMediaRecord {
  mediaKey: string;
  updatedAt: number;
  count: number;
}

class FrostedScrubDexie extends Dexie {
  frames!: Table<StoredFrameRecord, string>;
  media!: Table<StoredMediaRecord, string>;

  constructor() {
    super(DB_NAME);
    this.version(1).stores({
      frames: 'key, mediaKey, [mediaKey+bucket], updatedAt',
      media: 'mediaKey, updatedAt',
    });
  }
}

let dexieInstance: FrostedScrubDexie | null = null;
const pendingDbWrites = new Map<string, StoredFrameRecord>();
const pendingServerUploads = new Map<string, Map<number, { bucket: number; time: number; blob: Blob }>>();
let dbFlushTimer: number | null = null;
let uploadFlushTimer: number | null = null;
let activeUploadMediaKey: string | null = null;
const serverIndexCache = new Map<string, { data: ServerScrubIndex; expiresAt: number }>();
const inflightServerFrame = new Map<string, Promise<ScrubDrawable | null>>();

function getDb(): FrostedScrubDexie | null {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
  if (dexieInstance) return dexieInstance;
  try {
    dexieInstance = new FrostedScrubDexie();
    return dexieInstance;
  } catch {
    return null;
  }
}

export function makeScrubMediaKey(
  mediaId: string | number,
  isTV: boolean,
  season = 1,
  episode = 1
): string {
  const safeId = String(mediaId || 'unknown')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 48);
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  return `${isTV ? 'tv' : 'movie'}_${safeId || 'item'}_${isTV ? `s${s}e${e}` : 'm'}`.slice(0, 80);
}

/**
 * Consistent bucket step so memory, Dexie (IndexedDB), and LMDB (server) align cleanly:
 * - <= 10 min: 1s per frame
 * - <= 2 hr:   2s per frame
 * - >  2 hr:   3s per frame
 */
export function getScrubBucketStep(durationSec?: number): number {
  if (!durationSec || !Number.isFinite(durationSec) || durationSec <= 0) return 2;
  if (durationSec <= 600) return 1;
  if (durationSec <= 7200) return 2;
  return 3;
}

export function getScrubBucket(timeSec: number, durationSec?: number): number {
  const step = getScrubBucketStep(durationSec);
  return Math.max(0, Math.floor(timeSec / step));
}

async function blobToDrawable(blob: Blob): Promise<ScrubDrawable | null> {
  try {
    if (typeof createImageBitmap === 'function') {
      return await createImageBitmap(blob);
    }
  } catch {}
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || 256;
        c.height = img.naturalHeight || 144;
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c);
      } catch {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function canvasToCompactBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(
        (webp) => {
          if (webp && webp.size > 200 && webp.size <= MAX_FRAME_BYTES) {
            resolve(webp);
            return;
          }
          canvas.toBlob(
            (jpg) => {
              if (jpg && jpg.size > 200 && jpg.size <= MAX_FRAME_BYTES) resolve(jpg);
              else resolve(null);
            },
            'image/jpeg',
            0.58
          );
        },
        'image/webp',
        0.58
      );
    } catch {
      resolve(null);
    }
  });
}

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(typeof reader.result === 'string' ? reader.result : null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    } catch {
      resolve(null);
    }
  });
}

async function pruneDbIfNeeded(db: FrostedScrubDexie): Promise<void> {
  try {
    const allMedia = await db.media.orderBy('updatedAt').toArray();
    let totalFrames = allMedia.reduce((sum, m) => sum + (m.count || 0), 0);
    if (allMedia.length <= MAX_MEDIA_ENTRIES && totalFrames <= MAX_TOTAL_FRAMES) return;

    let mediaCount = allMedia.length;
    await db.transaction('rw', db.media, db.frames, async () => {
      for (const m of allMedia) {
        if (mediaCount <= MAX_MEDIA_ENTRIES && totalFrames <= MAX_TOTAL_FRAMES) break;
        const deleted = await db.frames.where('mediaKey').equals(m.mediaKey).delete();
        await db.media.delete(m.mediaKey);
        totalFrames -= Math.max(m.count || 0, deleted);
        mediaCount -= 1;
      }
    });
  } catch {}
}

async function flushDbWrites(): Promise<void> {
  dbFlushTimer = null;
  if (pendingDbWrites.size === 0) return;
  const batch = Array.from(pendingDbWrites.values());
  pendingDbWrites.clear();

  const db = getDb();
  if (!db) return;

  try {
    const byMedia = new Map<string, number>();
    const now = Date.now();
    for (const rec of batch) {
      byMedia.set(rec.mediaKey, (byMedia.get(rec.mediaKey) || 0) + 1);
    }
    await db.transaction('rw', db.frames, db.media, async () => {
      await db.frames.bulkPut(batch);
      for (const [mediaKey, added] of byMedia) {
        const existing = await db.media.get(mediaKey);
        await db.media.put({
          mediaKey,
          updatedAt: now,
          count: (existing?.count || 0) + added,
        });
      }
    });
    if (Math.random() < 0.12) {
      void pruneDbIfNeeded(db);
    }
  } catch {}
}

async function flushServerUploads(): Promise<void> {
  uploadFlushTimer = null;
  const targetKey =
    (activeUploadMediaKey && pendingServerUploads.has(activeUploadMediaKey) ? activeUploadMediaKey : null) ||
    pendingServerUploads.keys().next().value ||
    null;
  if (!targetKey) return;
  const bucketMap = pendingServerUploads.get(targetKey);
  if (!bucketMap || bucketMap.size === 0) {
    pendingServerUploads.delete(targetKey);
    return;
  }

  const slice = Array.from(bucketMap.values()).slice(0, UPLOAD_BATCH_LIMIT);
  for (const item of slice) bucketMap.delete(item.bucket);
  if (bucketMap.size === 0) pendingServerUploads.delete(targetKey);

  try {
    const encoded: Array<{ bucket: number; time: number; dataUrl: string }> = [];
    for (const item of slice) {
      const dataUrl = await blobToDataUrl(item.blob);
      if (dataUrl) encoded.push({ bucket: item.bucket, time: item.time, dataUrl });
    }
    if (encoded.length === 0) return;
    await fetch(`/api/scrub-thumbnails/${encodeURIComponent(targetKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ frames: encoded }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {}

  if (pendingServerUploads.size > 0 && uploadFlushTimer === null) {
    uploadFlushTimer = window.setTimeout(() => void flushServerUploads(), UPLOAD_FLUSH_MS);
  }
}

export async function loadEpisodeThumbnailsFromDb(
  mediaKey: string,
  limit = 650
): Promise<ScrubFrameEntry[]> {
  const db = getDb();
  if (!db) return [];

  try {
    // Compound index [mediaKey+bucket] returns frames pre-sorted by bucket in one fast pass
    const records = await db.frames
      .where('[mediaKey+bucket]')
      .between([mediaKey, Dexie.minKey], [mediaKey, Dexie.maxKey])
      .limit(limit)
      .toArray();

    if (records.length === 0) return [];
    // Touch updatedAt asynchronously for LRU
    void db.media.update(mediaKey, { updatedAt: Date.now() }).catch(() => {});

    const out: ScrubFrameEntry[] = [];
    const CHUNK = 16;
    for (let i = 0; i < records.length; i += CHUNK) {
      const part = await Promise.all(
        records.slice(i, i + CHUNK).map(async (r) => {
          const drawable = await blobToDrawable(r.blob);
          return drawable ? { bucket: r.bucket, time: r.time, drawable } : null;
        })
      );
      for (const item of part) {
        if (item) out.push(item);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function persistScrubFrameCanvas(
  mediaKey: string,
  bucket: number,
  time: number,
  canvas: HTMLCanvasElement,
  options?: { uploadToServer?: boolean }
): Promise<void> {
  const blob = await canvasToCompactBlob(canvas);
  if (!blob) return;
  const now = Date.now();
  const key = `${mediaKey}|${bucket}`;
  pendingDbWrites.set(key, {
    key,
    mediaKey,
    bucket,
    time: Math.round(time * 10) / 10,
    blob,
    updatedAt: now,
  });

  if (dbFlushTimer === null) {
    dbFlushTimer = window.setTimeout(() => void flushDbWrites(), 500);
  }

  if (options?.uploadToServer !== false) {
    activeUploadMediaKey = mediaKey;
    let bMap = pendingServerUploads.get(mediaKey);
    if (!bMap) {
      bMap = new Map();
      pendingServerUploads.set(mediaKey, bMap);
    }
    bMap.set(bucket, { bucket, time: Math.round(time * 10) / 10, blob });
    if (uploadFlushTimer === null) {
      uploadFlushTimer = window.setTimeout(() => void flushServerUploads(), UPLOAD_FLUSH_MS);
    }
  }
}

export async function fetchServerThumbnailIndex(
  mediaKey: string,
  options?: { forceRefresh?: boolean }
): Promise<ServerScrubIndex | null> {
  const cached = serverIndexCache.get(mediaKey);
  if (!options?.forceRefresh && cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const r = await fetch(`/api/scrub-thumbnails/${encodeURIComponent(mediaKey)}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) return null;
    const data = await r.json();
    const rawFrames: Array<{ b: number; t: number }> = Array.isArray(data?.frames) ? data.frames : [];
    const buckets: number[] = [];
    const times: Record<number, number> = {};
    for (const f of rawFrames) {
      if (typeof f?.b === 'number' && Number.isFinite(f.b) && typeof f?.t === 'number' && Number.isFinite(f.t)) {
        buckets.push(f.b);
        times[f.b] = f.t;
      }
    }
    const index: ServerScrubIndex = { mediaKey, buckets, times };
    serverIndexCache.set(mediaKey, {
      data: index,
      expiresAt: Date.now() + 1000 * 60 * 2,
    });
    return index;
  } catch {
    return null;
  }
}

export async function triggerServerStoryboardGeneration(
  mediaKey: string,
  streamUrl: string,
  durationSec: number,
  headers?: Record<string, string | null>
): Promise<{ status: string; total?: number; existing?: number } | null> {
  if (!streamUrl || !Number.isFinite(durationSec) || durationSec < 20) return null;
  try {
    const r = await fetch(`/api/scrub-thumbnails/${encodeURIComponent(mediaKey)}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ streamUrl, duration: Math.round(durationSec), headers: headers || {} }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export async function fetchServerThumbnailFrame(
  mediaKey: string,
  bucket: number,
  time: number
): Promise<ScrubDrawable | null> {
  const k = `${mediaKey}|${bucket}`;
  const existing = inflightServerFrame.get(k);
  if (existing) return existing;

  const task = (async () => {
    try {
      const r = await fetch(`/api/scrub-thumbnails/${encodeURIComponent(mediaKey)}/${bucket}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!r.ok) return null;
      const blob = await r.blob();
      if (!blob || blob.size < 200) return null;
      const drawable = await blobToDrawable(blob);
      if (!drawable) return null;
      // Save fetched LMDB frame into Dexie so every subsequent visit is 0ms local!
      pendingDbWrites.set(k, {
        key: k,
        mediaKey,
        bucket,
        time: Math.round(time * 10) / 10,
        blob,
        updatedAt: Date.now(),
      });
      if (dbFlushTimer === null) {
        dbFlushTimer = window.setTimeout(() => void flushDbWrites(), 500);
      }
      return drawable;
    } catch {
      return null;
    } finally {
      inflightServerFrame.delete(k);
    }
  })();

  inflightServerFrame.set(k, task);
  return task;
}

export function flushScrubThumbnailQueues(): void {
  if (dbFlushTimer !== null) {
    window.clearTimeout(dbFlushTimer);
    void flushDbWrites();
  }
  if (uploadFlushTimer !== null) {
    window.clearTimeout(uploadFlushTimer);
    void flushServerUploads();
  }
}
