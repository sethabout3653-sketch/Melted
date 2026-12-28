export type OSFileSource = 'upload' | 'download' | 'system';

export interface OSFileEntry {
  id: string;
  name: string;
  kind: 'file' | 'folder';
  parentId: string;
  size: number;
  mimeType: string;
  createdAt: number;
  updatedAt: number;
  source?: OSFileSource;
  starred?: boolean;
  system?: boolean;
  blob?: Blob;
}

export interface DownloadCaptureNotice {
  id: string;
  entryId: string;
  filename: string;
  size: number;
  folderId: string;
  folderName: string;
  timestamp: number;
}

export const SYSTEM_FOLDER_IDS = {
  ROOT: 'root',
  DESKTOP: 'folder-desktop',
  DOWNLOADS: 'folder-downloads',
  DOCUMENTS: 'folder-documents',
  PICTURES: 'folder-pictures',
  MUSIC: 'folder-music',
  UPLOADS: 'folder-uploads',
} as const;

const DB_NAME = 'frosted_os_files_v1';
const DB_VERSION = 1;
const STORE_NAME = 'entries';

const SEED_FOLDERS: Array<Omit<OSFileEntry, 'blob'>> = [
  {
    id: SYSTEM_FOLDER_IDS.DESKTOP,
    name: 'Desktop',
    kind: 'folder',
    parentId: SYSTEM_FOLDER_IDS.ROOT,
    size: 0,
    mimeType: 'inode/directory',
    createdAt: 6,
    updatedAt: 6,
    source: 'system',
    system: true,
  },
  {
    id: SYSTEM_FOLDER_IDS.DOWNLOADS,
    name: 'Downloads',
    kind: 'folder',
    parentId: SYSTEM_FOLDER_IDS.ROOT,
    size: 0,
    mimeType: 'inode/directory',
    createdAt: 1,
    updatedAt: 1,
    source: 'system',
    system: true,
  },
  {
    id: SYSTEM_FOLDER_IDS.DOCUMENTS,
    name: 'Documents',
    kind: 'folder',
    parentId: SYSTEM_FOLDER_IDS.ROOT,
    size: 0,
    mimeType: 'inode/directory',
    createdAt: 2,
    updatedAt: 2,
    source: 'system',
    system: true,
  },
  {
    id: SYSTEM_FOLDER_IDS.PICTURES,
    name: 'Pictures',
    kind: 'folder',
    parentId: SYSTEM_FOLDER_IDS.ROOT,
    size: 0,
    mimeType: 'inode/directory',
    createdAt: 3,
    updatedAt: 3,
    source: 'system',
    system: true,
  },
  {
    id: SYSTEM_FOLDER_IDS.MUSIC,
    name: 'Music',
    kind: 'folder',
    parentId: SYSTEM_FOLDER_IDS.ROOT,
    size: 0,
    mimeType: 'inode/directory',
    createdAt: 4,
    updatedAt: 4,
    source: 'system',
    system: true,
  },
  {
    id: SYSTEM_FOLDER_IDS.UPLOADS,
    name: 'Uploads',
    kind: 'folder',
    parentId: SYSTEM_FOLDER_IDS.ROOT,
    size: 0,
    mimeType: 'inode/directory',
    createdAt: 5,
    updatedAt: 5,
    source: 'system',
    system: true,
  },
];

let dbPromise: Promise<IDBDatabase> | null = null;
const fsListeners = new Set<() => void>();
const downloadListeners = new Set<(notice: DownloadCaptureNotice) => void>();
let interceptorInstalled = false;

function emitFsChange() {
  for (const fn of fsListeners) {
    try {
      fn();
    } catch {}
  }
}

function emitDownloadCaptured(notice: DownloadCaptureNotice) {
  for (const fn of downloadListeners) {
    try {
      fn(notice);
    } catch {}
  }
}

export function subscribeFileSystem(listener: () => void): () => void {
  fsListeners.add(listener);
  return () => {
    fsListeners.delete(listener);
  };
}

