import { BareMuxConnection, type BareHeaders, type BareTransport, type TransferrableResponse } from '@mercuryworkshop/bare-mux';
import {
  fetchViaServerHttpFallback,
  getConfiguredWispUrl,
  loadScript,
  normalizeTargetUrl,
  registerScramjetServiceWorker,
  sanitizeHeadersForHttp2,
  waitForServiceWorkerController,
} from './scramjetProxyService';
import { getYouTubePoContextForVideo, warmYouTubeBotguard } from './ytBotguardService';

export interface UltravioletFrameCallbacks {
  onNavigate?: (url: string, title?: string) => void;
  onFrameCrash?: (url: string) => void;
}

const VALID_HEADER_NAME_REGEX = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
const ACTIVE_LAUNCH_TOKENS = new WeakMap<HTMLIFrameElement, number>();
const ACTIVE_FRAME_CLEANUPS = new WeakMap<HTMLIFrameElement, () => void>();

let bareMuxInitPromise: Promise<BareMuxConnection> | null = null;
let uvConfigPromise: Promise<any> | null = null;
let lastSwPoSyncKey = '';

function isYouTubeHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim();
  return (
    h === 'youtube.com' ||
    h.endsWith('.youtube.com') ||
    h === 'youtu.be' ||
    h.endsWith('.youtu.be') ||
    h === 'youtube-nocookie.com' ||
    h.endsWith('.youtube-nocookie.com') ||
    h === 'youtubei.googleapis.com' ||
    h === 'googlevideo.com' ||
    h.endsWith('.googlevideo.com')
  );
}

function extractVideoIdForPo(remote: URL, headers?: BareHeaders): string | null {
  const v = remote.searchParams.get('v');
  if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
  const match = remote.pathname.match(/^\/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{6,20})/);
  if (match) return match[1];
  const ref = headers?.referer || headers?.Referer;
  const refStr = Array.isArray(ref) ? ref[0] : ref;
  if (refStr) {
    try {
      const refUrl = new URL(refStr);
      const rv = refUrl.searchParams.get('v');
      if (rv && /^[a-zA-Z0-9_-]{6,20}$/.test(rv)) return rv;
      const rm = refUrl.pathname.match(/^\/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{6,20})/);
      if (rm) return rm[1];
    } catch {}
  }
  return null;
}

function entriesToBareHeaders(entries: Array<[string, string]>): BareHeaders {
  const result: BareHeaders = {};
  const cookies: string[] = [];

  for (const [rawKey, rawVal] of entries) {
    const key = String(rawKey || '').toLowerCase().trim();
    if (!key || !VALID_HEADER_NAME_REGEX.test(key)) continue;
    const val = String(rawVal ?? '').replace(/[\r\n]+/g, ' ');
    if (key === 'set-cookie') {
      cookies.push(val);
      continue;
    }
    const existing = result[key];
    if (typeof existing === 'string') {
      result[key] = `${existing}, ${val}`;
    } else {
      result[key] = val;
    }
  }

  if (cookies.length === 1) {
    result['set-cookie'] = cookies[0];
  } else if (cookies.length > 1) {
    result['set-cookie'] = cookies;
  }

  return result;
}

function syncBotguardContextToServiceWorker(visitorData: string, poToken: string): void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return;
  const syncKey = `${visitorData}:${poToken}`;
  if (!visitorData || !poToken || syncKey === lastSwPoSyncKey) return;
  lastSwPoSyncKey = syncKey;
  try {
    navigator.serviceWorker.controller.postMessage({
      type: 'FROST_YT_PO_CONTEXT',
      visitorData,
      poToken,
    });
  } catch {}
}

class FrostYoutubeUvTransport implements BareTransport {
  public ready = true;
  private epoxyClient: any = null;
  private epoxyInitPromise: Promise<any> | null = null;

  private async getEpoxyClient(): Promise<any | null> {
    if (this.epoxyClient) return this.epoxyClient;
    if (!this.epoxyInitPromise) {
      this.epoxyInitPromise = (async () => {
        try {
          const wisp = await getConfiguredWispUrl();
          const epoxyModuleUrl = new URL('/epoxy/index.mjs', window.location.origin).href;
          const epoxyModule = await import(/* @vite-ignore */ epoxyModuleUrl);
          const EpoxyTransport = epoxyModule?.default;
          if (typeof EpoxyTransport !== 'function') return null;
          const client = new EpoxyTransport({ wisp, wisp_v2: false });
          await client.init?.();
          this.epoxyClient = client;
          return client;
        } catch {
          return null;
        } finally {
          if (!this.epoxyClient) {
            this.epoxyInitPromise = null;
          }
        }
      })();
    }
    return this.epoxyInitPromise;
  }

  async init(): Promise<void> {
    this.ready = true;
  }

  meta(): Record<string, unknown> {
    return {};
  }

