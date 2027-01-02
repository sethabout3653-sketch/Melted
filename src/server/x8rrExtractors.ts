// Own extractor implementations (no upstream x8rr/movies code).
// Providers: VidSrc (+AutoEmbed fallback), VixSrc, VidRock, VidZee,
// VidPrime, VidSpark, 2Embed — each implemented from its live API
// protocol as probed/verified against the real endpoints.

import type { MovieStream, ProviderTask } from './providers';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
const VIDORA_PLAYER_KEY = 'f3b72e73c80c9a996574379798703796a1936efa3516a7105cb0e43048b46b5a';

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

const NON_ENGLISH_NAME_REGEX =
  /\b(hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|urdu|gujarati|bhojpuri|spanish|español|espanol|castellano|latino|french|français|francais|france|truefrench|subfrench|vf|vfq|vfi|vostfr|german|deutsch|italian|italiano|portuguese|português|portugues|brazilian|russian|arabic|chinese|mandarin|cantonese|japanese|korean|dutch|polish|turkish|vietnamese|ukrainian|indonesian|thai|persian|farsi|tagalog|filipino|romanian|czech|hungarian|greek|swedish|norwegian|danish|finnish|hebrew|dublado|croatian|serbian|bulgarian|zh|zho|chi|cn|pinyin|taiwanese|multi-audio|multi-sub|multi-lang|vost|hdrezka|tugaflix|frembed|wiflix|coflix|kinokrad|wecima)\b/i;

const ENGLISH_FLAG_CODES = new Set(['', 'us', 'gb', 'uk', 'ca', 'au', 'nz', 'ie', 'en', 'usa']);

export function isSuspectHscowCamUrl(url: string): boolean {
  return /img\d*\.hscow\.com\/hls_mps\/[^/]+\/(?:360|480)\//i.test(url);
}

export function isEnglishLanguageTag(lang?: string | null): boolean {
  if (!lang || !lang.trim()) return true;
  const clean = lang.trim().toLowerCase();
  if (NON_ENGLISH_NAME_REGEX.test(clean)) return false;
  if (/^(en|eng|english|original|multi|dual|auto|default|unknown|und|none|n\/a|server|hq|hd|fhd|sd|4k|gs-25)(\b|[-_\s])/i.test(clean)) return true;
  const base = clean.split(/[-_\s]/)[0];
  if (NON_ENGLISH_CODES.has(clean) || NON_ENGLISH_CODES.has(base)) return false;
  return true;
}

export function isValidMediaUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/googlesyndication|doubleclick|googletagmanager/i.test(trimmed)) return false;
  return true;
}

function isEdgeRuntime(): boolean {
  return typeof (globalThis as any).WebSocketPair !== 'undefined';
}

// Browser-like headers for page/API fetches. Bare UA+Referer fetches from
// Cloudflare egress IPs get 403'd by bot checks far more often.
export function apiBrowserHeaders(referer: string, extra: Record<string, string> = {}): Record<string, string> {
  let origin = '';
  try {
    origin = new URL(referer).origin;
  } catch {}
  return {
    'User-Agent': UA,
    Referer: referer,
    ...(origin ? { Origin: origin } : {}),
    Accept: '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
    'Sec-Fetch-Dest': 'empty',
    ...extra,
  };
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

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

let sharedImpitPromise: Promise<((input: string, init?: any) => Promise<Response>) | null> | null = null;

export async function getFastFetcher(): Promise<(input: string, init?: any) => Promise<Response>> {
  if (!isEdgeRuntime()) {
    if (!sharedImpitPromise) {
      sharedImpitPromise = import('impit')
        .then((mod) => {
          const client = new mod.Impit({ browser: 'chrome', ignoreTlsErrors: true, timeout: 9000 });
          return (url: string, init?: any) => client.fetch(url, init) as unknown as Promise<Response>;
        })
        .catch(() => null);
    }
    const impitFetch = await sharedImpitPromise;
    if (impitFetch) return impitFetch;
  }
  return (url: string, init?: any) => fetch(url, init);
}

interface HostGuardEntry {
  cooldownUntil: number;
  consecutiveErrors: number;
  lastStatus: number;
}
const HOST_GUARD = new Map<string, HostGuardEntry>();
const HOST_GUARD_MAX = 400;

function getHostKey(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function recordHostStatus(host: string, status: number, retryAfterHeader?: string | null) {
  if (!host) return;
  const now = Date.now();
  if (status >= 200 && status < 400) {
    HOST_GUARD.delete(host);
    return;
  }
  const prev = HOST_GUARD.get(host) || { cooldownUntil: 0, consecutiveErrors: 0, lastStatus: status };
  const consecutiveErrors = prev.consecutiveErrors + 1;
  let cooldownMs = 0;
  if (status === 429) {
    const parsedRetry = retryAfterHeader ? parseInt(retryAfterHeader, 10) : NaN;
    cooldownMs = Number.isFinite(parsedRetry) && parsedRetry > 0
      ? Math.min(parsedRetry * 1000, 120_000)
      : Math.min(20_000 * consecutiveErrors, 90_000);
  } else if (status === 403 || status === 401) {
    if (consecutiveErrors >= 2) cooldownMs = Math.min(30_000 * (consecutiveErrors - 1), 120_000);
  } else if (status === 404 || status === 410) {
    if (consecutiveErrors >= 3) cooldownMs = Math.min(15_000 * (consecutiveErrors - 2), 60_000);
  } else if (status >= 500 && consecutiveErrors >= 3) {
    cooldownMs = 15_000;
  }
  HOST_GUARD.set(host, {
    cooldownUntil: cooldownMs > 0 ? now + cooldownMs : prev.cooldownUntil,
    consecutiveErrors,
    lastStatus: status,
  });
  if (HOST_GUARD.size > HOST_GUARD_MAX) {
    const oldest = HOST_GUARD.keys().next().value;
    if (oldest) HOST_GUARD.delete(oldest);
  }
}

function buildEffectiveInit(init?: any): any {
  const timeoutSignal = AbortSignal.timeout(7500);
  const signal =
    init?.signal && typeof (AbortSignal as any).any === 'function'
      ? (AbortSignal as any).any([init.signal, timeoutSignal])
      : init?.signal || timeoutSignal;
  return { ...(init || {}), signal };
}

export async function fastFetch(url: string, init?: any): Promise<Response> {
  const host = getHostKey(url);
  if (host) {
    const entry = HOST_GUARD.get(host);
    if (entry && entry.cooldownUntil > Date.now()) {
      // Short-circuit cooled-down hosts cleanly so we don't spam 403/404/429 upstream
      return new Response('', { status: 503, statusText: 'Host cooling down' });
    }
  }
  const effectiveInit = buildEffectiveInit(init);
  const fn = await getFastFetcher();
  try {
    let res = await fn(url, effectiveInit);
    // One clean browser-TLS/native fallback attempt on 403 when impit or native fetch differs
    if (res.status === 403 && !isEdgeRuntime()) {
      try {
        const retry = await fetch(url, buildEffectiveInit(init));
        if (retry.status !== 403) res = retry;
      } catch {}
    }
    recordHostStatus(host, res.status, res.headers?.get?.('retry-after'));
    return res;
  } catch (err) {
    if (!isEdgeRuntime()) {
      try {
        const fallbackRes = await fetch(url, buildEffectiveInit(init));
        recordHostStatus(host, fallbackRes.status, fallbackRes.headers?.get?.('retry-after'));
        return fallbackRes;
      } catch (innerErr) {
        recordHostStatus(host, 504);
        throw innerErr;
      }
    }
    recordHostStatus(host, 504);
    throw err;
  }
}

async function fetchPageScripts(pageUrl: string): Promise<string[]> {
  const get = (u: string) =>
    fastFetch(u, { headers: apiBrowserHeaders(u), signal: AbortSignal.timeout(12000) }).then((r) => {
      if (!r.ok) throw new Error(`${u} ${r.status}`);
      return r.text();
    });
  const html = await get(pageUrl);
  const allSrcs = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]))]
    .map((s) => new URL(s, pageUrl))
    .filter((u) => u.origin === new URL(pageUrl).origin);
  // Edge subrequest budget: key discovery only needs the main bundles.
  const srcs = isEdgeRuntime() ? allSrcs.slice(0, 6) : allSrcs;
  const scripts = await Promise.all(srcs.map((u) => get(u.href).catch(() => '')));
  return [html, ...scripts];
}

