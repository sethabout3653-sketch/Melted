import { enforceSafeSearchOffCookieString } from '../src/utils/safeSearchOff';
import {
  decodeProxyTargetUrl,
  rewriteHtml,
  rewriteCss,
  rewriteJsWithEsmUrls,
} from '../src/sethjet/rewriterCore';

export const SETHJET_HTTP_PREFIX = '/sethjet-http/';

export interface EdgeStoredCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
}

export interface EdgeEnv {
  SIGNALING_HUB?: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
  RAMMERHEAD_ORIGIN?: string;
}

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const edgeCookieMemory = new Map<string, Record<string, EdgeStoredCookie>>();

function isBlockedPrivateHost(hostname: string): boolean {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h === '0.0.0.0' || h === '::1' || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) {
    return true;
  }
  return false;
}

function getOrCreateSessionId(request: Request): { sid: string; isNew: boolean } {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(/(?:^|;\s*)sethjet_sid=([^;]+)/);
  if (match && match[1]) {
    try {
      const val = decodeURIComponent(match[1].trim());
      if (val && /^[a-zA-Z0-9._-]{4,64}$/.test(val)) {
        return { sid: val, isNew: false };
      }
    } catch {}
  }
  const sid = `sj_${crypto.randomUUID().replace(/-/g, '')}`;
  return { sid, isNew: true };
}

async function loadCookieJar(sid: string, env?: EdgeEnv): Promise<Record<string, EdgeStoredCookie>> {
  let jar = edgeCookieMemory.get(sid) || {};

  if (env?.SIGNALING_HUB) {
    try {
      const hub = env.SIGNALING_HUB.get(env.SIGNALING_HUB.idFromName('global'));
      const res = await hub.fetch(new Request(`https://hub.internal/api/ws-db/rh-cookies?key=${encodeURIComponent(sid)}`));
      if (res.ok) {
        const data = (await res.json()) as { cookies?: Record<string, EdgeStoredCookie> };
        if (data?.cookies && typeof data.cookies === 'object') {
          jar = { ...data.cookies, ...jar };
          edgeCookieMemory.set(sid, jar);
          return jar;
        }
      }
    } catch {}
  }

  try {
    const cache = (caches as any)?.default;
    if (cache) {
      const cached = await cache.match(`https://sethjet-cookies.internal/${encodeURIComponent(sid)}`);
      if (cached) {
        const data = (await cached.json()) as Record<string, EdgeStoredCookie>;
        if (data && typeof data === 'object') {
          jar = { ...data, ...jar };
          edgeCookieMemory.set(sid, jar);
        }
      }
    }
  } catch {}

  return jar;
}

async function persistCookies(
  sid: string,
  incoming: Record<string, EdgeStoredCookie>,
  env?: EdgeEnv
): Promise<Record<string, EdgeStoredCookie>> {
  const existing = await loadCookieJar(sid, env);
  const merged = { ...existing, ...incoming };
  edgeCookieMemory.set(sid, merged);

  if (env?.SIGNALING_HUB) {
    try {
      const hub = env.SIGNALING_HUB.get(env.SIGNALING_HUB.idFromName('global'));
      await hub.fetch(
        new Request('https://hub.internal/api/ws-db/rh-cookies', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: sid, cookies: merged }),
        })
      );
    } catch {}
  }

  try {
    const cache = (caches as any)?.default;
    if (cache) {
      await cache.put(
        `https://sethjet-cookies.internal/${encodeURIComponent(sid)}`,
        new Response(JSON.stringify(merged), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=315360000',
          },
        })
      );
    }
  } catch {}

  return merged;
}

function parseRawCookieToEntry(targetUrl: URL, rawCookie: string): [string, EdgeStoredCookie] | null {
  const parts = String(rawCookie || '')
    .split(';')
    .map((p) => p.trim());
  if (!parts[0] || !parts[0].includes('=')) return null;
  const eq = parts[0].indexOf('=');
  const name = parts[0].slice(0, eq).trim();
  const value = parts[0].slice(eq + 1).trim();
  if (!name) return null;

  let domain = targetUrl.hostname.toLowerCase();
  let cookiePath = '/';

  for (let i = 1; i < parts.length; i++) {
    const attr = parts[i];
    const aEq = attr.indexOf('=');
    const aKey = (aEq !== -1 ? attr.slice(0, aEq) : attr).trim().toLowerCase();
    const aVal = aEq !== -1 ? attr.slice(aEq + 1).trim() : '';
    if (aKey === 'domain' && aVal) {
      domain = aVal.replace(/^\./, '').toLowerCase();
    } else if (aKey === 'path' && aVal) {
      cookiePath = aVal;
    }
  }

  return [`${domain}|${cookiePath}|${name}`, { name, value, domain, path: cookiePath }];
}

