import { enforceSafeSearchOffUrl } from '../utils/safeSearchOff';
import { getYouTubePoContextForVideo, warmYouTubeBotguard } from './ytBotguardService';

export interface ScramjetFrameCallbacks {
  onNavigate?: (url: string, title?: string) => void;
  onOpenNewTab?: (url: string) => void;
}

interface ScramjetFrame {
  element: HTMLIFrameElement;
  go(url: string): void;
}

interface ScramjetController {
  frames: ScramjetFrame[];
  createFrame(element: HTMLIFrameElement): ScramjetFrame;
  wait(): Promise<void>;
}

const SCRAMJET_CONFIG = {
  prefix: '/scramjet/',
  scramjetPath: '/scram/scramjet.js',
  wasmPath: '/scram/scramjet.wasm',
  injectPath: '/controller/controller.inject.js',
};

const H2_FORBIDDEN_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-connection',
  'transfer-encoding',
  'upgrade',
  'te',
  'host',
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

const loadedScripts = new Map<string, Promise<void>>();
const activeFrameListeners = new WeakMap<HTMLIFrameElement, () => void>();
const activeLaunchTokens = new WeakMap<HTMLIFrameElement, number>();
const activeFrames = new WeakMap<HTMLIFrameElement, ScramjetFrame>();
const pendingFrameRemovals = new WeakMap<ScramjetFrame, number>();
let controllerPromise: Promise<ScramjetController> | null = null;
let serviceWorkerRegistrationPromise: Promise<ServiceWorkerRegistration> | null = null;
let keepAliveTimer: number | null = null;

function isHttp2ProblemHost(hostname: string, blockedHosts: Set<string>): boolean {
  const h = hostname.toLowerCase().trim();
  if (blockedHosts.has(h)) return true;
  return HTTP2_INCOMPATIBLE_HOST_SUFFIXES.some((suffix) => h === suffix || h.endsWith('.' + suffix));
}

function sanitizeHeadersForHttp2(
  headers: Array<[string, string]> | Record<string, string> | Iterable<[string, string]>,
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
    sanitized.push([key, String(rawVal)]);
  }
  return sanitized;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function bodyToBase64(body: any): Promise<string | null> {
  if (body == null) return null;
  if (typeof body === 'string') {
    const encoded = new TextEncoder().encode(body);
    return arrayBufferToBase64(encoded.buffer);
  }
  if (body instanceof ArrayBuffer) {
    return arrayBufferToBase64(body);
  }
  if (ArrayBuffer.isView(body)) {
    const slice = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
    return arrayBufferToBase64(slice as ArrayBuffer);
  }
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    return arrayBufferToBase64(await body.arrayBuffer());
  }
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
    const encoded = new TextEncoder().encode(body.toString());
    return arrayBufferToBase64(encoded.buffer);
  }
  if (typeof ReadableStream !== 'undefined' && (body instanceof ReadableStream || typeof body?.getReader === 'function')) {
    try {
      const buf = await new Response(body).arrayBuffer();
      return buf.byteLength > 0 ? arrayBufferToBase64(buf) : null;
    } catch {
      try {
        const reader = body.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            const u8 = value instanceof Uint8Array ? value : new Uint8Array(value);
            chunks.push(u8);
            total += u8.byteLength;
          }
        }
        if (total === 0) return null;
        const combined = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          combined.set(chunk, offset);
          offset += chunk.byteLength;
        }
        return arrayBufferToBase64(combined.buffer);
      } catch {
        return null;
      }
    }
  }
  if (typeof Request !== 'undefined' && body instanceof Request) {
    try {
      const buf = await body.arrayBuffer();
      return buf.byteLength > 0 ? arrayBufferToBase64(buf) : null;
    } catch {
      return null;
    }
  }
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    try {
      const buf = await new Response(body).arrayBuffer();
      return buf.byteLength > 0 ? arrayBufferToBase64(buf) : null;
    } catch {
      return null;
    }
  }
  if (typeof body === 'object') {
    try {
      const encoded = new TextEncoder().encode(JSON.stringify(body));
      return arrayBufferToBase64(encoded.buffer);
    } catch {
      return null;
    }
  }
  return null;
}

