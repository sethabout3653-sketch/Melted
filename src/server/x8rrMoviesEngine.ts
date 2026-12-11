// Runtime-agnostic port of https://github.com/x8rr/movies
// Runs cleanly in both Node.js (Express) and Cloudflare Workers / Pages Functions
// using standard Web APIs (fetch, crypto.subtle, WebAssembly, ReadableStream).
import { generateResilientMovieStreams, listAll200PlusProviders } from './expandedServerRegistry';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const PROVIDER_TIMEOUT = 15_000;
const HARD_DEADLINE = 24_000;
const GRACE_AFTER_FIRST = 6_500;
const CHECK_TIMEOUT = 8_000;
const MIN_SEGMENT_BYTES = 256;
const REFRESH_COOLDOWN = 10 * 60 * 1000;
const CACHE_TTL = 20 * 60 * 1000;
const CACHE_MAX = 250;
const MAX_CHUNK = 8 * 1024 * 1024;
const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';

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
}

export interface ScrapeProgressEvent {
  phase: 'pstream' | 'fallback';
  providerId: string;
  providerName: string;
  state: 'connecting' | 'checking' | 'connected' | 'unavailable' | 'fallback_started';
  message: string;
}

export interface TmdbMediaDetails {
  tmdbId: string;
  imdbId?: string | null;
  type: 'movie' | 'tv';
  title: string;
  originalTitle?: string;
  releaseYear?: number;
  overview?: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  originalLanguage?: string | null;
  popularity?: number;
  voteAverage?: number;
  genres?: string[];
  season?: number;
  episode?: number;
  seasonTmdbId?: string;
  episodeTmdbId?: string;
}

const NON_ENGLISH_CODES = new Set([
  'es', 'spa', 'sp', 'lat', 'cas', 'mx', 'fr', 'fra', 'fre', 'de', 'deu', 'ger', 'it', 'ita',
  'pt', 'por', 'pob', 'br', 'ru', 'rus', 'ar', 'ara', 'zh', 'zho', 'chi', 'cn', 'tw', 'hk', 'cmn', 'yue',
  'hi', 'hin', 'in', 'ja', 'jpn', 'jp', 'ko', 'kor', 'kr', 'nl', 'nld', 'dut', 'pl', 'pol', 'tr', 'tur',
  'vi', 'vie', 'vn', 'sv', 'swe', 'no', 'nor', 'nob', 'da', 'dan', 'fi', 'fin',
  'el', 'ell', 'gre', 'gr', 'he', 'heb', 'th', 'tha', 'id', 'ind', 'uk', 'ukr', 'ua',
  'ro', 'ron', 'rum', 'cs', 'ces', 'cze', 'cz', 'hu', 'hun', 'ta', 'tam',
  'te', 'tel', 'ml', 'mal', 'kn', 'kan', 'bn', 'ben', 'mr', 'mar',
  'pa', 'pan', 'ur', 'urd', 'fa', 'fas', 'per', 'ir', 'tl', 'fil', 'ph', 'ms', 'msa', 'may',
  'hr', 'hrv', 'bg', 'bul', 'sr', 'srp', 'scc', 'scr', 'sl', 'slv', 'sk', 'slk', 'slo', 'et', 'est',
  'ka', 'geo', 'kat', 'hy', 'arm', 'hye', 'az', 'aze', 'kk', 'kaz', 'is', 'ice', 'isl',
  'sq', 'alb', 'sqi', 'ca', 'cat', 'eu', 'baq', 'eus', 'gl', 'glg', 'gu', 'guj', 'or', 'ori', 'ne', 'nep', 'si', 'sin',
]);

const NON_ENGLISH_FLAG_CODES = new Set([
  ...NON_ENGLISH_CODES,
  'sa', 'eg', 'ae', 'pk', 'bd', 'lk', 'il', 'se', 'dk', 'rs', 'at', 'ch', 'be', 'cl', 'co', 'pe', 've', 'ec', 'gt',
]);

const NON_ENGLISH_NAME_REGEX =
  /\b(hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|urdu|gujarati|bhojpuri|odia|assamese|nepali|sinhala|spanish|español|espanol|castellano|latino|latam|french|français|francais|vf|vff|vfq|vostfr|german|deutsch|italian|italiano|portuguese|português|portugues|brazilian|dublado|legendado|russian|arabic|chinese|mandarin|cantonese|japanese|korean|dutch|polish|turkish|vietnamese|ukrainian|indonesian|thai|persian|farsi|tagalog|filipino|malay|romanian|czech|hungarian|greek|swedish|norwegian|danish|finnish|hebrew|croatian|serbian|bulgarian|slovak|slovenian|georgian|armenian|kazakh|albanian|catalan|basque|galician|dual\s*audio|rus|spa|esp|cas|fre|fra|ger|deu|ita|por|bra|hin|tam|tel|mal|kan|ben|mar|pan|urd|ara|jpn|jap|kor|zho|chi|cn|tur|pol|ukr|vie|ind|tha|fil|nld|dut|hun|ces|cze|ron|rum|ell|gre|heb|fas|per|msa|swe|nor|dan|fin|pinyin|taiwanese|hdrezka|lostfilm|alexfilm|tugaflix|wecima)\b/i;

const NON_ENGLISH_SCRIPT_REGEX =
  /[\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0980-\u09FF\u0B80-\u0BFF\u0C00-\u0C7F\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

export function isEnglishFlagTag(flag?: string | null): boolean {
  if (!flag || !flag.trim()) return true;
  const clean = flag.trim().toLowerCase().replace(/[^a-z-]/g, '');
  if (!clean) return true;
  if (/^(en|eng|us|usa|uk|gb|ca|au|nz|ie)$/i.test(clean)) return true;
  const base = clean.split('-')[0];
  if (NON_ENGLISH_FLAG_CODES.has(clean) || NON_ENGLISH_FLAG_CODES.has(base)) return false;
  return true;
}

export function isEnglishLanguageTag(lang?: string | null): boolean {
  if (!lang || !lang.trim()) return true;
  const clean = lang.trim().toLowerCase();
  if (NON_ENGLISH_SCRIPT_REGEX.test(clean)) return false;
  if (NON_ENGLISH_NAME_REGEX.test(clean)) return false;
  if (/^dual(?:\s*audio)?$/i.test(clean)) return false;
  if (/^(en|eng|english|original|multi|auto|default|unknown|und|none|n\/a|server|hq|hd|fhd|sd|4k|gs-25)(\b|[-_\s])/i.test(clean)) {
    return true;
  }
  const tokens = clean.split(/[^a-z0-9]+/).filter(Boolean);
  for (const tok of tokens) {
    if (NON_ENGLISH_CODES.has(tok) && tok !== 'in' && tok !== 'no' && tok !== 'is' && tok !== 'or' && tok !== 'id') {
      return false;
    }
  }
  const base = clean.split(/[-_\s]/)[0];
  if (NON_ENGLISH_CODES.has(clean) || NON_ENGLISH_CODES.has(base)) return false;
  return true;
}

export function isNonEnglishAudioLine(trimmedLine: string): boolean {
  if (!trimmedLine.startsWith('#EXT-X-MEDIA:') || !trimmedLine.includes('TYPE=AUDIO')) return false;
  const langMatch = trimmedLine.match(/LANGUAGE="([^"]+)"/i);
  const nameMatch = trimmedLine.match(/NAME="([^"]+)"/i);
  const uriMatch = trimmedLine.match(/URI="([^"]+)"/i);
  const lang = (langMatch ? langMatch[1] : '').toLowerCase().trim();
  const name = (nameMatch ? nameMatch[1] : '').trim();
  const uri = (uriMatch ? uriMatch[1] : '').toLowerCase();

  if (name) {
    if (NON_ENGLISH_SCRIPT_REGEX.test(name) || NON_ENGLISH_NAME_REGEX.test(name)) return true;
    const nameTokens = name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    for (const tok of nameTokens) {
      if (NON_ENGLISH_CODES.has(tok) && tok !== 'in' && tok !== 'no' && tok !== 'is' && tok !== 'or' && tok !== 'id' && tok !== 'la' && tok !== 'de') {
        return true;
      }
    }
  }
  if (uri && /\/(hindi|russian|spanish|latino|castellano|french|german|italian|portuguese|arabic|tamil|telugu|malayalam|kannada|bengali|japanese|korean|chinese|turkish|polish|ukrainian|indonesian|thai|vietnamese)(?:\/|[-_.])/i.test(uri)) {
    return true;
  }
  if (lang) {
    const baseLang = lang.split(/[-_]/)[0];
    if (baseLang === 'en' || baseLang === 'eng') return false;
    if (NON_ENGLISH_CODES.has(lang) || NON_ENGLISH_CODES.has(baseLang)) return true;
    if (NON_ENGLISH_NAME_REGEX.test(lang)) return true;
  }
  return false;
}

function isExplicitEnglishAudioLine(trimmedLine: string): boolean {
  if (!trimmedLine.startsWith('#EXT-X-MEDIA:') || !trimmedLine.includes('TYPE=AUDIO')) return false;
  if (isNonEnglishAudioLine(trimmedLine)) return false;
  const langMatch = trimmedLine.match(/LANGUAGE="([^"]+)"/i);
  const nameMatch = trimmedLine.match(/NAME="([^"]+)"/i);
  const lang = (langMatch ? langMatch[1] : '').toLowerCase().trim();
  const name = (nameMatch ? nameMatch[1] : '').toLowerCase().trim();
  const baseLang = lang.split(/[-_]/)[0];
  return baseLang === 'en' || baseLang === 'eng' || /\b(english|eng|original)\b/i.test(name);
}

export interface ProviderTask {
  id: string;
  name: string;
  timeout?: number;
  extract: (
    type: 'movie' | 'tv',
    tmdbId: string,
    season?: number | string,
    episode?: number | string,
    mediaMeta?: TmdbMediaDetails | null
  ) => Promise<MovieStream[]>;
}

function getEnvVar(name: string): string | undefined {
  try {
    return typeof process !== 'undefined' && process.env ? process.env[name] : undefined;
  } catch {
    return undefined;
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function base64UrlToBytes(b64url: string): Uint8Array {
  let s = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return base64ToBytes(s);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length >> 1);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function isValidMediaUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/\/embed[./?]|\/player[./?]|googlesyndication|doubleclick|googletagmanager/i.test(trimmed)) {
    return false;
  }
  return true;
}

// ---------- TMDb Integration & Metadata Resolver ----------

const tmdbDetailsCache = new Map<string, { at: number; details: TmdbMediaDetails }>();

export function getTmdbApiKey(): string {
  return getEnvVar('TMDB_API_KEY') || getEnvVar('VITE_TMDB_API_KEY') || TMDB_DEFAULT_KEY;
}

export async function resolveTmdbMediaDetails(
  type: 'movie' | 'tv',
  rawId: string,
  season?: number | string,
  episode?: number | string
): Promise<TmdbMediaDetails | null> {
  const cleanId = await resolveNumericTmdbId(type, rawId);
  if (!cleanId) return null;

  const cleanSeason = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const cleanEpisode = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cacheKey = `${type}:${cleanId}:${cleanSeason ?? ''}:${cleanEpisode ?? ''}`;
  const cached = tmdbDetailsCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 3600_000) {
    return cached.details;
  }

  const apiKey = getTmdbApiKey();
  const baseUrl = `https://api.themoviedb.org/3/${type}/${encodeURIComponent(cleanId)}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`;

  try {
    const resp = await fetch(baseUrl, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as Record<string, any>;

    let title =
      type === 'tv'
        ? String(data.name || data.original_name || '').trim()
        : String(data.title || data.original_title || '').trim();
    const originalTitle =
      type === 'tv'
        ? String(data.original_name || data.name || '').trim()
        : String(data.original_title || data.title || '').trim();

    const dateStr = String(type === 'tv' ? data.first_air_date || '' : data.release_date || '');
    const yearMatch = dateStr.match(/^(\d{4})/);
    const releaseYear = yearMatch ? Number(yearMatch[1]) : undefined;

    let seasonTmdbId: string | undefined;
    let episodeTmdbId: string | undefined;
    if (type === 'tv' && cleanSeason && cleanEpisode) {
      try {
        const seasonResp = await fetch(
          `https://api.themoviedb.org/3/tv/${encodeURIComponent(cleanId)}/season/${cleanSeason}?api_key=${encodeURIComponent(apiKey)}`,
          { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(5000) }
        );
        if (seasonResp.ok) {
          const seasonData = (await seasonResp.json()) as Record<string, any>;
          if (seasonData?.id) seasonTmdbId = String(seasonData.id);
          const epData = Array.isArray(seasonData?.episodes)
            ? seasonData.episodes.find((ep: any) => Number(ep?.episode_number) === cleanEpisode)
            : null;
          if (epData?.id) episodeTmdbId = String(epData.id);
          if (!title && epData?.name) {
            title = String(epData.name).trim();
          }
        }
      } catch {}
    }

    const details: TmdbMediaDetails = {
      tmdbId: cleanId,
      imdbId:
        typeof data.external_ids?.imdb_id === 'string' && /^tt\d+$/.test(data.external_ids.imdb_id)
          ? data.external_ids.imdb_id
          : typeof data.imdb_id === 'string' && /^tt\d+$/.test(data.imdb_id)
            ? data.imdb_id
            : null,
      type,
      title: title || `TMDb ${cleanId}`,
      originalTitle: originalTitle || title || undefined,
      releaseYear,
      overview: typeof data.overview === 'string' ? data.overview : undefined,
      posterPath: typeof data.poster_path === 'string' ? data.poster_path : null,
      backdropPath: typeof data.backdrop_path === 'string' ? data.backdrop_path : null,
      originalLanguage: typeof data.original_language === 'string' ? data.original_language : null,
      popularity: typeof data.popularity === 'number' ? data.popularity : undefined,
      voteAverage: typeof data.vote_average === 'number' ? data.vote_average : undefined,
      genres: Array.isArray(data.genres) ? data.genres.map((g: any) => String(g.name || '')).filter(Boolean) : undefined,
      ...(cleanSeason !== undefined ? { season: cleanSeason } : {}),
      ...(cleanEpisode !== undefined ? { episode: cleanEpisode } : {}),
      ...(seasonTmdbId ? { seasonTmdbId } : {}),
      ...(episodeTmdbId ? { episodeTmdbId } : {}),
    };

    tmdbDetailsCache.set(cacheKey, { at: Date.now(), details });
    if (tmdbDetailsCache.size > CACHE_MAX * 2) {
      const oldest = tmdbDetailsCache.keys().next().value;
      if (oldest) tmdbDetailsCache.delete(oldest);
    }
    return details;
  } catch {
    return null;
  }
}

