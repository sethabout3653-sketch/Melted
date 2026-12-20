// Fresh clone of https://github.com/x8rr/movies (src/server/x8rr/*.js,
// verbatim upstream provider modules) behind this app's contract:
// SSE progress, TMDB-runtime decoy rejection, edge-runtime subrequest
// subsetting, scan retry, and the stateless stream-through proxy
// (media stays on provider CDNs; nothing is hosted or stored here).

import { OWN_PROVIDERS, isSuspectHscowCamUrl } from './x8rrExtractors';
import { getImdbTitleDetails, isImdbId } from './imdbScraperService';
import { omdbGetTitleDetails } from './omdbService';

// Playlist URL resolution (token carry-over, as upstream childUrl) and
// upstream request headers (stream's own headers win, null drops a header).
export function childUrl(ref: string, base: string, token: string | null): string {
  let abs = new URL(ref, base).href;
  if (token && !abs.includes('token=')) abs += (abs.includes('?') ? '&' : '?') + 'token=' + token;
  return abs;
}

export function upstreamHeaders(url: string, extra: Record<string, string | null> = {}): Record<string, string> {
  let mediaOrigin = '/';
  try {
    mediaOrigin = new URL(url).origin + '/';
  } catch {}
  // Full browser-like profile: many CDNs 403 bare server-side fetches
  // (missing Accept-Language / Sec-Fetch-*), especially from CF egress IPs.
  const out: Record<string, string> = {
    'User-Agent': UA,
    Accept: '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: mediaOrigin,
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'cross-site',
    'Sec-Fetch-Dest': 'empty',
  };
  let originDropped = false;
  for (const [k, v] of Object.entries(extra)) {
    for (const have of Object.keys(out)) if (have.toLowerCase() === k.toLowerCase()) delete out[have];
    if (k.toLowerCase() === 'origin' && v === null) originDropped = true;
    if (v !== null) out[k] = v;
  }
  // Origin must match the effective Referer (player origin for extractor
  // streams), not the media CDN origin — mismatches are a common 403 cause.
  const hasOrigin = Object.keys(out).some((k) => k.toLowerCase() === 'origin');
  const refKey = Object.keys(out).find((k) => k.toLowerCase() === 'referer');
  if (!hasOrigin && !originDropped && refKey) {
    try {
      out['Origin'] = new URL(out[refKey]).origin;
    } catch {}
  }
  return out;
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';
const PROVIDER_TIMEOUT = 22_000;
const CHECK_TIMEOUT = 5_000;
const MIN_SEGMENT_BYTES = 512;
const CACHE_TTL =
  typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined'
    ? 6 * 60 * 1000 // edge: signed stream URLs expire fast; long caches serve dead links
    : 20 * 60 * 1000;
const CACHE_MAX = 250;

export interface MovieCaption {
  id: string;
  url: string;
  label: string;
  lang: string;
  source?: string;
  release?: string;
}

export interface MovieStream {
  url: string;
  type: 'hls' | 'file';
  provider: string;
  providerName: string;
  quality?: string;
  headers?: Record<string, string | null>;
  englishVerified?: boolean;
  captions?: MovieCaption[];
  sourceProvider?: string;
  sourceProviderName?: string;
}

export interface ScrapeProgressEvent {
  phase: 'pstream' | 'fallback';
  providerId: string;
  providerName: string;
  state: 'connecting' | 'checking' | 'connected' | 'unavailable' | 'fallback_started';
  message: string;
}

export interface ProviderTask {
  id: string;
  name: string;
  timeout?: number;
  wave?: 1 | 2 | 3;
  extract: (
    type: 'movie' | 'tv',
    tmdbId: string,
    season?: number | string,
    episode?: number | string
  ) => Promise<MovieStream[]>;
}

export interface ScrapeMovieOptions {
  mode?: 'auto' | 'pstream' | 'fallback';
  onProgress?: (event: ScrapeProgressEvent) => void;
  onPartialStreams?: (streams: MovieStream[]) => void;
  signal?: AbortSignal;
}

const NON_ENGLISH_CODES = new Set([
  'es', 'spa', 'fr', 'fra', 'fre', 'de', 'deu', 'ger', 'it', 'ita',
  'pt', 'por', 'pob', 'ru', 'rus', 'ar', 'ara', 'zh', 'zho', 'chi', 'hi', 'hin',
  'ja', 'jpn', 'ko', 'kor', 'nl', 'nld', 'dut', 'pl', 'pol', 'tr', 'tur',
  'vi', 'vie', 'sv', 'swe', 'no', 'nor', 'da', 'dan', 'fi', 'fin',
  'el', 'ell', 'gre', 'he', 'heb', 'th', 'tha', 'id', 'ind', 'uk', 'ukr',
  'ro', 'ron', 'rum', 'cs', 'ces', 'cze', 'hu', 'hun', 'ta', 'tam',
  'te', 'tel', 'ml', 'mal', 'kn', 'kan', 'bn', 'ben', 'mr', 'mar',
  'pa', 'pan', 'ur', 'urd', 'fa', 'fas', 'per', 'tl', 'fil', 'ms', 'msa',
  'hr', 'hrv', 'bg', 'bul', 'sr', 'srp', 'sl', 'slv', 'et', 'est',
]);

export const NON_ENGLISH_NAME_REGEX =
  /\b(hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|urdu|gujarati|bhojpuri|spanish|español|espanol|castellano|latino|french|français|francais|france|truefrench|subfrench|vf|vfq|vfi|vostfr|german|deutsch|italian|italiano|portuguese|português|portugues|brazilian|russian|arabic|chinese|mandarin|cantonese|japanese|korean|dutch|polish|turkish|vietnamese|ukrainian|indonesian|thai|persian|farsi|tagalog|filipino|romanian|czech|hungarian|greek|swedish|norwegian|danish|finnish|hebrew|dublado|croatian|serbian|bulgarian|zh|zho|chi|cn|pinyin|taiwanese|multi-audio|multi-sub|multi-lang|vost|hdrezka|tugaflix|frembed|wiflix|coflix|kinokrad|wecima)\b/i;

export function isEnglishLanguageTag(lang?: string | null): boolean {
  if (!lang || !lang.trim()) return true;
  const clean = lang.trim().toLowerCase();
  if (NON_ENGLISH_NAME_REGEX.test(clean)) return false;
  if (/^(en|eng|english|original|multi|dual|auto|default|unknown|und|none|n\/a|server|hq|hd|fhd|sd|4k|gs-25)(\b|[-_\s])/i.test(clean)) {
    return true;
  }
  const base = clean.split(/[-_\s]/)[0];
  if (NON_ENGLISH_CODES.has(clean) || NON_ENGLISH_CODES.has(base)) return false;
  return true;
}

export function isNonEnglishAudioLine(trimmedLine: string): boolean {
  if (!trimmedLine.startsWith('#EXT-X-MEDIA:') || !trimmedLine.includes('TYPE=AUDIO')) return false;
  const langMatch = trimmedLine.match(/LANGUAGE="([^"]+)"/i);
  const nameMatch = trimmedLine.match(/NAME="([^"]+)"/i);
  const lang = (langMatch ? langMatch[1] : '').toLowerCase().trim();
  const name = (nameMatch ? nameMatch[1] : '').toLowerCase().trim();
  if (lang) {
    const baseLang = lang.split(/[-_]/)[0];
    if (baseLang === 'en' || baseLang === 'eng') return false;
    if (NON_ENGLISH_CODES.has(lang) || NON_ENGLISH_CODES.has(baseLang)) return true;
  }
  if (name && NON_ENGLISH_NAME_REGEX.test(name)) return true;
  return false;
}

function isExplicitEnglishAudioLine(trimmedLine: string): boolean {
  if (!trimmedLine.startsWith('#EXT-X-MEDIA:') || !trimmedLine.includes('TYPE=AUDIO')) return false;
  const langMatch = trimmedLine.match(/LANGUAGE="([^"]+)"/i);
  const nameMatch = trimmedLine.match(/NAME="([^"]+)"/i);
  const lang = (langMatch ? langMatch[1] : '').toLowerCase().trim();
  const name = (nameMatch ? nameMatch[1] : '').toLowerCase().trim();
  const baseLang = lang.split(/[-_]/)[0];
  return baseLang === 'en' || baseLang === 'eng' || /\b(english|eng|original)\b/i.test(name);
}

function getEnvVar(name: string): string | undefined {
  try {
    return typeof process !== 'undefined' && process.env ? process.env[name] : undefined;
  } catch {
    return undefined;
  }
}

function isValidMediaUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/googlesyndication|doubleclick|googletagmanager/i.test(trimmed)) return false;
  return true;
}

const isEdgeWorkerRuntime = (): boolean =>
  typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined';

// ---------- TMDB helpers (ids + expected runtime for decoy rejection) ----------

const numericTmdbCache = new Map<string, { at: number; tmdbId: string }>();
const imdbIdCache = new Map<string, { at: number; imdbId: string | null }>();
const expectedRuntimeCache = new Map<string, { at: number; sec: number | null }>();

function tmdbKey(): string {
  return getEnvVar('TMDB_API_KEY') || getEnvVar('VITE_TMDB_API_KEY') || TMDB_DEFAULT_KEY;
}

