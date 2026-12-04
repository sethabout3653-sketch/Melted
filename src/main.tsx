import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FrostHubLogo } from './components/FrostHubLogo.tsx';
import { completeAuthBridgePopup, isAuthBridgePopup, notifyAuthBridgeReady } from './services/firebase.ts';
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

const FrostHubAuthBridgeScreen: React.FC = () => {
  const [status, setStatus] = useState<'ready' | 'loading' | 'done' | 'error'>('ready');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const handleLaunch = async () => {
    setStatus('loading');
    setErrorMsg('');
    try {
      await completeAuthBridgePopup();
      setStatus('done');
    } catch (err: any) {
      setStatus('error');
      setErrorMsg(err?.message || 'Google Sign-In could not complete.');
    }
  };

  useEffect(() => {
    notifyAuthBridgeReady();
    const timer = window.setTimeout(() => {
      void handleLaunch();
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen w-full bg-[#090d16] text-white flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0f1626] p-6 shadow-2xl space-y-5 text-center">
        <div className="flex justify-center">
          <FrostHubLogo size="md" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-base font-bold text-white">Frosted Google Sign-In</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {status === 'loading'
              ? 'Connecting your Google account to Frosted...'
              : status === 'done'
                ? 'Signed in! Returning you to Frosted...'
                : 'Continue with your Google account to sync your Frosted profile across sessions.'}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          disabled={status === 'loading' || status === 'done'}
          onClick={() => void handleLaunch()}
          className="w-full py-2.5 px-4 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
        >
          {status === 'loading' ? 'Signing in...' : 'Continue with Google'}
        </button>
      </div>
    </div>
  );
};

let isNestedFrostHubEmbed = false;
try {
  isNestedFrostHubEmbed =
    typeof window !== 'undefined' &&
    window !== window.top &&
    window.frameElement?.getAttribute?.('data-frosthub-embed') === 'true';
} catch {}

if (isAuthBridgePopup()) {
  createRoot(document.getElementById('root')!).render(<FrostHubAuthBridgeScreen />);
} else if (isNestedFrostHubEmbed) {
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
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
