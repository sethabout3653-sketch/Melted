const FIREBASE_HOSTING_ORIGIN = 'https://analog-cathode-kfs6l.firebaseapp.com';

export async function proxyFirebaseAuthRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': '*',
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      },
    });
  }

  try {
    const reqUrl = new URL(request.url);
    const upstreamUrl = new URL(reqUrl.pathname + reqUrl.search, FIREBASE_HOSTING_ORIGIN);

    const forwardHeaders = new Headers();
    request.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (
        lower === 'host' ||
        lower === 'connection' ||
        lower === 'content-length' ||
        lower === 'accept-encoding' ||
        lower === 'cf-connecting-ip' ||
        lower === 'cf-ipcountry' ||
        lower === 'cf-ray' ||
        lower === 'cf-visitor' ||
        lower === 'cdn-loop'
      ) {
        return;
      }
      forwardHeaders.set(key, val);
    });
    forwardHeaders.set('Host', 'analog-cathode-kfs6l.firebaseapp.com');

    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const bodyBuf = hasBody ? await request.arrayBuffer() : undefined;

    const upstreamRes = await fetch(upstreamUrl.href, {
      method: request.method,
      headers: forwardHeaders,
      body: bodyBuf && bodyBuf.byteLength > 0 ? bodyBuf : undefined,
      redirect: 'manual',
    });

    const outHeaders = new Headers();
    upstreamRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (
        lower === 'content-encoding' ||
        lower === 'content-length' ||
        lower === 'transfer-encoding' ||
        lower === 'connection' ||
        lower === 'cross-origin-opener-policy'
      ) {
        return;
      }
      outHeaders.set(key, val);
    });
    outHeaders.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    outHeaders.set('Access-Control-Allow-Origin', '*');

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: outHeaders,
    });
  } catch (err: any) {
    return new Response(err?.message || 'Firebase auth proxy failed', {
      status: 502,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      },
    });
  }
}