export async function resolveNumericTmdbId(type: 'movie' | 'tv', rawId: string): Promise<string> {
  const clean = String(rawId || '').trim();
  if (!clean) return '';
  if (/^\d+$/.test(clean)) return clean;
  const key = `${type}:${clean}`;
  const cached = numericTmdbCache.get(key);
  if (cached && Date.now() - cached.at < 3600_000) return cached.tmdbId;
  let resolved = '';
  if (/^tt\d+$/i.test(clean)) {
    try {
      const resp = await fetch(
        `https://api.themoviedb.org/3/find/${encodeURIComponent(clean)}?api_key=${encodeURIComponent(tmdbKey())}&external_source=imdb_id`,
        { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) }
      );
      if (resp.ok) {
        const data = (await resp.json()) as any;
        const matched =
          type === 'tv'
            ? data?.tv_results?.[0]?.id || data?.movie_results?.[0]?.id
            : data?.movie_results?.[0]?.id || data?.tv_results?.[0]?.id;
        if (matched) resolved = String(matched);
      }
    } catch {}
  }
  if (!resolved) {
    const digitsOnly = clean.match(/^(\d+)/)?.[1];
    resolved = digitsOnly || clean;
  }
  numericTmdbCache.set(key, { at: Date.now(), tmdbId: resolved });
  return resolved;
}

// In-flight dedupe: parallel provider wrappers (VixSrc + 2Embed + captions)
// would otherwise each spend a subrequest on the same TMDB lookup.
const imdbInflight = new Map<string, Promise<string | null>>();
async function resolveImdbIdFromTmdb(type: 'movie' | 'tv', tmdbId: string): Promise<string | null> {
  const clean = String(tmdbId || '').trim();
  if (/^tt\d+$/i.test(clean)) return clean.toLowerCase();
  const key = `${type}:${clean}`;
  const hit = imdbIdCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.imdbId;
  const existing = imdbInflight.get(key);
  if (existing) return existing;
  const p = resolveImdbIdFromTmdbUncached(type, clean).finally(() => imdbInflight.delete(key));
  imdbInflight.set(key, p);
  return p;
}

async function resolveImdbIdFromTmdbUncached(type: 'movie' | 'tv', tmdbId: string): Promise<string | null> {
  if (/^tt\d+$/i.test(tmdbId)) return tmdbId.toLowerCase();
  const key = `${type}:${tmdbId}`;
  const hit = imdbIdCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.imdbId;
  try {
    const resp = await fetch(
      `https://api.themoviedb.org/3/${type}/${encodeURIComponent(tmdbId)}/external_ids?api_key=${encodeURIComponent(tmdbKey())}`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { imdb_id?: string | null };
    const imdbId = data?.imdb_id && /^tt\d+$/.test(data.imdb_id) ? data.imdb_id : null;
    imdbIdCache.set(key, { at: Date.now(), imdbId });
    return imdbId;
  } catch {
    return null;
  }
}

const runtimeInflight = new Map<string, Promise<number | null>>();
async function getExpectedRuntimeSecDeduped(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<number | null> {
  const key = `${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  const hit = expectedRuntimeCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.sec;
  const existing = runtimeInflight.get(key);
  if (existing) return existing;
  const p = getExpectedRuntimeSecUncached(type, tmdbId, season, episode).finally(() => runtimeInflight.delete(key));
  runtimeInflight.set(key, p);
  return p;
}

async function getExpectedRuntimeSecUncached(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<number | null> {
  const key = `${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  const hit = expectedRuntimeCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.sec;
  let sec: number | null = null;
  try {
    if (isImdbId(tmdbId)) {
      const omdb = await omdbGetTitleDetails(tmdbId).catch(() => null);
      if (omdb?.runtime_seconds && omdb.runtime_seconds > 0) {
        sec = omdb.runtime_seconds;
      } else {
        const imdb = await getImdbTitleDetails(tmdbId).catch(() => null);
        if (imdb?.runtime_seconds && imdb.runtime_seconds > 0) {
          sec = imdb.runtime_seconds;
        }
      }
    } else {
      const apiKey = tmdbKey();
      const url =
        type === 'movie'
          ? `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${encodeURIComponent(apiKey)}`
          : `https://api.themoviedb.org/3/tv/${tmdbId}/season/${Number(season) || 1}/episode/${Number(episode) || 1}?api_key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(5000) });
      if (resp.ok) {
        const data = (await resp.json()) as any;
        const mins = Number(data?.runtime) || 0;
        if (mins > 0) sec = mins * 60;
        else if (type === 'tv') {
          const showResp = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${encodeURIComponent(apiKey)}`, {
            headers: { 'User-Agent': UA },
            signal: AbortSignal.timeout(5000),
          });
          if (showResp.ok) {
            const show = (await showResp.json()) as any;
            const avg = Array.isArray(show?.episode_runtime) ? Number(show.episode_runtime[0]) || 0 : 0;
            if (avg > 0) sec = avg * 60;
          }
        }
      }
    }
  } catch {}
  expectedRuntimeCache.set(key, { at: Date.now(), sec });
  if (expectedRuntimeCache.size > 500) {
    const oldest = expectedRuntimeCache.keys().next().value;
    if (oldest) expectedRuntimeCache.delete(oldest);
  }
  return sec;
}

// Title original language: non-English titles must not have their streams
// killed by the English-audio filters (liveness + proxy playlist rewrite).
const titleLangCache = new Map<string, { at: number; lang: string | null }>();
const titleLangInflight = new Map<string, Promise<string | null>>();
async function getTitleLanguage(type: 'movie' | 'tv', tmdbId: string): Promise<string | null> {
  const key = `${type}:${tmdbId}`;
  const hit = titleLangCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.lang;
  const existing = titleLangInflight.get(key);
  if (existing) return existing;
  const p = (async () => {
    try {
      if (isImdbId(tmdbId)) {
        const omdb = await omdbGetTitleDetails(tmdbId).catch(() => null);
        const omdbLang = omdb?.spoken_languages?.[0]?.id ? String(omdb.spoken_languages[0].id).toLowerCase() : null;
        if (omdbLang) {
          titleLangCache.set(key, { at: Date.now(), lang: omdbLang });
          return omdbLang;
        }
        const imdb = await getImdbTitleDetails(tmdbId).catch(() => null);
        const firstLang = imdb?.spoken_languages?.[0]?.id ? String(imdb.spoken_languages[0].id).toLowerCase() : null;
        titleLangCache.set(key, { at: Date.now(), lang: firstLang });
        return firstLang;
      }
      const resp = await fetch(
        `https://api.themoviedb.org/3/${type}/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(tmdbKey())}`,
        { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(5000) }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as { original_language?: string | null };
      const lang = data?.original_language ? String(data.original_language).toLowerCase() : null;
      titleLangCache.set(key, { at: Date.now(), lang });
      return lang;
    } catch {
      return null;
    } finally {
      titleLangInflight.delete(key);
    }
  })();
  titleLangInflight.set(key, p);
  return p;
}

// ---------- Liveness + duration verification (adapted from upstream isAlive) ----------

function findMaskedTsOffset(buf: Uint8Array): number {
  const limit = Math.min(buf.length - 189, 1024);
  for (let i = 0; i <= limit; i++) {
    if (
      buf[i] === 0x47 &&
      buf[i + 188] === 0x47 &&
      (i + 376 >= buf.length || buf[i + 376] === 0x47)
    ) {
      return i;
    }
  }
  return -1;
}

async function looksLikeMedia(r: Response): Promise<boolean> {
  if (!r.ok || !r.body) return false;
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  while (n < 2048) {
    const c = await reader.read();
    if (c.done) break;
    if (c.value) {
      chunks.push(c.value);
      n += c.value.length;
    }
  }
  reader.cancel().catch(() => {});
  if (n < MIN_SEGMENT_BYTES) return false;
  const merged = new Uint8Array(Math.min(n, 2048));
  {
    let off = 0;
    for (const ch of chunks) {
      if (off >= merged.length) break;
      merged.set(ch.subarray(0, merged.length - off), off);
      off += ch.byteLength;
    }
  }
  const head = new TextDecoder().decode(merged.subarray(0, 32)).trimStart();
  if (head.startsWith('<') || head.startsWith('{')) return false;
  // Real HLS segments start with MPEG-TS sync bytes (0x47 every 188 bytes)
  // or a fake image prefix followed by MPEG-TS sync bytes (used by 4K CDNs),
  // or an ISO-BMFF box (ftyp/styp) for fMP4, or EBML magic for WebM.
  if (findMaskedTsOffset(merged) >= 0) return true;
  const box = new TextDecoder().decode(merged.subarray(4, 8));
  if (box === 'ftyp' || box === 'styp' || box === 'moof' || box === 'mdat') return true;
  if (merged[0] === 0x1a && merged[1] === 0x45 && merged[2] === 0xdf && merged[3] === 0xa3) return true;
  return false;
}

let engineImpitPromise: Promise<{ fetch: typeof fetch } | null> | null = null;
async function getEngineImpitClient(): Promise<{ fetch: typeof fetch } | null> {
  if (isEdgeWorkerRuntime() || typeof process === 'undefined') return null;
  if (!engineImpitPromise) {
    engineImpitPromise = import('impit')
      .then(({ Impit }) => new Impit({ browser: 'chrome', ignoreTlsErrors: true, timeout: 7000 }) as unknown as { fetch: typeof fetch })
      .catch(() => null);
  }
  return engineImpitPromise;
}

function extractMasterVariants(text: string, masterUrl: string): Array<{ url: string; quality: string }> {
  if (!text.includes('#EXT-X-STREAM-INF')) return [];
  const token = (() => {
    try {
      return new URL(masterUrl).searchParams.get('token');
    } catch {
      return null;
    }
  })();
  const lines = text.split(/\r?\n/);
  const found: Array<{ url: string; quality: string; score: number }> = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('#EXT-X-STREAM-INF')) continue;
    const rm = line.match(/RESOLUTION=(\d+)x(\d+)/i);
    const w = Number(rm?.[1] || 0);
    const h = Number(rm?.[2] || 0);
    // Support cinemascope/widescreen aspect ratios (e.g. 3840x1600 = 4K, 1920x800 = 1080p).
    if (w < 1900 && h < 1080) continue;
    const is4k = w >= 3800 || h >= 2160;
    const quality = is4k ? '4K (2160p)' : '1080p';
    const score = Math.max(w, h);
    for (let j = i + 1; j < lines.length; j++) {
      const nextLine = lines[j].trim();
      if (!nextLine || nextLine.startsWith('#')) continue;
      try {
        const vUrl = childUrl(nextLine, masterUrl, token);
        if (vUrl !== masterUrl && !seen.has(vUrl) && isValidMediaUrl(vUrl)) {
          seen.add(vUrl);
          found.push({ url: vUrl, quality, score });
        }
      } catch {}
      break;
    }
  }
  return found.sort((a, b) => b.score - a.score).map(({ url, quality }) => ({ url, quality }));
}