function stringLiterals(code: string, body: string): string[] {
  const re = new RegExp(`(["'\`])(${body})\\1`, 'g');
  return [...code.matchAll(re)].map((m) => m[2]);
}

// Rotating API keys baked into player bundles: starts from the last-known
// value, re-scrapes the site JS for candidates when it stops working.
class RotatingKey {
  private current: string;
  private lastRefresh = 0;
  private refreshing: Promise<string[]> | null = null;
  constructor(
    private readonly name: string,
    private readonly fallback: string,
    private readonly discover: () => Promise<string[]>
  ) {
    this.current = fallback;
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
          this.current = k;
          return out;
        } catch {}
      }
      throw err;
    }
  }
  private refresh(): Promise<string[]> {
    if (this.refreshing) return this.refreshing;
    if (Date.now() - this.lastRefresh < 10 * 60 * 1000) return Promise.resolve([]);
    this.lastRefresh = Date.now();
    this.refreshing = this.discover()
      .then((list) => [...new Set(list)])
      .catch(() => [] as string[])
      .finally(() => {
        this.refreshing = null;
      });
    return this.refreshing;
  }
}

// WASM stream-url decryption (VidSrc/AutoEmbed encrypted stream_urls blobs).
const wasmModuleCache = new Map<string, Promise<WebAssembly.Module>>();
export async function decryptWasmUrls(encB64: string, cfg: { wasm_url?: string; w?: string; wasm?: string }): Promise<string[]> {
  // workerd bans dynamic WASM compilation — fail fast instead of burning
  // fetches + timeouts on VidSrc/AutoEmbed encrypted payloads at the edge.
  if (isEdgeRuntime()) throw new Error('WASM decryption unavailable on edge runtime');
  let modPromise = wasmModuleCache.get(cfg.wasm_url || cfg.w || '');
  if (!modPromise) {
    modPromise = (async () => {
      if (cfg.wasm_url) {
        const r = await fetch(cfg.wasm_url, {
          headers: { 'User-Agent': UA },
          signal: AbortSignal.timeout(10000),
        });
        return WebAssembly.compile(await r.arrayBuffer());
      }
      return WebAssembly.compile(toArrayBuffer(base64ToBytes(cfg.wasm || '')));
    })();
    wasmModuleCache.set(cfg.wasm_url || cfg.w || '', modPromise);
    modPromise.catch(() => wasmModuleCache.delete(cfg.wasm_url || cfg.w || ''));
  }
  const mod = await modPromise;
  const inst = await WebAssembly.instantiate(mod, {});
  const ex = inst.exports as unknown as {
    alloc: (n: number) => number;
    decrypt: (ptr: number, len: number) => number;
    memory: WebAssembly.Memory;
  };
  const enc = base64ToBytes(encB64);
  const ptr = ex.alloc(enc.length);
  new Uint8Array(ex.memory.buffer, ptr, enc.length).set(enc);
  const len = ex.decrypt(ptr, enc.length);
  return new TextDecoder()
    .decode(new Uint8Array(ex.memory.buffer, ptr + 12, len))
    .split('\n')
    .filter(Boolean);
}

export function parseTokenResponse(text: string): string {
  const t = String(text || '').trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    try {
      const j = JSON.parse(t);
      return typeof j === 'string' ? j : j?.token || j?.data || j?.string || j?.result || '';
    } catch {}
  }
  return t;
}

type ExtractFn = (
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
) => Promise<MovieStream[]>;

// ---------- VidSrc (vidsrc.sh vs_src protocol) ----------

