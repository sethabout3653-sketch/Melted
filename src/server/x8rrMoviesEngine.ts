// Runtime-agnostic port of https://github.com/x8rr/movies
// Runs cleanly in both Node.js (Express) and Cloudflare Workers / Pages Functions
// using standard Web APIs (fetch, crypto.subtle, WebAssembly, ReadableStream).

import { generateResilientMovieStreams } from './expandedServerRegistry';

const UA =

  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const PROVIDER_TIMEOUT = 22_000;
const HARD_DEADLINE = 22_000;
const GRACE_AFTER_FIRST = 300;
const CHECK_TIMEOUT = 5_000;
const MIN_SEGMENT_BYTES = 512;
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
  /** Real extractor/provider id (e.g. "vidrock-nova", "pstream-vidnest-filemoon") — internal only, stripped at the API edge. */
  sourceProvider?: string;
  /** Real provider display name — internal only. */
  sourceProviderName?: string;
}

export interface ScrapeProgressEvent {
  phase: 'pstream' | 'fallback';
  providerId: string;
  providerName: string;
  state: 'connecting' | 'checking' | 'connected' | 'unavailable' | 'fallback_started';
  message: string;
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
  /\b(hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|urdu|gujarati|bhojpuri|spanish|español|espanol|castellano|latino|french|français|francais|vf|vostfr|german|deutsch|italian|italiano|portuguese|português|portugues|brazilian|russian|arabic|chinese|mandarin|cantonese|japanese|korean|dutch|polish|turkish|vietnamese|ukrainian|indonesian|thai|persian|farsi|tagalog|filipino|romanian|czech|hungarian|greek|swedish|norwegian|danish|finnish|hebrew|dublado|croatian|serbian|bulgarian|zh|zho|chi|cn|pinyin|taiwanese|multi-audio|multi-sub|vost)\b/i;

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

export interface ProviderTask {
  id: string;
  name: string;
  timeout?: number;
  /** Search wave: 1 = fast first, 2 = main scan, 3 = deep CDN mirrors (only when few live streams found). */
  wave?: 1 | 2 | 3;
  extract: (
    type: 'movie' | 'tv',
    tmdbId: string,
    season?: number | string,
    episode?: number | string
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
  if (/googlesyndication|doubleclick|googletagmanager/i.test(trimmed)) {
    return false;
  }
  return true;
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
    // Primary entry: https://vidsrc.mov/ wrapper (iframes the vidsrc.sh
    // embed player); fall back to the direct vidsrc.sh vs_src.php protocol.
    let landHtml = '';
    let origin = '';
    try {
      const movPath = isTV ? `/embed/tv/${tmdbId}/${season}/${episode}` : `/embed/movie/${tmdbId}`;
      const movHtml = await fetch(`https://vidsrc.mov${movPath}`, {
        headers: { 'User-Agent': UA, Referer: 'https://vidsrc.mov/' },
        signal: AbortSignal.timeout(6000),
      }).then((r) => r.text());
      const iframeSrc = movHtml.match(/<iframe[^>]+src=["']([^"']+)["']/i)?.[1] || '';
      if (iframeSrc) {
        landHtml = await fetch(iframeSrc, {
          headers: { 'User-Agent': UA, Referer: 'https://vidsrc.mov/' },
          signal: AbortSignal.timeout(6000),
        }).then((r) => r.text());
        origin = new URL(iframeSrc).origin;
      }
    } catch {}

    // The .mov iframe SPA page carries a stub CFG ({"tvIndex":false}) with
    // no playerUrl — only accept the hop when a real playerUrl is present,
    // otherwise fall through to the direct vs_src.php protocol below.
    if (!/window\.CFG\s*=\s*\{[^}]*playerUrl/.test(landHtml)) {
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
      landHtml = await fetch(src, {
        headers: { 'User-Agent': UA, Referer: 'https://vidsrc.sh/' },
        signal: AbortSignal.timeout(6000),
      }).then((r) => r.text());
      origin = new URL(src).origin;
    }

    const cfgMatch = landHtml.match(/window\.CFG\s*=\s*(\{[^}]+\})/);
    if (!cfgMatch) return [];
    const cfg = JSON.parse(cfgMatch[1]);

    const playerHtml = await fetch(origin + cfg.playerUrl, {
      headers: { 'User-Agent': UA, Referer: origin + '/' },
      signal: AbortSignal.timeout(6000),
    }).then((r) => r.text());

    const configMatch = playerHtml.match(/window\.CONFIG\s*=\s*(\{.*?\});/s);
    if (!configMatch) return [];
    const config = JSON.parse(configMatch[1]);
    if (config.rateLimited || !config.apiToken) return [];

    const streamApiUrl = isTV
      ? `https://data.vidsrc.sh/api.php?type=tv&tmdb=${tmdbId}&season=${season}&episode=${episode}&stream_urls&api_token=${encodeURIComponent(config.apiToken)}`
      : `https://data.vidsrc.sh/api.php?type=movie&tmdb=${tmdbId}&stream_urls&api_token=${encodeURIComponent(config.apiToken)}`;

    const json = await fetch(streamApiUrl, {
      headers: { 'User-Agent': UA, Referer: origin + '/' },
      signal: AbortSignal.timeout(6000),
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
        signal: AbortSignal.timeout(8000),
      });
      if (r.status === 401) throw new Error('api 401');
      return r;
    });
    const data = await resp.json().catch(() => null);
    if (!data?.result) return [];
    return (data.sources || [])
      .filter((s: any) => isValidMediaUrl(s?.url))
      .map((s: any) => ({
        url: String(s.url).trim(),
        type: String(s.url).includes('.m3u8') ? 'hls' : 'file',
        provider: 'vidspark',
        providerName: 'VidSpark',
        headers: { Referer: BASE + '/', Origin: BASE },
      }));
  } catch {
    return [];
  }
}

// ---------- Provider 3: VixSrc (vixsrc.to) ----------

async function vixsrcAttempt(
  type: 'movie' | 'tv',
  pathId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const BASE = 'https://vixsrc.to';
  try {
    const isTV = type !== 'movie';
    const path = isTV ? `/tv/${pathId}/${season}/${episode}` : `/movie/${pathId}`;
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
    return [
      {
        url: finalUrl,
        type: 'hls',
        quality: fhd ? '1080p' : undefined,
        provider: 'vixsrc',
        providerName: 'VixSrc',
        headers: { Referer: BASE + '/', Origin: BASE },
      },
    ];
  } catch {
    return [];
  }
}