async function isAlive(
  stream: MovieStream,
  expectedSec?: number | null,
  opts?: { edgeVariantCheck?: boolean; allowNonEnglishAudio?: boolean; outVariants?: Array<{ url: string; quality: string }> }
): Promise<'live' | 'unverified' | 'dead'> {
  if (!isValidMediaUrl(stream.url)) return 'dead';
  if (NON_ENGLISH_NAME_REGEX.test(`${stream.providerName} ${stream.url}`)) return 'dead';
  if (!opts?.allowNonEnglishAudio && isSuspectHscowCamUrl(stream.url)) return 'dead';
  const edge = isEdgeWorkerRuntime();
  const get = async (url: string, extra: Record<string, string> = {}) => {
    const reqHeaders = { ...upstreamHeaders(url, stream.headers), ...extra };
    try {
      const res = await fetch(url, {
        headers: reqHeaders,
        signal: AbortSignal.timeout(edge ? 8000 : CHECK_TIMEOUT),
      });
      if ((res.status === 403 || res.status === 401) && !edge) {
        const impit = await getEngineImpitClient();
        if (impit) {
          res.body?.cancel().catch(() => {});
          return await impit.fetch(url, { headers: reqHeaders, signal: AbortSignal.timeout(CHECK_TIMEOUT) });
        }
      }
      return res;
    } catch (err) {
      if (!edge) {
        const impit = await getEngineImpitClient();
        if (impit) {
          return await impit.fetch(url, { headers: reqHeaders, signal: AbortSignal.timeout(CHECK_TIMEOUT) });
        }
      }
      throw err;
    }
  };

  try {
    if (stream.type !== 'hls') {
      const r = await get(stream.url, { Range: 'bytes=0-0' });
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      if (r.ok && !ct.includes('text/html') && !ct.includes('application/json')) {
        r.body?.cancel().catch(() => {});
        return 'live';
      }
      r.body?.cancel().catch(() => {});
      if (r.status === 404 || r.status === 410 || ct.includes('text/html')) return 'dead';
      return 'unverified';
    }
    let url = stream.url;
    const maxDepth = edge ? 1 : 3;
    for (let depth = 0; depth < maxDepth; depth++) {
      let r = await get(url);
      if (r.status === 404 || r.status === 410 || r.status === 400 || r.status >= 500) return 'dead';
      let ct = (r.headers.get('content-type') || '').toLowerCase();
      let text = r.ok ? await r.text() : '';
      if (r.status === 401 || r.status === 403) {
        r.body?.cancel().catch(() => {});
        const mediaOrigin = new URL(url).origin;
        const alt = await get(url, { Referer: mediaOrigin + '/', Origin: mediaOrigin }).catch(() => null);
        if (!alt) return 'dead';
        if (alt.status >= 400) {
          alt.body?.cancel().catch(() => {});
          return 'dead';
        }
        r = alt;
        ct = (r.headers.get('content-type') || '').toLowerCase();
        text = r.ok ? await r.text() : '';
      }
      if (!text) return 'dead';
      if (ct.includes('text/html') || text.trimStart().startsWith('<')) return 'dead';
      if (!text.trimStart().startsWith('#EXTM3U')) return 'dead';

      if (text.includes('#EXT-X-STREAM-INF')) {
        let maxW = 0;
        let maxH = 0;
        for (const m of text.matchAll(/RESOLUTION=(\d+)x(\d+)/gi)) {
          const w = Number(m[1]) || 0;
          const h = Number(m[2]) || 0;
          if (w > maxW) maxW = w;
          if (h > maxH) maxH = h;
        }
        if (maxW >= 3800 || maxH >= 2160) stream.quality = '4K (2160p)';
        else if ((maxW >= 1900 || maxH >= 1080) && !/4k|2160/i.test(stream.quality || '')) stream.quality = '1080p';
        else if ((maxW >= 1200 || maxH >= 720) && !stream.quality) stream.quality = '720p';
        if (opts?.outVariants && opts.outVariants.length === 0) {
          opts.outVariants.push(...extractMasterVariants(text, r.url || url));
        }
      }

      const audioLines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith('#EXT-X-MEDIA:') && l.includes('TYPE=AUDIO'));
      if (audioLines.length > 0) {
        const survivingAudio = audioLines.filter((l) => !isNonEnglishAudioLine(l));
        // Non-English-original titles legitimately have foreign audio only —
        // don't kill their streams for lacking an English track.
        if (!opts?.allowNonEnglishAudio) {
          if (survivingAudio.length === 0) return 'dead';
          const hadForeignTrack = audioLines.some((l) => isNonEnglishAudioLine(l));
          if (hadForeignTrack && !survivingAudio.some(isExplicitEnglishAudioLine)) return 'dead';
        }
        if (survivingAudio.some(isExplicitEnglishAudioLine)) stream.englishVerified = true;
      }

      const ref = text
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l && !l.startsWith('#'));
      if (!ref) return 'unverified';
      // Duration decoy check (complete VOD playlists only): EXTINF totals
      // far from the TMDB runtime expose trailer/wrong-title clips.
      // Paired kids/animated episodes (e.g. PAW Patrol, SpongeBob) often list
      // an ~11-12m segment runtime on TMDB while CDNs serve the full ~22-26m broadcast.
      if (text.includes('#EXT-X-ENDLIST') && expectedSec && expectedSec > 120) {
        let totalSec = 0;
        for (const m of text.matchAll(/#EXTINF:(\d+(?:\.\d+)?)/g)) totalSec += parseFloat(m[1]) || 0;
        const maxMult = expectedSec <= 1200 ? 2.75 : 1.9;
        if (totalSec > 0 && (totalSec < expectedSec * 0.5 || totalSec > expectedSec * maxMult)) return 'dead';
      }
      if (edge) {
        // Cheap availability probe: master playlists often pass while every
        // variant/segment is blocked from CF IPs (false-live otherwise).
        // Budgeted to the first streams per provider by the caller.
        if (!opts?.edgeVariantCheck) return 'live';
        const vUrl = childUrl(ref, r.url || url, new URL(url).searchParams.get('token'));
        try {
          if (!text.includes('#EXT-X-STREAM-INF')) {
            // Media playlist: first ref is a segment — probe it with a small
            // Range and require binary media bytes back.
            const vr = await get(vUrl, { Range: 'bytes=0-2047' });
            if (vr.status === 404 || vr.status === 410 || vr.status === 401 || vr.status === 403 || vr.status === 429) {
              vr.body?.cancel().catch(() => {});
              return 'dead';
            }
            if (!vr.ok) return 'unverified';
            return (await looksLikeMedia(vr)) ? 'live' : 'dead';
          }
          const vr = await get(vUrl);
          if (vr.status === 404 || vr.status === 410 || vr.status === 401 || vr.status === 403 || vr.status === 429) {
            vr.body?.cancel().catch(() => {});
            return 'dead';
          }
          if (!vr.ok) return 'unverified';
          const vct = (vr.headers.get('content-type') || '').toLowerCase();
          const vtext = await vr.text();
          if (vct.includes('text/html') || vtext.trimStart().startsWith('<') || !vtext.trimStart().startsWith('#EXTM3U')) return 'dead';
          if (vtext.includes('#EXT-X-ENDLIST') && expectedSec && expectedSec > 120) {
            let vTotalSec = 0;
            for (const m of vtext.matchAll(/#EXTINF:(\d+(?:\.\d+)?)/g)) vTotalSec += parseFloat(m[1]) || 0;
            const maxMult = expectedSec <= 1200 ? 2.75 : 1.9;
            if (vTotalSec > 0 && (vTotalSec < expectedSec * 0.5 || vTotalSec > expectedSec * maxMult)) return 'dead';
          }
          // Probe the first segment too: some CDNs serve valid playlists
          // over decoy image segments that no demuxer can play.
          const segRef = vtext.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
          if (!segRef) return 'live';
          const segUrl = childUrl(segRef, vr.url || vUrl, new URL(vUrl).searchParams.get('token'));
          const sr = await get(segUrl, { Range: 'bytes=0-2047' });
          if (sr.status === 404 || sr.status === 410 || sr.status === 401 || sr.status === 403 || sr.status === 429) {
            sr.body?.cancel().catch(() => {});
            return 'dead';
          }
          if (!sr.ok) return 'unverified';
          return (await looksLikeMedia(sr)) ? 'live' : 'dead';
        } catch (e: any) {
          return e?.name === 'TimeoutError' ? 'unverified' : 'dead';
        }
      }

      const next = childUrl(ref, r.url || url, new URL(url).searchParams.get('token'));
      if (!text.includes('#EXT-X-STREAM-INF')) {
        // Media playlist: verify total duration against the TMDB runtime
        // (rejects decoy clips/trailers served for the wrong title).
        if (text.includes('#EXTINF:')) {
          let totalSec = 0;
          for (const m of text.matchAll(/#EXTINF:(\d+(?:\.\d+)?)/g)) totalSec += parseFloat(m[1]) || 0;
          const isEndList = text.includes('#EXT-X-ENDLIST');
          const isDecoyHost = /dragonballzfans\.xyz/i.test(url) || /dragonballzfans\.xyz/i.test(stream.url);
          if (totalSec > 0 && expectedSec && expectedSec > 120) {
            const maxMult = expectedSec <= 1200 ? 2.75 : 1.9;
            if (totalSec < expectedSec * 0.5 || totalSec > expectedSec * maxMult) return 'dead';
          } else if (totalSec > 0 && ((isDecoyHost && totalSec <= 135) || (isEndList && totalSec <= 95))) {
            return 'dead';
          }
        }
        let segRes = await get(next, { Range: 'bytes=0-2047' }).catch(() => null);
        if (!segRes || segRes.status === 400 || segRes.status === 403 || segRes.status === 405 || segRes.status === 416) {
          segRes?.body?.cancel().catch(() => {});
          segRes = await get(next).catch(() => null);
        }
        if (!segRes || segRes.status >= 400) {
          segRes?.body?.cancel().catch(() => {});
          return 'dead';
        }
        const ok = await looksLikeMedia(segRes).catch(() => false);
        return ok ? 'live' : 'dead';
      }
      url = next;
    }
    return 'unverified';
  } catch (e: any) {
    const code = e?.cause?.code || e?.code;
    if (code === 'ENOTFOUND' || code === 'ECONNREFUSED') return 'dead';
    // On the edge a non-timeout network error (reset/refused) almost always
    // means the origin blocks CF egress IPs — dead, don't feed it to the
    // player as an "unverified" fallback it will stall on.
    if (edge && e?.name !== 'TimeoutError' && e?.name !== 'AbortError') return 'dead';
    return 'unverified';
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    }),
  ]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

// ---------- Provider registry (upstream + pstream + extras) ----------

const EXTRA_PROVIDERS = new Map<string, ProviderTask>();

export function registerExtraMovieProviders(
  tasks: ProviderTask[],
  hooks?: { discoverXpassBuilds?: () => Promise<string[]> }
) {
  void hooks;
  for (const task of tasks) EXTRA_PROVIDERS.set(task.id, task);
}

// Compat no-op: the fresh engine registers everything internally now.
export function registerDefaultNodeProviders(_tasks: ProviderTask[]): void {}

function getAllTasks(_type: 'movie' | 'tv'): ProviderTask[] {
  const byId = new Map<string, ProviderTask>();
  for (const t of OWN_PROVIDERS) byId.set(t.id, t);
  for (const t of EXTRA_PROVIDERS.values()) byId.set(t.id, t);
  return [...byId.values()];
}

const DEAD_LEGACY_PROVIDER_REGEX = /^(mwsrc-|mzsrc-|mwemb-|mzemb-|mw-autoembed|mw-vidsrc-4k|mw-vidsrc-node-)/i;

const FAST_POOL_PROVIDER_IDS = [
  'vidprime',
  'vn-flixhq',
  'twoembed',
  'vidsrc-ts',
  'vn-primesrc',
  'vidzee',
  'vidrock',
  'vixsrc',
  'vn-vidlink',
  'vn-vidzee',
  'vn-yflix',
  'vn-rogflix',
  'xpass',
  'vidlink',
];

function getActiveProviders(type: 'movie' | 'tv', requestedProvider?: string): ProviderTask[] {
  const ordered = getAllTasks(type).filter((p) => !DEAD_LEGACY_PROVIDER_REGEX.test(p.id));
  const filter = (requestedProvider || '').trim().toLowerCase();
  if (filter && filter !== 'auto' && filter !== 'all') {
    const exact = ordered.filter((p) => p.id.toLowerCase() === filter || p.name.toLowerCase() === filter);
    if (exact.length > 0) return exact;
    const srvMatch = filter.match(/^(?:srv|node|cdn)-(\d+)$/);
    if (srvMatch) {
      const idxNum = parseInt(srvMatch[1], 10);
      const pool = ordered.filter((p) => FAST_POOL_PROVIDER_IDS.includes(p.id));
      const candidates = pool.length > 0 ? pool : ordered;
      const primary = candidates[idxNum % candidates.length];
      const guaranteed = ordered.find((p) => p.id === (idxNum % 2 === 0 ? 'vidprime' : 'vn-flixhq'));
      if (guaranteed && guaranteed !== primary) {
        return [primary, guaranteed];
      }
      const backup = candidates[(idxNum + 1) % candidates.length];
      return primary === backup ? [primary] : [primary, backup];
    }
    if (filter.startsWith('srv-') || filter.startsWith('mwsrc-') || filter.startsWith('source-')) {
      return ordered.slice(0, 6);
    }
  }
  return ordered;
}

// Servers verified to return playable streams from Cloudflare egress
// (audited across the catalog): everything else is IP-blocked from CF,
// bound to WASM/node:vm (unavailable in workerd), or serves decoys there.
const CF_GOOD_PROVIDER_IDS = new Set([
  'vidzee',
  'mw-vidzee-english',
  'twoembed',
  'vixsrc',
  'mw-vixsrc',
  'vidsrc-scraper',
  'vidsrc-ts',
  'vidsrc',
  'autoembed',
  'vidrock',
  'vn-flixhq',
  'vn-vidlink',
  'vn-primesrc',
  'vn-yflix',
  'vn-rogflix',
  'vn-vidzee',
  'vn-ophim',
  'vn-allmovies',
  'vn-zeta',
  'vn-hollymoviehd',
]);

export function listMovieProviders(): Array<{ id: string; name: string; sourceProvider?: string }> {
  const seen = new Set<string>();
  const out: Array<{ id: string; name: string; sourceProvider: string }> = [];
  const edge = isEdgeWorkerRuntime();
  for (const p of getAllTasks('movie')) {
    if (seen.has(p.id)) continue;
    if (DEAD_LEGACY_PROVIDER_REGEX.test(p.id)) continue;
    if (NON_ENGLISH_NAME_REGEX.test(`${p.id} ${p.name}`)) continue;
    if (edge && !CF_GOOD_PROVIDER_IDS.has(p.id)) continue;
    seen.add(p.id);
    out.push({ id: p.id, name: p.name, sourceProvider: p.id });
    if (out.length >= 350) break;
  }
  return out;
}

// Full movie-server registration for NON-edge runtimes (Render / local
// Node): MovieWeb-wrapped tasks + VidLink + Promox/VidNest + all MovieWeb sources + MZ providers.
let moviewebRegistration: Promise<void> | null = null;
function ensureMoviewebRegistered(): Promise<void> {
  if (!moviewebRegistration) {
    moviewebRegistration = (async () => {
      try {
        const vn = await import('./vidnestExtractors');
        for (const t of vn.VIDNEST_PROVIDERS) EXTRA_PROVIDERS.set(t.id, t);
      } catch {}
      try {
        const vs = await import('./vidsrcScraper');
        if (vs.VIDSRC_SCRAPER_PROVIDER) EXTRA_PROVIDERS.set(vs.VIDSRC_SCRAPER_PROVIDER.id, vs.VIDSRC_SCRAPER_PROVIDER);
      } catch {}
      try {
        const vt = await import('./vidsrcTsScraper');
        if (vt.VIDSRC_TS_PROVIDER) EXTRA_PROVIDERS.set(vt.VIDSRC_TS_PROVIDER.id, vt.VIDSRC_TS_PROVIDER);
      } catch {}
      try {
        const m = await import('./moviewebProviders');
        for (const t of m.MOVIEWEB_PROVIDERS) EXTRA_PROVIDERS.set(t.id, t);
      } catch {}
      try {
        const v = await import('./vidlinkExtractor');
        if (v.VIDLINK_PROVIDER) EXTRA_PROVIDERS.set(v.VIDLINK_PROVIDER.id, v.VIDLINK_PROVIDER);
      } catch {}
      try {
        const a = await import('./moviewebAllProviders');
        for (const t of a.MOVIEWEB_ALL_TASKS) EXTRA_PROVIDERS.set(t.id, t);
      } catch {}
      try {
        const mz = await import('./mzProviders');
        for (const t of mz.MZ_ALL_TASKS) EXTRA_PROVIDERS.set(t.id, t);
      } catch {}
      // If registration failed (e.g. cold-start limits), allow a retry on
      // the next invocation instead of caching the miss.
      if (![...EXTRA_PROVIDERS.keys()].some((id) => id.startsWith('mw-') || id.startsWith('vn-'))) moviewebRegistration = null;
    })();
  }
  return moviewebRegistration;
}

export async function listMovieProvidersAsync(): Promise<Array<{ id: string; name: string }>> {
  await ensureMoviewebRegistered();
  return listMovieProviders();
}

// ---------- Scrape coordinator ----------

const streamCache = new Map<string, { at: number; streams: MovieStream[] }>();

function storeCache(key: string, streams: MovieStream[]) {
  if (!streams.length) return;
  streamCache.delete(key);
  streamCache.set(key, { at: Date.now(), streams });
  if (streamCache.size > CACHE_MAX) {
    const oldest = streamCache.keys().next().value;
    if (oldest) streamCache.delete(oldest);
  }
}

const FAST_WAVE1_IDS = new Set([
  'vn-flixhq',
  'vn-vidlink',
  'vn-primesrc',
  'vn-yflix',
  'vn-rogflix',
  'vn-vidzee',
  'vn-ophim',
  'vn-allmovies',
  'vn-zeta',
  'vn-hollymoviehd',
  'mw-vidrock-4k',
  'mw-vidlink-4k',
  'mw-vidsrc-4k',
  'mw-autoembed-4k',
  'vixsrc',
  'mw-vixsrc',
  'vidsrc-scraper',
  'vidsrc-ts',
  'vidrock',
  'vidzee',
  'vidprime',
  'twoembed',
  'xpass',
  'vidlink',
  'vidsrc',
  'autoembed',
  'mw-vidrock-nova',
  'mw-vidrock-atlas',
  'mw-vidrock-astra',
  'mw-vidrock-orion',
  'mw-vidrock-luna',
  'mw-vidrock-lyra',
  'mw-vidrock-elara',
  'mw-vidrock-vega',
  'mw-vidrock-aether',
  'mw-vidrock-solara',
  'mw-vidrock-altair',
  'mw-vidrock-cyra',
  'mw-vidrock-seren',
  'mw-vidrock-aeris',
  'mw-vidrock-vela',
  'mw-vidprime-titan',
  'mw-vidprime-helix',
  'mw-vidprime-prime',
  'mw-vidprime-orion',
  'mw-vidprime-nova',
  'mw-vidprime-atlas',
  'mw-vidprime-lyra',
  'mw-vidprime-zenith',
  'mw-vidzee-english',
  'mw-vidlink',
  'mw-vidlink-hevc',
  'mw-vidlink-hd',
  'mwsrc-lookmovie',
  'mzsrc-lookmovie',
  'mwsrc-showbox',
  'mwemb-febbox-mp4',
  'mwemb-febbox-hls',
  'mwsrc-flixhq',
  'mwsrc-zoechip',
  'mwsrc-vidsrcsu',
  'mwsrc-autoembed',
  'mwsrc-soapertv',
  'mwsrc-nepu',
  'mwsrc-ridomovies',
  'mwsrc-gomovies',
  'mwsrc-smashystream',
  'mwsrc-fsharetv',
  'mwsrc-catflix',
  'mwsrc-primewire',
  'mzsrc-rgshows',
  'mzsrc-vidnest',
  'mzsrc-cloudnestra',
  'mzsrc-ridomovies',
  'mzsrc-fsharetv',
  'mwemb-voe',
  'mwemb-filemoon',
  'mwemb-streamwish',
  'mwemb-vidplay',
  'mwemb-dood',
  'mwemb-streamtape',
  'mwemb-turbovid',
  'mwemb-dropload',
]);
const EDGE_LIGHT_PROVIDER_IDS = new Set(['vidrock', 'vidzee', 'vidsrc-scraper', 'vidsrc-ts', 'vidsrc', 'vixsrc', 'twoembed', 'xpass', 'vn-flixhq', 'vn-primesrc', 'vn-yflix', 'vn-rogflix']);

function sortAndDedupeStreams(list: MovieStream[]): MovieStream[] {
  const seenUrls = new Set<string>();
  const unique: MovieStream[] = [];
  for (const s of list) {
    const k = s.url.trim();
    if (seenUrls.has(k)) continue;
    seenUrls.add(k);
    unique.push(s);
  }
  const rank = (s: MovieStream): number => {
    const label = `${s.quality || ''} ${s.providerName || ''}`.toLowerCase();
    let r = 3;
    if (/\b(4k|2160p?)\b/.test(label)) r = 0;
    else if (/\b1080p?\b/.test(label)) r = 1;
    else if (/\b(hd|720p?)\b/.test(label)) r = 2;
    if (s.englishVerified) r -= 0.25;
    if (s.provider === 'cinesrc') r += 2;
    return r;
  };
  return unique
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i)
    .map((x) => x.s);
}

export async function scrapeMovieStreams(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  bypassCache = false,
  requestedProvider?: string,
  options?: ScrapeMovieOptions
): Promise<MovieStream[]> {
  const rawId = String(tmdbId || '').trim();
  const rawIsImdb = isImdbId(rawId);
  const cleanId = await resolveNumericTmdbId(type, rawId);
  if (!cleanId && !rawIsImdb) return [];

  const metaId = rawIsImdb ? rawId.toLowerCase() : cleanId;
  const cleanSeason = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const cleanEpisode = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cleanProvider = (requestedProvider || '').trim().toLowerCase();
  const providerScope = cleanProvider && cleanProvider !== 'all' && cleanProvider !== 'auto' ? cleanProvider : 'all';
  const mode = options?.mode || 'auto';
  const key = ['en', type, metaId, cleanSeason ?? '', cleanEpisode ?? '', providerScope, mode].join(':');
  const fullAutoKey = ['en', type, metaId, cleanSeason ?? '', cleanEpisode ?? '', 'all', 'auto'].join(':');
  const edge = isEdgeWorkerRuntime();
  const edgeScale = edge ? 0.6 : 1;
  const expectedRuntimePromise = getExpectedRuntimeSecDeduped(type, metaId, cleanSeason, cleanEpisode).catch(() => null);
  const titleLangPromise = getTitleLanguage(type, metaId).catch(() => null);

  const emit = (event: ScrapeProgressEvent) => {
    try {
      options?.onProgress?.(event);
    } catch {}
  };

  if (!bypassCache && mode !== 'fallback') {
    const hit = streamCache.get(key) || (providerScope === 'all' ? streamCache.get(fullAutoKey) : undefined);
    if (hit && Date.now() - hit.at < CACHE_TTL) {
      const first = hit.streams[0];
      if (first) {
        emit({
          phase: first.provider.startsWith('pstream-') ? 'pstream' : 'fallback',
          providerId: first.provider,
          providerName: first.providerName,
          state: 'connected',
          message: `Connected to ${first.providerName}`,
        });
      }
      return hit.streams;
    }
  }

  await ensureMoviewebRegistered();
  const scoped = providerScope !== 'all';
  let allProviders = getActiveProviders(type, providerScope);
  if (!scoped && edge) {
    allProviders = allProviders.filter(
      (p) => EDGE_LIGHT_PROVIDER_IDS.has(p.id) || p.id.startsWith('vidrock-') || p.id.startsWith('vidzee-')
    );
  }
  if (!allProviders.length) return [];

  const liveSlots: Array<Array<MovieStream | undefined>> = allProviders.map(() => []);
  const fallbackSlots: Array<Array<MovieStream | undefined>> = allProviders.map(() => []);
  const aliveCheckCache = new Map<string, Promise<{ verdict: 'live' | 'unverified' | 'dead'; variants: Array<{ url: string; quality: string }> }>>();
  const checkStreamAlive = (stream: MovieStream, edgeVariantCheck = false) => {
    const cacheKey = edgeVariantCheck ? `${stream.url}#deep` : stream.url;
    const existing = aliveCheckCache.get(cacheKey);
    if (existing) return existing;
    const p = (async () => {
      const lang = await titleLangPromise;
      const variants: Array<{ url: string; quality: string }> = [];
      const verdict = await isAlive(stream, await expectedRuntimePromise, {
        edgeVariantCheck,
        allowNonEnglishAudio: !!lang && lang !== 'en',
        outVariants: variants,
      });
      return { verdict, variants };
    })();
    aliveCheckCache.set(cacheKey, p);
    return p;
  };

  const collectLiveOnly = (): MovieStream[] =>
    sortAndDedupeStreams(liveSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));
  const collectSeeds = (): MovieStream[] =>
    collect().filter((s) => !NON_ENGLISH_NAME_REGEX.test(`${s.providerName} ${s.url}`));
  function collect(): MovieStream[] {
    const live = sortAndDedupeStreams(liveSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));
    if (live.length > 0) return live;
    return sortAndDedupeStreams(fallbackSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));
  }

  const executeBatch = (batch: ProviderTask[], phase: 'pstream' | 'fallback', waveBudgetMs: number, onLive: (p: ProviderTask) => void) =>
    batch.map((provider, batchIdx) => {
      const providerIndex = allProviders.indexOf(provider);
      const idx = providerIndex >= 0 ? providerIndex : batchIdx;
      return withTimeout(
        Promise.resolve()
          .then(async () => {
            if (options?.signal?.aborted) return;
            emit({ phase, providerId: provider.id, providerName: provider.name, state: 'connecting', message: `Connecting to ${provider.name}...` });
            const providerTargetId =
              rawIsImdb && (provider.id === 'vidsrc-scraper' || provider.id === 'twoembed')
                ? rawId.toLowerCase()
                : cleanId;
            const extracted = await provider.extract(type, providerTargetId, cleanSeason, cleanEpisode);
            if (options?.signal?.aborted) return;
            if (!Array.isArray(extracted) || !extracted.length) {
              emit({ phase, providerId: provider.id, providerName: provider.name, state: 'unavailable', message: `${provider.name}: no streams returned` });
              return;
            }
            emit({ phase, providerId: provider.id, providerName: provider.name, state: 'checking', message: `Verifying ${extracted.length} ${provider.name} stream(s)...` });
            let hadLive = false;
            let deadCount = 0;
            extracted.forEach((stream, si) => {
              if (stream && isValidMediaUrl(stream.url) && !NON_ENGLISH_NAME_REGEX.test(`${stream.providerName} ${stream.url}`)) {
                fallbackSlots[idx][si] = { ...stream, sourceProvider: stream.provider, sourceProviderName: stream.providerName };
              }
            });
            // Edge: deep variant+segment probe for the first 6 streams of
            // each provider; keeps subrequests in budget while ensuring
            // decoy streams later in the list can't slip through unchecked.
            let edgeVariantBudget = 6;
            await Promise.all(
              extracted.map(async (stream, si) => {
                if (!stream || !isValidMediaUrl(stream.url)) return;
                const deepCheck = !edge || edgeVariantBudget-- > 0;
                const { verdict, variants } = await checkStreamAlive(stream, deepCheck);
                if (verdict === 'live') {
                  const stamped: MovieStream = { ...stream, sourceProvider: stream.provider, sourceProviderName: stream.providerName };
                  liveSlots[idx].push(stamped);
                  fallbackSlots[idx][si] = stamped;
                  for (const v of variants) {
                    if (isSuspectHscowCamUrl(v.url)) continue;
                    liveSlots[idx].push({
                      ...stamped,
                      url: v.url,
                      quality: v.quality,
                      provider: `${stream.provider}-${v.quality.includes('4K') ? '4k' : '1080p'}`,
                      providerName: `${stream.providerName} ${v.quality.includes('4K') ? '4K' : '1080p'}`,
                    });
                  }
                  if (!hadLive) {
                    hadLive = true;
                    emit({ phase, providerId: stream.provider, providerName: stream.providerName, state: 'connected', message: `Connected to ${stream.providerName}` });
                    onLive(provider);
                  }
                } else if (verdict === 'dead') {
                  deadCount += 1;
                  fallbackSlots[idx][si] = undefined;
                }
              })
            );
            if (!hadLive) {
              emit({ phase, providerId: provider.id, providerName: provider.name, state: 'unavailable', message: `${provider.name}: ${deadCount || extracted.length} candidate stream(s) failed verification (dead/blocked)` });
            }
          })
          .catch((err: any) => {
            emit({ phase, providerId: provider.id, providerName: provider.name, state: 'unavailable', message: `${provider.name}: error — ${err?.message || 'request failed'}` });
          }),
        Math.min(provider.timeout ?? PROVIDER_TIMEOUT, Math.max(5000, waveBudgetMs)),
        undefined
      );
    });

  const runBatch = async (batch: ProviderTask[], phase: 'pstream' | 'fallback', deadlineMs: number, graceMs: number, earlyDoneLive: number) => {
    if (!batch.length || options?.signal?.aborted) return;
    const liveIds = new Set<string>();
    let lastPartialAt = 0;
    let onHit = () => {};
    const tasks = executeBatch(batch, phase, deadlineMs, (prov) => {
      liveIds.add(prov.id);
      const now = Date.now();
      if (liveIds.size === 1 || now - lastPartialAt >= 600) {
        lastPartialAt = now;
        const partial = collectLiveOnly();
        if (partial.length) {
          try {
            options?.onPartialStreams?.(partial);
          } catch {}
        }
      }
      onHit();
    });
    await new Promise<void>((resolve) => {
      let finished = false;
      let graceTimer: ReturnType<typeof setTimeout> | null = null;
      let hardTimer: ReturnType<typeof setTimeout>;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(hardTimer);
        if (graceTimer) clearTimeout(graceTimer);
        options?.signal?.removeEventListener('abort', finish);
        resolve();
      };
      options?.signal?.addEventListener('abort', finish, { once: true });
      hardTimer = setTimeout(finish, deadlineMs);
      void Promise.all(tasks).then(finish);
      onHit = () => {
        if (finished) return;
        if (scoped) {
          if (!graceTimer) graceTimer = setTimeout(finish, 350);
          return;
        }
        if (liveIds.size >= earlyDoneLive) return finish();
        if (!graceTimer) graceTimer = setTimeout(finish, graceMs);
      };
    });
  };

  const firstTask = allProviders[0];
  emit({
    phase: 'pstream',
    providerId: firstTask.id,
    providerName: firstTask.name,
    state: 'connecting',
    message: `Connecting to ${firstTask.name}...`,
  });

  const isFastWave1 = (id: string) =>
    FAST_WAVE1_IDS.has(id) ||
    id.startsWith('mw-2embed-') ||
    id.startsWith('mw-vn-') ||
    id.startsWith('mw-vidsrc-node-') ||
    id.startsWith('mw-autoembed-node-');

  const isSrvAlias = /^srv-\d+$/i.test(cleanProvider);
  const runWaves = async () => {
    const wave1 = scoped ? allProviders : allProviders.filter((p) => isFastWave1(p.id));
    const wave2 = scoped ? [] : allProviders.filter((p) => !isFastWave1(p.id));
    if (wave1.length) {
      const scopedDeadline = isSrvAlias ? 9_500 : (edge ? 25_000 : 18_000);
      await runBatch(wave1, 'pstream', scoped ? scopedDeadline : Math.round(24_000 * edgeScale), scoped ? 350 : 14_000, scoped ? 1 : 90);
    }
    if (!scoped && collectLiveOnly().length < 90 && wave2.length && !options?.signal?.aborted) {
      emit({ phase: 'fallback', providerId: firstTask.id, providerName: firstTask.name, state: 'connecting', message: 'Searching deeper servers...' });
      await runBatch(wave2, 'fallback', Math.round(20_000 * edgeScale), 6_000, 90);
    }
    const livePrimary = collectLiveOnly();
    if (livePrimary.length) {
      try {
        options?.onPartialStreams?.(livePrimary);
      } catch {}
    }
  };

  await runWaves();
  let seedStreams = collectSeeds();

  if (!isSrvAlias && collectLiveOnly().length === 0 && !options?.signal?.aborted && !edge) {
    const firstAttemptSeeds = seedStreams;
    liveSlots.forEach((a) => (a.length = 0));
    fallbackSlots.forEach((a) => (a.length = 0));
    aliveCheckCache.clear();
    emit({ phase: 'fallback', providerId: firstTask.id, providerName: firstTask.name, state: 'connecting', message: 'Servers timed out — retrying scan...' });
    await runWaves();
    const retrySeeds = collectSeeds();
    if (collectLiveOnly().length > 0 || retrySeeds.length > firstAttemptSeeds.length) seedStreams = retrySeeds;
    else if (firstAttemptSeeds.length > 0) seedStreams = firstAttemptSeeds;
  }

  const streams = sortAndDedupeStreams(seedStreams);
  // Stamp non-English-original titles so the stream proxy keeps their
  // original audio tracks instead of filtering them out of playlists.
  const titleLang = await titleLangPromise;
  if (titleLang && titleLang !== 'en') {
    for (const s of streams) s.headers = { ...(s.headers || {}), '__frostAllowNonEnglishAudio': '1' };
  }
  if (streams.length > 0) {
    storeCache(key, streams);
    if (providerScope === 'all' && mode === 'auto') storeCache(fullAutoKey, streams);
  }
  return streams;
}

