// Own extractor implementations (no upstream x8rr/movies code).
// Providers: VidSrc (+AutoEmbed fallback), VixSrc, VidRock, VidZee,
// VidPrime, VidSpark, 2Embed — each implemented from its live API
// protocol as probed/verified against the real endpoints.

import type { MovieStream, ProviderTask } from './x8rrMoviesEngine';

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
  /\b(hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|urdu|gujarati|bhojpuri|spanish|español|espanol|castellano|latino|french|français|francais|vf|vostfr|german|deutsch|italian|italiano|portuguese|português|portugues|brazilian|russian|arabic|chinese|mandarin|cantonese|japanese|korean|dutch|polish|turkish|vietnamese|ukrainian|indonesian|thai|persian|farsi|tagalog|filipino|romanian|czech|hungarian|greek|swedish|norwegian|danish|finnish|hebrew|dublado|croatian|serbian|bulgarian|zh|zho|chi|cn|pinyin|taiwanese|multi-audio|multi-sub|vost)\b/i;

function isEnglishLanguageTag(lang?: string | null): boolean {
  if (!lang || !lang.trim()) return true;
  const clean = lang.trim().toLowerCase();
  if (NON_ENGLISH_NAME_REGEX.test(clean)) return false;
  if (/^(en|eng|english|original|multi|dual|auto|default|unknown|und|none|n\/a|server|hq|hd|fhd|sd|4k|gs-25)(\b|[-_\s])/i.test(clean)) return true;
  const base = clean.split(/[-_\s]/)[0];
  if (NON_ENGLISH_CODES.has(clean) || NON_ENGLISH_CODES.has(base)) return false;
  return true;
}