  async request(
    remote: URL,
    method: string,
    body: BodyInit | null,
    headers: BareHeaders,
    signal: AbortSignal | undefined
  ): Promise<TransferrableResponse> {
    const cleanHeaders = sanitizeHeadersForHttp2(headers || {}, method);

    // Ensure every YouTube / GoogleVideo request routed via UV carries an active BotGuard WebPO context
    if (isYouTubeHost(remote.hostname)) {
      warmYouTubeBotguard();
      const videoId = extractVideoIdForPo(remote, headers);
      const poCtx = await getYouTubePoContextForVideo(videoId, { timeoutMs: 2500 }).catch(() => null);
      if (poCtx?.poToken && !cleanHeaders.some(([k]) => k === 'x-yt-potoken')) {
        cleanHeaders.push(['x-yt-potoken', poCtx.poToken]);
      }
      if (poCtx?.visitorData && !cleanHeaders.some(([k]) => k === 'x-yt-visitor-data')) {
        cleanHeaders.push(['x-yt-visitor-data', poCtx.visitorData]);
      }
      if (poCtx?.visitorData && poCtx?.poToken) {
        syncBotguardContextToServiceWorker(poCtx.visitorData, poCtx.poToken);
      }
    }

    const res = await fetchViaServerHttpFallback(remote, method, body, cleanHeaders, signal);
    const bareHeaders = entriesToBareHeaders(res.headers || []);
    const isNullBody = NULL_BODY_STATUSES.has(res.status) || method.toUpperCase() === 'HEAD';

    return {
      body: isNullBody ? new ArrayBuffer(0) : (res.body ?? new ArrayBuffer(0)),
      headers: bareHeaders,
      status: res.status,
      statusText: res.statusText || '',
    };
  }

  connect(
    url: URL,
    protocols: string[],
    requestHeaders: BareHeaders,
    onopen: (protocol: string) => void,
    onmessage: (data: Blob | ArrayBuffer | string) => void,
    onclose: (code: number, reason: string) => void,
    onerror: (error: string) => void
  ): [(data: Blob | ArrayBuffer | string) => void, (code: number, reason: string) => void] {
    let closed = false;
    let queuedMessages: Array<Blob | ArrayBuffer | string> = [];
    let realSend: ((data: Blob | ArrayBuffer | string) => void) | null = null;
    let realClose: ((code?: number, reason?: string) => void) | null = null;

    const cleanHeaders: Record<string, string> = {};
    for (const [k, v] of sanitizeHeadersForHttp2(requestHeaders || {}, 'GET')) {
      cleanHeaders[k] = v;
    }

    void this.getEpoxyClient().then((client) => {
      if (closed) return;
      if (!client) {
        try {
          onerror('WebSocket transport unavailable');
        } catch {}
        try {
          onclose(1006, 'WebSocket transport unavailable');
        } catch {}
        return;
      }
      try {
        const [sendFn, closeFn] = client.connect(
          url,
          protocols,
          cleanHeaders,
          onopen,
          onmessage,
          onclose,
          onerror
        );
        realSend = sendFn;
        realClose = closeFn;
        for (const msg of queuedMessages) {
          if (closed) break;
          sendFn?.(msg);
        }
        queuedMessages = [];
      } catch (err: any) {
        try {
          onerror(String(err?.message || err || 'WebSocket connect failed'));
        } catch {}
        try {
          onclose(1006, 'WebSocket connect failed');
        } catch {}
      }
    });

    return [
      (data) => {
        if (realSend) realSend(data);
        else if (!closed && queuedMessages.length < 128) queuedMessages.push(data);
      },
      (code, reason) => {
        closed = true;
        queuedMessages = [];
        realClose?.(code, reason);
      },
    ];
  }
}

async function ensureUltravioletConfig(): Promise<any> {
  if (!uvConfigPromise) {
    uvConfigPromise = (async () => {
      await loadScript('/uv/uv.bundle.js');
      await loadScript('/uv/uv.config.js');
      const cfg = (window as any).__uv$config;
      if (!cfg || typeof cfg.encodeUrl !== 'function') {
        throw new Error('Ultraviolet configuration failed to load.');
      }
      return cfg;
    })().catch((err) => {
      uvConfigPromise = null;
      throw err;
    });
  }
  return uvConfigPromise;
}

async function ensureBareMuxTransport(): Promise<BareMuxConnection | null> {
  if (typeof SharedWorker === 'undefined') {
    return null;
  }
  if (!bareMuxInitPromise) {
    bareMuxInitPromise = (async () => {
      const conn = new BareMuxConnection('/baremux/worker.js');
      const transport = new FrostYoutubeUvTransport();
      await conn.setRemoteTransport(transport, 'frost-youtube-uv-transport');
      return conn;
    })().catch((err) => {
      bareMuxInitPromise = null;
      throw err;
    });
  }
  return bareMuxInitPromise;
}

export async function ensureUltravioletReady(): Promise<any> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    throw new Error('This browser does not support service workers required by Ultraviolet.');
  }

  warmYouTubeBotguard();

  const [uvConfig] = await Promise.all([
    ensureUltravioletConfig(),
    (async () => {
      const reg = await registerScramjetServiceWorker();
      await navigator.serviceWorker.ready;
      await waitForServiceWorkerController(reg);
      await ensureBareMuxTransport().catch(() => null);
    })(),
  ]);

  const poCtx = await getYouTubePoContextForVideo(null, { timeoutMs: 2500 }).catch(() => null);
  if (poCtx?.visitorData && poCtx?.poToken) {
    syncBotguardContextToServiceWorker(poCtx.visitorData, poCtx.poToken);
  }

  return uvConfig;
}