// ---------- Stream-through proxy (stateless) + legacy token resolve ----------

interface ProxyTokenEntry {
  url: string;
  headers?: Record<string, string | null>;
  expiresAt: number;
}
const proxyTokens = new Map<string, ProxyTokenEntry>();

function resolveProxyToken(token: string): ProxyTokenEntry | null {
  const entry = proxyTokens.get(token);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    proxyTokens.delete(token);
    return null;
  }
  return entry;
}

export function mintProxyUrl(url: string, headers?: Record<string, string | null>): string {
  const params = new URLSearchParams({ url });
  if (headers && Object.keys(headers).length > 0) params.set('headers', JSON.stringify(headers));
  return `/api/movie-server/proxy?${params.toString()}`;
}

export function toClientStreams(streams: MovieStream[]): MovieStream[] {
  return (streams || []).map((s) => {
    const copy: MovieStream = { ...s };
    const headers = s.headers;
    delete copy.sourceProvider;
    delete copy.sourceProviderName;
    delete copy.headers;
    copy.url = mintProxyUrl(s.url, headers);
    return copy;
  });
}

export function toClientProviders(providers: Array<{ id: string; name: string; sourceProvider?: string }>): Array<{ id: string; name: string }> {
  return (providers || []).map((p) => ({ id: p.id, name: p.name }));
}

