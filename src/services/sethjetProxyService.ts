import { enforceSafeSearchOffUrl } from '../utils/safeSearchOff';

export interface SethjetFrameCallbacks {
  onNavigate?: (url: string, title?: string) => void;
  onOpenNewTab?: (url: string) => void;
}

const SETHJET_PREFIX = '/sethjet/';
const SETHJET_HTTP_PREFIX = '/sethjet-http/';
let swInitPromise: Promise<boolean> | null = null;
let swCheckedWithoutController = false;

function getSafeBrowserOrigin(): string {
  if (typeof window === 'undefined' || !window.location) return '';
  const origin = window.location.origin;
  if (!origin || origin === 'null' || window.location.protocol === 'about:') {
    return '';
  }
  return origin.replace(/\/+$/, '');
}

export function normalizeTargetProtocolSlashes(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^https:\/+([^/])/i, 'https://$1')
    .replace(/^http:\/+([^/])/i, 'http://$1');
}

function isSwControlling(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.serviceWorker?.controller);
}

function waitForSwActivation(reg: ServiceWorkerRegistration, timeoutMs = 1500): Promise<boolean> {
  if (isSwControlling()) {
    return Promise.resolve(true);
  }

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };

    const timer = window.setTimeout(() => {
      finish(isSwControlling());
    }, timeoutMs);

    const onControllerChange = () => {
      if (isSwControlling()) {
        swCheckedWithoutController = false;
        finish(true);
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange, { once: true });

    const trackWorker = (sw: ServiceWorker | null) => {
      if (!sw) return;
      if (sw.state === 'activated' && isSwControlling()) {
        finish(true);
        return;
      }
      sw.addEventListener('statechange', () => {
        if (isSwControlling()) {
          finish(true);
        } else if (sw.state === 'redundant' && !reg.active) {
          finish(false);
        }
      });
    };

    trackWorker(reg.installing || reg.waiting || reg.active);
  });
}

/**
 * Registers and activates the SethJet Service Worker (Wisp + Epoxy + Rust WASM AST Rewriter).
 * Returns true if the Service Worker is actively controlling this window; false if blocked/unavailable
 * (in which case SethJet automatically uses its server-side /sethjet-http/ engine).
 */
export async function initSethjet(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }

  if (isSwControlling()) {
    swCheckedWithoutController = false;
    return true;
  }

  if (swCheckedWithoutController) {
    return false;
  }

  if (swInitPromise) {
    return swInitPromise;
  }

  swInitPromise = (async () => {
    const swCandidates = ['/sethjet/sethjet.sw.js', '/sj-sw.js'];
    for (const swUrl of swCandidates) {
      try {
        const reg = await navigator.serviceWorker.register(swUrl, {
          scope: '/',
          updateViaCache: 'none',
        });
        if (!reg.active) {
          await reg.update().catch(() => {});
        }
        const controlling = await waitForSwActivation(reg, 1500);
        if (controlling || isSwControlling()) {
          swCheckedWithoutController = false;
          return true;
        }
      } catch (err) {
        console.warn(`[SethJet] SW unavailable (${swUrl}), using server fallback:`, err);
      }
    }
    const hasCtrl = isSwControlling();
    if (!hasCtrl) {
      swCheckedWithoutController = true;
    }
    return hasCtrl;
  })().finally(() => {
    swInitPromise = null;
  });

  return swInitPromise;
}

/**
 * Resolves the full proxied SethJet URL for a target URL.
 */
export async function getSethjetProxiedUrl(targetUrl: string): Promise<string> {
  if (!targetUrl) return '';

  let cleanUrl = normalizeTargetProtocolSlashes(targetUrl);
  if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
    cleanUrl = cleanUrl.startsWith('//') ? `https:${cleanUrl}` : `https://${cleanUrl}`;
  }

  try {
    cleanUrl = enforceSafeSearchOffUrl(new URL(cleanUrl)).href;
  } catch {}

  const origin = getSafeBrowserOrigin();
  const prefix = isSwControlling() ? SETHJET_PREFIX : SETHJET_HTTP_PREFIX;
  return `${origin}${prefix}${encodeURIComponent(cleanUrl)}`;
}

const activeFrameListeners = new WeakMap<HTMLIFrameElement, () => void>();
const activeLaunchTokens = new WeakMap<HTMLIFrameElement, number>();

/**
 * Launches a target URL into an iframe using the SethJet proxy engine.
 */