function extractSetCookieList(headers: Headers): string[] {
  const anyH = headers as any;
  if (typeof anyH.getSetCookie === 'function') {
    try {
      const list = anyH.getSetCookie();
      if (Array.isArray(list)) return list;
    } catch {}
  }
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

function buildCookieHeaderForTarget(jar: Record<string, EdgeStoredCookie>, targetUrl: URL): string {
  const host = targetUrl.hostname.toLowerCase();
  const pathname = targetUrl.pathname || '/';
  const pairs: string[] = [];
  for (const c of Object.values(jar)) {
    if (!c || !c.name) continue;
    const dom = String(c.domain || '').toLowerCase();
    if ((!dom || host === dom || host.endsWith('.' + dom)) && (!c.path || pathname.startsWith(c.path))) {
      pairs.push(`${c.name}=${c.value}`);
    }
  }
  return enforceSafeSearchOffCookieString(targetUrl.hostname, pairs.join('; '));
}

function dumpCookiesForHost(jar: Record<string, EdgeStoredCookie>, targetUrl: URL): string {
  const host = targetUrl.hostname.toLowerCase();
  const out: Record<string, EdgeStoredCookie> = {};
  for (const [k, c] of Object.entries(jar)) {
    if (!c || !c.name) continue;
    const dom = String(c.domain || '').toLowerCase();
    if (!dom || host === dom || host.endsWith('.' + dom)) {
      out[k] = c;
    }
  }
  return JSON.stringify(out);
}

const SKIP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'origin',
  'referer',
  'cookie',
  'accept-encoding',
  'sec-fetch-site',
  'sec-fetch-mode',
  'sec-fetch-dest',
  'sec-fetch-user',
  'upgrade-insecure-requests',
]);

export async function handleSethjetCookieEndpoint(request: Request, env?: EdgeEnv): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    });
  }
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false }), { status: 405, headers: { 'Content-Type': 'application/json' } });
  }
  try {
    const body = (await request.json().catch(() => ({}))) as { targetUrl?: string; cookie?: string };
    const rawTarget = String(body?.targetUrl || '');
    const rawCookie = String(body?.cookie || '');
    if (!rawTarget || !rawCookie) {
      return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }
    const targetUrl = new URL(rawTarget);
    if ((targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') || isBlockedPrivateHost(targetUrl.hostname)) {
      return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }
    const parsed = parseRawCookieToEntry(targetUrl, rawCookie);
    if (!parsed) {
      return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }
    const { sid } = getOrCreateSessionId(request);
    await persistCookies(sid, { [parsed[0]]: parsed[1] }, env);
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': `sethjet_sid=${encodeURIComponent(sid)}; Path=/; Max-Age=315360000; SameSite=Lax`,
      },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }
}

export async function handleYoutubeSessionEndpoint(request: Request, env?: EdgeEnv): Promise<Response> {
  const reqUrl = new URL(request.url);
  const cookieHeader = request.headers.get('cookie') || '';
  const cookieMatch = cookieHeader.match(/(?:^|;\s*)rh_yt_sid=([a-f0-9]{32})/i);
  const rawSid = (reqUrl.searchParams.get('sid') || cookieMatch?.[1] || '').trim().toLowerCase();
  const sid = /^[a-f0-9]{32}$/.test(rawSid) ? rawSid : 'f0000000000000000000000000000001';

  const rawTarget = (reqUrl.searchParams.get('url') || 'https://www.youtube.com/').trim();
  const safeTarget = /^https?:\/\//i.test(rawTarget) ? rawTarget : `https://${rawTarget}`;

  const rhOrigin = (env?.RAMMERHEAD_ORIGIN || '').trim().replace(/\/+$/, '');
  if (rhOrigin) {
    return new Response(
      JSON.stringify({
        ok: true,
        engine: 'rammerhead',
        sessionId: sid,
        launchUrl: `/${sid}/${safeTarget}`,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'Set-Cookie': `rh_yt_sid=${sid}; Path=/; Max-Age=315360000; SameSite=Lax`,
        },
      }
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      engine: 'sethjet-edge',
      sessionId: sid,
      launchUrl: `${SETHJET_HTTP_PREFIX}${encodeURIComponent(safeTarget)}`,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Set-Cookie': `rh_yt_sid=${sid}; Path=/; Max-Age=315360000; SameSite=Lax`,
      },
    }
  );
}

