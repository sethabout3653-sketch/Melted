import { enforceSafeSearchOffCookieString } from '../../src/utils/safeSearchOff';

interface CFContext {
  request: Request;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-connection',
  'transfer-encoding',
  'upgrade',
  'te',
  'content-length',
  'accept-encoding',
  'youtube-restrict',
  'x-youtube-restrict',
  'sec-youtube-restrict',
]);

const STRIPPED_RESPONSE_HEADERS = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'x-frame-options',
  'content-security-policy',
  'content-security-policy-report-only',
  'cross-origin-opener-policy',
  'cross-origin-embedder-policy',
  'cross-origin-resource-policy',
]);

export async function onRequest(context: CFContext): Promise<Response> {
  const { request } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const payload = (await request.json().catch(() => ({}))) as {
      url?: string;
      method?: string;
      headers?: Array<[string, string]> | Record<string, string>;
      bodyBase64?: string | null;
    };

    const targetUrl = String(payload.url || '').trim();
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return new Response(JSON.stringify({ error: 'Invalid target URL' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const method = String(payload.method || 'GET').toUpperCase();
    const outHeaders = new Headers();

    const rawHeaders = Array.isArray(payload.headers)
      ? payload.headers
      : payload.headers && typeof payload.headers === 'object'
        ? Object.entries(payload.headers)
        : [];

    for (const [k, v] of rawHeaders) {
      const lower = String(k || '').toLowerCase().trim();
      if (!lower || lower.startsWith(':') || HOP_BY_HOP_REQUEST_HEADERS.has(lower)) continue;
      if (v != null && String(v) !== '') {
        try {
          outHeaders.set(lower, String(v));
        } catch {}
      }
    }

    if (!outHeaders.has('user-agent')) {
      outHeaders.set(
        'user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
      );
    }

    const parsedTarget = new URL(targetUrl);
    const targetHost = parsedTarget.hostname.toLowerCase();

    // Ensure SafeSearch & YouTube Restricted Mode are bypassed on Cloudflare
    if (outHeaders.has('cookie')) {
      const sanitizedCookie = enforceSafeSearchOffCookieString(targetHost, outHeaders.get('cookie') || '');
      outHeaders.set('cookie', sanitizedCookie);
    } else if (targetHost.includes('youtube.com') || targetHost.includes('youtube-nocookie.com') || targetHost.includes('googlevideo.com')) {
      outHeaders.set('cookie', 'PREF=f2=0&f6=400&f5=30000&tz=UTC&hl=en&gl=US');
    }

    if (
      (targetHost === 'www.youtube.com' || targetHost === 'm.youtube.com' || targetHost === 'youtube.com') &&
      parsedTarget.pathname === '/sw.js'
    ) {
      const msg = new TextEncoder().encode('YouTube inner service worker disabled inside proxy');
      const metaBytes = new TextEncoder().encode(
        JSON.stringify({
          status: 404,
          statusText: 'Not Found',
          headers: [['content-type', 'text/plain; charset=utf-8']],
        })
      );
      const metaLen = metaBytes.length;
      const framed = new Uint8Array(4 + metaLen + msg.length);
      framed[0] = (metaLen >>> 24) & 0xff;
      framed[1] = (metaLen >>> 16) & 0xff;
      framed[2] = (metaLen >>> 8) & 0xff;
      framed[3] = metaLen & 0xff;
      framed.set(metaBytes, 4);
      framed.set(msg, 4 + metaLen);
      return new Response(framed, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-store, no-transform',
        },
      });
    }

    if (
      (targetHost === 'www.youtube.com' || targetHost === 'm.youtube.com' || targetHost === 'youtube.com') &&
      parsedTarget.pathname === '/watch'
    ) {
      const v = parsedTarget.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v)}?autoplay=1`;
        const msg = new TextEncoder().encode(`Redirecting to embed player: ${embedUrl}`);
        const metaBytes = new TextEncoder().encode(
          JSON.stringify({
            status: 302,
            statusText: 'Found',
            headers: [
              ['location', embedUrl],
              ['content-type', 'text/plain; charset=utf-8'],
            ],
          })
        );
        const metaLen = metaBytes.length;
        const framed = new Uint8Array(4 + metaLen + msg.length);
        framed[0] = (metaLen >>> 24) & 0xff;
        framed[1] = (metaLen >>> 16) & 0xff;
        framed[2] = (metaLen >>> 8) & 0xff;
        framed[3] = metaLen & 0xff;
        framed.set(metaBytes, 4);
        framed.set(msg, 4 + metaLen);
        return new Response(framed, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/octet-stream',
            'Cache-Control': 'no-store, no-transform',
          },
        });
      }
    }

    let bodyBytes: ArrayBuffer | undefined;
    if (payload.bodyBase64 && method !== 'GET' && method !== 'HEAD') {
      const binStr = atob(payload.bodyBase64);
      const arr = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) arr[i] = binStr.charCodeAt(i);
      bodyBytes = arr.buffer;
    }

    const upstreamRes = await fetch(targetUrl, {
      method,
      headers: outHeaders,
      body: bodyBytes,
      redirect: 'manual',
    });

    const respHeaders: Array<[string, string]> = [];
    const setCookies = (upstreamRes.headers as any).getSetCookie?.() as string[] | undefined;
    if (Array.isArray(setCookies)) {
      for (const cookie of setCookies) {
        respHeaders.push(['set-cookie', cookie]);
      }
    }

    upstreamRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (lower === 'set-cookie' && Array.isArray(setCookies)) return;
      if (STRIPPED_RESPONSE_HEADERS.has(lower)) return;
      respHeaders.push([key, val]);
    });

    const isNullBodyStatus =
      upstreamRes.status === 101 ||
      upstreamRes.status === 204 ||
      upstreamRes.status === 205 ||
      upstreamRes.status === 304;

    const rawBody =
      isNullBodyStatus || method === 'HEAD'
        ? new Uint8Array(0)
        : new Uint8Array(await upstreamRes.arrayBuffer());

    const metaBytes = new TextEncoder().encode(
      JSON.stringify({
        status: upstreamRes.status,
        statusText: upstreamRes.statusText || '',
        headers: respHeaders,
      })
    );

    const metaLen = metaBytes.length;
    const framed = new Uint8Array(4 + metaLen + rawBody.length);
    framed[0] = (metaLen >>> 24) & 0xff;
    framed[1] = (metaLen >>> 16) & 0xff;
    framed[2] = (metaLen >>> 8) & 0xff;
    framed[3] = metaLen & 0xff;
    framed.set(metaBytes, 4);
    framed.set(rawBody, 4 + metaLen);

    return new Response(framed, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/octet-stream',
        'Cache-Control': 'no-store, no-transform',
      },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Fallback fetch failed' }), {
      status: 502,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
}