export async function launchInSethjetFrame(
  iframe: HTMLIFrameElement,
  targetUrl: string,
  callbacks?: SethjetFrameCallbacks
): Promise<{ proxiedSrc: string }> {
  if (!iframe) {
    throw new Error('No iframe provided to launchInSethjetFrame');
  }

  const launchToken = (activeLaunchTokens.get(iframe) || 0) + 1;
  activeLaunchTokens.set(iframe, launchToken);

  // Ensure SethJet Service Worker is active before navigating iframe
  await initSethjet();

  if (activeLaunchTokens.get(iframe) !== launchToken || !iframe.isConnected) {
    return { proxiedSrc: '' };
  }

  // Assign a unique frame name required by SethJet sub-iframe boundary tracking
  if (!iframe.name || !iframe.name.startsWith('sethjet-frame-')) {
    iframe.name = `sethjet-frame-${Math.random().toString(36).slice(2, 10)}`;
  }

  const proxiedUrl = await getSethjetProxiedUrl(targetUrl);

  if (activeLaunchTokens.get(iframe) !== launchToken || !iframe.isConnected) {
    return { proxiedSrc: '' };
  }

  iframe.setAttribute(
    'allow',
    'fullscreen; autoplay; gamepad; clipboard-write; clipboard-read; encrypted-media; picture-in-picture; microphone; camera; display-capture; web-share'
  );
  iframe.setAttribute('allowfullscreen', 'true');
  iframe.setAttribute('loading', 'eager');

  // Clean up any previous listener attached to this iframe
  const prevCleanup = activeFrameListeners.get(iframe);
  if (prevCleanup) {
    prevCleanup();
    activeFrameListeners.delete(iframe);
  }

  const onMessage = (ev: MessageEvent) => {
    if (!ev.data || ev.data.type !== 'SETHJET_NAV') return;
    try {
      if (iframe.contentWindow && ev.source && ev.source !== iframe.contentWindow) {
        return;
      }
      if (ev.data.url) {
        callbacks?.onNavigate?.(String(ev.data.url), ev.data.title ? String(ev.data.title) : undefined);
      }
    } catch {}
  };

  const onLoadHandler = () => {
    try {
      callbacks?.onNavigate?.(targetUrl);
    } catch {}
  };

  window.addEventListener('message', onMessage);
  iframe.addEventListener('load', onLoadHandler, { once: true });

  activeFrameListeners.set(iframe, () => {
    window.removeEventListener('message', onMessage);
    iframe.removeEventListener('load', onLoadHandler);
  });

  iframe.src = proxiedUrl;

  return {
    proxiedSrc: proxiedUrl,
  };
}

/**
 * Resets a SethJet iframe cleanly when navigating away (preserves session & cookies).
 */
export function cleanupSethjetFrame(iframe: HTMLIFrameElement | null): void {
  if (!iframe) return;
  activeLaunchTokens.set(iframe, (activeLaunchTokens.get(iframe) || 0) + 1);
  const prevCleanup = activeFrameListeners.get(iframe);
  if (prevCleanup) {
    prevCleanup();
    activeFrameListeners.delete(iframe);
  }
  if (iframe.isConnected) {
    try {
      iframe.src = 'about:blank';
    } catch {}
  }
}

/**
 * Extracts the real upstream target URL from a SethJet proxied src or location.
 */
export function extractUrlFromSethjetSrc(rawSrc: string): string | null {
  if (!rawSrc) return null;
  try {
    for (const prefix of [SETHJET_HTTP_PREFIX, SETHJET_PREFIX]) {
      const idx = rawSrc.indexOf(prefix);
      if (idx !== -1) {
        let encoded = rawSrc.slice(idx + prefix.length);
        const qIdx = encoded.indexOf('?');
        if (qIdx !== -1) encoded = encoded.slice(0, qIdx);
        const hIdx = encoded.indexOf('#');
        if (hIdx !== -1) encoded = encoded.slice(0, hIdx);
        const decoded = decodeURIComponent(encoded);
        if (/^https?:\/\//i.test(decoded)) {
          return decoded;
        }
      }
    }
    if (/^https?:\/\//i.test(rawSrc) && !rawSrc.includes(SETHJET_PREFIX) && !rawSrc.includes(SETHJET_HTTP_PREFIX)) {
      return rawSrc;
    }
  } catch {}
  return null;
}
