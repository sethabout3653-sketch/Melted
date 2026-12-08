import { CfHubCore } from '../../../worker/cfHubCore';
import {
  forwardToExternalWebSocket,
  isWebSocketUpgrade,
  resolveRoomName,
  toHttpProxyUrl,
} from '../../../worker/wsProxy';

// Cloudflare Pages Function: /api/ws-db/* HTTP signaling & presence endpoints
// Routes through bound SIGNALING_HUB Durable Object, relays to WS_HUB_URL, or uses isolate hub.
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

  if (env?.SIGNALING_HUB) {
    const roomName = resolveRoomName(request);
    const hub = env.SIGNALING_HUB.get(env.SIGNALING_HUB.idFromName(roomName));
    return hub.fetch(request);
  }

  if (env?.WS_HUB_URL) {
    try {
      const incomingUrl = new URL(request.url);
      const baseHubUrl = toHttpProxyUrl(env.WS_HUB_URL);
      const targetUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, baseHubUrl);
      if (isWebSocketUpgrade(request)) {
        return await forwardToExternalWebSocket(request, targetUrl.toString());
      }
      return await fetch(new Request(targetUrl.toString(), request));
    } catch {}
  }

  return isolateHub.handleRequest(request);
}
