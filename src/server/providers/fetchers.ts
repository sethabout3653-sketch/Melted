// Standard & proxied fetchers + URL/header/language helpers for our custom movie scraper.

import type { Fetcher, FetcherOptions, FetcherResponse } from './types';

export const SCRAPER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const NON_ENGLISH_CODES = new Set([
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

export function isEdgeRuntime(): boolean {
  try {
    return typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined';
  } catch {
    return false;
  }
}

export function isValidMediaUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/googlesyndication|doubleclick|googletagmanager/i.test(trimmed)) return false;
  return true;
}

export function isSuspectHscowCamUrl(url: string): boolean {
  return /img\d*\.hscow\.com\/hls_mps\/[^/]+\/(?:360|480)\//i.test(String(url || ''));
}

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

export function isExplicitEnglishAudioLine(trimmedLine: string): boolean {
  if (!trimmedLine.startsWith('#EXT-X-MEDIA:') || !trimmedLine.includes('TYPE=AUDIO')) return false;
  const langMatch = trimmedLine.match(/LANGUAGE="([^"]+)"/i);
  const nameMatch = trimmedLine.match(/NAME="([^"]+)"/i);
  const lang = (langMatch ? langMatch[1] : '').toLowerCase().trim();
  const name = (nameMatch ? nameMatch[1] : '').toLowerCase().trim();
  const baseLang = lang.split(/[-_]/)[0];
  return baseLang === 'en' || baseLang === 'eng' || /\b(english|eng|original)\b/i.test(name);
}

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
  const out: Record<string, string> = {
    'User-Agent': SCRAPER_UA,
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
  if (hostname.endsWith('hakunaymatata.com')) {
    for (const have of Object.keys(out)) {
      const low = have.toLowerCase();
      if (low === 'referer' || low === 'origin' || low.startsWith('sec-fetch-')) delete out[have];
    }
    out['User-Agent'] = 'okhttp/4.12.0';
    return out;
  }
  const hasOrigin = Object.keys(out).some((k) => k.toLowerCase() === 'origin');
  const refKey = Object.keys(out).find((k) => k.toLowerCase() === 'referer');
  if (!hasOrigin && !originDropped && refKey) {
    try {
      out['Origin'] = new URL(out[refKey]).origin;
    } catch {}
  }
  return out;
}

export function apiBrowserHeaders(referer: string, extra: Record<string, string> = {}): Record<string, string> {
  let origin = '';
  try {
    origin = new URL(referer).origin;
  } catch {}
  return {
    'User-Agent': SCRAPER_UA,
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: referer,
    ...(origin ? { Origin: origin } : {}),
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
    'Sec-Fetch-Dest': 'empty',
    ...extra,
  };
}

export function parseTokenResponse(text: string): string {
  const trimmed = String(text || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed === 'string') return parsed.trim();
    if (parsed && typeof parsed === 'object') {
      const candidate = (parsed as any).token || (parsed as any).result || (parsed as any).data || '';
      if (typeof candidate === 'string') return candidate.trim();
    }
  } catch {}
  return trimmed.replace(/^["']|["']$/g, '').trim();
}

function buildTargetUrl(url: string, ops?: FetcherOptions): string {
  const full = ops?.baseUrl ? new URL(url, ops.baseUrl).href : url;
  if (!ops?.query || !Object.keys(ops.query).length) return full;
  const parsed = new URL(full);
  for (const [k, v] of Object.entries(ops.query)) parsed.searchParams.set(k, v);
  return parsed.href;
}

function normalizeBody(body: any, headers: Record<string, string>): BodyInit | undefined {
  if (body === undefined || body === null) return undefined;
  if (typeof body === 'string' || body instanceof URLSearchParams || body instanceof FormData || body instanceof Uint8Array) {
    return body as BodyInit;
  }
  if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
    headers['Content-Type'] = 'application/json';
  }
  return JSON.stringify(body);
}

export function makeStandardFetcher(fetchImpl: typeof fetch = fetch): Fetcher {
  return async <T = any>(url: string, ops: FetcherOptions = {}): Promise<FetcherResponse<T>> => {
    const targetUrl = buildTargetUrl(url, ops);
    const headers: Record<string, string> = { ...(ops.headers || {}) };
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'user-agent')) {
      headers['User-Agent'] = SCRAPER_UA;
    }
    const timeoutSignal = AbortSignal.timeout(8500);
    const signal =
      ops.signal && typeof (AbortSignal as any).any === 'function'
        ? (AbortSignal as any).any([ops.signal, timeoutSignal])
        : ops.signal || timeoutSignal;

    const method = ops.method || 'GET';
    const body = method === 'GET' || method === 'HEAD' ? undefined : normalizeBody(ops.body, headers);

    const res = await fetchImpl(targetUrl, {
      method,
      headers,
      body,
      redirect: 'follow',
      signal,
    });

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const raw = await res.text();
    let parsed: any = raw;
    if (ct.includes('application/json') || /^[\[{]/.test(raw.trim())) {
      try {
        parsed = JSON.parse(raw);
      } catch {}
    }

    return {
      statusCode: res.status,
      headers: res.headers,
      finalUrl: res.url || targetUrl,
      body: parsed as T,
    };
  };
}