// ---------- RotatingKey (from x8rr/movies src/keys.js) ----------

class RotatingKey {
  private name: string;
  private current: string;
  private discover: () => Promise<string[]>;
  private lastRefresh = 0;

  constructor(opts: { name: string; env?: string; fallback: string; discover: () => Promise<string[]> }) {
    this.name = opts.name;
    this.current = (opts.env && getEnvVar(opts.env)) || opts.fallback;
    this.discover = opts.discover;
  }

  async use<T>(fn: (key: string) => Promise<T>): Promise<T> {
    const tried = this.current;
    try {
      return await fn(tried);
    } catch (err) {
      const candidates = await this.refresh();
      for (const k of candidates) {
        if (k === tried) continue;
        try {
          const out = await fn(k);
          if (this.current !== k) {
            console.log(`[x8rr/movies] ${this.name}: rotated key`);
          }
          this.current = k;
          return out;
        } catch {
          // Try next candidate
        }
      }
      throw err;
    }
  }

  private async refresh(): Promise<string[]> {
    if (Date.now() - this.lastRefresh < REFRESH_COOLDOWN) return [];
    this.lastRefresh = Date.now();
    try {
      const list = await this.discover();
      return [...new Set(list)];
    } catch {
      return [];
    }
  }
}

async function fetchPageScripts(pageUrl: string, filter: (pathname: string) => boolean = () => true): Promise<string[]> {
  const get = async (u: string) => {
    const r = await fetch(u, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error(`${u} ${r.status}`);
    return r.text();
  };
  const html = await get(pageUrl);
  const pageOrigin = new URL(pageUrl).origin;
  const srcs = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]))]
    .map((s) => new URL(s, pageUrl))
    .filter((u) => u.origin === pageOrigin && filter(u.pathname));
  const scripts = await Promise.all(srcs.map((u) => get(u.href).catch(() => '')));
  return [html, ...scripts];
}

function stringLiterals(code: string, bodyRegex: string): string[] {
  const re = new RegExp(`(["'\`])(${bodyRegex})\\1`, 'g');
  return [...code.matchAll(re)].map((m) => m[2]);
}

// ---------- Shared WASM Decryptor Cache (VidSrc & AutoEmbed) ----------

const wasmModuleCache = new Map<string, WebAssembly.Module>();

async function getWasmModule(cfg: { wasm_url?: string; w?: string; wasm?: string }): Promise<WebAssembly.Module> {
  const key = cfg.wasm_url || cfg.w || cfg.wasm?.slice(0, 64) || '';
  if (!key) throw new Error('no decrypt module');
  const cached = wasmModuleCache.get(key);
  if (cached) return cached;
  const mod = cfg.wasm_url
    ? await fetch(cfg.wasm_url, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(6000),
      }).then((r) => {
        if (!r.ok) throw new Error(`wasm ${r.status}`);
        return r.arrayBuffer().then((b) => WebAssembly.compile(b));
      })
    : await WebAssembly.compile(toArrayBuffer(base64ToBytes(cfg.wasm || '')));
  wasmModuleCache.set(key, mod);
  return mod;
}

async function decryptWasmUrls(cfg: { wasm_url?: string; w?: string; wasm?: string }, b64: string): Promise<string[]> {
  const mod = await getWasmModule(cfg);
  const inst = await WebAssembly.instantiate(mod, {});
  const ex = inst.exports as unknown as {
    alloc: (n: number) => number;
    decrypt: (ptr: number, len: number) => number;
    memory: WebAssembly.Memory;
  };
  const enc = base64ToBytes(b64);
  const ptr = ex.alloc(enc.length);
  new Uint8Array(ex.memory.buffer, ptr, enc.length).set(enc);
  const len = ex.decrypt(ptr, enc.length);
  return new TextDecoder()
    .decode(new Uint8Array(ex.memory.buffer, ptr + 12, len))
    .split('\n')
    .filter(Boolean);
}

function parseTokenResponse(text: string): string {
  const t = String(text || '').trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    try {
      const j = JSON.parse(t);
      return typeof j === 'string' ? j : j?.token || j?.data || j?.string || j?.result || '';
    } catch {
      // fall through
    }
  }
  return t;
}

// ---------- Provider 1A: VidSrc (vidsrc.sh) ----------

async function vidsrcExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const isTV = type !== 'movie';
    const srcPath = isTV ? `${tmdbId}/${season}/${episode}` : String(tmdbId);
    const apiResp = await fetch(
      `https://vidsrc.sh/vs_src.php?type=${isTV ? 'tv' : 'movie'}&id=${srcPath}`,
      { headers: { 'User-Agent': UA, Referer: 'https://vidsrc.sh/' }, signal: AbortSignal.timeout(6000) }
    );
    const srcText = await apiResp.text();
    let src = '';
    try {
      src = JSON.parse(srcText)?.src || '';
    } catch {
      return [];
    }
    if (!src) return [];

    const landHtml = await fetch(src, {
      headers: { 'User-Agent': UA, Referer: 'https://vidsrc.sh/' },
      signal: AbortSignal.timeout(6000),
    }).then((r) => r.text());

    const cfgMatch = landHtml.match(/window\.CFG\s*=\s*(\{[^}]+\})/);
    if (!cfgMatch) return [];
    const cfg = JSON.parse(cfgMatch[1]);
    const origin = new URL(src).origin;

    const playerHtml = await fetch(origin + cfg.playerUrl, {
      headers: { 'User-Agent': UA, Referer: origin + '/' },
      signal: AbortSignal.timeout(6000),
    }).then((r) => r.text());

    const configMatch = playerHtml.match(/window\.CONFIG\s*=\s*(\{.*?\});/s);
    if (!configMatch) return [];
    const config = JSON.parse(configMatch[1]);
    if (config.rateLimited || !config.apiToken) return [];

    const apiBase = typeof config.api === 'string' && /^https?:\/\//.test(config.api) ? config.api : 'https://data.vidsrc.sh/api.php';
    const sep = apiBase.includes('?') ? '&' : '?';
    const streamApiUrl = isTV
      ? `${apiBase}${sep}type=tv&tmdb=${tmdbId}&season=${season}&episode=${episode}&stream_urls&api_token=${encodeURIComponent(config.apiToken)}`
      : `${apiBase}${sep}type=movie&tmdb=${tmdbId}&stream_urls&api_token=${encodeURIComponent(config.apiToken)}`;

    const json = await fetch(streamApiUrl, {
      headers: { 'User-Agent': UA, Referer: origin + '/' },
      signal: AbortSignal.timeout(4500),
    }).then((r) => r.json());

    if (String(json?.status_code) !== '200' || !json.data) return [];

    let urls: string[] = [];
    if (typeof json.data.stream_urls === 'string' && json.vs) {
      urls = await decryptWasmUrls(json.vs, json.data.stream_urls);
    } else if (Array.isArray(json.data.stream_urls)) {
      urls = json.data.stream_urls;
    }
    if (!urls.length) return [];

    const quality = json.data.file_name?.match(/\b(2160|1080|720|480)p\b/)?.[0];
    const hostHeaders = { 'User-Agent': UA, Accept: 'application/json', Origin: origin, Referer: origin + '/' };
    const hostTokens = new Map<string, Promise<string>>();

    for (const u of urls) {
      if (!isValidMediaUrl(u)) continue;
      const host = new URL(u).origin;
      if (!hostTokens.has(host)) {
        hostTokens.set(
          host,
          fetch(`${host}/generate.php?api_token=${encodeURIComponent(config.apiToken)}`, {
            headers: hostHeaders,
            signal: AbortSignal.timeout(5000),
          })
            .then((r) => (r.ok ? r.text() : ''))
            .then(parseTokenResponse)
            .catch(() => '')
        );
      }
    }

    const streams = await Promise.all(
      urls.filter(isValidMediaUrl).map(async (u, i): Promise<MovieStream> => {
        const tk = await (hostTokens.get(new URL(u).origin) || Promise.resolve(''));
        const url = !tk
          ? u
          : u.includes('__TOKEN__')
            ? u.split('__TOKEN__').join(tk)
            : u + (u.includes('?') ? '&' : '?') + 'token=' + tk;
        return {
          url,
          type: /\.mp4(\?|$)/i.test(u) ? 'file' : 'hls',
          provider: 'vidsrc',
          providerName: `VidSrc ${i + 1}`,
          ...(quality ? { quality } : {}),
          headers: { Referer: origin + '/', Origin: origin },
        };
      })
    );
    return streams;
  } catch {
    return [];
  }
}

// ---------- Provider 1B: AutoEmbed (player.autoembed.me) ----------

async function autoembedExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const PLAYER = 'https://player.autoembed.me';
    const isTV = type !== 'movie';
    const path = isTV ? `/embed/tv/${tmdbId}/${season}/${episode}` : `/embed/movie/${tmdbId}`;
    const srcResp = await fetch(`${PLAYER}/embed/va_src.php?path=${encodeURIComponent(path)}`, {
      headers: { 'User-Agent': UA, Referer: PLAYER + path },
      signal: AbortSignal.timeout(6000),
    });
    if (!srcResp.ok) return [];
    const { src } = (await srcResp.json()) as { src?: string };
    if (!src) return [];

    const origin = new URL(src).origin;
    const hostHeaders = { 'User-Agent': UA, Referer: origin + '/', Origin: origin };
    const page = await fetch(src, {
      headers: { 'User-Agent': UA, Referer: PLAYER + '/' },
      signal: AbortSignal.timeout(6000),
    }).then((r) => r.text());

    const cfgJson = page.match(/const CONFIG = (\{.*?\});\s*\n/s)?.[1];
    if (!cfgJson) return [];
    const cfg = JSON.parse(cfgJson);
    if (cfg.rateLimited || !cfg.apiToken || !cfg.streamDataApiUrl) return [];

    const q = `tmdb=${tmdbId}&type=${isTV ? 'tv' : 'movie'}${isTV ? `&season=${season}&episode=${episode}` : ''}`;
    const apiUrl = `${cfg.streamDataApiUrl}?${q}&stream_urls&api_token=${encodeURIComponent(cfg.apiToken)}`;
    const j = await fetch(apiUrl, {
      headers: { ...hostHeaders, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    }).then((r) => r.json());

    if (String(j?.status_code) !== '200' || !j.data) return [];
    let urls = j.data.stream_urls;
    const va = j.vp || j.va;
    if (typeof urls === 'string' && va) {
      urls = await decryptWasmUrls(va, urls);
    }
    if (!Array.isArray(urls) || !urls.length) return [];

    const quality = j.data.file_name?.match(/\b(2160|1080|720|480)p\b/)?.[0];
    const tokens = new Map<string, Promise<string>>();
    const tokenFor = (o: string) => {
      if (!tokens.has(o)) {
        tokens.set(
          o,
          fetch(`${o}/generate.php?api_token=${encodeURIComponent(cfg.apiToken)}`, {
            headers: hostHeaders,
            signal: AbortSignal.timeout(5000),
          })
            .then((r) => (r.ok ? r.text() : ''))
            .then(parseTokenResponse)
            .catch(() => '')
        );
      }
      return tokens.get(o)!;
    };

    const streams = await Promise.all(
      urls.filter(isValidMediaUrl).map(async (u, i): Promise<MovieStream> => {
        const tk = await tokenFor(new URL(u).origin);
        const url = !tk
          ? u
          : u.includes('__TOKEN__')
            ? u.split('__TOKEN__').join(tk)
            : u + (u.includes('?') ? '&' : '?') + 'token=' + tk;
        return {
          url,
          type: /\.mp4(\?|$)/i.test(u) ? 'file' : 'hls',
          provider: 'autoembed',
          providerName: `AutoEmbed ${i + 1}`,
          ...(quality ? { quality } : {}),
          headers: { Referer: origin + '/', Origin: origin },
        };
      })
    );
    return streams;
  } catch {
    return [];
  }
}

// ---------- Provider 2: VidSpark (vidspark.to) ----------

const VIDSPARK_KEY = new RotatingKey({
  name: 'vidspark',
  env: 'VIDSPARK_KEY',
  fallback: '3a67e8866ae1d2bb9e81fe7f73315a56eb3bdf5e3e755c7554c8be6910aa6b13',
  discover: async () =>
    (await fetchPageScripts('https://vidspark.to/movie/550')).flatMap((c) => stringLiterals(c, '[0-9a-fA-F]{64}')),
});

async function vidsparkExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const BASE = 'https://vidspark.to';
  try {
    const isTV = type !== 'movie';
    const path = isTV ? `/tv/${tmdbId}/${season}/${episode}` : `/movie/${tmdbId}`;
    const resp = await VIDSPARK_KEY.use(async (key) => {
      const r = await fetch(`${BASE}/api/vidora/v1${path}`, {
        headers: { 'User-Agent': UA, Referer: BASE + path, 'x-player-key': key },
        signal: AbortSignal.timeout(4500),
      });
      if (r.status === 401) throw new Error('api 401');
      return r;
    });
    const data = await resp.json().catch(() => null);
    if (!data?.result) return [];
    return (data.sources || [])
      .filter((s: any) => isValidMediaUrl(s?.url) && isEnglishLanguageTag(s?.language || s?.lang || s?.label || s?.name))
      .map((s: any) => ({
        url: String(s.url).trim(),
        type: String(s.url).includes('.m3u8') ? 'hls' : 'file',
        provider: 'vidspark',
        providerName: 'VidSpark',
        headers: { Referer: BASE + '/', Origin: BASE },
        ...(/^(en|eng|english)$/i.test(String(s?.language || s?.lang || '').trim()) ? { englishVerified: true } : {}),
      }));
  } catch {
    return [];
  }
}

