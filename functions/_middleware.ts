// Cloudflare Pages Functions: Global Middleware
export async function onRequest(context: {
  request: Request;
  next: () => Promise<Response>;
  env?: { API_ORIGIN?: string };
}): Promise<Response> {
  const { request, next } = context;

  // Handle CORS preflight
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

  // Optional tunnel origin (cloudflared -> local server): when set, movie
  // API requests run from the residential IP instead of Cloudflare egress
  // (many stream hosts block CF ranges outright). Falls through to the
  // edge functions if the tunnel is unreachable.
  const apiOrigin = context.env?.API_ORIGIN;
  if (apiOrigin) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/movie-server/')) {
      const fwdHeaders = new Headers(request.headers);
      fwdHeaders.delete('host');
      const init: RequestInit = { method: request.method, headers: fwdHeaders, redirect: 'manual' };
      if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body;
      try {
        const upstream = await fetch(`${apiOrigin.replace(/\/+$/, '')}${url.pathname}${url.search}`, init);
        const headers = new Headers(upstream.headers);
        headers.set('Access-Control-Allow-Origin', '*');
        headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        const nullBody = upstream.status === 101 || upstream.status === 204 || upstream.status === 205 || upstream.status === 304;
        return new Response(nullBody ? null : upstream.body, {
          status: upstream.status,
          statusText: upstream.statusText,
          headers,
        });
      } catch {
        // Tunnel down — fall through to edge functions below.
      }
    }
  }

  // CRITICAL: WebSockets (Upgrade: websocket or status 101) must pass through untouched!
  // Re-creating a Response in middleware strips the WebSocket handshake pair and breaks connection.
  const upgradeHeader = request.headers.get('Upgrade');
  if (upgradeHeader && upgradeHeader.toLowerCase() === 'websocket') {
    return next();
  }

  const response = await next();

  if (response.status === 101) {
    return response;
  }

  // Clone headers and add permissive policies
  const newHeaders = new Headers(response.headers);
  newHeaders.set('Access-Control-Allow-Origin', '*');
  newHeaders.set('X-Frame-Options', 'ALLOWALL');
  newHeaders.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}
