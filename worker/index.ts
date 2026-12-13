import { SignalingHub } from './signalingHub';
import { isWebSocketUpgrade, resolveRoomName } from './wsProxy';

export { SignalingHub };

interface Env {
  ASSETS?: { fetch(request: Request): Promise<Response> };
  SIGNALING_HUB?: {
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
  COBALT_API_URL?: string;
  COBALT_API_KEY?: string;
  COBALT_ONLY?: string;
  // Optional tunnel origin (cloudflared -> local server). When set, movie
  // API requests are proxied there so extraction runs from the local
  // residential IP instead of Cloudflare egress (many providers block CF IPs).
  API_ORIGIN?: string;
}

type HandlerContext = { request: Request; env: Env; params: Record<string, string> };
type Handler = (context: HandlerContext) => Promise<Response>;

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

const routes: Array<{ pattern: RegExp; handler: Handler }> = [
  {
    pattern: /^\/api\/health\/?$/,
    handler: async () => (await import('../functions/api/health')).onRequest(),
  },
  {
    pattern: /^\/__\/auth(?:\/.*)?$/,
    handler: async ({ request }) => (await import('../functions/utils/firebaseAuthProxy')).proxyFirebaseAuthRequest(request),
  },
  {
    pattern: /^\/__\/firebase(?:\/.*)?$/,
    handler: async ({ request }) => (await import('../functions/utils/firebaseAuthProxy')).proxyFirebaseAuthRequest(request),
  },
  {
    pattern: /^\/(?:api\/dictionary|api\/cloudflare-bulldozer[^/]*)\/?$/,
    handler: async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      }),
  },
  {
    pattern: /^\/api\/raw\/(.+)\/?$/,
    handler: async ({ request, params }) =>
      (await import('../functions/api/raw/[filename]')).onRequest({ request, params: { filename: params.filename } }),
  },
  {
    pattern: /^\/api\/ugs\/(.+)\/?$/,
    handler: async ({ request, params }) =>
      (await import('../functions/api/ugs/[[path]]')).onRequest({ request, params: { path: params.filename } }),
  },
  {
    pattern: /^\/api\/ckv\/(.+)\/?$/,
    handler: async ({ request, params }) =>
      (await import('../functions/api/ckv/[[path]]')).onRequest({ request, params: { path: params.filename } }),
  },
  {
    pattern: /^\/api\/cover\/(.+)\/?$/,
    handler: async ({ request, params }) =>
      (await import('../functions/api/cover/[[path]]')).onRequest({ request, params: { path: params.filename } }),
  },
  {
    pattern: /^\/api\/upload(?:\/(.+))?\/?$/,
    handler: async ({ request, params }) =>
      (await import('../functions/api/upload')).onRequest({ request, params: { path: params.filename } }),
  },
  {
    pattern: /^\/api\/proxy-stream\/?$/,
    handler: async ({ request }) => (await import('../functions/api/proxy-stream')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/proxy-image\/?$/,
    handler: async ({ request }) => (await import('../functions/api/proxy-image')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/movie-server\/providers\/?$/,
    handler: async ({ request }) => (await import('../functions/api/movie-server/providers')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/movie-server\/stream-events\/(.+)\/?$/,
    handler: async ({ request, params }) =>
      (await import('../functions/api/movie-server/stream-events/[[path]]')).onRequest({
        request,
        params: { path: params.filename },
      }),
  },
  {
    pattern: /^\/api\/movie-server\/stream\/(.+)\/?$/,
    handler: async ({ request, params }) =>
      (await import('../functions/api/movie-server/stream/[[path]]')).onRequest({ request, params: { path: params.filename } }),
  },
  {
    pattern: /^\/api\/movie-server\/subtitles\/(.+)\/?$/,
    handler: async ({ request, params }) =>
      (await import('../functions/api/movie-server/subtitles/[[path]]')).onRequest({ request, params: { path: params.filename } }),
  },
  {
    pattern: /^\/api\/movie-server\/caption\/?$/,
    handler: async ({ request }) => (await import('../functions/api/movie-server/caption')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/movie-server\/proxy\/?$/,
    handler: async ({ request }) => (await import('../functions/api/movie-server/proxy')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/music\/(.+)\/?$/,
    handler: async ({ request, env, params }) =>
      (await import('../functions/api/music/[[path]]')).onRequest({
        request,
        env: env as unknown as Record<string, string | undefined>,
        params: { path: params.filename },
      }),
  },
  {
    pattern: /^\/api\/esrb\/image\/?$/,
    handler: async ({ request }) => (await import('../functions/api/esrb/image')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/esrb\/ratings\/?$/,
    handler: async ({ request, env }) =>
      (await import('../functions/api/esrb/ratings')).onRequest({ request, env: env as unknown as Record<string, string | undefined> }),
  },
  {
    pattern: /^\/api\/webrtc\/ice-servers\/?$/,
    handler: async ({ request, env }) =>
      (await import('../functions/api/webrtc/ice-servers')).onRequest({ request, env: env as unknown as Record<string, string | undefined> }),
  },
  {
    pattern: /^\/api\/epg\/now-next\/?$/,
    handler: async ({ request }) => (await import('../functions/api/epg/now-next')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/scramjet-http-fallback\/?$/,
    handler: async ({ request }) => (await import('../functions/api/scramjet-http-fallback')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/ai\/models\/?$/,
    handler: async ({ request, env }) => (await import('../functions/api/ai/models')).onRequest({ request, env }),
  },
  {
    pattern: /^\/api\/ai\/assistant\/vision\/?$/,
    handler: async ({ request, env }) => (await import('../functions/api/ai/assistant/vision')).onRequest({ request, env }),
  },
  {
    pattern: /^\/api\/ai\/assistant\/file\/?$/,
    handler: async ({ request, env }) => (await import('../functions/api/ai/assistant/vision')).onRequest({ request, env }),
  },
  {
    pattern: /^\/api\/ai\/assistant\/stream\/?$/,
    handler: async ({ request, env }) => (await import('../functions/api/ai/assistant/stream')).onRequest({ request, env }),
  },
  {
    pattern: /^\/api\/ai\/assistant\/?$/,
    handler: async ({ request, env }) => (await import('../functions/api/ai/assistant')).onRequest({ request, env }),
  },
  {
    pattern: /^\/api\/yt-browse\/?$/,
    handler: async ({ request }) => (await import('../functions/api/yt-browse')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/yt-stream\/?$/,
    handler: async ({ request, env }) => (await import('../functions/api/yt-stream')).onRequest({ request, env, params: {} }),
  },
  {
    pattern: /^\/api\/yt-bg-init\/?$/,
    handler: async ({ request }) => (await import('../functions/api/yt-bg-init')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/yt-bg-token\/?$/,
    handler: async ({ request }) => (await import('../functions/api/yt-bg-token')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/steam-cover\/?$/,
    handler: async ({ request }) => (await import('../functions/api/steam-cover')).onRequest({ request }),
  },
  {
    pattern: /^\/api\/yt-invidious\/?$/,
    handler: async ({ request, env }) =>
      (await import('../functions/api/yt-invidious')).onRequest({ request, env: env as any, params: {} }),
  },
  {
    pattern: /^\/api\/yt-innertube\/(.+)\/?$/,
    handler: async ({ request, params }) =>
      (await import('../functions/api/yt-innertube/[[path]]')).onRequest({
        request,
        params: { path: params.filename },
      }),
  },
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
        if ((reqPath === '/ws-db' || reqPath === '/ws-db/') && request.method !== 'OPTIONS' && !isWebSocketUpgrade(request)) {
          return new Response('Expected WebSocket Upgrade', {
            status: 426,
            headers: {
              Upgrade: 'websocket',
              'Access-Control-Allow-Origin': '*',
            },
          });
        }
        if (!env?.SIGNALING_HUB) {
          return new Response(JSON.stringify({ error: 'SIGNALING_HUB binding unavailable' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
          });
        }
        const roomName = resolveRoomName(request);
        const hub = env.SIGNALING_HUB.get(env.SIGNALING_HUB.idFromName(roomName));
        return hub.fetch(request);
      }

      if (reqPath === '/wisp' || reqPath === '/wisp/' || reqPath.startsWith('/wisp/')) {
        const { handleWispRequest } = await import('./wispServer');
        return handleWispRequest(request, env);
      }

      if (reqPath === '/__scramjet_cookie') {
        const { handleScramjetCookieEndpoint } = await import('./scramjetEdgeProxy');
        return handleScramjetCookieEndpoint(request, env);
      }

      if (reqPath.startsWith('/scramjet-http/')) {
        const { handleScramjetEdgeProxy } = await import('./scramjetEdgeProxy');
        return handleScramjetEdgeProxy(request, env, waitUntil);
      }

      // Direct-embed shim for cfProtected sources: same-origin 302 to the
      // real embed URL (referrer becomes our origin; domain rotation stays
      // server-side in the registry).
      const embedMatch = reqPath.match(/^\/embed\/vidsrc\/(movie|tv)\/([^/]+)(?:\/([^/]+)\/([^/]+))?\/?$/);
      if (embedMatch) {
        const [, etype, eid, es, ee] = embedMatch;
        try {
          const { getDirectEmbedPayloadForProvider } = await import('../src/server/x8rrMoviesEngine');
          const payload = getDirectEmbedPayloadForProvider(
            'vidsrc',
            etype as 'movie' | 'tv',
            decodeURIComponent(eid),
            es ? decodeURIComponent(es) : undefined,
            ee ? decodeURIComponent(ee) : undefined
          );
          if (payload) return Response.redirect(payload.src, 302);
        } catch {}
        return new Response('Not found', { status: 404 });
      }

      const apiOrigin = (env as any)?.API_ORIGIN as string | undefined;
      if (apiOrigin && reqPath.startsWith('/api/movie-server/')) {
        const target = `${apiOrigin.replace(/\/+$/, '')}${reqPath}${url.search}`;
        // Host must be the tunnel hostname, not this Worker's host.
        const fwdHeaders = new Headers(request.headers);
        fwdHeaders.delete('host');
        const init: RequestInit = { method: request.method, headers: fwdHeaders, redirect: 'manual' };
        if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body;
        try {
          const upstream = await fetch(target, init);
          const headers = new Headers(upstream.headers);
          headers.set('Access-Control-Allow-Origin', '*');
          headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
          return new Response(NULL_BODY_STATUSES.has(upstream.status) ? null : upstream.body, {
            status: upstream.status,
            statusText: upstream.statusText,
            headers,
          });
        } catch {
          // Tunnel/local server unreachable — fall through to edge functions.
        }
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
        return new Response(NULL_BODY_STATUSES.has(response.status) ? null : response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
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
      // cleanly 307 redirect once to /scramjet-http/<target> so subresources never hit SPA fallback.
      if (reqPath.startsWith('/scramjet/') && reqPath.length > '/scramjet/'.length) {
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
      return new Response(NULL_BODY_STATUSES.has(assetRes.status) ? null : assetRes.body, {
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
