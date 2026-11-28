// Cloudflare Pages / Workers Function: Rammerhead Proxy, DO SQLite Persistent Cookie Store & Session API
import {
  generateRammerheadSessionId,
  isValidRammerheadSessionId,
  extractRammerheadSessionAndUrl,
  extractHostMatchedCookies,
  normalizeCaptchaChallengeUrl,
  rewriteHtmlForRammerhead,
  rewriteCssForRammerhead,
  rewriteJsForRammerhead,
  parseSetCookieHeader,
  mergeCookieRecordMap,
  buildCookieHeaderForUrl,
  STRIPPED_UPSTREAM_HEADERS,
  STRIPPED_STREAM_HEADERS,
  FORBIDDEN_FORWARD_HEADERS,
  type RammerheadCookieEntry,
} from '../../../src/utils/rammerheadCore';
import { enforceSafeSearchOffUrl } from '../../../src/utils/safeSearchOff';
import { rewriteCspHeader } from '../../../src/utils/cspRewrite';

interface CFContext {
  request: Request;
  env?: Record<string, any>;
  params?: { path?: string | string[] };
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': '*',
  'X-Frame-Options': 'ALLOWALL',
};

const edgeSessionStore = new Set<string>();
const edgeCookieMemory = new Map<string, { cookies: Record<string, RammerheadCookieEntry>; updatedAt: number }>();

function getDoHubStub(env: Record<string, any> | undefined) {
  try {
    if (env?.SIGNALING_HUB && typeof env.SIGNALING_HUB.idFromName === 'function') {
      return env.SIGNALING_HUB.get(env.SIGNALING_HUB.idFromName('global'));
    }
  } catch {}
  return null;
}

async function readCookieBucket(env: Record<string, any> | undefined, key: string) {
  let rec = edgeCookieMemory.get(key) || { cookies: {}, updatedAt: 0 };

  const hub = getDoHubStub(env);
  if (hub) {
    try {
      const doRes = await hub.fetch(new Request(`https://hub.internal/api/ws-db/rh-cookies?key=${encodeURIComponent(key)}`));
      if (doRes.ok) {
        const doData = (await doRes.json()) as { cookies?: Record<string, RammerheadCookieEntry>; updatedAt?: number };
        if (doData?.cookies && typeof doData.cookies === 'object') {
          rec = {
            cookies: mergeCookieRecordMap(rec.cookies, doData.cookies),
            updatedAt: Math.max(rec.updatedAt, doData.updatedAt || 0),
          };
          edgeCookieMemory.set(key, rec);
        }
      }
    } catch {}
  }

  const kv = env?.SCRAMJET_COOKIES || env?.RAMMERHEAD_COOKIES;
  if (kv) {
    try {
      const fromKv = await kv.get(`rammerhead:${key}`, 'json');
      if (fromKv && typeof fromKv === 'object') {
        rec = {
          cookies: mergeCookieRecordMap(rec.cookies, (fromKv as any).cookies),
          updatedAt: Math.max(rec.updatedAt, (fromKv as any).updatedAt || 0),
        };
        edgeCookieMemory.set(key, rec);
      }
    } catch {}
  }
  return rec;
}

