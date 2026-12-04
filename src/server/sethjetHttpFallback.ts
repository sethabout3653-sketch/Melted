import type express from 'express';
import fs from 'fs';
import path from 'path';
import http from 'http';
import https from 'https';
import tls from 'tls';
import zlib from 'zlib';
import {
  enforceSafeSearchOffCookieString,
} from '../utils/safeSearchOff';
import { unfilteredLookup } from './dohResolver';
import { dialSocks5Tunnel } from './wispSocks5Socket';
import {
  decodeProxyTargetUrl,
  rewriteHtml,
  rewriteCss,
  rewriteJsWithEsmUrls,
} from '../sethjet/rewriterCore';

export const SETHJET_HTTP_PREFIX = '/sethjet-http/';

interface StoredCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
}

const COOKIE_PERSIST_FILE = path.join(process.cwd(), '.sethjet-cookies.json');
const cookieJarsBySession = new Map<string, Map<string, StoredCookie>>();
let cookieDiskLoaded = false;
let cookieSaveTimer: ReturnType<typeof setTimeout> | null = null;

function loadCookiesFromDiskOnce(): void {
  if (cookieDiskLoaded) return;
  cookieDiskLoaded = true;
  try {
    if (!fs.existsSync(COOKIE_PERSIST_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(COOKIE_PERSIST_FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      for (const [sid, entries] of Object.entries(raw)) {
        if (!entries || typeof entries !== 'object') continue;
        const jar = new Map<string, StoredCookie>();
        for (const [k, v] of Object.entries(entries as Record<string, StoredCookie>)) {
          if (v && typeof v === 'object' && v.name) {
            jar.set(k, {
              name: String(v.name),
              value: String(v.value ?? ''),
              domain: String(v.domain || '').toLowerCase(),
              path: String(v.path || '/'),
            });
          }
        }
        cookieJarsBySession.set(sid, jar);
      }
    }
  } catch {}
}

function scheduleCookieDiskSave(): void {
  if (cookieSaveTimer) return;
  cookieSaveTimer = setTimeout(() => {
    cookieSaveTimer = null;
    try {
      const out: Record<string, Record<string, StoredCookie>> = {};
      for (const [sid, jar] of cookieJarsBySession.entries()) {
        if (jar.size === 0) continue;
        const jarObj: Record<string, StoredCookie> = {};
        for (const [k, c] of jar.entries()) {
          jarObj[k] = c;
        }
        out[sid] = jarObj;
      }
      fs.writeFile(COOKIE_PERSIST_FILE, JSON.stringify(out), () => {});
    } catch {}
  }, 500);
}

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
  loadCookiesFromDiskOnce();
  const cookieHeader = String(req.headers.cookie || '');
  const match = cookieHeader.match(/(?:^|;\s*)sethjet_sid=([^;]+)/);
  if (match && match[1]) return match[1].trim();
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket.remoteAddress || 'default';
}

function getCookieJar(sessionKey: string): Map<string, StoredCookie> {
  loadCookiesFromDiskOnce();
  let jar = cookieJarsBySession.get(sessionKey);
  if (!jar) {
    jar = new Map();
    cookieJarsBySession.set(sessionKey, jar);
  }
  return jar;
}

function storeCookieString(sessionKey: string, targetUrl: URL, rawCookie: string): void {
  const jar = getCookieJar(sessionKey);
  const parts = rawCookie.split(';').map((p) => p.trim());
  if (!parts[0] || !parts[0].includes('=')) return;
  const eqIdx = parts[0].indexOf('=');
  const name = parts[0].slice(0, eqIdx).trim();
  const value = parts[0].slice(eqIdx + 1).trim();
  if (!name) return;

  let domain = targetUrl.hostname.toLowerCase();
  let cookiePath = '/';

  for (let j = 1; j < parts.length; j++) {
    const attr = parts[j];
    const aEq = attr.indexOf('=');
    const aKey = (aEq !== -1 ? attr.slice(0, aEq) : attr).trim().toLowerCase();
    const aVal = aEq !== -1 ? attr.slice(aEq + 1).trim() : '';
    if (aKey === 'domain' && aVal) {
      domain = aVal.replace(/^\./, '').toLowerCase();
    } else if (aKey === 'path' && aVal) {
      cookiePath = aVal;
    }
  }

  const key = `${domain}|${cookiePath}|${name}`;
  // Save cookies forever across restarts and sessions
  jar.set(key, { name, value, domain, path: cookiePath });
  scheduleCookieDiskSave();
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
  const host = targetUrl.hostname.toLowerCase();
  const out: Record<string, StoredCookie> = {};
  for (const [k, c] of jar.entries()) {
    if (host === c.domain || host.endsWith('.' + c.domain)) {
      out[k] = c;
    }
  }
  return JSON.stringify(out);
}

function buildCookieHeaderForUrl(sessionKey: string, targetUrl: URL): string {
  const jar = cookieJarsBySession.get(sessionKey);
  const host = targetUrl.hostname.toLowerCase();
  const pathname = targetUrl.pathname || '/';
  const pairs: string[] = [];
  let hasConsent = false;
  let hasSocs = false;
  let hasPref = false;

  if (jar) {
    for (const c of jar.values()) {
      const domainMatch = host === c.domain || host.endsWith('.' + c.domain);
      const pathMatch = pathname.startsWith(c.path);
      if (domainMatch && pathMatch) {
        const upper = c.name.toUpperCase();
        if (upper === 'CONSENT') hasConsent = true;
        if (upper === 'SOCS') hasSocs = true;
        if (upper === 'PREF') hasPref = true;
        pairs.push(`${c.name}=${c.value}`);
      }
    }
  }

  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
    if (!hasConsent) pairs.push('CONSENT=YES+cb.20210328-17-p0.en+FX+299');
    if (!hasSocs) pairs.push('SOCS=CAISHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiA_LyaBg');
    if (!hasPref) pairs.push('PREF=f6=40000000&hl=en&gl=US');
  }

  return enforceSafeSearchOffCookieString(targetUrl.hostname, pairs.join('; '));
}