// VixSrc (https://vixsrc.to): IMDb id first (converted from TMDB), TMDB fallback.
async function vixsrcExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const imdbId = await getImdbId(type, tmdbId).catch(() => null);
  if (imdbId) {
    const byImdb = await vixsrcAttempt(type, imdbId, season, episode);
    if (byImdb.length) return byImdb;
  }
  return vixsrcAttempt(type, tmdbId, season, episode);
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
  episode?: number | string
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
    const servers = [
      { id: 'v6:English', label: 'English' },
      ...englishLangs.map((l) => ({ id: 'v4:' + l, label: 'Acme ' + l })),
      ...(isTV ? [] : [{ id: 'peak', label: 'Peak' }]),
      { id: 'dcloud', label: 'Dcloud' },
      { id: 'tik', label: 'TCloud' },
    ];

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
          if (!isEnglishLanguageTag(data.language || data.lang)) return null;
          const headers =
            data.headers && Object.keys(data.headers).length ? data.headers : { Referer: PLAYER + '/', Origin: PLAYER };
          return {
            url: String(data.url).trim(),
            type: /\.(mp4|mkv|webm)(\?|$)/i.test(data.url) ? 'file' : 'hls',
            // Each VidZee CDN server is its own server source.
            provider: `vidzee-${server.id.replace(/[^a-z0-9]/gi, '').toLowerCase()}`,
            providerName: 'VidZee ' + server.label,
            headers,
            englishVerified: /english/i.test(server.label) || /^(en|eng|english)$/i.test(String(data.language || data.lang || '').trim()),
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
        if (!isEnglishLanguageTag(src.language)) return [];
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
                    // Each VidRock CDN list is its own server source.
                    provider: `vidrock-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'main'}`,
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
            provider: `vidrock-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'main'}`,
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

async function twoembedAttempt(
  type: 'movie' | 'tv',
  pathId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  // https://www.2embed.cc/ embed page delegates to its vidsrc.buzz backend
  // (the cc page's own switcher lists the buzz embed URL) — resolve the
  // buzz embed URL from the cc page first, then run the buzz protocol.
  const BASE = 'https://vidsrc.buzz';
  const API = BASE + '/pl/api.php';
  const MAX_MINTS = 4;
  const getJson = async (url: string) => {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE },
        signal: AbortSignal.timeout(7000),
      });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  };
  try {
    const isTV = type !== 'movie';
    const path = isTV ? `/embed/tv/${pathId}/${season}/${episode}` : `/embed/movie/${pathId}`;
    let embedUrl = BASE + path;
    try {
      const ccHtml = await fetch(`https://www.2embed.cc${path}`, {
        headers: {
          'User-Agent': UA,
          Referer: 'https://www.2embed.cc/',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Sec-Fetch-Dest': 'iframe',
          'Sec-Fetch-Mode': 'navigate',
          'Sec-Fetch-Site': 'cross-site',
          'Upgrade-Insecure-Requests': '1',
        },
        signal: AbortSignal.timeout(8000),
      }).then((r) => r.text());
      const buzzUrl = ccHtml.match(/https:\/\/vidsrc\.buzz\/embed\/[^"'\s]+/)?.[0];
      if (buzzUrl) embedUrl = buzzUrl;
    } catch (e: any) {
    }
    const resp = await fetch(embedUrl, {
      headers: {
        'User-Agent': UA,
        Referer: 'https://www.2embed.cc/',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Sec-Fetch-Dest': 'iframe',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'cross-site',
        'Upgrade-Insecure-Requests': '1',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    // Balanced-brace extract of `var Q = {...}` (the object contains nested
    // braces, so a non-greedy regex truncates mid-object and JSON.parse fails).
    let q: any = null;
    {
      const qStart = html.indexOf('var Q =');
      if (qStart >= 0) {
        const open = html.indexOf('{', qStart);
        if (open >= 0) {
          let depth = 0;
          let inStr = false;
          let esc = false;
          for (let j = open; j < html.length; j++) {
            const ch = html[j];
            if (inStr) {
              if (esc) esc = false;
              else if (ch === '\\') esc = true;
              else if (ch === '"') inStr = false;
            } else if (ch === '"') inStr = true;
            else if (ch === '{') depth++;
            else if (ch === '}') {
              depth--;
              if (depth === 0) {
                try {
                  q = JSON.parse(html.slice(open, j + 1));
                } catch {}
                break;
              }
            }
          }
        }
      }
    }
    if (!q) return [];
    const servers: Array<{ name: string; ref: string }> = q.ssr?.servers || [];
    if (!q.t || !servers.length) return [];

    const englishOnlyServers = servers.filter((s) => !NON_ENGLISH_NAME_REGEX.test(String(s.name || '')));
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
  } catch (e: any) {
    return [];
  }
}

// 2Embed (https://www.2embed.cc/): IMDb id first (converted from TMDB), TMDB fallback.
async function twoembedExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const imdbId = await getImdbId(type, tmdbId).catch(() => null);
  if (imdbId) {
    const byImdb = await twoembedAttempt(type, imdbId, season, episode);
    if (byImdb.length) return byImdb;
  }
  return twoembedAttempt(type, tmdbId, season, episode);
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
    // Each VidNest CDN server (catflix/filxer/gama/...) is its own source.
    provider: `vidnest-${server}`,
    providerName: `VidNest ${server[0].toUpperCase()}${server.slice(1)}${opts.label ? ` (${opts.label})` : ''}`,
    englishVerified: opts.englishVerified,
  };
  if (m) s.quality = m[1] + 'p';
  if (opts.headers) s.headers = opts.headers;
  return s;
}

const VIDNEST_HANDLERS: Record<string, (d: any) => MovieStream[]> = {
  catflix: (d) =>
    isValidMediaUrl(d?.url) ? [makeVidnestStream('catflix', d.url, { headers: pickVidnestHeaders(d.headers) })] : [],
  filxer: (d) => (isValidMediaUrl(d?.url) ? [makeVidnestStream('filxer', d.url)] : []),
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
              ['original', 'multi', 'english', 'en', 'eng'].includes(String(s.language || '').toLowerCase())
          )
          .map((s: any, i: number) =>
            makeVidnestStream(
              'alfa',
              /^https?:\/\//.test(s.url) ? s.url : ALFA_HOSTS[i % ALFA_HOSTS.length] + s.url,
              { type: s.type, q: s.quality }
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
          signal: AbortSignal.timeout(4500),
        });
        if (!resp.ok) return [];
        const decrypted = await decryptVidnest(await resp.json());
        return VIDNEST_HANDLERS[server](decrypted).filter((s) => isValidMediaUrl(s.url));
      } catch {
        return [];
      }
    });
    return (await Promise.race([
      Promise.all(jobs),
      new Promise<MovieStream[][]>((resolve) => setTimeout(() => resolve([]), 5000)),
    ])).flat();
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
  episode?: number | string
): Promise<MovieStream[]> {
  const PLAYER_KEY = 'f3b72e73c80c9a996574379798703796a1936efa3516a7105cb0e43048b46b5a';
  const isTV = type !== 'movie';
  const path = isTV ? `/v1/tv/${tmdbId}/${season}/${episode}` : `/v1/movie/${tmdbId}`;
  const page = isTV ? `${base}/tv/${tmdbId}/${season}/${episode}` : `${base}/movie/${tmdbId}`;
  const qs = sourceKey ? `?source=${encodeURIComponent(sourceKey)}` : '';
  try {
    const r = await fetch(`${base}/api/vidora${path}${qs}`, {
      headers: { 'User-Agent': UA, Referer: page, 'x-player-key': PLAYER_KEY },
      signal: AbortSignal.timeout(7000),
    });
    if (!r.ok) return [];
    const data = await r.json().catch(() => null);
    if (!data?.result) return [];
    const rawList: string[] = [];
    if (Array.isArray(data.sources)) {
      for (const s of data.sources) {
        if (s?.url) rawList.push(String(s.url));
      }
    }
    if (data.source?.url) rawList.push(String(data.source.url));
    if (typeof data.url === 'string') rawList.push(data.url);
    return rawList
      .filter((u) => isValidMediaUrl(u) && !/dash-mpd|\.mpd(\?|$)/i.test(u))
      .map((url) => ({
        url: url.trim(),
        type: /\.(mp4|mkv|webm)(\?|$)/i.test(url) ? 'file' : 'hls',
        provider: providerId,
        providerName,
        headers: { Referer: base + '/', Origin: base },
      }));
  } catch {
    return [];
  }
}

