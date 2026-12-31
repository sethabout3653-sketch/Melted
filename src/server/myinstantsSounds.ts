import type { Express, Request, Response } from 'express';
import { MyinstantsScraper, parseListingHtml, scrapeListing } from 'myinstants-scraper';

type SoundKey = 'startup' | 'notification';

interface SoundSpec {
  query: string;
  preferredTitle: string;
  instantPageUrl?: string;
  fallbackPath: string;
}

const SOUND_SPECS: Record<SoundKey, SoundSpec> = {
  startup: {
    query: 'macos startup sound',
    preferredTitle: 'macos startup sound',
    instantPageUrl: 'https://www.myinstants.com/en/instant/macos-startup-sound-46622/',
    fallbackPath: '/media/sounds/macos-startup-sound.mp3',
  },
  notification: {
    query: 'windows 10 notification',
    preferredTitle: 'windows 10 notification',
    fallbackPath: '/media/sounds/windows-10-notification.mp3',
  },
};

const SOUNDBOARD_CATEGORIES: Readonly<Record<string, string>> = {
  trending: 'https://www.myinstants.com/en/index/us/',
  best: 'https://www.myinstants.com/en/best_of_all_time/us/',
  recent: 'https://www.myinstants.com/en/recent/',
  memes: 'https://www.myinstants.com/en/categories/memes/',
  'sound-effects': 'https://www.myinstants.com/en/categories/sound%20effects/',
  games: 'https://www.myinstants.com/en/categories/games/',
  movies: 'https://www.myinstants.com/en/categories/movies/',
  music: 'https://www.myinstants.com/en/categories/music/',
  reactions: 'https://www.myinstants.com/en/categories/reactions/',
  anime: 'https://www.myinstants.com/en/categories/anime%20%26%20manga/',
  tiktok: 'https://www.myinstants.com/en/categories/tiktok%20trends/',
  viral: 'https://www.myinstants.com/en/categories/viral/',
  sports: 'https://www.myinstants.com/en/categories/sports/',
  pranks: 'https://www.myinstants.com/en/categories/pranks/',
  television: 'https://www.myinstants.com/en/categories/television/',
  politics: 'https://www.myinstants.com/en/categories/politics/',
  whatsapp: 'https://www.myinstants.com/en/categories/whatsapp%20audios/',
};

