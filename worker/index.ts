import { onRequest as health } from '../functions/api/health';
import { onRequest as raw } from '../functions/api/raw/[filename]';
import { onRequest as ugs } from '../functions/api/ugs/[[path]]';
import { onRequest as ckv } from '../functions/api/ckv/[[path]]';
import { onRequest as cover } from '../functions/api/cover/[[path]]';
import { onRequest as proxyStream } from '../functions/api/proxy-stream';
import { onRequest as proxyImage } from '../functions/api/proxy-image';
import { onRequest as epgNowNext } from '../functions/api/epg/now-next';
import { onRequest as aiModels } from '../functions/api/ai/models';
import { onRequest as aiAssistantVision } from '../functions/api/ai/assistant/vision';
import { onRequest as aiAssistant } from '../functions/api/ai/assistant';
import { onRequest as aiAssistantStream } from '../functions/api/ai/assistant/stream';
import { onRequest as esrbImage } from '../functions/api/esrb/image';
import { onRequest as esrbRatings } from '../functions/api/esrb/ratings';
import { onRequest as webrtcIceServers } from '../functions/api/webrtc/ice-servers';
import { proxyFirebaseAuthRequest } from '../functions/utils/firebaseAuthProxy';
import { SignalingHub } from './signalingHub';
import { handleWispRequest } from './wispServer';

export { SignalingHub };

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  SIGNALING_HUB: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
  SETHJET_COOKIES?: {
    get(key: string, type: 'json'): Promise<unknown>;
    put(key: string, value: string): Promise<void>;
  };
  OPENROUTER_API_KEY?: string;
  AI_GATEWAY_API_KEY?: string;
  VERCEL_AI_GATEWAY_API_KEY?: string;
  VITE_OPENROUTER_API_KEY?: string;
  OPENROUTER_KEY?: string;
  CLOUDFLARE_TURN_TOKEN_ID?: string;
  CLOUDFLARE_TURN_API_TOKEN?: string;
  METERED_TURN_DOMAIN?: string;
  METERED_TURN_API_KEY?: string;
  TURN_URLS?: string;
  VITE_TURN_URLS?: string;
  TURN_USERNAME?: string;
  VITE_TURN_USERNAME?: string;
  TURN_CREDENTIAL?: string;
  VITE_TURN_CREDENTIAL?: string;
}

type Handler = (context: { request: Request; env: Env; params: Record<string, string> }) => Promise<Response>;