export function subscribeDownloads(listener: (notice: DownloadCaptureNotice) => void): () => void {
  downloadListeners.add(listener);
  return () => {
    downloadListeners.delete(listener);
  };
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val < 10 && idx > 0 ? val.toFixed(1) : Math.round(val)} ${units[idx]}`;
}

function sanitizeFilename(name: string): string {
  const cleaned = String(name || 'file')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .trim();
  return cleaned || 'file';
}

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('parentId', 'parentId', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      void ensureSeedFolders(db).then(() => resolve(db)).catch(() => resolve(db));
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open file store'));
    };
  });
  return dbPromise;
}

async function ensureSeedFolders(db: IDBDatabase): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const seedIds = new Set(SEED_FOLDERS.map((f) => f.id));
      for (const folder of SEED_FOLDERS) {
        const check = store.get(folder.id);
        check.onsuccess = () => {
          if (!check.result) {
            store.put(folder);
          }
        };
      }
      // Remove stale seeded system files (e.g. old "Welcome" demo notes) that
      // previous versions wrote into the file store. Only the system folders
      // above are legitimate system entries.
      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const all = (allReq.result || []) as OSFileEntry[];
        for (const entry of all) {
          if (entry.system && !seedIds.has(entry.id)) {
            store.delete(entry.id);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// Names of demo/welcome files older builds seeded onto the desktop. Users
// could never delete these because they were flagged as system entries, so
// they kept showing up whenever the desktop refreshed. Any such entries are
// purged from the Desktop folder.
const LEGACY_WELCOME_SEED_RE =
  /^(welcome(\s+to\s+(melted|frosted))?|read\s?me|getting\s+started|start\s+here)(\s*\(\d+\))?\.(txt|md|html?)$/i;

function isLegacyDesktopWelcomeSeed(entry: OSFileEntry): boolean {
  if (entry.parentId !== SYSTEM_FOLDER_IDS.DESKTOP) return false;
  if (entry.kind !== 'file') return false;
  if (entry.system) return true;
  return LEGACY_WELCOME_SEED_RE.test(entry.name.trim());
}

/** Deletes old welcome/demo files that older builds injected into the Desktop folder. */
export async function cleanupLegacyDesktopWelcomeSeeds(): Promise<number> {
  let removed = 0;
  try {
    const all = await listAllEntries();
    const stale = all.filter(isLegacyDesktopWelcomeSeed);
    if (!stale.length) return 0;
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const entry of stale) {
        store.delete(entry.id);
        removed += 1;
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Cleanup failed'));
    });
    emitFsChange();
  } catch {
    return 0;
  }
  return removed;
}

function withStore<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
      })
  );
}

export async function listAllEntries(): Promise<OSFileEntry[]> {
  try {
    const entries = await withStore<OSFileEntry[]>('readonly', (s) => s.getAll());
    return Array.isArray(entries) ? entries : [];
  } catch {
    return [];
  }
}

export async function getEntry(id: string): Promise<OSFileEntry | undefined> {
  try {
    return await withStore<OSFileEntry | undefined>('readonly', (s) => s.get(id));
  } catch {
    return undefined;
  }
}

function inferFolderForMime(mimeType: string, filename: string, fallback: string): string {
  if (fallback && fallback !== SYSTEM_FOLDER_IDS.ROOT) return fallback;
  const mt = (mimeType || '').toLowerCase();
  const ext = (filename || '').toLowerCase();
  if (mt.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/.test(ext)) {
    return SYSTEM_FOLDER_IDS.PICTURES;
  }
  if (mt.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac|opus)$/.test(ext)) {
    return SYSTEM_FOLDER_IDS.MUSIC;
  }
  if (/\.(pdf|docx?|txt|md|csv|json|xlsx?|pptx?)$/.test(ext)) {
    return SYSTEM_FOLDER_IDS.DOCUMENTS;
  }
  return fallback;
}

function deduplicateName(name: string, existingNames: Set<string>): string {
  const safe = sanitizeFilename(name);
  if (!existingNames.has(safe.toLowerCase())) return safe;
  const dot = safe.lastIndexOf('.');
  const base = dot > 0 ? safe.slice(0, dot) : safe;
  const ext = dot > 0 ? safe.slice(dot) : '';
  let n = 2;
  while (existingNames.has(`${base} (${n})${ext}`.toLowerCase())) {
    n += 1;
  }
  return `${base} (${n})${ext}`;
}

export async function createFolder(
  name: string,
  parentId: string = SYSTEM_FOLDER_IDS.ROOT
): Promise<OSFileEntry> {
  const all = await listAllEntries();
  const siblings = new Set(
    all.filter((e) => e.parentId === parentId).map((e) => e.name.toLowerCase())
  );
  const now = Date.now();
  const entry: OSFileEntry = {
    id: makeId('dir'),
    name: deduplicateName(name || 'New Folder', siblings),
    kind: 'folder',
    parentId,
    size: 0,
    mimeType: 'inode/directory',
    createdAt: now,
    updatedAt: now,
    source: 'upload',
  };
  await withStore('readwrite', (s) => s.put(entry));
  emitFsChange();
  return entry;
}

export async function saveBlobToExplorer(
  blob: Blob,
  filename: string,
  targetParentId: string = SYSTEM_FOLDER_IDS.DOWNLOADS,
  source: OSFileSource = 'download'
): Promise<OSFileEntry> {
  const all = await listAllEntries();
  const siblings = new Set(
    all.filter((e) => e.parentId === targetParentId).map((e) => e.name.toLowerCase())
  );
  const safeName = deduplicateName(filename, siblings);
  const now = Date.now();
  const entry: OSFileEntry = {
    id: makeId(source === 'download' ? 'dl' : 'file'),
    name: safeName,
    kind: 'file',
    parentId: targetParentId,
    size: blob.size,
    mimeType: blob.type || guessMimeFromName(safeName),
    createdAt: now,
    updatedAt: now,
    source,
    blob,
  };
  await withStore('readwrite', (s) => s.put(entry));
  emitFsChange();

  if (source === 'download') {
    const folder = all.find((e) => e.id === targetParentId);
    emitDownloadCaptured({
      id: makeId('notice'),
      entryId: entry.id,
      filename: entry.name,
      size: entry.size,
      folderId: targetParentId,
      folderName: folder?.name || 'Downloads',
      timestamp: now,
    });
  }

  return entry;
}

export async function uploadFilesToExplorer(
  files: FileList | File[],
  targetParentId: string = SYSTEM_FOLDER_IDS.UPLOADS,
  autoSortByType = false
): Promise<OSFileEntry[]> {
  const list = Array.from(files);
  const created: OSFileEntry[] = [];
  for (const file of list) {
    const dest = autoSortByType
      ? inferFolderForMime(file.type, file.name, targetParentId)
      : targetParentId;
    const entry = await saveBlobToExplorer(file, file.name, dest, 'upload');
    created.push(entry);
  }
  return created;
}

export async function createTextFile(
  filename: string,
  content: string,
  parentId: string = SYSTEM_FOLDER_IDS.DOCUMENTS
): Promise<OSFileEntry> {
  const finalName = /\.[a-z0-9]+$/i.test(filename.trim())
    ? filename.trim()
    : `${filename.trim() || 'Untitled'}.txt`;
  const mimeType = guessMimeFromName(finalName);
  const blob = new Blob([content], { type: mimeType });
  return saveBlobToExplorer(blob, finalName, parentId, 'upload');
}

export async function updateTextFile(
  id: string,
  content: string,
  newName?: string
): Promise<OSFileEntry | null> {
  const entry = await getEntry(id);
  if (!entry || entry.system || entry.kind !== 'file') return null;
  const finalName = newName ? sanitizeFilename(newName) : entry.name;
  const mimeType = guessMimeFromName(finalName);
  const blob = new Blob([content], { type: mimeType });
  const updated: OSFileEntry = {
    ...entry,
    name: finalName,
    size: blob.size,
    mimeType,
    updatedAt: Date.now(),
    blob,
  };
  await withStore('readwrite', (s) => s.put(updated));
  emitFsChange();
  return updated;
}

export async function renameEntry(id: string, newName: string): Promise<void> {
  const entry = await getEntry(id);
  if (!entry || entry.system) return;
  const cleaned = sanitizeFilename(newName);
  if (!cleaned || cleaned === entry.name) return;
  const updated: OSFileEntry = {
    ...entry,
    name: cleaned,
    updatedAt: Date.now(),
  };
  await withStore('readwrite', (s) => s.put(updated));
  emitFsChange();
}

export async function moveEntry(id: string, targetParentId: string): Promise<void> {
  const entry = await getEntry(id);
  if (!entry || entry.system) return;
  if (entry.id === targetParentId) return;
  const updated: OSFileEntry = {
    ...entry,
    parentId: targetParentId,
    updatedAt: Date.now(),
  };
  await withStore('readwrite', (s) => s.put(updated));
  emitFsChange();
}

export async function toggleStarEntry(id: string): Promise<void> {
  const entry = await getEntry(id);
  if (!entry || entry.system) return;
  const updated: OSFileEntry = {
    ...entry,
    starred: !entry.starred,
    updatedAt: Date.now(),
  };
  await withStore('readwrite', (s) => s.put(updated));
  emitFsChange();
}

export async function deleteEntries(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const all = await listAllEntries();
  const byId = new Map(all.map((e) => [e.id, e]));
  const toRemove = new Set<string>();

  const collect = (id: string) => {
    const entry = byId.get(id);
    if (!entry || entry.system || toRemove.has(id)) return;
    toRemove.add(id);
    if (entry.kind === 'folder') {
      for (const child of all) {
        if (child.parentId === id) collect(child.id);
      }
    }
  };

  for (const id of ids) collect(id);
  if (toRemove.size === 0) return;

  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const id of toRemove) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Delete failed'));
  });
  emitFsChange();
}

/**
 * Triggers a native browser download (Windows Explorer / ChromeOS Files)
 * flagged so the OS download interceptor does NOT re-capture it back into Explorer.
 */
export function exportBlobToDevice(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizeFilename(filename);
  a.dataset.frostedExport = '1';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function exportEntryToDevice(entry: OSFileEntry): void {
  if (entry.kind !== 'file' || !entry.blob) return;
  exportBlobToDevice(entry.blob, entry.name);
}

function deriveFilenameFromUrl(url: string, fallback?: string): string {
  if (fallback && fallback.trim()) return sanitizeFilename(fallback.trim());
  try {
    const parsed = new URL(url, window.location.origin);
    const paramName = parsed.searchParams.get('filename') || parsed.searchParams.get('name');
    if (paramName) return sanitizeFilename(paramName);
    const seg = parsed.pathname.split('/').filter(Boolean).pop();
    if (seg) return sanitizeFilename(decodeURIComponent(seg));
  } catch {}
  return 'download';
}

function guessMimeFromName(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.md')) return 'text/markdown';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.txt') || lower.endsWith('.log')) return 'text/plain';
  if (lower.endsWith('.html')) return 'text/html';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'text/javascript';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'text/plain';
  if (lower.endsWith('.css')) return 'text/css';
  if (lower.endsWith('.zip')) return 'application/zip';
  return 'application/octet-stream';
}

/**
 * Fetches a URL (or data:/blob: URI) and saves it into the Frosted File Explorer's Downloads folder.
 * Optionally also triggers the native OS browser download (Windows/ChromeOS) afterwards.
 */
export async function captureDownloadFromUrl(
  url: string,
  filename?: string,
  options?: { alsoSaveToDevice?: boolean; targetFolder?: string }
): Promise<OSFileEntry> {
  const finalName = deriveFilenameFromUrl(url, filename);
  const folder = options?.targetFolder || SYSTEM_FOLDER_IDS.DOWNLOADS;

  let blob: Blob;
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    const resp = await fetch(url);
    blob = await resp.blob();
  } else {
    // Try direct fetch first for same-origin URLs, otherwise route via /api/download proxy
    const isSameOrigin = (() => {
      try {
        return new URL(url, window.location.origin).origin === window.location.origin;
      } catch {
        return false;
      }
    })();

    let resp: Response;
    if (isSameOrigin) {
      resp = await fetch(url);
    } else {
      const proxyUrl = `/api/download?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(finalName)}`;
      resp = await fetch(proxyUrl);
      if (!resp.ok) {
        resp = await fetch(url);
      }
    }
    if (!resp.ok) {
      throw new Error(`Download failed (${resp.status})`);
    }
    blob = await resp.blob();
  }

  const typedBlob =
    blob.type && blob.type !== 'application/octet-stream'
      ? blob
      : new Blob([blob], { type: guessMimeFromName(finalName) });

  const entry = await saveBlobToExplorer(typedBlob, finalName, folder, 'download');

  if (options?.alsoSaveToDevice !== false) {
    exportBlobToDevice(typedBlob, entry.name);
  }

  return entry;
}

/**
 * Global click interceptor so ANY <a download> triggered inside the app
 * is automatically saved inside the OS File Explorer Downloads folder too!
 */
export function installGlobalDownloadInterceptor(): () => void {
  if (interceptorInstalled || typeof document === 'undefined') {
    return () => {};
  }
  interceptorInstalled = true;

  const handler = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    const anchor = target?.closest?.('a[download]') as HTMLAnchorElement | null;
    if (!anchor) return;
    if (anchor.dataset.frostedExport === '1') return;
    const href = anchor.getAttribute('href');
    if (!href) return;

    const rawName = anchor.getAttribute('download') || '';
    const resolvedHref = anchor.href || href;

    // Intercept and save into Frosted File Explorer first, then trigger native device save
    e.preventDefault();
    void captureDownloadFromUrl(resolvedHref, rawName || undefined, {
      alsoSaveToDevice: true,
      targetFolder: SYSTEM_FOLDER_IDS.DOWNLOADS,
    }).catch(() => {
      // Fallback to native download if capturing bytes failed (e.g., strict CORS external link)
      const fallback = document.createElement('a');
      fallback.href = resolvedHref;
      fallback.download = rawName || 'download';
      fallback.dataset.frostedExport = '1';
      document.body.appendChild(fallback);
      fallback.click();
      document.body.removeChild(fallback);
    });
  };

  document.addEventListener('click', handler, true);
  return () => {
    document.removeEventListener('click', handler, true);
    interceptorInstalled = false;
  };
}
