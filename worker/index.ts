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
import { onRequest as scramjetHttpFallback } from '../functions/api/scramjet-http-fallback';
import { onRequest as movieServerStream } from '../functions/api/movie-server/stream/[[path]]';
import { onRequest as movieServerSubtitles } from '../functions/api/movie-server/subtitles/[[path]]';
import { onRequest as movieServerCaption } from '../functions/api/movie-server/caption';
import { onRequest as movieServerProxy } from '../functions/api/movie-server/proxy';
import { onRequest as musicHandler } from '../functions/api/music/[[path]]';
import { onRequest as ytBrowse } from '../functions/api/yt-browse';
import { onRequest as ytStream } from '../functions/api/yt-stream';
import { onRequest as ytBgInit } from '../functions/api/yt-bg-init';
import { onRequest as ytBgToken } from '../functions/api/yt-bg-token';
import { proxyFirebaseAuthRequest } from '../functions/utils/firebaseAuthProxy';
import { SignalingHub } from './signalingHub';
import { handleWispRequest } from './wispServer';
import { handleVlessTunnelRequest } from './vlessTunnel';

import { handleScramjetCookieEndpoint, handleScramjetEdgeProxy } from './scramjetEdgeProxy';

export { SignalingHub };

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  SIGNALING_HUB: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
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
  PROXYIP?: string;
  UUID?: string;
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
  { pattern: /^\/api\/raw\/(.+)\/?$/, handler: ({ request, params }) => raw({ request, params: { filename: params.filename } }) },
  { pattern: /^\/api\/ugs\/(.+)\/?$/, handler: ({ request, params }) => ugs({ request, params: { path: params.filename } }) },
  { pattern: /^\/api\/ckv\/(.+)\/?$/, handler: ({ request, params }) => ckv({ request, params: { path: params.filename } }) },
  { pattern: /^\/api\/cover\/(.+)\/?$/, handler: ({ request, params }) => cover({ request, params: { path: params.filename } }) },
  { pattern: /^\/api\/proxy-stream\/?$/, handler: proxyStream },
  { pattern: /^\/api\/proxy-image\/?$/, handler: proxyImage },
  { pattern: /^\/api\/movie-server\/stream\/(.+)\/?$/, handler: ({ request, params }) => movieServerStream({ request, params: { path: params.filename } }) },
  { pattern: /^\/api\/movie-server\/subtitles\/(.+)\/?$/, handler: ({ request, params }) => movieServerSubtitles({ request, params: { path: params.filename } }) },
  { pattern: /^\/api\/movie-server\/caption\/?$/, handler: ({ request }) => movieServerCaption({ request }) },
  { pattern: /^\/api\/movie-server\/proxy\/?$/, handler: ({ request }) => movieServerProxy({ request }) },
  { pattern: /^\/api\/music\/(.+)\/?$/, handler: ({ request, params }) => musicHandler({ request, params: { path: params.filename } }) },
  { pattern: /^\/api\/esrb\/image\/?$/, handler: ({ request }) => esrbImage({ request }) },
  { pattern: /^\/api\/esrb\/ratings\/?$/, handler: ({ request, env }) => esrbRatings({ request, env: env as unknown as Record<string, string | undefined> }) },
  { pattern: /^\/api\/webrtc\/ice-servers\/?$/, handler: ({ request, env }) => webrtcIceServers({ request, env: env as unknown as Record<string, string | undefined> }) },
  { pattern: /^\/api\/epg\/now-next\/?$/, handler: epgNowNext },
  { pattern: /^\/api\/scramjet-http-fallback\/?$/, handler: scramjetHttpFallback },
  { pattern: /^\/api\/ai\/models\/?$/, handler: ({ request, env }) => aiModels({ request, env }) },
  { pattern: /^\/api\/ai\/assistant\/vision\/?$/, handler: ({ request, env }) => aiAssistantVision({ request, env }) },
  { pattern: /^\/api\/ai\/assistant\/file\/?$/, handler: ({ request, env }) => aiAssistantVision({ request, env }) },
  { pattern: /^\/api\/ai\/assistant\/stream\/?$/, handler: ({ request, env }) => aiAssistantStream({ request, env }) },
  { pattern: /^\/api\/ai\/assistant\/?$/, handler: ({ request, env }) => aiAssistant({ request, env }) },
  { pattern: /^\/api\/yt-browse\/?$/, handler: ytBrowse },
  { pattern: /^\/api\/yt-stream\/?$/, handler: ytStream },
  { pattern: /^\/api\/yt-bg-init\/?$/, handler: ytBgInit },
  { pattern: /^\/api\/yt-bg-token\/?$/, handler: ytBgToken },
  {
    pattern: /^\/api\/yt-po-cache\/?$/,
    handler: async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      }),
  },
];

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil(promise: Promise<any>): void }): Promise<Response> {
    try {
      const url = new URL(request.url);
      const reqPath = url.pathname || '';
      const waitUntil = ctx?.waitUntil ? ctx.waitUntil.bind(ctx) : undefined;

      if (
        reqPath === '/ws-db' ||
        reqPath === '/ws-db/' ||
        reqPath.startsWith('/api/ws-db/') ||
        reqPath === '/api/watch-history' ||
        reqPath === '/api/watch-history/'
      ) {
        const hub = env.SIGNALING_HUB.get(env.SIGNALING_HUB.idFromName('global'));
        return hub.fetch(request);
      }

      if (reqPath === '/wisp' || reqPath === '/wisp/' || reqPath.startsWith('/wisp/')) {
        return handleWispRequest(request, env);
      }

      const vlessResponse = await handleVlessTunnelRequest(request, env);
      if (vlessResponse) {
        return vlessResponse;
      }

      if (reqPath === '/__scramjet_cookie') {
        return handleScramjetCookieEndpoint(request, env);
      }

      if (reqPath.startsWith('/scramjet-http/')) {
        return handleScramjetEdgeProxy(request, env, waitUntil);
      }

      for (const { pattern, handler } of routes) {
        const match = reqPath.match(pattern);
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

        const params: Record<string, string> = match[1] ? { filename: decodeURIComponent(match[1]) } : {};
        const response = await handler({ request, env, params });
        if (response.status === 101) return response;

        const headers = new Headers(response.headers);
        headers.set('Access-Control-Allow-Origin', '*');
        headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        if (!reqPath.startsWith('/__/auth/') && !reqPath.startsWith('/__/firebase/')) {
          headers.set('X-Frame-Options', 'ALLOWALL');
        }
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      }

      if (reqPath.startsWith('/api/')) {
        return new Response(JSON.stringify({ error: `API route ${request.method} ${reqPath} not found` }), {
          status: 404,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }

      // If /scramjet/<target> reaches Worker directly without Service Worker controlling,
      // cleanly 307 redirect once to /scramjet-http/<target> (zero flicker or JS loop).
      if (reqPath.startsWith('/scramjet/') && !/\.(js|wasm|map|css)$/i.test(reqPath)) {
        const rest = reqPath.slice('/scramjet/'.length);
        return Response.redirect(`${url.origin}/scramjet-http/${rest}${url.search}`, 307);
      }

      // Prevent escaped navigations or search form submissions inside Scramjet frames from hitting SPA fallback
      const isInternalStatic =
        reqPath.startsWith('/scramjet/') ||
        reqPath.startsWith('/scram/') ||
        reqPath.startsWith('/controller/') ||
        reqPath.startsWith('/utils/') ||
        reqPath.startsWith('/wisp') ||
        reqPath.startsWith('/proxy-transports/') ||
        reqPath.startsWith('/libcurl/') ||
        reqPath === '/sw.js' ||
        reqPath === '/scramjet.sw.js' ||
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
        const matchedPrefix = referer.includes('/scramjet-http/')
          ? '/scramjet-http/'
          : referer.includes('/scramjet/')
            ? '/scramjet/'
            : '';
        if (matchedPrefix) {
          try {
            const refUrl = new URL(referer);
            const encoded = refUrl.pathname.slice(refUrl.pathname.indexOf(matchedPrefix) + matchedPrefix.length);
            const decodedUpstream = decodeURIComponent(encoded);
            if (/^https?:\/\//i.test(decodedUpstream)) {
              const base = new URL(decodedUpstream);
              const resolved = new URL(reqPath + url.search, base.origin);
              return Response.redirect(`${url.origin}/scramjet-http/${encodeURIComponent(resolved.href)}`, 307);
            }
          } catch {}
        }
      }

      if (!env?.ASSETS?.fetch) {
        return new Response('Assets binding unavailable', { status: 404 });
      }

      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status === 101) return assetRes;
      const assetHeaders = new Headers(assetRes.headers);
      if (reqPath === '/sw.js' || reqPath === '/scramjet.sw.js' || reqPath === '/scramjet/scramjet.sw.js') {
        assetHeaders.set('Service-Worker-Allowed', '/');
        assetHeaders.set('Content-Type', 'application/javascript; charset=utf-8');
        assetHeaders.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (reqPath.endsWith('.wasm')) {
        assetHeaders.set('Content-Type', 'application/wasm');
        assetHeaders.set('Cache-Control', 'public, max-age=604800');
      } else if (reqPath.startsWith('/assets/') && !reqPath.startsWith('/assets/cloaks/')) {
        assetHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (
        reqPath.startsWith('/scram/') ||
        reqPath.startsWith('/controller/') ||
        reqPath.startsWith('/utils/') ||
        reqPath.startsWith('/proxy-transports/') ||
        reqPath.startsWith('/libcurl/')
      ) {
        assetHeaders.set('Cache-Control', 'public, max-age=604800');
      } else if (reqPath === '/esrb-cache.json' || reqPath === '/epg-cache.json') {
        assetHeaders.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      } else if (/\.(png|svg|ico|webp|woff2)$/i.test(reqPath)) {
        assetHeaders.set('Cache-Control', 'public, max-age=604800');
      } else if (reqPath === '/' || reqPath === '/index.html') {
        assetHeaders.set('Cache-Control', 'public, max-age=0, must-revalidate');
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
    } catch (err: any) {
      return new Response(
        JSON.stringify({ ok: false, error: String(err?.message || err || 'Worker request failed') }),
        {
          status: 500,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
          },
        }
      );
    }
  },
};
