// Fresh clone of https://github.com/x8rr/movies (src/server/x8rr/*.js,
// verbatim upstream provider modules) behind this app's contract:
// SSE progress, TMDB-runtime decoy rejection, edge-runtime subrequest
// subsetting, scan retry, and the stateless stream-through proxy
// (media stays on provider CDNs; nothing is hosted or stored here).

import { OWN_PROVIDERS, isSuspectHscowCamUrl } from './x8rrExtractors';
import { getImdbTitleDetails, isImdbId } from './imdbScraperService';
import { omdbGetTitleDetails } from './omdbService';
import { makeProviders, makeStandardFetcher, targets } from '@movie-web/providers';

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
  let hostname = '';
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {}
  if (hostname.endsWith('vidnest.fun')) {
    for (const have of Object.keys(out)) {
      const low = have.toLowerCase();
      if (low === 'referer' || low === 'origin') delete out[have];
    }
    return out;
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
  mediaTypes?: string[];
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
export async function resolveImdbIdFromTmdb(type: 'movie' | 'tv', tmdbId: string): Promise<string | null> {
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
        const parsedCheck = new URL(url);
        if (parsedCheck.hostname.toLowerCase().endsWith('vidnest.fun')) {
          return 'dead';
        }
        const mediaOrigin = parsedCheck.origin;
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

// @movie-web/providers exposes its actual registry through listSources() and
// listEmbeds(). A source scraper can return direct streams and/or embed URLs;
// every returned embed is then passed to runEmbedScraper(). This keeps the
// source and embed catalog automatic instead of maintaining a hardcoded list.
type PStreamSourceMeta = {
  id: string;
  name: string;
  rank?: number;
  type?: 'source' | 'embed';
  mediaTypes?: string[];
};

type PStreamControls = ReturnType<typeof makeProviders>;
let pstreamControlsPromise: Promise<PStreamControls> | null = null;
let pstreamRegistration: Promise<void> | null = null;
const PSTREAM_TASK_PREFIX = 'pstream-';
const PSTREAM_MEDIA_CACHE = new Map<string, { at: number; media: any }>();
const PSTREAM_MEDIA_INFLIGHT = new Map<string, Promise<any | null>>();
const PSTREAM_EMBED_METADATA = new Map<string, PStreamSourceMeta>();
const PSTREAM_MEDIA_CACHE_TTL = 60 * 60 * 1000;

function getPStreamControls(): Promise<PStreamControls> {
  if (!pstreamControlsPromise) {
    pstreamControlsPromise = Promise.resolve()
      .then(() =>
        makeProviders({
          fetcher: makeStandardFetcher(fetch),
          // ANY avoids hiding valid sources because of a browser/native target
          // mismatch. This server still performs its own stream verification.
          target: targets.ANY,
        })
      )
      .catch((error) => {
        pstreamControlsPromise = null;
        throw error;
      });
  }
  return pstreamControlsPromise;
}

function pstreamQualityLabel(raw: unknown): string | undefined {
  const value = String(raw ?? '').trim().toLowerCase();
  if (!value || value === 'unknown') return undefined;
  if (value === '4k' || value === '2160' || value === '2160p') return '4K (2160p)';
  if (/^(\d{3,4})p?$/.test(value)) return `${value.replace(/p$/, '')}p`;
  return value.toUpperCase();
}

function pstreamHeaders(stream: any): Record<string, string | null> | undefined {
  const merged = { ...(stream?.preferredHeaders || {}), ...(stream?.headers || {}) };
  const entries = Object.entries(merged).filter(
    ([, value]) => value === null || typeof value === 'string'
  ) as Array<[string, string | null]>;
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function pstreamCaptions(stream: any): MovieCaption[] | undefined {
  if (!Array.isArray(stream?.captions)) return undefined;
  const captions = stream.captions
    .filter((caption: any) => caption && isValidMediaUrl(caption.url))
    .map((caption: any, index: number) => {
      const lang = String(caption.language || caption.lang || 'und');
      return {
        id: String(caption.id || `pstream-caption-${index}`),
        url: String(caption.url),
        label: lang.toUpperCase() === 'UND' ? 'Subtitles' : lang,
        lang,
        source: 'P-Stream',
      };
    });
  return captions.length ? captions : undefined;
}

function convertPStreamStream(
  rawStream: any,
  providerId: string,
  providerName: string
): MovieStream[] {
  if (!rawStream || typeof rawStream !== 'object') return [];
  const type = String(rawStream.type || '').toLowerCase();
  const headers = pstreamHeaders(rawStream);
  const captions = pstreamCaptions(rawStream);
  const output: MovieStream[] = [];

  if (type === 'hls' || typeof rawStream.playlist === 'string') {
    const url = String(rawStream.playlist || rawStream.url || '').trim();
    if (isValidMediaUrl(url)) {
      output.push({ url, type: 'hls', provider: providerId, providerName, headers, captions });
    }
    return output;
  }

  if (type === 'file' && rawStream.qualities && typeof rawStream.qualities === 'object') {
    for (const [qualityKey, file] of Object.entries(rawStream.qualities) as Array<[string, any]>) {
      const url = String(file?.url || '').trim();
      if (!isValidMediaUrl(url)) continue;
      output.push({
        url,
        type: 'file',
        provider: providerId,
        providerName,
        quality: pstreamQualityLabel(qualityKey),
        headers: { ...(headers || {}), ...(file?.headers || {}) },
        captions,
      });
    }
    return output;
  }

  // Compatibility for a provider returning a direct URL without the current
  // Stream discriminant. Only accept explicit media-looking URLs.
  const directUrl = String(rawStream.url || '').trim();
  if (isValidMediaUrl(directUrl)) {
    output.push({
      url: directUrl,
      type: /\.m3u8(?:$|[?#])/i.test(directUrl) ? 'hls' : 'file',
      provider: providerId,
      providerName,
      quality: pstreamQualityLabel(rawStream.quality),
      headers,
      captions,
    });
  }
  return output;
}

async function buildPStreamMedia(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<any | null> {
  const id = String(tmdbId || '').trim();
  if (!/^\d+$/.test(id)) return null;
  const seasonNumber = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const episodeNumber = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cacheKey = `${type}:${id}:${seasonNumber ?? ''}:${episodeNumber ?? ''}`;
  const cached = PSTREAM_MEDIA_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < PSTREAM_MEDIA_CACHE_TTL) return cached.media;

  const pending = PSTREAM_MEDIA_INFLIGHT.get(cacheKey);
  if (pending) return pending;

  const request = buildPStreamMediaUncached(
    type,
    id,
    seasonNumber,
    episodeNumber,
    cacheKey
  ).finally(() => PSTREAM_MEDIA_INFLIGHT.delete(cacheKey));
  PSTREAM_MEDIA_INFLIGHT.set(cacheKey, request);
  return request;
}

async function buildPStreamMediaUncached(
  type: 'movie' | 'tv',
  id: string,
  seasonNumber: number | undefined,
  episodeNumber: number | undefined,
  cacheKey: string
): Promise<any | null> {
  const endpoint = type === 'movie' ? `movie/${id}` : `tv/${id}`;
  const detailUrl = `https://api.themoviedb.org/3/${endpoint}?api_key=${encodeURIComponent(tmdbKey())}`;
  const detailsPromise = (async () => {
    try {
      const response = await fetch(detailUrl, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(6500),
      });
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  })();
  const imdbPromise = resolveImdbIdFromTmdb(type, id).catch(() => null);
  const seasonPromise = type === 'tv'
    ? (async () => {
        try {
          const response = await fetch(
            `https://api.themoviedb.org/3/tv/${id}/season/${seasonNumber}?api_key=${encodeURIComponent(tmdbKey())}`,
            { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) }
          );
          return response.ok ? await response.json() : null;
        } catch {
          return null;
        }
      })()
    : Promise.resolve(null);

  const [details, imdbId, seasonDetails] = await Promise.all([
    detailsPromise,
    imdbPromise,
    seasonPromise,
  ]);
  let title = String(type === 'movie' ? details?.title || details?.original_title || '' : details?.name || details?.original_name || '').trim();
  let releaseDate = String(type === 'movie' ? details?.release_date || '' : details?.first_air_date || '');
  if (!title && imdbId) {
    const [omdb, imdb] = await Promise.all([
      omdbGetTitleDetails(imdbId).catch(() => null),
      getImdbTitleDetails(imdbId).catch(() => null),
    ]);
    title = String((omdb as any)?.title || (imdb as any)?.title || '').trim();
    const year = String((omdb as any)?.year || (imdb as any)?.year || '');
    if (year) releaseDate = `${year}-01-01`;
  }
  if (!title) return null;
  const releaseYear = Number(releaseDate.slice(0, 4)) || 0;
  const media: any = {
    type: type === 'movie' ? 'movie' : 'show',
    title,
    releaseYear,
    tmdbId: id,
    ...(imdbId ? { imdbId } : {}),
  };

  if (type === 'tv') {
    const episodeDetails = Array.isArray(seasonDetails?.episodes)
      ? seasonDetails.episodes.find((item: any) => Number(item?.episode_number) === episodeNumber)
      : null;
    media.season = {
      number: seasonNumber,
      ...(seasonDetails?.id ? { tmdbId: String(seasonDetails.id) } : {}),
    };
    media.episode = {
      number: episodeNumber,
      ...(episodeDetails?.id ? { tmdbId: String(episodeDetails.id) } : {}),
    };
  }

  PSTREAM_MEDIA_CACHE.set(cacheKey, { at: Date.now(), media });
  if (PSTREAM_MEDIA_CACHE.size > 300) {
    const oldest = PSTREAM_MEDIA_CACHE.keys().next().value;
    if (oldest) PSTREAM_MEDIA_CACHE.delete(oldest);
  }
  return media;
}

async function extractPStreamSource(
  controls: PStreamControls,
  source: PStreamSourceMeta,
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const media = await buildPStreamMedia(type, tmdbId, season, episode);
  if (!media) return [];
  const requiredMediaType = type === 'movie' ? 'movie' : 'show';
  if (
    Array.isArray(source.mediaTypes) &&
    source.mediaTypes.length &&
    !source.mediaTypes.includes(requiredMediaType) &&
    !(type === 'tv' && source.mediaTypes.includes('tv'))
  ) {
    return [];
  }

  const result: any = await withTimeout<any>(
    Promise.resolve().then(() => controls.runSourceScraper({ id: source.id, media })),
    8500,
    null
  );
  if (!result) return [];

  const output: MovieStream[] = [];
  const sourceProviderId = `${PSTREAM_TASK_PREFIX}${source.id}`;
  const sourceProviderName = String(source.name || source.id);
  if (result.stream) {
    output.push(...convertPStreamStream(result.stream, sourceProviderId, sourceProviderName));
  }

  const embeds = Array.isArray(result.embeds) ? result.embeds : [];
  if (embeds.length) {
    const embedResults = await Promise.all(
      embeds.map(async (embed: any) => {
        const embedId = String(embed?.embedId || '').trim();
        const embedUrl = String(embed?.url || '').trim();
        if (!embedId || !isValidMediaUrl(embedUrl)) return [] as MovieStream[];
        const meta =
          PSTREAM_EMBED_METADATA.get(embedId) ||
          (controls.getMetadata(embedId) as PStreamSourceMeta | null);
        if (meta?.type && meta.type !== 'embed') return [] as MovieStream[];
        const embedOutput: any = await withTimeout<any>(
          Promise.resolve().then(() => controls.runEmbedScraper({ id: embedId, url: embedUrl })),
          6500,
          null
        );
        if (!embedOutput?.stream) return [] as MovieStream[];
        const embedName = String(meta?.name || embedId);
        const providerId = `${sourceProviderId}-${embedId}`;
        const providerName = `${sourceProviderName} / ${embedName}`;
        return convertPStreamStream(embedOutput.stream, providerId, providerName);
      })
    );
    for (const streams of embedResults) output.push(...streams);
  }
  return output;
}

async function ensurePStreamRegistered(): Promise<void> {
  if (!pstreamRegistration) {
    pstreamRegistration = (async () => {
      const controls = await getPStreamControls();
      const sources = (controls.listSources() || []) as PStreamSourceMeta[];
      const embeds = (controls.listEmbeds() || []) as PStreamSourceMeta[];
      PSTREAM_EMBED_METADATA.clear();
      for (const embed of embeds) {
        if (embed?.id) PSTREAM_EMBED_METADATA.set(String(embed.id), embed);
      }
      // listSources() is already ordered by the package's source ranking.
      // All discovered sources are registered; the first ranked group gets
      // the first scan wave and the remainder is automatically scanned next.
      for (let index = 0; index < sources.length; index++) {
        const source = sources[index];
        if (!source?.id) continue;
        const sourceId = String(source.id);
        const taskId = `${PSTREAM_TASK_PREFIX}${sourceId}`;
        if (EXTRA_PROVIDERS.has(taskId)) continue;
        const task: ProviderTask = {
          id: taskId,
          name: String(source.name || sourceId),
          timeout: 10_500,
          wave: index < 16 ? 1 : 2,
          mediaTypes: Array.isArray(source.mediaTypes) ? source.mediaTypes : undefined,
          extract: (type, tmdbId, season, episode) =>
            extractPStreamSource(controls, source, type, tmdbId, season, episode),
        };
        EXTRA_PROVIDERS.set(task.id, task);
      }
    })().catch((error) => {
      pstreamRegistration = null;
      throw error;
    });
  }
  return pstreamRegistration;
}

// The ONLY movie servers allowed to run or be listed. Everything else is
// deleted (filtered out of the registry, active pool and cached streams).
export interface AllowedMovieServer {
  id: string;
  name: string;
  match: RegExp;
}

export const ALLOWED_MOVIE_SERVERS: AllowedMovieServer[] = [
  { id: 'cinesrc', name: 'Cinesrc', match: /cinesrc/i },
  { id: 'flixhq', name: 'FlixHQ', match: /flixhq/i },
  { id: 'vidfast', name: 'VidFast', match: /vidfast/i },
  { id: 'vidcore', name: 'VidCore', match: /vidcore/i },
  { id: 'vidup', name: 'VidUp', match: /vidup/i },
  { id: 'vidlink', name: 'VidLink', match: /vidlink/i },
  { id: 'hexa', name: 'Hexa', match: /hexa/i },
];

export function matchAllowedMovieServer(p: { id: string; name?: string }): AllowedMovieServer | null {
  const id = String(p.id || '');
  if (!id) return null;
  const hay = `${id} ${p.name || ''}`;
  const named = ALLOWED_MOVIE_SERVERS.find(
    (s) => s.id === id.toLowerCase() || s.match.test(hay)
  );
  return named || { id, name: p.name || id, match: /^$/ };
}

export function isAllowedMovieStream(s: MovieStream): boolean {
  return Boolean(s && matchAllowedMovieServer({ id: s.provider || '', name: s.providerName || '' }));
}

function canonicalizeStreamForServer(s: MovieStream): MovieStream {
  const def = matchAllowedMovieServer({ id: s.provider || '', name: s.providerName || '' });
  if (!def) return s;
  return { ...s, provider: def.id, providerName: def.name };
}

export function registerExtraMovieProviders(
  tasks: ProviderTask[],
  hooks?: { discoverXpassBuilds?: () => Promise<string[]> }
) {
  void hooks;
  for (const task of tasks) {
    if (!matchAllowedMovieServer(task)) continue;
    EXTRA_PROVIDERS.set(task.id, task);
  }
}

// Compat no-op: the fresh engine registers everything internally now.
export function registerDefaultNodeProviders(_tasks: ProviderTask[]): void {}

function getAllTasks(type: 'movie' | 'tv'): ProviderTask[] {
  const byId = new Map<string, ProviderTask>();
  for (const t of OWN_PROVIDERS) byId.set(t.id, t);
  for (const t of EXTRA_PROVIDERS.values()) byId.set(t.id, t);
  const requestedType = type === 'movie' ? 'movie' : 'show';
  return [...byId.values()].filter(
    (task) => !task.mediaTypes?.length || task.mediaTypes.includes(requestedType) || (type === 'tv' && task.mediaTypes.includes('tv'))
  );
}

// Only block known-broken/spam IDs while keeping the full MovieWeb + MZ server pool available.
const DEAD_LEGACY_PROVIDER_REGEX = /^(?:mwsrc-wecima|mzsrc-wecima|mwsrc-hdrezka|mzsrc-hdrezka|mwsrc-tugaflix|mzsrc-tugaflix|mwsrc-frembed|mzsrc-frembed|mwsrc-wiflix|mzsrc-wiflix|mwsrc-coflix|mzsrc-coflix)$/i;
const PROVIDER_HEALTH = new Map<string, { cooldownUntil: number; fails: number }>();
const MAX_CONCURRENT_DESKTOP = 20;
const MAX_CONCURRENT_EDGE = 8;

const FAST_POOL_PROVIDER_IDS = [
  'vn-flixhq',
  'vidprime',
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
  'vn-ophim',
  'vn-allmovies',
  'vn-zeta',
  'vn-hollymoviehd',
  'xpass',
  'vidlink',
  'vidsrc',
  'vidsrc-scraper',
  'autoembed',
  'vidspark',
  'mw-vixsrc',
  'mw-vidrock-nova',
  'mw-vidrock-atlas',
  'mw-vidrock-astra',
  'mw-vidrock-orion',
  'mw-vidrock-luna',
  'mw-vidrock-lyra',
  'mw-vidrock-elara',
  'mw-vidrock-vega',
  'mw-vidprime-titan',
  'mw-vidprime-helix',
  'mw-vidprime-prime',
  'mw-vidprime-orion',
  'mw-vidzee-english',
  'mw-vidlink',
  'mw-vidlink-hevc',
  'mw-vidlink-hd',
  'mwsrc-lookmovie',
  'mwsrc-showbox',
  'mwsrc-flixhq',
  'mwsrc-zoechip',
  'mwsrc-vidsrcsu',
  'mwsrc-autoembed',
  'mwsrc-soapertv',
  'mwsrc-nepu',
  'mwsrc-ridomovies',
  'mwsrc-fsharetv',
  'mzsrc-cloudnestra',
  'mzsrc-rgshows',
  'mzsrc-vidnest',
];

function getActiveProviders(type: 'movie' | 'tv', requestedProvider?: string): ProviderTask[] {
  const ordered = getAllTasks(type)
    .filter(
      (p) =>
        !DEAD_LEGACY_PROVIDER_REGEX.test(p.id) &&
        !SERVER_BLACKLIST.has(p.id) &&
        (NON_ENGLISH_NAME_REGEX.test(`${p.id} ${p.name}`) === false)
    )
    .sort(
      (a, b) =>
        (PROVIDER_HEALTH.get(a.id)?.fails || 0) - (PROVIDER_HEALTH.get(b.id)?.fails || 0)
    );
  const filter = (requestedProvider || '').trim().toLowerCase();
  if (filter && filter !== 'auto' && filter !== 'all') {
    const exact = ordered.filter(
      (p) => p.id.toLowerCase() === filter || p.name.toLowerCase() === filter
    );
    if (exact.length > 0) return exact;
    // Server-name fragments (e.g. "flixhq", "vidfast") -> every task with that name.
    const byName = ordered.filter((p) =>
      `${p.id} ${p.name}`.toLowerCase().includes(filter.replace(/^srv-/, ''))
    );
    if (byName.length > 0) return byName;
    return [];
  }
  return ordered;
}

// Servers that proved broken/unusable from this deployment are deleted here
// at runtime and skipped for subsequent movies.
const SERVER_BLACKLIST = new Set<string>();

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
  // Additional MovieWeb source mirrors / nodes (+70 servers).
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
  'mw-vidrock-4k',
  'mw-vidprime-titan',
  'mw-vidprime-helix',
  'mw-vidprime-prime',
  'mw-vidprime-orion',
  'mw-vidprime-nova',
  'mw-vidprime-atlas',
  'mw-vidprime-lyra',
  'mw-vidprime-zenith',
  'mw-vidlink',
  'mw-vidlink-hevc',
  'mw-vidlink-hd',
  'mw-vidlink-sd',
  'mw-vidlink-4k',
  'mw-2embed-server-vrs2-english',
  'mw-2embed-server-vrh1-english',
  'mw-2embed-server-xpt1',
  'mw-2embed-server-xpt2',
  'mw-2embed-server-xpk',
  'mw-2embed-vrs2',
  'mw-2embed-vrh1',
  'mw-2embed-vip',
  'mw-2embed-filemoon',
  'mw-2embed-streamwish',
  'mw-2embed-voe',
  'mw-2embed-vidhide',
  'mw-2embed-mixdrop',
  'mw-2embed-dood',
  'mw-2embed-streamtape',
  'mw-2embed-vidmoly',
  'mw-2embed-streamwish-2',
  'mw-2embed-filemoon-2',
  'mw-2embed-server-vip',
  'mw-2embed-upcloud',
  'mw-2embed-vidcloud',
  'mw-2embed-vidplay',
  'mw-2embed-turbovid',
  'mw-2embed-dropload',
  'mw-2embed-filelions',
  'mw-2embed-mp4upload',
  'mw-2embed-lulustream',
  'mw-2embed-hydrax',
  'mw-vn-flixhq-4k',
  'mw-vn-flixhq-1080p',
  'mw-vn-flixhq-master',
  'mw-vn-primesrc-filemoon',
  'mw-vn-primesrc-voe',
  'mw-vn-primesrc-luluvdoo',
  'mw-vn-primesrc-vidara',
  'mw-vn-primesrc-streamwish',
  'mw-vn-primesrc-mixdrop',
  'mw-vn-primesrc-streamtape',
  'mw-vn-primesrc-dood',
  'mw-vn-primesrc-vidmoly',
  'mw-vn-primesrc-vinovo',
  'mw-vn-flixhq',
  'mw-vn-yflix',
  'mw-vn-rogflix',
  'mw-vn-ophim',
  'mw-vn-vidzee',
  'mw-vn-vidlink',
  'mw-vn-allmovies',
  'mw-vn-zeta',
  'mw-vn-hollymoviehd',
  'mw-vn-vidlink-4k',
  'mw-vn-primesrc-4k',
  'mw-vn-rogflix-4k',
  'mw-vn-yflix-4k',
  'mw-vn-vidzee-4k',
  'mw-vn-zeta-4k',
  'mw-vn-hollymoviehd-4k',
]);

export function listMovieProviders(): Array<{ id: string; name: string; sourceProvider?: string }> {
  const seen = new Set<string>();
  const out: Array<{ id: string; name: string; sourceProvider: string }> = [];
  const edge = isEdgeWorkerRuntime();
  for (const p of getAllTasks('movie')) {
    if (seen.has(p.id)) continue;
    if (DEAD_LEGACY_PROVIDER_REGEX.test(p.id) || SERVER_BLACKLIST.has(p.id)) continue;
    if (NON_ENGLISH_NAME_REGEX.test(`${p.id} ${p.name}`)) continue;
    if (edge && (p.id === 'cinesrc' || p.id === 'vidlink') ) continue;
    seen.add(p.id);
    out.push({ id: p.id, name: p.name, sourceProvider: p.id });
  }
  return out;
}

// Full movie-server registration for NON-edge runtimes (Render / local
// Node): MovieWeb-wrapped tasks + VidLink + Promox/VidNest + all MovieWeb sources + MZ providers.
let moviewebRegistration: Promise<void> | null = null;
function ensureMoviewebRegistered(): Promise<void> {
  if (!moviewebRegistration) {
    moviewebRegistration = (async () => {
      // Register EVERY server source we know about; the ones that fail get
      // automatically pruned below instead of being hand-picked up front.
      const modules: Array<{ load: () => Promise<any>; pick: (m: any) => any[] }> = [
        { load: () => import('./customProviders'), pick: (m) => m.CUSTOM_PROVIDER_TASKS || [] },
        {
          load: () => import('./vidnestExtractors'),
          pick: (m) => m.VIDNEST_PROVIDERS || [],
        },
        {
          load: () => import('./vidsrcScraper'),
          pick: (m) => (m.VIDSRC_SCRAPER_PROVIDER ? [m.VIDSRC_SCRAPER_PROVIDER] : []),
        },
        {
          load: () => import('./vidsrcTsScraper'),
          pick: (m) => (m.VIDSRC_TS_PROVIDER ? [m.VIDSRC_TS_PROVIDER] : []),
        },
        {
          load: () => import('./moviewebProviders'),
          pick: (m) => m.MOVIEWEB_PROVIDERS || [],
        },
        {
          load: () => import('./vidlinkExtractor'),
          pick: (m) => (m.VIDLINK_PROVIDER ? [m.VIDLINK_PROVIDER] : []),
        },
        {
          load: () => import('./moviewebAllProviders'),
          pick: (m) => m.MOVIEWEB_ALL_TASKS || [],
        },
        {
          load: () => import('./mzProviders'),
          pick: (m) => m.MZ_ALL_TASKS || [],
        },
      ];
      await Promise.all([
        ...modules.map(async (mod) => {
          try {
            const m = await mod.load();
            for (const t of mod.pick(m)) {
              if (t?.id && !DEAD_LEGACY_PROVIDER_REGEX.test(t.id)) EXTRA_PROVIDERS.set(t.id, t);
            }
          } catch {}
        }),
        ensurePStreamRegistered().catch(() => {}),
      ]);
      if (!EXTRA_PROVIDERS.size) moviewebRegistration = null;
    })();
  }
  return moviewebRegistration;
}

// Live list of every configured server ID and name (for GET /api/sources).
export async function listMovieSourcesAsync(): Promise<Array<{ id: string; name: string }>> {
  await ensureMoviewebRegistered().catch(() => {});
  const local = listMovieProviders().map(({ id, name }) => ({ id, name }));
  const remoteUrls = String(
    (typeof process !== 'undefined' && process.env && (process.env.SOURCES_API_URL || process.env.X8RR_SOURCES_URL)) || ''
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!remoteUrls.length) return local;
  const seen = new Set(local.map((s) => s.id));
  await Promise.all(
    remoteUrls.map(async (base) => {
      try {
        const url = base.endsWith('/api/sources') ? base : `${base.replace(/\/+$/, '')}/api/sources`;
        const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (!r.ok) return;
        const data: any = await r.json();
        const rows = Array.isArray(data) ? data : data?.sources || data?.providers || [];
        for (const row of rows) {
          const item = typeof row === 'string' ? { id: row, name: row } : { id: String(row?.id || row?.name || ''), name: String(row?.name || row?.id || '') };
          if (!item.id || seen.has(item.id)) continue;
          seen.add(item.id);
          local.push(item);
        }
      } catch {}
    })
  );
  return local;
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
  const RELIABLE_PRIMARY_RE = /^(?:vn-flixhq|vn-vidlink|vidlink|vixsrc|vidprime|vidrock|twoembed|vn-primesrc|xpass|vidsrc-ts)/i;
  const rank = (s: MovieStream): number => {
    const label = `${s.quality || ''} ${s.providerName || ''}`.toLowerCase();
    let r = 3;
    if (/\b(4k|2160p?)\b/.test(label)) r = 0;
    else if (/\b1080p?\b/.test(label)) r = 1;
    else if (/\b(hd|720p?)\b/.test(label)) r = 2;
    if (s.englishVerified) r -= 0.25;
    if (Array.isArray(s.captions) && s.captions.length > 0) r -= 0.3;
    if (RELIABLE_PRIMARY_RE.test(s.provider || '')) r -= 0.2;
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
    const cacheKey = streamCache.has(key)
      ? key
      : providerScope === 'all' && streamCache.has(fullAutoKey)
        ? fullAutoKey
        : null;
    const hit = cacheKey ? streamCache.get(cacheKey) : undefined;
    if (hit && Date.now() - hit.at < CACHE_TTL) {
      // Delete cached servers that are no longer allowed for this movie.
      const filtered = hit.streams
        .filter(isAllowedMovieStream)
        .map(canonicalizeStreamForServer);
      const stillAllowed = filtered.length === hit.streams.length && filtered.length > 0;
      const streams = stillAllowed ? filtered : sortAndDedupeStreams(filtered);
      if (cacheKey) streamCache.set(cacheKey, { at: hit.at, streams });
      const first = streams[0];
      if (first) {
        emit({
          phase: first.provider.startsWith('pstream-') ? 'pstream' : 'fallback',
          providerId: first.provider,
          providerName: first.providerName,
          state: 'connected',
          message: `Connected to ${first.providerName}`,
        });
        return streams;
      }
      if (cacheKey) streamCache.delete(cacheKey);
    }
  }

  await ensureMoviewebRegistered();
  const scoped = providerScope !== 'all';
  let allProviders = getActiveProviders(type, providerScope);
  if (edge) {
    // CineSrc needs node:vm + happy-dom, which only exist on Node servers.
    allProviders = allProviders.filter((p) => p.id !== 'cinesrc' && matchAllowedMovieServer(p));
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

  const executeBatch = (batch: ProviderTask[], phase: 'pstream' | 'fallback', waveBudgetMs: number, onLive: (p: ProviderTask) => void, signal?: AbortSignal) => {
    const limit = edge ? MAX_CONCURRENT_EDGE : MAX_CONCURRENT_DESKTOP;
    const now = Date.now();
    // Skip providers currently in short failure cooldown unless the user explicitly picked one server
    const runnable = scoped
      ? batch
      : batch.filter((p) => {
          const h = PROVIDER_HEALTH.get(p.id);
          return !h || h.cooldownUntil <= now;
        });
    const queue = [...runnable];
    const runOne = (provider: ProviderTask) => {
      const providerIndex = allProviders.indexOf(provider);
      const idx = providerIndex >= 0 ? providerIndex : 0;
      const perProviderBudget = Math.min(provider.timeout ?? 10_500, Math.max(4_500, Math.min(waveBudgetMs, 11_000)));
      return withTimeout(
        Promise.resolve()
          .then(async () => {
            if (options?.signal?.aborted || signal?.aborted) return;
            emit({ phase, providerId: provider.id, providerName: provider.name, state: 'connecting', message: `Connecting to ${provider.name}...` });
            const providerTargetId =
              rawIsImdb && (provider.id === 'vidsrc-scraper' || provider.id === 'twoembed')
                ? rawId.toLowerCase()
                : cleanId;
            const extracted = await provider.extract(type, providerTargetId, cleanSeason, cleanEpisode);
            if (options?.signal?.aborted || signal?.aborted) return;
            if (!Array.isArray(extracted) || !extracted.length) {
              const prev = PROVIDER_HEALTH.get(provider.id) || { cooldownUntil: 0, fails: 0 };
              const fails = prev.fails + 1;
              if (fails >= 5) SERVER_BLACKLIST.add(provider.id);
              PROVIDER_HEALTH.set(provider.id, { fails, cooldownUntil: fails >= 2 ? Date.now() + Math.min(45_000 * (fails - 1), 180_000) : 0 });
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
            let edgeVariantBudget = 6;
            await Promise.all(
              extracted.map(async (stream, si) => {
                if (!stream || !isValidMediaUrl(stream.url)) return;
                const deepCheck = !edge || edgeVariantBudget-- > 0;
                const { verdict, variants } = await checkStreamAlive(stream, deepCheck);
                if (verdict === 'live') {
                  PROVIDER_HEALTH.delete(provider.id);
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
            const prev = PROVIDER_HEALTH.get(provider.id) || { cooldownUntil: 0, fails: 0 };
            const fails = prev.fails + 1;
            if (fails >= 5) SERVER_BLACKLIST.add(provider.id);
            PROVIDER_HEALTH.set(provider.id, { fails, cooldownUntil: fails >= 2 ? Date.now() + Math.min(45_000 * fails, 180_000) : 0 });
            emit({ phase, providerId: provider.id, providerName: provider.name, state: 'unavailable', message: `${provider.name}: error — ${err?.message || 'request failed'}` });
          }),
        perProviderBudget,
        undefined
      );
    };
    const workerCount = Math.min(limit, Math.max(1, queue.length));
    const workers = Array.from({ length: workerCount }, async () => {
      while (queue.length > 0 && !options?.signal?.aborted && !signal?.aborted) {
        const next = queue.shift();
        if (!next) break;
        await runOne(next);
      }
    });
    return workers;
  };

  const runBatch = async (batch: ProviderTask[], phase: 'pstream' | 'fallback', deadlineMs: number, graceMs: number, earlyDoneLive: number) => {
    if (!batch.length || options?.signal?.aborted) return;
    const liveIds = new Set<string>();
    let lastPartialAt = 0;
    let onHit = () => {};
    const waveAbort = new AbortController();
    const tasks = executeBatch(batch, phase, deadlineMs, (prov) => {
      liveIds.add(prov.id);
      const partial = collectLiveOnly();
      if (partial.length) {
        try {
          options?.onPartialStreams?.(partial);
        } catch {}
      }
      onHit();
    }, waveAbort.signal);
    await new Promise<void>((resolve) => {
      let finished = false;
      let graceTimer: ReturnType<typeof setTimeout> | null = null;
      let hardTimer: ReturnType<typeof setTimeout>;
      const finish = () => {
        if (finished) return;
        finished = true;
        waveAbort.abort();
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

  const isFastWave1 = (provider: ProviderTask) =>
    ALLOWED_MOVIE_SERVERS.some((server) =>
      server.id === provider.id.toLowerCase() || server.match.test(`${provider.id} ${provider.name}`)
    ) ||
    FAST_WAVE1_IDS.has(provider.id) ||
    provider.wave === 1;

  const isSrvAlias = /^srv-\d+$/i.test(cleanProvider);
  const runWaves = async () => {
    const wave1 = scoped ? allProviders : allProviders.filter(isFastWave1);
    const wave2 = scoped ? [] : allProviders.filter((p) => !isFastWave1(p));
    if (wave1.length) {
      const scopedDeadline = isSrvAlias ? 9_500 : (edge ? 20_000 : 16_000);
      await runBatch(wave1, 'pstream', scoped ? scopedDeadline : Math.round(16_000 * edgeScale), scoped ? 350 : 7_500, scoped ? 1 : 14);
    }
    if (!scoped && collectLiveOnly().length < 18 && wave2.length && !options?.signal?.aborted) {
      emit({ phase: 'fallback', providerId: firstTask.id, providerName: firstTask.name, state: 'connecting', message: 'Searching deeper servers...' });
      await runBatch(wave2, 'fallback', Math.round(13_000 * edgeScale), 4_500, 14);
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

// Small in-memory cache for already-fetched segments & playlists so seeking
// (scrubbing) back and forth does not re-download the same media bytes.
interface CachedMediaChunk {
  at: number;
  status: number;
  contentType: string;
  contentRange?: string;
  body: Uint8Array;
}
const proxyMediaCache = new Map<string, CachedMediaChunk>();
let proxyMediaCacheBytes = 0;
const PROXY_CACHE_MAX_BYTES = 96 * 1024 * 1024;
const PROXY_CACHE_TTL = 45_000;

function cacheGetMedia(key: string): CachedMediaChunk | null {
  const hit = proxyMediaCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > PROXY_CACHE_TTL) {
    proxyMediaCache.delete(key);
    proxyMediaCacheBytes -= hit.body.byteLength;
    return null;
  }
  return hit;
}

function cachePutMedia(key: string, entry: Omit<CachedMediaChunk, 'at'>): void {
  const size = entry.body.byteLength;
  if (size > 4 * 1024 * 1024) return;
  while (proxyMediaCacheBytes + size > PROXY_CACHE_MAX_BYTES && proxyMediaCache.size) {
    const oldestKey = proxyMediaCache.keys().next().value as string | undefined;
    if (!oldestKey) break;
    const old = proxyMediaCache.get(oldestKey);
    proxyMediaCache.delete(oldestKey);
    if (old) proxyMediaCacheBytes -= old.body.byteLength;
  }
  proxyMediaCache.set(key, { ...entry, at: Date.now() });
  proxyMediaCacheBytes += size;
}

function mediaResponseFromCache(entry: CachedMediaChunk, corsHeaders: Record<string, string>, isPlaylist: boolean): Response {
  const h: Record<string, string> = {
    ...corsHeaders,
    'Content-Type': entry.contentType || (isPlaylist ? 'application/vnd.apple.mpegurl' : 'application/octet-stream'),
    'Content-Length': String(entry.body.byteLength),
    'Accept-Ranges': 'bytes',
    'X-Proxy-Cache': 'HIT',
  };
  if (entry.contentRange) h['Content-Range'] = entry.contentRange;
  const copy = new Uint8Array(entry.body.byteLength);
  copy.set(entry.body);
  return new Response(copy, { status: entry.status, headers: h });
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
    const OPEN_ENDED_CHUNK = 4 * 1024 * 1024;
    const end = rangeMatch[2]
      ? Math.min(Number(rangeMatch[2]), start + MAX_CHUNK - 1)
      : start + OPEN_ENDED_CHUNK - 1;
    headers.Range = `bytes=${start}-${end}`;
  } else if (reqRange) {
    headers.Range = reqRange;
  }

  const cacheKey = `${targetUrl}|${reqRange || ''}|${headers.Referer || ''}`;
  const cached = cacheGetMedia(cacheKey);
  if (cached) {
    return mediaResponseFromCache(cached, corsHeaders, cached.contentType.includes('mpegurl'));
  }

  const controller = new AbortController();
  const onClientAbort = () => controller.abort();
  if (request.signal?.aborted) {
    controller.abort();
  } else {
    request.signal?.addEventListener('abort', onClientAbort, { once: true });
  }
  const isVidnestTarget = parsed.hostname.toLowerCase().endsWith('vidnest.fun');
  const timer = setTimeout(() => controller.abort(), isVidnestTarget ? 22000 : 28000);
  // Header-profile fallback: if the extractor (player-origin) profile is
  // 401/403'd — common from CF egress IPs — retry once with media-origin
  // Referer/Origin before giving up. Segment calls are separate Worker
  // invocations, so the extra subrequest stays within budget.
  let activeHeaders = headers;
  try {
    let r: Response | null = null;
    const mediaOrigin = parsed.origin;
    const primaryIsMediaProfile =
      isVidnestTarget ||
      (headers.Referer === mediaOrigin + '/' && headers.Origin === mediaOrigin);
    for (let attempt = 0; attempt < 3; attempt++) {
      if (controller.signal.aborted) break;
      const useHeaders =
        attempt === 2
          ? { ...headers, Referer: mediaOrigin + '/', Origin: mediaOrigin }
          : headers;
      if (attempt === 2) {
        if (primaryIsMediaProfile) break;
        activeHeaders = useHeaders;
      }
      try {
        if (!isEdgeWorkerRuntime()) {
          const impit = await getEngineImpitClient();
          if (impit) {
            r = await impit.fetch(targetUrl, { headers: useHeaders, redirect: 'follow', signal: controller.signal });
          }
        }
        if (!controller.signal.aborted && (!r || (!r.ok && (r.status === 401 || r.status === 403)))) {
          r?.body?.cancel().catch(() => {});
          r = await fetch(targetUrl, { headers: useHeaders, redirect: 'follow', signal: controller.signal });
        }
      } catch (fetchErr) {
        if (controller.signal.aborted) throw fetchErr;
        try {
          r = await fetch(targetUrl, { headers: useHeaders, redirect: 'follow', signal: controller.signal });
        } catch {}
        if (!r) {
          if (attempt === 2 || controller.signal.aborted) throw fetchErr;
          await new Promise((resolve) => setTimeout(resolve, 250));
          continue;
        }
      }
      if (!r) break;
      if (r.ok) break;
      const status = r.status;
      r.body?.cancel().catch(() => {});
      if (controller.signal.aborted) break;
      if (status === 401 || status === 403 || status === 407) {
        if (!primaryIsMediaProfile && attempt < 2) {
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
    if (controller.signal.aborted) {
      r?.body?.cancel().catch(() => {});
      return new Response(null, { status: 499, headers: corsHeaders });
    }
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

      // Cache VOD playlists so seeking (which re-reads the media playlist) is instant.
      if (text.includes('#EXT-X-ENDLIST') || /#EXT-X-PLAYLIST-TYPE:VOD/i.test(text)) {
        cachePutMedia(cacheKey, {
          status: 200,
          contentType: 'application/vnd.apple.mpegurl',
          body: new TextEncoder().encode(text),
        });
      }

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
        controller.abort();
        reader?.cancel().catch(() => {});
      },
    });

    // Cache complete segments (≤4MB, full 200 responses) for fast seeking.
    const clen = Number(outHeaders.get('content-length') || '0');
    if (r.status === 200 && !reqRange && clen <= 4 * 1024 * 1024) {
      try {
        const buf = await new Response(bodyStream).arrayBuffer();
        const bytes = new Uint8Array(buf);
        if (bytes.byteLength && (!clen || bytes.byteLength === clen)) {
          cachePutMedia(cacheKey, {
            status: 200,
            contentType: outHeaders.get('content-type') || 'application/octet-stream',
            body: bytes,
          });
          const h: Record<string, string> = {};
          outHeaders.forEach((v, k) => { h[k] = v; });
          h['Content-Length'] = String(bytes.byteLength);
          return new Response(bytes, { status: 200, headers: h });
        }
      } catch {}
    }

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

async function resolveImdbIdByTitle(type: 'movie' | 'tv', title: string): Promise<string | null> {
  const cleanTitle = title.trim();
  if (!cleanTitle) return null;
  const order: Array<'series' | 'movie'> = type === 'tv' ? ['series', 'movie'] : ['movie', 'series'];
  for (const kind of order) {
    try {
      const resp = await fetch(
        `https://v3-cinemeta.strem.io/catalog/${kind}/top/search=${encodeURIComponent(cleanTitle)}.json`,
        { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(5000) }
      );
      if (!resp.ok) continue;
      const data = (await resp.json()) as { metas?: Array<{ id?: string; name?: string }> };
      const metas = Array.isArray(data?.metas) ? data.metas : [];
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const targetNorm = norm(cleanTitle);
      const exact = metas.find((m) => m?.id && /^tt\d+$/i.test(m.id) && norm(m.name || '') === targetNorm);
      if (exact?.id) return exact.id.toLowerCase();
      const firstValid = metas.find((m) => m?.id && /^tt\d+$/i.test(m.id));
      if (firstValid?.id) return firstValid.id.toLowerCase();
    } catch {
      // try next kind
    }
  }
  return null;
}

export async function scrapeMovieCaptions(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  extra?: { imdbId?: string | null; title?: string | null; tmdbId?: string | null }
): Promise<MovieCaption[]> {
  const cleanId = String(tmdbId || '').trim();
  const explicitTmdb = extra?.tmdbId && /^\d+$/.test(extra.tmdbId.trim()) ? extra.tmdbId.trim() : null;
  const numericTmdb = explicitTmdb || (/^\d+$/.test(cleanId) ? cleanId : null);
  const explicitImdb = extra?.imdbId && /^tt\d+$/i.test(extra.imdbId.trim()) ? extra.imdbId.trim().toLowerCase() : null;
  const cleanTitle = (extra?.title || '').trim();
  const cacheKey = `${type}:${explicitImdb || cleanId}:${numericTmdb || ''}:${cleanTitle.toLowerCase()}:${season ?? ''}:${episode ?? ''}`;
  const hit = captionCache.get(cacheKey);
  if (hit && Date.now() - hit.at < (hit.captions.length > 0 ? CACHE_TTL : 15_000)) return hit.captions;

  // Fetch FlixHQ Stream Synced and Wyzie Subs in parallel for higher subtitle coverage & sync accuracy
  const flixHqPromise: Promise<MovieCaption[]> = numericTmdb
    ? import('./vidnestExtractors')
        .then((m) => m.fetchFlixHqCaptions(type, numericTmdb, season, episode))
        .catch(() => [] as MovieCaption[])
    : Promise.resolve([] as MovieCaption[]);

  const wyzieQueryId = explicitImdb || numericTmdb || (/^(tt\d+|\d+)$/i.test(cleanId) ? cleanId : '');
  const wyziePromise: Promise<MovieCaption[]> = wyzieQueryId
    ? (async () => {
        try {
          const qs = type === 'tv'
            ? `?id=${encodeURIComponent(wyzieQueryId)}&season=${Number(season || 1)}&episode=${Number(episode || 1)}`
            : `?id=${encodeURIComponent(wyzieQueryId)}`;
          const r = await fetch(`https://sub.wyzie.ru/search${qs}`, {
            headers: { 'User-Agent': UA, Accept: 'application/json' },
            signal: AbortSignal.timeout(5500),
          });
          if (!r.ok) return [] as MovieCaption[];
          const rows = (await r.json().catch(() => null)) as Array<Record<string, any>> | null;
          if (!Array.isArray(rows)) return [] as MovieCaption[];
          const out: MovieCaption[] = [];
          const seenW = new Set<string>();
          for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const url = typeof row?.url === 'string' ? row.url.trim() : '';
            if (!/^https?:\/\//i.test(url) || seenW.has(url)) continue;
            const rawLang = String(row?.language || row?.lang || '').trim().toLowerCase();
            const rawDisplay = String(row?.display || row?.label || '').trim();
            const isEn = rawLang === 'en' || rawLang === 'eng' || /\benglish\b/i.test(rawDisplay);
            if (!isEn) continue;
            seenW.add(url);
            const isHi = Boolean(row?.isHearingImpaired);
            const relText = String(row?.release || row?.fileName || row?.source || '').trim();
            const isWeb = /\b(web[-._]?dl|webrip|amzn|nf|netflix|dsnp|atvp|hmax|max|hulu|itunes)\b/i.test(relText);
            const tag = [isWeb ? 'WEB-DL Synced' : 'Wyzie Synced', isHi ? 'CC' : ''].filter(Boolean).join(' · ');
            out.push({
              id: `wyzie-${String(row?.id || i)}`,
              url,
              label: `English (${tag})`,
              lang: 'en',
              source: 'wyzie',
              release: relText || 'Wyzie Synced Subtitle',
            });
          }
          return out.slice(0, 8);
        } catch {
          return [] as MovieCaption[];
        }
      })()
    : Promise.resolve([] as MovieCaption[]);

  let imdbId: string | null = explicitImdb;
  if (!imdbId && /^tt\d+$/i.test(cleanId)) {
    imdbId = cleanId.toLowerCase();
  }
  if (!imdbId && numericTmdb) {
    imdbId = await resolveImdbIdFromTmdb(type, numericTmdb);
  }
  if (!imdbId && cleanTitle) {
    imdbId = await resolveImdbIdByTitle(type, cleanTitle);
  }
  if (!imdbId && numericTmdb) {
    imdbId = await resolveImdbIdFromTmdb(type === 'tv' ? 'movie' : 'tv', numericTmdb);
  }
  if (!imdbId) {
    const [flixCapsOnly, wyzieCapsOnly] = await Promise.all([flixHqPromise, wyziePromise]);
    const combinedOnly = [...flixCapsOnly, ...wyzieCapsOnly];
    captionCache.set(cacheKey, { at: Date.now(), captions: combinedOnly });
    return combinedOnly;
  }

  const target =
    type === 'tv'
      ? `https://opensubtitles-v3.strem.io/subtitles/series/${imdbId}:${Number(season || 1)}:${Number(episode || 1)}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/movie/${imdbId}.json`;

  let captions: MovieCaption[] = [];
  try {
    const resp = await fetch(target, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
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

      const scoreSub = (item: Record<string, any>) => {
        let score = 0;
        const fmt = String(item?.releaseFormat || '').toLowerCase();
        const fname = String(item?.subtitleFileName || '').toLowerCase();
        const rName = String(item?.movieReleaseName || '').toLowerCase();
        const group = String(item?.releaseGroup || '').toLowerCase();
        const allText = `${fmt} ${fname} ${rName} ${group}`;

        // Online streaming servers (FlixHQ, VidLink, UpCloud, etc.) serve WEB-DL/streaming rips, NOT 50GB uncompressed BluRay ISOs.
        // Strongly boost clean WEB-DL retail releases (+130) so they rank #1 over BluRay (+40) and eliminate the 10-25s opening fanfare offset.
        if (/\b(web[-._]?dl|webrip|web|amzn|nf|netflix|dsnp|disney\+?|atvp|hmax|max|pcok|hulu|it\b|itunes)\b/i.test(allText)) {
          score += 135;
        }
        if (/\b(bluray|blu[-._]?ray|bdrip|brrip|remux|hdrip)\b/i.test(allText)) {
          score += 40;
        }
        // Standard film / streaming frame rate avoids PAL 4% timing drift
        const fps = Number(item?.fpsMilli || 0);
        if (fps === 23976 || fps === 24000) {
          score += 25;
        } else if (fps === 25000 || fps === 29970) {
          score -= 25;
        }
        // Exact TV episode match prevents wrong-episode captions
        if (type === 'tv') {
          const sNum = Number(season || 1);
          const eNum = Number(episode || 1);
          const sPad = String(sNum).padStart(2, '0');
          const ePad = String(eNum).padStart(2, '0');
          const epExactRe = new RegExp(`(?:s0?${sNum}e${ePad}|s${sPad}e${ePad}|\\b${sNum}x${ePad}\\b)`, 'i');
          if (epExactRe.test(allText)) {
            score += 45;
          }
          if (Number(item?.season) === sNum && Number(item?.episode) === eNum) {
            score += 25;
          }
        }
        // Slight preference for full dialogue over sparse SDH-only? Keep slight boost for CC/SDH completeness
        if (/\b(sdh|cc|hi)\b/i.test(allText)) {
          score += 4;
        }
        // CRITICAL: Heavily penalize forced (foreign-only) tracks so movies don't appear missing subtitles
        if (/\b(forced|foreign[\s._-]*only|signs[\s._-]*only|non[\s._-]*english)\b/i.test(allText)) {
          score -= 220;
        }
        // Heavily penalize multi-disc split files (CD1/CD2 only cover half a movie!)
        if (/\b(cd\s*[12]|disc\s*[12]|disk\s*[12]|part\s*[12]|pt\.?\s*[12])\b/i.test(allText)) {
          score -= 180;
        }
        // Heavily penalize CAM / TS / screener / trailer / sample releases (wildly wrong timing)
        if (/\b(cam|hdcam|telesync|hdts|ts|tc|telecine|workprint|dvdscr|screener|trailer|sample|teaser)\b/i.test(allText)) {
          score -= 160;
        }
        // Penalize hearing-impaired machine/auto-translated tags if better retail tracks exist
        if (/\b(auto[-._]?translat|machine|mt\b|google[\s._-]?translat)\b/i.test(allText)) {
          score -= 140;
        }
        // Penalize extended/director's/unrated cuts slightly unless no theatrical match
        if (/\b(extended|director'?s[\s._-]*cut|unrated|redux|special[\s._-]*edition|theatrical[\s._-]*cut)\b/i.test(allText)) {
          score -= 8;
        }
        // Prefer subtitles from UTF-8 retail sources and actual .srt/.vtt filenames
        if (/\.(srt|vtt)(\?|$)/i.test(fname)) {
          score += 8;
        }
        if (/\.txt(\?|$)/i.test(fname)) {
          score -= 30;
        }
        return score;
      };

      const sorted = [...filtered].sort((a, b) => {
        const aEn = isEnCode(normalizeCode(a.lang)) ? 1 : 0;
        const bEn = isEnCode(normalizeCode(b.lang)) ? 1 : 0;
        if (aEn !== bEn) return bEn - aEn;
        return scoreSub(b) - scoreSub(a);
      });

      captions = sorted.map((item, idx) => {
        const code = normalizeCode(item.lang);
        const baseName = isEnCode(code) ? 'English' : SUB_LANG_LABELS[code] || code.toUpperCase();
        const fmt = String(item?.releaseFormat || '').trim();
        const allMeta = `${item?.subtitleFileName || ''} ${item?.movieReleaseName || ''} ${item?.releaseGroup || ''}`;
        const isSdh = /\b(sdh|cc)\b/i.test(allMeta);
        const isForced = /\b(forced|foreign[\s._-]*only|signs[\s._-]*only)\b/i.test(allMeta);

        let labelTag = '';
        if (isForced) {
          labelTag = 'Forced';
        } else if (/web[-._]?dl|webrip|amzn|dsnp|atvp|hmax|nf\b/i.test(allMeta)) {
          labelTag = 'WEB-DL';
        } else if (/bluray|blu[-._]?ray|bdrip|brrip|remux/i.test(allMeta)) {
          labelTag = 'BluRay';
        } else if (fmt && !/^(cam|ts|telesync|hdcam)$/i.test(fmt)) {
          labelTag = fmt;
        }

        const tagStr = [labelTag, isSdh && !isForced ? 'CC' : ''].filter(Boolean).join(' · ');

        let label = baseName;
        if (tagStr) {
          label = `${baseName} (${tagStr})`;
        }

        const humanNote = isForced
          ? 'Foreign dialogue only'
          : isSdh
          ? 'Includes sound descriptions'
          : /web[-._]?dl|webrip|amzn|dsnp|atvp|hmax|nf\b/i.test(allMeta)
          ? 'Web release'
          : /bluray|blu[-._]?ray|bdrip|brrip|remux/i.test(allMeta)
          ? 'Disc release'
          : 'Standard captions';
        return {
          id: String(item.id || `sub-${idx}`),
          url: String(item.url),
          label,
          lang: isEnCode(code) ? 'en' : code,
          release: humanNote,
        };
      });
    }
  } catch {}

  // Prepend FlixHQ Stream Synced captions, followed by WEB-DL Wyzie synced captions, then OpenSubtitles
  const [flixHqCaps, wyzieCaps] = await Promise.all([flixHqPromise, wyziePromise]);
  if (flixHqCaps.length > 0 || wyzieCaps.length > 0) {
    const seenMergedUrls = new Set<string>();
    const combined: MovieCaption[] = [];
    for (const c of [...flixHqCaps, ...wyzieCaps, ...captions]) {
      if (!c?.url || seenMergedUrls.has(c.url)) continue;
      seenMergedUrls.add(c.url);
      combined.push(c);
    }
    captions = combined;
  }

  captionCache.set(cacheKey, { at: Date.now(), captions });
  return captions;
}

const SUB_SPAM_RE =
  /(?:opensubtitles\.org|opensubtitles\.com|subscene\.com|yts\.mx|yify|addic7ed\.com|podnapisi\.net|subdl\.com|advertise your product|support us and become vip|become a vip member|please rate this subtitle|synced?\s*(?:&|and)?\s*corrected by|resynch?(?:ed)? by|subtitles? by|captions? by|encoded by|downloaded from|www\.[a-z0-9-]+\.[a-z]{2,})/i;

function isSubtitleSpamLine(text: string): boolean {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return true;
  // Only drop watermark/ad cues, never real dialogue containing a website mention inside a long scene
  return flat.length <= 160 && SUB_SPAM_RE.test(flat);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
}

function parseTimestampToSeconds(raw: string): number | null {
  const clean = raw.trim().replace(/\s+/g, '').replace(',', '.');
  const m = clean.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) return null;
  const hh = parseInt(m[1] ?? '0', 10);
  const mm = parseInt(m[2], 10);
  const ss = parseInt(m[3], 10);
  const ms = parseInt((m[4] ?? '0').padEnd(3, '0'), 10);
  if ([hh, mm, ss, ms].some((n) => Number.isNaN(n))) return null;
  return hh * 3600 + mm * 60 + ss + ms / 1000;
}

function formatSecondsToVtt(totalSec: number): string {
  const clamped = Math.max(0, totalSec);
  const totalMs = Math.round(clamped * 1000);
  const hh = Math.floor(totalMs / 3600000);
  const mm = Math.floor((totalMs % 3600000) / 60000);
  const ss = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function replaceMusicHashtagsWithNoteServer(line: string): string {
  let out = line;
  out = out.replace(/^(\s*(?:[-–—]\s*)?)#{1,3}\s*([^#\n]*[A-Za-z][^#\n]*?)\s*#{1,3}\s*$/, '$1♪ $2 ♪');
  if (/^\s*(?:#{1,3}\s*)+$/.test(out)) {
    return out.replace(/#{1,3}/g, '♪').replace(/\s+/g, ' ').trim();
  }
  out = out.replace(/^(\s*(?:[-–—]\s*)?)#{2,3}(?=[^\s#])/g, '$1♪ ');
  out = out.replace(/^(\s*(?:[-–—]\s*)?)#{1,3}(?=\s|$)/g, '$1♪');
  out = out.replace(/(?<=\s)#{1,3}(?=\s)/g, '♪');
  out = out.replace(/(?<=\s|[,.!?;:…"”’')\]])#{1,3}(?=\s*$)/g, '♪');
  out = out.replace(/([,.!?;:…"”’')\]])♪/g, '$1 ♪');
  return out;
}

function cleanCuePayload(raw: string): string {
  const stripped = raw
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\N/gi, '\n')
    .replace(/\\n/gi, '\n')
    .replace(/<\/?(?:font|span|b|i|u|c|v|ruby|rt|lang)[^>]*>/gi, '')
    .replace(/<\d{2}:\d{2}(?::\d{2})?[.,]\d{3}>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  return decodeHtmlEntities(stripped)
    .split('\n')
    .map((line) => replaceMusicHashtagsWithNoteServer(line.replace(/\s+/g, ' ').trim()))
    .filter(Boolean)
    .join('\n')
    .trim();
}

function normalizeSubCompare(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripIntraCueDuplicatePhraseServer(text: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';

  type Tok = { raw: string; norm: string; lineIdx: number };
  const tokens: Tok[] = [];
  for (let li = 0; li < lines.length; li++) {
    for (const w of lines[li].split(/\s+/).filter(Boolean)) {
      const n = normalizeSubCompare(w);
      if (n) tokens.push({ raw: w, norm: n, lineIdx: li });
    }
  }
  if (tokens.length < 6) return lines.join('\n');

  const rebuild = (kept: Tok[]): string => {
    const outLines: string[] = [];
    let curLine = -1;
    let buf: string[] = [];
    for (const t of kept) {
      if (curLine !== -1 && t.lineIdx !== curLine) {
        if (buf.length > 0) outLines.push(buf.join(' '));
        buf = [];
      }
      curLine = t.lineIdx;
      buf.push(t.raw);
    }
    if (buf.length > 0) outLines.push(buf.join(' '));
    return outLines.join('\n').trim();
  };

  const normsEqual = (aStart: number, bStart: number, len: number): boolean => {
    for (let i = 0; i < len; i++) {
      if (tokens[aStart + i].norm !== tokens[bStart + i].norm) return false;
    }
    return true;
  };

  if (tokens.length % 2 === 0) {
    const half = tokens.length / 2;
    if (half >= 3 && normsEqual(0, half, half)) {
      return rebuild(tokens.slice(0, half));
    }
  }

  for (let len = Math.min(Math.floor(tokens.length / 2), 18); len >= 3; len--) {
    const tailStart = tokens.length - len;
    if (normsEqual(0, tailStart, len)) {
      const charCount = tokens.slice(tailStart).map((t) => t.norm).join(' ').length;
      if (charCount >= 8) return rebuild(tokens.slice(0, tailStart));
    }
  }

  for (let s = 1; s <= tokens.length - 3; s++) {
    if (!/[.!?]["'”’)\]]*$/.test(tokens[s - 1].raw)) continue;
    let sentStart = 0;
    for (let p = s - 2; p >= 0; p--) {
      if (/[.!?]["'”’)\]]*$/.test(tokens[p].raw)) {
        sentStart = p + 1;
        break;
      }
    }
    const tailLen = tokens.length - s;
    if (tailLen >= 3 && tailLen <= 14 && sentStart + tailLen <= s && normsEqual(sentStart, s, tailLen)) {
      const charCount = tokens.slice(s).map((t) => t.norm).join(' ').length;
      if (charCount >= 8) return rebuild(tokens.slice(0, s));
    }
  }

  return lines.join('\n');
}

function stripRollingPrefixLines(prevText: string, nextText: string): string {
  const prevLines = prevText.split('\n').map((l) => l.trim()).filter(Boolean);
  const nextLines = nextText.split('\n').map((l) => l.trim()).filter(Boolean);
  if (prevLines.length === 0 || nextLines.length <= 1) return nextText;
  const prevNormSet = new Set(prevLines.map(normalizeSubCompare).filter(Boolean));
  // Only drop leading lines that exactly match the immediately preceding cue
  // when there is still fresh text remaining in the new cue.
  let dropCount = 0;
  while (dropCount < nextLines.length - 1) {
    const n = normalizeSubCompare(nextLines[dropCount]);
    if (n && prevNormSet.has(n)) dropCount++;
    else break;
  }
  return dropCount > 0 ? nextLines.slice(dropCount).join('\n') : nextText;
}

export function convertSubtitleTextToVtt(rawText: string, offsetSec = 0): string {
  const clean = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!clean) return 'WEBVTT\n\n';

  const shift = Number.isFinite(offsetSec) ? offsetSec : 0;
  const parsedCues: Array<{ start: number; end: number; settings: string; text: string }> = [];

  if (clean.includes('[Events]') && /^Dialogue:/m.test(clean)) {
    for (const line of clean.split('\n')) {
      if (!line.startsWith('Dialogue:')) continue;
      const parts = line.slice(9).split(',');
      if (parts.length < 10) continue;
      const start = parseTimestampToSeconds(parts[1]);
      const end = parseTimestampToSeconds(parts[2]);
      if (start === null || end === null) continue;
      const sShifted = Math.max(0, start + shift);
      const eShifted = Math.max(0, end + shift);
      if (eShifted <= sShifted) continue;
      const text = cleanCuePayload(parts.slice(9).join(','));
      if (!text || isSubtitleSpamLine(text)) continue;
      parsedCues.push({ start: sShifted, end: eShifted, settings: '', text });
    }
  } else {
    // Line-by-line parser so SRT/VTT files that omit blank separator lines
    // never collapse into one giant lingering cue.
    const lines = clean.split('\n');
    const timingRe =
      /^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})(.*)$/;
    let pending: { start: number; end: number; settings: string; lines: string[] } | null = null;
    const commit = () => {
      if (!pending) return;
      const payload = cleanCuePayload(pending.lines.join('\n'));
      if (payload && !isSubtitleSpamLine(payload)) {
        parsedCues.push({
          start: pending.start,
          end: pending.end,
          settings: pending.settings,
          text: payload,
        });
      }
      pending = null;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      const match = line.match(timingRe);
      if (match) {
        commit();
        const start = parseTimestampToSeconds(match[1]);
        const end = parseTimestampToSeconds(match[2]);
        if (start !== null && end !== null) {
          const sShifted = Math.max(0, start + shift);
          const eShifted = Math.max(0, end + shift);
          if (eShifted > sShifted) {
            const settings = match[3]?.trim() ? ' ' + match[3].trim() : '';
            pending = { start: sShifted, end: eShifted, settings, lines: [] };
          }
        }
        continue;
      }
      if (!line) {
        commit();
        continue;
      }
      if (/^(?:WEBVTT|NOTE|STYLE|REGION)\b/i.test(line)) {
        commit();
        continue;
      }
      if (/^\d+$/.test(line)) {
        let nextIdx = i + 1;
        while (nextIdx < lines.length && !lines[nextIdx].trim()) nextIdx++;
        if (nextIdx < lines.length && timingRe.test(lines[nextIdx].trim())) {
          commit();
          continue;
        }
      }
      if (pending) pending.lines.push(line);
    }
    commit();
  }

  parsedCues.sort((a, b) => a.start - b.start || a.end - b.end);

  const normalized: Array<{ start: number; end: number; settings: string; text: string }> = [];
  for (const raw of parsedCues) {
    const cleanedIntra = stripIntraCueDuplicatePhraseServer(raw.text);
    if (!cleanedIntra) continue;
    const flatLen = cleanedIntra.replace(/\s+/g, ' ').length;
    const maxSaneDur = Math.max(5, Math.min(12, flatLen * 0.14 + 2.5));
    const cue = {
      ...raw,
      text: cleanedIntra,
      end: raw.end - raw.start > maxSaneDur && flatLen < 120 ? raw.start + maxSaneDur : raw.end,
    };

    const prev = normalized[normalized.length - 1];
    if (prev) {
      const prevNorm = normalizeSubCompare(prev.text);
      const currNorm = normalizeSubCompare(cue.text);

      // Collapse exact duplicates that overlap or sit nearly back-to-back
      if (prevNorm && prevNorm === currNorm && cue.start <= prev.end + 0.35) {
        prev.end = Math.max(prev.end, cue.end);
        continue;
      }

      // Drop partial echo cue when its text is already contained inside the previous cue
      if (
        prevNorm &&
        currNorm &&
        currNorm.length >= 8 &&
        cue.start <= prev.end + 0.5 &&
        prevNorm.includes(currNorm)
      ) {
        prev.end = Math.max(prev.end, cue.end);
        continue;
      }

      // Upgrade near-simultaneous cue when the newer one expands the previous cue
      if (
        prevNorm &&
        currNorm &&
        prevNorm.length >= 8 &&
        cue.start - prev.start <= 0.15 &&
        currNorm.includes(prevNorm)
      ) {
        prev.text = cue.text;
        prev.end = Math.max(prev.end, cue.end);
        continue;
      }

      // Trim stale overlapping end time when a genuinely new cue arrives
      // (>0.15s later), preserving simultaneous two-speaker captions.
      if (cue.start - prev.start > 0.15 && prev.end > cue.start) {
        prev.end = cue.start;
      }

      // Drop carried-over rolling lines when the newer cue already carries fresh words
      if (cue.start - prev.start <= 5 && cue.start <= prev.end + 0.5) {
        const trimmed = stripRollingPrefixLines(prev.text, cue.text);
        if (trimmed !== cue.text) cue.text = stripIntraCueDuplicatePhraseServer(trimmed);
      }
    }

    if (cue.end > cue.start + 0.04 && cue.text.trim()) {
      normalized.push(cue);
    }
  }

  const out: string[] = ['WEBVTT', ''];
  for (const c of normalized) {
    out.push(`${formatSecondsToVtt(c.start)} --> ${formatSecondsToVtt(c.end)}${c.settings}\n${c.text}\n`);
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
  const rawOffset = reqUrl.searchParams.get('offset');
  const offsetSec = rawOffset ? Math.max(-600, Math.min(600, parseFloat(rawOffset) || 0)) : 0;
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

  const rawReferer = (reqUrl.searchParams.get('referer') || '').trim();
  const safeReferer = (() => {
    if (!rawReferer) return null;
    try {
      const refUrl = new URL(rawReferer);
      if ((refUrl.protocol === 'http:' || refUrl.protocol === 'https:') && !isDisallowedHost(refUrl.hostname)) {
        return refUrl;
      }
    } catch {}
    return null;
  })();

  const headerAttempts: Array<Record<string, string>> = [];
  if (safeReferer) {
    headerAttempts.push({
      'User-Agent': UA,
      Accept: '*/*',
      Referer: safeReferer.href,
      Origin: safeReferer.origin,
    });
  }
  headerAttempts.push({ 'User-Agent': UA, Accept: '*/*' });
  headerAttempts.push({
    'User-Agent': UA,
    Accept: '*/*',
    Referer: 'https://vidnest.fun/',
    Origin: 'https://vidnest.fun',
  });
  headerAttempts.push({
    'User-Agent': UA,
    Accept: '*/*',
    Referer: `${parsed.origin}/`,
    Origin: parsed.origin,
  });

  try {
    let upstream: Response | null = null;
    for (const hdrs of headerAttempts) {
      try {
        const res = await fetch(targetUrl, {
          headers: hdrs,
          redirect: 'follow',
          signal: AbortSignal.timeout(9000),
        });
        if (res.ok) {
          upstream = res;
          break;
        }
        if (!upstream) upstream = res;
        if (res.status !== 401 && res.status !== 403 && res.status !== 406 && res.status !== 404) {
          break;
        }
      } catch {
        // try next header variant
      }
    }
    if (!upstream || !upstream.ok) {
      return new Response('Upstream subtitle error', { status: upstream?.status || 502, headers: corsHeaders });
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
    const vtt = convertSubtitleTextToVtt(text, offsetSec);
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