async function writeCookieBucket(
  env: Record<string, any> | undefined,
  key: string,
  incoming: Record<string, any>
) {
  const cur = await readCookieBucket(env, key);
  const merged = mergeCookieRecordMap(cur.cookies, incoming);
  const next = { cookies: merged, updatedAt: Date.now() };
  edgeCookieMemory.set(key, next);

  const hub = getDoHubStub(env);
  if (hub) {
    try {
      await hub.fetch(
        new Request('https://hub.internal/api/ws-db/rh-cookies', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, cookies: next.cookies }),
        })
      );
    } catch {}
  }

  const kv = env?.SCRAMJET_COOKIES || env?.RAMMERHEAD_COOKIES;
  if (kv) {
    try {
      await kv.put(`rammerhead:${key}`, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export async function onRequest(context: CFContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const pathname = url.pathname;

  // 0. Persistent Additive Cookie Sync Endpoint (/api/rammerhead/cookies)
  if (pathname === '/api/rammerhead/cookies' || pathname.endsWith('/api/rammerhead/cookies')) {
    if (request.method === 'GET') {
      const userId = url.searchParams.get('userId') || 'default';
      const sessionId = (url.searchParams.get('sessionId') || '').toLowerCase();
      const base = await readCookieBucket(env, 'default');
      const user = await readCookieBucket(env, userId);
      const sess = isValidRammerheadSessionId(sessionId)
        ? await readCookieBucket(env, sessionId)
        : { cookies: {}, updatedAt: 0 };
      const combined = mergeCookieRecordMap(mergeCookieRecordMap(base.cookies, user.cookies), sess.cookies);
      return new Response(JSON.stringify({ success: true, cookies: combined, updatedAt: Date.now() }), {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    if (request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          userId?: string;
          sessionId?: string;
          cookies?: Record<string, any>;
        };
        if (!body?.cookies || typeof body.cookies !== 'object') {
          return new Response(JSON.stringify({ error: 'Missing cookies object' }), {
            status: 400,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        await writeCookieBucket(env, 'default', body.cookies);
        const saved = await writeCookieBucket(env, body.userId || 'default', body.cookies);
        if (body.sessionId && isValidRammerheadSessionId(body.sessionId)) {
          await writeCookieBucket(env, body.sessionId.toLowerCase(), body.cookies);
        }
        return new Response(JSON.stringify({ success: true, cookies: saved.cookies, updatedAt: saved.updatedAt }), {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ error: err?.message || 'Invalid JSON' }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }
  }

  // 1. Session API routes
  if (pathname === '/newsession' || pathname.endsWith('/newsession')) {
    const newId = generateRammerheadSessionId();
    edgeSessionStore.add(newId);
    return new Response(newId, { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain' } });
  }

  if (pathname === '/sessionexists' || pathname.endsWith('/sessionexists')) {
    const id = (url.searchParams.get('id') || url.searchParams.get('sessionId') || '').trim().toLowerCase();
    const exists = isValidRammerheadSessionId(id);
    if (exists) edgeSessionStore.add(id);
    return new Response(exists ? 'exists' : 'not found', {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain' },
    });
  }

  if (
    pathname === '/editsession' ||
    pathname.endsWith('/editsession') ||
    pathname === '/deletesession' ||
    pathname.endsWith('/deletesession')
  ) {
    return new Response('Success', { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain' } });
  }

  if (pathname === '/needpassword' || pathname.endsWith('/needpassword')) {
    return new Response('false', { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain' } });
  }

  if (pathname === '/mainport' || pathname.endsWith('/mainport')) {
    return new Response('', { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain' } });
  }

  // 2. Proxy request
  const referer = request.headers.get('referer') || undefined;
  const refererInfo = referer ? extractRammerheadSessionAndUrl(referer) : null;
  const extracted = extractRammerheadSessionAndUrl(pathname + url.search, referer);

  if (!extracted || !isValidRammerheadSessionId(extracted.sessionId) || !extracted.targetUrl) {
    return new Response('Invalid Rammerhead session or URL', { status: 400, headers: CORS_HEADERS });
  }

  const { sessionId, targetUrl } = extracted;
  const edgeHost = url.hostname.toLowerCase();

  let parsedTarget: URL;
  try {
    parsedTarget = normalizeCaptchaChallengeUrl(
      enforceSafeSearchOffUrl(new URL(targetUrl)),
      refererInfo?.targetUrl,
      edgeHost
    );
  } catch {
    return new Response('Invalid target URL structure', { status: 400, headers: CORS_HEADERS });
  }

  const host = parsedTarget.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    (edgeHost && host === edgeHost) ||
    host.startsWith('192.168.') ||
    host.startsWith('10.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return new Response('Self or private network proxy request disallowed', { status: 403, headers: CORS_HEADERS });
  }

  try {
    const forwardHeaders = new Headers();
    request.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (
        FORBIDDEN_FORWARD_HEADERS.has(lower) ||
        lower === 'cookie' ||
        lower === 'referer' ||
        lower === 'origin' ||
        lower.startsWith('sec-') ||
        lower.startsWith('x-forwarded-') ||
        lower.startsWith('cf-') ||
        lower === 'x-real-ip'
      ) {
        return;
      }
      forwardHeaders.set(key, val);
    });
    forwardHeaders.set(
      'User-Agent',
      request.headers.get('user-agent') ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    );
    forwardHeaders.set('Accept', request.headers.get('accept') || '*/*');
    forwardHeaders.set('Accept-Language', request.headers.get('accept-language') || 'en-US,en;q=0.9');
    // v1.3.1 fix: strip zstd from Accept-Encoding so Cloudflare Workers receive decodable gzip/br/deflate bodies
    const incomingAcceptEnc = request.headers.get('accept-encoding');
    if (incomingAcceptEnc) {
      const filteredEnc = incomingAcceptEnc
        .split(',')
        .filter((enc) => /^\s*(gzip|deflate|br|identity)\b/i.test(enc))
        .join(',');
      forwardHeaders.set('Accept-Encoding', filteredEnc || 'gzip, deflate, br');
    } else {
      forwardHeaders.set('Accept-Encoding', 'gzip, deflate, br');
    }

    // Accurate Sec-Fetch-* metadata based on virtual upstream origin instead of proxy origin
    const secDest = request.headers.get('sec-fetch-dest');
    const secMode = request.headers.get('sec-fetch-mode');
    if (secDest) forwardHeaders.set('Sec-Fetch-Dest', secDest);
    if (secMode) forwardHeaders.set('Sec-Fetch-Mode', secMode);
    if (refererInfo?.targetUrl) {
      try {
        const refOrigin = new URL(refererInfo.targetUrl).origin;
        if (refOrigin === parsedTarget.origin) {
          forwardHeaders.set('Sec-Fetch-Site', 'same-origin');
        } else {
          forwardHeaders.set('Sec-Fetch-Site', 'cross-site');
        }
      } catch {}
    } else {
      forwardHeaders.set('Sec-Fetch-Site', 'none');
    }

    const baseBucket = await readCookieBucket(env, 'default');
    const sessBucket = await readCookieBucket(env, sessionId);
    const mergedJar = mergeCookieRecordMap(baseBucket.cookies, sessBucket.cookies);
    const cookieHeader = buildCookieHeaderForUrl(mergedJar, undefined, parsedTarget);
    if (cookieHeader) {
      forwardHeaders.set('Cookie', cookieHeader);
    }

    if (host.includes('youtube.com') || host.includes('googlevideo.com') || host.includes('ytimg.com')) {
      forwardHeaders.set('Referer', 'https://www.youtube.com/');
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        forwardHeaders.set('Origin', 'https://www.youtube.com');
      }
    } else {
      let upstreamRef = parsedTarget.origin + '/';
      let upstreamReqOrigin = parsedTarget.origin;
      if (refererInfo?.targetUrl && /^https?:\/\//i.test(refererInfo.targetUrl)) {
        try {
          const refU = new URL(refererInfo.targetUrl);
          upstreamRef = refU.href;
          upstreamReqOrigin = refU.origin;
        } catch {}
      }
      forwardHeaders.set('Referer', upstreamRef);
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        forwardHeaders.set('Origin', upstreamReqOrigin);
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    let bufferedBody: ArrayBuffer | undefined;
    if (hasBody && request.body) {
      try {
        const ab = await request.arrayBuffer();
        if (ab.byteLength > 0) bufferedBody = ab;
      } catch {}
    }
    const upstreamRes = await fetch(parsedTarget.href, {
      method: request.method,
      headers: forwardHeaders,
      body: bufferedBody,
      redirect: 'manual',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    // Capture Set-Cookie persistently into DO SQLite + KV + memory (never resets cookies)
    const setCookies = (upstreamRes.headers as any).getSetCookie?.() || [];
    const capturedBatch: Record<string, RammerheadCookieEntry> = {};
    if (Array.isArray(setCookies) && setCookies.length > 0) {
      for (const rawC of setCookies) {
        const parsed = parseSetCookieHeader(String(rawC), host);
        if (parsed) capturedBatch[parsed.key] = parsed.entry;
      }
      if (Object.keys(capturedBatch).length > 0) {
        await writeCookieBucket(env, 'default', capturedBatch);
        await writeCookieBucket(env, sessionId, capturedBatch);
      }
    }

    const attachSyncHeaders = (hdrs: Headers) => {
      if (Object.keys(capturedBatch).length === 0) return;
      hdrs.set('X-Rammerhead-Has-Cookies', '1');
      try {
        const encoded = encodeURIComponent(JSON.stringify(capturedBatch));
        if (encoded.length <= 3600) {
          hdrs.set('X-Rammerhead-Cookie-Sync', encoded);
        }
      } catch {}
    };

    // Rewrite 3xx redirect Location manually to keep session + stay off localhost
    if ([301, 302, 303, 307, 308].includes(upstreamRes.status) && upstreamRes.headers.has('location')) {
      const loc = upstreamRes.headers.get('location')!;
      const resolvedLoc = normalizeCaptchaChallengeUrl(
        enforceSafeSearchOffUrl(new URL(loc, parsedTarget.href)),
        refererInfo?.targetUrl,
        edgeHost
      ).href;
      const redirHeaders = new Headers(CORS_HEADERS);
      attachSyncHeaders(redirHeaders);
      redirHeaders.set('Location', `/api/rammerhead/${sessionId}/${resolvedLoc}`);
      redirHeaders.set('Cache-Control', 'no-store');
      return new Response(null, { status: upstreamRes.status, headers: redirHeaders });
    }

    const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
    const pathLower = parsedTarget.pathname.toLowerCase();
    const isEmptyStatus =
      request.method === 'HEAD' || upstreamRes.status === 204 || upstreamRes.status === 304;
    const isHtml = !isEmptyStatus && contentType.includes('text/html');
    const isCss = !isEmptyStatus && contentType.includes('text/css');
    const isJs =
      !isEmptyStatus &&
      !isHtml &&
      !isCss &&
      (contentType.includes('javascript') ||
        contentType.includes('ecmascript') ||
        (!contentType && /\.(?:m?js|cjs)(\?|$)/i.test(pathLower)));

    const cspNonce = Array.from(crypto.getRandomValues(new Uint8Array(12)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const cspOptions = {
      origins: [url.origin],
      nonce: cspNonce,
      https: url.protocol === 'https:',
    };
    const upstreamCspHeaders: string[] = [];

    const resHeaders = new Headers(CORS_HEADERS);
    attachSyncHeaders(resHeaders);
    upstreamRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      // Never leak upstream Set-Cookie onto FrostHub's root origin
      if (lower === 'set-cookie') {
        return;
      }
      if (lower === 'content-security-policy' || lower === 'content-security-policy-report-only') {
        if (val) {
          upstreamCspHeaders.push(val);
          resHeaders.set(key, rewriteCspHeader(val, cspOptions));
        }
        return;
      }
      if (lower === 'permissions-policy' || lower === 'feature-policy') {
        if (val) resHeaders.set(key, val.replace(/sync-xhr/g, 'sync-yes'));
        return;
      }
      if (lower === 'referrer-policy') {
        resHeaders.set(key, 'no-referrer-when-downgrade');
        return;
      }
      if (isHtml || isCss || isJs) {
        if (!STRIPPED_UPSTREAM_HEADERS.has(lower) && !FORBIDDEN_FORWARD_HEADERS.has(lower)) {
          resHeaders.set(key, val);
        }
      } else {
        if (
          lower !== 'content-encoding' &&
          !STRIPPED_STREAM_HEADERS.has(lower) &&
          !FORBIDDEN_FORWARD_HEADERS.has(lower)
        ) {
          resHeaders.set(key, val);
        }
      }
    });

    if (isEmptyStatus) {
      return new Response(null, { status: upstreamRes.status, headers: resHeaders });
    }

    if (isHtml) {
      const rawHtml = await upstreamRes.text();
      const postMergedJar =
        Object.keys(capturedBatch).length > 0 ? mergeCookieRecordMap(mergedJar, capturedBatch) : mergedJar;
      const hostCookies = extractHostMatchedCookies(postMergedJar, parsedTarget);
      const rewrittenHtml = rewriteHtmlForRammerhead(rawHtml, sessionId, parsedTarget.href, {
        hostCookies,
        proxyOrigin: url.origin,
        cspNonce,
        upstreamCspHeaders,
      });
      resHeaders.set('Content-Type', 'text/html; charset=utf-8');
      resHeaders.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      return new Response(rewrittenHtml, { status: upstreamRes.status, headers: resHeaders });
    }

    if (isJs) {
      const rawJs = await upstreamRes.text();
      const rewrittenJs = rewriteJsForRammerhead(rawJs, sessionId, parsedTarget.href);
      resHeaders.set('Content-Type', 'application/javascript; charset=utf-8');
      return new Response(rewrittenJs, { status: upstreamRes.status, headers: resHeaders });
    }

    if (isCss) {
      const rawCss = await upstreamRes.text();
      const rewrittenCss = rewriteCssForRammerhead(rawCss, sessionId, parsedTarget.href);
      resHeaders.set('Content-Type', 'text/css; charset=utf-8');
      return new Response(rewrittenCss, { status: upstreamRes.status, headers: resHeaders });
    }

    if (!resHeaders.has('Cache-Control')) {
      resHeaders.set('Cache-Control', 'no-transform');
    }
    return new Response(upstreamRes.body, { status: upstreamRes.status, headers: resHeaders });
  } catch (err: any) {
    return new Response(`Rammerhead upstream fetch failed: ${err?.message || 'Error communicating with target host'}`, {
      status: 502,
      headers: CORS_HEADERS,
    });
  }
}