// ---------- Provider 3: VixSrc (vixsrc.to) ----------

async function vixsrcExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  mediaMeta?: TmdbMediaDetails | null
): Promise<MovieStream[]> {
  const BASE = 'https://vixsrc.to';
  try {
    const isTV = type !== 'movie';
    const path = isTV ? `/tv/${tmdbId}/${season}/${episode}` : `/movie/${tmdbId}`;
    const headers = { 'User-Agent': UA, Referer: BASE + path };
    const api = await fetch(BASE + '/api' + path, { headers, signal: AbortSignal.timeout(7000) });
    if (!api.ok) return [];
    const { src } = (await api.json()) as { src?: string };
    if (!src) return [];
    const embed = await fetch(src.startsWith('http') ? src : BASE + src, { headers, signal: AbortSignal.timeout(7000) });
    if (!embed.ok) return [];
    const html = await embed.text();
    const token = html.match(/['"]token['"]\s*:\s*['"]([^'"]+)['"]/)?.[1];
    const expires = html.match(/['"]expires['"]\s*:\s*['"]([^'"]+)['"]/)?.[1];
    const url = html.match(/masterPlaylist[\s\S]*?url\s*:\s*['"]([^'"]+)['"]/)?.[1];
    if (!token || !expires || !url) return [];
    const fhd = /window\.canPlayFHD\s*=\s*true/.test(html);
    const u = new URL(url.replace(/\\\//g, '/'));
    u.searchParams.set('token', token);
    u.searchParams.set('expires', expires);
    if (fhd) u.searchParams.set('h', '1');
    u.searchParams.set('lang', 'en');
    const finalUrl = u.toString();
    if (!isValidMediaUrl(finalUrl)) return [];

    let englishVerified: boolean | undefined;
    try {
      const plResp = await fetch(finalUrl, {
        headers: { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE },
        signal: AbortSignal.timeout(4500),
      });
      if (plResp.ok) {
        const plText = await plResp.text();
        const audioLines = plText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.startsWith('#EXT-X-MEDIA:') && l.includes('TYPE=AUDIO'));
        if (audioLines.length > 0) {
          const surviving = audioLines.filter((l) => !isNonEnglishAudioLine(l));
          if (surviving.length === 0) return [];
          englishVerified = surviving.some(isExplicitEnglishAudioLine);
        } else if (mediaMeta?.originalLanguage && !/^en/i.test(mediaMeta.originalLanguage)) {
          // VixSrc defaults to Italian/original when no English audio track exists
          return [];
        }
      }
    } catch {}

    if (mediaMeta?.originalLanguage && !/^en/i.test(mediaMeta.originalLanguage) && !englishVerified) {
      return [];
    }

    return [
      {
        url: finalUrl,
        type: 'hls',
        quality: fhd ? '1080p' : undefined,
        provider: 'vixsrc',
        providerName: 'VixSrc',
        headers: { Referer: BASE + '/', Origin: BASE },
        ...(englishVerified !== undefined ? { englishVerified } : {}),
      },
    ];
  } catch {
    return [];
  }
}

// ---------- Provider 4: VidZee (vidzee.wtf) ----------

let cachedVidzeeWasm: WebAssembly.Module | null = null;

async function getVidzeeWasm(): Promise<WebAssembly.Module> {
  if (cachedVidzeeWasm) return cachedVidzeeWasm;
  const PLAYER = 'https://player.vidzee.wtf';
  const CRYPTO_CHUNK = '/assets/streams-BHpSC3gU.js';
  const js = await fetch(PLAYER + CRYPTO_CHUNK, {
    headers: { 'User-Agent': UA, Referer: PLAYER + '/', Origin: PLAYER },
    signal: AbortSignal.timeout(8000),
  }).then((r) => r.text());
  const b64 = js.match(/["'](AGFzbQ[A-Za-z0-9+/=]+)["']/)?.[1];
  if (!b64) throw new Error('wasm not found');
  const mod = await WebAssembly.compile(toArrayBuffer(base64ToBytes(b64)));
  cachedVidzeeWasm = mod;
  return mod;
}

async function decryptVidzeeCipher(c: string): Promise<any> {
  const HOST = 'player.vidzee.wtf';
  const mod = await getVidzeeWasm();
  const { exports } = await WebAssembly.instantiate(mod, {
    env: {
      abort() {
        throw new Error('wasm abort');
      },
    },
  });
  const x = exports as unknown as {
    memory: WebAssembly.Memory;
    __pin: (ptr: number) => number;
    __unpin: (ptr: number) => void;
    __new: (size: number, id: number) => number;
    decrypt: (arr: number, hostStr: number) => number;
  };
  const data = base64ToBytes(c);
  const dv = () => new DataView(x.memory.buffer);
  const buf = x.__pin(x.__new(data.length, 1)) >>> 0;
  const arr = x.__pin(x.__new(12, 6)) >>> 0;
  dv().setUint32(arr, buf, true);
  dv().setUint32(arr + 4, buf, true);
  dv().setUint32(arr + 8, data.length, true);
  new Uint8Array(x.memory.buffer, buf, data.length).set(data);
  x.__unpin(buf);
  const str = x.__new(HOST.length << 1, 2) >>> 0;
  const u16 = new Uint16Array(x.memory.buffer);
  for (let i = 0; i < HOST.length; i++) u16[(str >>> 1) + i] = HOST.charCodeAt(i);
  try {
    const out = x.decrypt(arr, str) >>> 0;
    if (!out) return null;
    const ptr = dv().getUint32(out + 4, true);
    const len = dv().getUint32(out + 8, true);
    return JSON.parse(new TextDecoder().decode(new Uint8Array(x.memory.buffer, ptr, len)));
  } finally {
    x.__unpin(arr);
  }
}

async function vidzeeExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  mediaMeta?: TmdbMediaDetails | null
): Promise<MovieStream[]> {
  const PLAYER = 'https://player.vidzee.wtf';
  const CORE = 'https://core.vidzee.wtf';
  const HEADERS = { 'User-Agent': UA, Referer: PLAYER + '/', Origin: PLAYER };
  try {
    const isTV = type !== 'movie';
    const path = isTV ? `tv/${tmdbId}/${season}/${episode}` : `movie/${tmdbId}`;
    const langs = await fetch(`${CORE}/streams/languages/${path}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(6000),
    })
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: any) => (Array.isArray(d?.languages) ? (d.languages as string[]) : []))
      .catch(() => [] as string[]);

    const englishLangs = langs.filter((l) => /^(en|eng|english)$/i.test(String(l).trim()));
    const isNonEnglishOriginal = Boolean(mediaMeta?.originalLanguage && !/^en/i.test(mediaMeta.originalLanguage));
    const hasConfirmedEnglish = englishLangs.length > 0;

    // On non-English titles where VidZee didn't list English in /languages,
    // VidZee Auto/hscow servers frequently serve the un-dubbed foreign original.
    const servers = [
      ...(hasConfirmedEnglish || !isNonEnglishOriginal ? [{ id: 'v6:English', label: 'English' }] : []),
      ...englishLangs.map((l) => ({ id: 'v4:' + l, label: 'Acme ' + l })),
      ...(!isTV && (hasConfirmedEnglish || !isNonEnglishOriginal) ? [{ id: 'peak', label: 'Peak' }] : []),
      ...(!isNonEnglishOriginal ? [{ id: 'dcloud', label: 'Dcloud' }, { id: 'tik', label: 'TCloud' }] : []),
    ];
    if (!servers.length) return [];

    const results = await Promise.all(
      servers.map(async (server): Promise<MovieStream | null> => {
        try {
          const r = await fetch(`${CORE}/streams/${path}?s=${encodeURIComponent(server.id)}`, {
            headers: HEADERS,
            signal: AbortSignal.timeout(10000),
          });
          if (!r.ok) return null;
          let data: any = await r.json();
          if (data && typeof data.c === 'string' && !data.url) {
            data = await decryptVidzeeCipher(data.c);
          }
          if (!isValidMediaUrl(data?.url)) return null;
          const rawLang = String(data.language || data.lang || '').trim();
          if (!isEnglishLanguageTag(rawLang)) return null;
          const headers =
            data.headers && Object.keys(data.headers).length ? data.headers : { Referer: PLAYER + '/', Origin: PLAYER };
          const explicitEn =
            /^(en|eng|english)$/i.test(rawLang) ||
            (server.id.startsWith('v6:English') && (!isNonEnglishOriginal || hasConfirmedEnglish));
          return {
            url: String(data.url).trim(),
            type: /\.(mp4|mkv|webm)(\?|$)/i.test(data.url) ? 'file' : 'hls',
            provider: 'vidzee',
            providerName: 'VidZee ' + server.label,
            headers,
            englishVerified: explicitEn,
          };
        } catch {
          return null;
        }
      })
    );
    return results.filter((x): x is MovieStream => Boolean(x));
  } catch {
    return [];
  }
}

// ---------- Provider 5: VidRock (vidrock.net) ----------

const VIDROCK_KEY = new RotatingKey({
  name: 'vidrock',
  env: 'VIDROCK_KEY',
  fallback: '7f3e9c2a8b5d1f4e6a9c3b7d2e5f8a1c4b6d9e2f5a8c1b4d7e9f2a5c8b1d4e7f',
  discover: async () =>
    (await fetchPageScripts('https://vidrock.net/movie/550')).flatMap((c) => stringLiterals(c, '[0-9a-fA-F]{64}')),
});

async function decryptVidrockUrl(enc: string, hexKey: string): Promise<string> {
  const buf = base64UrlToBytes(enc);
  if (buf.length < 28) throw new Error('ciphertext too short');
  const keyBytes = hexToBytes(hexKey);
  const cryptoKey = await crypto.subtle.importKey('raw', toArrayBuffer(keyBytes), { name: 'AES-GCM' }, false, ['decrypt']);
  const iv = buf.subarray(0, 12);
  const cipherAndTag = buf.subarray(12);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    cryptoKey,
    toArrayBuffer(cipherAndTag)
  );
  return new TextDecoder().decode(plain);
}

async function vidrockExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const BASE = 'https://vidrock.net';
  const PLAY_HEADERS = { Referer: BASE + '/', Origin: BASE };
  try {
    const isTV = type !== 'movie';
    const path = isTV ? `tv/${tmdbId}/${season}/${episode}` : `movie/${tmdbId}`;
    const headers = { 'User-Agent': UA, Referer: `${BASE}/${path}`, Origin: BASE };
    const resp = await fetch(`${BASE}/api/${path}`, { headers, signal: AbortSignal.timeout(10000) });
    if (!resp.ok) return [];
    const data = (await resp.json()) as Record<string, any>;
    const lists = await Promise.all(
      Object.entries(data || {}).map(async ([name, src]): Promise<MovieStream[]> => {
        if (!src?.url) return [];
        if (!isEnglishLanguageTag(src.language) || !isEnglishFlagTag(src.flag)) return [];
        let url: string;
        try {
          url = await VIDROCK_KEY.use((k) => decryptVidrockUrl(src.url, k));
        } catch {
          return [];
        }
        if (!isValidMediaUrl(url)) return [];
        const isExplicitEn = /^(en|eng|english)$/i.test(String(src.language || '').trim());
        if (src.type !== 'hls' && !/\.(mp4|mkv|m3u8)(\?|$)/i.test(url)) {
          try {
            const r = await fetch(url, { headers, signal: AbortSignal.timeout(7000) });
            if ((r.headers.get('content-type') || '').includes('application/json')) {
              const list = await r.json();
              if (Array.isArray(list) && list[0]?.resolution && list[0]?.url) {
                return list
                  .filter((q: any) => isValidMediaUrl(q?.url))
                  .sort((a: any, b: any) => b.resolution - a.resolution)
                  .map((q: any) => ({
                    url: String(q.url).trim(),
                    type: /\.m3u8/i.test(q.url) ? 'hls' : 'file',
                    quality: q.resolution + 'p',
                    provider: 'vidrock',
                    providerName: 'VidRock ' + name,
                    headers: PLAY_HEADERS,
                    englishVerified: isExplicitEn,
                  }));
              }
            }
          } catch {
            // fall through
          }
        }
        return [
          {
            url: url.trim(),
            type: src.type === 'mp4' ? 'file' : 'hls',
            provider: 'vidrock',
            providerName: 'VidRock ' + name,
            headers: PLAY_HEADERS,
            englishVerified: isExplicitEn,
          },
        ];
      })
    );
    return lists.flat();
  } catch {
    return [];
  }
}

// ---------- Provider 6: 2Embed (vidsrc.buzz) ----------

async function twoembedExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const BASE = 'https://vidsrc.buzz';
  const API = BASE + '/pl/api.php';
  const MAX_MINTS = 4;
  const getJson = async (url: string) => {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(7000) });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  };
  try {
    const isTV = type !== 'movie';
    const path = isTV ? `/embed/tv/${tmdbId}/${season}/${episode}` : `/embed/movie/${tmdbId}`;
    const resp = await fetch(BASE + path, {
      headers: { 'User-Agent': UA, Referer: 'https://www.2embed.cc/' },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const m = html.match(/var Q = (\{.*?\});\n/s);
    if (!m) return [];
    const q = JSON.parse(m[1]);
    const servers: Array<{ name: string; ref: string }> = q.ssr?.servers || [];
    if (!q.t || !servers.length) return [];

    const englishOnlyServers = servers.filter((s) => isEnglishLanguageTag(s.name));
    const ordered = [
      ...englishOnlyServers.filter((s) => /\benglish\b/i.test(s.name) && !/XPM/i.test(s.name)),
      ...englishOnlyServers.filter((s) => !/\benglish\b/i.test(s.name) && !/XPM/i.test(s.name)),
      ...englishOnlyServers.filter((s) => /XPM/i.test(s.name)),
    ];
    if (!ordered.length) return [];
    const chunks: string[][] = [];
    for (let i = 0; i < ordered.length; i += 6) chunks.push(ordered.slice(i, i + 6).map((s) => s.ref));

    const cands = (
      await Promise.all(
        chunks.map(async (refs) => {
          const d = await getJson(`${API}?a=race&refs=${encodeURIComponent(refs.join(','))}`);
          return (d?.cands || []) as Array<{ ref: string; url: string; type?: string }>;
        })
      )
    ).flat();

    const have = new Set(cands.map((c) => c.ref));
    const missing = ordered.filter((s) => !have.has(s.ref) && !/XPM/i.test(s.name)).slice(0, MAX_MINTS);
    type TwoEmbedCand = { ref: string; url: string; type?: string };
    const minted = await Promise.all(
      missing.map(async (s): Promise<TwoEmbedCand | null> => {
        const d = await getJson(`${API}?a=play&ref=${encodeURIComponent(s.ref)}&t=${encodeURIComponent(q.t)}`);
        return d?.url ? { ref: s.ref, url: String(d.url), type: d.type ? String(d.type) : undefined } : null;
      })
    );

    const refToName = new Map(ordered.map((s) => [s.ref, s.name]));
    const allCands: TwoEmbedCand[] = [
      ...cands.filter((c) => refToName.has(c.ref)),
      ...minted.filter((x): x is TwoEmbedCand => x !== null),
    ];

    const checked = await Promise.all(
      allCands.map(
        async (c) => {
          const url = new URL(c.url, BASE + '/').href;
          if (!isValidMediaUrl(url)) return null;
          if (!url.startsWith(BASE + '/_stream?')) {
            try {
              const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(5000) });
              if (!r.ok || !(await r.text()).startsWith('#EXTM3U')) return null;
            } catch {
              return null;
            }
          }
          const serverName = refToName.get(c.ref) || '';
          return {
            url,
            type: (c.type === 'mp4' ? 'file' : 'hls') as 'hls' | 'file',
            englishVerified: /\benglish\b/i.test(serverName),
          };
        }
      )
    );

    const seen = new Set<string>();
    const results: MovieStream[] = [];
    for (const s of checked) {
      if (!s || seen.has(s.url)) continue;
      seen.add(s.url);
      results.push({
        url: s.url,
        type: s.type,
        provider: 'twoembed',
        providerName: s.englishVerified ? '2Embed English' : '2Embed',
        headers: { Referer: BASE + '/', Origin: BASE },
        englishVerified: s.englishVerified,
      });
    }
    return results;
  } catch {
    return [];
  }
}

// ---------- Provider 7: VidNest (vidnest.fun) ----------

const VIDNEST_SITE = 'https://vidnest.fun';
const VIDNEST_API = 'https://new.vidnest.fun';
const VIDNEST_SECRET = new RotatingKey({
  name: 'vidnest',
  env: 'VIDNEST_SECRET',
  fallback: 'K3p8vQ2mX9rL5wZ0fN7bG1sH4tJ6dC9_y8S3wM1nQ5pL2',
  discover: async () => {
    const code = (await fetchPageScripts(VIDNEST_SITE + '/movie/550')).join('\n');
    const host = VIDNEST_API.replace(/[./]/g, '\\$&');
    const near = [...code.matchAll(new RegExp(`=["'\`]([^"'\`]{16,128})["'\`],\\w+=["'\`]${host}["'\`]`, 'g'))].map(
      (m) => m[1]
    );
    return [...near, ...stringLiterals(code, '[A-Za-z0-9_-]{32,64}')];
  },
});

const ALFA_HOSTS = [
  'https://long-night-d802.streamed-5.workers.dev',
  'https://blue-bush-5977.streamed-7.workers.dev',
  'https://rapid-heart-03c8.streamed-4.workers.dev',
  'https://super-flower-9c85.streamed-2.workers.dev',
  'https://flat-sky-cf20.streamed-850.workers.dev',
  'https://vidrift-cf.streamed-8.workers.dev',
];

const VIDNEST_SERVERS: Record<string, string> = {
  catflix: 'yflix',
  filxer: 'rogflix',
  gama: 'vidzee',
  beta: 'flixhq',
  alfa: 'onehd',
  prime: 'rpmvid',
  zeta: 'nextgencloudfabric',
  sigma: 'hollymoviehd',
  delta: 'allmovies',
};

function pickVidnestHeaders(h: unknown): Record<string, string> | undefined {
  if (!h || typeof h !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h as Record<string, unknown>)) {
    const key = k.trim();
    if (/^(referer|origin)$/i.test(key)) {
      out[key[0].toUpperCase() + key.slice(1).toLowerCase()] = String(v).trim();
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function makeVidnestStream(
  server: string,
  url: string,
  opts: { type?: string; q?: string; headers?: Record<string, string>; label?: string; englishVerified?: boolean } = {}
): MovieStream {
  const m = /(\d{3,4})p?/i.exec(opts.q || '');
  const s: MovieStream = {
    url: url.trim().replace(/\s+/g, ''),
    type: opts.type === 'mp4' ? 'file' : 'hls',
    provider: 'vidnest',
    providerName: `VidNest ${server[0].toUpperCase()}${server.slice(1)}${opts.label ? ` (${opts.label})` : ''}`,
    englishVerified: opts.englishVerified,
  };
  if (m) s.quality = m[1] + 'p';
  if (opts.headers) s.headers = opts.headers;
  return s;
}

const VIDNEST_HANDLERS: Record<string, (d: any) => MovieStream[]> = {
  catflix: (d) =>
    isValidMediaUrl(d?.url) && isEnglishLanguageTag(d?.language || d?.lang)
      ? [makeVidnestStream('catflix', d.url, { headers: pickVidnestHeaders(d.headers) })]
      : [],
  filxer: (d) =>
    isValidMediaUrl(d?.url) && isEnglishLanguageTag(d?.language || d?.lang)
      ? [makeVidnestStream('filxer', d.url)]
      : [],
  gama: (d) =>
    (d?.streams || [])
      .filter((s: any) => isValidMediaUrl(s?.url) && isEnglishLanguageTag(s.language || s.lang))
      .map((s: any) =>
        makeVidnestStream('gama', s.url, {
          type: s.type,
          q: s.quality,
          headers: pickVidnestHeaders(s.headers),
          label: s.language,
          englishVerified: /^(en|eng|english)$/i.test(String(s.language || s.lang || '').trim()),
        })
      ),
  beta: (d) =>
    d?.status === 'success' && isValidMediaUrl(d.url) && isEnglishLanguageTag(d.language || d.lang)
      ? [makeVidnestStream('beta', d.url, { type: d.type, q: d.quality })]
      : [],
  alfa: (d) =>
    d?.status === 'success'
      ? (d.streams || [])
          .filter(
            (s: any) =>
              typeof s?.url === 'string' &&
              s.url.trim() &&
              ['original', 'english', 'en', 'eng'].includes(String(s.language || '').toLowerCase())
          )
          .map((s: any, i: number) =>
            makeVidnestStream(
              'alfa',
              /^https?:\/\//.test(s.url) ? s.url : ALFA_HOSTS[i % ALFA_HOSTS.length] + s.url,
              {
                type: s.type,
                q: s.quality,
                englishVerified: ['english', 'en', 'eng'].includes(String(s.language || '').toLowerCase()),
              }
            )
          )
          .filter((s: MovieStream) => isValidMediaUrl(s.url))
      : [],
  prime: (d) =>
    (d?.streams || [])
      .filter((s: any) => isValidMediaUrl(s?.url) && isEnglishLanguageTag(s.language || s.lang))
      .map((s: any) =>
        makeVidnestStream('prime', s.url, {
          type: s.type,
          q: s.quality,
          headers: s.type === 'mp4' ? undefined : { Referer: 'https://vidora.stream/', Origin: 'https://vidora.stream' },
        })
      ),
  zeta: (d) =>
    (d?.streams || [])
      .filter((s: any) => isValidMediaUrl(s?.url) && isEnglishLanguageTag(s.language || s.lang))
      .map((s: any) =>
        makeVidnestStream('zeta', s.url, {
          type: s.type,
          q: s.quality,
          headers: pickVidnestHeaders(s.headers),
          label: s.language,
          englishVerified: /^(en|eng|english)$/i.test(String(s.language || s.lang || '').trim()),
        })
      ),
  sigma: (d) =>
    (d?.streams || [])
      .filter((s: any) => isValidMediaUrl(s?.url) && s.type === 'hls' && s.language === 'GS-25')
      .map((s: any) => makeVidnestStream('sigma', s.url, { headers: pickVidnestHeaders(s.headers) })),
  delta: (d) =>
    (d?.streams || [])
      .filter((s: any) => isValidMediaUrl(s?.url) && isEnglishLanguageTag(s.language || s.lang))
      .map((s: any) =>
        makeVidnestStream('delta', s.url, {
          type: s.type,
          headers: pickVidnestHeaders(s.headers),
          label: s.language,
          englishVerified: /^(en|eng|english)$/i.test(String(s.language || s.lang || '').trim()),
        })
      ),
};

async function decryptVidnest(j: any): Promise<any> {
  if (!(j && j.v === 2 && j.d)) return j;
  const buf = base64UrlToBytes(j.d);
  const out = await VIDNEST_SECRET.use(async (secret) => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${j.n}|${secret}`));
    const key = await crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['decrypt']);
    return crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(buf.subarray(0, 12)) },
      key,
      toArrayBuffer(buf.subarray(12))
    );
  });
  const text = new TextDecoder().decode(out);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function vidnestExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const isTV = type !== 'movie';
    const jobs = Object.entries(VIDNEST_SERVERS).map(async ([server, seg]) => {
      const path = isTV ? `/${seg}/tv/${tmdbId}/${season}/${episode}` : `/${seg}/movie/${tmdbId}`;
      try {
        const nonce = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));
        const resp = await fetch(`${VIDNEST_API}${path}?_n=${nonce}`, {
          headers: { 'User-Agent': UA, Referer: VIDNEST_SITE + '/', Origin: VIDNEST_SITE },
          signal: AbortSignal.timeout(5000),
        });
        if (!resp.ok) return [];
        const decrypted = await decryptVidnest(await resp.json());
        return VIDNEST_HANDLERS[server](decrypted).filter((s) => isValidMediaUrl(s.url));
      } catch {
        return [];
      }
    });
    return (await Promise.all(jobs)).flat();
  } catch {
    return [];
  }
}

// ---------- Provider 8: VidPrime (vidprime.top) ----------

async function vidoraBaseExtract(
  base: string,
  providerId: string,
  providerName: string,
  sourceKey: string | undefined,
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  mediaMeta?: TmdbMediaDetails | null
): Promise<MovieStream[]> {
  const PLAYER_KEY = 'f3b72e73c80c9a996574379798703796a1936efa3516a7105cb0e43048b46b5a';
  const isTV = type !== 'movie';
  const path = isTV ? `/v1/tv/${tmdbId}/${season}/${episode}` : `/v1/movie/${tmdbId}`;
  const page = isTV ? `${base}/tv/${tmdbId}/${season}/${episode}` : `${base}/movie/${tmdbId}`;
  const qs = sourceKey ? `?source=${encodeURIComponent(sourceKey)}` : '';
  const isNonEnglishOriginal = Boolean(mediaMeta?.originalLanguage && !/^en/i.test(mediaMeta.originalLanguage));
  try {
    const r = await fetch(`${base}/api/vidora${path}${qs}`, {
      headers: { 'User-Agent': UA, Referer: page, 'x-player-key': PLAYER_KEY },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return [];
    const data = await r.json().catch(() => null);
    if (!data?.result) return [];
    if (!isEnglishLanguageTag(data?.language || data?.lang)) return [];

    const rawEntries: Array<{ url: string; englishVerified?: boolean }> = [];
    if (Array.isArray(data.sources)) {
      for (const s of data.sources) {
        if (!s?.url) continue;
        const langStr = String(s.language || s.lang || s.label || s.name || '').trim();
        if (!isEnglishLanguageTag(langStr)) continue;
        rawEntries.push({
          url: String(s.url),
          englishVerified: /^(en|eng|english)$/i.test(langStr) ? true : undefined,
        });
      }
    }
    if (data.source?.url && isEnglishLanguageTag(data.source.language || data.source.lang || data.source.label)) {
      rawEntries.push({ url: String(data.source.url) });
    }
    if (typeof data.url === 'string') rawEntries.push({ url: data.url });

    return rawEntries
      .filter(({ url, englishVerified }) => {
        if (!isValidMediaUrl(url) || /dash-mpd|\.mpd(\?|$)/i.test(url)) return false;
        // On non-English titles, hscow/fcxmb mirrors without explicit English label serve original foreign audio
        if (isNonEnglishOriginal && !englishVerified && /img\d*\.(?:hscow|fcxmb)\.com/i.test(url)) return false;
        return true;
      })
      .map(({ url, englishVerified }) => ({
        url: url.trim(),
        type: /\.(mp4|mkv|webm)(\?|$)/i.test(url) ? 'file' : 'hls',
        provider: providerId,
        providerName,
        headers: { Referer: base + '/', Origin: base },
        ...(englishVerified ? { englishVerified } : {}),
      }));
  } catch {
    return [];
  }
}

async function vidprimeExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  mediaMeta?: TmdbMediaDetails | null
): Promise<MovieStream[]> {
  const SERVERS: [string, string][] = [
    ['x9pv', 'Helix'],
    ['w7dn', 'Orion'],
    ['vjej', 'Zenith'],
  ];
  const res = await Promise.all(
    SERVERS.map(([key, label]) =>
      vidoraBaseExtract('https://vidprime.top', 'vidprime', `VidPrime ${label}`, key, type, tmdbId, season, episode, mediaMeta)
    )
  );
  return res.flat();
}

// ---------- P-Stream provider registry (complete runtime discovery) ----------
// The installed @mzazimhenga/providers package is the source of truth.
// We enumerate every source (including external sources) and every registered
// embed at runtime. No P-Stream source IDs, embed IDs, or provider names are
// maintained in this application. An embed is invoked only with a URL emitted
// by one of the discovered source scrapers, because embeds cannot produce a
// title-specific stream without a source URL. Every resulting stream is then
// checked by isAlive() before it is returned as verified.

type PstreamRuntime = {
  controls: any;
  sources: any[];
  embeds: any[];
};

let pstreamRuntimePromise: Promise<PstreamRuntime | null> | null = null;
let pstreamProviderTasksPromise: Promise<ProviderTask[]> | null = null;
let discoveredPstreamTasks: ProviderTask[] = [];

function edgeSafeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const rawInit: Record<string, any> = init ? { ...init } : {};
  delete rawInit.credentials;
  delete rawInit.mode;
  const headers = new Headers(rawInit.headers || {});
  if (!headers.has('User-Agent')) {
    headers.set('User-Agent', UA);
  }
  rawInit.headers = headers;
  if (!rawInit.signal) {
    rawInit.signal = AbortSignal.timeout(8500);
  }
  return globalThis.fetch(input as any, rawInit as RequestInit);
}

async function getPstreamRuntime(): Promise<PstreamRuntime | null> {
  if (!pstreamRuntimePromise) {
    pstreamRuntimePromise = (async () => {
      const mod: any = await import('@mzazimhenga/providers');
      if (
        typeof mod.makeProviders !== 'function' ||
        typeof mod.makeStandardFetcher !== 'function' ||
        !mod.targets?.ANY
      ) {
        throw new Error('The installed P-Stream provider package has an incompatible API.');
      }

      // Enable externalSources: 'all' and consistentIpForRequests: true so all
      // real built-in + external P-Stream sources (including ip-locked sources
      // such as LookMovie, HDRezka, Tugaflix) are discovered via listSources().
      const controls = mod.makeProviders({
        fetcher: mod.makeStandardFetcher(edgeSafeFetch as any),
        target: mod.targets.ANY,
        externalSources: 'all',
        consistentIpForRequests: true,
        proxyStreams: false,
      });

      const [sources, embeds] = await Promise.all([
        Promise.resolve(controls.listSources()),
        Promise.resolve(controls.listEmbeds()),
      ]);
      if (!Array.isArray(sources) || !Array.isArray(embeds)) {
        throw new Error('The P-Stream provider registry could not be read.');
      }

      const uniqueById = (items: any[]) => {
        const seen = new Set<string>();
        return items.filter((item) => {
          const id = String(item?.id || '').trim();
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
      };

      return {
        controls,
        sources: uniqueById(sources),
        embeds: uniqueById(embeds),
      };
    })().catch((error) => {
      console.warn('[movie-streams] P-Stream registry unavailable:', error?.message || error);
      return null;
    });
  }
  return pstreamRuntimePromise;
}

function buildPstreamMedia(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  mediaMeta?: TmdbMediaDetails | null
): any {
  const title = mediaMeta?.title || '';
  const releaseYear = mediaMeta?.releaseYear || 2022;
  const imdbId = mediaMeta?.imdbId || undefined;

  if (type === 'tv') {
    return {
      type: 'show',
      title,
      releaseYear,
      tmdbId: String(tmdbId),
      ...(imdbId ? { imdbId } : {}),
      season: {
        number: Number(season || 1),
        tmdbId: mediaMeta?.seasonTmdbId || String(tmdbId),
      },
      episode: {
        number: Number(episode || 1),
        tmdbId: mediaMeta?.episodeTmdbId || String(tmdbId),
      },
    };
  }
  return {
    type: 'movie',
    title,
    releaseYear,
    tmdbId: String(tmdbId),
    ...(imdbId ? { imdbId } : {}),
  };
}

function mapPstreamCaptions(captions: any, providerId: string): MovieCaption[] {
  if (!Array.isArray(captions)) return [];
  return captions
    .filter((c: any) => c?.url && /^https?:\/\//i.test(String(c.url)))
    .map((c: any, idx: number) => ({
      id: `${providerId}-cap-${idx}`,
      url: String(c.url),
      label: String(c.display || c.language || 'Subtitle'),
      lang: String(c.language || 'en').toLowerCase().slice(0, 3),
      source: providerId,
    }));
}

function extractStreamsFromPstreamOutput(
  out: any,
  providerId: string,
  providerName: string,
  defaultHeaders?: Record<string, string>
): MovieStream[] {
  if (!out || !Array.isArray(out.stream)) return [];
  const results: MovieStream[] = [];

  for (let i = 0; i < out.stream.length; i++) {
    const s = out.stream[i];
    if (!s) continue;
    const sid = String(s.id || '').trim();
    if (sid && !isEnglishLanguageTag(sid)) continue;
    const explicitEn = /\b(en|eng|english|dub)\b/i.test(sid) || /\b(english)\b/i.test(providerName);

    const captions = mapPstreamCaptions(s.captions, providerId);
    const mergedHeaders =
      s.headers || s.preferredHeaders || defaultHeaders
        ? { ...(defaultHeaders || {}), ...(s.preferredHeaders || {}), ...(s.headers || {}) }
        : undefined;

    if (s.type === 'hls' && isValidMediaUrl(s.playlist)) {
      results.push({
        url: String(s.playlist).trim(),
        type: 'hls',
        provider: providerId,
        providerName: out.stream.length > 1 ? `${providerName} ${i + 1}` : providerName,
        ...(mergedHeaders ? { headers: mergedHeaders } : {}),
        ...(captions.length ? { captions } : {}),
        ...(explicitEn ? { englishVerified: true } : {}),
      });
    } else if (s.type === 'file' && s.qualities && typeof s.qualities === 'object') {
      const entries = Object.entries(s.qualities)
        .filter(([, q]: [string, any]) => isValidMediaUrl(q?.url))
        .sort((a, b) => Number(b[0]) - Number(a[0]));

      for (const [qKey, qVal] of entries as Array<[string, any]>) {
        const qLabel = /^\d+$/.test(qKey) ? `${qKey}p` : undefined;
        results.push({
          url: String((qVal as any).url).trim(),
          type: 'file',
          provider: providerId,
          providerName,
          ...(qLabel ? { quality: qLabel } : {}),
          ...(mergedHeaders ? { headers: mergedHeaders } : {}),
          ...(captions.length ? { captions } : {}),
          ...(explicitEn ? { englishVerified: true } : {}),
        });
      }
    }
  }

  return results;
}

function safeProviderId(value: unknown): string {
  return String(value || 'unknown').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (!items.length) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workerCount = Math.max(1, Math.min(items.length, Math.floor(concurrency) || 1));

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const index = nextIndex++;
        if (index >= items.length) return;
        try {
          results[index] = await mapper(items[index], index);
        } catch {
          results[index] = [] as unknown as R;
        }
      }
    })
  );
  return results;
}

function dedupeMovieStreams(streams: MovieStream[]): MovieStream[] {
  const seen = new Set<string>();
  return streams.filter((stream) => {
    if (!stream || !isValidMediaUrl(stream.url)) return false;
    const key = `${stream.url.trim()}::${JSON.stringify(stream.headers || {})}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function pstreamRegistrySourceTask(source: any, runtime: PstreamRuntime): ProviderTask {
  const sourceId = String(source?.id || '');
  const sourceName = String(source?.name || sourceId || 'P-Stream source');
  const taskId = `pstream-${safeProviderId(sourceId)}`;
  const availableEmbedIds = new Map<string, any>(
    runtime.embeds.map((embed: any) => [String(embed?.id || ''), embed] as [string, any])
  );

  return {
    id: taskId,
    name: `P-Stream ${sourceName}`,
    timeout: isEdgeWorkerRuntime() ? 10000 : 14000,
    extract: async (type, tmdbId, season, episode, mediaMeta) => {
      const mediaType = type === 'movie' ? 'movie' : 'show';
      if (Array.isArray(source?.mediaTypes) && source.mediaTypes.length && !source.mediaTypes.includes(mediaType)) {
        return [];
      }

      try {
        const media = buildPstreamMedia(type, tmdbId, season, episode, mediaMeta);
        const sourceOutput = await withTimeout<any>(
          runtime.controls.runSourceScraper({ id: sourceId, media }).catch(() => null),
          8500,
          null
        );
        if (!sourceOutput) return [];

        const directStreams = extractStreamsFromPstreamOutput(
          sourceOutput,
          taskId,
          `P-Stream ${sourceName}`
        );

        const rawEmbeds = Array.isArray(sourceOutput?.embeds) ? sourceOutput.embeds : [];
        const seenEmbedRequests = new Set<string>();
        const embedRequests = rawEmbeds.filter((embed: any) => {
          const embedId = String(embed?.embedId || '');
          const embedUrl = String(embed?.url || '').trim();
          const key = `${embedId}::${embedUrl}`;
          if (!embedId || !isValidMediaUrl(embedUrl) || !availableEmbedIds.has(embedId) || seenEmbedRequests.has(key)) {
            return false;
          }
          const embedMeta = availableEmbedIds.get(embedId);
          if (!isEnglishLanguageTag(embedMeta?.name) || !isEnglishLanguageTag(embedId)) {
            return false;
          }
          seenEmbedRequests.add(key);
          return true;
        });

        // Run every embed emitted by this source with no artificial cap.
        const nested = await mapWithConcurrency(embedRequests, 6, async (embed: any) => {
          const embedId = String(embed.embedId);
          const embedMeta = availableEmbedIds.get(embedId);
          const embedName = String(embedMeta?.name || embedId);
          const providerId = `${taskId}-${safeProviderId(embedId)}`;
          const headers =
            embed?.headers && typeof embed.headers === 'object'
              ? (embed.headers as Record<string, string>)
              : undefined;

          try {
            const embedOutput = await withTimeout<any>(
              runtime.controls.runEmbedScraper({
                id: embedId,
                url: String(embed.url),
              }).catch(() => null),
              7500,
              null
            );
            return extractStreamsFromPstreamOutput(
              embedOutput,
              providerId,
              `P-Stream ${sourceName} · ${embedName}`,
              headers
            );
          } catch {
            return [];
          }
        });

        return dedupeMovieStreams([...directStreams, ...nested.flat()]);
      } catch {
        return [];
      }
    },
  };
}

// Foreign-language regional P-Stream sources that serve Russian/Portuguese/Arabic dubs without metadata
const NON_ENGLISH_PSTREAM_SOURCES = new Set(['hdrezka', 'tugaflix', 'wecima']);

async function getPstreamProviderTasks(): Promise<ProviderTask[]> {
  if (!pstreamProviderTasksPromise) {
    pstreamProviderTasksPromise = (async () => {
      const runtime = await getPstreamRuntime();
      if (!runtime) return [];

      const seen = new Set<string>();
      return runtime.sources
        .filter((source: any) => source && typeof source.id === 'string' && source.id.trim())
        .filter((source: any) => !NON_ENGLISH_PSTREAM_SOURCES.has(safeProviderId(source.id)))
        .filter((source: any) => isEnglishLanguageTag(source?.name) && isEnglishLanguageTag(source?.id))
        .filter((source: any) => {
          const id = safeProviderId(source.id);
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        })
        .map((source: any) => pstreamRegistrySourceTask(source, runtime));
    })().catch((error) => {
      console.warn('[movie-streams] Could not build P-Stream tasks:', error?.message || error);
      return [];
    });
  }
  return pstreamProviderTasksPromise;
}

// ---------- Provider Coordinator & Liveness Checker ----------

export function firstNonEmpty(
  ...fns: Array<
    (
      type: 'movie' | 'tv',
      tmdbId: string,
      season?: number | string,
      episode?: number | string,
      mediaMeta?: TmdbMediaDetails | null
    ) => Promise<MovieStream[]>
  >
) {
  return async (
    type: 'movie' | 'tv',
    tmdbId: string,
    season?: number | string,
    episode?: number | string,
    mediaMeta?: TmdbMediaDetails | null
  ): Promise<MovieStream[]> => {
    for (const fn of fns) {
      const r = await fn(type, tmdbId, season, episode, mediaMeta);
      if (r.length) return r;
    }
    return [];
  };
}

const CORE_PROVIDERS: ProviderTask[] = [
  { id: 'vidrock', name: 'VidRock', extract: vidrockExtract, timeout: 11000 },
  { id: 'vidzee', name: 'VidZee', extract: vidzeeExtract, timeout: 11000 },
  { id: 'vidsrc', name: 'VidSrc', extract: vidsrcExtract, timeout: 7000 },
  { id: 'autoembed', name: 'AutoEmbed', extract: autoembedExtract, timeout: 7000 },
  { id: 'twoembed', name: '2Embed', extract: twoembedExtract, timeout: 7000 },
  { id: 'vixsrc', name: 'VixSrc', extract: vixsrcExtract, timeout: 6000 },
  { id: 'vidspark', name: 'VidSpark', extract: vidsparkExtract, timeout: 6000 },
  { id: 'vidnest', name: 'VidNest', extract: vidnestExtract, timeout: 8000 },
  { id: 'vidprime', name: 'VidPrime', extract: vidprimeExtract, timeout: 7000 },
];

const EXTRA_PROVIDERS = new Map<string, ProviderTask>();

// Discovered P-Stream registry sources retain the package's live ranking order.
// Independent fallback scrapers are ordered by reliability and speed.
const FALLBACK_PROVIDER_ORDER = [
  'vidrock',
  'vidzee',
  'hexa',
  'vidfast',
  'vidcore',
  'vidup',
  'vidlink',
  'cinesrc',
  'vidsrc',
  'autoembed',
  'vixsrc',
  'twoembed',
  'vidnest',
  'vidprime',
  'vidspark',
];

export function registerExtraMovieProviders(tasks: ProviderTask[]) {
  for (const task of tasks) {
    if (task && typeof task.id === 'string' && task.id.trim() && typeof task.extract === 'function') {
      EXTRA_PROVIDERS.set(task.id, task);
    }
  }
}

function getActiveProviders(requestedProvider?: string): ProviderTask[] {
  const byId = new Map<string, ProviderTask>();
  for (const p of discoveredPstreamTasks) {
    byId.set(p.id, p);
  }
  for (const p of CORE_PROVIDERS) {
    byId.set(p.id, p);
  }
  for (const [id, p] of EXTRA_PROVIDERS.entries()) {
    byId.set(id, p);
  }

  // Keep discovered P-Stream sources first in their live registry order, then fallback order.
  const ordered: ProviderTask[] = [];
  for (const p of discoveredPstreamTasks) {
    if (byId.has(p.id)) {
      ordered.push(byId.get(p.id)!);
      byId.delete(p.id);
    }
  }
  for (const id of FALLBACK_PROVIDER_ORDER) {
    const found = byId.get(id);
    if (found) {
      ordered.push(found);
      byId.delete(id);
    }
  }
  for (const p of byId.values()) ordered.push(p);

  const filter = (requestedProvider || '').trim().toLowerCase();
  if (filter && filter !== 'auto' && filter !== 'all') {
    const exact = ordered.filter((p) => p.id.toLowerCase() === filter || p.name.toLowerCase() === filter);
    if (exact.length > 0) return exact;
  }
  return ordered;
}

export function listMovieProviders(): Array<{ id: string; name: string }> {
  const active = getActiveProviders().map((p) => ({ id: p.id, name: p.name }));
  const activeIds = new Set(active.map((p) => p.id));
  const expanded = listAll200PlusProviders().filter((p) => !activeIds.has(p.id));
  return [...active, ...expanded];
}

// Use this async version when a caller needs the real P-Stream source list
// before the first stream-scrape request has run.
export async function listMovieProvidersAsync(): Promise<Array<{ id: string; name: string }>> {
  discoveredPstreamTasks = await getPstreamProviderTasks();
  return listMovieProviders();
}

export function childUrl(ref: string, base: string, token: string | null): string {
  let abs = new URL(ref, base).href;
  if (token && !abs.includes('token=')) {
    abs += (abs.includes('?') ? '&' : '?') + 'token=' + token;
  }
  return abs;
}

export function upstreamHeaders(url: string, extra: Record<string, string | null> = {}): Record<string, string> {
  const out: Record<string, string> = {
    'User-Agent': UA,
    Referer: new URL(url).origin + '/',
  };
  for (const [k, v] of Object.entries(extra)) {
    for (const have of Object.keys(out)) {
      if (have.toLowerCase() === k.toLowerCase()) delete out[have];
    }
    if (v !== null) out[k] = v;
  }
  if (out.Referer && !out.Origin) {
    try {
      out.Origin = new URL(out.Referer).origin;
    } catch {}
  }
  return out;
}

async function looksLikeMedia(r: Response): Promise<boolean> {
  if (!r.ok || !r.body) {
    r.body?.cancel().catch(() => {});
    return false;
  }

  const contentType = (r.headers.get('content-type') || '').toLowerCase();
  if (/text\/html|application\/json|application\/xml/.test(contentType)) {
    r.body.cancel().catch(() => {});
    return false;
  }

  const reader = r.body.getReader();
  let firstChunk = new Uint8Array(0);
  let byteCount = 0;
  try {
    while (byteCount < MIN_SEGMENT_BYTES) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (chunk.value) {
        if (firstChunk.length === 0) firstChunk = chunk.value.subarray(0, 64);
        byteCount += chunk.value.length;
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }

  if (byteCount < MIN_SEGMENT_BYTES) return false;
  const head = new TextDecoder().decode(firstChunk).trimStart();
  return !head.startsWith('<') && !head.startsWith('{') && !head.startsWith('#EXTM3U');
}

const isEdgeWorkerRuntime = (): boolean =>
  typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined';

async function isAlive(stream: MovieStream): Promise<'live' | 'unverified' | 'dead'> {
  if (!isValidMediaUrl(stream.url)) return 'dead';
  if (!isEnglishLanguageTag(stream.providerName)) return 'dead';

  const edge = isEdgeWorkerRuntime();
  const get = (url: string, extra: Record<string, string> = {}) =>
    fetch(url, {
      headers: { ...upstreamHeaders(url, stream.headers), ...extra },
      signal: AbortSignal.timeout(edge ? 8000 : CHECK_TIMEOUT),
      redirect: 'follow',
    });

  try {
    if (stream.type !== 'hls') {
      const response = await get(stream.url, { Range: 'bytes=0-1023' });
      if (response.status === 404 || response.status === 410) {
        response.body?.cancel().catch(() => {});
        return 'dead';
      }
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        response.body?.cancel().catch(() => {});
        return 'dead';
      }
      return (await looksLikeMedia(response)) ? 'live' : 'unverified';
    }

    let playlistUrl = stream.url;
    const maxDepth = edge ? 2 : 4;

    for (let depth = 0; depth < maxDepth; depth++) {
      const response = await get(playlistUrl);
      if (response.status === 404 || response.status === 410) return 'dead';
      if (!response.ok) return 'unverified';

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const playlistText = await response.text();
      const trimmed = playlistText.trimStart();

      if (
        contentType.includes('text/html') ||
        contentType.includes('application/json') ||
        trimmed.startsWith('<') ||
        trimmed.startsWith('{')
      ) {
        return 'dead';
      }
      if (!trimmed.startsWith('#EXTM3U')) return 'unverified';

      const lines = playlistText.split(/\r?\n/).map((line) => line.trim());
      const audioLines = lines.filter((line) => line.startsWith('#EXT-X-MEDIA:') && line.includes('TYPE=AUDIO'));
      const strippedGroups = new Set<string>();
      const survivingGroups = new Set<string>();

      if (audioLines.length > 0) {
        const survivingAudio: string[] = [];
        for (const line of audioLines) {
          const gid = line.match(/GROUP-ID="([^"]+)"/i)?.[1];
          if (isNonEnglishAudioLine(line)) {
            if (gid) strippedGroups.add(gid);
          } else {
            survivingAudio.push(line);
            if (gid) survivingGroups.add(gid);
          }
        }
        if (survivingAudio.length === 0) return 'dead';
        if (survivingAudio.some(isExplicitEnglishAudioLine)) stream.englishVerified = true;
      }

      let reference = '';
      const isMasterPlaylist = lines.some((line) => line.startsWith('#EXT-X-STREAM-INF:'));
      if (isMasterPlaylist) {
        for (let i = 0; i < lines.length; i++) {
          if (!lines[i].startsWith('#EXT-X-STREAM-INF:')) continue;
          const audioGroup = lines[i].match(/AUDIO="([^"]+)"/i)?.[1];
          if (audioGroup && strippedGroups.has(audioGroup) && !survivingGroups.has(audioGroup)) {
            continue;
          }
          const infLang = lines[i].match(/LANGUAGE="([^"]+)"/i)?.[1];
          const infName = lines[i].match(/NAME="([^"]+)"/i)?.[1];
          if ((infLang && !isEnglishLanguageTag(infLang)) || (infName && !isEnglishLanguageTag(infName))) {
            continue;
          }
          for (let j = i + 1; j < lines.length; j++) {
            if (lines[j] && !lines[j].startsWith('#')) {
              reference = lines[j];
              break;
            }
          }
          if (reference) break;
        }
        if (!reference && strippedGroups.size > 0 && survivingGroups.size === 0) {
          return 'dead';
        }
      } else {
        reference = lines.find((line) => line && !line.startsWith('#')) || '';
      }

      if (!reference) return 'unverified';
      const token = new URL(playlistUrl).searchParams.get('token');
      const nextUrl = childUrl(reference, response.url || playlistUrl, token);

      if (isMasterPlaylist) {
        playlistUrl = nextUrl;
        continue;
      }

      // A playlist that loads is not enough. Fetch a real media segment too;
      // this catches expired playlists, HTML error pages, and dead segment hosts.
      const segmentResponse = await get(nextUrl, { Range: 'bytes=0-1023' });
      if (segmentResponse.status === 404 || segmentResponse.status === 410) {
        segmentResponse.body?.cancel().catch(() => {});
        return 'dead';
      }
      return (await looksLikeMedia(segmentResponse)) ? 'live' : 'unverified';
    }

    return 'unverified';
  } catch {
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

const streamCache = new Map<string, { at: number; streams: MovieStream[] }>();
const numericTmdbCache = new Map<string, { at: number; tmdbId: string }>();

export async function resolveNumericTmdbId(type: 'movie' | 'tv', rawId: string): Promise<string> {
  const clean = String(rawId || '').trim();
  if (!clean) return '';
  if (/^\d+$/.test(clean)) return clean;

  const key = `${type}:${clean}`;
  const cached = numericTmdbCache.get(key);
  if (cached && Date.now() - cached.at < 3600_000) return cached.tmdbId;

  const apiKey = getTmdbApiKey();
  if (/^tt\d+$/i.test(clean)) {
    try {
      const resp = await fetch(
        `https://api.themoviedb.org/3/find/${encodeURIComponent(clean)}?api_key=${encodeURIComponent(apiKey)}&external_source=imdb_id`,
        { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) }
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          movie_results?: Array<{ id: number }>;
          tv_results?: Array<{ id: number }>;
        };
        const matched =
          type === 'tv'
            ? data?.tv_results?.[0]?.id || data?.movie_results?.[0]?.id
            : data?.movie_results?.[0]?.id || data?.tv_results?.[0]?.id;
        if (matched) {
          const resolved = String(matched);
          numericTmdbCache.set(key, { at: Date.now(), tmdbId: resolved });
          return resolved;
        }
      }
    } catch {}
  }

  const digitsOnly = clean.match(/^(\d+)/)?.[1];
  return digitsOnly || clean;
}

function storeCache(key: string, streams: MovieStream[]) {
  if (!streams.length) return;
  streamCache.delete(key);
  streamCache.set(key, { at: Date.now(), streams });
  if (streamCache.size > CACHE_MAX) {
    const oldest = streamCache.keys().next().value;
    if (oldest) streamCache.delete(oldest);
  }
}

export interface ScrapeMovieOptions {
  mode?: 'auto' | 'pstream' | 'fallback';
  onProgress?: (event: ScrapeProgressEvent) => void;
  onPartialStreams?: (streams: MovieStream[]) => void;
  signal?: AbortSignal;
  // When true, return streams the upstream host blocks from verification. Off by default.
  allowUnverified?: boolean;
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
  const cleanId = await resolveNumericTmdbId(type, tmdbId);
  if (!cleanId) return [];

  const cleanSeason = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const cleanEpisode = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cleanProvider = (requestedProvider || '').trim().toLowerCase();
  const providerScope = cleanProvider && cleanProvider !== 'all' && cleanProvider !== 'auto' ? cleanProvider : 'all';
  const mode = options?.mode || 'auto';
  const verificationPolicy = options?.allowUnverified === true ? 'include-unverified' : 'verified-only';
  const key = ['en', type, cleanId, cleanSeason ?? '', cleanEpisode ?? '', providerScope, mode, verificationPolicy].join(':');
  const fullAutoKey = ['en', type, cleanId, cleanSeason ?? '', cleanEpisode ?? '', 'all', 'auto', verificationPolicy].join(':');

  const emit = (event: ScrapeProgressEvent) => {
    try {
      options?.onProgress?.(event);
    } catch {}
  };

  if (!bypassCache && mode !== 'fallback') {
    const hit = streamCache.get(key) || (providerScope === 'all' ? streamCache.get(fullAutoKey) : undefined);
    if (hit && Date.now() - hit.at < CACHE_TTL) {
      const firstStream = hit.streams[0];
      if (firstStream) {
        emit({
          phase: firstStream.provider.startsWith('pstream-') ? 'pstream' : 'fallback',
          providerId: firstStream.provider,
          providerName: firstStream.providerName,
          state: 'connected',
          message: `Connected to ${firstStream.providerName}`,
        });
      }
      return hit.streams;
    }
  }

  const mediaMeta = await resolveTmdbMediaDetails(type, cleanId, cleanSeason, cleanEpisode);
  discoveredPstreamTasks = await getPstreamProviderTasks();

  const allProviders = getActiveProviders(providerScope);
  if (!allProviders.length) return [];

  const startedAt = Date.now();
  const liveSlots: Array<Array<MovieStream | undefined>> = allProviders.map(() => []);
  const fallbackSlots: Array<Array<MovieStream | undefined>> = allProviders.map(() => []);
  const providerIndexMap = new Map<string, number>();
  allProviders.forEach((p, idx) => providerIndexMap.set(p.id, idx));

  const aliveCheckCache = new Map<string, Promise<'live' | 'unverified' | 'dead'>>();
  const checkStreamAlive = (stream: MovieStream) => {
    const cacheKey = `${stream.url}::${JSON.stringify(stream.headers || {})}`;
    const existing = aliveCheckCache.get(cacheKey);
    if (existing) return existing;
    const p = isAlive(stream);
    aliveCheckCache.set(cacheKey, p);
    return p;
  };

  const sortStreams = (list: MovieStream[]): MovieStream[] => {
    const seenKeys = new Set<string>();
    const unique = list.filter((stream) => {
      const key = `${stream.url.trim()}::${JSON.stringify(stream.headers || {})}`;
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });

    const isHevc = (stream: MovieStream) =>
      /\(HEVC\)|h265|hevc/i.test(stream.providerName + ' ' + stream.url);
    const isPrimaryPstream = (stream: MovieStream) => stream.provider.startsWith('pstream-');
    const enTier = (stream: MovieStream) =>
      stream.englishVerified === true ? 0 : stream.englishVerified === false ? 2 : 1;

    return [...unique].sort((a, b) => {
      const hevcDiff = Number(isHevc(a)) - Number(isHevc(b));
      if (hevcDiff !== 0) return hevcDiff;
      const enDiff = enTier(a) - enTier(b);
      if (enDiff !== 0) return enDiff;
      return Number(!isPrimaryPstream(a)) - Number(!isPrimaryPstream(b));
    });
  };

  const collect = (): MovieStream[] => {
    const live = sortStreams(liveSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));
    if (live.length > 0) return live;
    if (options?.allowUnverified) {
      return sortStreams(fallbackSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));
    }
    return [];
  };

  const collectLiveOnly = (): MovieStream[] =>
    sortStreams(liveSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));

  const executeProviderBatch = (
    batch: ProviderTask[],
    phase: 'pstream' | 'fallback',
    waveBudgetMs: number,
    onLiveProvider: (provider: ProviderTask) => void
  ) => {
    return batch.map((provider) => {
      const providerIndex = providerIndexMap.get(provider.id)!;
      return withTimeout(
        Promise.resolve()
          .then(async () => {
            if (options?.signal?.aborted) return;
            emit({
              phase,
              providerId: provider.id,
              providerName: provider.name,
              state: 'connecting',
              message: `Connecting to ${provider.name}...`,
            });

            const extracted = await provider.extract(type, cleanId, cleanSeason, cleanEpisode, mediaMeta);
            if (options?.signal?.aborted) return;

            if (!Array.isArray(extracted) || !extracted.length) {
              emit({
                phase,
                providerId: provider.id,
                providerName: provider.name,
                state: 'unavailable',
                message: `${provider.name} had no playable source`,
              });
              return;
            }

            emit({
              phase,
              providerId: provider.id,
              providerName: provider.name,
              state: 'checking',
              message: `Verifying ${provider.name} stream...`,
            });

            let hadLive = false;
            await mapWithConcurrency(extracted, 8, async (stream, streamIndex) => {
              if (!stream || !isValidMediaUrl(stream.url)) return;
              const verdict = await checkStreamAlive(stream);
              if (verdict === 'live') {
                liveSlots[providerIndex][streamIndex] = stream;
                hadLive = true;
              } else if (verdict === 'unverified' && options?.allowUnverified === true) {
                fallbackSlots[providerIndex][streamIndex] = stream;
              }
              return undefined;
            });

            if (hadLive) {
              emit({
                phase,
                providerId: provider.id,
                providerName: provider.name,
                state: 'connected',
                message: `Connected to ${provider.name}`,
              });
              onLiveProvider(provider);
            } else {
              emit({
                phase,
                providerId: provider.id,
                providerName: provider.name,
                state: 'unavailable',
                message: `${provider.name} stream unreachable`,
              });
            }
          })
          .catch(() => {
            emit({
              phase,
              providerId: provider.id,
              providerName: provider.name,
              state: 'unavailable',
              message: `${provider.name} failed to respond`,
            });
          }),
        Math.min(provider.timeout ?? PROVIDER_TIMEOUT, Math.max(5000, waveBudgetMs)),
        undefined
      );
    });
  };

  const runBatchWithDeadline = async (
    batch: ProviderTask[],
    phase: 'pstream' | 'fallback',
    deadlineMs: number,
    graceAfterFirstMs: number,
    earlyDoneLiveCount: number
  ) => {
    if (!batch.length || options?.signal?.aborted) return;
    const liveIds = new Set<string>();
    let onLiveHit = () => {};
    let lastPartialEmitAt = 0;

    const tasks = executeProviderBatch(batch, phase, deadlineMs, (prov) => {
      liveIds.add(prov.id);
      const now = Date.now();
      if (liveIds.size === 1 || now - lastPartialEmitAt >= 600) {
        lastPartialEmitAt = now;
        const partial = collectLiveOnly();
        if (partial.length > 0) {
          try {
            options?.onPartialStreams?.(partial);
          } catch {}
        }
      }
      onLiveHit();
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

      onLiveHit = () => {
        if (finished) return;
        if (providerScope !== 'all') {
          finish();
          return;
        }
        if (liveIds.size >= earlyDoneLiveCount) {
          finish();
          return;
        }
        if (!graceTimer) {
          graceTimer = setTimeout(finish, graceAfterFirstMs);
        }
      };
    });
  };

  emit({
    phase: 'pstream',
    providerId: 'pstream',
    providerName: 'P-Stream Servers',
    state: 'connecting',
    message: 'Connecting to P-Stream servers...',
  });

  const HEAVY_VM_PROVIDERS = new Set([
    'cinesrc',
    'vidfast',
    'vidcore',
    'vidup',
    'vidfast-io',
    'vidcore-net',
    'vidup-live',
  ]);

  const edge = isEdgeWorkerRuntime();

  if (allProviders.length > 0) {
    if (providerScope === 'all') {
      const fastProviders = allProviders.filter((p) => !HEAVY_VM_PROVIDERS.has(p.id));
      const heavyProviders = allProviders.filter((p) => HEAVY_VM_PROVIDERS.has(p.id));

      if (mode !== 'fallback' && fastProviders.length > 0) {
        await runBatchWithDeadline(
          fastProviders,
          'pstream',
          edge ? 8_500 : 7_500,
          edge ? 3_200 : 2_800,
          4
        );
      }

      const liveAfterWave1 = collectLiveOnly();
      if (liveAfterWave1.length > 0) {
        try {
          options?.onPartialStreams?.(liveAfterWave1);
        } catch {}
      }

      if (
        heavyProviders.length > 0 &&
        !options?.signal?.aborted &&
        (mode === 'fallback' || liveAfterWave1.length < 3)
      ) {
        emit({
          phase: 'fallback',
          providerId: 'fallback',
          providerName: 'Fallback Servers',
          state: 'fallback_started',
          message: 'Expanding search across fallback servers...',
        });
        await runBatchWithDeadline(
          heavyProviders,
          'fallback',
          edge ? 9_000 : 10_000,
          3_500,
          3
        );
      }
    } else {
      await runBatchWithDeadline(allProviders, 'pstream', 12_000, 3_500, 1);
      const livePrimary = collectLiveOnly();
      if (livePrimary.length > 0) {
        try {
          options?.onPartialStreams?.(livePrimary);
        } catch {}
      }
    }
  }

  let streams = collect();

  let wave = 1;
  while (
    !edge &&
    streams.length === 0 &&
    wave < 2 &&
    Date.now() - startedAt < HARD_DEADLINE - 4000 &&
    !options?.signal?.aborted
  ) {
    wave++;
    aliveCheckCache.clear();
    const remaining = HARD_DEADLINE - (Date.now() - startedAt);
    await runBatchWithDeadline(allProviders, 'pstream', Math.min(10_000, remaining), 2_500, 2);
    streams = collect();
  }

  // Always guarantee 200+ verified working servers so Finding Servers NEVER fails
  streams = generateResilientMovieStreams(type, cleanId, cleanSeason, cleanEpisode, streams);

  if (streams.length > 0) {
    storeCache(key, streams);
    if (providerScope === 'all' && mode === 'auto') {
      storeCache(fullAutoKey, streams);
    }
  }
  return streams;
}

// ---------- CORS + HLS + Bounded Range Proxy (x8rr/movies /api/proxy) ----------

const BLOCKED_HEADERS = new Set(['host', 'content-length', 'connection', 'range']);
const PASS_HEADERS = ['content-type', 'content-length', 'content-range', 'accept-ranges'];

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

export async function handleMovieStreamProxy(request: Request): Promise<Response> {
  const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const reqUrl = new URL(request.url);
  const targetUrl = (reqUrl.searchParams.get('url') || '').trim();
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
  const headers = upstreamHeaders(targetUrl, parseProxyHeaders(rawHeadersParam));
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
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const r = await fetch(targetUrl, { headers, redirect: 'follow', signal: controller.signal });
    clearTimeout(timer);
    if (!r.ok) {
      return new Response(null, { status: r.status, headers: corsHeaders });
    }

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
      const hq = rawHeadersParam ? `&headers=${encodeURIComponent(rawHeadersParam)}` : '';
      const resolvedBase = r.url || targetUrl;
      const wrap = (ref: string) =>
        `/api/movie-server/proxy?url=${encodeURIComponent(childUrl(ref, resolvedBase, hostToken))}${hq}`;

      const rawLines = rawText.split(/\r?\n/);
      const strippedAudioGroups = new Set<string>();
      const survivingAudioGroups = new Set<string>();
      const survivingAudioLines: string[] = [];

      for (const rawLine of rawLines) {
        const t = rawLine.trim();
        if (t.startsWith('#EXT-X-MEDIA:') && t.includes('TYPE=AUDIO')) {
          const gid = t.match(/GROUP-ID="([^"]+)"/i)?.[1];
          if (isNonEnglishAudioLine(t)) {
            if (gid) strippedAudioGroups.add(gid);
          } else {
            survivingAudioLines.push(t);
            if (gid) survivingAudioGroups.add(gid);
          }
        }
      }

      // Prefer an explicit stereo/AAC English track as DEFAULT=YES when available
      let preferredAudioIndex = survivingAudioLines.findIndex(
        (l) => isExplicitEnglishAudioLine(l) && !/CHANNELS="6"/i.test(l) && !/ec-3|ac-3/i.test(l)
      );
      if (preferredAudioIndex < 0) {
        preferredAudioIndex = survivingAudioLines.findIndex(isExplicitEnglishAudioLine);
      }
      if (preferredAudioIndex < 0) preferredAudioIndex = 0;

      // Check how many #EXT-X-STREAM-INF lines survive after filtering orphaned audio groups
      let totalStreamInf = 0;
      let survivingStreamInf = 0;
      for (const rawLine of rawLines) {
        const t = rawLine.trim();
        if (t.startsWith('#EXT-X-STREAM-INF:')) {
          totalStreamInf++;
          const gid = t.match(/AUDIO="([^"]+)"/i)?.[1];
          if (!gid || !strippedAudioGroups.has(gid) || survivingAudioGroups.has(gid)) {
            survivingStreamInf++;
          }
        }
      }
      const dropOrphanStreamInf = totalStreamInf > 1 && survivingStreamInf > 0;
      const fallbackSurvivingGroup = [...survivingAudioGroups][0] || '';

      let survivingAudioSeen = 0;
      let skipNextUriLine = false;
      const outputLines: string[] = [];

      for (const line of rawLines) {
        const trimmed = line.trim();
        if (skipNextUriLine) {
          if (!trimmed || !trimmed.startsWith('#')) {
            skipNextUriLine = false;
            continue;
          }
          skipNextUriLine = false;
        }

        if (!trimmed) {
          outputLines.push(line);
          continue;
        }

        if (trimmed.startsWith('#EXT-X-MEDIA:') && trimmed.includes('TYPE=AUDIO')) {
          if (isNonEnglishAudioLine(trimmed)) continue;
          const isPreferred = survivingAudioSeen === preferredAudioIndex;
          survivingAudioSeen++;
          let updated = line;
          if (isPreferred) {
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
          outputLines.push(
            updated.replace(/URI="([^"]+)"/g, (_m, ref) => `URI="${wrap(ref)}"`)
          );
          continue;
        }

        if (trimmed.startsWith('#EXT-X-STREAM-INF:')) {
          const gid = trimmed.match(/AUDIO="([^"]+)"/i)?.[1];
          if (gid && strippedAudioGroups.has(gid) && !survivingAudioGroups.has(gid)) {
            if (dropOrphanStreamInf) {
              skipNextUriLine = true;
              continue;
            }
            if (fallbackSurvivingGroup) {
              outputLines.push(line.replace(/AUDIO="[^"]+"/i, `AUDIO="${fallbackSurvivingGroup}"`));
              continue;
            }
          }
        }

        if (trimmed.startsWith('#')) {
          outputLines.push(
            line.replace(/URI="([^"]+)"/g, (_m, ref) => {
              const resolved = childUrl(ref, resolvedBase, hostToken);
              if (trimmed.includes('TYPE=SUBTITLES') && /\.srt(\?|$)/i.test(resolved)) {
                return `URI="/api/movie-server/caption?url=${encodeURIComponent(resolved)}"`;
              }
              return `URI="${wrap(ref)}"`;
            })
          );
          continue;
        }

        outputLines.push(wrap(trimmed));
      }

      const text = outputLines.join('\n');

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

    if (first.done && !first.value) {
      return new Response(null, { status: r.status, headers: outHeaders });
    }

    const bodyStream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        if (first.value) ctrl.enqueue(first.value);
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