export function decodeSethjetHttpTarget(reqUrl: string): URL | null {
  const parsed = decodeProxyTargetUrl(reqUrl, [SETHJET_HTTP_PREFIX, '/sethjet/']);
  if (!parsed) return null;
  if (isBlockedPrivateHost(parsed.hostname)) return null;
  return parsed;
}

function encodeRedirectUrl(rawLoc: string, base: URL): string {
  try {
    const resolved = new URL(rawLoc, base);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return rawLoc;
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
      if (bodyBuf && bodyBuf.length > 0 && method !== 'GET' && method !== 'HEAD') req.write(bodyBuf);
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
        if (bodyBuf && bodyBuf.length > 0 && method !== 'GET' && method !== 'HEAD') req.write(bodyBuf);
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

const SKIP_FORWARD_HEADERS = new Set([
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

export function mountSethjetHttpFallback(
  app: express.Express,
  options?: {
    getProxyForHost?: (hostname: string, sessionKey: string, slotOffset?: number) => string | null;
  }
): void {
  loadCookiesFromDiskOnce();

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

    const sessionKey = getSessionKey(req);

    // Ensure persistent session ID cookie so cookies remain attached across browser reloads forever
    if (!String(req.headers.cookie || '').includes('sethjet_sid=')) {
      res.setHeader('Set-Cookie', `sethjet_sid=${encodeURIComponent(sessionKey)}; Path=/; Max-Age=315360000; SameSite=Lax`);
    }

    let bodyBuf: Buffer | null = null;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (Buffer.isBuffer((req as any).body)) {
        bodyBuf = (req as any).body;
      } else if (typeof (req as any).body === 'string') {
        bodyBuf = Buffer.from((req as any).body);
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
    const upHeaders: Record<string, string> = {};

    // Forward safe incoming headers (Authorization, X-Goog-*, X-Requested-With, Content-Type, Accept, Range, etc.)
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      const lower = k.toLowerCase();
      if (SKIP_FORWARD_HEADERS.has(lower) || lower.startsWith('cf-') || lower.startsWith('x-forwarded-') || lower.startsWith('x-vercel-')) {
        continue;
      }
      upHeaders[k] = Array.isArray(v) ? v.join(', ') : String(v);
    }

    const isMobileTarget = targetUrl.hostname === 'm.youtube.com' || targetUrl.hostname.startsWith('m.');
    if (isMobileTarget) {
      upHeaders['User-Agent'] =
        'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
      upHeaders['Sec-CH-UA-Mobile'] = '?1';
      upHeaders['Sec-CH-UA-Platform'] = '"Android"';
    } else {
      upHeaders['User-Agent'] =
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
      upHeaders['Sec-CH-UA-Mobile'] = '?0';
      upHeaders['Sec-CH-UA-Platform'] = '"Windows"';
    }
    if (!upHeaders['accept'] && !upHeaders['Accept']) {
      upHeaders['Accept'] =
        fetchDest === 'document'
          ? 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'
          : '*/*';
    }
    if (!upHeaders['accept-language'] && !upHeaders['Accept-Language']) {
      upHeaders['Accept-Language'] = 'en-US,en;q=0.9';
    }
    upHeaders['Accept-Encoding'] = 'gzip, deflate, br';
    upHeaders['Sec-CH-UA'] = '"Chromium";v="134", "Not:A-Brand";v="24", "Google Chrome";v="134"';
    upHeaders['Sec-Fetch-Site'] = 'none';
    upHeaders['Sec-Fetch-Mode'] = fetchDest === 'document' ? 'navigate' : 'cors';
    upHeaders['Sec-Fetch-Dest'] = fetchDest;
    upHeaders['Host'] = targetUrl.host;
    upHeaders['Referer'] = targetUrl.origin + '/';

    if (fetchDest === 'document') {
      upHeaders['Upgrade-Insecure-Requests'] = '1';
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      upHeaders['Origin'] = targetUrl.origin;
      if (bodyBuf && bodyBuf.length > 0) {
        upHeaders['Content-Length'] = String(bodyBuf.length);
      }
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

      if (isHtml || isCss || isJs) {
        res.removeHeader('content-encoding');
        res.removeHeader('content-length');
        const buf = await readStreamToBuffer(upResult.stream, String(upResult.headers['content-encoding'] || ''));
        let text = buf.toString('utf8');

        if (isHtml) {
          text = rewriteHtml(text, targetUrl, {
            prefix: SETHJET_HTTP_PREFIX,
            cookieDump: dumpCookiesForClient(sessionKey, targetUrl),
            clientScripts: [
              '/sethjet/sethjet.config.js',
              '/sethjet/sethjet.rewriter.js',
              '/sethjet/sethjet.client.js',
            ],
          });
          const botBypassScript = `<script id="__SETHJET_BOT_BYPASS__">(function(){
try {
  try { Object.defineProperty(navigator, 'webdriver', { get: function() { return undefined; }, configurable: true }); } catch(e) {}
  try {
    if (!navigator.plugins || navigator.plugins.length === 0) {
      Object.defineProperty(navigator, 'plugins', {
        get: function() {
          return [
            { name: 'PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
            { name: 'Chrome PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
            { name: 'Chromium PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' }
          ];
        },
        configurable: true
      });
    }
  } catch(e) {}
  try {
    if (!window.chrome) {
      window.chrome = { runtime: {}, loadTimes: function() { return {}; }, csi: function() { return {}; }, app: { isInstalled: false } };
    }
  } catch(e) {}
  try { Object.defineProperty(navigator, 'languages', { get: function() { return ['en-US', 'en']; }, configurable: true }); } catch(e) {}
  function assist() {
    try {
      var frames = document.querySelectorAll('iframe[src*="cloudflare"], iframe[src*="turnstile"], iframe[src*="hcaptcha"], iframe[src*="recaptcha"]');
      for (var f = 0; f < frames.length; f++) {
        try {
          var doc = frames[f].contentDocument || (frames[f].contentWindow && frames[f].contentWindow.document);
          if (doc) {
            var box = doc.querySelector('input[type="checkbox"], .ctp-checkbox-label, #challenge-stage input, [data-sitekey] input, button[role="checkbox"]');
            if (box && !box.checked) { box.click(); }
          }
        } catch(e) {}
      }
      var direct = document.querySelector('.cf-turnstile input[type="checkbox"], #challenge-stage input[type="checkbox"], .ctp-checkbox-label, #cf-stage input[type="checkbox"], [data-sitekey] input[type="checkbox"], button[role="checkbox"]');
      if (direct && !direct.checked) { direct.click(); }
    } catch(e) {}
  }
  setInterval(assist, 800);
} catch(e) {}
})();</script>`;
          if (text.includes('</head>')) {
            text = text.replace('</head>', `${botBypassScript}</head>`);
          } else {
            text = `${botBypassScript}${text}`;
          }
          if (targetUrl.hostname.toLowerCase().includes('youtube.com')) {
            const ytBridge = `<style data-sethjet-yt="true">
  ytm-app, ytd-app { display: block !important; visibility: visible !important; opacity: 1 !important; }
  #skeleton { transition: opacity 0.3s ease; }
</style>
<script data-sethjet-yt="true">
(function() {
  function dismissSkeletons() {
    var sk = document.getElementById('skeleton');
    if (sk && sk.parentNode) {
      sk.style.display = 'none';
      sk.style.opacity = '0';
      sk.style.pointerEvents = 'none';
    }
    var app = document.querySelector('ytm-app, ytd-app');
    if (app) { app.style.display = 'block'; app.style.visibility = 'visible'; }
  }
  setTimeout(dismissSkeletons, 2500);
  setTimeout(dismissSkeletons, 5000);
})();
</script>`;
            text = text.replace('</head>', `${ytBridge}</head>`);
          }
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