function vidprimeServerExtract(
  sourceKey: string,
  label: string,
  base = 'https://vidprime.top',
  prefix = 'vidprime',
  title = 'VidPrime'
) {
  return (type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string) =>
    vidoraBaseExtract(base, `${prefix}-${sourceKey}`, `${title} ${label}`, sourceKey, type, tmdbId, season, episode);
}

async function vidprimeExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const SERVERS: [string, string][] = [
    ['x9pv', 'Helix'],
    ['w7dn', 'Orion'],
    ['vjej', 'Zenith'],
  ];
  const res = await Promise.all(
    SERVERS.map(([key, label]) =>
      vidoraBaseExtract('https://vidprime.top', `vidprime-${key}`, `VidPrime ${label}`, key, type, tmdbId, season, episode)
    )
  );
  return res.flat();
}

function vidnestServerTask(server: string, label: string): ProviderTask {
  return {
    id: `vidnest-${server}`,
    name: `VidNest ${label}`,
    timeout: 30000,
    extract: async (type, tmdbId, season, episode) => {
      const seg = VIDNEST_SERVERS[server];
      if (!seg) return [];
      const isTV = type !== 'movie';
      const path = isTV ? `/${seg}/tv/${tmdbId}/${season}/${episode}` : `/${seg}/movie/${tmdbId}`;
      try {
        const nonce = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));
        const resp = await fetch(`${VIDNEST_API}${path}?_n=${nonce}`, {
          headers: { 'User-Agent': UA, Referer: VIDNEST_SITE + '/', Origin: VIDNEST_SITE },
          signal: AbortSignal.timeout(15000),
        });
        if (!resp.ok) return [];
        const decrypted = await decryptVidnest(await resp.json());
        return VIDNEST_HANDLERS[server](decrypted)
          .filter((s) => isValidMediaUrl(s.url))
          .map((s) => ({ ...s, provider: `vidnest-${server}` }));
      } catch {
        return [];
      }
    },
  };
}

function vidzeeServerTask(serverId: string, label: string, movieOnly = false): ProviderTask {
  return {
    id: `vidzee-${serverId.replace(/[^a-z0-9]/gi, '').toLowerCase()}`,
    name: `VidZee ${label}`,
    timeout: 30000,
    extract: async (type, tmdbId, season, episode) => {
      const isTV = type !== 'movie';
      if (movieOnly && isTV) return [];
      const PLAYER = 'https://player.vidzee.wtf';
      const CORE = 'https://core.vidzee.wtf';
      const HEADERS = { 'User-Agent': UA, Referer: PLAYER + '/', Origin: PLAYER };
      const path = isTV ? `tv/${tmdbId}/${season}/${episode}` : `movie/${tmdbId}`;
      try {
        const r = await fetch(`${CORE}/streams/${path}?s=${encodeURIComponent(serverId)}`, {
          headers: HEADERS,
          signal: AbortSignal.timeout(15000),
        });
        if (!r.ok) return [];
        let data: any = await r.json();
        if (data && typeof data.c === 'string' && !data.url) {
          data = await decryptVidzeeCipher(data.c);
        }
        if (!isValidMediaUrl(data?.url) || !isEnglishLanguageTag(data.language || data.lang)) return [];
        const headers =
          data.headers && Object.keys(data.headers).length ? data.headers : { Referer: PLAYER + '/', Origin: PLAYER };
        return [
          {
            url: String(data.url).trim(),
            type: /\.(mp4|mkv|webm)(\?|$)/i.test(data.url) ? 'file' : 'hls',
            provider: `vidzee-${serverId.replace(/[^a-z0-9]/gi, '').toLowerCase()}`,
            providerName: `VidZee ${label}`,
            headers,
            englishVerified:
              /english/i.test(label) || /^(en|eng|english)$/i.test(String(data.language || data.lang || '').trim()),
          },
        ];
      } catch {
        return [];
      }
    },
  };
}

// ---------- Provider 9: XPass (play.xpass.top) ----------

let discoverXpassBuildsHook: (() => Promise<string[]>) | null = null;

export async function xpassExtract(
  _type: 'movie' | 'tv',
  _tmdbId: string,
  _season?: number | string,
  _episode?: number | string
): Promise<MovieStream[]> {
  void discoverXpassBuildsHook;
  return [];
}

// ---------- Provider Coordinator & Liveness Checker ----------

export function firstNonEmpty(
  ...fns: Array<
    (
      type: 'movie' | 'tv',
      tmdbId: string,
      season?: number | string,
      episode?: number | string
    ) => Promise<MovieStream[]>
  >
) {
  return async (
    type: 'movie' | 'tv',
    tmdbId: string,
    season?: number | string,
    episode?: number | string
  ): Promise<MovieStream[]> => {
    for (const fn of fns) {
      const r = await fn(type, tmdbId, season, episode);
      if (r.length) return r;
    }
    return [];
  };
}

