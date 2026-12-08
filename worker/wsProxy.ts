// Shared Cloudflare Workers & Pages Functions WebSocket routing & external WebSocket relay helpers

export function isWebSocketUpgrade(request: Request): boolean {
  return request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
}

export function resolveRoomName(request: Request, defaultRoom = 'global'): string {
  try {
    const url = new URL(request.url);
    const raw = (url.searchParams.get('room') || request.headers.get('x-room-id') || defaultRoom).trim();
    const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    return clean || defaultRoom;
  } catch {
    return defaultRoom;
  }
}

export function toHttpProxyUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (/^wss:\/\//i.test(trimmed)) return `https://${trimmed.slice(6)}`;
  if (/^ws:\/\//i.test(trimmed)) return `http://${trimmed.slice(5)}`;
  return trimmed;
}

function clampCloseCode(code: unknown): number {
  const n = Number(code);
  if (Number.isInteger(n) && (n === 1000 || (n >= 3000 && n <= 4999))) {
    return n;
  }
  return 1000;
}

/**
 * Connects a Cloudflare Worker / Pages Function outward to an external WebSocket endpoint
 * using fetch(..., { headers: { Upgrade: 'websocket' } }) and bridges it cleanly with a WebSocketPair.
 */
export async function forwardToExternalWebSocket(
  request: Request,
  targetUrlStr: string,
  extraHeaders?: Record<string, string>
): Promise<Response> {
  const WebSocketPairCtor = (globalThis as any).WebSocketPair;
  if (!WebSocketPairCtor) {
    return new Response('WebSocketPair not available in this runtime', { status: 501 });
  }

  const httpTarget = toHttpProxyUrl(targetUrlStr);
  const upHeaders = new Headers();
  upHeaders.set('Upgrade', 'websocket');

  const reqProto = request.headers.get('Sec-WebSocket-Protocol');
  if (reqProto) {
    upHeaders.set('Sec-WebSocket-Protocol', reqProto);
  }
  const ua = request.headers.get('User-Agent');
  if (ua) {
    upHeaders.set('User-Agent', ua);
  }
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (v) upHeaders.set(k, v);
    }
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(httpTarget, { headers: upHeaders });
  } catch (err: any) {
    return new Response(`Upstream WebSocket fetch failed: ${err?.message || 'error'}`, { status: 502 });
  }

  const upstreamWs: any = (upstreamRes as any).webSocket;
  if (!upstreamWs) {
    return upstreamRes;
  }

  upstreamWs.accept();

  const pair = new WebSocketPairCtor();
  const [client, server] = [pair[0], pair[1]];
  server.accept();

  let closed = false;
  const closeBoth = (code = 1000, reason = '') => {
    if (closed) return;
    closed = true;
    const safeCode = clampCloseCode(code);
    const safeReason = String(reason || '').slice(0, 120);
    try {
      server.close(safeCode, safeReason);
    } catch {}
    try {
      upstreamWs.close(safeCode, safeReason);
    } catch {}
  };

  server.addEventListener('message', (event: any) => {
    try {
      upstreamWs.send(event.data);
    } catch {
      closeBoth(1011, 'Upstream send failed');
    }
  });

  upstreamWs.addEventListener('message', (event: any) => {
    try {
      server.send(event.data);
    } catch {
      closeBoth(1011, 'Client send failed');
    }
  });

  server.addEventListener('close', (event: any) => closeBoth(event?.code, event?.reason));
  server.addEventListener('error', () => closeBoth(1011, 'Client socket error'));
  upstreamWs.addEventListener('close', (event: any) => closeBoth(event?.code, event?.reason));
  upstreamWs.addEventListener('error', () => closeBoth(1011, 'Upstream socket error'));

  const responseHeaders: Record<string, string> = {};
  const acceptedProto = upstreamRes.headers.get('Sec-WebSocket-Protocol');
  if (acceptedProto) {
    responseHeaders['Sec-WebSocket-Protocol'] = acceptedProto;
  }

  return new Response(null, {
    status: 101,
    webSocket: client,
    headers: responseHeaders,
  } as any);
}