const ALLOWED_HOSTS = new Set(['www.myinstants.com', 'myinstants.com']);
const ALLOWED_AUDIO_PATH_RE = /^\/media\/sounds\/[^/?#\\\x00-\x1f\x7f]+\.(?:mp3|wav|ogg)$/i;
const SAFE_HEX_COLOR_RE = /^#?[0-9a-fA-F]{6}$/;
const BAD_VARIANT_RE = /\b(distort(?:ed)?|earrape|bass|boost(?:ed)?|remix|loud|scream|parody|meme|slowed|reverb|reversed|8bit|short|glitch|corrupt|server|media\s*center|xp|vista|98|95)\b/i;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const BROWSE_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_BROWSE_CACHE_ENTRIES = 300;
const MAX_AUDIO_CACHE_ENTRIES = 320;
const MAX_AUDIO_CACHE_BYTES = 192 * 1024 * 1024; // 192 MB total LRU budget
const MAX_SYSTEM_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB cap for startup/notification
const MAX_SOUNDBOARD_AUDIO_BYTES = 8 * 1024 * 1024; // 8 MB cap per soundboard clip
const MAX_SOUNDBOARD_PAGE = 500;
const MAX_QUERY_LEN = 80;

interface CachedSound {
  buffer: Buffer;
  contentType: string;
  title: string;
  sourceUrl: string;
  fetchedAt: number;
}

export interface SoundboardItem {
  id: string;
  title: string;
  audioPath: string;
  playUrl: string;
  color: string;
}

interface SoundboardBrowseResponse {
  items: SoundboardItem[];
  page: number;
  hasMore: boolean;
  category: string;
  query: string;
}

interface CachedBrowseEntry {
  data: SoundboardBrowseResponse;
  fetchedAt: number;
}

interface CachedClipEntry {
  buffer: Buffer;
  contentType: string;
  fetchedAt: number;
}

const soundCache = new Map<SoundKey, CachedSound>();
const inflightMap = new Map<SoundKey, Promise<CachedSound>>();

const browseCache = new Map<string, CachedBrowseEntry>();
const staleBrowseCache = new Map<string, SoundboardBrowseResponse>();
const browseInflight = new Map<string, Promise<SoundboardBrowseResponse>>();

const clipCache = new Map<string, CachedClipEntry>();
let clipCacheBytes = 0;
const clipInflight = new Map<string, Promise<CachedClipEntry>>();

const soundboardScraper = new MyinstantsScraper({
  delayMs: 0,
  userAgent: 'FrostedSoundboard/1.0',
});

function isSoundKey(value: string): value is SoundKey {
  return Object.prototype.hasOwnProperty.call(SOUND_SPECS, value);
}

function isAllowedCategory(value: string): boolean {
  return Object.prototype.hasOwnProperty.call(SOUNDBOARD_CATEGORIES, value);
}

function validateAudioPath(rawPath: string): string | null {
  if (!rawPath || typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/media/sounds/')) return null;
  if (trimmed.includes('\\') || trimmed.includes('?') || trimmed.includes('#') || trimmed.includes('\0')) {
    return null;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return null;
  }
  if (decoded.includes('..') || decoded.includes('\\') || decoded.includes('\0')) {
    return null;
  }

  try {
    const parsed = new URL(trimmed, 'https://www.myinstants.com');
    if (parsed.origin !== 'https://www.myinstants.com') return null;
    if (parsed.search || parsed.hash) return null;
    const normalizedPath = parsed.pathname;
    let decodedNorm: string;
    try {
      decodedNorm = decodeURIComponent(normalizedPath);
    } catch {
      return null;
    }
    if (decodedNorm.includes('..') || !ALLOWED_AUDIO_PATH_RE.test(decodedNorm)) {
      return null;
    }
    return normalizedPath;
  } catch {
    return null;
  }
}

function validateMyinstantsAudioUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    if (parsed.search || parsed.hash) return null;
    const safePath = validateAudioPath(parsed.pathname);
    if (!safePath) return null;
    return `https://www.myinstants.com${safePath}`;
  } catch {
    return null;
  }
}

function normalizeColor(rawColor: string | null | undefined): string {
  const cleaned = String(rawColor || '').trim();
  if (SAFE_HEX_COLOR_RE.test(cleaned)) {
    return cleaned.startsWith('#') ? cleaned.toUpperCase() : `#${cleaned.toUpperCase()}`;
  }
  return '#3B82F6';
}