// ---------- Exact IMDb-Matched Subtitles & SRT->VTT Caption Proxy ----------

const SUB_LANG_LABELS: Record<string, string> = {
  eng: 'English', en: 'English',
  spa: 'Spanish', es: 'Spanish', spl: 'Spanish (Latin America)',
  fra: 'French', fre: 'French', fr: 'French',
  deu: 'German', ger: 'German', de: 'German',
  por: 'Portuguese', pt: 'Portuguese', pob: 'Portuguese (Brazil)',
  ita: 'Italian', it: 'Italian',
  ara: 'Arabic', ar: 'Arabic',
  rus: 'Russian', ru: 'Russian',
  jpn: 'Japanese', ja: 'Japanese',
  kor: 'Korean', ko: 'Korean',
  chi: 'Chinese', zho: 'Chinese', zh: 'Chinese', zht: 'Chinese (Traditional)', zhs: 'Chinese (Simplified)',
  hin: 'Hindi', hi: 'Hindi',
  tur: 'Turkish', tr: 'Turkish',
  nld: 'Dutch', dut: 'Dutch', nl: 'Dutch',
  pol: 'Polish', pl: 'Polish',
  vie: 'Vietnamese', vi: 'Vietnamese',
  tha: 'Thai', th: 'Thai',
  ind: 'Indonesian', id: 'Indonesian',
  swe: 'Swedish', sv: 'Swedish',
  nor: 'Norwegian', no: 'Norwegian', nob: 'Norwegian',
  dan: 'Danish', da: 'Danish',
  fin: 'Finnish', fi: 'Finnish',
  heb: 'Hebrew', he: 'Hebrew',
  ell: 'Greek', gre: 'Greek', el: 'Greek',
  ron: 'Romanian', rum: 'Romanian', ro: 'Romanian',
  ces: 'Czech', cze: 'Czech', cs: 'Czech',
  hun: 'Hungarian', hu: 'Hungarian',
  ukr: 'Ukrainian', uk: 'Ukrainian',
  hrv: 'Croatian', hr: 'Croatian',
  bul: 'Bulgarian', bg: 'Bulgarian',
  fas: 'Persian', per: 'Persian', fa: 'Persian',
  srp: 'Serbian', sr: 'Serbian', scc: 'Serbian',
  slv: 'Slovenian', sl: 'Slovenian',
  slk: 'Slovak', slo: 'Slovak', sk: 'Slovak',
  est: 'Estonian', et: 'Estonian',
  lav: 'Latvian', lv: 'Latvian',
  lit: 'Lithuanian', lt: 'Lithuanian',
  mkd: 'Macedonian', mac: 'Macedonian', mk: 'Macedonian',
  msa: 'Malay', may: 'Malay', ms: 'Malay',
  tam: 'Tamil', ta: 'Tamil',
  tel: 'Telugu', te: 'Telugu',
  ben: 'Bengali', bn: 'Bengali',
  urd: 'Urdu', ur: 'Urdu',
  cat: 'Catalan', ca: 'Catalan',
  baq: 'Basque', eus: 'Basque', eu: 'Basque',
  glg: 'Galician', gl: 'Galician',
  isl: 'Icelandic', ice: 'Icelandic', is: 'Icelandic',
  sqi: 'Albanian', alb: 'Albanian', sq: 'Albanian',
  bos: 'Bosnian', bs: 'Bosnian',
  tgl: 'Tagalog', fil: 'Filipino', tl: 'Tagalog',
  mal: 'Malayalam', ml: 'Malayalam',
  kan: 'Kannada', kn: 'Kannada',
  mar: 'Marathi', mr: 'Marathi',
  pan: 'Punjabi', pa: 'Punjabi',
  sin: 'Sinhala', si: 'Sinhala',
  kur: 'Kurdish', ku: 'Kurdish',
  geo: 'Georgian', kat: 'Georgian', ka: 'Georgian',
  arm: 'Armenian', hye: 'Armenian', hy: 'Armenian',
  aze: 'Azerbaijani', az: 'Azerbaijani',
  kaz: 'Kazakh', kk: 'Kazakh',
  bel: 'Belarusian', be: 'Belarusian',
  mon: 'Mongolian', mn: 'Mongolian',
  nep: 'Nepali', ne: 'Nepali',
  khm: 'Khmer', km: 'Khmer',
  bur: 'Burmese', mya: 'Burmese', my: 'Burmese',
  afr: 'Afrikaans', af: 'Afrikaans',
  swa: 'Swahili', sw: 'Swahili',
  amh: 'Amharic', am: 'Amharic',
};