function isValidMediaUrl(raw: unknown): raw is string {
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
function apiBrowserHeaders(referer: string, extra: Record<string, string> = {}): Record<string, string> {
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

async function fetchPageScripts(pageUrl: string): Promise<string[]> {
  const get = (u: string) =>
    fetch(u, { headers: apiBrowserHeaders(u), signal: AbortSignal.timeout(70000) }).then((r) => {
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
async function decryptWasmUrls(encB64: string, cfg: { wasm_url?: string; w?: string; wasm?: string }): Promise<string[]> {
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

function parseTokenResponse(text: string): string {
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
    const ROUND_BACKOFF_MS = [3000, 8000, 15000, 25000];
    let src = '';
    outer: for (let round = 0; round <= ROUND_BACKOFF_MS.length; round++) {
      for (const base of MIRRORS) {
        try {
          const apiResp = await fetch(`${base}/vs_src.php?type=${isTV ? 'tv' : 'movie'}&id=${srcPath}`, {
            headers: apiBrowserHeaders(base + '/', { Accept: 'application/json, text/plain, */*' }),
            signal: AbortSignal.timeout(70000),
          });
          if (!apiResp.ok) continue;
          const srcText = await apiResp.text();
          try {
            src = JSON.parse(srcText)?.src || '';
          } catch {
            src = '';
          }
          if (src) break outer;
        } catch {}
      }
      if (round < ROUND_BACKOFF_MS.length) {
        await new Promise((res) => setTimeout(res, ROUND_BACKOFF_MS[round]));
      }
    }
    if (!src) return [];

    const landHtml = await fetch(src, {
      headers: apiBrowserHeaders('https://vidsrc.sh/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }),
      signal: AbortSignal.timeout(70000),
    }).then((r) => r.text());

    const cfgMatch = landHtml.match(/window\.CFG\s*=\s*(\{[^}]+\})/);
    if (!cfgMatch) return [];
    const cfg = JSON.parse(cfgMatch[1]);
    const origin = new URL(src).origin;

    const playerHtml = await fetch(origin + cfg.playerUrl, {
      headers: apiBrowserHeaders(origin + '/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }),
      signal: AbortSignal.timeout(70000),
    }).then((r) => r.text());

    const configMatch = playerHtml.match(/window\.CONFIG\s*=\s*(\{.*?\});/s);
    if (!configMatch) return [];
    const config = JSON.parse(configMatch[1]);
    if (config.rateLimited || !config.apiToken) return [];

    const streamApiUrl = isTV
      ? `https://data.vidsrc.sh/api.php?type=tv&tmdb=${tmdbId}&season=${season}&episode=${episode}&stream_urls&api_token=${encodeURIComponent(config.apiToken)}`
      : `https://data.vidsrc.sh/api.php?type=movie&tmdb=${tmdbId}&stream_urls&api_token=${encodeURIComponent(config.apiToken)}`;

    const json = await fetch(streamApiUrl, {
      headers: apiBrowserHeaders(origin + '/', { Accept: 'application/json' }),
      signal: AbortSignal.timeout(70000),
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
    const srcResp = await fetch(`${PLAYER}/embed/va_src.php?path=${encodeURIComponent(path)}`, {
      headers: apiBrowserHeaders(PLAYER + path, { Accept: 'application/json, text/plain, */*' }),
      signal: AbortSignal.timeout(70000),
    });
    if (!srcResp.ok) return [];
    const { src } = (await srcResp.json()) as { src?: string };
    if (!src) return [];

    const origin = new URL(src).origin;
    const hostHeaders = apiBrowserHeaders(origin + '/');
    const page = await fetch(src, {
      headers: apiBrowserHeaders(PLAYER + '/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }),
      signal: AbortSignal.timeout(70000),
    }).then((r) => r.text());

    const cfgJson = page.match(/const CONFIG = (\{.*?\});\s*\n/s)?.[1];
    if (!cfgJson) return [];
    const cfg = JSON.parse(cfgJson);
    if (cfg.rateLimited || !cfg.apiToken || !cfg.streamDataApiUrl) return [];

    const q = `tmdb=${tmdbId}&type=${isTV ? 'tv' : 'movie'}${isTV ? `&season=${season}&episode=${episode}` : ''}`;
    const apiUrl = `${cfg.streamDataApiUrl}?${q}&stream_urls&api_token=${encodeURIComponent(cfg.apiToken)}`;
    const j = await fetch(apiUrl, {
      headers: { ...hostHeaders, Accept: 'application/json' },
      signal: AbortSignal.timeout(70000),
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

// ---------- VixSrc (vixsrc.to; called with an already-resolved path id) ----------

export async function vixsrcAttempt(pathId: string, isTV: boolean, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  const BASE = 'https://vixsrc.to';
  try {
    const path = isTV ? `/tv/${pathId}/${season}/${episode}` : `/movie/${pathId}`;
    const api = await fetch(BASE + '/api' + path, {
      headers: apiBrowserHeaders(BASE + path, { Accept: 'application/json' }),
      signal: AbortSignal.timeout(7000),
    });
    if (!api.ok) return [];
    const { src } = (await api.json()) as { src?: string };
    if (!src) return [];
    const embed = await fetch(src.startsWith('http') ? src : BASE + src, {
      headers: apiBrowserHeaders(BASE + path, { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }),
      signal: AbortSignal.timeout(7000),
    });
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
    const resp = await fetch(`${BASE}/api/${path}`, { headers, signal: AbortSignal.timeout(10000) });
    if (!resp.ok) return [];
    const data = (await resp.json()) as Record<string, any>;
    const slug = (n: string) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'main';
    const lists = await Promise.all(
      Object.entries(data || {}).map(async ([name, src]): Promise<MovieStream[]> => {
        if (!src?.url || !isEnglishLanguageTag(src.language)) return [];
        let url: string;
        if (isValidMediaUrl(src.url)) {
          // Some egress routes (e.g. Cloudflare IPs) are served plaintext
          // sources instead of the encrypted list — use them directly
          // instead of dropping them via a failed decrypt.
          url = src.url;
        } else {
          try {
            url = await VIDROCK_KEY.use((k) => decryptVidrockUrl(src.url, k));
          } catch {
            return [];
          }
        }
        if (!isValidMediaUrl(url)) return [];
        const providerId = `vidrock-${slug(name)}`;
        const isExplicitEn = /^(en|eng|english)$/i.test(String(src.language || '').trim());
        if (src.type !== 'hls' && !/\.(mp4|mkv|m3u8)(\?|$)/i.test(url)) {
          try {
            const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
            if ((r.headers.get('content-type') || '').includes('application/json')) {
              const list = await r.json();
              if (Array.isArray(list) && list[0]?.resolution && list[0]?.url) {
                return list
                  .filter((q: any) => isValidMediaUrl(q?.url))
                  .sort((a: any, b: any) => b.resolution - a.resolution)
                  .map((q: any) => ({
                    url: String(q.url).trim(),
                    type: /\.m3u8/i.test(q.url) ? ('hls' as const) : ('file' as const),
                    quality: q.resolution + 'p',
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
    const langs = await fetch(`${CORE}/streams/languages/${path}`, {
      headers: HEADERS,
      // Languages only adds optional v4 servers; never let it stall the
      // job (core answers in ~1s when healthy).
      signal: AbortSignal.timeout(6000),
    })
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: any) => (Array.isArray(d?.languages) ? (d.languages as string[]) : []))
      .catch(() => [] as string[]);

    const englishLangs = langs.filter((l) => /^(en|eng|english)$/i.test(String(l).trim()));
    const servers = [
      { id: 'v6:English', label: 'English' },
      ...englishLangs.map((l) => ({ id: 'v4:' + l, label: 'Acme ' + l })),
      // NOTE: no 'peak' server — its CDN serves PNG-image decoy segments
      // behind valid playlists (verified byte-level); unplayable everywhere.
      { id: 'dcloud', label: 'Dcloud' },
      { id: 'tik', label: 'TCloud' },
    ];

    const results = await Promise.all(
      servers.map(async (server): Promise<MovieStream | null> => {
        try {
          // e=0 selects the plaintext payload (current player protocol);
          // without it some servers answer cipher blobs we cannot decrypt.
          const r = await fetch(`${CORE}/streams/${path}?s=${encodeURIComponent(server.id)}&e=0`, {
            headers: HEADERS,
            // dcloud/tik often hang or 502 slowly; bound the whole
            // extractor by this instead of starving the client timeout.
            signal: AbortSignal.timeout(server.id === 'dcloud' || server.id === 'tik' ? 6000 : 8000),
          });
          if (!r.ok) return null;
          const data: any = await r.json();
          // Cipher-encrypted payloads (data.c) need the player WASM cipher,
          // which cannot compile on Cloudflare — skip those servers.
          if (!data?.url || data.c) return null;
          if (!isValidMediaUrl(data.url) || !isEnglishLanguageTag(data.language || data.lang)) return null;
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
      fetch(`${base}/api/vidora${path}${qs}`, {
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
      .filter((u) => isValidMediaUrl(u) && !/dash-mpd|\.mpd(\?|$)/i.test(u))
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
  const SERVERS: Array<[string, string]> = [
    ['x9pv', 'Helix'],
    ['w7dn', 'Orion'],
    ['vjej', 'Zenith'],
  ];
  const res = await Promise.all(
    SERVERS.map(([key, label]) =>
      vidoraExtract('https://vidprime.top', `vidprime-${key}`, `VidPrime ${label}`, key, type, tmdbId, season, episode)
    )
  );
  return res.flat();
}

async function vidsparkExtractRaw(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): Promise<MovieStream[]> {
  const BASE = 'https://vidspark.to';
  const isTV = type !== 'movie';
  const path = isTV ? `/tv/${tmdbId}/${season}/${episode}` : `/movie/${tmdbId}`;
  try {
    const resp = await VIDSPARK_KEY.use(async (key) => {
      const r = await fetch(`${BASE}/api/vidora/v1${path}`, {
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
  // Minting costs one fetch per missing candidate; scoped edge jobs have
  // budget headroom (race+mint ≈ 7 fetches before engine liveness), and
  // race-only misses playable servers on many titles.
  const MAX_MINTS = 4;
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
      const r = await fetch(url, {
        headers: apiBrowserHeaders(BASE + '/', { Accept: 'application/json, text/plain, */*' }),
        signal: AbortSignal.timeout(7000),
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
      const ccHtml = await fetch(`https://www.2embed.cc${path}`, {
        headers: { ...browserHeaders, Referer: 'https://www.2embed.cc/' },
        signal: AbortSignal.timeout(8000),
      }).then((r) => r.text());
      const buzzUrl = ccHtml.match(/https:\/\/vidsrc\.buzz\/embed\/[^"'\s]+/)?.[0];
      if (buzzUrl) embedUrl = buzzUrl;
    } catch {}
    const resp = await fetch(embedUrl, {
      headers: { ...browserHeaders, Referer: 'https://www.2embed.cc/' },
      signal: AbortSignal.timeout(8000),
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
      allCands.map(async (c) => {
        const url = new URL(c.url, BASE + '/').href;
        if (!isValidMediaUrl(url)) return null;
        if (!isEdgeRuntime() && !url.startsWith(BASE + '/_stream?')) {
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
          serverName,
        };
      })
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
        providerName: s.serverName ? `2Embed ${s.serverName}` : s.englishVerified ? '2Embed English' : '2Embed',
        headers: { Referer: BASE + '/', Origin: BASE },
        englishVerified: s.englishVerified,
      });
    }
    return results;
  } catch {
    return [];
  }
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
  { id: 'vidrock', name: 'VidRock', timeout: 100000, extract: vidrockExtractRaw },
  { id: 'vidzee', name: 'VidZee', timeout: 100000, extract: vidzeeExtractRaw },
  { id: 'vidprime', name: 'VidPrime', timeout: 100000, extract: vidprimeExtractRaw },
  { id: 'vidspark', name: 'VidSpark', timeout: 100000, extract: vidsparkExtractRaw },
  { id: 'twoembed', name: '2Embed', timeout: 100000, extract: (type, tmdbId, season, episode) => twoembedAttempt(tmdbId, type !== 'movie', season, episode) },
];

export { vidsrcExtractRaw, autoembedExtractRaw, vidrockExtractRaw, vidzeeExtractRaw };