function extractYoutubeVideoIdFromRemote(remote: URL, bodyBytes?: ArrayBuffer | null): string | null {
  const host = remote.hostname.toLowerCase();
  if (host === 'youtu.be') {
    const seg = remote.pathname.split('/').filter(Boolean)[0];
    return seg && /^[a-zA-Z0-9_-]{6,20}$/.test(seg) ? seg : null;
  }
  if (!host.endsWith('youtube.com') && !host.endsWith('youtube-nocookie.com') && host !== 'youtubei.googleapis.com') {
    return null;
  }
  const v = remote.searchParams.get('v');
  if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
  const pm = remote.pathname.match(/^\/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{6,20})/);
  if (pm) return pm[1];
  if (
    bodyBytes &&
    bodyBytes.byteLength > 0 &&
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

async function bodyToEncoded(body: any): Promise<{ base64: string | null; bytes: ArrayBuffer | null }> {
  const base64 = await bodyToBase64(body);
  if (!base64) return { base64: null, bytes: null };
  try {
    const bin = atob(base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return { base64, bytes: arr.buffer };
  } catch {
    return { base64, bytes: null };
  }
}

async function fetchViaServerHttpFallback(
  remote: URL,
  method: string,
  body: any,
  headers: Array<[string, string]>,
  signal?: AbortSignal
): Promise<{ body: ArrayBuffer | null; headers: Array<[string, string]>; status: number; statusText: string }> {
  const { base64: bodyBase64, bytes: bodyBytes } = await bodyToEncoded(body);
  const host = remote.hostname.toLowerCase();
  const isYtHost = host.endsWith('youtube.com') || host.endsWith('youtu.be') || host.endsWith('youtube-nocookie.com') || host === 'youtubei.googleapis.com';
  const outboundHeaders: Array<[string, string]> = [...headers];

  if (isYtHost) {
    warmYouTubeBotguard();
    const isPlayerOrPage =
      remote.pathname === '/watch' ||
      remote.pathname.startsWith('/shorts/') ||
      remote.pathname.startsWith('/embed/') ||
      remote.pathname.includes('/youtubei/v1/player') ||
      remote.pathname.includes('/youtubei/v1/reel/reel_item_watch');
    if (isPlayerOrPage) {
      const vid = extractYoutubeVideoIdFromRemote(remote, bodyBytes);
      const poCtx = await getYouTubePoContextForVideo(vid);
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
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `HTTP fallback failed with status ${res.status}`);
  }

  const buf = await res.arrayBuffer();
  if (buf.byteLength < 4) {
    throw new Error('Invalid Scramjet HTTP fallback frame');
  }

  const view = new DataView(buf);
  const metaLen = view.getUint32(0, false);
  const metaJson = new TextDecoder().decode(new Uint8Array(buf, 4, metaLen));
  const meta = JSON.parse(metaJson) as {
    status: number;
    statusText: string;
    headers: Array<[string, string]>;
  };

  const payloadSlice = buf.slice(4 + metaLen);
  const isNullBody = NULL_BODY_STATUSES.has(meta.status) || method.toUpperCase() === 'HEAD';

  return {
    body: isNullBody ? null : payloadSlice,
    headers: Array.isArray(meta.headers) ? meta.headers : [],
    status: meta.status,
    statusText: meta.statusText || '',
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
    // Connect in the background without blocking Scramjet startup
    void this.ensureWispReady(false).catch(() => {});
  }

  async meta(): Promise<void> {
    if (typeof this.inner?.meta === 'function') {
      await this.inner.meta().catch(() => {});
    }
  }

  async request(remote: URL, method: string, body: any, headers: any, signal?: AbortSignal): Promise<any> {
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
    const cleanHeaders = sanitizeHeadersForHttp2(requestHeaders, 'GET');

    if (this.needsReconnect || !this.inner?.client) {
      let closed = false;
      let sendQueue: any[] = [];
      let realSend: ((data: any) => void) | null = null;
      let realClose: ((code?: number, reason?: string) => void) | null = null;

      void this.ensureWispReady(true).then((ok) => {
        if (closed) return;
        if (!ok || !this.inner) {
          try { onerror?.(new Error('Wisp WebSocket transport is currently unavailable.')); } catch {}
          try { onclose?.(1006, 'Wisp unavailable'); } catch {}
          return;
        }
        try {
          const [s, c] = this.inner.connect(url, protocols, cleanHeaders, onopen, onmessage, onclose, onerror);
          realSend = s;
          realClose = c;
          for (const queued of sendQueue) {
            s?.(queued);
          }
          sendQueue = [];
        } catch (err) {
          this.needsReconnect = true;
          this.wispCooldownUntil = Date.now() + 8000;
          try { onerror?.(err); } catch {}
          try { onclose?.(1006, 'Wisp connect failed'); } catch {}
        }
      });

      return [
        (data: any) => {
          if (realSend) realSend(data);
          else if (!closed) sendQueue.push(data);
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
      try { onerror?.(err); } catch {}
      try { onclose?.(1006, 'Wisp connect failed'); } catch {}
      return [() => {}, () => {}];
    }
  }
}

function getConfiguredWispUrl(): string {
  const env = (import.meta as any).env || {};
  const configured = String(env.VITE_WISP_URL || '').trim();
  const backendOrigin = String(env.VITE_BACKEND_URL || '').trim();

  let url: URL;
  try {
    url = new URL(configured || backendOrigin || window.location.origin, window.location.origin);
  } catch {
    throw new Error('VITE_WISP_URL or VITE_BACKEND_URL must be a valid URL.');
  }

  if (url.protocol === 'https:') url.protocol = 'wss:';
  else if (url.protocol === 'http:') url.protocol = 'ws:';

  if (url.protocol !== 'wss:' && url.protocol !== 'ws:') {
    throw new Error('VITE_WISP_URL must use the ws://, wss://, http://, or https:// protocol.');
  }

  if (!configured) {
    url.pathname = '/wisp/';
    url.search = '';
    url.hash = '';
  } else {
    if (!url.pathname || url.pathname === '/') {
      url.pathname = '/wisp/';
    } else if (!url.pathname.endsWith('/')) {
      url.pathname = `${url.pathname}/`;
    }
  }

  if (url.protocol === 'ws:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    url.protocol = 'wss:';
  }

  return url.href;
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
    const timeout = window.setTimeout(() => finish(false), timeoutMs);

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      if (socket) {
        try {
          if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
            socket.close(1000, 'Wisp endpoint probed');
          }
        } catch {}
      }
      resolve(ok);
    };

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

function loadScript(src: string): Promise<void> {
  const cached = loadedScripts.get(src);
  if (cached) return cached;

  const pending = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = false;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load Scramjet runtime file: ${src}`));
    document.head.appendChild(script);
  });

  loadedScripts.set(src, pending);
  pending.catch(() => loadedScripts.delete(src));
  return pending;
}

function waitForServiceWorkerController(registration?: ServiceWorkerRegistration, timeoutMs = 10000): Promise<ServiceWorker> {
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

    const poll = window.setInterval(check, 100);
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
    serviceWorkerRegistrationPromise = navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    }).catch((error) => {
      serviceWorkerRegistrationPromise = null;
      throw error;
    });
  }
  return serviceWorkerRegistrationPromise;
}

async function initializeController(): Promise<ScramjetController> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    throw new Error('This browser does not support service workers required by Scramjet.');
  }

  const wisp = getConfiguredWispUrl();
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
  }) as ScramjetController;

  // Guard RPC request handler against stale/retired frame prefixes throwing "No frame found for request"
  const rawMethods = (controller as any)?.methods;
  if (rawMethods && typeof rawMethods.request === 'function') {
    const origRequest = rawMethods.request.bind(controller);
    rawMethods.request = async (data: any) => {
      try {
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
  if (keepAliveTimer === null) {
    keepAliveTimer = window.setInterval(() => {
      navigator.serviceWorker.controller?.postMessage('keepalive');
    }, 15000);
  }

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

function normalizeTargetUrl(targetUrl: string): string {
  let url: URL;
  try {
    url = new URL(targetUrl, window.location.href);
  } catch {
    throw new Error('The game URL is invalid.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Scramjet only supports HTTP and HTTPS targets.');
  }

  try {
    return enforceSafeSearchOffUrl(url).href;
  } catch {
    return url.href;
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

  const normalizedUrl = normalizeTargetUrl(targetUrl);
  try {
    const u = new URL(normalizedUrl);
    if (u.hostname.toLowerCase().includes('youtube') || u.hostname.toLowerCase() === 'youtu.be') {
      warmYouTubeBotguard();
    }
  } catch {}
  const controller = await getController();
  if (activeLaunchTokens.get(iframe) !== launchToken || !iframe.isConnected) {
    return { proxiedSrc: '' };
  }

  iframe.setAttribute(
    'allow',
    'fullscreen; autoplay; gamepad; clipboard-write; clipboard-read; encrypted-media; picture-in-picture; microphone; camera; display-capture; web-share'
  );
  iframe.setAttribute('allowfullscreen', 'true');
  iframe.setAttribute('loading', 'eager');

  const previousCleanup = activeFrameListeners.get(iframe);
  previousCleanup?.();

  const previousFrame = activeFrames.get(iframe);
  if (previousFrame) {
    scheduleFrameRemoval(previousFrame);
    activeFrames.delete(iframe);
  }

  const frame = controller.createFrame(iframe);
  activeFrames.set(iframe, frame);
  const onLoad = () => callbacks?.onNavigate?.(normalizedUrl);
  iframe.addEventListener('load', onLoad);
  activeFrameListeners.set(iframe, () => {
    iframe.removeEventListener('load', onLoad);
  });

  frame.go(normalizedUrl);
  return { proxiedSrc: iframe.src };
}

function scheduleFrameRemoval(frame: ScramjetFrame): void {
  const existingTimer = pendingFrameRemovals.get(frame);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }
  // Keep frame registered briefly so in-flight subresources/beacons do not hit "No frame found for request"
  const timerId = window.setTimeout(() => {
    pendingFrameRemovals.delete(frame);
    if (!controllerPromise) return;
    void controllerPromise
      .then((controller) => {
        const index = controller.frames.indexOf(frame);
        if (index !== -1) controller.frames.splice(index, 1);
      })
      .catch(() => {});
  }, 5000);
  pendingFrameRemovals.set(frame, timerId);
}

export function cleanupScramjetFrame(iframe: HTMLIFrameElement | null): void {
  if (!iframe) return;

  activeLaunchTokens.set(iframe, (activeLaunchTokens.get(iframe) || 0) + 1);
  activeFrameListeners.get(iframe)?.();
  activeFrameListeners.delete(iframe);

  if (iframe.isConnected) {
    try {
      iframe.src = 'about:blank';
    } catch {}
  }

  const frame = activeFrames.get(iframe);
  if (frame) {
    scheduleFrameRemoval(frame);
    activeFrames.delete(iframe);
  }
}