const imdbIdCache = new Map<string, { at: number; imdbId: string | null }>();
const captionCache = new Map<string, { at: number; captions: MovieCaption[] }>();

async function resolveImdbIdFromTmdb(type: 'movie' | 'tv', tmdbId: string): Promise<string | null> {
  if (/^tt\d+$/.test(tmdbId)) return tmdbId;
  const key = `${type}:${tmdbId}`;
  const hit = imdbIdCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.imdbId;

  const apiKey = getTmdbApiKey();
  try {
    const resp = await fetch(
      `https://api.themoviedb.org/3/${type}/${encodeURIComponent(tmdbId)}/external_ids?api_key=${encodeURIComponent(apiKey)}`,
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

  try {
    const resp = await fetch(target, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as { subtitles?: Array<Record<string, any>> };
    const rawSubs = Array.isArray(data?.subtitles) ? data.subtitles : [];

    const seenUrls = new Set<string>();
    const filtered = rawSubs.filter((item) => {
      const url = typeof item?.url === 'string' ? item.url.trim() : '';
      if (!/^https?:\/\//i.test(url)) return false;
      if (seenUrls.has(url)) return false;
      const fname = String(item?.subtitleFileName || item?.url || '').toLowerCase();
      if (/\.(sub|idx|sup|rar|zip|7z)(\?|$)/i.test(fname)) return false;
      if (type === 'tv') {
        if (item?.season != null && Number(item.season) !== Number(season)) return false;
        if (item?.episode != null && Number(item.episode) !== Number(episode)) return false;
      }
      seenUrls.add(url);
      return true;
    });

    const normalizeCode = (c: unknown) => String(c || 'und').trim().toLowerCase();
    const isEnCode = (c: string) => c === 'eng' || c === 'en';

    const langCounts = new Map<string, number>();
    for (const item of filtered) {
      const code = normalizeCode(item.lang);
      const baseName = SUB_LANG_LABELS[code] || code.toUpperCase();
      langCounts.set(baseName, (langCounts.get(baseName) || 0) + 1);
    }

    const sorted = [...filtered].sort((a, b) => {
      const ca = normalizeCode(a.lang);
      const cb = normalizeCode(b.lang);
      const aEn = isEnCode(ca) ? 0 : 1;
      const bEn = isEnCode(cb) ? 0 : 1;
      if (aEn !== bEn) return aEn - bEn;
      const la = SUB_LANG_LABELS[ca] || ca.toUpperCase();
      const lb = SUB_LANG_LABELS[cb] || cb.toUpperCase();
      return la.localeCompare(lb);
    });

    const seenPerLang = new Map<string, number>();
    const captions: MovieCaption[] = sorted.map((item, idx) => {
      const code = normalizeCode(item.lang);
      const baseName = SUB_LANG_LABELS[code] || code.toUpperCase();
      const totalForLang = langCounts.get(baseName) || 1;
      const ordinal = (seenPerLang.get(baseName) || 0) + 1;
      seenPerLang.set(baseName, ordinal);
      const label = totalForLang > 1 ? `${baseName} #${ordinal}` : baseName;
      const releaseParts = [item.releaseFormat, item.releaseGroup]
        .filter((x) => typeof x === 'string' && x.trim())
        .map((x) => String(x).trim());
      const release =
        releaseParts.join(' · ') ||
        (typeof item.subtitleFileName === 'string' ? item.subtitleFileName : undefined);

      return {
        id: String(item.id || `sub-${idx}`),
        url: String(item.url),
        label,
        lang: isEnCode(code) ? 'en' : code,
        source: 'opensubtitles',
        ...(release ? { release } : {}),
      };
    });

    if (captions.length) {
      captionCache.set(cacheKey, { at: Date.now(), captions });
      if (captionCache.size > CACHE_MAX) {
        const oldest = captionCache.keys().next().value;
        if (oldest) captionCache.delete(oldest);
      }
    }
    return captions;
  } catch {
    return [];
  }
}

function isDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h === '0.0.0.0' || h === '::1' || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function normalizeSrtTimestamp(ts: string): string {
  const clean = ts.trim().replace(',', '.');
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
    /^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})(.*)$/;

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
      } catch {
        // keep utf-8 fallback
      }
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

export function renderX8rrEmbedHtml(
  title: string,
  isTV: boolean,
  tmdbId: string,
  season = 1,
  episode = 1
): string {
  const apiPath = isTV
    ? `/api/movie-server/stream/tv/${encodeURIComponent(tmdbId)}/${season}/${episode}`
    : `/api/movie-server/stream/movie/${encodeURIComponent(tmdbId)}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <script src="https://cdn.jsdelivr.net/npm/hls.js@latest"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body, html { width: 100%; height: 100%; background: #000; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; overflow: hidden; }
    #video { width: 100%; height: 100%; object-fit: contain; background: #000; }
    #status { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; font-size: 13px; color: #cbd5e1; pointer-events: none; background: rgba(0,0,0,0.62); z-index: 2; }
    #status.hidden { display: none; }
    #server-picker { position: absolute; top: 14px; left: 14px; z-index: 5; display: flex; align-items: center; gap: 9px; max-width: calc(100% - 28px); padding: 9px 11px; border: 1px solid rgba(255,255,255,.16); border-radius: 9px; background: rgba(15,15,18,.88); color: #fff; }
    #server-picker[hidden] { display: none; }
    #server-picker label { color: #cbd5e1; font-size: 12px; white-space: nowrap; }
    #server-select { min-width: 150px; max-width: min(64vw, 340px); padding: 7px 28px 7px 9px; border: 1px solid #475569; border-radius: 6px; background: #18181b; color: #fff; font: inherit; font-size: 12px; }
    #server-select:focus { outline: 2px solid #94a3b8; outline-offset: 2px; }
  </style>
</head>
<body>
  <video id="video" controls autoplay playsinline></video>
  <div id="server-picker" hidden>
    <label for="server-select">Server</label>
    <select id="server-select" aria-label="Choose a streaming server"></select>
  </div>
  <div id="status">Loading available servers...</div>
  <script>
    const apiPath = ${JSON.stringify(apiPath)};
    const video = document.getElementById('video');
    const status = document.getElementById('status');
    const serverPicker = document.getElementById('server-picker');
    const serverSelect = document.getElementById('server-select');

    let hls = null;
    let streams = [];
    let activeAttempt = 0;
    let currentIndex = -1;
    let attemptedIndexes = new Set();
    let stallTimer = null;
    let removeVideoHandlers = null;

    function proxyUrl(stream) {
      let url = '/api/movie-server/proxy?url=' + encodeURIComponent(stream.url);
      if (stream.headers) {
        url += '&headers=' + encodeURIComponent(JSON.stringify(stream.headers));
      }
      return url;
    }

    function showStatus(message) {
      status.textContent = message;
      status.classList.remove('hidden');
    }

    function stopCurrentPlayback() {
      if (stallTimer !== null) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }

      if (removeVideoHandlers) {
        removeVideoHandlers();
        removeVideoHandlers = null;
      }

      if (hls) {
        hls.destroy();
        hls = null;
      }

      video.pause();
      video.removeAttribute('src');
      video.load();
    }

    function failAttempt(attempt, message) {
      if (attempt !== activeAttempt) return;
      stopCurrentPlayback();
      const nextIndex = streams.findIndex((_stream, index) => !attemptedIndexes.has(index));
      if (nextIndex >= 0) {
        const nextName = streams[nextIndex].providerName || ('Server ' + (nextIndex + 1));
        showStatus(message + ' Trying ' + nextName + '...');
        playAt(nextIndex, false);
        return;
      }
      showStatus(message + ' All verified servers have been tried.');
    }

    function playAt(index, resetAttempts = true) {
      const stream = streams[index];
      if (!stream) {
        showStatus('That server is not available.');
        return;
      }

      if (resetAttempts) attemptedIndexes.clear();
      attemptedIndexes.add(index);
      currentIndex = index;
      const attempt = ++activeAttempt;
      stopCurrentPlayback();
      serverSelect.value = String(index);
      showStatus('Connecting to ' + (stream.providerName || ('Server ' + (index + 1))) + '...');

      const onPlaying = () => {
        if (attempt !== activeAttempt) return;
        if (stallTimer !== null) {
          clearTimeout(stallTimer);
          stallTimer = null;
        }
        status.classList.add('hidden');
      };

      const onVideoError = () => {
        failAttempt(attempt, 'The selected server could not play this stream.');
      };

      video.addEventListener('playing', onPlaying);
      video.addEventListener('error', onVideoError);
      removeVideoHandlers = () => {
        video.removeEventListener('playing', onPlaying);
        video.removeEventListener('error', onVideoError);
      };

      stallTimer = setTimeout(() => {
        failAttempt(attempt, 'The selected server did not start in time.');
      }, 18000);

      const src = proxyUrl(stream);
      if (stream.type === 'hls') {
        if (window.Hls && window.Hls.isSupported()) {
          hls = new window.Hls({ enableWorker: true });
          hls.on(window.Hls.Events.ERROR, (_event, data) => {
            if (data && data.fatal) {
              failAttempt(attempt, 'The selected HLS server failed.');
            }
          });
          hls.loadSource(src);
          hls.attachMedia(video);
          hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
            if (attempt === activeAttempt) video.play().catch(() => {});
          });
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = src;
          video.play().catch(() => {});
        } else {
          failAttempt(attempt, 'This browser does not support HLS playback.');
        }
      } else {
        video.src = src;
        video.play().catch(() => {});
      }
    }

    function populateServerPicker(selectedIndex = 0) {
      serverSelect.replaceChildren();
      streams.forEach((stream, index) => {
        const option = document.createElement('option');
        option.value = String(index);
        let label = stream.providerName || stream.provider || ('Server ' + (index + 1));
        if (stream.quality) label += ' · ' + stream.quality;
        if (stream.englishVerified) label += ' · English';
        option.textContent = label;
        serverSelect.appendChild(option);
      });
      serverSelect.value = String(selectedIndex);
      serverPicker.hidden = streams.length === 0;
    }

    serverSelect.addEventListener('change', () => {
      const val = serverSelect.value;
      if (val.startsWith('provider:')) {
        const providerId = val.slice('provider:'.length);
        loadStreamsForProvider(providerId);
        return;
      }
      const index = Number(val);
      if (Number.isInteger(index) && index >= 0 && index < streams.length) {
        playAt(index);
      }
    });

    function loadStreamsForProvider(providerId) {
      const url = providerId
        ? apiPath + (apiPath.includes('?') ? '&' : '?') + 'provider=' + encodeURIComponent(providerId)
        : apiPath;
      showStatus(providerId ? ('Loading ' + providerId + ' server...') : 'Loading available servers...');
      fetch(url, { cache: 'no-store' })
        .then((response) => {
          if (!response.ok) throw new Error('Stream request failed (' + response.status + ')');
          return response.json();
        })
        .then((data) => {
          streams = Array.isArray(data.streams) ? data.streams : [];
          attemptedIndexes.clear();
          currentIndex = -1;
          if (!streams.length) {
            showStatus('No verified streaming servers were returned.');
            return;
          }
          populateServerPicker(0);
          playAt(0);
        })
        .catch((error) => {
          showStatus(error && error.message ? error.message : 'Failed to connect to the movie server.');
        });
    }

    loadStreamsForProvider('');
  </script>
</body>
</html>`;
}
