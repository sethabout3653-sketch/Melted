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
  wasmPath: '/scram/scramjet.wasm',
  injectPath: '/controller/controller.inject.js',
};

const SCRAMJET_RUNTIME_FLAGS = {
  flags: {
    sourcemaps: false,
    allowInvalidJs: true,
    allowFailedIntercepts: true,
  },
  siteFlags: {
    '^https?://([^/]+\\.)?(youtube\\.com|youtu\\.be|youtube-nocookie\\.com|googlevideo\\.com|ytimg\\.com)/.*': {
      sourcemaps: false,
      allowInvalidJs: true,
      allowFailedIntercepts: true,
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

// Conservative memory caps to reduce tab OOM crashes during normal watch playback
const MAX_FALLBACK_REQUEST_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_FALLBACK_RESPONSE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_WATCH_FALLBACK_RESPONSE_BYTES = 4 * 1024 * 1024; // 4 MB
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

  const res = await fetch('/api/scramjet-http-fallback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: remote.href,
      method,
      headers: outboundHeaders,
      bodyBase64,
    }),
    signal,
    cache: 'no-store',
  });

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

    const payloadSlice = rawBytes.subarray(4 + metaLen);
    const payloadCopy = new Uint8Array(payloadSlice.byteLength);
    payloadCopy.set(payloadSlice);

    return {
      body: payloadCopy.buffer,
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

  const explicitBuffer = new Uint8Array(rawBytes).buffer;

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
  private initPromise: Promise<boolean> | null = null;
  public ready = false;
  public client_version: any;

  constructor(wispUrl: string, createInner: () => any) {
    this.wispUrl = wispUrl;
    this.createInner = createInner;
    const initial = createInner();
    this.inner = initial;
    this.client_version = initial.client_version;
  }

  private async ensureWispReady(forceProbe = false): Promise<boolean> {
    const now = Date.now();
    if (!this.needsReconnect && this.inner?.client && now >= this.wispCooldownUntil) {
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
        if (forceProbe || this.needsReconnect) {
          const ok = await probeWispEndpoint(this.wispUrl, 800);
          if (!ok) {
            this.wispCooldownUntil = Date.now() + 10000;
            this.needsReconnect = true;
            return false;
          }
        }

        const nextInner = this.createInner();
        await waitWithTimeout(nextInner.init(), 1500, 'Epoxy transport init timeout');
        this.inner = nextInner;
        this.client_version = nextInner.client_version;
        this.needsReconnect = false;
        this.wispCooldownUntil = 0;
        return true;
      } catch (err) {
        console.warn('[Scramjet] Wisp transport init/reconnect failed, using HTTP fallback:', err);
        this.wispCooldownUntil = Date.now() + 10000;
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
    void this.ensureWispReady(false).catch(() => {});
  }

  async meta(): Promise<void> {
    if (typeof this.inner?.meta === 'function') {
      await this.inner.meta().catch(() => {});
    }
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

    if (isHttp2ProblemHost(remote.hostname, this.blockedHttp2Hosts)) {
      return fetchViaServerHttpFallback(remote, method, body, cleanHeaders, signal);
    }

    const wispReady = await this.ensureWispReady(false);
    if (!wispReady || !this.inner) {
      return fetchViaServerHttpFallback(remote, method, body, cleanHeaders, signal);
    }

    try {
      const response = await this.inner.request(remote, method, body, cleanHeaders, signal);
      if (response && NULL_BODY_STATUSES.has(response.status)) {
        return { ...response, body: null };
      }
      return response;
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        throw err;
      }

      const msg = String(err?.message || err || '').toLowerCase();
      const isH2OrTlsError =
        msg.includes('http2') ||
        msg.includes('protocol_error') ||
        msg.includes('hyper') ||
        msg.includes('sendrequest') ||
        msg.includes('reset(') ||
        msg.includes('goaway') ||
        msg.includes('tls');

      const isWispConnError =
        msg.includes('wisp') ||
        msg.includes('websocket') ||
        msg.includes('closure invoked') ||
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
      if (isWispConnError) {
        this.needsReconnect = true;
        this.wispCooldownUntil = Date.now() + 8000;
      }
      return fetchViaServerHttpFallback(remote, method, body, cleanHeaders, signal);
    }
  }

  connect(url: URL, protocols: string[], requestHeaders: any, onopen: any, onmessage: any, onclose: any, onerror: any) {
    if (isExtensionOrInternalScheme(url.href)) {
      try {
        onclose?.(1000, 'Ignored extension socket');
      } catch {}
      return [() => {}, () => {}];
    }

    const cleanHeaders = sanitizeHeadersForHttp2(requestHeaders, 'GET');

    if (this.needsReconnect || !this.inner?.client) {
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
          this.wispCooldownUntil = Date.now() + 8000;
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
      this.wispCooldownUntil = Date.now() + 8000;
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

const WISP_CANDIDATES = [
  'wss://diamondstudsbaseball.com/wisp/',
  'wss://turningthepagenow.com/wisp/',
  'wss://themannastore.com/wisp/',
  'wss://21baseballacademy.com/wisp/',
  'wss://theavancehotel.com/wisp/',
  'wss://broughton-hotel.com/wisp/',
];

let cachedBestWispUrl: string | null = null;
let wispSelectionPromise: Promise<string> | null = null;

export async function getConfiguredWispUrl(): Promise<string> {
  const env = (import.meta as any).env || {};
  const customConfigured = String(env.VITE_WISP_URL || '').trim();
  if (customConfigured) {
    try {
      const u = new URL(customConfigured, window.location.origin);
      if (u.protocol === 'https:') u.protocol = 'wss:';
      if (u.protocol === 'http:') u.protocol = 'ws:';
      if (!u.pathname || u.pathname === '/') u.pathname = '/wisp/';
      return u.href;
    } catch {}
  }

  if (cachedBestWispUrl) return cachedBestWispUrl;
  if (wispSelectionPromise) return wispSelectionPromise;

  wispSelectionPromise = (async () => {
    const promises = WISP_CANDIDATES.map((wispUrl) => {
      return new Promise<string>((resolve) => {
        let ws: WebSocket | null = null;
        try {
          ws = new WebSocket(wispUrl);
        } catch {
          resolve('');
          return;
        }
        let settled = false;
        const done = (success: boolean) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          if (ws) {
            try {
              ws.onopen = null;
              ws.onerror = null;
              ws.onclose = null;
              if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
                ws.close(1000, 'probe');
              }
            } catch {}
            ws = null;
          }
          resolve(success ? wispUrl : '');
        };
        const timer = window.setTimeout(() => done(false), 1200);
        ws.addEventListener('open', () => done(true), { once: true });
        ws.addEventListener('error', () => done(false), { once: true });
        ws.addEventListener('close', () => done(false), { once: true });
      });
    });

    const results = await Promise.all(promises);
    const valid = results.filter(Boolean);
    if (valid.length > 0) {
      cachedBestWispUrl = valid[0];
      return cachedBestWispUrl;
    }
    cachedBestWispUrl = WISP_CANDIDATES[0];
    return cachedBestWispUrl;
  })();

  return wispSelectionPromise;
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
  const epoxyModuleUrl = new URL('/epoxy/index.mjs', window.location.origin).href;

  const [serviceworker, , , , epoxyModule] = await Promise.all([
    (async () => {
      const registration = await registerScramjetServiceWorker();
      await navigator.serviceWorker.ready;
      return waitForServiceWorkerController(registration);
    })(),
    loadScript('/scram/scramjet.js'),
    loadScript('/controller/controller.api.js'),
    loadScript('/utils/scramjet-utils.js'),
    import(/* @vite-ignore */ epoxyModuleUrl),
  ]);

  const Controller = (window as any).$scramjetController?.Controller;
  if (typeof Controller !== 'function') {
    throw new Error('Scramjet controller bundle did not initialize.');
  }

  const EpoxyTransport = epoxyModule?.default;
  const resilientTransport = new ResilientScramjetTransport(
    wisp,
    () => new EpoxyTransport({ wisp, wisp_v2: false })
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
    const host = url.hostname.toLowerCase();
    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      if (seg && /^[a-zA-Z0-9_-]{6,20}$/.test(seg)) {
        url = new URL(`https://www.youtube-nocookie.com/embed/${seg}?autoplay=1`);
      }
    } else if (url.pathname === '/watch') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        url = new URL(`https://www.youtube-nocookie.com/embed/${v}?autoplay=1`);
      }
    } else {
      const sm = url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,20})/);
      if (sm) {
        url = new URL(`https://www.youtube-nocookie.com/embed/${sm[1]}?autoplay=1`);
      }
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
          let nextUrl = typeof watchedUrl === 'string' && watchedUrl ? watchedUrl : fallbackUrl;
          try {
            const u = new URL(nextUrl, window.location.href);
            if (isYouTubeHostname(u.hostname) && (u.pathname === '/watch' || u.pathname.startsWith('/shorts/'))) {
              const currentFrame = getCurrentFrame?.();
              if (currentFrame) {
                navigateFrameSafely(currentFrame, nextUrl);
                return;
              }
            }
          } catch {}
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

    if (!(win as any).__scramjetYtClickIntercepted) {
      (win as any).__scramjetYtClickIntercepted = true;
      doc.addEventListener(
        'click',
        (ev: MouseEvent) => {
          const target = ev.target as HTMLElement | null;
          const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
          if (!anchor) return;
          const href = anchor.getAttribute('href') || anchor.href;
          if (!href) return;
          try {
            const parsed = new URL(href, win.location.href);
            if (isYouTubeHostname(parsed.hostname) && (parsed.pathname === '/watch' || parsed.pathname.startsWith('/shorts/'))) {
              const vid = parsed.searchParams.get('v') || parsed.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,20})/)?.[1];
              if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
                ev.preventDefault();
                ev.stopPropagation();
                navigateFrameSafely(frame, `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1`);
              }
            }
          } catch {}
        },
        true
      );
    }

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

  const isYtWatch = Boolean(parsedTarget && isYouTubeHostname(parsedTarget.hostname) && parsedTarget.pathname === '/watch');

  iframe.setAttribute(
    'allow',
    'fullscreen; autoplay; gamepad; clipboard-write; clipboard-read; encrypted-media; picture-in-picture; web-share'
  );
  iframe.setAttribute('allowfullscreen', 'true');
  iframe.setAttribute('loading', isYtWatch ? 'lazy' : 'eager');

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
    if (activeLaunchTokens.get(iframe) !== launchToken || frameAbortController.signal.aborted) return;
    enforceSameFrameNavigationInDom(iframe, frame);

    try {
      if (!iframe.contentWindow || iframe.contentWindow.closed) {
        if (!crashNotified) {
          crashNotified = true;
          callbacks?.onFrameCrash?.(normalizedUrl);
        }
        return;
      }
    } catch {
      if (!crashNotified) {
        crashNotified = true;
        callbacks?.onFrameCrash?.(normalizedUrl);
      }
      return;
    }

    let title: string | undefined;
    try {
      const rawTitle = iframe.contentDocument?.title?.trim();
      if (rawTitle && rawTitle !== lastReportedTitle) {
        lastReportedTitle = rawTitle;
        title = rawTitle;
      }
    } catch {}
    callbacks?.onNavigate?.(normalizedUrl, title);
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