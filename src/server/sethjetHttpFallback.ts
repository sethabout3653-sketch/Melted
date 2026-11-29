import type express from 'express';
import http from 'http';
import https from 'https';
import tls from 'tls';
import zlib from 'zlib';
import {
  enforceSafeSearchOffUrl,
  enforceSafeSearchOffCookieString,
} from '../utils/safeSearchOff';
import { unfilteredLookup } from './dohResolver';
import { dialSocks5Tunnel } from './wispSocks5Socket';
import { rewriteHtml, rewriteCss, rewriteJsWithEsmUrls } from '../sethjet/rewriterCore';

export const SETHJET_HTTP_PREFIX = '/sethjet-http/';

interface StoredCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expiresAt?: number;
}

const cookieJarsBySession = new Map<string, Map<string, StoredCookie>>();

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

function getSessionKey(req: express.Request): string {
  const cookieHeader = String(req.headers.cookie || '');
  const match = cookieHeader.match(/(?:^|;\s*)sethjet_sid=([^;]+)/);
  if (match && match[1]) return match[1].trim();
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket.remoteAddress || 'default';
}

function getCookieJar(sessionKey: string): Map<string, StoredCookie> {
  let jar = cookieJarsBySession.get(sessionKey);
  if (!jar) {
    if (cookieJarsBySession.size > 500) {
      const oldestKey = cookieJarsBySession.keys().next().value;
      if (oldestKey) cookieJarsBySession.delete(oldestKey);
    }
    jar = new Map();
    cookieJarsBySession.set(sessionKey, jar);
  }
  return jar;
}

function storeCookieString(sessionKey: string, targetUrl: URL, rawCookie: string): void {
  const jar = getCookieJar(sessionKey);
  const now = Date.now();
  const parts = rawCookie.split(';').map((p) => p.trim());
  if (!parts[0] || !parts[0].includes('=')) return;
  const eqIdx = parts[0].indexOf('=');
  const name = parts[0].slice(0, eqIdx).trim();
  const value = parts[0].slice(eqIdx + 1).trim();
  if (!name) return;

  let domain = targetUrl.hostname.toLowerCase();
  let cookiePath = '/';
  let expiresAt: number | undefined;

  for (let j = 1; j < parts.length; j++) {
    const attr = parts[j];
    const aEq = attr.indexOf('=');
    const aKey = (aEq !== -1 ? attr.slice(0, aEq) : attr).trim().toLowerCase();
    const aVal = aEq !== -1 ? attr.slice(aEq + 1).trim() : '';
    if (aKey === 'domain' && aVal) {
      domain = aVal.replace(/^\./, '').toLowerCase();
    } else if (aKey === 'path' && aVal) {
      cookiePath = aVal;
    } else if (aKey === 'max-age' && aVal) {
      const secs = Number(aVal);
      if (Number.isFinite(secs)) expiresAt = now + secs * 1000;
    } else if (aKey === 'expires' && aVal && expiresAt === undefined) {
      const ts = Date.parse(aVal);
      if (Number.isFinite(ts)) expiresAt = ts;
    }
  }

  const key = `${domain}|${cookiePath}|${name}`;
  if (expiresAt !== undefined && expiresAt <= now) {
    jar.delete(key);
  } else {
    jar.set(key, { name, value, domain, path: cookiePath, expiresAt });
  }
}

function storeSetCookies(sessionKey: string, targetUrl: URL, rawHeaders: string[]): void {
  for (let i = 0; i < rawHeaders.length; i += 2) {
    if (String(rawHeaders[i] || '').toLowerCase() !== 'set-cookie') continue;
    storeCookieString(sessionKey, targetUrl, String(rawHeaders[i + 1] || ''));
  }
}

function dumpCookiesForClient(sessionKey: string, targetUrl: URL): string {
  const jar = cookieJarsBySession.get(sessionKey);
  if (!jar) return '';
  const now = Date.now();
  const host = targetUrl.hostname.toLowerCase();
  const out: Record<string, StoredCookie> = {};
  for (const [k, c] of jar.entries()) {
    if (c.expiresAt !== undefined && c.expiresAt <= now) {
      jar.delete(k);
      continue;
    }
    if (host === c.domain || host.endsWith('.' + c.domain)) {
      out[k] = c;
    }
  }
  return JSON.stringify(out);
}

