import { enforceSafeSearchOffUrl } from '../utils/safeSearchOff';
import { getYouTubePoContextForVideo, warmYouTubeBotguard } from './ytBotguardService';

export interface ScramjetFrameCallbacks {
  onNavigate?: (url: string, title?: string) => void;
  onOpenNewTab?: (url: string) => void;
  onFrameCrash?: (url: string) => void;
  /** Set true only if you explicitly want new-tab requests to open outside the frame */
  allowExternalNewTab?: boolean;
}

interface ScramjetFrame {
  element: HTMLIFrameElement;
  go(url: string): void;
}

interface ScramjetController {
  frames: ScramjetFrame[];
  createFrame(element: HTMLIFrameElement, options?: { plugins?: any[] }): ScramjetFrame;
  wait(): Promise<void>;
}

const SCRAMJET_CONFIG = {
  prefix: '/scramjet/',
  scramjetPath: '/scram/scramjet.js',
  injectPath: '/controller/controller.inject.js',
  wasmPath: '/scram/scramjet.wasm',
  virtualWasmPath: 'scramjet.wasm.js',
};

const SCRAMJET_RUNTIME_FLAGS = {
  flags: {
    sourcemaps: false,
    allowInvalidJs: true,
    rewriterLogs: false,
    cleanErrors: false,
    debugTrampolines: false,
    captureErrors: false,
  },
  siteFlags: {
    '^https?://([^/]+\\.)?(youtube\\.com|youtu\\.be|youtube-nocookie\\.com|googlevideo\\.com|ytimg\\.com)/.*': {
      sourcemaps: false,
      allowInvalidJs: true,
      rewriterLogs: false,
      cleanErrors: false,
      debugTrampolines: false,
      captureErrors: false,
    },
  },
};

const H2_FORBIDDEN_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-connection',
  'transfer-encoding',
  'upgrade',
  'te',
  'host',
  'youtube-restrict',
  'x-youtube-restrict',
  'sec-youtube-restrict',
]);

const HTTP2_INCOMPATIBLE_HOST_SUFFIXES = [
  'youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'googlevideo.com',
  'ytimg.com',
  'ggpht.com',
  'gstatic.com',
  'google.com',
  'googleapis.com',
  'googleusercontent.com',
  'gvt1.com',
  'gvt2.com',
  'googletagmanager.com',
  'google-analytics.com',
  'youtubei.googleapis.com',
  'youtube-ui.l.google.com',
  'jnn-pa.googleapis.com',
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.com',
  'imasdk.googleapis.com',
  '2mdn.net',
];

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

// Safety limits tuned to accommodate YouTube desktop modules & 2 MB media chunks without copying twice
const MAX_FALLBACK_REQUEST_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_FALLBACK_RESPONSE_BYTES = 24 * 1024 * 1024; // 24 MB
const MAX_WATCH_FALLBACK_RESPONSE_BYTES = 32 * 1024 * 1024; // 32 MB
const MAX_BOTGUARD_PARSE_BYTES = 256 * 1024; // 256 KB

const loadedScripts = new Map<string, Promise<void>>();
const activeFrameCleanups = new WeakMap<HTMLIFrameElement, () => void>();
const activeLaunchTokens = new WeakMap<HTMLIFrameElement, number>();
const activeFrames = new WeakMap<HTMLIFrameElement, ScramjetFrame>();
const pendingFrameRemovals = new WeakMap<ScramjetFrame, number>();
const activeFrameControllers = new WeakMap<HTMLIFrameElement, AbortController>();

let controllerPromise: Promise<ScramjetController> | null = null;
let serviceWorkerRegistrationPromise: Promise<ServiceWorkerRegistration> | null = null;
let keepAliveTimer: number | null = null;

// Circuit breaker so a missing /api/yt-bg-init route (404) never spams requests
let lastBotguardWarmAt = 0;
let botguardBackoffUntil = 0;
let botguardConsecutiveFailures = 0;
let botguardDisabled = false;

function isExtensionOrInternalScheme(urlStr: string): boolean {
  const s = String(urlStr || '').trim().toLowerCase();
  return (
    s.startsWith('chrome-extension://') ||
    s.startsWith('moz-extension://') ||
    s.startsWith('safari-extension://') ||
    s.startsWith('edge-extension://') ||
    s.startsWith('extension://')
  );
}

function tripBotguardCircuit(errOrStatus?: unknown): void {
  const text = String((errOrStatus as any)?.message || (errOrStatus as any)?.status || errOrStatus || '');
  if (text.includes('404') || text.includes('Not Found')) {
    botguardDisabled = true;
    return;
  }
  botguardConsecutiveFailures += 1;
  if (botguardConsecutiveFailures >= 2) {
    botguardDisabled = true;
    return;
  }
  const backoffMs = Math.min(300000, 30000 * 2 ** botguardConsecutiveFailures);
  botguardBackoffUntil = Date.now() + backoffMs;
}

export function warmYouTubeBotguardSafe(): void {
  if (botguardDisabled) return;
  const now = Date.now();
  if (now < botguardBackoffUntil) return;
  if (now - lastBotguardWarmAt < 60000) return;
  lastBotguardWarmAt = now;

  try {
    const result: any = warmYouTubeBotguard?.();
    if (result && typeof result.then === 'function') {
      void result
        .then((res: any) => {
          if (res && typeof res.status === 'number' && (res.status === 404 || res.status >= 400)) {
            tripBotguardCircuit(res.status);
            return;
          }
          botguardConsecutiveFailures = 0;
          botguardBackoffUntil = 0;
        })
        .catch((err: any) => {
          tripBotguardCircuit(err);
        });
    }
  } catch (err) {
    tripBotguardCircuit(err);
  }
}

export async function getYouTubePoContextSafe(videoId: string | null) {
  if (botguardDisabled || !videoId) return null;
  try {
    return await getYouTubePoContextForVideo(videoId);
  } catch (err) {
    tripBotguardCircuit(err);
    return null;
  }
}

function isYouTubeHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().trim();
  return (
    h === 'youtube.com' ||
    h.endsWith('.youtube.com') ||
    h === 'youtu.be' ||
    h.endsWith('.youtu.be') ||
    h === 'youtube-nocookie.com' ||
    h.endsWith('.youtube-nocookie.com') ||
    h === 'youtubei.googleapis.com' ||
    h.endsWith('.googlevideo.com') ||
    h === 'googlevideo.com'
  );
}

function isWatchOrPlaybackUrl(remote: URL): boolean {
  const host = remote.hostname.toLowerCase();
  return (
    remote.pathname === '/watch' ||
    remote.pathname === '/videoplayback' ||
    remote.pathname === '/__frost_yt_stream__' ||
    remote.pathname.includes('/youtubei/v1/player') ||
    host.endsWith('.googlevideo.com') ||
    host === 'googlevideo.com'
  );
}

function isHttp2ProblemHost(hostname: string, blockedHosts: Set<string>): boolean {
  const h = hostname.toLowerCase().trim();
  if (blockedHosts.has(h)) return true;
  return HTTP2_INCOMPATIBLE_HOST_SUFFIXES.some((suffix) => h === suffix || h.endsWith('.' + suffix));
}

export function sanitizeHeadersForHttp2(
  headers: Array<[string, string]> | Record<string, string | string[]> | Iterable<[string, string]>,
  method: string
): Array<[string, string]> {
  const entries = Array.isArray(headers)
    ? headers
    : typeof (headers as any)?.[Symbol.iterator] === 'function'
      ? Array.from(headers as Iterable<[string, string]>)
      : Object.entries(headers || {});

  const upperMethod = String(method || 'GET').toUpperCase();
  const sanitized: Array<[string, string]> = [];
  for (const [rawKey, rawVal] of entries) {
    const key = String(rawKey || '').toLowerCase().trim();
    if (!key || key.startsWith(':') || H2_FORBIDDEN_HEADERS.has(key)) continue;
    if (key === 'content-length' && (upperMethod === 'GET' || upperMethod === 'HEAD')) continue;
    if (rawVal == null) continue;
    const valStr = Array.isArray(rawVal)
      ? rawVal.join(key === 'cookie' ? '; ' : ', ')
      : String(rawVal);
    sanitized.push([key, valStr]);
  }
  return sanitized;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    for (let j = 0; j < slice.length; j++) {
      binary += String.fromCharCode(slice[j]);
    }
  }
  return btoa(binary);
}

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
  signal?: AbortSignal
): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        return null;
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        const u8 = value instanceof Uint8Array ? value : new Uint8Array(value);
        total += u8.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error(`Payload exceeded memory safety limit (${maxBytes} bytes).`);
        }
        chunks.push(u8);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {}
  }

  if (total === 0) return null;
  if (chunks.length === 1) return chunks[0];
  const combined = new Uint8Array(total);
  let offset = 0;
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    combined.set(chunk, offset);
    offset += chunk.byteLength;
    chunks[i] = new Uint8Array(0);
  }
  return combined;
}

async function bodyToUint8Array(body: any, signal?: AbortSignal): Promise<Uint8Array | null> {
  if (body == null) return null;

  if (typeof body === 'string') {
    const encoded = new TextEncoder().encode(body);
    if (encoded.byteLength > MAX_FALLBACK_REQUEST_BYTES) {
      throw new Error('Request string exceeded memory safety limit.');
    }
    return encoded;
  }

  if (body instanceof ArrayBuffer) {
    if (body.byteLength > MAX_FALLBACK_REQUEST_BYTES) {
      throw new Error('Request ArrayBuffer exceeded memory safety limit.');
    }
    return body.byteLength > 0 ? new Uint8Array(body) : null;
  }

  if (ArrayBuffer.isView(body)) {
    if (body.byteLength > MAX_FALLBACK_REQUEST_BYTES) {
      throw new Error('Request view exceeded memory safety limit.');
    }
    if (body.byteLength === 0) return null;
    return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
  }

  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    if (body.size > MAX_FALLBACK_REQUEST_BYTES) {
      throw new Error('Request Blob exceeded memory safety limit.');
    }
    if (body.size === 0) return null;
    return new Uint8Array(await body.arrayBuffer());
  }

  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
    const encoded = new TextEncoder().encode(body.toString());
    if (encoded.byteLength > MAX_FALLBACK_REQUEST_BYTES) {
      throw new Error('Request URLSearchParams exceeded memory safety limit.');
    }
    return encoded.byteLength > 0 ? encoded : null;
  }

  if (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream) {
    return readStreamWithLimit(body, MAX_FALLBACK_REQUEST_BYTES, signal);
  }

  if (typeof Request !== 'undefined' && body instanceof Request) {
    if (body.body) {
      return readStreamWithLimit(body.body, MAX_FALLBACK_REQUEST_BYTES, signal);
    }
    const buf = await body.arrayBuffer().catch(() => new ArrayBuffer(0));
    if (buf.byteLength > MAX_FALLBACK_REQUEST_BYTES) {
      throw new Error('Request body exceeded memory safety limit.');
    }
    return buf.byteLength > 0 ? new Uint8Array(buf) : null;
  }

  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const encoded = new TextEncoder().encode(new URLSearchParams(body as any).toString());
    return encoded.byteLength > 0 ? encoded : null;
  }

  if (typeof body === 'object') {
    const encoded = new TextEncoder().encode(JSON.stringify(body));
    if (encoded.byteLength > MAX_FALLBACK_REQUEST_BYTES) {
      throw new Error('Request JSON body exceeded memory safety limit.');
    }
    return encoded.byteLength > 0 ? encoded : null;
  }

  return null;
}

