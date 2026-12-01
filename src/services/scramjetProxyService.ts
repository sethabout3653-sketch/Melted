import { enforceSafeSearchOffUrl } from '../utils/safeSearchOff';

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

const loadedScripts = new Map<string, Promise<void>>();
const activeFrameListeners = new WeakMap<HTMLIFrameElement, () => void>();
const activeLaunchTokens = new WeakMap<HTMLIFrameElement, number>();
const activeFrames = new WeakMap<HTMLIFrameElement, ScramjetFrame>();
let controllerPromise: Promise<ScramjetController> | null = null;
let serviceWorkerRegistrationPromise: Promise<ServiceWorkerRegistration> | null = null;
let keepAliveTimer: number | null = null;

function getConfiguredWispUrl(): string {
  const env = (import.meta as any).env || {};
  const configured = String(env.VITE_WISP_URL || '').trim();
  const backendOrigin = String(env.VITE_BACKEND_URL || '').trim();

  let url: URL;
  try {
    url = new URL(configured || backendOrigin || window.location.origin);
  } catch {
    throw new Error('VITE_WISP_URL or VITE_BACKEND_URL must be a valid URL.');
  }

  if (!configured) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'ws:' && url.protocol !== 'wss:') {
      throw new Error('The configured backend URL cannot be used for Wisp.');
    }
    url.pathname = '/wisp/';
    url.search = '';
    url.hash = '';
    url.protocol = url.protocol === 'https:' || url.protocol === 'wss:' ? 'wss:' : 'ws:';
  }

  if (url.protocol !== 'wss:' && url.protocol !== 'ws:') {
    throw new Error('VITE_WISP_URL must use the ws:// or wss:// protocol.');
  }
  if (url.protocol === 'ws:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Use wss:// for remote Wisp servers.');
  }

  return url.href;
}

function verifyWispEndpoint(wispUrl: string, timeoutMs = 7000): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const socket = new WebSocket(wispUrl);
    let settled = false;
    const timeout = window.setTimeout(() => {
      finish(new Error('Wisp WebSocket handshake timed out.'));
    }, timeoutMs);

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      if (error) {
        try { socket.close(); } catch {}
        reject(error);
      } else {
        socket.close(1000, 'Wisp endpoint verified');
        resolve();
      }
    };

    socket.addEventListener('open', () => finish(), { once: true });
    socket.addEventListener('error', () => finish(new Error('Wisp endpoint did not accept a WebSocket upgrade.')), { once: true });
    socket.addEventListener('close', () => {
      if (!settled) finish(new Error('Wisp endpoint closed before completing its WebSocket handshake.'));
    }, { once: true });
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

function waitForServiceWorkerController(timeoutMs = 10000): Promise<ServiceWorker> {
  const expectedScriptUrl = new URL('/sw.js', window.location.origin).href;
  const currentController = navigator.serviceWorker.controller;
  if (currentController?.scriptURL === expectedScriptUrl) {
    return Promise.resolve(currentController);
  }

  return new Promise<ServiceWorker>((resolve, reject) => {
    const onControllerChange = () => {
      const controller = navigator.serviceWorker.controller;
      if (!controller || controller.scriptURL !== expectedScriptUrl) return;
      window.clearTimeout(timeout);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      resolve(controller);
    };

    const timeout = window.setTimeout(() => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      reject(new Error('Scramjet service worker did not take control of this page. Reload and try again.'));
    }, timeoutMs);

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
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
  await verifyWispEndpoint(wisp);
  await registerScramjetServiceWorker();
  await navigator.serviceWorker.ready;
  const serviceworker = await waitForServiceWorkerController();
  await loadScript('/scram/scramjet.js');
  await loadScript('/controller/controller.api.js');
  await loadScript('/utils/scramjet-utils.js');

  const Controller = (window as any).$scramjetController?.Controller;
  if (typeof Controller !== 'function') {
    throw new Error('Scramjet controller bundle did not initialize.');
  }

  const epoxyModuleUrl = new URL('/epoxy/index.mjs', window.location.origin).href;
  const { default: EpoxyTransport } = await import(/* @vite-ignore */ epoxyModuleUrl);
  const controller = new Controller({
    serviceworker,
    transport: new EpoxyTransport({ wisp, wisp_v2: false }),
    config: SCRAMJET_CONFIG,
  }) as ScramjetController;

  await waitWithTimeout(controller.wait(), 10000, 'Scramjet controller initialization timed out.');
  if (keepAliveTimer === null) {
    keepAliveTimer = window.setInterval(() => {
      navigator.serviceWorker.controller?.postMessage('keepalive');
    }, 15000);
  }

  return controller;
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

export function cleanupScramjetFrame(iframe: HTMLIFrameElement | null): void {
  if (!iframe) return;

  activeLaunchTokens.set(iframe, (activeLaunchTokens.get(iframe) || 0) + 1);
  activeFrameListeners.get(iframe)?.();
  activeFrameListeners.delete(iframe);

  const frame = activeFrames.get(iframe);
  if (frame && controllerPromise) {
    void controllerPromise.then((controller) => {
      const index = controller.frames.indexOf(frame);
      if (index !== -1) controller.frames.splice(index, 1);
    }).catch(() => {});
  }
  activeFrames.delete(iframe);

  if (iframe.isConnected) {
    try {
      iframe.src = 'about:blank';
    } catch {}
  }
}