function buildCookieHeaderForUrl(sessionKey: string, targetUrl: URL): string {
  const jar = cookieJarsBySession.get(sessionKey);
  const now = Date.now();
  const host = targetUrl.hostname.toLowerCase();
  const pathname = targetUrl.pathname || '/';
  const pairs: string[] = [];

  if (jar) {
    for (const [k, c] of jar.entries()) {
      if (c.expiresAt !== undefined && c.expiresAt <= now) {
        jar.delete(k);
        continue;
      }
      const domainMatch = host === c.domain || host.endsWith('.' + c.domain);
      const pathMatch = pathname.startsWith(c.path);
      if (domainMatch && pathMatch) {
        pairs.push(`${c.name}=${c.value}`);
      }
    }
  }

  return enforceSafeSearchOffCookieString(targetUrl.hostname, pairs.join('; '));
}

export function decodeSethjetHttpTarget(reqUrl: string): URL | null {
  try {
    const idx = reqUrl.indexOf(SETHJET_HTTP_PREFIX);
    if (idx === -1) return null;
    const afterPrefix = reqUrl.slice(idx + SETHJET_HTTP_PREFIX.length);
    if (!afterPrefix) return null;

    const qIdx = afterPrefix.indexOf('?');
    const encodedPart = qIdx !== -1 ? afterPrefix.slice(0, qIdx) : afterPrefix;
    const extraQuery = qIdx !== -1 ? afterPrefix.slice(qIdx + 1) : '';

    let decoded = encodedPart;
    try {
      decoded = decodeURIComponent(encodedPart);
    } catch {}

    decoded = decoded
      .replace(/^https:\/+([^/])/i, 'https://$1')
      .replace(/^http:\/+([^/])/i, 'http://$1');

    if (!/^https?:\/\//i.test(decoded)) {
      return null;
    }

    const parsed = new URL(decoded);
    if (isBlockedPrivateHost(parsed.hostname)) {
      return null;
    }
    if (extraQuery) {
      const extraParams = new URLSearchParams(extraQuery);
      extraParams.forEach((val, key) => {
        if (key !== '__sj_boot' && key !== '__sj_mode') {
          parsed.searchParams.set(key, val);
        }
      });
    }
    return enforceSafeSearchOffUrl(parsed);
  } catch {
    return null;
  }
}

function encodeRedirectUrl(rawLoc: string, base: URL): string {
  try {
    const resolved = new URL(rawLoc, base);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return rawLoc;
    enforceSafeSearchOffUrl(resolved);
    return `${SETHJET_HTTP_PREFIX}${encodeURIComponent(resolved.href)}`;
  } catch {
    return rawLoc;
  }
}

const directHttpAgent = new http.Agent({ keepAlive: true, maxSockets: 64, lookup: unfilteredLookup as any });
const directHttpsAgent = new https.Agent({
  keepAlive: true,
  maxSockets: 64,
  rejectUnauthorized: false,
  lookup: unfilteredLookup as any,
});