const routes: Array<{ pattern: RegExp; handler: Handler }> = [
  { pattern: /^\/api\/health\/?$/, handler: health },
  { pattern: /^\/__\/auth(?:\/.*)?$/, handler: ({ request }) => proxyFirebaseAuthRequest(request) },
  { pattern: /^\/__\/firebase(?:\/.*)?$/, handler: ({ request }) => proxyFirebaseAuthRequest(request) },
  {
    pattern: /^\/(?:api\/dictionary|api\/cloudflare-bulldozer[^/]*)\/?$/,
    handler: async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      }),
  },
  { pattern: /^\/api\/raw\/(.+)\/?$/, handler: ({ params }) => raw({ params: { filename: params.filename } }) },
  { pattern: /^\/api\/ugs\/(.+)\/?$/, handler: ({ request, params }) => ugs({ request, params: { path: params.filename } }) },
  { pattern: /^\/api\/ckv\/(.+)\/?$/, handler: ({ request, params }) => ckv({ request, params: { path: params.filename } }) },
  { pattern: /^\/api\/cover\/(.+)\/?$/, handler: ({ request, params }) => cover({ request, params: { path: params.filename } }) },
  { pattern: /^\/api\/proxy-stream\/?$/, handler: proxyStream },
  { pattern: /^\/api\/proxy-image\/?$/, handler: proxyImage },
  { pattern: /^\/api\/esrb\/image\/?$/, handler: ({ request }) => esrbImage({ request }) },
  { pattern: /^\/api\/esrb\/ratings\/?$/, handler: ({ request, env }) => esrbRatings({ request, env }) },
  { pattern: /^\/api\/webrtc\/ice-servers\/?$/, handler: ({ request, env }) => webrtcIceServers({ request, env }) },
  { pattern: /^\/api\/epg\/now-next\/?$/, handler: epgNowNext },
  { pattern: /^\/api\/ai\/models\/?$/, handler: ({ request, env }) => aiModels({ request, env }) },
  { pattern: /^\/api\/ai\/assistant\/vision\/?$/, handler: ({ request, env }) => aiAssistantVision({ request, env }) },
  { pattern: /^\/api\/ai\/assistant\/file\/?$/, handler: ({ request, env }) => aiAssistantVision({ request, env }) },
  { pattern: /^\/api\/ai\/assistant\/stream\/?$/, handler: ({ request, env }) => aiAssistantStream({ request, env }) },
  { pattern: /^\/api\/ai\/assistant\/?$/, handler: ({ request, env }) => aiAssistant({ request, env }) },
];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (
      url.pathname === '/ws-db' ||
      url.pathname === '/ws-db/' ||
      url.pathname.startsWith('/api/ws-db/')
    ) {
      const hub = env.SIGNALING_HUB.get(env.SIGNALING_HUB.idFromName('global'));
      return hub.fetch(request);
    }

    if (
      url.pathname === '/wisp' ||
      url.pathname === '/wisp/' ||
      url.pathname.startsWith('/wisp/')
    ) {
      return handleWispRequest(request, env);
    }

    for (const { pattern, handler } of routes) {
      const match = url.pathname.match(pattern);
      if (!match) continue;

      if (request.method === 'OPTIONS') {
        return new Response(null, {
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': '*',
            'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
          },
        });
      }

      const params = match[1] ? { filename: decodeURIComponent(match[1]) } : {};
      const response = await handler({ request, env, params });
      if (response.status === 101) return response;

      const headers = new Headers(response.headers);
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
      if (!url.pathname.startsWith('/__/auth/') && !url.pathname.startsWith('/__/firebase/')) {
        headers.set('X-Frame-Options', 'ALLOWALL');
      }
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }

    if (url.pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: `API route ${request.method} ${url.pathname} not found` }), {
        status: 404,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    const reqPath = url.pathname || '';
    if ((reqPath.startsWith('/sethjet/') || reqPath.startsWith('/sethjet-http/')) && !/\.(js|wasm|map|css)$/i.test(reqPath)) {
      const rest = reqPath.indexOf('/sethjet-http/') === 0 ? reqPath.slice('/sethjet-http/'.length) : reqPath.slice('/sethjet/'.length);
      const serverUrl = '/sethjet-http/' + rest + url.search;
      return new Response(
        '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Loading SethJet...</title></head><body style="margin:0;background:#090d16;color:#e2e8f0;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;"><script>(async function(){try{if("serviceWorker"in navigator){var reg=await navigator.serviceWorker.register("/sethjet/sethjet.sw.js",{scope:"/"});if(reg.active&&!navigator.serviceWorker.controller){location.reload();return;}}}catch{}location.replace(' + JSON.stringify(serverUrl) + ');})();</script><div>Connecting SethJet Proxy...</div></body></html>',
        { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache, no-store, must-revalidate' } }
      );
    }

    // Prevent escaped navigations or search form submissions inside SethJet frames from hitting FrostHub SPA fallback
    const isInternalStatic =
      reqPath.startsWith('/sethjet/') ||
      reqPath === '/sj-sw.js' ||
      reqPath === '/sethjet.sw.js' ||
      reqPath.startsWith('/assets/') ||
      reqPath.startsWith('/embed/') ||
      reqPath.startsWith('/__/auth/') ||
      reqPath.startsWith('/__/firebase/') ||
      reqPath.startsWith('/api/dictionary') ||
      reqPath.startsWith('/api/cloudflare-bulldozer') ||
      reqPath === '/favicon.ico' ||
      reqPath === '/manifest.webmanifest' ||
      reqPath === '/apple-touch-icon.png' ||
      url.searchParams.has('frosthub_auth_bridge') ||
      url.searchParams.has('authType') ||
      url.searchParams.has('apiKey');

    if (!isInternalStatic) {
      const referer = request.headers.get('referer') || '';
      if (referer && referer.includes('/sethjet/')) {
        try {
          const refUrl = new URL(referer);
          const encoded = refUrl.pathname.slice(refUrl.pathname.indexOf('/sethjet/') + '/sethjet/'.length);
          const decodedUpstream = decodeURIComponent(encoded);
          if (/^https?:\/\//i.test(decodedUpstream)) {
            const base = new URL(decodedUpstream);
            const resolved = new URL(url.pathname + url.search, base.origin);
            return Response.redirect(`${url.origin}/sethjet/${encodeURIComponent(resolved.href)}`, 307);
          }
        } catch {}
      }

      if (url.searchParams.has('q') || reqPath === '/search' || reqPath.startsWith('/search/')) {
        const qStr = url.search || `?q=${encodeURIComponent(url.searchParams.get('q') || '')}`;
        return Response.redirect(`${url.origin}/sethjet/${encodeURIComponent(`https://duckduckgo.com/${qStr}`)}`, 307);
      }
    }

    const assetRes = await env.ASSETS.fetch(request);
    if (assetRes.status === 101) return assetRes;
    const assetHeaders = new Headers(assetRes.headers);
    if (reqPath === '/sethjet/sethjet.sw.js' || reqPath === '/sj-sw.js' || reqPath === '/sethjet.sw.js') {
      assetHeaders.set('Service-Worker-Allowed', '/');
      assetHeaders.set('Content-Type', 'application/javascript; charset=utf-8');
      assetHeaders.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (reqPath.endsWith('.wasm')) {
      assetHeaders.set('Content-Type', 'application/wasm');
    }
    if (!assetHeaders.has('Access-Control-Allow-Origin')) {
      assetHeaders.set('Access-Control-Allow-Origin', '*');
    }
    if (!assetHeaders.has('Cross-Origin-Resource-Policy')) {
      assetHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    assetHeaders.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers: assetHeaders,
    });
  },
};
