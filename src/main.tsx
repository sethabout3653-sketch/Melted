import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installWasmWebSocketGuard } from './utils/wasmWsGuard.ts';
import './index.css';

// Install wasm-bindgen WebSocket guard before any proxy WASM transports load
installWasmWebSocketGuard();

// Hide and suppress Maximum update depth exceeded, media play interruption, and proxy transport errors
if (typeof window !== 'undefined') {
  const isIgnorableProxyError = (val: unknown): boolean => {
    const text = typeof val === 'string' ? val : (val as any)?.message || (val as any)?.stack || String(val || '');
    return (
      text.includes('Hyper client') ||
      text.includes('GoAway') ||
      text.includes('Http2') ||
      text.includes('libcurl-transport') ||
      text.includes('epoxy-transport') ||
      text.includes('wbindgen') ||
      text.includes('closure invoked after being dropped') ||
      text.includes('sendrequest') ||
      text.includes('Assuming <form> element') ||
      text.includes('extraneous query parameter') ||
      text.includes('detected quirky document structure parsing') ||
      text.includes('Maximum update depth exceeded') ||
      text.includes('ResizeObserver') ||
      text.includes('The play() request was interrupted')
    );
  };

  const origConsoleError = console.error;
  console.error = (...args: any[]) => {
    if (args.some(isIgnorableProxyError)) return;
    origConsoleError.apply(console, args);
  };

  const origConsoleWarn = console.warn;
  console.warn = (...args: any[]) => {
    if (args.some(isIgnorableProxyError)) return;
    origConsoleWarn.apply(console, args);
  };

  window.addEventListener('error', (event) => {
    if (isIgnorableProxyError(event?.message) || isIgnorableProxyError(event?.error)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  window.addEventListener('unhandledrejection', (event) => {
    if (isIgnorableProxyError(event?.reason)) {
      event.preventDefault();
      event.stopImmediatePropagation?.();
    }
  }, true);
}

const SCRAMJET_SW_VERSION = 'v3.0.0-alpha.1-r1';

async function autoCleanScramjet(version: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const KEY = 'scramjet_sw_version';
  try {
    if (window.localStorage.getItem(KEY) === version) return false;
  } catch {
    return false;
  }

  let hadStaleSw = false;
  let hadStaleCaches = false;

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      hadStaleSw = registrations.length > 0;
      await Promise.all(registrations.map((reg) => reg.unregister().catch(() => false)));
    }
  } catch {}

  try {
    if ('caches' in window) {
      const cacheKeys = await caches.keys();
      hadStaleCaches = cacheKeys.length > 0;
      await Promise.all(cacheKeys.map((key) => caches.delete(key).catch(() => false)));
    }
  } catch {}

  try {
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      const scramjetDbs = dbs
        .map((db) => db.name)
        .filter((name): name is string => Boolean(name && /scramjet|bare|epoxy|libcurl/i.test(name)));
      await Promise.all(
        scramjetDbs.map(
          (name) =>
            new Promise<void>((resolve) => {
              try {
                const req = indexedDB.deleteDatabase(name);
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
                req.onblocked = () => resolve();
              } catch {
                resolve();
              }
            })
        )
      );
    }
  } catch {}

  try {
    window.localStorage.setItem(KEY, version);
  } catch {}

  const isPerfLite =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('perf-lite');

  if ((hadStaleSw || hadStaleCaches) && !isPerfLite) {
    window.location.reload();
    return true;
  }

  return false;
}

// Self-healing bundle update: disabled auto-reload on low-memory/Echo Show/Chromebook
// devices to prevent random mid-session restarts when caches are evicted.
function initBundleAutoUpdate(): void {
  if (typeof window === 'undefined') return;
  const isPerfLite = document.documentElement.classList.contains('perf-lite');
  if (isPerfLite) return;
  const KEY = 'frost_bundle_last_reload';
  const check = async (): Promise<void> => {
    if (document.hidden) return;
    try {
      const res = await fetch('/index.html?__v=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const html = await res.text();
      const remote = new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]));
      if (!remote.size) return;
      const local = new Set(
        [...document.querySelectorAll('script[src^="/assets/"], link[href^="/assets/"]')].map((el) =>
          new URL((el as HTMLScriptElement).src || (el as HTMLLinkElement).href, window.location.href).pathname
        )
      );
      const stale = [...remote].some((p) => !local.has(p));
      if (!stale) return;
      // Never force-reload while user is actively viewing media or playing a game
      if (document.fullscreenElement || document.querySelector('iframe[data-frosthub-embed="true"]')) return;
      const last = Number(sessionStorage.getItem(KEY) || '0');
      if (Date.now() - last < 300_000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
      window.location.reload();
    } catch {}
  };
  window.setTimeout(() => void check(), 30_000);
  window.setInterval(() => void check(), 300_000);
}
initBundleAutoUpdate();

// Keep-alive ping so the hosted server stays warm without draining low-power devices when hidden.
function initKeepAlivePing(): void {
  if (typeof window === 'undefined') return;
  const INTERVAL_MS = 90 * 1000;
  let lastPing = 0;
  const ping = () => {
    if (document.hidden) return;
    const now = Date.now();
    if (now - lastPing < 45_000) return;
    lastPing = now;
    fetch('/api/health', { cache: 'no-store', keepalive: true }).catch(() => {});
  };
  ping();
  window.setInterval(ping, INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastPing >= INTERVAL_MS) {
      ping();
    }
  });
}
initKeepAlivePing();

let isNestedFrostHubEmbed = false;
try {
  isNestedFrostHubEmbed =
    typeof window !== 'undefined' &&
    window !== window.top &&
    window.frameElement?.getAttribute?.('data-frosthub-embed') === 'true';
} catch {}

if (isNestedFrostHubEmbed) {
  createRoot(document.getElementById('root')!).render(
    <div className="w-screen h-screen bg-[#05070c] text-white flex flex-col items-center justify-center p-6 text-center select-none">
      <p className="text-sm font-bold text-slate-200">
        This page could not load inside the proxy frame.
      </p>
      <p className="text-xs text-slate-400 mt-1.5 max-w-sm">
        Use the reload button above or navigate to a valid URL.
      </p>
    </div>
  );
} else {
  void (async () => {
    const reloading = await Promise.race<boolean>([
      autoCleanScramjet(SCRAMJET_SW_VERSION),
      new Promise<boolean>((resolve) => window.setTimeout(() => resolve(false), 2000)),
    ]).catch(() => false);
    if (reloading) return;

    createRoot(document.getElementById('root')!).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    );
  })();
}