function sanitizeDownloadFilename(audioPath: string, titleHint?: string): string {
  const baseFromPath = audioPath.split('/').pop() || 'sound.mp3';
  const extMatch = baseFromPath.match(/\.(mp3|wav|ogg)$/i);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.mp3';
  const rawName = (titleHint || baseFromPath.replace(/\.(mp3|wav|ogg)$/i, ''))
    .toLowerCase()
    .replace(/[^a-z0-9\-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${rawName || 'sound'}${ext}`;
}

function inferAudioMime(urlPath: string, headerType: string | null): string | null {
  const lowerHeader = (headerType || '').toLowerCase().split(';')[0].trim();
  if (lowerHeader.startsWith('audio/')) return lowerHeader;
  if (lowerHeader && lowerHeader !== 'application/octet-stream') return null;
  const lowerPath = urlPath.toLowerCase();
  if (lowerPath.endsWith('.wav')) return 'audio/wav';
  if (lowerPath.endsWith('.ogg')) return 'audio/ogg';
  if (lowerPath.endsWith('.mp3')) return 'audio/mpeg';
  return null;
}

function pickBestInstant(
  results: Array<{ title?: string; audioUrl?: string }>,
  preferredTitle: string
): { title: string; audioUrl: string } | null {
  const candidates: Array<{ title: string; audioUrl: string; score: number }> = [];

  for (const item of results) {
    const rawTitle = String(item?.title || '').trim();
    const safeUrl = validateMyinstantsAudioUrl(String(item?.audioUrl || ''));
    if (!rawTitle || !safeUrl) continue;

    const lower = rawTitle.toLowerCase();
    let score = 0;

    if (lower === preferredTitle) {
      score += 100;
    } else if (lower.startsWith(preferredTitle)) {
      score += 60;
    } else if (lower.includes(preferredTitle)) {
      score += 40;
    } else {
      const words = preferredTitle.split(/\s+/);
      const matched = words.filter((w) => lower.includes(w)).length;
      score += matched * 10;
    }

    if (BAD_VARIANT_RE.test(lower)) {
      score -= 80;
    }
    if (lower.includes('sound effect') || lower.includes('audio')) {
      score -= 10;
    }

    candidates.push({ title: rawTitle, audioUrl: safeUrl, score });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] ? { title: candidates[0].title, audioUrl: candidates[0].audioUrl } : null;
}

async function fetchValidatedAudioOnce(
  url: string,
  maxBytes: number,
  timeoutMs = 10000
): Promise<{ buffer: Buffer; contentType: string }> {
  let currentUrl = validateMyinstantsAudioUrl(url);
  if (!currentUrl) {
    throw new Error('Blocked non-allowlisted audio URL');
  }

  let response: globalThis.Response | null = null;
  for (let hop = 0; hop < 3; hop++) {
    response = await fetch(currentUrl, {
      redirect: 'manual',
      headers: {
        'User-Agent': 'FrostedSoundboard/1.0',
        Accept: 'audio/mpeg, audio/*;q=0.9',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) throw new Error('Unexpected redirect without location');
      let resolved: string;
      try {
        resolved = new URL(loc, currentUrl).toString();
      } catch {
        throw new Error('Invalid redirect location');
      }
      const nextSafe = validateMyinstantsAudioUrl(resolved);
      if (!nextSafe) throw new Error('Blocked non-allowlisted audio redirect');
      currentUrl = nextSafe;
      continue;
    }
    break;
  }

  if (!response) {
    throw new Error('No upstream response');
  }
  if (!response.ok) {
    const err = new Error(`Audio download failed with status ${response.status}`) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  const contentType = inferAudioMime(new URL(currentUrl).pathname, response.headers.get('content-type'));
  if (!contentType) {
    throw new Error('Upstream response is not audio');
  }

  const contentLength = Number(response.headers.get('content-length') || '0');
  if (contentLength > maxBytes) {
    throw new Error('Audio file exceeds maximum allowed size');
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > maxBytes) {
    throw new Error('Invalid audio payload size');
  }

  return {
    buffer: Buffer.from(arrayBuffer),
    contentType,
  };
}

async function fetchValidatedAudio(
  url: string,
  maxBytes: number,
  timeoutMs = 10000
): Promise<{ buffer: Buffer; contentType: string }> {
  try {
    return await fetchValidatedAudioOnce(url, maxBytes, timeoutMs);
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 404 || status === 400 || status === 403) throw err;
    return await fetchValidatedAudioOnce(url, maxBytes, timeoutMs);
  }
}

async function resolveAndCacheSound(key: SoundKey): Promise<CachedSound> {
  const cached = soundCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }

  const existing = inflightMap.get(key);
  if (existing) return existing;

  const spec = SOUND_SPECS[key];
  const task = (async (): Promise<CachedSound> => {
    let targetTitle = spec.preferredTitle;
    let targetUrl = `https://www.myinstants.com${spec.fallbackPath}`;

    try {
      let resolved = false;
      if (spec.instantPageUrl) {
        try {
          const scraper = new MyinstantsScraper();
          const html = await scraper.fetchPage(spec.instantPageUrl, 1);
          const match = html.match(/\/media\/sounds\/[^"'\s)>]+\.(?:mp3|wav|ogg)/i);
          if (match?.[0] && ALLOWED_AUDIO_PATH_RE.test(match[0])) {
            targetUrl = `https://www.myinstants.com${match[0]}`;
            resolved = true;
          }
        } catch {
          // Fall through to listing search
        }
      }
      if (!resolved) {
        const searchUrl = `https://www.myinstants.com/en/search/?name=${encodeURIComponent(spec.query)}`;
        const results = await scrapeListing(searchUrl, { maxPages: 1 });
        const best = pickBestInstant(results, spec.preferredTitle);
        if (best) {
          targetTitle = best.title;
          targetUrl = best.audioUrl;
        }
      }
    } catch {
      // Fall back to the verified MyInstants path for this allowlisted sound
    }

    const { buffer, contentType } = await fetchValidatedAudio(targetUrl, MAX_SYSTEM_AUDIO_BYTES, 8000);
    const entry: CachedSound = {
      buffer,
      contentType,
      title: targetTitle,
      sourceUrl: targetUrl,
      fetchedAt: Date.now(),
    };
    soundCache.set(key, entry);
    return entry;
  })().finally(() => {
    inflightMap.delete(key);
  });

  inflightMap.set(key, task);
  return task;
}

function setBrowseCache(key: string, data: SoundboardBrowseResponse): void {
  if (browseCache.has(key)) {
    browseCache.delete(key);
  }
  browseCache.set(key, { data, fetchedAt: Date.now() });
  if (data.items.length > 0) {
    staleBrowseCache.set(key, data);
    while (staleBrowseCache.size > MAX_BROWSE_CACHE_ENTRIES) {
      const oldestKey = staleBrowseCache.keys().next().value;
      if (oldestKey === undefined) break;
      staleBrowseCache.delete(oldestKey);
    }
  }
  while (browseCache.size > MAX_BROWSE_CACHE_ENTRIES) {
    const oldestKey = browseCache.keys().next().value;
    if (oldestKey === undefined) break;
    browseCache.delete(oldestKey);
  }
}

function setClipCache(key: string, entry: CachedClipEntry): void {
  const existing = clipCache.get(key);
  if (existing) {
    clipCacheBytes -= existing.buffer.byteLength;
    clipCache.delete(key);
  }
  clipCache.set(key, entry);
  clipCacheBytes += entry.buffer.byteLength;

  while (clipCache.size > MAX_AUDIO_CACHE_ENTRIES || clipCacheBytes > MAX_AUDIO_CACHE_BYTES) {
    const oldestKey = clipCache.keys().next().value;
    if (oldestKey === undefined) break;
    const removed = clipCache.get(oldestKey);
    if (removed) clipCacheBytes -= removed.buffer.byteLength;
    clipCache.delete(oldestKey);
  }
}

async function resolveAndCacheClip(safeAudioPath: string): Promise<CachedClipEntry> {
  const cached = clipCache.get(safeAudioPath);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    // Refresh LRU order
    clipCache.delete(safeAudioPath);
    clipCache.set(safeAudioPath, cached);
    return cached;
  }

  const inflight = clipInflight.get(safeAudioPath);
  if (inflight) return inflight;

  const targetUrl = `https://www.myinstants.com${safeAudioPath}`;
  const task = (async (): Promise<CachedClipEntry> => {
    const { buffer, contentType } = await fetchValidatedAudio(targetUrl, MAX_SOUNDBOARD_AUDIO_BYTES, 12000);
    const entry: CachedClipEntry = {
      buffer,
      contentType,
      fetchedAt: Date.now(),
    };
    setClipCache(safeAudioPath, entry);
    return entry;
  })().finally(() => {
    clipInflight.delete(safeAudioPath);
  });

  clipInflight.set(safeAudioPath, task);
  return task;
}

const warmingClipsQueue = new Set<string>();

function warmBrowseClips(items: SoundboardItem[], maxCount = 36): void {
  const targets = items
    .slice(0, maxCount)
    .map((item) => item.audioPath)
    .filter((p) => {
      if (!p || warmingClipsQueue.has(p)) return false;
      const existing = clipCache.get(p);
      return !(existing && Date.now() - existing.fetchedAt < CACHE_TTL_MS);
    });
  if (targets.length === 0) return;

  targets.forEach((p) => warmingClipsQueue.add(p));
  let cursor = 0;
  const workerCount = Math.min(8, targets.length);
  for (let i = 0; i < workerCount; i++) {
    void (async () => {
      while (cursor < targets.length) {
        const idx = cursor++;
        const audioPath = targets[idx];
        try {
          await resolveAndCacheClip(audioPath);
        } catch {
          // Non-fatal background pre-warm failure
        } finally {
          warmingClipsQueue.delete(audioPath);
        }
      }
    })();
  }
}

async function fetchSoundboardPage(
  category: string,
  query: string,
  page: number
): Promise<SoundboardBrowseResponse> {
  const cacheKey = `${category}::${query.toLowerCase()}::${page}`;
  const cached = browseCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < BROWSE_CACHE_TTL_MS) {
    browseCache.delete(cacheKey);
    browseCache.set(cacheKey, cached);
    warmBrowseClips(cached.data.items);
    return cached.data;
  }

  const existing = browseInflight.get(cacheKey);
  if (existing) return existing;

  const task = (async (): Promise<SoundboardBrowseResponse> => {
    const baseUrl = query
      ? `https://www.myinstants.com/en/search/?name=${encodeURIComponent(query)}`
      : SOUNDBOARD_CATEGORIES[category] || SOUNDBOARD_CATEGORIES.trending;

    let html = '';
    let fetchError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        html = await soundboardScraper.fetchPage(baseUrl, page);
        fetchError = null;
        break;
      } catch (err: unknown) {
        fetchError = err;
        const msg = err instanceof Error ? err.message : '';
        if (/\b404\b/.test(msg)) {
          const emptyResult: SoundboardBrowseResponse = {
            items: [],
            page,
            hasMore: false,
            category,
            query,
          };
          setBrowseCache(cacheKey, emptyResult);
          return emptyResult;
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 150));
        }
      }
    }

    if (fetchError) {
      const stale = staleBrowseCache.get(cacheKey);
      if (stale) {
        warmBrowseClips(stale.items);
        return stale;
      }
      throw fetchError;
    }

    const parsed = parseListingHtml(html, baseUrl);
    const seen = new Set<string>();
    const items: SoundboardItem[] = [];

    for (const raw of parsed) {
      const title = String(raw.title || '').trim();
      const safePath = validateAudioPath(String(raw.audioPath || ''));
      if (!title || !safePath) continue;
      if (seen.has(safePath)) continue;
      seen.add(safePath);

      const id = String(raw.slug || raw.favoriteId || safePath).trim();
      items.push({
        id,
        title,
        audioPath: safePath,
        playUrl: `/api/soundboard/audio?path=${encodeURIComponent(safePath)}`,
        color: normalizeColor(raw.color),
      });
    }

    const hasNextPageLink =
      html.includes(`page=${page + 1}`) || html.includes(`page%3D${page + 1}`);
    const hasMore = page < MAX_SOUNDBOARD_PAGE && items.length > 0 && (hasNextPageLink || parsed.length >= 30);

    const payload: SoundboardBrowseResponse = {
      items,
      page,
      hasMore,
      category,
      query,
    };
    setBrowseCache(cacheKey, payload);
    warmBrowseClips(items);
    return payload;
  })().finally(() => {
    browseInflight.delete(cacheKey);
  });

  browseInflight.set(cacheKey, task);
  return task;
}