const BLOCKED_HEADERS = new Set(['host', 'content-length', 'connection', 'range']);
const PASS_HEADERS = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
const MAX_CHUNK = 8 * 1024 * 1024;

function parseProxyHeaders(raw: string | null): Record<string, string | null> {
  if (!raw) return {};
  try {
    const h = JSON.parse(raw) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(h).filter(
        (entry): entry is [string, string | null] =>
          (typeof entry[1] === 'string' || entry[1] === null) && !BLOCKED_HEADERS.has(entry[0].toLowerCase())
      )
    );
  } catch {
    return {};
  }
}

function isDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h.endsWith('.local') || h.endsWith('.internal');
}

export async function handleMovieStreamProxy(request: Request): Promise<Response> {
  const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });

  const reqUrl = new URL(request.url);
  let targetUrl = (reqUrl.searchParams.get('url') || '').trim();
  let tokenHeaders: Record<string, string | null> | undefined;
  const tokenParam = reqUrl.searchParams.get('t');
  if (tokenParam) {
    const entry = resolveProxyToken(tokenParam);
    if (!entry) {
      return new Response(JSON.stringify({ error: 'proxy token expired or unknown' }), {
        status: 410,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    targetUrl = entry.url;
    tokenHeaders = entry.headers;
  }
  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'url required' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return new Response(JSON.stringify({ error: 'invalid url' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isDisallowedHost(parsed.hostname)) {
    return new Response(JSON.stringify({ error: 'unsupported or disallowed target' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const rawHeadersParam = reqUrl.searchParams.get('headers');
  const headers = upstreamHeaders(targetUrl, { ...parseProxyHeaders(rawHeadersParam), ...(tokenHeaders || {}) });
  // Non-English-original titles: keep original audio tracks in playlists.
  const allowNonEnglishAudio = headers['__frostAllowNonEnglishAudio'] === '1';
  delete headers['__frostAllowNonEnglishAudio'];
  const reqRange = request.headers.get('range');
  const rangeMatch = reqRange?.match(/^bytes=(\d+)-(\d*)$/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = rangeMatch[2] ? Math.min(Number(rangeMatch[2]), start + MAX_CHUNK - 1) : start + MAX_CHUNK - 1;
    headers.Range = `bytes=${start}-${end}`;
  } else if (reqRange) {
    headers.Range = reqRange;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 28000);
  // Header-profile fallback: if the extractor (player-origin) profile is
  // 401/403'd — common from CF egress IPs — retry once with media-origin
  // Referer/Origin before giving up. Segment calls are separate Worker
  // invocations, so the extra subrequest stays within budget.
  let activeHeaders = headers;
  try {
    let r: Response | null = null;
    const mediaOrigin = parsed.origin;
    const primaryIsMediaProfile =
      headers.Referer === mediaOrigin + '/' && headers.Origin === mediaOrigin;
    for (let attempt = 0; attempt < 3; attempt++) {
      const useHeaders =
        attempt === 2
          ? { ...headers, Referer: mediaOrigin + '/', Origin: mediaOrigin }
          : headers;
      if (attempt === 2) {
        if (primaryIsMediaProfile) break;
        activeHeaders = useHeaders;
      }
      try {
        r = await fetch(targetUrl, { headers: useHeaders, redirect: 'follow', signal: controller.signal });
        if ((r.status === 401 || r.status === 403) && !isEdgeWorkerRuntime()) {
          const impit = await getEngineImpitClient();
          if (impit) {
            r.body?.cancel().catch(() => {});
            r = await impit.fetch(targetUrl, { headers: useHeaders, redirect: 'follow', signal: controller.signal });
          }
        }
      } catch (fetchErr) {
        if (!isEdgeWorkerRuntime()) {
          const impit = await getEngineImpitClient();
          if (impit) {
            try {
              r = await impit.fetch(targetUrl, { headers: useHeaders, redirect: 'follow', signal: controller.signal });
            } catch {}
          }
        }
        if (!r) {
          if (attempt === 2 || controller.signal.aborted) throw fetchErr;
          await new Promise((resolve) => setTimeout(resolve, 250));
          continue;
        }
      }
      if (r.ok) break;
      const status = r.status;
      r.body?.cancel().catch(() => {});
      if (status === 401 || status === 403 || status === 407) {
        if (attempt < 2) {
          attempt = 1; // next iteration (attempt 2) = alternate profile
          continue;
        }
        break;
      }
      if (status === 429 || status === 502 || status === 503 || status === 504) {
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          continue;
        }
        break;
      }
      break;
    }
    clearTimeout(timer);
    if (!r || !r.ok) return new Response(null, { status: r?.status || 502, headers: corsHeaders });

    const ct = r.headers.get('content-type') || '';
    const reader = r.body?.getReader();
    const first = reader ? await reader.read() : { done: true as const, value: undefined };
    const head = first.value ? new TextDecoder().decode(first.value.subarray(0, 16)) : '';
    const isPlaylist = ct.includes('mpegurl') || head.trimStart().startsWith('#EXTM3U');

    if (isPlaylist) {
      const chunks: Uint8Array[] = first.value ? [first.value] : [];
      if (reader) {
        for (let c = await reader.read(); !c.done; c = await reader.read()) {
          if (c.value) chunks.push(c.value);
        }
      }
      const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      const rawText = new TextDecoder().decode(merged);
      const hostToken = new URL(targetUrl).searchParams.get('token');
      const resolvedBase = r.url || targetUrl;
      const wrap = (ref: string) => {
        const abs = childUrl(ref, resolvedBase, hostToken);
        const hdrs: Record<string, string | null> = { ...activeHeaders };
        delete hdrs.Range;
        return mintProxyUrl(abs, hdrs);
      };

      let firstEnglishAudioAssigned = false;
      const text = rawText
        .split(/\r?\n/)
        .filter((line) => {
          const t = line.trim();
          if (!allowNonEnglishAudio && isNonEnglishAudioLine(t)) return false;
          if (t.startsWith('#EXT-X-MEDIA:') && t.includes('TYPE=SUBTITLES')) {
            return !isNonEnglishAudioLine(t.replace('TYPE=SUBTITLES', 'TYPE=AUDIO'));
          }
          return true;
        })
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;

          if (trimmed.startsWith('#EXT-X-MEDIA:') && trimmed.includes('TYPE=AUDIO')) {
            let updated = line;
            if (!firstEnglishAudioAssigned) {
              firstEnglishAudioAssigned = true;
              updated = updated.includes('DEFAULT=')
                ? updated.replace(/DEFAULT=(?:YES|NO)/g, 'DEFAULT=YES')
                : updated + ',DEFAULT=YES';
              updated = updated.includes('AUTOSELECT=')
                ? updated.replace(/AUTOSELECT=(?:YES|NO)/g, 'AUTOSELECT=YES')
                : updated + ',AUTOSELECT=YES';
            } else {
              updated = updated.replace(/DEFAULT=YES/g, 'DEFAULT=NO');
              if (updated.includes('AUTOSELECT=NO')) {
                updated = updated.replace('AUTOSELECT=NO', 'AUTOSELECT=YES');
              }
            }
            line = updated;
          }

          if (trimmed.startsWith('#')) {
            return line.replace(/URI="([^"]+)"/g, (_m, ref) => {
              const resolved = childUrl(ref, resolvedBase, hostToken);
              if (trimmed.includes('TYPE=SUBTITLES') && /\.srt(\?|$)/i.test(resolved)) {
                return `URI="/api/movie-server/caption?url=${encodeURIComponent(resolved)}"`;
              }
              return `URI="${wrap(ref)}"`;
            });
          }

          return wrap(trimmed);
        })
        .join('\n');

      return new Response(text, {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/vnd.apple.mpegurl',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      });
    }

    const outHeaders = new Headers(corsHeaders);
    for (const h of PASS_HEADERS) {
      const v = r.headers.get(h);
      if (v) outHeaders.set(h, v);
    }
    if (!ct) outHeaders.set('Content-Type', 'application/octet-stream');
    if (first.done && !first.value) return new Response(null, { status: r.status, headers: outHeaders });

    let firstChunk = first.value;
    if (firstChunk && firstChunk.length > 256) {
      const tsOffset = findMaskedTsOffset(firstChunk);
      if (tsOffset > 0) {
        // Strip fake PNG/JPEG/GIF disguise headers prepended by 4K HLS CDNs so HLS.js demuxes cleanly.
        firstChunk = firstChunk.subarray(tsOffset);
        outHeaders.set('Content-Type', 'video/mp2t');
        outHeaders.delete('content-length');
        outHeaders.delete('content-range');
      }
    }

    const bodyStream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        if (firstChunk) ctrl.enqueue(firstChunk);
        if (first.done) ctrl.close();
      },
      async pull(ctrl) {
        if (!reader) {
          ctrl.close();
          return;
        }
        try {
          const c = await reader.read();
          if (c.done) ctrl.close();
          else if (c.value) ctrl.enqueue(c.value);
        } catch (err) {
          try {
            ctrl.error(err);
          } catch {}
        }
      },
      cancel() {
        reader?.cancel().catch(() => {});
      },
    });

    return new Response(bodyStream, { status: r.status, headers: outHeaders });
  } catch (err: any) {
    clearTimeout(timer);
    return new Response(JSON.stringify({ error: err?.message || 'Proxy error' }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}

// ---------- Exact IMDb-matched subtitles & SRT->VTT caption proxy ----------

const SUB_LANG_LABELS: Record<string, string> = {
  eng: 'English', en: 'English', spa: 'Spanish', es: 'Spanish', spl: 'Spanish (Latin America)',
  fra: 'French', fre: 'French', fr: 'French', deu: 'German', ger: 'German', de: 'German',
  por: 'Portuguese', pt: 'Portuguese', pob: 'Portuguese (Brazil)', ita: 'Italian', it: 'Italian',
  ara: 'Arabic', ar: 'Arabic', rus: 'Russian', ru: 'Russian', jpn: 'Japanese', ja: 'Japanese',
  kor: 'Korean', ko: 'Korean', chi: 'Chinese', zho: 'Chinese', zh: 'Chinese', zht: 'Chinese (Traditional)', zhs: 'Chinese (Simplified)',
  hin: 'Hindi', hi: 'Hindi', tur: 'Turkish', tr: 'Turkish', nld: 'Dutch', dut: 'Dutch', nl: 'Dutch',
  pol: 'Polish', pl: 'Polish', vie: 'Vietnamese', vi: 'Vietnamese', tha: 'Thai', th: 'Thai',
  ind: 'Indonesian', id: 'Indonesian', ukr: 'Ukrainian', uk: 'Ukrainian', heb: 'Hebrew', he: 'Hebrew',
  ell: 'Greek', gre: 'Greek', el: 'Greek', ces: 'Czech', cs: 'Czech', hun: 'Hungarian', hu: 'Hungarian',
  fas: 'Persian', per: 'Persian', fa: 'Persian', fil: 'Filipino', tl: 'Tagalog', tgl: 'Tagalog',
};

const captionCache = new Map<string, { at: number; captions: MovieCaption[] }>();

export async function scrapeMovieCaptions(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieCaption[]> {
  const cleanId = String(tmdbId).trim();
  const cacheKey = `${type}:${cleanId}:${season ?? ''}:${episode ?? ''}`;
  const hit = captionCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.captions;

  const imdbId = await resolveImdbIdFromTmdb(type, cleanId);
  if (!imdbId) return [];

  const target =
    type === 'tv'
      ? `https://opensubtitles-v3.strem.io/subtitles/series/${imdbId}:${Number(season || 1)}:${Number(episode || 1)}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/movie/${imdbId}.json`;

  let captions: MovieCaption[] = [];
  try {
    const resp = await fetch(target, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { subtitles?: Array<Record<string, any>> };
      const rawSubs = Array.isArray(data?.subtitles) ? data.subtitles : [];
      const seenUrls = new Set<string>();
      const filtered = rawSubs.filter((item) => {
        const url = typeof item?.url === 'string' ? item.url.trim() : '';
        if (!/^https?:\/\//i.test(url)) return false;
        if (seenUrls.has(url)) return false;
        const fname = String(item?.subtitleFileName || item?.url || '').toLowerCase();
        if (/\.(sub|idx|sup|rar|zip|7z)(\?|$)/i.test(fname)) return false;
        seenUrls.add(url);
        return true;
      });
      const normalizeCode = (c: unknown) => String(c || 'und').trim().toLowerCase();
      const isEnCode = (c: string) => c === 'eng' || c === 'en';
      const englishFiltered = filtered.filter((item) => {
        const code = normalizeCode(item.lang);
        return isEnCode(code) || (code === 'und' && /\benglish\b/i.test(String(item.subtitleFileName || '')));
      });
      const langCounts = new Map<string, number>();
      for (const item of englishFiltered) {
        const code = normalizeCode(item.lang);
        const baseName = isEnCode(code) ? 'English' : SUB_LANG_LABELS[code] || code.toUpperCase();
        langCounts.set(baseName, (langCounts.get(baseName) || 0) + 1);
      }
      const seenPerLang = new Map<string, number>();
      captions = englishFiltered.map((item, idx) => {
        const code = normalizeCode(item.lang);
        const baseName = isEnCode(code) ? 'English' : SUB_LANG_LABELS[code] || code.toUpperCase();
        const totalForLang = langCounts.get(baseName) || 1;
        const ordinal = (seenPerLang.get(baseName) || 0) + 1;
        seenPerLang.set(baseName, ordinal);
        const label = totalForLang > 1 ? `${baseName} #${ordinal}` : baseName;
        const releaseParts = [item.releaseFormat, item.releaseGroup].filter((x) => typeof x === 'string' && x.trim());
        const release = releaseParts.join(' · ') || (typeof item.subtitleFileName === 'string' ? item.subtitleFileName : undefined);
        return {
          id: String(item.id || `sub-${idx}`),
          url: String(item.url),
          label,
          lang: isEnCode(code) ? 'en' : code,
          ...(release ? { release } : {}),
        };
      });
    }
  } catch {}

  captionCache.set(cacheKey, { at: Date.now(), captions });
  return captions;
}

function normalizeSrtTimestamp(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, '');
  const m = clean.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) return clean;
  const hh = (m[1] ?? '00').padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  const ss = m[3].padStart(2, '0');
  const ms = (m[4] ?? '000').padEnd(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function convertSubtitleTextToVtt(rawText: string): string {
  const clean = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!clean) return 'WEBVTT\n\n';
  if (/^WEBVTT\b/i.test(clean)) return clean + '\n';

  if (clean.includes('[Events]') && /^Dialogue:/m.test(clean)) {
    const cues: string[] = ['WEBVTT', ''];
    for (const line of clean.split('\n')) {
      if (!line.startsWith('Dialogue:')) continue;
      const parts = line.slice(9).split(',');
      if (parts.length < 10) continue;
      const start = normalizeSrtTimestamp(parts[1]);
      const end = normalizeSrtTimestamp(parts[2]);
      const text = parts
        .slice(9)
        .join(',')
        .replace(/\{[^}]*\}/g, '')
        .replace(/\\N/gi, '\n')
        .replace(/\\n/gi, '\n')
        .trim();
      if (text) cues.push(`${start} --> ${end}\n${text}\n`);
    }
    return cues.join('\n');
  }

  const blocks = clean.split(/\n{2,}/);
  const out: string[] = ['WEBVTT', ''];
  const timingRe =
    /^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})(.*)$/;

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    let idx = 0;
    while (idx < lines.length && /^\d+$/.test(lines[idx].trim())) idx++;
    if (idx >= lines.length) continue;
    const match = lines[idx].trim().match(timingRe);
    if (!match) continue;
    const start = normalizeSrtTimestamp(match[1]);
    const end = normalizeSrtTimestamp(match[2]);
    const settings = match[3]?.trim() ? ' ' + match[3].trim() : '';
    const payload = lines
      .slice(idx + 1)
      .join('\n')
      .replace(/\{\\an?\d+\}/gi, '')
      .replace(/<\/?(?:font|span)[^>]*>/gi, '')
      .trim();
    if (!payload) continue;
    out.push(`${start} --> ${end}${settings}\n${payload}\n`);
  }

  return out.join('\n');
}

export async function handleMovieCaptionProxy(request: Request): Promise<Response> {
  const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const reqUrl = new URL(request.url);
  const targetUrl = (reqUrl.searchParams.get('url') || '').trim();
  if (!targetUrl) {
    return new Response('WEBVTT\n\n', {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'text/vtt; charset=utf-8' },
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return new Response('Invalid URL', { status: 400, headers: corsHeaders });
  }

  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isDisallowedHost(parsed.hostname)) {
    return new Response('Disallowed caption URL', { status: 400, headers: corsHeaders });
  }

  try {
    const upstream = await fetch(targetUrl, {
      headers: { 'User-Agent': UA, Accept: '*/*' },
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });
    if (!upstream.ok) {
      return new Response('Upstream subtitle error', { status: upstream.status, headers: corsHeaders });
    }
    const buf = new Uint8Array(await upstream.arrayBuffer());
    let text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    if (text.includes('\uFFFD')) {
      try {
        text = new TextDecoder('windows-1252').decode(buf);
      } catch {}
    }
    const trimmed = text.trimStart();
    if (/^<!doctype/i.test(trimmed) || /^<html/i.test(trimmed)) {
      return new Response('Invalid subtitle response', { status: 502, headers: corsHeaders });
    }
    const vtt = convertSubtitleTextToVtt(text);
    return new Response(vtt, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/vtt; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (err: any) {
    return new Response(err?.message || 'Caption fetch failed', { status: 502, headers: corsHeaders });
  }
}