function extractYoutubeVideoIdFromRemote(remote: URL, bodyBytes?: Uint8Array | null): string | null {
  const host = remote.hostname.toLowerCase();
  if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
    const seg = remote.pathname.split('/').filter(Boolean)[0];
    return seg && /^[a-zA-Z0-9_-]{6,20}$/.test(seg) ? seg : null;
  }
  if (
    !host.endsWith('youtube.com') &&
    !host.endsWith('youtube-nocookie.com') &&
    host !== 'youtubei.googleapis.com'
  ) {
    return null;
  }

  const v = remote.searchParams.get('v');
  if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;

  const pm = remote.pathname.match(/^\/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{6,20})/);
  if (pm) return pm[1];

  if (
    bodyBytes &&
    bodyBytes.byteLength > 0 &&
    bodyBytes.byteLength <= MAX_BOTGUARD_PARSE_BYTES &&
    (remote.pathname.includes('/youtubei/v1/player') || remote.pathname.includes('/youtubei/v1/reel/reel_item_watch'))
  ) {
    try {
      const txt = new TextDecoder().decode(bodyBytes);
      const parsed = JSON.parse(txt);
      const vid = String(parsed?.videoId || parsed?.playerRequest?.videoId || '').trim();
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) return vid;
    } catch {}
  }

  return null;
}

export async function fetchViaServerHttpFallback(
  remote: URL,
  method: string,
  body: any,
  headers: Array<[string, string]>,
  signal?: AbortSignal
): Promise<{ body: ArrayBuffer | null; headers: Array<[string, string]>; status: number; statusText: string }> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const bodyBytes = await bodyToUint8Array(body, signal);
  const bodyBase64 = bodyBytes ? uint8ToBase64(bodyBytes) : null;

  const host = remote.hostname.toLowerCase();
  const isYtHost = isYouTubeHostname(host);
  const outboundHeaders: Array<[string, string]> = [...headers];

  if (isYtHost && !botguardDisabled) {
    warmYouTubeBotguardSafe();
    const isPlayerOrPage =
      remote.pathname === '/watch' ||
      remote.pathname.startsWith('/shorts/') ||
      remote.pathname.startsWith('/embed/') ||
      remote.pathname.includes('/youtubei/v1/player') ||
      remote.pathname.includes('/youtubei/v1/reel/reel_item_watch');

    if (isPlayerOrPage && !botguardDisabled) {
      const vid = extractYoutubeVideoIdFromRemote(remote, bodyBytes);
      const poCtx = await getYouTubePoContextSafe(vid);
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if (poCtx?.poToken) {
        outboundHeaders.push(['x-yt-potoken', poCtx.poToken]);
      }
      if (poCtx?.visitorData) {
        outboundHeaders.push(['x-yt-visitor-data', poCtx.visitorData]);
      }
    }
  }

  const timeoutCtrl = new AbortController();
  const timeoutTimer = window.setTimeout(() => timeoutCtrl.abort(), 18000);
  const onCallerAbort = () => timeoutCtrl.abort();
  signal?.addEventListener('abort', onCallerAbort, { once: true });

  let res: Response;
  try {
    res = await fetch('/api/scramjet-http-fallback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: remote.href,
        method,
        headers: outboundHeaders,
        bodyBase64,
      }),
      signal: timeoutCtrl.signal,
      cache: 'no-store',
    });
  } finally {
    window.clearTimeout(timeoutTimer);
    signal?.removeEventListener('abort', onCallerAbort);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `HTTP fallback failed with status ${res.status}`);
  }

  const maxRespBytes = isWatchOrPlaybackUrl(remote)
    ? MAX_WATCH_FALLBACK_RESPONSE_BYTES
    : MAX_FALLBACK_RESPONSE_BYTES;

  const contentLengthHeader = Number(res.headers.get('content-length') || '0');
  if (contentLengthHeader > maxRespBytes) {
    throw new Error('Fallback response exceeded memory safety limit.');
  }

  const rawBytes = res.body
    ? await readStreamWithLimit(res.body, maxRespBytes, signal)
    : new Uint8Array(await res.arrayBuffer());

  if (!rawBytes || rawBytes.byteLength === 0) {
    return {
      body: null,
      headers: [],
      status: res.status || 204,
      statusText: res.statusText || 'No Content',
    };
  }

  let isFramed = false;
  let meta: { status: number; statusText: string; headers: Array<[string, string]> } | null = null;

  if (rawBytes.byteLength >= 4) {
    const metaLen =
      ((rawBytes[0] << 24) >>> 0) +
      (rawBytes[1] << 16) +
      (rawBytes[2] << 8) +
      rawBytes[3];

    if (metaLen > 0 && metaLen <= 65536 && 4 + metaLen <= rawBytes.byteLength) {
      try {
        const slice = rawBytes.subarray(4, 4 + metaLen);
        if (slice[0] === 0x7b && slice[slice.length - 1] === 0x7d) {
          const metaJson = new TextDecoder().decode(slice);
          meta = JSON.parse(metaJson);
          if (meta && typeof meta.status === 'number' && Array.isArray(meta.headers)) {
            isFramed = true;
          }
        }
      } catch {}
    }
  }

  if (isFramed && meta) {
    const isNullBody = NULL_BODY_STATUSES.has(meta.status) || method.toUpperCase() === 'HEAD';
    if (isNullBody) {
      return {
        body: null,
        headers: Array.isArray(meta.headers) ? meta.headers : [],
        status: meta.status,
        statusText: meta.statusText || '',
      };
    }

    const metaLen =
      ((rawBytes[0] << 24) >>> 0) +
      (rawBytes[1] << 16) +
      (rawBytes[2] << 8) +
      rawBytes[3];

    const bodyBuf = rawBytes.slice(4 + metaLen).buffer;

    return {
      body: bodyBuf,
      headers: Array.isArray(meta.headers) ? meta.headers : [],
      status: meta.status,
      statusText: meta.statusText || '',
    };
  }

  // Graceful Unframed / JSON / Direct body fallback: Never throw "Corrupt Scramjet HTTP fallback frame metadata"
  try {
    const text = new TextDecoder().decode(rawBytes);
    if (text.startsWith('{')) {
      const json = JSON.parse(text);
      if (json && json.error) {
        return {
          body: new TextEncoder().encode(String(json.error)).buffer,
          headers: [['content-type', 'text/plain; charset=utf-8']],
          status: 502,
          statusText: 'Bad Gateway',
        };
      }
      if (json && typeof json.status === 'number' && Array.isArray(json.headers)) {
        return {
          body: json.body ? new TextEncoder().encode(String(json.body)).buffer : null,
          headers: json.headers,
          status: json.status,
          statusText: json.statusText || '',
        };
      }
    }
  } catch {}

  const fallbackHeaders: Array<[string, string]> = [];
  res.headers.forEach((val, key) => {
    fallbackHeaders.push([key.toLowerCase(), val]);
  });

  const explicitBuffer =
    rawBytes.byteOffset === 0 && rawBytes.byteLength === rawBytes.buffer.byteLength
      ? (rawBytes.buffer as ArrayBuffer)
      : rawBytes.slice().buffer;

  return {
    body: explicitBuffer,
    headers: fallbackHeaders,
    status: res.status || 200,
    statusText: res.statusText || 'OK',
  };
}