function openDirectOrSocksStream(
  targetUrl: URL,
  method: string,
  headers: Record<string, string>,
  bodyBuf: Buffer | null,
  proxyUrlStr: string | null,
  timeoutMs = 20000
): Promise<{ status: number; statusText: string; rawHeaders: string[]; headers: http.IncomingHttpHeaders; stream: http.IncomingMessage }> {
  const isHttps = targetUrl.protocol === 'https:';
  const port = Number(targetUrl.port || (isHttps ? 443 : 80));

  if (!proxyUrlStr) {
    return new Promise((resolve, reject) => {
      const lib = isHttps ? https : http;
      const req = lib.request(
        {
          protocol: targetUrl.protocol,
          hostname: targetUrl.hostname,
          port,
          path: targetUrl.pathname + targetUrl.search,
          method,
          headers,
          agent: isHttps ? directHttpsAgent : directHttpAgent,
          maxHeaderSize: 131072,
        } as any,
        (upRes) => {
          resolve({
            status: upRes.statusCode || 200,
            statusText: upRes.statusMessage || '',
            rawHeaders: upRes.rawHeaders || [],
            headers: upRes.headers,
            stream: upRes,
          });
        }
      );
      req.setTimeout(timeoutMs, () => req.destroy(new Error('Upstream connection timeout')));
      req.on('error', reject);
      if (bodyBuf && bodyBuf.length > 0) req.write(bodyBuf);
      req.end();
    });
  }

  const proxyUrl = new URL(proxyUrlStr);
  if (proxyUrl.protocol === 'socks5:' || proxyUrl.protocol === 'socks5h:') {
    return dialSocks5Tunnel(proxyUrl, targetUrl.hostname, port, 8000).then((tunnelSocket) => {
      return new Promise((resolve, reject) => {
        const socketToUse = isHttps
          ? tls.connect({ socket: tunnelSocket, servername: targetUrl.hostname, rejectUnauthorized: false })
          : tunnelSocket;
        socketToUse.on('error', () => {
          try { socketToUse.destroy(); } catch {}
        });
        const lib = isHttps ? https : http;
        const req = lib.request(
          {
            protocol: targetUrl.protocol,
            hostname: targetUrl.hostname,
            port,
            path: targetUrl.pathname + targetUrl.search,
            method,
            headers,
            maxHeaderSize: 131072,
            createConnection: () => socketToUse,
          } as any,
          (upRes) => {
            resolve({
              status: upRes.statusCode || 200,
              statusText: upRes.statusMessage || '',
              rawHeaders: upRes.rawHeaders || [],
              headers: upRes.headers,
              stream: upRes,
            });
          }
        );
        req.setTimeout(timeoutMs, () => req.destroy(new Error('SOCKS5 upstream timeout')));
        req.on('error', reject);
        if (bodyBuf && bodyBuf.length > 0) req.write(bodyBuf);
        req.end();
      });
    });
  }

  return openDirectOrSocksStream(targetUrl, method, headers, bodyBuf, null, timeoutMs);
}

function readStreamToBuffer(stream: http.IncomingMessage, encoding?: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on('data', (c: Buffer) => chunks.push(c));
    stream.on('error', reject);
    stream.on('end', () => {
      const raw = Buffer.concat(chunks);
      const enc = String(encoding || '').toLowerCase();
      try {
        if (enc.includes('gzip')) return resolve(zlib.gunzipSync(raw));
        if (enc.includes('deflate')) return resolve(zlib.inflateSync(raw));
        if (enc.includes('br')) return resolve(zlib.brotliDecompressSync(raw));
      } catch {}
      resolve(raw);
    });
  });
}

function looksLikeBotChallenge(status: number, headers: http.IncomingHttpHeaders, bodyText?: string): boolean {
  if (headers['cf-mitigated']) return true;
  if (status === 403 || status === 429) {
    if (!bodyText) return true;
    const lower = bodyText.toLowerCase();
    return (
      lower.includes('just a moment') ||
      lower.includes('cf-browser-verification') ||
      lower.includes('attention required') ||
      lower.includes('unusual traffic') ||
      lower.includes('verify you are human') ||
      lower.includes('enable javascript and cookies')
    );
  }
  return false;
}