export function warmUltraviolet(): void {
  if (typeof window === 'undefined') return;
  void ensureUltravioletReady().catch(() => {});
}

export async function getUltravioletProxiedUrl(targetUrl: string): Promise<string> {
  const normalizedUrl = normalizeTargetUrl(targetUrl);
  const uvConfig = await ensureUltravioletReady();
  const prefix = String(uvConfig.prefix || '/uv/service/');
  return `${prefix}${uvConfig.encodeUrl(normalizedUrl)}`;
}

function enforceSameFrameNavigationInUvDom(
  iframe: HTMLIFrameElement,
  uvConfig: any
): void {
  try {
    const win = iframe.contentWindow as any;
    const doc = iframe.contentDocument;
    if (!win || !doc) return;

    doc.querySelectorAll('a[target="_blank"], a[target="_new"], a[target="_top"], a[target="_parent"]').forEach((el) => {
      el.setAttribute('target', '_self');
    });

    const origOpen = win.open;
    if (typeof origOpen === 'function' && !(origOpen as any).__uvSameFrameWrapped) {
      const wrappedOpen = function (this: any, url?: string | URL) {
        const raw = url instanceof URL ? url.href : typeof url === 'string' ? url.trim() : '';
        if (raw) {
          try {
            const normalized = normalizeTargetUrl(raw);
            const prefix = String(uvConfig.prefix || '/uv/service/');
            iframe.src = `${prefix}${uvConfig.encodeUrl(normalized)}`;
            return win;
          } catch {}
        }
        return null;
      };
      (wrappedOpen as any).__uvSameFrameWrapped = true;
      win.open = wrappedOpen;
    }
  } catch {}
}

export async function launchInUltravioletFrame(
  iframe: HTMLIFrameElement,
  targetUrl: string,
  callbacks?: UltravioletFrameCallbacks
): Promise<{ proxiedSrc: string }> {
  if (!iframe) throw new Error('No iframe provided to launch Ultraviolet.');

  const launchToken = (ACTIVE_LAUNCH_TOKENS.get(iframe) || 0) + 1;
  ACTIVE_LAUNCH_TOKENS.set(iframe, launchToken);

  ACTIVE_FRAME_CLEANUPS.get(iframe)?.();
  ACTIVE_FRAME_CLEANUPS.delete(iframe);

  const normalizedUrl = normalizeTargetUrl(targetUrl);
  const uvConfig = await ensureUltravioletReady();

  if (ACTIVE_LAUNCH_TOKENS.get(iframe) !== launchToken || !iframe.isConnected) {
    return { proxiedSrc: '' };
  }

  const prefix = String(uvConfig.prefix || '/uv/service/');
  const proxiedSrc = `${prefix}${uvConfig.encodeUrl(normalizedUrl)}`;

  iframe.setAttribute(
    'allow',
    'fullscreen; autoplay; gamepad; clipboard-write; clipboard-read; encrypted-media; picture-in-picture; web-share'
  );
  iframe.setAttribute('allowfullscreen', 'true');

  const sandboxAttr = iframe.getAttribute('sandbox');
  if (sandboxAttr !== null) {
    const tokens = new Set(sandboxAttr.split(/\s+/).filter(Boolean));
    tokens.add('allow-scripts');
    tokens.add('allow-same-origin');
    iframe.setAttribute('sandbox', Array.from(tokens).join(' '));
  }

  const onLoad = () => {
    if (ACTIVE_LAUNCH_TOKENS.get(iframe) !== launchToken) return;
    enforceSameFrameNavigationInUvDom(iframe, uvConfig);

    try {
      if (!iframe.contentWindow || iframe.contentWindow.closed) {
        callbacks?.onFrameCrash?.(normalizedUrl);
        return;
      }
    } catch {
      callbacks?.onFrameCrash?.(normalizedUrl);
      return;
    }

    let title: string | undefined;
    try {
      title = iframe.contentDocument?.title?.trim() || undefined;
    } catch {}
    callbacks?.onNavigate?.(normalizedUrl, title);
  };

  iframe.addEventListener('load', onLoad);
  ACTIVE_FRAME_CLEANUPS.set(iframe, () => {
    iframe.removeEventListener('load', onLoad);
  });

  iframe.src = proxiedSrc;
  return { proxiedSrc };
}

export function cleanupUltravioletFrame(iframe: HTMLIFrameElement | null): void {
  if (!iframe) return;
  ACTIVE_LAUNCH_TOKENS.set(iframe, (ACTIVE_LAUNCH_TOKENS.get(iframe) || 0) + 1);
  ACTIVE_FRAME_CLEANUPS.get(iframe)?.();
  ACTIVE_FRAME_CLEANUPS.delete(iframe);

  try {
    const doc = iframe.contentDocument;
    if (doc) {
      doc.querySelectorAll('video, audio').forEach((el: any) => {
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
