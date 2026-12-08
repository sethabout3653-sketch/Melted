import { CfHubCore } from '../worker/cfHubCore';
import {
  forwardToExternalWebSocket,
  isWebSocketUpgrade,
  resolveRoomName,
  toHttpProxyUrl,
} from '../worker/wsProxy';

// Cloudflare Pages Function: /ws-db Edge WebSocket Database & Signaling Server
// Coordinates clients through a bound Durable Object (SIGNALING_HUB), relays to an external
// WS_HUB_URL via fetch({ headers: { Upgrade: 'websocket' } }), or serves native Pages WebSocketPair.
interface PagesWsEnv {
  SIGNALING_HUB?: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
  WS_HUB_URL?: string;
}

const g = globalThis as any;
const isolateHub: CfHubCore = (g.__frosthubCfHubCore ??= new CfHubCore());

export async function onRequest(context: { request: Request; env?: PagesWsEnv }): Promise<Response> {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    });
  }

  if (!isWebSocketUpgrade(request)) {
    return new Response('Expected WebSocket Upgrade', {
      status: 426,
      headers: {
        Upgrade: 'websocket',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  // 1. Shared Durable Object binding if configured in Cloudflare Pages
  if (env?.SIGNALING_HUB) {
    const roomName = resolveRoomName(request);
    const hub = env.SIGNALING_HUB.get(env.SIGNALING_HUB.idFromName(roomName));
    return hub.fetch(request);
  }

  // 2. External shared Worker / Node WebSocket hub relay if WS_HUB_URL is configured
  if (env?.WS_HUB_URL) {
    try {
      const incomingUrl = new URL(request.url);
      const baseHubUrl = toHttpProxyUrl(env.WS_HUB_URL);
      const targetUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, baseHubUrl);
      const relayed = await forwardToExternalWebSocket(request, targetUrl.toString());
      if (relayed.status === 101 || relayed.ok) {
        return relayed;
      }
    } catch {}
  }

  // 3. Native Cloudflare Pages WebSocketPair fallback
  return isolateHub.handleRequest(request);
}