export function mountSethjetHttpFallback(
  app: express.Express,
  options?: {
    getProxyForHost?: (hostname: string, sessionKey: string, slotOffset?: number) => string | null;
    patchYoutubeHtml?: (html: string, targetUrl: URL) => Promise<string>;
    patchYoutubePlayerJson?: (jsonText: string, targetUrl: URL) => Promise<string>;
    onYtStream?: (req: express.Request, res: express.Response, videoId: string) => Promise<void>;
  }
): void {
  // Client cookie sync beacon for Turnstile/JS challenge clearance persistence
  app.post('/__sethjet_cookie', (req, res) => {
    try {
      const rawTarget = String(req.body?.targetUrl || '');
      const rawCookie = String(req.body?.cookie || '');
      if (!rawTarget || !rawCookie) return res.status(400).json({ ok: false });
      const u = new URL(rawTarget);
      if ((u.protocol !== 'http:' && u.protocol !== 'https:') || isBlockedPrivateHost(u.hostname)) {
        return res.status(400).json({ ok: false });
      }
      storeCookieString(getSessionKey(req), u, rawCookie);
      return res.json({ ok: true });
    } catch {
      return res.status(400).json({ ok: false });
    }
  });

  app.all('/sethjet-http/*', async (req, res) => {
    const targetUrl = decodeSethjetHttpTarget(req.originalUrl || req.url);
    if (!targetUrl) {
      return res.status(400).send('Invalid SethJet target URL');
    }

    if (
      options?.onYtStream &&
      targetUrl.hostname.toLowerCase().endsWith('youtube.com') &&
      targetUrl.pathname === '/__frost_yt_stream__'
    ) {
      const vid = targetUrl.searchParams.get('v') || '';
      await options.onYtStream(req, res, vid);
      return;
    }

    const sessionKey = getSessionKey(req);

    let bodyBuf: Buffer | null = null;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (Buffer.isBuffer((req as any).body)) {
        bodyBuf = (req as any).body;
      } else if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
        const ct = String(req.headers['content-type'] || '');
        if (ct.includes('application/x-www-form-urlencoded')) {
          bodyBuf = Buffer.from(new URLSearchParams(req.body as Record<string, string>).toString());
        } else {
          bodyBuf = Buffer.from(JSON.stringify(req.body));
        }
      } else if (!req.readableEnded) {
        bodyBuf = await new Promise<Buffer>((resolve) => {
          const chunks: Buffer[] = [];
          req.on('data', (c: Buffer) => chunks.push(c));
          req.on('end', () => resolve(Buffer.concat(chunks)));
          req.on('error', () => resolve(Buffer.alloc(0)));
        });
      }
    }

    const fetchDest = String(req.headers['sec-fetch-dest'] || 'document');
    const upHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
      Accept: String(
        req.headers.accept ||
          (fetchDest === 'document'
            ? 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'
            : '*/*')
      ),
      'Accept-Language': String(req.headers['accept-language'] || 'en-US,en;q=0.9'),
      'Accept-Encoding': 'gzip, deflate, br',
      'Sec-CH-UA': '"Chromium";v="134", "Not:A-Brand";v="24", "Google Chrome";v="134"',
      'Sec-CH-UA-Mobile': '?0',
      'Sec-CH-UA-Platform': '"Windows"',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-Mode': fetchDest === 'document' ? 'navigate' : 'cors',
      'Sec-Fetch-Dest': fetchDest,
      Host: targetUrl.host,
      Referer: targetUrl.origin + '/',
    };

    if (fetchDest === 'document') {
      upHeaders['Upgrade-Insecure-Requests'] = '1';
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      upHeaders['Origin'] = targetUrl.origin;
    }
    if (typeof req.headers['content-type'] === 'string') {
      upHeaders['Content-Type'] = req.headers['content-type'];
    }
    if (typeof req.headers.range === 'string') {
      upHeaders['Range'] = req.headers.range;
    }
    if (bodyBuf && bodyBuf.length > 0) {
      upHeaders['Content-Length'] = String(bodyBuf.length);
    }

    const cookieStr = buildCookieHeaderForUrl(sessionKey, targetUrl);
    if (cookieStr) {
      upHeaders['Cookie'] = cookieStr;
    }

    try {
      const primaryProxy = options?.getProxyForHost ? options.getProxyForHost(targetUrl.hostname, sessionKey, 0) : null;
      let upResult: Awaited<ReturnType<typeof openDirectOrSocksStream>>;
      try {
        upResult = await openDirectOrSocksStream(targetUrl, req.method, upHeaders, bodyBuf, primaryProxy, 20000);
      } catch (proxyErr) {
        if (primaryProxy) {
          upResult = await openDirectOrSocksStream(targetUrl, req.method, upHeaders, bodyBuf, null, 20000);
        } else {
          throw proxyErr;
        }
      }

      // If upstream returned a bot challenge and a clean proxy slot exists, escalate across configured slots
      if (looksLikeBotChallenge(upResult.status, upResult.headers) && options?.getProxyForHost) {
        for (const offset of [1, 2]) {
          const backupProxy = options.getProxyForHost(targetUrl.hostname, sessionKey, offset);
          if (!backupProxy || backupProxy === primaryProxy) continue;
          try {
            const retried = await openDirectOrSocksStream(targetUrl, req.method, upHeaders, bodyBuf, backupProxy, 20000);
            upResult.stream.resume();
            upResult = retried;
            if (!looksLikeBotChallenge(upResult.status, upResult.headers)) break;
          } catch {}
        }
      }

      storeSetCookies(sessionKey, targetUrl, upResult.rawHeaders);

      for (const [k, v] of Object.entries(upResult.headers)) {
        if (v === undefined) continue;
        const lower = k.toLowerCase();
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
          lower === 'connection'
        ) {
          continue;
        }
        if (lower === 'location') {
          const locVal = Array.isArray(v) ? v[0] : String(v);
          res.setHeader('Location', encodeRedirectUrl(locVal, targetUrl));
          continue;
        }
        res.setHeader(k, v);
      }

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Frame-Options', 'ALLOWALL');

      if ([301, 302, 303, 307, 308].includes(upResult.status) && res.getHeader('Location')) {
        upResult.stream.resume();
        return res.status(upResult.status).end();
      }

      const contentType = String(upResult.headers['content-type'] || '').toLowerCase();
      const isHtml = contentType.includes('text/html') || contentType.includes('application/xhtml+xml');
      const isCss = contentType.includes('text/css');
      const isJs = contentType.includes('javascript') || contentType.includes('ecmascript');
      const isYtPlayerJson =
        targetUrl.hostname.toLowerCase().endsWith('youtube.com') &&
        targetUrl.pathname.startsWith('/youtubei/v1/player');

      if (isHtml || isCss || isJs || isYtPlayerJson) {
        res.removeHeader('content-encoding');
        res.removeHeader('content-length');
        const buf = await readStreamToBuffer(upResult.stream, String(upResult.headers['content-encoding'] || ''));
        let text = buf.toString('utf8');

        if (isYtPlayerJson && options?.patchYoutubePlayerJson) {
          try {
            text = await options.patchYoutubePlayerJson(text, targetUrl);
          } catch {}
          res.status(upResult.status);
          return res.send(text);
        }

        if (isHtml) {
          if (options?.patchYoutubeHtml) {
            try {
              text = await options.patchYoutubeHtml(text, targetUrl);
            } catch {}
          }
          text = rewriteHtml(text, targetUrl, {
            prefix: SETHJET_HTTP_PREFIX,
            cookieDump: dumpCookiesForClient(sessionKey, targetUrl),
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

        res.status(upResult.status);
        return res.send(text);
      }

      res.status(upResult.status);
      req.on('close', () => {
        if (!res.writableEnded) {
          try { upResult.stream.destroy(); } catch {}
        }
      });
      upResult.stream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      upResult.stream.pipe(res);
    } catch (err: any) {
      if (!res.headersSent) {
        try {
          const directRes = await openDirectOrSocksStream(targetUrl, req.method, upHeaders, bodyBuf, null, 20000);
          res.status(directRes.status);
          for (const [k, v] of Object.entries(directRes.headers)) {
            if (v !== undefined) res.setHeader(k, v);
          }
          directRes.stream.pipe(res);
          return;
        } catch {}
        res.status(502).send(
          `<!DOCTYPE html><html><body style="background:#090d16;color:#f8fafc;font-family:system-ui;padding:32px;"><h2>SethJet Proxy Error</h2><p>${String(
            err?.message || err || 'Upstream connection failed'
          ).replace(/</g, '&lt;')}</p><button onclick="location.reload()" style="padding:10px 18px;border-radius:8px;border:0;background:#3b82f6;color:#fff;font-weight:700;cursor:pointer;">Retry</button></body></html>`
        );
      }
    }
  });
}
