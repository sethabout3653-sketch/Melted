import { enforceSafeSearchOffUrl } from '../utils/safeSearchOff';

export interface SethjetFrameCallbacks {
  onNavigate?: (url: string, title?: string) => void;
  onOpenNewTab?: (url: string) => void;
}

const SETHJET_PREFIX = '/sethjet/';
const SETHJET_HTTP_PREFIX = '/sethjet-http/';
const RH_YT_SID_STORAGE_KEY = 'rh_youtube_sid_v1';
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

export function isYoutubeTargetUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    const h = u.hostname.toLowerCase();
    return (
      h === 'youtube.com' ||
      h.endsWith('.youtube.com') ||
      h === 'youtu.be' ||
      h === 'youtube-nocookie.com' ||
      h.endsWith('.youtube-nocookie.com')
    );
  } catch {
    return false;
  }
}

function getOrCreatePersistedYoutubeSid(): string {
  const fallbackSid = 'f0000000000000000000000000000001';
  if (typeof window === 'undefined') return fallbackSid;
  try {
    const existing = (window.localStorage.getItem(RH_YT_SID_STORAGE_KEY) || '').trim().toLowerCase();
    if (/^[a-f0-9]{32}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const generated = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    window.localStorage.setItem(RH_YT_SID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return fallbackSid;
  }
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
 * Registers SethJet's Service Worker (Wisp + Epoxy + Scramjet/SethJet Interop) in the background
 * without blocking or causing reload loops.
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
        const controlling = await waitForSwActivation(reg, 1200);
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
 * Resolves the full proxied URL:
 * - YouTube URLs use fresh Rammerhead (never-expiring persisted session) when supported
 * - All other sites use SethJet HTTP/Edge proxy directly without flicker or lag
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

  // Ensure persistent YouTube session & robust header forwarding without lag
  const origin = getSafeBrowserOrigin();

  if (isYoutubeTargetUrl(cleanUrl)) {
    try {
      const sid = getOrCreatePersistedYoutubeSid();
      const apiUrl = `${origin}/api/rh/youtube-session?sid=${encodeURIComponent(sid)}&url=${encodeURIComponent(cleanUrl)}`;
      const res = await fetch(apiUrl, { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; sessionId?: string; launchUrl?: string };
        if (data?.ok && data.launchUrl) {
          if (data.sessionId && /^[a-f0-9]{32}$/i.test(data.sessionId)) {
            try {
              window.localStorage.setItem(RH_YT_SID_STORAGE_KEY, data.sessionId.toLowerCase());
            } catch {}
          }
          if (/^https?:\/\//i.test(data.launchUrl)) {
            return data.launchUrl;
          }
          return `${origin}${data.launchUrl.startsWith('/') ? '' : '/'}${data.launchUrl}`;
        }
      }
    } catch {}
  }

  return `${origin}${SETHJET_HTTP_PREFIX}${encodeURIComponent(cleanUrl)}`;
}

const activeFrameListeners = new WeakMap<HTMLIFrameElement, () => void>();
const activeLaunchTokens = new WeakMap<HTMLIFrameElement, number>();

/**
 * Launches a target URL into an iframe using Rammerhead (YouTube only) or SethJet.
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

  void initSethjet();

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
      let currentRealUrl = targetUrl;
      try {
        const frameHref = iframe.contentWindow?.location?.href;
        const extracted = frameHref ? extractUrlFromSethjetSrc(frameHref) : null;
        if (extracted) currentRealUrl = extracted;
      } catch {}
      callbacks?.onNavigate?.(currentRealUrl);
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
 * Extracts the real upstream target URL from a SethJet / Scramjet / Rammerhead proxied src.
 */
export function extractUrlFromSethjetSrc(rawSrc: string): string | null {
  if (!rawSrc) return null;
  try {
    // Check Rammerhead pattern /<32-hex>/<url>
    const rhMatch = rawSrc.match(/\/[a-f0-9]{32}\/(https?:\/\/.+)$/i);
    if (rhMatch && rhMatch[1]) {
      return rhMatch[1];
    }

    for (const prefix of [SETHJET_HTTP_PREFIX, SETHJET_PREFIX, '/scramjet/', '/sj/', '/uv/', '/service/']) {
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