export function registerMyinstantsSoundRoutes(app: Express): void {
  // Pre-warm system sounds and top soundboard feeds/clips at boot so scraping and audio play instantaneously.
  void resolveAndCacheSound('startup').catch(() => {});
  void resolveAndCacheSound('notification').catch(() => {});
  void (async () => {
    const bootCategories = ['trending', 'memes', 'sound-effects', 'best', 'recent'];
    for (const cat of bootCategories) {
      await fetchSoundboardPage(cat, '', 1).catch(() => {});
    }
  })();

  app.get('/api/sounds/myinstants/:soundKey', async (req: Request, res: Response) => {
    const rawKey = String(req.params.soundKey || '').trim().toLowerCase();
    if (!isSoundKey(rawKey)) {
      res.status(400).json({ error: 'Unsupported sound key' });
      return;
    }

    try {
      const sound = await resolveAndCacheSound(rawKey);
      const total = sound.buffer.byteLength;
      const versioned = typeof req.query.v === 'string' && req.query.v.trim().length > 0;
      res.setHeader('Content-Type', sound.contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader(
        'Cache-Control',
        versioned ? 'public, max-age=31536000, immutable' : 'no-cache'
      );
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const rangeHeader = req.headers.range;
      if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
        const [startStr, endStr] = rangeHeader.replace(/bytes=/i, '').split('-');
        const start = startStr ? Number.parseInt(startStr, 10) : 0;
        const end = endStr ? Number.parseInt(endStr, 10) : total - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && end < total) {
          const slice = sound.buffer.subarray(start, end + 1);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(slice.byteLength));
          res.status(206).send(slice);
          return;
        }
        res.setHeader('Content-Range', `bytes */${total}`);
        res.status(416).end();
        return;
      }

      res.setHeader('Content-Length', String(total));
      res.status(200).send(sound.buffer);
    } catch {
      res.status(502).json({ error: 'Unable to load sound effect' });
    }
  });

  app.get('/api/soundboard/browse', async (req: Request, res: Response) => {
    const rawCategory = String(req.query.category || 'trending').trim().toLowerCase();
    const category = isAllowedCategory(rawCategory) ? rawCategory : 'trending';
    const rawQuery = String(req.query.q || '')
      .replace(/[\x00-\x1f\x7f]/g, ' ')
      .trim()
      .slice(0, MAX_QUERY_LEN);

    const parsedPage = Number.parseInt(String(req.query.page || '1'), 10);
    const page = Number.isFinite(parsedPage)
      ? Math.max(1, Math.min(MAX_SOUNDBOARD_PAGE, parsedPage))
      : 1;

    try {
      const data = await fetchSoundboardPage(category, rawQuery, page);
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(200).json(data);
    } catch {
      res.status(502).json({ error: 'Unable to load sounds right now' });
    }
  });

  app.get('/api/soundboard/audio', async (req: Request, res: Response) => {
    const rawPath = String(req.query.path || '');
    const safePath = validateAudioPath(rawPath);
    if (!safePath) {
      res.status(400).json({ error: 'Invalid sound path' });
      return;
    }

    try {
      const clip = await resolveAndCacheClip(safePath);
      const total = clip.buffer.byteLength;

      res.setHeader('Content-Type', clip.contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      const isDownload = String(req.query.download || '') === '1';
      res.setHeader('Cache-Control', isDownload ? 'no-cache' : 'public, max-age=86400, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (String(req.query.download || '') === '1') {
        const safeName = sanitizeDownloadFilename(safePath, String(req.query.name || ''));
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      }

      const rangeHeader = req.headers.range;
      if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
        const [startStr, endStr] = rangeHeader.replace(/bytes=/i, '').split('-');
        const start = startStr ? Number.parseInt(startStr, 10) : 0;
        const end = endStr ? Number.parseInt(endStr, 10) : total - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && end < total) {
          const slice = clip.buffer.subarray(start, end + 1);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(slice.byteLength));
          res.status(206).send(slice);
          return;
        }
        res.setHeader('Content-Range', `bytes */${total}`);
        res.status(416).end();
        return;
      }

      res.setHeader('Content-Length', String(total));
      res.status(200).send(clip.buffer);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 404) {
        res.status(404).json({ error: 'Sound not found' });
        return;
      }
      res.status(502).json({ error: 'Unable to load sound clip' });
    }
  });
}