async function vidsrcExtractRaw(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  try {
    const isTV = type !== 'movie';
    const srcPath = isTV ? `${tmdbId}/${season}/${episode}` : String(tmdbId);
    // Mirror fallback chain (DivineChile/vidsrc-scraper PROVIDERS) with
    // retries + backoff: one instant failure pass (rate-limit 403/429,
    // 5xx, network reset) must NOT end the job in under a second — cycle
    // every mirror repeatedly with growing waits before giving up.
    const MIRRORS = ['https://vidsrc.sh', 'https://vidsrc2.ru', 'https://vidsrc.ir', 'https://vidsrc.me', 'https://vidsrc.to'];
    let src = '';
    for (const base of MIRRORS) {
      try {
        const apiResp = await fastFetch(`${base}/vs_src.php?type=${isTV ? 'tv' : 'movie'}&id=${srcPath}`, {
          headers: apiBrowserHeaders(base + '/', { Accept: 'application/json, text/plain, */*' }),
          signal: AbortSignal.timeout(8000),
        });
        if (!apiResp.ok) continue;
        const srcText = await apiResp.text();
        try {
          src = JSON.parse(srcText)?.src || '';
        } catch {
          src = '';
        }
        if (src) break;
      } catch {}
    }
    if (!src) return [];

    const landHtml = await fastFetch(src, {
      headers: apiBrowserHeaders('https://vidsrc.sh/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }),
      signal: AbortSignal.timeout(15000),
    }).then((r) => r.text());

    const cfgMatch = landHtml.match(/window\.CFG\s*=\s*(\{[^}]+\})/);
    if (!cfgMatch) return [];
    const cfg = JSON.parse(cfgMatch[1]);
    const origin = new URL(src).origin;

    const playerHtml = await fastFetch(origin + cfg.playerUrl, {
      headers: apiBrowserHeaders(origin + '/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }),
      signal: AbortSignal.timeout(15000),
    }).then((r) => r.text());

    const configMatch = playerHtml.match(/window\.CONFIG\s*=\s*(\{.*?\});/s);
    if (!configMatch) return [];
    const config = JSON.parse(configMatch[1]);
    if (config.rateLimited || !config.apiToken) return [];

    const streamApiUrl = isTV
      ? `https://data.vidsrc.sh/api.php?type=tv&tmdb=${tmdbId}&season=${season}&episode=${episode}&stream_urls&api_token=${encodeURIComponent(config.apiToken)}`
      : `https://data.vidsrc.sh/api.php?type=movie&tmdb=${tmdbId}&stream_urls&api_token=${encodeURIComponent(config.apiToken)}`;

    const json = await fastFetch(streamApiUrl, {
      headers: apiBrowserHeaders(origin + '/', { Accept: 'application/json' }),
      signal: AbortSignal.timeout(15000),
    }).then((r) => r.json());

    if (String(json?.status_code) !== '200' || !json.data) return [];

    let urls: string[] = [];
    if (typeof json.data.stream_urls === 'string' && json.vs) {
      urls = await decryptWasmUrls(json.data.stream_urls, json.vs);
    } else if (Array.isArray(json.data.stream_urls)) {
      urls = json.data.stream_urls;
    }
    if (!urls.length) return [];

    const quality = json.data.file_name?.match(/\b(2160|1080|720|480)p\b/)?.[0];
    const hostHeaders = apiBrowserHeaders(origin + '/', { Accept: 'application/json' });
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
        const url = !tk ? u : u.includes('__TOKEN__') ? u.split('__TOKEN__').join(tk) : u + (u.includes('?') ? '&' : '?') + 'token=' + tk;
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

// ---------- AutoEmbed (player.autoembed.me, VidSrc backend front door) ----------

async function autoembedExtractRaw(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  try {
    const PLAYER = 'https://player.autoembed.me';
    const isTV = type !== 'movie';
    const path = isTV ? `/embed/tv/${tmdbId}/${season}/${episode}` : `/embed/movie/${tmdbId}`;
    const srcResp = await fastFetch(`${PLAYER}/embed/va_src.php?path=${encodeURIComponent(path)}`, {
      headers: apiBrowserHeaders(PLAYER + path, { Accept: 'application/json, text/plain, */*' }),
      signal: AbortSignal.timeout(15000),
    });
    if (!srcResp.ok) return [];
    const { src } = (await srcResp.json()) as { src?: string };
    if (!src) return [];

    const origin = new URL(src).origin;
    const hostHeaders = apiBrowserHeaders(origin + '/');
    const page = await fastFetch(src, {
      headers: apiBrowserHeaders(PLAYER + '/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }),
      signal: AbortSignal.timeout(15000),
    }).then((r) => r.text());

    const cfgJson = page.match(/const CONFIG = (\{.*?\});\s*\n/s)?.[1];
    if (!cfgJson) return [];
    const cfg = JSON.parse(cfgJson);
    if (cfg.rateLimited || !cfg.apiToken || !cfg.streamDataApiUrl) return [];

    const q = `tmdb=${tmdbId}&type=${isTV ? 'tv' : 'movie'}${isTV ? `&season=${season}&episode=${episode}` : ''}`;
    const apiUrl = `${cfg.streamDataApiUrl}?${q}&stream_urls&api_token=${encodeURIComponent(cfg.apiToken)}`;
    const j = await fastFetch(apiUrl, {
      headers: { ...hostHeaders, Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    }).then((r) => r.json());

    if (String(j?.status_code) !== '200' || !j.data) return [];
    let urls = j.data.stream_urls;
    const va = j.vp || j.va;
    if (typeof urls === 'string' && va) {
      urls = await decryptWasmUrls(urls, va);
    }
    if (!Array.isArray(urls) || !urls.length) return [];

    const quality = j.data.file_name?.match(/\b(2160|1080|720|480)p\b/)?.[0];
    const tokens = new Map<string, Promise<string>>();
    const tokenFor = (o: string) => {
      if (!tokens.has(o)) {
        tokens.set(
          o,
          fastFetch(`${o}/generate.php?api_token=${encodeURIComponent(cfg.apiToken)}`, {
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
        const url = !tk ? u : u.includes('__TOKEN__') ? u.split('__TOKEN__').join(tk) : u + (u.includes('?') ? '&' : '?') + 'token=' + tk;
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

// ---------- VixSrc (https://github.com/SimoneFelici/vixsrc-scraper protocol) ----------

let cachedImpit: { fetch: (input: string, init?: any) => Promise<Response> } | null | undefined;
async function getVixsrcFetcher(): Promise<(input: string, init?: any) => Promise<Response>> {
  // Optional explicit HTTP/SOCKS proxy override (matches StreamViX VIXSRC_PROXY_URL support)
  try {
    const proxyUrl = typeof process !== 'undefined' ? process.env?.VIXSRC_PROXY_URL || process.env?.PROXY : undefined;
    if (proxyUrl && !isEdgeRuntime()) {
      const undici = await import('undici');
      const dispatcher = new (undici as any).ProxyAgent(proxyUrl);
      return (url: string, init?: any) => (fetch as any)(url, { ...init, dispatcher });
    }
  } catch {}

  // Chrome TLS + HTTP/2 fingerprint impersonation (Node equivalent of scrapling's Fetcher.get)
  if (cachedImpit === undefined && !isEdgeRuntime()) {
    try {
      const mod = await import('impit');
      cachedImpit = new mod.Impit({ browser: 'chrome' }) as any;
    } catch {
      cachedImpit = null;
    }
  }
  if (cachedImpit) {
    return (url: string, init?: any) => cachedImpit!.fetch(url, init);
  }
  return (url: string, init?: any) => fetch(url, init);
}

export async function vixsrcAttempt(
  pathId: string,
  isTV: boolean,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const VIXSRC_BASES = ['https://vixsrc.to', 'https://vixsrc.cc', 'https://vixsrc.xyz'];
  const path = isTV ? `/tv/${pathId}/${season ?? 1}/${episode ?? 1}` : `/movie/${pathId}`;

  const parsePlaylistFromHtml = (html: string, baseOrigin: string): MovieStream[] => {
    try {
      const masterBlock = html.match(/window\.masterPlaylist\s*=\s*\{([\s\S]*?)\};/i)?.[1] || '';
      const token =
        masterBlock.match(/['"]token['"]\s*:\s*['"]([^'"]+)['"]/)?.[1] ||
        html.match(/['"]token['"]\s*:\s*['"]([^'"]+)['"]/)?.[1] ||
        html.match(/token\s*=\s*['"]([^'"]+)['"]/)?.[1];
      const expires =
        masterBlock.match(/['"]expires['"]\s*:\s*['"]([^'"]+)['"]/)?.[1] ||
        html.match(/['"]expires['"]\s*:\s*['"]([^'"]+)['"]/)?.[1] ||
        html.match(/expires\s*=\s*['"]([^'"]+)['"]/)?.[1];
      const asn = masterBlock.match(/['"]asn['"]\s*:\s*['"]([^'"]*)['"]/)?.[1] || '';
      const rawUrl =
        masterBlock.match(/url\s*:\s*['"]([^'"]+)['"]/i)?.[1] ||
        html.match(/masterPlaylist\s*=\s*\{[\s\S]*?url\s*:\s*['"]([^'"]+)['"]/)?.[1] ||
        html.match(/masterPlaylist[\s\S]*?url\s*:\s*['"]([^'"]+)['"]/)?.[1] ||
        html.match(/url\s*:\s*['"](https?:\/\/[^'"]+\.m3u8[^'"]*)['"]/)?.[1] ||
        html.match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/i)?.[0];
      if (!rawUrl) return [];

      const fhd = /window\.canPlayFHD\s*=\s*true/i.test(html) || /1080p|fhd/i.test(html);
      let streamDefs: Array<{ name: string; url: string }> = [];
      const streamsRaw = html.match(/window\.streams\s*=\s*(\[[\s\S]*?\]);/i)?.[1];
      if (streamsRaw) {
        try { streamDefs = JSON.parse(streamsRaw.replace(/\\\//g, '/')); } catch {}
      }
      if (!streamDefs.length) {
        streamDefs = [
          { name: 'Server1', url: `${rawUrl}?cf=1` },
          { name: 'Server2', url: `${rawUrl}?cf=0` },
        ];
      }

      const out: MovieStream[] = [];
      for (let idx = 0; idx < streamDefs.length; idx++) {
        const def = streamDefs[idx];
        let u: URL;
        try { u = new URL(String(def.url || rawUrl).replace(/\\\//g, '/'), baseOrigin); } catch { continue; }
        if (token) u.searchParams.set('token', token);
        if (expires) u.searchParams.set('expires', expires);
        if (asn) u.searchParams.set('asn', asn);
        if (/canPlayFHD\s*=\s*true/i.test(html)) u.searchParams.set('h', '1');
        if (!u.searchParams.has('lang')) u.searchParams.set('lang', 'en');
        const finalUrl = u.toString();
        if (!isValidMediaUrl(finalUrl)) continue;
        const name = String(def.name || `Server${idx + 1}`).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        out.push({
          url: finalUrl,
          type: 'hls',
          quality: fhd ? '1080p' : '720p',
          provider: `vixsrc-${name}`,
          providerName: `VixSrc ${def.name || `Server ${idx + 1}`}`,
          headers: { Referer: baseOrigin + '/', Origin: baseOrigin },
        });
      }
      return out;
    } catch {
      return [];
    }
  };

  try {
    const vixFetch = await getVixsrcFetcher();

    for (const BASE of VIXSRC_BASES) {
      const htmlHeaders = apiBrowserHeaders(BASE + path, {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      });

      // 1. Primary API flow: /api/movie/{id} or /api/tv/{id}/{s}/{ep}
      const apiResp = await vixFetch(`${BASE}/api${path}`, {
        headers: apiBrowserHeaders(BASE + path, { Accept: 'application/json' }),
        signal: AbortSignal.timeout(8000),
      }).catch(() => null);

      if (apiResp?.ok) {
        const text = await apiResp.text().catch(() => '');
        try {
          const data = JSON.parse(text);
          const srcVal = data?.src || data?.url || data?.playlist;
          if (srcVal && typeof srcVal === 'string') {
            const srcUrl = srcVal.startsWith('http') ? srcVal : `${BASE}${srcVal.startsWith('/') ? '' : '/'}${srcVal}`;
            const embedResp = await vixFetch(srcUrl, {
              headers: htmlHeaders,
              signal: AbortSignal.timeout(10000),
            }).catch(() => null);
            if (embedResp?.ok) {
              const parsed = parsePlaylistFromHtml(await embedResp.text().catch(() => ''), BASE);
              if (parsed.length) return parsed;
            }
          }
        } catch {}
      }

      // 2. Direct page fallback: /movie/{id} or /tv/{id}/{s}/{ep}
      const directResp = await vixFetch(`${BASE}${path}`, {
        headers: htmlHeaders,
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      if (directResp?.ok) {
        const parsed = parsePlaylistFromHtml(await directResp.text().catch(() => ''), BASE);
        if (parsed.length) return parsed;
      }
    }

    return [];
  } catch {
    return [];
  }
}

// ---------- VidRock (AES-GCM encrypted list urls, rotating key) ----------

const VIDROCK_KEY = new RotatingKey('vidrock', '', () =>
  fetchPageScripts('https://vidrock.net/movie/550').then((pages) =>
    pages.flatMap((c) => stringLiterals(c, '[0-9a-fA-F]{64}'))
  )
);

async function decryptVidrockUrl(enc: string, hexKey: string): Promise<string> {
  const buf = base64UrlToBytes(enc);
  if (buf.length < 28) throw new Error('ciphertext too short');
  const keyBytes = Uint8Array.from({ length: 32 }, (_, i) => parseInt(hexKey.slice(i * 2, i * 2 + 2), 16));
  const key = await crypto.subtle.importKey('raw', toArrayBuffer(keyBytes), { name: 'AES-GCM' }, false, ['decrypt']);
  const iv = buf.subarray(0, 12);
  const cipher = buf.subarray(12);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, cipher as BufferSource);
  return new TextDecoder().decode(plain);
}

async function vidrockExtractRaw(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  const BASE = 'https://vidrock.net';
  const PLAY_HEADERS = { Referer: BASE + '/', Origin: BASE };
  try {
    const isTV = type !== 'movie';
    const path = isTV ? `tv/${tmdbId}/${season}/${episode}` : `movie/${tmdbId}`;
    const headers = apiBrowserHeaders(`${BASE}/${path}`, { Accept: 'application/json' });
    const resp = await fastFetch(`${BASE}/api/${path}`, { headers, signal: AbortSignal.timeout(10000) });
    if (!resp.ok) return [];
    const data = (await resp.json()) as Record<string, any>;
    const slug = (n: string) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'main';
    const lists = await Promise.all(
      Object.entries(data || {}).map(async ([name, src]): Promise<MovieStream[]> => {
        if (!src?.url || !isEnglishLanguageTag(src.language)) return [];
        let url: string;
        if (isValidMediaUrl(src.url)) {
          url = src.url;
        } else {
          try {
            url = await VIDROCK_KEY.use((k) => decryptVidrockUrl(src.url, k));
          } catch {
            return [];
          }
        }
        if (!isValidMediaUrl(url) || isSuspectHscowCamUrl(url)) return [];
        const providerId = `vidrock-${slug(name)}`;
        const isExplicitEn = /^(en|eng|english)$/i.test(String(src.language || '').trim());
        if (src.type !== 'hls' && !/\.(mp4|mkv|m3u8)(\?|$)/i.test(url)) {
          try {
            const r = await fastFetch(url, { headers, signal: AbortSignal.timeout(8000) });
            if ((r.headers.get('content-type') || '').includes('application/json')) {
              const list = await r.json();
              if (Array.isArray(list) && list[0]?.resolution && list[0]?.url) {
                return list
                  .filter((q: any) => isValidMediaUrl(q?.url) && !isSuspectHscowCamUrl(String(q.url)))
                  .sort((a: any, b: any) => b.resolution - a.resolution)
                  .map((q: any) => ({
                    url: String(q.url).trim(),
                    type: /\.m3u8/i.test(q.url) ? ('hls' as const) : ('file' as const),
                    quality: Number(q.resolution) >= 2160 ? '4K (2160p)' : q.resolution + 'p',
                    provider: providerId,
                    providerName: 'VidRock ' + name,
                    headers: PLAY_HEADERS,
                    englishVerified: isExplicitEn,
                  }));
              }
            }
          } catch {}
        }
        return [
          {
            url: url.trim(),
            type: src.type === 'mp4' ? ('file' as const) : ('hls' as const),
            provider: providerId,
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

// ---------- VidZee (plain urls used directly; cipher payloads skipped) ----------

async function vidzeeExtractRaw(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  const PLAYER = 'https://player.vidzee.wtf';
  const CORE = 'https://core.vidzee.wtf';
  const HEADERS = apiBrowserHeaders(PLAYER + '/', { Accept: 'application/json' });
  try {
    const isTV = type !== 'movie';
    const path = isTV ? `tv/${tmdbId}/${season}/${episode}` : `movie/${tmdbId}`;
    const langs = await fastFetch(`${CORE}/streams/languages/${path}`, {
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
    ];

    const results = await Promise.all(
      servers.map(async (server): Promise<MovieStream | null> => {
        try {
          const r = await fastFetch(`${CORE}/streams/${path}?s=${encodeURIComponent(server.id)}&e=0`, {
            headers: HEADERS,
            signal: AbortSignal.timeout(8000),
          });
          if (!r.ok) return null;
          const data: any = await r.json();
          if (!data?.url || data.c) return null;
          if (!isValidMediaUrl(data.url) || !isEnglishLanguageTag(data.language || data.lang)) return null;
          if (isSuspectHscowCamUrl(String(data.url))) return null;
          const headers =
            data.headers && Object.keys(data.headers).length ? data.headers : { Referer: PLAYER + '/', Origin: PLAYER };
          return {
            url: String(data.url).trim(),
            type: /\.(mp4|mkv|webm)(\?|$)/i.test(data.url) ? ('file' as const) : ('hls' as const),
            provider: `vidzee-${server.id.replace(/[^a-z0-9]/gi, '').toLowerCase()}`,
            providerName: 'VidZee ' + server.label,
            headers,
            englishVerified:
              /english/i.test(server.label) || /^(en|eng|english)$/i.test(String(data.language || data.lang || '').trim()),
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

// ---------- Vidora API family (VidPrime + VidSpark) ----------

async function vidoraExtract(
  base: string,
  providerId: string,
  providerName: string,
  sourceKey: string | undefined,
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  keyOverride?: string
): Promise<MovieStream[]> {
  const isTV = type !== 'movie';
  const path = isTV ? `/v1/tv/${tmdbId}/${season}/${episode}` : `/v1/movie/${tmdbId}`;
  const page = isTV ? `${base}/tv/${tmdbId}/${season}/${episode}` : `${base}/movie/${tmdbId}`;
  const qs = sourceKey ? `?source=${encodeURIComponent(sourceKey)}` : '';
  try {
    const doFetch = () =>
      fastFetch(`${base}/api/vidora${path}${qs}`, {
        headers: apiBrowserHeaders(page, { 'x-player-key': keyOverride || VIDORA_PLAYER_KEY, Accept: 'application/json' }),
        signal: AbortSignal.timeout(8000),
      });
    let r = await doFetch().catch(() => null);
    if (!r) return [];
    if (r.status === 429 || r.status === 503) {
      // Shared CF egress ranges get throttled — one delayed retry.
      r.body?.cancel().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 800));
      r = await doFetch().catch(() => null);
      if (!r) return [];
    }
    if (!r.ok) return [];
    const data = await r.json().catch(() => null);
    if (!data?.result) return [];
    const rawList: string[] = [];
    if (Array.isArray(data.sources)) {
      for (const s of data.sources) if (s?.url) rawList.push(String(s.url));
    }
    if (data.source?.url) rawList.push(String(data.source.url));
    if (typeof data.url === 'string') rawList.push(data.url);
    return rawList
      .filter((u) => isValidMediaUrl(u) && !/dash-mpd|\.mpd(\?|$)/i.test(u) && !isSuspectHscowCamUrl(u))
      .map((url) => ({
        url: url.trim(),
        type: /\.(mp4|mkv|webm)(\?|$)/i.test(url) ? ('file' as const) : ('hls' as const),
        provider: providerId,
        providerName,
        headers: { Referer: base + '/', Origin: base },
      }));
  } catch {
    return [];
  }
}

const VIDSPARK_KEY = new RotatingKey('vidspark', '3a67e8866ae1d2bb9e81fe7f73315a86eb3bdf5e3e755c7554c8be6910aa6b13', () =>
  fetchPageScripts('https://vidspark.to/movie/550').then((pages) =>
    pages.flatMap((c) => stringLiterals(c, '[0-9a-fA-F]{64}'))
  )
);

async function vidprimeExtractRaw(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  // Ordered with Zenith/Prime/Atlas/Titan first; query in polite batches of 3
  // and stop as soon as we have working non-403 streams instead of bursting 8 at once.
  const SERVERS: Array<[string, string]> = [
    ['vjej', 'Zenith'],
    ['p9fx', 'Prime'],
    ['c7hw', 'Atlas'],
    ['h5kq', 'Titan'],
    ['w7dn', 'Orion'],
    ['b4tz', 'Nova'],
    ['d2lx', 'Lyra'],
    ['x9pv', 'Helix'],
  ];
  const found: MovieStream[] = [];
  const seenUrls = new Set<string>();
  for (let i = 0; i < SERVERS.length; i += 3) {
    const batch = SERVERS.slice(i, i + 3);
    const res = await Promise.all(
      batch.map(([key, label]) =>
        vidoraExtract('https://vidprime.top', `vidprime-${key}`, `VidPrime ${label}`, key, type, tmdbId, season, episode)
      )
    );
    for (const s of res.flat()) {
      try {
        if (/(^|\.)lostareyou\.lol$/i.test(new URL(s.url).hostname)) continue;
      } catch {}
      if (seenUrls.has(s.url)) continue;
      seenUrls.add(s.url);
      found.push(s);
    }
    if (found.length >= 2) break;
  }
  return found;
}

async function vidsparkExtractRaw(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  const BASE = 'https://vidspark.to';
  const isTV = type !== 'movie';
  const path = isTV ? `/tv/${tmdbId}/${season}/${episode}` : `/movie/${tmdbId}`;
  try {
    const resp = await VIDSPARK_KEY.use(async (key) => {
      const r = await fastFetch(`${BASE}/api/vidora/v1${path}`, {
        headers: apiBrowserHeaders(BASE + path, { 'x-player-key': key, Accept: 'application/json' }),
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
        type: String(s.url).includes('.m3u8') ? ('hls' as const) : ('file' as const),
        provider: 'vidspark',
        providerName: 'VidSpark',
        headers: { Referer: BASE + '/', Origin: BASE },
      }));
  } catch {
    return [];
  }
}

// ---------- 2Embed (2embed.cc page -> vidsrc.buzz backend protocol) ----------

async function twoembedAttempt(pathId: string, isTV: boolean, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  const BASE = 'https://vidsrc.buzz';
  const API = BASE + '/pl/api.php';
  // Polite minting: check existing raced candidates first, then mint at most 6 in pairs,
  // stopping as soon as 3 live streams are verified.
  const MAX_MINTS = 6;
  const browserHeaders = {
    'User-Agent': UA,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Fetch-Dest': 'iframe',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'cross-site',
    'Upgrade-Insecure-Requests': '1',
  };
  const getJson = async (url: string) => {
    try {
      const r = await fastFetch(url, {
        headers: apiBrowserHeaders(BASE + '/', { Accept: 'application/json, text/plain, */*' }),
        signal: AbortSignal.timeout(6000),
      });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  };
  try {
    const path = isTV ? `/embed/tv/${pathId}/${season}/${episode}` : `/embed/movie/${pathId}`;
    let embedUrl = BASE + path;
    try {
      const ccHtml = await fastFetch(`https://www.2embed.cc${path}`, {
        headers: { ...browserHeaders, Referer: 'https://www.2embed.cc/' },
        signal: AbortSignal.timeout(5500),
      }).then((r) => r.text());
      const buzzUrl = ccHtml.match(/https:\/\/vidsrc\.buzz\/embed\/[^"'\s]+/)?.[0];
      if (buzzUrl) embedUrl = buzzUrl;
    } catch {}
    const resp = await fastFetch(embedUrl, {
      headers: { ...browserHeaders, Referer: 'https://www.2embed.cc/' },
      signal: AbortSignal.timeout(6500),
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    // Balanced-brace extract of `var Q = {...}` (nested braces truncate a regex).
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
    const servers: Array<{ name: string; ref: string; lang?: string | null; flag?: string | null }> = q.ssr?.servers || [];
    if (!q.t || !servers.length) return [];

    const englishOnlyServers = servers.filter((s) => {
      const nameStr = String(s.name || '');
      const langStr = String(s.lang || '');
      const flagStr = String(s.flag || '').trim().toLowerCase();
      if (!isEnglishLanguageTag(nameStr) || !isEnglishLanguageTag(langStr)) return false;
      if (flagStr && !ENGLISH_FLAG_CODES.has(flagStr)) return false;
      return true;
    });
    const ordered = [
      ...englishOnlyServers.filter((s) => /\benglish\b/i.test(`${s.name} ${s.lang || ''}`) && !/XPM/i.test(s.name)),
      ...englishOnlyServers.filter((s) => !/\benglish\b/i.test(`${s.name} ${s.lang || ''}`) && !/XPM/i.test(s.name)),
      ...englishOnlyServers.filter((s) => /XPM/i.test(s.name)),
    ];
    if (!ordered.length) return [];

    const firstRefs = ordered.slice(0, 6).map((s) => s.ref).join(',');
    const raceData = await getJson(`${API}?a=race&refs=${encodeURIComponent(firstRefs)}`);
    const cands = ((raceData?.cands || []) as Array<{ ref: string; url: string; type?: string }>);

    const refToServer = new Map(ordered.map((s) => [s.ref, s]));
    const seen = new Set<string>();
    const results: MovieStream[] = [];
    const validateAndPush = async (c: { ref: string; url: string; type?: string }): Promise<boolean> => {
      let url = '';
      try { url = new URL(c.url, BASE + '/').href; } catch { return false; }
      if (!isValidMediaUrl(url) || isSuspectHscowCamUrl(url) || seen.has(url)) return false;
      if (!isEdgeRuntime()) {
        try {
          const r = await fastFetch(url, {
            headers: { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE },
            signal: AbortSignal.timeout(4500),
          });
          const body = r.ok ? await r.text() : '';
          if (!r.ok || !body.trimStart().startsWith('#EXTM3U')) return false;
        } catch {
          return false;
        }
      }
      seen.add(url);
      const srv = refToServer.get(c.ref);
      const serverName = srv?.name || '';
      const slugName = serverName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'main';
      const englishVerified = /\benglish\b/i.test(`${serverName} ${srv?.lang || ''}`);
      results.push({
        url,
        type: c.type === 'mp4' ? 'file' : 'hls',
        provider: `twoembed-${slugName}`,
        providerName: serverName ? `2Embed ${serverName}` : englishVerified ? '2Embed English' : '2Embed',
        headers: { Referer: BASE + '/', Origin: BASE },
        englishVerified,
      });
      return true;
    };

    for (const c of cands.filter((x) => refToServer.has(x.ref)).slice(0, 4)) {
      await validateAndPush(c);
      if (results.length >= 3) return results;
    }

    const have = new Set(cands.map((c) => c.ref));
    const missing = ordered.filter((s) => !have.has(s.ref) && !/XPM/i.test(s.name)).slice(0, MAX_MINTS);
    for (let i = 0; i < missing.length && results.length < 3; i += 2) {
      const pair = missing.slice(i, i + 2);
      const minted = await Promise.all(
        pair.map(async (s) => {
          const d = await getJson(`${API}?a=play&ref=${encodeURIComponent(s.ref)}&t=${encodeURIComponent(q.t)}`);
          return d?.url ? { ref: s.ref, url: String(d.url), type: d.type ? String(d.type) : undefined } : null;
        })
      );
      for (const item of minted) {
        if (item && results.length < 3) await validateAndPush(item);
      }
    }
    return results;
  } catch {
    return [];
  }
}

// ---------- XPass (English proxy HLS) ----------

async function xpassExtractRaw(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  const BASE = 'https://play.xpass.top';
  const epPath = type === 'tv'
    ? `/tv/${tmdbId}/${Math.max(1, Number(season) || 1)}/${Math.max(1, Number(episode) || 1)}/0/playlist.json`
    : `/mov/${tmdbId}/0/0/0/playlist.json`;
  try {
    const r = await fastFetch(`${BASE}${epPath}`, {
      headers: apiBrowserHeaders(`${BASE}/`, { Accept: 'application/json' }),
      signal: AbortSignal.timeout(7000),
    });
    if (!r.ok) return [];
    const j: any = await r.json().catch(() => null);
    const list = Array.isArray(j?.playlist) ? j.playlist : [];
    const out: MovieStream[] = [];
    for (const entry of list) {
      for (const src of Array.isArray(entry?.sources) ? entry.sources : []) {
        const u = String(src?.file || '').trim();
        if (!isValidMediaUrl(u) || isSuspectHscowCamUrl(u)) continue;
        out.push({
          url: u,
          type: /\.mp4(\?|$)/i.test(u) ? 'file' : 'hls',
          provider: 'xpass',
          providerName: 'XPass English',
          englishVerified: true,
          headers: { Referer: BASE + '/', Origin: BASE },
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

// ---------- Direct iframe/embed providers ----------
// These return player-page URLs (not extracted HLS/MP4 files). The caller's
// existing embed scraper/player should consume MovieStream.type === 'embed'.
// Every endpoint below follows the provider's published movie/TV URL format.

type EmbedUrlBuilder = (
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
) => string | null;

function embedEpisodeParts(
  season?: number | string,
  episode?: number | string
): { season: string; episode: string } | null {
  const s = Number(season);
  const e = Number(episode);
  if (!Number.isInteger(s) || s < 0 || !Number.isInteger(e) || e < 1) return null;
  return { season: String(s), episode: String(e) };
}

function standardEmbedUrl(
  base: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  route = '/embed'
): string | null {
  const id = encodeURIComponent(tmdbId);
  if (type === 'movie') return `${base}${route}/movie/${id}`;
  const ep = embedEpisodeParts(season, episode);
  return ep ? `${base}${route}/tv/${id}/${ep.season}/${ep.episode}` : null;
}

function makeEmbedProvider(id: string, name: string, buildUrl: EmbedUrlBuilder): ProviderTask {
  return {
    id,
    name,
    timeout: 15000,
    extract: async (
      type: 'movie' | 'tv',
      tmdbId: string,
      season?: number | string,
      episode?: number | string
    ): Promise<MovieStream[]> => {
      const cleanId = String(tmdbId || '').trim();
      if (!cleanId) return [];

      try {
        const url = buildUrl(type, cleanId, season, episode);
        if (!isValidMediaUrl(url)) return [];
        const origin = new URL(url).origin;
        // The project already has an iframe/embed scraper. Preserve the full
        // iframe URL here rather than trying to turn it into an HLS/MP4 URL.
        const stream = {
          url,
          type: 'embed',
          provider: id,
          providerName: name,
          headers: { Referer: origin + '/', Origin: origin },
        } as unknown as MovieStream;
        return [stream];
      } catch {
        return [];
      }
    },
  };
}

const EMBED_PROVIDER_TASKS: ProviderTask[] = [
  makeEmbedProvider('cinesrc-embed', 'CineSRC Embed', (type, id, season, episode) => {
    const movieId = encodeURIComponent(id);
    if (type === 'movie') return `https://cinesrc.st/embed/movie/${movieId}`;
    const ep = embedEpisodeParts(season, episode);
    return ep ? `https://cinesrc.st/embed/tv/${movieId}?s=${ep.season}&e=${ep.episode}` : null;
  }),

  // VidSrc currently lists .sh, .ir and .ru mirrors; .me is retained as a
  // legacy mirror. .mov, .fyi and .link publish the same documented URL shape.
  ...[
    ['vidsrc-sh-embed', 'VidSrc .sh Embed', 'https://vidsrc.sh'],
    ['vidsrc2-ru-embed', 'VidSrc 2.ru Embed', 'https://vidsrc2.ru'],
    ['vidsrc-ir-embed', 'VidSrc .ir Embed', 'https://vidsrc.ir'],
    ['vidsrc-mov-embed', 'VidSrc .mov Embed', 'https://vidsrc.mov'],
    ['vidsrc-fyi-embed', 'VidSrc .fyi Embed', 'https://vidsrc.fyi'],
    ['vidsrc-link-embed', 'VidSrc .link Embed', 'https://vidsrc.link'],
  ].map(([id, name, base]) =>
    makeEmbedProvider(id, name, (type, tmdbId, season, episode) =>
      standardEmbedUrl(base, type, tmdbId, season, episode)
    )
  ),

  makeEmbedProvider('autoembed-me-embed', 'AutoEmbed.me', (type, id, season, episode) => {
    const encodedId = encodeURIComponent(id);
    if (type === 'movie') return `https://autoembed.me/movie/tmdb/${encodedId}`;
    const ep = embedEpisodeParts(season, episode);
    return ep ? `https://autoembed.me/tv/tmdb/${encodedId}-${ep.season}-${ep.episode}` : null;
  }),

  makeEmbedProvider('vidzee-iframe', 'VidZee Iframe', (type, id, season, episode) =>
    standardEmbedUrl('https://player.vidzee.wtf', type, id, season, episode)
  ),
  makeEmbedProvider('vidzee-v2-iframe', 'VidZee V2 Iframe', (type, id, season, episode) =>
    standardEmbedUrl('https://player.vidzee.wtf', type, id, season, episode, '/v2/embed')
  ),
  makeEmbedProvider('embedmaster-iframe', 'EmbedMaster', (type, id, season, episode) =>
    standardEmbedUrl('https://embedmaster.link', type, id, season, episode, '')
  ),
  makeEmbedProvider('bingeapi-iframe', 'BingeAPI', (type, id, season, episode) =>
    standardEmbedUrl('https://bingeapi.st', type, id, season, episode)
  ),
  makeEmbedProvider('embedwave-iframe', 'EmbedWave', (type, id, season, episode) =>
    standardEmbedUrl('https://embedwave.cc', type, id, season, episode)
  ),
  makeEmbedProvider('vidphantom-iframe', 'VidPhantom', (type, id, season, episode) =>
    standardEmbedUrl('https://vidphantom.com', type, id, season, episode, '')
  ),
  makeEmbedProvider('vidcore-iframe', 'VidCore', (type, id, season, episode) =>
    standardEmbedUrl('https://vidcore.org', type, id, season, episode)
  ),
  makeEmbedProvider('hnvid-iframe', 'HNVID', (type, id, season, episode) =>
    standardEmbedUrl('https://hnvid.cc', type, id, season, episode)
  ),

  ...[
    ['rivestream-pro-iframe', 'RiveStream.pro', 'https://rivestream.pro'],
    ['rivestream-watch-iframe', 'RiveStream Watch', 'https://watch.rivestream.app'],
    ['rivestream-app-iframe', 'RiveStream App', 'https://www.rivestream.app'],
  ].map(([id, name, base]) =>
    makeEmbedProvider(id, name, (type, tmdbId, season, episode) => {
      const params = new URLSearchParams({ type, id: tmdbId });
      if (type === 'tv') {
        const ep = embedEpisodeParts(season, episode);
        if (!ep) return null;
        params.set('season', ep.season);
        params.set('episode', ep.episode);
      }
      return `${base}/embed?${params.toString()}`;
    })
  ),

  makeEmbedProvider('playapi-iframe', 'PlayAPI', (type, id, season, episode) =>
    standardEmbedUrl('https://playapi.cyou', type, id, season, episode)
  ),
  makeEmbedProvider('nhdapi-iframe', 'NHDAPI', (type, id, season, episode) =>
    standardEmbedUrl('https://nhdapi.st', type, id, season, episode)
  ),
  makeEmbedProvider('screenscape-iframe', 'ScreenScape', (type, id, season, episode) => {
    const params = new URLSearchParams({ tmdb: id, type });
    if (type === 'tv') {
      const ep = embedEpisodeParts(season, episode);
      if (!ep) return null;
      params.set('s', ep.season);
      params.set('e', ep.episode);
    }
    return `https://flix.screenscape.me/embed?${params.toString()}`;
  }),
  makeEmbedProvider('vidlink-iframe', 'VidLink', (type, id, season, episode) =>
    standardEmbedUrl('https://vidlink.pro', type, id, season, episode, '')
  ),
  makeEmbedProvider('vsembed-path-iframe', 'VSEmbed Path Embed', (type, id, season, episode) =>
    standardEmbedUrl('https://vsembed.su', type, id, season, episode)
  ),
  makeEmbedProvider('vsembed-query-iframe', 'VSEmbed Query Embed', (type, id, season, episode) => {
    const params = new URLSearchParams({ tmdb: id });
    if (type === 'tv') {
      const ep = embedEpisodeParts(season, episode);
      if (!ep) return null;
      params.set('season', ep.season);
      params.set('episode', ep.episode);
      return `https://vsembed.su/embed/tv?${params.toString()}`;
    }
    return `https://vsembed.su/embed/movie?${params.toString()}`;
  }),
  makeEmbedProvider('vidapi-iframe', 'VidApi', (type, id, season, episode) =>
    standardEmbedUrl('https://vidapi.qzz.io', type, id, season, episode, '')
  ),
  makeEmbedProvider('vidora-ac-iframe', 'Vidora.ac', (type, id, season, episode) =>
    standardEmbedUrl('https://vidora.ac', type, id, season, episode, '')
  ),
  makeEmbedProvider('cinezo-iframe', 'Cinezo', (type, id, season, episode) =>
    standardEmbedUrl('https://player.cinezo.live', type, id, season, episode)
  ),
  makeEmbedProvider('embed-api-stream-iframe', 'Embed API Stream', (type, id, season, episode) =>
    standardEmbedUrl('https://watch.embed-api.stream', type, id, season, episode)
  ),
  makeEmbedProvider('twoembed-iframe', '2Embed Iframe', (type, id, season, episode) =>
    standardEmbedUrl('https://www.2embed.cc', type, id, season, episode)
  ),
];

// Safety check: this list is intentionally exactly 30 entries.
if (EMBED_PROVIDER_TASKS.length !== 30) {
  throw new Error(`Expected 30 iframe providers, received ${EMBED_PROVIDER_TASKS.length}`);
}

// Movies: VidSrc (isg32/vidsrc flow: vs_src.php -> landing CFG -> player
// CONFIG -> stream API -> WASM decrypt -> source URLs via our proxy) plus
// the other own extractors. VidLink (4texas4/movie-scraper protocol:
// fu.wasm getAdv token -> vidlink.pro/api/b/...) registers lazily in the
// engine (see x8rrMoviesEngine) because it needs node:vm + Go-WASM.
export const OWN_PROVIDERS: ProviderTask[] = [
  { id: 'vidsrc', name: 'VidSrc', timeout: 100000, extract: vidsrcExtractRaw },
  { id: 'autoembed', name: 'AutoEmbed', timeout: 100000, extract: autoembedExtractRaw },
  { id: 'vixsrc', name: 'VixSrc', timeout: 100000, extract: (type, tmdbId, season, episode) => vixsrcAttempt(tmdbId, type !== 'movie', season, episode) },
  { id: 'vixsrc-fhd', name: 'VixSrc 1080p FHD', timeout: 100000, extract: (type, tmdbId, season, episode) => vixsrcAttempt(tmdbId, type !== 'movie', season, episode) },
  { id: 'vixsrc-server1', name: 'VixSrc Server 1 (CF)', timeout: 100000, extract: async (type, tmdbId, season, episode) => (await vixsrcAttempt(tmdbId, type !== 'movie', season, episode)).filter((s) => /server1|vixsrc$/i.test(s.provider)) },
  { id: 'vixsrc-server2', name: 'VixSrc Server 2 (Direct)', timeout: 100000, extract: async (type, tmdbId, season, episode) => (await vixsrcAttempt(tmdbId, type !== 'movie', season, episode)).filter((s) => /server2/i.test(s.provider)) },
  { id: 'vidrock', name: 'VidRock (4K/HD)', timeout: 100000, extract: vidrockExtractRaw },
  {
    id: 'vidrock-astra',
    name: 'VidRock Astra (4K/1080p)',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidrockExtractRaw(type, tmdbId, season, episode);
      const matched = res.filter((s) => /astra/i.test(s.provider || '') || /astra/i.test(s.providerName || ''));
      return matched.length ? matched : res;
    },
  },
  {
    id: 'vidrock-nova',
    name: 'VidRock Nova HD',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidrockExtractRaw(type, tmdbId, season, episode);
      const matched = res.filter((s) => /nova/i.test(s.provider || '') || /nova/i.test(s.providerName || ''));
      return matched.length ? matched : res;
    },
  },
  {
    id: 'vidrock-atlas',
    name: 'VidRock Atlas Fast',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidrockExtractRaw(type, tmdbId, season, episode);
      const matched = res.filter((s) => /atlas/i.test(s.provider || '') || /atlas/i.test(s.providerName || ''));
      return matched.length ? matched : res;
    },
  },
  {
    id: 'vidrock-titan',
    name: 'VidRock Titan 1080p',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidrockExtractRaw(type, tmdbId, season, episode);
      const matched = res.filter((s) => /titan/i.test(s.provider || '') || /titan/i.test(s.providerName || ''));
      return matched.length ? matched : res;
    },
  },
  {
    id: 'vidrock-orion',
    name: 'VidRock Orion HD',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidrockExtractRaw(type, tmdbId, season, episode);
      const matched = res.filter((s) => /orion/i.test(s.provider || '') || /orion/i.test(s.providerName || ''));
      return matched.length ? matched : res;
    },
  },
  { id: 'vidzee', name: 'VidZee English', timeout: 100000, extract: vidzeeExtractRaw },
  {
    id: 'vidzee-v6english',
    name: 'VidZee English Direct',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidzeeExtractRaw(type, tmdbId, season, episode);
      const en = res.filter((s) => s.englishVerified || /english/i.test(s.providerName || ''));
      return en.length ? en : res;
    },
  },
  {
    id: 'vidzee-acme',
    name: 'VidZee Acme HD',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidzeeExtractRaw(type, tmdbId, season, episode);
      const acme = res.filter((s) => /acme/i.test(s.providerName || ''));
      return acme.length ? acme : res;
    },
  },
  { id: 'vidprime', name: 'VidPrime', timeout: 100000, extract: vidprimeExtractRaw },
  {
    id: 'vidprime-zenith',
    name: 'VidPrime Zenith HD',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidprimeExtractRaw(type, tmdbId, season, episode);
      const z = res.filter((s) => /zenith/i.test(s.providerName || ''));
      return z.length ? z : res;
    },
  },
  {
    id: 'vidprime-prime',
    name: 'VidPrime Prime HD',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidprimeExtractRaw(type, tmdbId, season, episode);
      const p = res.filter((s) => /prime/i.test(s.providerName || ''));
      return p.length ? p : res;
    },
  },
  {
    id: 'vidprime-atlas',
    name: 'VidPrime Atlas 4K',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidprimeExtractRaw(type, tmdbId, season, episode);
      const a = res.filter((s) => /atlas/i.test(s.providerName || ''));
      return a.length ? a : res;
    },
  },
  {
    id: 'vidprime-titan',
    name: 'VidPrime Titan HD',
    timeout: 100000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidprimeExtractRaw(type, tmdbId, season, episode);
      const t = res.filter((s) => /titan/i.test(s.providerName || ''));
      return t.length ? t : res;
    },
  },
  { id: 'vidspark', name: 'VidSpark', timeout: 100000, extract: vidsparkExtractRaw },
  { id: 'xpass', name: 'XPass English', timeout: 100000, extract: xpassExtractRaw },
  { id: 'twoembed', name: '2Embed English', timeout: 100000, extract: (type, tmdbId, season, episode) => twoembedAttempt(tmdbId, type !== 'movie', season, episode) },
  ...EMBED_PROVIDER_TASKS,
];

export { vidsrcExtractRaw, autoembedExtractRaw, vidrockExtractRaw, vidzeeExtractRaw, vidprimeExtractRaw, twoembedAttempt, xpassExtractRaw, EMBED_PROVIDER_TASKS };