export async function proxyToRammerheadOrigin(request: Request, rhOrigin: string): Promise<Response> {
  const reqUrl = new URL(request.url);
  const upstreamUrl = new URL(reqUrl.pathname + reqUrl.search, rhOrigin);
  const fwdHeaders = new Headers();
  request.headers.forEach((v, k) => {
    const lk = k.toLowerCase();
    if (lk === 'host' || lk.startsWith('cf-')) return;
    fwdHeaders.set(k, v);
  });
  fwdHeaders.set('X-Forwarded-Host', reqUrl.host);
  fwdHeaders.set('X-Forwarded-Proto', reqUrl.protocol.replace(':', ''));

  const upgrade = request.headers.get('upgrade');
  if (upgrade && upgrade.toLowerCase() === 'websocket') {
    return fetch(upstreamUrl.href, { headers: fwdHeaders });
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const bodyBuf = hasBody ? await request.arrayBuffer() : undefined;
  const upRes = await fetch(upstreamUrl.href, {
    method: request.method,
    headers: fwdHeaders,
    body: bodyBuf && bodyBuf.byteLength > 0 ? bodyBuf : undefined,
    redirect: 'manual',
  });
  return upRes;
}

export async function handleSethjetEdgeProxy(
  request: Request,
  env?: EdgeEnv,
  waitUntil?: (p: Promise<any>) => void
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    });
  }

  const reqUrl = new URL(request.url);
  const targetUrl = decodeProxyTargetUrl(reqUrl.pathname + reqUrl.search, [
    SETHJET_HTTP_PREFIX,
    '/sethjet/',
    '/scramjet/',
    '/sj/',
    '/uv/',
    '/service/',
  ]);

  if (!targetUrl || isBlockedPrivateHost(targetUrl.hostname)) {
    return new Response('Invalid SethJet target URL', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const { sid, isNew } = getOrCreateSessionId(request);
  let cookieJar = await loadCookieJar(sid, env);

  const upHeaders = new Headers();
  const fetchDest = request.headers.get('sec-fetch-dest') || 'document';

  request.headers.forEach((val, key) => {
    const lower = key.toLowerCase();
    if (
      SKIP_REQUEST_HEADERS.has(lower) ||
      lower.startsWith('cf-') ||
      lower.startsWith('x-forwarded-') ||
      lower.startsWith('x-vercel-')
    ) {
      return;
    }
    upHeaders.set(key, val);
  });

  upHeaders.set(
    'User-Agent',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
  );
  if (!upHeaders.has('accept')) {
    upHeaders.set(
      'Accept',
      fetchDest === 'document'
        ? 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'
        : '*/*'
    );
  }
  if (!upHeaders.has('accept-language')) {
    upHeaders.set('Accept-Language', 'en-US,en;q=0.9');
  }
  upHeaders.set('Referer', `${targetUrl.origin}/`);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    upHeaders.set('Origin', targetUrl.origin);
  }

  const cookieStr = buildCookieHeaderForTarget(cookieJar, targetUrl);
  if (cookieStr) {
    upHeaders.set('Cookie', cookieStr);
  }

  try {
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const bodyBuf = hasBody ? await request.arrayBuffer() : undefined;

    const upRes = await fetch(targetUrl.href, {
      method: request.method,
      headers: upHeaders,
      body: bodyBuf && bodyBuf.byteLength > 0 ? bodyBuf : undefined,
      redirect: 'manual',
    });

    const rawSetCookies = extractSetCookieList(upRes.headers);
    if (rawSetCookies.length > 0) {
      const updates: Record<string, EdgeStoredCookie> = {};
      for (const sc of rawSetCookies) {
        const parsed = parseRawCookieToEntry(targetUrl, sc);
        if (parsed) updates[parsed[0]] = parsed[1];
      }
      if (Object.keys(updates).length > 0) {
        cookieJar = { ...cookieJar, ...updates };
        const persistPromise = persistCookies(sid, updates, env);
        if (waitUntil) waitUntil(persistPromise);
        else await persistPromise;
      }
    }

    const outHeaders = new Headers();
    upRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (
        lower === 'x-frame-options' ||
        lower === 'content-security-policy' ||
        lower === 'content-security-policy-report-only' ||
        lower === 'strict-transport-security' ||
        lower === 'cross-origin-embedder-policy' ||
        lower === 'cross-origin-opener-policy' ||
        lower === 'cross-origin-resource-policy' ||
        lower === 'alt-svc' ||
        lower === 'set-cookie' ||
        lower === 'transfer-encoding' ||
        lower === 'connection' ||
        lower === 'content-encoding' ||
        lower === 'content-length'
      ) {
        return;
      }
      if (lower === 'location') {
        try {
          const nextAbs = new URL(val, targetUrl);
          if (nextAbs.protocol === 'http:' || nextAbs.protocol === 'https:') {
            outHeaders.set('Location', `${SETHJET_HTTP_PREFIX}${encodeURIComponent(nextAbs.href)}`);
            return;
          }
        } catch {}
      }
      outHeaders.set(key, val);
    });

    outHeaders.set('Access-Control-Allow-Origin', '*');
    outHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');
    outHeaders.set('X-Frame-Options', 'ALLOWALL');
    if (isNew) {
      outHeaders.append('Set-Cookie', `sethjet_sid=${encodeURIComponent(sid)}; Path=/; Max-Age=315360000; SameSite=Lax`);
    }

    if (REDIRECT_STATUSES.has(upRes.status) && outHeaders.has('location')) {
      return new Response(null, {
        status: upRes.status,
        statusText: upRes.statusText,
        headers: outHeaders,
      });
    }

    if (NULL_BODY_STATUSES.has(upRes.status)) {
      return new Response(null, {
        status: upRes.status,
        statusText: upRes.statusText,
        headers: outHeaders,
      });
    }

    const ct = (upRes.headers.get('content-type') || '').toLowerCase();
    const isHtml = ct.includes('text/html') || ct.includes('application/xhtml+xml');
    const isCss = ct.includes('text/css');
    const isJs = ct.includes('javascript') || ct.includes('ecmascript');

    if (isHtml || isCss || isJs) {
      let text = await upRes.text();
      if (isHtml) {
        text = rewriteHtml(text, targetUrl, {
          prefix: SETHJET_HTTP_PREFIX,
          cookieDump: dumpCookiesForHost(cookieJar, targetUrl),
          clientScripts: [
            '/sethjet/sethjet.config.js',
            '/sethjet/sethjet.rewriter.js',
            '/sethjet/sethjet.client.js',
          ],
        });
      } else if (isCss) {
        text = rewriteCss(text, targetUrl, SETHJET_HTTP_PREFIX);
      } else if (isJs) {
        text = rewriteJsWithEsmUrls(text, targetUrl, SETHJET_HTTP_PREFIX, false);
      }

      return new Response(text, {
        status: upRes.status,
        statusText: upRes.statusText,
        headers: outHeaders,
      });
    }

    return new Response(upRes.body, {
      status: upRes.status,
      statusText: upRes.statusText,
      headers: outHeaders,
    });
  } catch (err: any) {
    const safeMsg = String(err?.message || err || 'Upstream connection failed').replace(/</g, '&lt;');
    return new Response(
      `<!DOCTYPE html><html><body style="background:#090d16;color:#f8fafc;font-family:system-ui;padding:32px;"><h2>SethJet Proxy Error</h2><p>${safeMsg}</p><button onclick="location.reload()" style="padding:10px 18px;border-radius:8px;border:0;background:#3b82f6;color:#fff;font-weight:700;cursor:pointer;">Retry</button></body></html>`,
      {
        status: 502,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  }
}