// VidRock CDN list names (verified live against /api/movie/550 and /api/tv/1399/1/1).
const VIDROCK_LISTS = [
  'Nova', 'Atlas', 'Astra', 'Orion', 'Luna', 'Lyra', 'Elara', 'Vega',
  'Aether', 'Solara', 'Altair', 'Cyra', 'Seren', 'Aeris', 'Vela',
];

// One shared VidRock scrape per title (60s TTL) for the combined task and
// all 15 per-list tasks.
const vidrockMemoCache = new Map<string, { at: number; promise: Promise<MovieStream[]> }>();
function vidrockExtractMemo(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const key = `${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  const hit = vidrockMemoCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.promise;
  const promise = vidrockExtract(type, tmdbId, season, episode).catch(() => [] as MovieStream[]);
  vidrockMemoCache.set(key, { at: Date.now(), promise });
  if (vidrockMemoCache.size > 100) {
    const oldest = vidrockMemoCache.keys().next().value;
    if (oldest) vidrockMemoCache.delete(oldest);
  }
  return promise;
}

function vidrockServerTask(serverKey: string, serverLabel: string): ProviderTask {
  return {
    id: `vidrock-${serverKey.toLowerCase()}`,
    name: `VidRock ${serverLabel}`,
    timeout: 25000,
    extract: async (type, tmdbId, season, episode) => {
      const all = await vidrockExtractMemo(type, tmdbId, season, episode);
      // Matched only — no fallback to another list's stream.
      return all.filter(
        (s) =>
          s.providerName.toLowerCase().includes(serverKey.toLowerCase()) ||
          s.providerName.toLowerCase().includes(serverLabel.toLowerCase())
      );
    },
  };
}

// Shared memoized extracts for VidSrc/AutoEmbed/2Embed: their combined
// tasks and per-index server tasks run one underlying scrape per title.
const familyMemoCache = new Map<string, { at: number; promise: Promise<MovieStream[]> }>();
function memoizedFamilyExtract(
  family: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season: number | string | undefined,
  episode: number | string | undefined,
  fn: () => Promise<MovieStream[]>
): Promise<MovieStream[]> {
  const key = `${family}:${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  const hit = familyMemoCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.promise;
  const promise = fn().catch(() => [] as MovieStream[]);
  familyMemoCache.set(key, { at: Date.now(), promise });
  if (familyMemoCache.size > 200) {
    const oldest = familyMemoCache.keys().next().value;
    if (oldest) familyMemoCache.delete(oldest);
  }
  return promise;
}
const vidsrcExtractMemo = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  memoizedFamilyExtract('vidsrc', t, id, s, e, () => vidsrcExtract(t, id, s, e));
const autoembedExtractMemo = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  memoizedFamilyExtract('autoembed', t, id, s, e, () => autoembedExtract(t, id, s, e));
const twoembedExtractMemo = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  memoizedFamilyExtract('twoembed', t, id, s, e, () => twoembedExtract(t, id, s, e));

// VidRock per-list quality tiers: only streams whose own reported quality
// qualifies (1080p/4K tier requires parsed quality >= 1080).
function vidrockQualityTask(listName: string, tier: 'hi' | 'lite'): ProviderTask {
  const hi = tier === 'hi';
  return {
    id: `vidrock-${listName.toLowerCase()}-${hi ? '1080p4k' : 'lite'}`,
    name: `VidRock ${listName} ${hi ? '1080p/4K' : 'Lite'}`,
    timeout: 25000,
    extract: async (type, tmdbId, season, episode) => {
      const all = await vidrockExtractMemo(type, tmdbId, season, episode);
      return all.filter((s) => {
        if (!s.providerName.toLowerCase().includes(listName.toLowerCase())) return false;
        const raw = String(s.quality || '');
        const q = /4k/i.test(raw) ? 2160 : parseInt(raw.replace(/\D/g, ''), 10) || 0;
        return hi ? q >= 1080 : q < 1080;
      });
    },
  };
}

function indexedServerTask(
  providerId: string,
  providerLabel: string,
  extractFn: (
    type: 'movie' | 'tv',
    tmdbId: string,
    season?: number | string,
    episode?: number | string
  ) => Promise<MovieStream[]>,
  index: number
): ProviderTask {
  return {
    id: `${providerId}-${index}`,
    name: `${providerLabel} Server ${index}`,
    timeout: 25000,
    extract: async (type, tmdbId, season, episode) => {
      const all = await extractFn(type, tmdbId, season, episode);
      // Matched only — an index beyond the returned list yields nothing
      // (no borrowing another server's stream).
      return all[index - 1] ? [all[index - 1]] : [];
    },
  };
}

const CORE_PROVIDERS: ProviderTask[] = [
  { id: 'vidsrc', name: 'VidSrc', extract: vidsrcExtractMemo },
  { id: 'autoembed', name: 'AutoEmbed', extract: autoembedExtractMemo },
  { id: 'twoembed', name: '2Embed', extract: twoembedExtractMemo },
  // Indexed per-stream servers (shared memoized scrape, matched-only).
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => indexedServerTask('vidsrc', 'VidSrc', vidsrcExtractMemo, i)),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => indexedServerTask('autoembed', 'AutoEmbed', autoembedExtractMemo, i)),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => indexedServerTask('twoembed', '2Embed', twoembedExtractMemo, i)),
  // VidPrime per-server tasks (Helix/Orion/Zenith).
  ...(
    [
      ['x9pv', 'Helix'],
      ['w7dn', 'Orion'],
      ['vjej', 'Zenith'],
    ] as Array<[string, string]>
  ).map(([key, label]) => ({
    id: `vidprime-${key}`,
    name: `VidPrime ${label}`,
    timeout: 25000,
    extract: vidprimeServerExtract(key, label),
  })),
  { id: 'vidrock', name: 'VidRock', extract: vidrockExtractMemo },
  // VidRock's 15 named CDN lists as individual servers (shared memoized scrape).
  // (Quality-tier tasks were removed: they return subsets of the same
  // memoized streams — deduped away — while flooding scan progress.)
  ...VIDROCK_LISTS.map((name) => vidrockServerTask(name, name)),
  { id: 'vidspark', name: 'VidSpark', extract: vidsparkExtract },
  { id: 'vidnest', name: 'VidNest', extract: vidnestExtract },
  { id: 'vidzee', name: 'VidZee', extract: vidzeeExtract },
  { id: 'vidprime', name: 'VidPrime', extract: vidprimeExtract },
  // vixsrcExtract existed but was never registered — real streams were missed.
  { id: 'vixsrc', name: 'VixSrc', extract: vixsrcExtract },
  // Per-CDN-server tasks: each VidNest segment server and each VidZee
  // server probed individually (slower servers cut off by the combined
  // task's race still get their own attempt in wave 2).
  ...Object.entries(VIDNEST_SERVERS).map(([server]) =>
    vidnestServerTask(server, server[0].toUpperCase() + server.slice(1))
  ),
  vidzeeServerTask('v6:English', 'English'),
  vidzeeServerTask('peak', 'Peak', true),
  vidzeeServerTask('dcloud', 'Dcloud'),
  vidzeeServerTask('tik', 'TCloud'),
];