class ResilientScramjetTransport {
  private inner: any = null;
  private createInner: () => any;
  private wispUrl: string;
  private blockedHttp2Hosts = new Set<string>();
  private wispCooldownUntil = 0;
  private needsReconnect = false;
  private transportPoisoned = false;
  private httpFallbackEndpointAvailable = true;
  private initPromise: Promise<boolean> | null = null;
  public ready = false;
  public client_version: any;

  constructor(wispUrl: string, createInner: () => any) {
    this.wispUrl = wispUrl;
    this.createInner = createInner;
    try {
      const initial = createInner();
      this.inner = initial;
      this.client_version = initial?.client_version || 'libcurl-client';
    } catch (e) {
      console.warn('[Scramjet] Libcurl WASM transport instantiation bypassed on this platform, using robust server HTTP fallback:', e);
      this.transportPoisoned = true;
      this.inner = null;
      this.client_version = 'http-fallback';
    }
  }

  private async ensureWispReady(forceProbe = false): Promise<boolean> {
    const now = Date.now();
    if (!this.transportPoisoned && !this.needsReconnect && this.inner?.ready && this.inner?.session && now >= this.wispCooldownUntil) {
      return true;
    }
    if (now < this.wispCooldownUntil) {
      return false;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      try {
        if (forceProbe || this.needsReconnect || this.transportPoisoned) {
          const ok = await probeWispEndpoint(this.wispUrl, 1200);
          if (!ok) {
            this.wispCooldownUntil = Date.now() + 15000;
            this.needsReconnect = true;
            return false;
          }
        }

        const nextInner = !this.transportPoisoned && this.inner && !this.needsReconnect ? this.inner : this.createInner();
        if (!nextInner.ready) {
          await waitWithTimeout(nextInner.init(), 4500, 'Libcurl transport init timeout');
        }
        this.inner = nextInner;
        this.client_version = nextInner.client_version || 'libcurl-client';
        this.needsReconnect = false;
        this.transportPoisoned = false;
        this.wispCooldownUntil = 0;
        return Boolean(nextInner.ready);
      } catch (err) {
        console.warn('[Scramjet] Libcurl Wisp transport init/reconnect failed, using HTTP fallback:', err);
        this.wispCooldownUntil = Date.now() + 20000;
        this.needsReconnect = true;
        return false;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  async init(): Promise<void> {
    this.ready = true;
  }

  async meta(): Promise<void> {
    if (typeof this.inner?.meta === 'function') {
      await this.inner.meta().catch(() => {});
    }
  }

  private normalizeTransportResponse(raw: any): { body: any; headers: Array<[string, string]>; status: number; statusText: string } | null {
    if (!raw || typeof raw !== 'object') return null;
    const rawStatus = Number(raw.status);
    if (!Number.isFinite(rawStatus) || rawStatus < 200 || rawStatus > 599) return null;
    const headerEntries: Array<[string, string]> = [];
    const srcHeaders = raw.headers;
    const pushPair = (rawKey: unknown, rawVal: unknown) => {
      const k = String(rawKey ?? '').trim();
      if (!k || k.startsWith(':') || !/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(k)) return;
      if (rawVal == null) return;
      const v = String(rawVal).replace(/[\r\n\0]+/g, ' ');
      headerEntries.push([k, v]);
    };
    if (Array.isArray(srcHeaders)) {
      for (const pair of srcHeaders) {
        if (Array.isArray(pair) && pair.length >= 2) pushPair(pair[0], pair[1]);
      }
    } else if (srcHeaders && typeof srcHeaders[Symbol.iterator] === 'function') {
      for (const pair of srcHeaders as Iterable<[string, string]>) {
        if (Array.isArray(pair) && pair.length >= 2) pushPair(pair[0], pair[1]);
      }
    } else if (srcHeaders && typeof srcHeaders === 'object') {
      for (const [k, v] of Object.entries(srcHeaders)) {
        if (Array.isArray(v)) {
          for (const item of v) pushPair(k, item);
        } else {
          pushPair(k, v);
        }
      }
    }
    const isNullBody = NULL_BODY_STATUSES.has(rawStatus);
    return {
      body: isNullBody ? null : (raw.body ?? null),
      headers: headerEntries,
      status: rawStatus,
      statusText: typeof raw.statusText === 'string' ? raw.statusText : '',
    };
  }

  async request(remote: URL, method: string, body: any, headers: any, signal?: AbortSignal): Promise<any> {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    if (isExtensionOrInternalScheme(remote.href)) {
      return {
        body: null,
        status: 204,
        statusText: 'No Content',
        headers: [],
      };
    }

    const cleanHeaders = sanitizeHeadersForHttp2(headers, method);

    // Try our own /wisp/ + Libcurl multiplexed transport first so full pages load concurrently
    // without browser HTTP connection caps. Fall back cleanly to /api/scramjet-http-fallback if
    // Wisp is cooling down, fails TLS/H2, returns 5xx/corrupt metadata, or targets a blocked socket.
    const shouldBypassWisp =
      this.transportPoisoned ||
      Date.now() < this.wispCooldownUntil ||
      isHttp2ProblemHost(remote.hostname, this.blockedHttp2Hosts);

    if (!shouldBypassWisp) {
      const wispReady = await this.ensureWispReady(false);
      if (wispReady && this.inner) {
        try {
          // Never pass live AbortSignal directly into WASM LibcurlClient to prevent abort-callback races
          const response = await waitWithTimeout<any>(
            this.inner.request(remote, method, body, cleanHeaders, undefined),
            10000,
            'Wisp request timed out'
          );
          const normalized = this.normalizeTransportResponse(response);
          if (normalized && normalized.status < 500) {
            return normalized;
          }
        } catch (err: any) {
          if (signal?.aborted || err?.name === 'AbortError') {
            throw err;
          }

          const msg = String(err?.message || err || '').toLowerCase();
          const isWasmPanic =
            (typeof WebAssembly !== 'undefined' && err instanceof WebAssembly.RuntimeError) ||
            msg.includes('closure invoked') ||
            msg.includes('unreachable') ||
            msg.includes('recursive use') ||
            msg.includes('aborted(');

          const isH2OrTlsError =
            msg.includes('http2') ||
            msg.includes('protocol_error') ||
            msg.includes('hyper') ||
            msg.includes('sendrequest') ||
            msg.includes('reset(') ||
            msg.includes('goaway') ||
            msg.includes('tls') ||
            msg.includes('ssl');

          const isWispConnError =
            isWasmPanic ||
            msg.includes('wisp') ||
            msg.includes('websocket') ||
            msg.includes('libcurl') ||
            msg.includes('dropped') ||
            msg.includes('disconnected') ||
            msg.includes('failed to connect') ||
            msg.includes('broken pipe') ||
            msg.includes('eof');

          if (isH2OrTlsError) {
            if (this.blockedHttp2Hosts.size > 512) {
              this.blockedHttp2Hosts.clear();
            }
            this.blockedHttp2Hosts.add(remote.hostname.toLowerCase());
          }
          if (isWasmPanic) {
            this.transportPoisoned = true;
          }
          if (isWispConnError) {
            this.needsReconnect = true;
            this.wispCooldownUntil = Date.now() + (isWasmPanic ? 45000 : 6000);
          }
        }
      }
    }

    if (this.httpFallbackEndpointAvailable) {
      try {
        const fbRes = await fetchViaServerHttpFallback(remote, method, body, cleanHeaders, signal);
        const normalizedFb = this.normalizeTransportResponse(fbRes);
        if (normalizedFb) return normalizedFb;
      } catch (fbErr: any) {
        if (signal?.aborted || fbErr?.name === 'AbortError') {
          throw fbErr;
        }
        const fbMsg = String(fbErr?.message || '');
        if (fbMsg.includes('status 404')) {
          this.httpFallbackEndpointAvailable = false;
        } else {
          return {
            body: null,
            status: 502,
            statusText: 'Bad Gateway',
            headers: [['cache-control', 'no-store']],
          };
        }
      }
    }

    return {
      body: null,
      status: 502,
      statusText: 'Bad Gateway',
      headers: [['cache-control', 'no-store']],
    };
  }

  connect(url: URL, protocols: string[], requestHeaders: any, onopen: any, onmessage: any, onclose: any, onerror: any) {
    if (isExtensionOrInternalScheme(url.href)) {
      try {
        onclose?.(1000, 'Ignored extension socket');
      } catch {}
      return [() => {}, () => {}];
    }

    const cleanHeaders = sanitizeHeadersForHttp2(requestHeaders, 'GET');

    if (this.transportPoisoned || this.needsReconnect || !this.inner?.ready) {
      let closed = false;
      let sendQueue: any[] = [];
      let realSend: ((data: any) => void) | null = null;
      let realClose: ((code?: number, reason?: string) => void) | null = null;

      void this.ensureWispReady(true).then((ok) => {
        if (closed) return;
        if (!ok || !this.inner) {
          try {
            onerror?.(new Error('Wisp WebSocket transport is currently unavailable.'));
          } catch {}
          try {
            onclose?.(1006, 'Wisp unavailable');
          } catch {}
          return;
        }
        try {
          const [s, c] = this.inner.connect(url, protocols, cleanHeaders, onopen, onmessage, onclose, onerror);
          realSend = s;
          realClose = c;
          for (const queued of sendQueue) {
            if (closed) break;
            s?.(queued);
          }
          sendQueue = [];
        } catch (err) {
          this.needsReconnect = true;
          this.wispCooldownUntil = Date.now() + 12000;
          try {
            onerror?.(err);
          } catch {}
          try {
            onclose?.(1006, 'Wisp connect failed');
          } catch {}
        }
      });

      return [
        (data: any) => {
          if (realSend) realSend(data);
          else if (!closed && sendQueue.length < 256) sendQueue.push(data);
        },
        (code?: number, reason?: string) => {
          closed = true;
          sendQueue = [];
          realClose?.(code, reason);
        },
      ];
    }

    try {
      return this.inner.connect(url, protocols, cleanHeaders, onopen, onmessage, onclose, onerror);
    } catch (err) {
      this.needsReconnect = true;
      this.wispCooldownUntil = Date.now() + 12000;
      try {
        onerror?.(err);
      } catch {}
      try {
        onclose?.(1006, 'Wisp connect failed');
      } catch {}
      return [() => {}, () => {}];
    }
  }
}

export async function getConfiguredWispUrl(): Promise<string> {
  const env = (import.meta as any).env || {};
  // Secret Wisp path: must match the server's WISP_PATH (build-time env
  // VITE_WISP_PATH, default mirrors the server default). Same host, wss://.
  const wispPath = (() => {
    const raw = String(env.VITE_WISP_PATH || '/wisp-secret-9482/').trim();
    const core = raw.replace(/^\/+/, '').replace(/\/+$/, '');
    return core ? `/${core}/` : '/wisp-secret-9482/';
  })();
  // Always our own self-hosted Wisp server on this origin (no external
  // endpoints, no env override): same host, secret path, wss:// on https.
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}${wispPath}`;
}

function probeWispEndpoint(wispUrl: string, timeoutMs = 2500): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let socket: WebSocket | null = null;
    try {
      socket = new WebSocket(wispUrl);
    } catch {
      resolve(false);
      return;
    }

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      if (socket) {
        try {
          socket.onopen = null;
          socket.onerror = null;
          socket.onclose = null;
          if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
            socket.close(1000, 'Wisp endpoint probed');
          }
        } catch {}
        socket = null;
      }
      resolve(ok);
    };

    const timeout = window.setTimeout(() => finish(false), timeoutMs);
    socket.addEventListener('open', () => finish(true), { once: true });
    socket.addEventListener('error', () => finish(false), { once: true });
    socket.addEventListener('close', () => finish(false), { once: true });
  });
}

function waitWithTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeout: number | null = null;
  const timedOut = new Promise<never>((_, reject) => {
    timeout = window.setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timedOut]).finally(() => {
    if (timeout !== null) window.clearTimeout(timeout);
  });
}

export function loadScript(src: string): Promise<void> {
  const cached = loadedScripts.get(src);
  if (cached) return cached;

  const pending = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null;
    if (existing && (existing as any).dataset?.loaded === 'true') {
      resolve();
      return;
    }

    const script = existing || document.createElement('script');
    script.src = src;
    script.async = false;

    const cleanup = () => {
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    };

    const onLoad = () => {
      cleanup();
      script.dataset.loaded = 'true';
      resolve();
    };

    const onError = () => {
      cleanup();
      reject(new Error(`Failed to load Scramjet runtime file: ${src}`));
    };

    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });

    if (!existing) {
      document.head.appendChild(script);
    }
  });

  loadedScripts.set(src, pending);
  pending.catch(() => loadedScripts.delete(src));
  return pending;
}

export function waitForServiceWorkerController(registration?: ServiceWorkerRegistration, timeoutMs = 10000): Promise<ServiceWorker> {
  const expectedScriptUrl = new URL('/sw.js', window.location.origin).href;
  const pickActive = (): ServiceWorker | null => {
    const ctrl = navigator.serviceWorker.controller;
    if (ctrl?.scriptURL === expectedScriptUrl) return ctrl;
    const regActive = registration?.active;
    if (ctrl && regActive && ctrl === regActive) return ctrl;
    return null;
  };

  const immediate = pickActive();
  if (immediate) {
    return Promise.resolve(immediate);
  }

  return new Promise<ServiceWorker>((resolve, reject) => {
    let done = false;
    const cleanup = () => {
      window.clearTimeout(timeout);
      window.clearInterval(poll);
      navigator.serviceWorker.removeEventListener('controllerchange', check);
    };
    const check = () => {
      if (done) return;
      const found = pickActive();
      if (found) {
        done = true;
        cleanup();
        resolve(found);
      }
    };

    const poll = window.setInterval(check, 150);
    const timeout = window.setTimeout(() => {
      if (done) return;
      done = true;
      cleanup();
      if (registration?.active?.scriptURL === expectedScriptUrl) {
        resolve(registration.active);
        return;
      }
      reject(new Error('Scramjet service worker did not take control of this page. Reload and try again.'));
    }, timeoutMs);

    navigator.serviceWorker.addEventListener('controllerchange', check);
    check();
  });
}

export function registerScramjetServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.reject(new Error('This browser does not support service workers required by Scramjet.'));
  }

  if (!serviceWorkerRegistrationPromise) {
    serviceWorkerRegistrationPromise = navigator.serviceWorker
      .register('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      })
      .catch((error) => {
        serviceWorkerRegistrationPromise = null;
        throw error;
      });
  }
  return serviceWorkerRegistrationPromise;
}

function startKeepAliveOnce(): void {
  if (keepAliveTimer !== null || typeof document === 'undefined') return;
  keepAliveTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      navigator.serviceWorker.controller?.postMessage('keepalive');
    }
  }, 20000);
}

async function initializeController(): Promise<ScramjetController> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    throw new Error('This browser does not support service workers required by Scramjet.');
  }

  const wisp = await getConfiguredWispUrl();
  const libcurlModuleUrl = new URL('/libcurl/index.mjs', window.location.origin).href;

  const [serviceworker, , , , libcurlModule] = await Promise.all([
    (async () => {
      const registration = await registerScramjetServiceWorker();
      await navigator.serviceWorker.ready;
      return waitForServiceWorkerController(registration);
    })(),
    loadScript('/scram/scramjet.js'),
    loadScript('/controller/controller.api.js'),
    loadScript('/utils/scramjet-utils.js'),
    import(/* @vite-ignore */ libcurlModuleUrl),
  ]);

  const Controller = (window as any).$scramjetController?.Controller;
  if (typeof Controller !== 'function') {
    throw new Error('Scramjet controller bundle did not initialize.');
  }

  const LibcurlTransport = libcurlModule?.default || libcurlModule?.LibcurlClient;
  const resilientTransport = new ResilientScramjetTransport(
    wisp,
    () => new LibcurlTransport({ wisp })
  );

  const controller = new Controller({
    serviceworker,
    transport: resilientTransport,
    config: SCRAMJET_CONFIG,
    scramjetConfig: SCRAMJET_RUNTIME_FLAGS,
  } as any) as ScramjetController;

  const rawMethods = (controller as any)?.methods;
  if (rawMethods && typeof rawMethods.request === 'function') {
    const origRequest = rawMethods.request.bind(controller);
    rawMethods.request = async (data: any) => {
      try {
        const targetUrl = String(data?.url || data?.remote || '');
        if (targetUrl && isExtensionOrInternalScheme(targetUrl)) {
          return [
            {
              body: null,
              status: 204,
              statusText: 'No Content',
              headers: [['cache-control', 'no-store']],
            },
            [],
          ];
        }
        return await origRequest(data);
      } catch (err: any) {
        const msg = String(err?.message || err || '');
        if (msg.includes('No frame found for request')) {
          return [
            {
              body: null,
              status: 204,
              statusText: 'No Content',
              headers: [['cache-control', 'no-store']],
            },
            [],
          ];
        }
        throw err;
      }
    };
  }

  await waitWithTimeout(controller.wait(), 10000, 'Scramjet controller initialization timed out.');
  startKeepAliveOnce();

  return controller;
}

export function warmScramjet(): void {
  if (typeof window === 'undefined') return;
  void getController().catch((error) => {
    console.warn('[Scramjet] Warm-up notice:', error);
  });
}

function getController(): Promise<ScramjetController> {
  if (!controllerPromise) {
    controllerPromise = initializeController().catch((error) => {
      controllerPromise = null;
      throw error;
    });
  }
  return controllerPromise;
}

export function normalizeTargetUrl(targetUrl: string): string {
  let url: URL;
  try {
    url = new URL(targetUrl, window.location.href);
  } catch {
    throw new Error('The game URL is invalid.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Scramjet only supports HTTP and HTTPS targets.');
  }

  if (isYouTubeHostname(url.hostname)) {
    if (url.searchParams.get('app') === 'desktop') {
      url.searchParams.delete('app');
    }
  }

  try {
    return enforceSafeSearchOffUrl(url).href;
  } catch {
    return url.href;
  }
}

function navigateFrameSafely(frame: ScramjetFrame, rawUrl: string): void {
  if (!rawUrl || isExtensionOrInternalScheme(rawUrl)) return;
  try {
    const nextUrl = normalizeTargetUrl(rawUrl);
    frame.go(nextUrl);
  } catch {}
}

function buildScramjet2FramePlugins(
  fallbackUrl: string,
  callbacks?: ScramjetFrameCallbacks,
  getCurrentFrame?: () => ScramjetFrame | null
): any[] {
  const plugins: any[] = [];
  const utils = (window as any).$scramjetUtils;
  if (!utils) return plugins;

  try {
    if (typeof utils.UrlWatcherPlugin === 'function') {
      plugins.push(
        new utils.UrlWatcherPlugin((watchedUrl: string) => {
          const nextUrl = typeof watchedUrl === 'string' && watchedUrl ? watchedUrl : fallbackUrl;
          callbacks?.onNavigate?.(nextUrl);
        })
      );
    }
  } catch {}

  try {
    if (typeof utils.CatchEscapedLinksPlugin === 'function') {
      plugins.push(
        new utils.CatchEscapedLinksPlugin((escapedUrl: string) => {
          if (callbacks?.allowExternalNewTab && callbacks?.onOpenNewTab) {
            callbacks.onOpenNewTab(escapedUrl);
            return null;
          }
          const currentFrame = getCurrentFrame?.();
          if (currentFrame && escapedUrl) {
            navigateFrameSafely(currentFrame, escapedUrl);
          }
          return null;
        })
      );
    }
  } catch {}

  return plugins;
}

function enforceSameFrameNavigationInDom(iframe: HTMLIFrameElement, frame: ScramjetFrame): void {
  try {
    const win = iframe.contentWindow as any;
    const doc = iframe.contentDocument;
    if (!win || !doc) return;

    doc.querySelectorAll('a[target="_blank"], a[target="_new"], a[target="_top"], a[target="_parent"]').forEach((el) => {
      el.setAttribute('target', '_self');
    });

    try {
      const origOpen = win.open;
      if (typeof origOpen === 'function' && !(origOpen as any).__scramjetSameFrameWrapped) {
        const wrappedOpen = function (this: any, url?: string | URL) {
          if (typeof url === 'string' && url.trim()) {
            navigateFrameSafely(frame, url);
            return win;
          }
          if (url instanceof URL) {
            navigateFrameSafely(frame, url.href);
            return win;
          }
          return null;
        };
        (wrappedOpen as any).__scramjetSameFrameWrapped = true;
        win.open = wrappedOpen;
      }
    } catch {}
  } catch {}
}

function releaseIframeMediaAndDom(iframe: HTMLIFrameElement): void {
  try {
    const doc = iframe.contentDocument;
    if (doc) {
      const mediaElements = doc.querySelectorAll('video, audio');
      mediaElements.forEach((el: any) => {
        try {
          el.pause?.();
          el.removeAttribute('src');
          el.srcObject = null;
          el.load?.();
        } catch {}
      });
    }
  } catch {}

  if (iframe.isConnected) {
    try {
      iframe.src = 'about:blank';
    } catch {}
  }
}

export async function launchInScramjetFrame(
  iframe: HTMLIFrameElement,
  targetUrl: string,
  callbacks?: ScramjetFrameCallbacks
): Promise<{ proxiedSrc: string }> {
  if (!iframe) throw new Error('No iframe provided to launch Scramjet.');

  const launchToken = (activeLaunchTokens.get(iframe) || 0) + 1;
  activeLaunchTokens.set(iframe, launchToken);

  activeFrameControllers.get(iframe)?.abort();
  const frameAbortController = new AbortController();
  activeFrameControllers.set(iframe, frameAbortController);

  activeFrameCleanups.get(iframe)?.();
  activeFrameCleanups.delete(iframe);

  const previousFrame = activeFrames.get(iframe);
  if (previousFrame) {
    scheduleFrameRemoval(previousFrame);
    activeFrames.delete(iframe);
  }

  const normalizedUrl = normalizeTargetUrl(targetUrl);
  let parsedTarget: URL | null = null;
  try {
    parsedTarget = new URL(normalizedUrl);
    if (isYouTubeHostname(parsedTarget.hostname)) {
      warmYouTubeBotguardSafe();
    }
  } catch {}

  const controller = await getController();
  if (
    activeLaunchTokens.get(iframe) !== launchToken ||
    frameAbortController.signal.aborted ||
    !iframe.isConnected
  ) {
    return { proxiedSrc: '' };
  }

  iframe.setAttribute(
    'allow',
    'fullscreen; autoplay; gamepad; clipboard-write; clipboard-read; encrypted-media; picture-in-picture; web-share'
  );
  iframe.setAttribute('allowfullscreen', 'true');
  iframe.setAttribute('loading', 'eager');

  const sandboxAttr = iframe.getAttribute('sandbox');
  if (sandboxAttr !== null) {
    const tokens = new Set(sandboxAttr.split(/\s+/).filter(Boolean));
    tokens.add('allow-scripts');
    tokens.add('allow-same-origin');
    iframe.setAttribute('sandbox', Array.from(tokens).join(' '));
  }

  let frameRef: ScramjetFrame | null = null;
  const plugins = buildScramjet2FramePlugins(normalizedUrl, callbacks, () => frameRef);
  const frame = controller.createFrame(iframe, plugins.length > 0 ? { plugins } : undefined);
  frameRef = frame;
  activeFrames.set(iframe, frame);

  let lastReportedTitle: string | undefined;
  let crashNotified = false;

  const onLoad = () => {
    if (
      activeLaunchTokens.get(iframe) !== launchToken ||
      frameAbortController.signal.aborted ||
      !iframe.isConnected
    ) {
      return;
    }
    enforceSameFrameNavigationInDom(iframe, frame);

    try {
      if (!iframe.contentWindow || iframe.contentWindow.closed) {
        if (!crashNotified && iframe.isConnected) {
          crashNotified = true;
          callbacks?.onFrameCrash?.(normalizedUrl);
        }
        return;
      }
    } catch {
      if (!crashNotified && iframe.isConnected) {
        crashNotified = true;
        callbacks?.onFrameCrash?.(normalizedUrl);
      }
      return;
    }

    let title: string | undefined;
    let currentUrl = normalizedUrl;
    try {
      const rawTitle = iframe.contentDocument?.title?.trim();
      if (rawTitle && rawTitle !== lastReportedTitle) {
        lastReportedTitle = rawTitle;
        title = rawTitle;
      }
      const rawHref = iframe.contentWindow?.location?.href;
      if (rawHref && rawHref !== 'about:blank') {
        const sjGlobal = (iframe.contentWindow as any)?.$scramjet;
        let decoded = sjGlobal?.unrewriteUrl?.(rawHref);
        if (!decoded) {
          const ctrlAny = controller as any;
          const prefixUrl = location.origin + SCRAMJET_CONFIG.prefix;
          if (rawHref.startsWith(prefixUrl) && typeof ctrlAny?.scramjetConfig?.codec?.decode === 'function') {
            const rest = rawHref.slice(prefixUrl.length);
            const slash = rest.indexOf('/');
            if (slash > 0) decoded = ctrlAny.scramjetConfig.codec.decode(rest.slice(slash + 1));
          }
        }
        if (decoded && /^https?:\/\//i.test(decoded)) {
          currentUrl = decoded;
        }
      }
    } catch {}
    callbacks?.onNavigate?.(currentUrl, title);
  };

  const onMessage = (event: MessageEvent) => {
    if (activeLaunchTokens.get(iframe) !== launchToken || frameAbortController.signal.aborted) return;
    if (event.source !== iframe.contentWindow) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'open-new-tab' && typeof data.url === 'string') {
      if (callbacks?.allowExternalNewTab && callbacks?.onOpenNewTab) {
        callbacks.onOpenNewTab(data.url);
      } else {
        navigateFrameSafely(frame, data.url);
      }
    }
  };

  iframe.addEventListener('load', onLoad);
  window.addEventListener('message', onMessage);

  activeFrameCleanups.set(iframe, () => {
    iframe.removeEventListener('load', onLoad);
    window.removeEventListener('message', onMessage);
  });

  frame.go(normalizedUrl);
  return { proxiedSrc: iframe.src };
}

function scheduleFrameRemoval(frame: ScramjetFrame): void {
  const existingTimer = pendingFrameRemovals.get(frame);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }
  const timerId = window.setTimeout(() => {
    pendingFrameRemovals.delete(frame);
    if (!controllerPromise) return;
    void controllerPromise
      .then((controller) => {
        const index = controller.frames.indexOf(frame);
        if (index !== -1) controller.frames.splice(index, 1);
      })
      .catch(() => {});
  }, 2000);
  pendingFrameRemovals.set(frame, timerId);
}

export function cleanupScramjetFrame(iframe: HTMLIFrameElement | null): void {
  if (!iframe) return;

  activeLaunchTokens.set(iframe, (activeLaunchTokens.get(iframe) || 0) + 1);
  activeFrameControllers.get(iframe)?.abort();
  activeFrameControllers.delete(iframe);

  activeFrameCleanups.get(iframe)?.();
  activeFrameCleanups.delete(iframe);

  releaseIframeMediaAndDom(iframe);

  const frame = activeFrames.get(iframe);
  if (frame) {
    scheduleFrameRemoval(frame);
    activeFrames.delete(iframe);
  }
}