export function makeSimpleProxyFetcher(proxyUrl: string, fetchImpl: typeof fetch = fetch): Fetcher {
  const base = proxyUrl.replace(/\/+$/, '');
  return async <T = any>(url: string, ops: FetcherOptions = {}): Promise<FetcherResponse<T>> => {
    const targetUrl = buildTargetUrl(url, ops);
    const proxied = `${base}?destination=${encodeURIComponent(targetUrl)}`;
    const standard = makeStandardFetcher(fetchImpl);
    return standard<T>(proxied, { ...ops, baseUrl: undefined, query: undefined });
  };
}

interface HostGuardEntry {
  failures: number;
  cooldownUntil: number;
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
  if (status >= 200 && status < 400) {
    HOST_GUARD.delete(host);
    return;
  }
  if (status !== 429 && status !== 503) return;
  const prev = HOST_GUARD.get(host) || { failures: 0, cooldownUntil: 0 };
  const failures = prev.failures + 1;
  const retrySec = Number(retryAfterHeader || 0);
  const delayMs = retrySec > 0 ? Math.min(retrySec * 1000, 60_000) : Math.min(4_000 * failures, 45_000);
  if (HOST_GUARD.size >= HOST_GUARD_MAX) {
    const oldest = HOST_GUARD.keys().next().value;
    if (oldest) HOST_GUARD.delete(oldest);
  }
  HOST_GUARD.set(host, { failures, cooldownUntil: Date.now() + delayMs });
}

let impitFetcherPromise: Promise<((input: string, init?: any) => Promise<Response>) | null> | null = null;
export async function getFastFetcher(): Promise<(input: string, init?: any) => Promise<Response>> {
  if (isEdgeRuntime()) return fetch;
  if (!impitFetcherPromise) {
    impitFetcherPromise = import('impit')
      .then(({ Impit }) => {
        const client = new Impit({ browser: 'chrome', ignoreTlsErrors: true, timeout: 9000 });
        return (input: string, init?: any) => client.fetch(input, init) as unknown as Promise<Response>;
      })
      .catch(() => null);
  }
  return (await impitFetcherPromise) || fetch;
}

export async function fastFetch(url: string, init: any = {}): Promise<Response> {
  const host = getHostKey(url);
  const guard = host ? HOST_GUARD.get(host) : undefined;
  if (guard && guard.cooldownUntil > Date.now()) {
    throw new Error(`Host temporarily rate-limited: ${host}`);
  }
  const timeoutSignal = AbortSignal.timeout(9000);
  const effectiveInit = {
    ...init,
    signal:
      init.signal && typeof (AbortSignal as any).any === 'function'
        ? (AbortSignal as any).any([init.signal, timeoutSignal])
        : init.signal || timeoutSignal,
  };
  const fetcher = await getFastFetcher();
  try {
    const res = await fetcher(url, effectiveInit);
    recordHostStatus(host, res.status, res.headers?.get?.('retry-after'));
    if ((res.status === 401 || res.status === 403) && fetcher !== fetch) {
      res.body?.cancel?.().catch(() => {});
      return await fetch(url, effectiveInit);
    }
    return res;
  } catch (err) {
    if (fetcher !== fetch) {
      return await fetch(url, effectiveInit);
    }
    throw err;
  }
}

const wasmModuleCache = new Map<string, Promise<WebAssembly.Module>>();
export async function decryptWasmUrls(
  encB64: string,
  cfg: { wasm_url?: string; w?: string; wasm?: string }
): Promise<string[]> {
  const wasmUrl = cfg.wasm_url || cfg.w || cfg.wasm;
  if (!wasmUrl || !encB64) return [];
  try {
    let modPromise = wasmModuleCache.get(wasmUrl);
    if (!modPromise) {
      modPromise = fastFetch(wasmUrl)
        .then((r) => r.arrayBuffer())
        .then((buf) => WebAssembly.compile(buf));
      wasmModuleCache.set(wasmUrl, modPromise);
    }
    const mod = await modPromise;
    const inst = await WebAssembly.instantiate(mod, {});
    const exp: any = inst.exports || {};
    if (typeof exp.decrypt !== 'function' || !exp.memory) return [];
    const bytes = Uint8Array.from(atob(encB64), (c) => c.charCodeAt(0));
    const ptr = typeof exp.alloc === 'function' ? exp.alloc(bytes.length) : 0;
    new Uint8Array(exp.memory.buffer).set(bytes, ptr);
    const outLen = exp.decrypt(ptr, bytes.length);
    if (!outLen || outLen <= 0) return [];
    const outText = new TextDecoder().decode(new Uint8Array(exp.memory.buffer, ptr, outLen));
    return outText
      .split(/[\r\n,]+/)
      .map((s) => s.trim())
      .filter((s) => isValidMediaUrl(s));
  } catch {
    return [];
  }
}