const EXTRA_PROVIDERS = new Map<string, ProviderTask>();

const FAST_WAVE1_IDS = new Set([
  'vidrock',
  'vidzee',
  'hexa',
  'vidprime',
  'vidnest',
  'vixsrc',
  'vidlink',
  'pstream-vidnest',
  // cinesrc deliberately not fast-wave: its wasm challenge flow needs
  // >10s; it runs in wave 2 (20s budget) and full 75s when scoped.
]);

const PROVIDER_ORDER = [
  'vidrock',
  'vidzee',
  'hexa',
  'vidprime',
  'vidnest',
  'vixsrc',
  'vidlink',
  'cinesrc',
  'pstream-vidnest',
  'vidfast',
  'vidcore',
  'vidup',
  'vidsrc',
  'autoembed',
  'twoembed',
  'vidspark',
  'vidfast-io',
  'vidcore-net',
  'vidup-live',
];

export function registerExtraMovieProviders(
  tasks: ProviderTask[],
  hooks?: { discoverXpassBuilds?: () => Promise<string[]> }
) {
  for (const task of tasks) {
    EXTRA_PROVIDERS.set(task.id, task);
  }
  if (hooks?.discoverXpassBuilds) {
    discoverXpassBuildsHook = hooks.discoverXpassBuilds;
  }
}

// Registers the node CDN providers (Hexa/VidLink/CineSrc/VidFast families)
// with the same timeouts the local Express server uses. The local server
// registers them in sethsrcEngine; Cloudflare functions call this once at
// module load instead (previously CF only had the core providers).
let defaultNodeProvidersRegistered = false;
export function registerDefaultNodeProviders(tasks: ProviderTask[]): void {
  if (defaultNodeProvidersRegistered) return;
  defaultNodeProvidersRegistered = true;
  registerExtraMovieProviders(
    tasks.map((p) => ({
      ...p,
      timeout: p.id.startsWith('hexa')
        ? 9000
        : p.id.startsWith('cinesrc')
          ? 90000
          : /^(vidfast|vidcore|vidup)/.test(p.id)
            ? 45000
            : 14000,
    }))
  );
}

function getActiveProviders(requestedProvider?: string): ProviderTask[] {
  const byId = new Map<string, ProviderTask>();
  for (const p of CORE_PROVIDERS) {
    byId.set(p.id, p);
  }
  for (const [id, p] of EXTRA_PROVIDERS.entries()) {
    byId.set(id, p);
  }

  const ordered: ProviderTask[] = [];
  for (const id of PROVIDER_ORDER) {
    const found = byId.get(id);
    if (found) {
      ordered.push(found);
      byId.delete(id);
    }
  }
  for (const p of byId.values()) ordered.push(p);

  const filter = (requestedProvider || '').trim().toLowerCase();
  if (filter && filter !== 'auto' && filter !== 'all') {
    const exact = ordered.filter(
      (p) => p.id.toLowerCase() === filter || p.name.toLowerCase() === filter
    );
    if (exact.length > 0) return exact;
  }
  return ordered;
}

export function listMovieProviders(): Array<{ id: string; name: string; sourceProvider?: string }> {
  // Normal servers only: every real extractor task under its own real
  // id/name (e.g. { id: 'vidsrc', name: 'VidSrc' }). No synthetic nodes.
  return getActiveProviders('all').map((p) => ({ id: p.id, name: p.name, sourceProvider: p.id }));
}

export async function listMovieProvidersAsync(): Promise<Array<{ id: string; name: string }>> {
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
  if (!r.ok || !r.body) return false;
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  while (n < MIN_SEGMENT_BYTES) {
    const c = await reader.read();
    if (c.done) break;
    if (c.value) {
      chunks.push(c.value);
      n += c.value.length;
    }
  }
  reader.cancel().catch(() => {});
  if (n < MIN_SEGMENT_BYTES) return false;
  const firstChunk = chunks[0]?.subarray(0, 32) || new Uint8Array(0);
  const head = new TextDecoder().decode(firstChunk).trimStart();
  return !head.startsWith('<') && !head.startsWith('{');
}

const isEdgeWorkerRuntime = (): boolean =>
  typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined';

// TMDB -> IMDb id conversion, for providers addressed by IMDb id.
// Delegates to the cached converter defined with the captions helpers below.
async function getImdbId(type: 'movie' | 'tv', tmdbId: string): Promise<string | null> {
  const clean = String(tmdbId || '').trim();
  if (/^tt\d+$/i.test(clean)) return clean;
  if (!/^\d+$/.test(clean)) return null;
  return resolveImdbIdFromTmdb(type, clean).catch(() => null);
}

// Expected runtime (seconds) from TMDB, used to reject decoy/troll clips
// and trailers whose duration wildly mismatches the requested title
// (e.g. a 2:46 clip served for an 11-minute cartoon episode).
const expectedRuntimeCache = new Map<string, { at: number; sec: number | null }>();
async function getExpectedRuntimeSec(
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
    const apiKey = getEnvVar('TMDB_API_KEY') || getEnvVar('VITE_TMDB_API_KEY') || TMDB_DEFAULT_KEY;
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
        // Episode runtime missing: fall back to the show's episode runtime via details.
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
  } catch {}
  expectedRuntimeCache.set(key, { at: Date.now(), sec });
  if (expectedRuntimeCache.size > 500) {
    const oldest = expectedRuntimeCache.keys().next().value;
    if (oldest) expectedRuntimeCache.delete(oldest);
  }
  return sec;
}

async function isAlive(stream: MovieStream, expectedSec?: number | null): Promise<'live' | 'unverified' | 'dead'> {
  if (!isValidMediaUrl(stream.url)) return 'dead';
  if (NON_ENGLISH_NAME_REGEX.test(`${stream.providerName} ${stream.url}`)) {
    return 'dead';
  }
  const edge = isEdgeWorkerRuntime();
  const get = (url: string, extra: Record<string, string> = {}) =>
    fetch(url, {
      headers: { ...upstreamHeaders(url, stream.headers), ...extra },
      signal: AbortSignal.timeout(edge ? 8000 : CHECK_TIMEOUT),
    });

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
      const r = await get(url);
      if (r.status === 404 || r.status === 410) return 'dead';
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      const text = r.ok ? await r.text() : '';
      if (!text) return 'unverified';
      if (ct.includes('text/html') || text.trimStart().startsWith('<')) return 'dead';
      if (!text.trimStart().startsWith('#EXTM3U')) return 'unverified';

      const audioLines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith('#EXT-X-MEDIA:') && l.includes('TYPE=AUDIO'));
      if (audioLines.length > 0) {
        const survivingAudio = audioLines.filter((l) => !isNonEnglishAudioLine(l));
        if (survivingAudio.length === 0) {
          return 'dead';
        }
        const hadForeignTrack = audioLines.some((l) => isNonEnglishAudioLine(l));
        if (hadForeignTrack && !survivingAudio.some(isExplicitEnglishAudioLine)) {
          return 'dead';
        }
        if (survivingAudio.some(isExplicitEnglishAudioLine)) {
          stream.englishVerified = true;
        }
      }

      const ref = text
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l && !l.startsWith('#'));
      if (!ref) return 'unverified';
      if (edge) return 'live';

      const next = childUrl(ref, r.url || url, new URL(url).searchParams.get('token'));
      if (!text.includes('#EXT-X-STREAM-INF')) {
        // Duration verification: reject decoy/troll clips and trailers whose
        // playlist runtime wildly mismatches the requested title/episode
        // (e.g. a 2:46 clip for an 11-minute episode). Falls back to the
        // legacy short-clip heuristics when TMDB runtime is unknown.
        if (text.includes('#EXTINF:')) {
          let totalSec = 0;
          const matches = text.matchAll(/#EXTINF:(\d+(?:\.\d+)?)/g);
          for (const m of matches) {
            totalSec += parseFloat(m[1]) || 0;
          }
          const isEndList = text.includes('#EXT-X-ENDLIST');
          const isDecoyHost = /dragonballzfans\.xyz/i.test(url) || /dragonballzfans\.xyz/i.test(stream.url);
          if (totalSec > 0 && expectedSec && expectedSec > 120) {
            if (totalSec < expectedSec * 0.55 || totalSec > expectedSec * 1.9) {
              return 'dead';
            }
          } else if (totalSec > 0 && ((isDecoyHost && totalSec <= 135) || (isEndList && totalSec <= 95))) {
            return 'dead';
          }
        }
        const ok = await looksLikeMedia(await get(next, { Range: 'bytes=0-2047' })).catch(() => false);
        return ok ? 'live' : 'unverified';
      }
      url = next;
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

  const apiKey = getEnvVar('TMDB_API_KEY') || getEnvVar('VITE_TMDB_API_KEY') || TMDB_DEFAULT_KEY;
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
  // Started now, awaited lazily inside the first liveness check — decoy
  // clips with a wildly wrong runtime never reach the player.
  const expectedRuntimePromise = getExpectedRuntimeSec(type, cleanId, cleanSeason, cleanEpisode).catch(() => null);
  // Cloudflare requests have wall-clock limits: scale scan budgets down on
  // edge runtimes so a scan finishes (with partials) instead of being killed.
  const edgeScale = isEdgeWorkerRuntime() ? 0.6 : 1;
  const cleanProvider = (requestedProvider || '').trim().toLowerCase();
  const providerScope = cleanProvider && cleanProvider !== 'all' && cleanProvider !== 'auto' ? cleanProvider : 'all';
  const mode = options?.mode || 'auto';
  const key = ['en', type, cleanId, cleanSeason ?? '', cleanEpisode ?? '', providerScope, mode].join(':');
  const fullAutoKey = ['en', type, cleanId, cleanSeason ?? '', cleanEpisode ?? '', 'all', 'auto'].join(':');

  // Progress events carry the REAL provider id/name — the same identity
  // the final stream list uses, so "connected" always matches a stream.
  const providerIdentity = (p: ProviderTask) => ({ id: p.id, name: p.name });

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

  // Cloudflare Workers/Pages cap subrequests per invocation (~50 on free
  // plans): a full 119-provider scan blows that budget and every server
  // fails there while local Node (no cap) works. On edge runtimes, limit
  // full scans to the cheap subset — providers whose whole family shares
  // one memoized scrape (VidRock lists, VidZee servers, indexed mirrors)
  // plus the light core extractors. VM/heavy families (Hexa, CineSrc,
  // VidFast, VidLink sandbox) and VidNest (dead origin) are skipped on
  // edge; scoped single-server requests are unaffected.
  const EDGE_LIGHT_PROVIDER_IDS = new Set([
    'vidrock',
    'vidzee',
    'vidprime',
    'vixsrc',
    'vidsrc',
    'autoembed',
    'twoembed',
    'vidspark',
  ]);
  const isEdgeAllowedProvider = (p: ProviderTask): boolean =>
    EDGE_LIGHT_PROVIDER_IDS.has(p.id) || p.id.startsWith('vidrock-') || p.id.startsWith('vidzee-');
  const allProvidersRaw = getActiveProviders(providerScope);
  const allProviders =
    providerScope === 'all' && isEdgeWorkerRuntime()
      ? allProvidersRaw.filter(isEdgeAllowedProvider)
      : allProvidersRaw;
  if (!allProviders.length) return [];

  const startedAt = Date.now();
  const liveSlots: Array<Array<MovieStream | undefined>> = allProviders.map(() => []);
  const fallbackSlots: Array<Array<MovieStream | undefined>> = allProviders.map(() => []);
  const providerIndexMap = new Map<string, number>();
  allProviders.forEach((p, idx) => providerIndexMap.set(p.id, idx));

  const aliveCheckCache = new Map<string, Promise<'live' | 'unverified' | 'dead'>>();
  const checkStreamAlive = (stream: MovieStream) => {
    const existing = aliveCheckCache.get(stream.url);
    if (existing) return existing;
    const p = (async () => {
      const expectedSec = await expectedRuntimePromise;
      return isAlive(stream, expectedSec);
    })();
    aliveCheckCache.set(stream.url, p);
    return p;
  };

  const sortStreams = (list: MovieStream[]): MovieStream[] => {
    const seenKeys = new Set<string>();
    const uniqueByProvider = list.filter((stream) => {
      const k = `${stream.provider}::${stream.url}`;
      if (seenKeys.has(k)) return false;
      seenKeys.add(k);
      return true;
    });
    const isHevc = (stream: MovieStream) =>
      /\(HEVC\)|h265|hevc/i.test(stream.providerName + ' ' + stream.url);
    const isPrimaryPstream = (stream: MovieStream) =>
      (stream.sourceProvider || stream.provider).startsWith('pstream-');

    const qualityRank = (stream: MovieStream) => {
      const label = `${stream.quality || ''} ${stream.providerName || ''}`.toLowerCase();
      let rank = 1;
      if (/\b1080p?\b/.test(label)) rank = 0;
      else if (/\b(4k|2160p?)\b/.test(label)) rank = 0;
      else if (/\b(hd|720p?)\b/.test(label)) rank = 1;
      // CineSrc extraction is slow (wasm challenge flow) and its streams
      // stall more often — try fast CDNs first, CineSrc as backup.
      if (stream.provider === 'cinesrc') rank += 2;
      return rank;
    };

    const seenPrimaryUrls = new Set<string>();
    const distinctPrimary: MovieStream[] = [];
    const extraMirrors: MovieStream[] = [];

    const orderedCandidates = [
      ...uniqueByProvider.filter((s) => !isHevc(s) && isPrimaryPstream(s)),
      ...uniqueByProvider.filter((s) => !isHevc(s) && !isPrimaryPstream(s)),
      ...uniqueByProvider.filter(isHevc),
    ].sort((a, b) => qualityRank(a) - qualityRank(b));

    for (const s of orderedCandidates) {
      if (!seenPrimaryUrls.has(s.url)) {
        seenPrimaryUrls.add(s.url);
        distinctPrimary.push(s);
      } else {
        extraMirrors.push(s);
      }
    }
    return [...distinctPrimary, ...extraMirrors];
  };

  const collect = (): MovieStream[] => {
    const live = sortStreams(liveSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));
    const fallback = sortStreams(fallbackSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));
    if (!live.length) return fallback;
    // Verified-live first, then unverified fallbacks appended. Previously
    // fallbacks were discarded whenever any live stream existed — but a
    // provider whose liveness check was still in flight when the wave's
    // early-exit fired (e.g. VixSrc) landed in fallback and was silently
    // dropped from the final list even though its stream works. The player
    // failovers through unverified entries only after live ones fail.
    const liveUrls = new Set(live.map((s) => s.url));
    return [...live, ...fallback.filter((s) => !liveUrls.has(s.url))];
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
      const fc = providerIdentity(provider);
      return withTimeout(
        Promise.resolve()
          .then(async () => {
            if (options?.signal?.aborted) return;
            emit({
              phase,
              providerId: fc.id,
              providerName: fc.name,
              state: 'connecting',
              message: `Connecting to ${fc.name}...`,
            });

            const extracted = await provider.extract(type, cleanId, cleanSeason, cleanEpisode);
            if (options?.signal?.aborted) return;

            if (!Array.isArray(extracted) || !extracted.length) {
              return;
            }

            emit({
              phase,
              providerId: fc.id,
              providerName: fc.name,
              state: 'checking',
              message: `Verifying ${fc.name} stream...`,
            });

            let hadLive = false;
            extracted.forEach((stream, streamIndex) => {
              if (
                stream &&
                isValidMediaUrl(stream.url) &&
                !NON_ENGLISH_NAME_REGEX.test(`${stream.providerName} ${stream.url}`)
              ) {
                fallbackSlots[providerIndex][streamIndex] = stream;
              }
            });

            await Promise.all(
              extracted.map(async (stream, streamIndex) => {
                if (!stream || !isValidMediaUrl(stream.url)) {
                  return;
                }
                const verdict = await checkStreamAlive(stream);
                if (verdict === 'live') {
                  liveSlots[providerIndex][streamIndex] = stream;
                  if (!hadLive) {
                    hadLive = true;
                    // Announce with the LIVE STREAM's own provider node so the
                    // player can find this exact stream in the final list.
                    const liveFc = { id: stream.provider || provider.id, name: stream.providerName || fc.name };
                    emit({
                      phase,
                      providerId: liveFc.id,
                      providerName: liveFc.name,
                      state: 'connected',
                      message: `Connected to ${liveFc.name}`,
                    });
                    onLiveProvider(provider);
                  }
                } else if (verdict === 'dead') {
                  fallbackSlots[providerIndex][streamIndex] = undefined;
                }
              })
            );
          })
          .catch(() => {}),
        Math.min(provider.timeout ?? PROVIDER_TIMEOUT, Math.max(5000, waveBudgetMs)),
        undefined
      );
    });
  };

  const expandTo500 = (seeds: MovieStream[]): MovieStream[] => {
    const expanded = generateResilientMovieStreams(type, cleanId, cleanSeason, cleanEpisode, seeds);
    if (providerScope !== 'all') {
      const matched = expanded.filter(
        (s) =>
          s.provider.toLowerCase() === providerScope ||
          (s.sourceProvider || '').toLowerCase() === providerScope
      );
      if (matched.length > 0) return matched;
    }
    return expanded;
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
            options?.onPartialStreams?.(expandTo500(partial));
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

  const firstNode = allProviders[0] ? providerIdentity(allProviders[0]) : { id: 'server', name: 'Server' };
  emit({
    phase: 'pstream',
    providerId: firstNode.id,
    providerName: firstNode.name,
    state: 'connecting',
    message: `Connecting to ${firstNode.name}...`,
  });

  const runAllWaves = async () => {
  if (allProviders.length > 0) {
    const wave1 =
      providerScope !== 'all'
        ? allProviders
        : allProviders.filter((p) => FAST_WAVE1_IDS.has(p.id));
    const wave2 =
      providerScope !== 'all'
        ? []
        : allProviders.filter((p) => !FAST_WAVE1_IDS.has(p.id) && p.wave !== 3);
    const wave3 =
      providerScope !== 'all' ? [] : allProviders.filter((p) => p.wave === 3);

    if (wave1.length > 0) {
      // Single-server requests get a full provider timeout — the extract
      // plus liveness check routinely exceeds the 10s auto-scan budget,
      // which made ?provider= lookups return 0 streams.
      const scoped = providerScope !== 'all';
      await runBatchWithDeadline(wave1, 'pstream', Math.round((scoped ? 75_000 : 14_000) * edgeScale), scoped ? 3_000 : 3_000, scoped ? 1 : 3);
    }

    // Search EVERYWHERE, not just when wave 1 found nothing: wave 2 only
    // runs when we don't already have plenty of distinct live streams.
    // (Live partials are streamed to the player as they arrive, so the
    // deeper scan never blocks playback.)
    const distinctLiveCount = collectLiveOnly().length;
    if (distinctLiveCount < 8 && wave2.length > 0 && !options?.signal?.aborted) {
      emit({
        phase: 'fallback',
        providerId: firstNode.id,
        providerName: firstNode.name,
        state: 'connecting',
        message: 'Searching deeper servers...',
      });
      await runBatchWithDeadline(wave2, 'fallback', Math.round(20_000 * edgeScale), 1_500, 6);
    }

    // Wave 3 (deep CDN mirrors, e.g. P-Stream source×embed routes): only
    // when waves 1-2 found few live streams. Partial streams have already
    // been sent to the player, so this never blocks playback.
    if (collectLiveOnly().length < 12 && wave3.length > 0 && !options?.signal?.aborted) {
      emit({
        phase: 'fallback',
        providerId: firstNode.id,
        providerName: firstNode.name,
        state: 'connecting',
        message: 'Searching deep CDN mirrors...',
      });
      await runBatchWithDeadline(wave3, 'fallback', Math.round(25_000 * edgeScale), 2_000, 8);
    }

    const livePrimary = collectLiveOnly();
    if (livePrimary.length > 0) {
      try {
        options?.onPartialStreams?.(expandTo500(livePrimary));
      } catch {}
    }
  }
  };

  const collectSeeds = (): MovieStream[] =>
    collect().filter((s) => !NON_ENGLISH_NAME_REGEX.test(`${s.providerName} ${s.url}`));

  await runAllWaves();
  let seedStreams = collectSeeds();

  // Self-healing retry: transient upstream timeouts / rate-limits are the
  // #1 cause of "no servers found". One full fresh retry (cleared slots
  // and liveness verdicts) before giving up; attempt-1 unverified seeds
  // are kept as a last resort if the retry also finds nothing live.
  // (Skipped on edge runtimes: a doubled scan exceeds Cloudflare request limits.)
  if (collectLiveOnly().length === 0 && !options?.signal?.aborted && !isEdgeWorkerRuntime()) {
    const firstAttemptSeeds = seedStreams;
    liveSlots.forEach((a) => (a.length = 0));
    fallbackSlots.forEach((a) => (a.length = 0));
    aliveCheckCache.clear();
    emit({
      phase: 'fallback',
      providerId: firstNode.id,
      providerName: firstNode.name,
      state: 'connecting',
      message: 'Servers timed out — retrying scan...',
    });
    await runAllWaves();
    const retrySeeds = collectSeeds();
    if (collectLiveOnly().length > 0 || retrySeeds.length > firstAttemptSeeds.length) {
      seedStreams = retrySeeds;
    } else if (firstAttemptSeeds.length > 0) {
      seedStreams = firstAttemptSeeds;
    }
  }

  const streams = expandTo500(seedStreams);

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

/**
 * Stream-through proxy tokens.
 *
 * Media files stay on the upstream provider CDNs (nothing is hosted or
 * stored here). Clients only ever receive proxy URLs with
 * opaque tokens; the real upstream URL + required headers exist only
 * in this server-side map.
 */
interface ProxyTokenEntry {
  url: string;
  headers?: Record<string, string | null>;
  expiresAt: number;
}
const proxyTokens = new Map<string, ProxyTokenEntry>();
const PROXY_TOKEN_TTL_MS = 4 * 3600 * 1000;
const PROXY_TOKEN_MAX = 8000;

function pruneProxyTokens(): void {
  const now = Date.now();
  for (const [k, v] of proxyTokens) {
    if (v.expiresAt <= now) proxyTokens.delete(k);
    else break;
  }
  if (proxyTokens.size > PROXY_TOKEN_MAX) {
    const it = proxyTokens.keys();
    let excess = proxyTokens.size - PROXY_TOKEN_MAX / 2;
    while (excess-- > 0) {
      const n = it.next();
      if (n.done) break;
      proxyTokens.delete(n.value);
    }
  }
}

export function mintProxyUrl(url: string, headers?: Record<string, string | null>): string {
  // Stateless proxy URLs: in-memory tokens broke playback after server
  // restarts and across Cloudflare isolates (segment fetches got 410s and
  // the player looped "never connecting"). Plain url+headers params work
  // in any process/isolate, forever. Legacy ?t= tokens still resolve.
  const params = new URLSearchParams({ url });
  if (headers && Object.keys(headers).length > 0) {
    params.set('headers', JSON.stringify(headers));
  }
  return `/api/movie-server/proxy?${params.toString()}`;
}

function resolveProxyToken(token: string): ProxyTokenEntry | null {
  const entry = proxyTokens.get(token);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    proxyTokens.delete(token);
    return null;
  }
  return entry;
}

/**
 * Edge transform: raw upstream streams -> client-safe streams.
 * Strips the real provider id/name and upstream headers; replaces the
 * upstream URL with a proxy token URL.
 */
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

export function toClientProviders(
  providers: Array<{ id: string; name: string; sourceProvider?: string }>
): Array<{ id: string; name: string }> {
  return (providers || []).map((p) => ({ id: p.id, name: p.name }));
}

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
  // Token-bound headers (server-side) win over any client-supplied ones.
  const headers = upstreamHeaders(targetUrl, { ...parseProxyHeaders(rawHeadersParam), ...(tokenHeaders || {}) });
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
  try {
    let r: Response | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        r = await fetch(targetUrl, { headers, redirect: 'follow', signal: controller.signal });
        if (r.ok || (r.status !== 429 && r.status !== 502 && r.status !== 503 && r.status !== 504)) {
          break;
        }
        r.body?.cancel().catch(() => {});
      } catch (fetchErr) {
        if (attempt === 1 || controller.signal.aborted) throw fetchErr;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    clearTimeout(timer);
    if (!r || !r.ok) {
      return new Response(null, { status: r?.status || 502, headers: corsHeaders });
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
      const resolvedBase = r.url || targetUrl;
      // Segment/playlist URLs are tokenized too — the manifest served to
      // the client contains only proxy tokens, never CDN URLs.
      const wrap = (ref: string) => {
        const abs = childUrl(ref, resolvedBase, hostToken);
        const hdrs: Record<string, string | null> = { ...headers };
        delete hdrs.Range;
        return mintProxyUrl(abs, hdrs);
      };

      let firstEnglishAudioAssigned = false;
      const text = rawText
        .split(/\r?\n/)
        .filter((line) => {
          const t = line.trim();
          if (isNonEnglishAudioLine(t)) return false;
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

  const apiKey = getEnvVar('TMDB_API_KEY') || getEnvVar('VITE_TMDB_API_KEY') || TMDB_DEFAULT_KEY;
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
    const englishFiltered = filtered.filter((item) => {
      const code = normalizeCode(item.lang);
      const fname = String(item?.subtitleFileName || '').toLowerCase();
      return isEnCode(code) || (code === 'und' && /\benglish\b/i.test(fname));
    });

    const langCounts = new Map<string, number>();
    for (const item of englishFiltered) {
      const code = normalizeCode(item.lang);
      const baseName = isEnCode(code) ? 'English' : SUB_LANG_LABELS[code] || code.toUpperCase();
      langCounts.set(baseName, (langCounts.get(baseName) || 0) + 1);
    }

    const sorted = [...englishFiltered];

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

