import express from 'express';
import path from 'path';
import fs from 'fs';
import http from 'http';
import type stream from 'stream';
import { createRequire } from 'module';
import {
  RammerheadCookieEntry,
  generateRammerheadSessionId,
  isValidRammerheadSessionId,
  extractRammerheadSessionAndUrl,
  mergeCookieRecordMap,
  parseSetCookieHeader,
  buildCookieHeaderForUrl,
  normalizeTargetProtocolSlashes,
} from '../utils/rammerheadCore';
import { enforceSafeSearchOffUrl } from '../utils/safeSearchOff';

const require = createRequire(import.meta.url);

// Official binary-person/rammerhead v1.3.1 modules (built into vendor/rammerhead-v1.3.1/src)
const VENDOR_SRC = path.resolve(process.cwd(), 'vendor/rammerhead-v1.3.1/src');
const RammerheadProxy = require(path.join(VENDOR_SRC, 'classes/RammerheadProxy'));
const RammerheadSessionFileCache = require(path.join(VENDOR_SRC, 'classes/RammerheadSessionFileCache'));
const RammerheadLogging = require(path.join(VENDOR_SRC, 'classes/RammerheadLogging'));
const RammerheadJSMemCache = require(path.join(VENDOR_SRC, 'classes/RammerheadJSMemCache'));
const RammerheadSession = require(path.join(VENDOR_SRC, 'classes/RammerheadSession'));
const StrShuffler = require(path.join(VENDOR_SRC, 'util/StrShuffler'));
const URLPath = require(path.join(VENDOR_SRC, 'util/URLPath'));
const httpResponse = require(path.join(VENDOR_SRC, 'util/httpResponse'));
const getSessionId = require(path.join(VENDOR_SRC, 'util/getSessionId'));
const exitHook = require('async-exit-hook');

export interface RammerheadYoutubeHooks {
  fetchYoutubeVrPlayer?: (videoId: string) => Promise<Record<string, any> | null>;
  patchYtInitialPlayerResponseHtml?: (html: string, vrData: Record<string, any>) => string | null;
  streamYoutubeVideo?: (req: express.Request, res: express.Response, videoId: string) => Promise<void>;
}

export const RAMMERHEAD_SERVER_CONFIG = {
  version: '1.3.1',
  sessionTimeout: 0, // Never expire / permanent sessions forever
  saveSessions: true,
  enableIpCheck: false,
};

let proxyServer: any = null;
let sessionStore: any = null;
let globalCookieStore: Record<string, { cookies: Record<string, RammerheadCookieEntry>; updatedAt: number }> = {};
let cookieStoreFilePath = '';
let saveCookiesTimer: NodeJS.Timeout | null = null;

function atomicWriteJson(filePath: string, data: unknown) {
  if (!filePath) return;
  try {
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {}
}

function scheduleSaveCookies() {
  if (!cookieStoreFilePath) return;
  if (saveCookiesTimer) return;
  saveCookiesTimer = setTimeout(() => {
    saveCookiesTimer = null;
    atomicWriteJson(cookieStoreFilePath, globalCookieStore);
  }, 300);
}

function loadCookieStoreFromDisk() {
  if (cookieStoreFilePath && fs.existsSync(cookieStoreFilePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cookieStoreFilePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        globalCookieStore = parsed;
      }
    } catch {}
  }
}

function parseServerInfoFromReq(req: http.IncomingMessage) {
  const rawProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const isEncrypted = Boolean((req.socket as any)?.encrypted);
  const protocol: 'https:' | 'http:' = rawProto === 'https' || isEncrypted ? 'https:' : 'http:';

  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '127.0.0.1:3000')
    .split(',')[0]
    .trim();

  let hostname = rawHost || '127.0.0.1';
  let explicitPort = '';
  const bracketMatch = rawHost.match(/^(\[[^\]]+\])(?::(\d+))?$/);
  if (bracketMatch) {
    hostname = bracketMatch[1];
    explicitPort = bracketMatch[2] || '';
  } else if (rawHost.includes(':')) {
    const idx = rawHost.lastIndexOf(':');
    hostname = rawHost.slice(0, idx);
    explicitPort = rawHost.slice(idx + 1);
  }

  const port = Number(explicitPort || (protocol === 'https:' ? 443 : 80));
  return {
    hostname,
    port,
    crossDomainPort: port,
    protocol,
  };
}

/**
 * Normalizes incoming `/api/rammerhead/...` URLs and referers into canonical Rammerhead v1.3.1
 * paths (`/:sessionId/:targetUrl`) and ensures valid 32-hex sessions exist in the persistent store.
 */
function normalizeIncomingRammerheadRequest(req: http.IncomingMessage): string | null {
  const rawUrl = req.url || '/';

  // Unwrap `/api/rammerhead/:sessionId/:targetUrl` or `/api/rammerhead/<serviceRoute>`
  if (rawUrl.startsWith('/api/rammerhead/') && !rawUrl.startsWith('/api/rammerhead/cookies')) {
    let stripped = rawUrl.slice('/api/rammerhead'.length);
    // Restore collapsed `https:/example` -> `https://example` from proxy path normalization
    stripped = stripped.replace(/^(\/[a-f0-9]{32}(?:![^/]+)?\/)(https?):\/+([^/])/i, '$1$2://$3');
    req.url = stripped || '/';
  } else {
    req.url = rawUrl.replace(/^(\/[a-f0-9]{32}(?:![^/]+)?\/)(https?):\/+([^/])/i, '$1$2://$3');
  }

  if (typeof req.headers.referer === 'string' && req.headers.referer.includes('/api/rammerhead/')) {
    req.headers.referer = req.headers.referer.replace('/api/rammerhead/', '/');
  }

  const rawSid =
    getSessionId(req.url) ||
    getSessionId(req.headers.referer) ||
    '';
  const cleanSid = rawSid && isValidRammerheadSessionId(rawSid) ? rawSid.toLowerCase() : '';

  if (cleanSid && sessionStore && !sessionStore.has(cleanSid)) {
    try {
      const s = new RammerheadSession();
      sessionStore.addSerializedSession(cleanSid, s.serializeSession());
      // Hydrate any stored additive cookies into the official session jar
      const hydrated = sessionStore.get(cleanSid);
      if (hydrated) {
        syncCookiesIntoOfficialSession(cleanSid, hydrated);
      }
    } catch {}
  }
  return cleanSid || null;
}

function syncCookiesIntoOfficialSession(sessionId: string, officialSess: any) {
  if (!officialSess || !officialSess.cookies) return;
  const combined = mergeCookieRecordMap(
    globalCookieStore['default']?.cookies,
    globalCookieStore[sessionId]?.cookies
  );
  const entries = Object.values(combined);
  if (!entries.length) return;
  for (const entry of entries) {
    if (!entry || !entry.name || !entry.domain) continue;
    try {
      const dom = String(entry.domain).replace(/^\.+/, '');
      const url = `https://${dom}${entry.path || '/'}`;
      const existing = officialSess.cookies.getCookieHeader?.(url) || '';
      if (!existing.includes(`${entry.name}=`)) {
        officialSess.cookies.setCookies?.([`${entry.name}=${entry.value ?? ''}; Domain=${dom}; Path=${entry.path || '/'}`], url);
      }
    } catch {}
  }
}

export function getActiveFallbackSessionId(): string {
  if (sessionStore) {
    try {
      const keys: string[] = sessionStore.keys();
      if (keys.length > 0) {
        return keys[0];
      }
      const id = generateRammerheadSessionId();
      const s = new RammerheadSession();
      sessionStore.addSerializedSession(id, s.serializeSession());
      return id;
    } catch {}
  }
  return generateRammerheadSessionId();
}

const OFFICIAL_SERVICE_PATHS = new Set([
  '/rammerhead.js',
  '/hammerhead.js',
  '/worker-hammerhead.js',
  '/transport-worker.js',
  '/task.js',
  '/iframe-task.js',
  '/messaging',
  '/syncLocalStorage',
  '/api/dictionary',
  '/newsession',
  '/sessionexists',
  '/editsession',
  '/deletesession',
  '/needpassword',
  '/mainport',
  '/api/cloudflare-bulldozer',
  '/api/cloudflare-bulldozer-status',
  '/api/cloudflare-bulldozer-response',
  '/api/cloudflare-bulldozer-free',
]);

function isRammerheadHandledUrl(rawUrl: string): boolean {
  const pathname = (rawUrl || '/').split('?')[0];
  if (pathname === '/api/rammerhead/cookies') return false; // Handled directly via Express JSON routes
  if (OFFICIAL_SERVICE_PATHS.has(pathname)) return true;
  if (pathname.startsWith('/api/rammerhead/')) return true;
  if (/^\/[a-f0-9]{32}(?:[!\/]|$)/i.test(pathname)) return true;
  if (proxyServer) {
    try {
      if (proxyServer.checkIsRoute({ method: 'GET', url: rawUrl })) return true;
      if (proxyServer.checkIsRoute({ method: 'POST', url: rawUrl })) return true;
    } catch {}
  }
  return false;
}

export function handleRammerheadUpgrade(
  req: http.IncomingMessage,
  socket: stream.Duplex,
  head: Buffer
): boolean {
  if (!proxyServer) return false;
  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0];
  if (
    pathname === '/messaging' ||
    pathname.startsWith('/api/rammerhead/') ||
    /^\/[a-f0-9]{32}(?:[!\/]|$)/i.test(pathname) ||
    pathname.endsWith('/messaging')
  ) {
    normalizeIncomingRammerheadRequest(req);
    proxyServer._onUpgradeRequest(req, socket, head);
    return true;
  }
  return false;
}

export function initRammerheadEngine(
  app: express.Express,
  baseDir: string,
  youtubeHooks?: RammerheadYoutubeHooks
) {
  const uploadsDir = path.resolve(baseDir, 'uploads');
  const sessionsDir = path.join(uploadsDir, 'rammerhead-v131-sessions');
  if (!fs.existsSync(sessionsDir)) {
    fs.mkdirSync(sessionsDir, { recursive: true });
  }
  cookieStoreFilePath = path.join(uploadsDir, 'rammerhead_cookies_store.json');
  loadCookieStoreFromDisk();

  const logger = new RammerheadLogging({
    logLevel: 'warn',
    generatePrefix: (level: string) => `[Rammerhead v1.3.1 ${level.toUpperCase()}] `,
  });

  proxyServer = new RammerheadProxy({
    logger,
    loggerGetIP: (req: http.IncomingMessage) =>
      String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1')
        .split(',')[0]
        .trim(),
    dontListen: true,
    crossDomainPort: null,
    getServerInfo: parseServerInfoFromReq,
    disableLocalStorageSync: false,
    jsCache: new RammerheadJSMemCache(50 * 1024 * 1024),
    disableHttp2: false,
    requestTimeoutAjax: 2 * 60 * 1000,
    requestTimeoutPage: 30 * 1000,
    stuckRequestTimeout: 3 * 60 * 1000,
  });

  // Preserve WebSocketServer (`wss1`) on dynamic reverse-proxy ServerInfo for `/messaging`
  const origRewriteServerInfo = proxyServer._rewriteServerInfo.bind(proxyServer);
  proxyServer._rewriteServerInfo = (req: http.IncomingMessage) => {
    const info = origRewriteServerInfo(req);
    info.wss = proxyServer.wss1;
    return info;
  };

  // Permanent disk-persisted session store: staleCleanupOptions=null & deleteUnused=false
  sessionStore = new RammerheadSessionFileCache({
    saveDirectory: sessionsDir,
    logger,
    cacheTimeout: 1000 * 60 * 60 * 24,
    cacheCheckInterval: 1000 * 60 * 10,
    deleteUnused: false,
    deleteCorruptedSessions: true,
    staleCleanupOptions: null,
  });
  sessionStore.attachToProxy(proxyServer);

  // Strip CDN/proxy headers and enforce frame-embedding + SafeSearch-off pipeline
  proxyServer.addToOnRequestPipeline((req: any, _res: any, _serverInfo: any, isRoute: boolean) => {
    if (isRoute) return;
    for (const h of [
      'cf-ipcountry',
      'cf-ray',
      'x-forwarded-proto',
      'x-forwarded-host',
      'x-forwarded-for',
      'cf-visitor',
      'cf-connecting-ip',
      'cdn-loop',
      'x-real-ip',
    ]) {
      delete req.headers[h];
    }

    // Rewrite SafeSearch parameters on search engines before upstream request
    if (typeof req.url === 'string' && /^\/[a-f0-9]{32}(?:![^/]+)?\/https?:/i.test(req.url)) {
      const m = req.url.match(/^(\/[a-f0-9]{32}(?:![^/]+)?\/)(.+)$/i);
      if (m) {
        try {
          const clean = enforceSafeSearchOffUrl(new URL(normalizeTargetProtocolSlashes(m[2])));
          req.url = `${m[1]}${clean.href}`;
        } catch {}
      }
    }
  });

  proxyServer.rewriteServerHeaders = {
    'permissions-policy': (val?: string) => (val ? val.replace(/sync-xhr/g, 'sync-yes') : undefined),
    'feature-policy': (val?: string) => (val ? val.replace(/sync-xhr/g, 'sync-yes') : undefined),
    'referrer-policy': () => 'no-referrer-when-downgrade',
    'x-frame-options': () => undefined,
    'cross-origin-opener-policy': () => undefined,
    'cross-origin-embedder-policy': () => undefined,
    'cross-origin-resource-policy': () => undefined,
    'report-to': () => undefined,
    'access-control-allow-origin': () => '*',
  };

  // Override official session routes with permanent non-expiring, password-free behavior
  proxyServer.GET('/needpassword', (_req: any, res: any) => {
    res.end('false');
  });
  proxyServer.GET('/mainport', (_req: any, res: any) => {
    res.end('');
  });
  proxyServer.GET('/newsession', (_req: any, res: any) => {
    const id = generateRammerheadSessionId();
    const session = new RammerheadSession();
    sessionStore.addSerializedSession(id, session.serializeSession());
    const opened = sessionStore.get(id);
    if (opened) syncCookiesIntoOfficialSession(id, opened);
    res.end(id);
  });
  proxyServer.POST('/newsession', (_req: any, res: any) => {
    const id = generateRammerheadSessionId();
    const session = new RammerheadSession();
    sessionStore.addSerializedSession(id, session.serializeSession());
    const opened = sessionStore.get(id);
    if (opened) syncCookiesIntoOfficialSession(id, opened);
    res.end(id);
  });
  proxyServer.GET('/sessionexists', (req: any, res: any) => {
    const id = String(new URLPath(req.url).get('id') || '').trim().toLowerCase();
    if (!id) {
      return httpResponse.badRequest(logger, req, res, '127.0.0.1', 'Must specify id parameter');
    }
    if (isValidRammerheadSessionId(id)) {
      if (!sessionStore.has(id)) {
        const session = new RammerheadSession();
        sessionStore.addSerializedSession(id, session.serializeSession());
        const opened = sessionStore.get(id);
        if (opened) syncCookiesIntoOfficialSession(id, opened);
      }
      return res.end('exists');
    }
    res.end('not found');
  });
  proxyServer.GET('/editsession', (req: any, res: any) => {
    const { id, httpProxy, enableShuffling } = new URLPath(req.url).getParams();
    if (!id || !isValidRammerheadSessionId(id)) {
      return httpResponse.badRequest(logger, req, res, '127.0.0.1', 'not found');
    }
    if (!sessionStore.has(id)) {
      sessionStore.addSerializedSession(id, new RammerheadSession().serializeSession());
    }
    const session = sessionStore.get(id);
    if (httpProxy) {
      session.setExternalProxySettings(String(httpProxy).replace(/^http:\/\//, ''));
    } else {
      session.externalProxySettings = null;
    }
    if (enableShuffling === '1' && !session.shuffleDict) {
      session.shuffleDict = StrShuffler.generateDictionary();
    }
    if (enableShuffling === '0') {
      session.shuffleDict = null;
    }
    res.end('Success');
  });
  // Never wipe permanent sessions even if a caller triggers /deletesession
  proxyServer.GET('/deletesession', (_req: any, res: any) => {
    res.end('Success');
  });

  exitHook(() => {
    try {
      proxyServer?.close();
    } catch {}
  });

  // 1. FrostHub Persistent Additive Cookie Sync API (keeps logins synced across tabs/sessions)
  const setCors = (res: express.Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Expose-Headers', '*');
  };

  app.get('/api/rammerhead/cookies', (req, res) => {
    setCors(res);
    try {
      const userId = String(req.query.userId || 'default').trim() || 'default';
      const sessionId = String(req.query.sessionId || '').trim().toLowerCase();
      const baseEntry = globalCookieStore['default']?.cookies || {};
      const userEntry = globalCookieStore[userId]?.cookies || {};
      const sessEntry = isValidRammerheadSessionId(sessionId)
        ? globalCookieStore[sessionId]?.cookies || {}
        : {};
      const combined = mergeCookieRecordMap(mergeCookieRecordMap(baseEntry, userEntry), sessEntry);
      res.json({ success: true, cookies: combined, updatedAt: Date.now() });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to read Rammerhead cookies', message: err?.message });
    }
  });

  app.post('/api/rammerhead/cookies', express.json({ limit: '10mb' }), (req, res) => {
    setCors(res);
    try {
      const { userId = 'default', sessionId = '', cookies } = req.body || {};
      if (!cookies || typeof cookies !== 'object') {
        return res.status(400).json({ error: 'Missing cookies object' });
      }
      const now = Date.now();
      const mergedDefault = mergeCookieRecordMap(globalCookieStore['default']?.cookies, cookies);
      globalCookieStore['default'] = { cookies: mergedDefault, updatedAt: now };

      const cleanUserId = String(userId || 'default').trim() || 'default';
      const mergedUser = mergeCookieRecordMap(globalCookieStore[cleanUserId]?.cookies, cookies);
      globalCookieStore[cleanUserId] = { cookies: mergedUser, updatedAt: now };

      const cleanSessionId = String(sessionId || '').trim().toLowerCase();
      if (isValidRammerheadSessionId(cleanSessionId)) {
        const mergedSess = mergeCookieRecordMap(globalCookieStore[cleanSessionId]?.cookies, cookies);
        globalCookieStore[cleanSessionId] = { cookies: mergedSess, updatedAt: now };
        if (sessionStore?.has(cleanSessionId)) {
          syncCookiesIntoOfficialSession(cleanSessionId, sessionStore.get(cleanSessionId));
        }
      }
      scheduleSaveCookies();
      res.json({ success: true, cookies: mergedUser, updatedAt: now });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to save Rammerhead cookies', message: err?.message });
    }
  });

  // 2. Intercept FrostHub resilient YouTube video streams before handing off to Rammerhead v1.3.1
  app.use((req, res, next) => {
    const rawUrl = req.originalUrl || req.url || '/';
    if (!isRammerheadHandledUrl(rawUrl)) {
      return next();
    }

    if (req.method === 'OPTIONS') {
      setCors(res);
      return res.sendStatus(204);
    }

    if (youtubeHooks?.streamYoutubeVideo && rawUrl.includes('__frost_yt_stream__')) {
      const extracted = extractRammerheadSessionAndUrl(rawUrl, req.headers.referer);
      if (extracted?.targetUrl) {
        try {
          const u = new URL(extracted.targetUrl);
          const vid = u.searchParams.get('v') || '';
          if (vid) {
            return youtubeHooks.streamYoutubeVideo(req, res, vid);
          }
        } catch {}
      }
    }

    // Intercept raw Set-Cookie headers emitted inside proxy traffic and persist into FrostHub's additive store
    const cleanSid = normalizeIncomingRammerheadRequest(req);
    const origSetHeader = res.setHeader.bind(res);
    const extractedForHost = extractRammerheadSessionAndUrl(req.url || '/', req.headers.referer);
    const targetHost = (() => {
      try {
        return extractedForHost?.targetUrl ? new URL(extractedForHost.targetUrl).hostname : '';
      } catch {
        return '';
      }
    })();

    res.setHeader = function (name: string, value: any) {
      if (cleanSid && targetHost && String(name).toLowerCase() === 'set-cookie') {
        const list = Array.isArray(value) ? value : [String(value)];
        const batch: Record<string, RammerheadCookieEntry> = {};
        for (const item of list) {
          const parsed = parseSetCookieHeader(String(item), targetHost);
          if (parsed) batch[parsed.key] = parsed.entry;
        }
        if (Object.keys(batch).length > 0) {
          const now = Date.now();
          globalCookieStore['default'] = {
            cookies: mergeCookieRecordMap(globalCookieStore['default']?.cookies, batch),
            updatedAt: now,
          };
          globalCookieStore[cleanSid] = {
            cookies: mergeCookieRecordMap(globalCookieStore[cleanSid]?.cookies, batch),
            updatedAt: now,
          };
          scheduleSaveCookies();
        }
      }
      return origSetHeader(name, value);
    };

    try {
      const safeUrl = req.url || '/';
      if (targetHost && cleanSid) {
        buildCookieHeaderForUrl(globalCookieStore[cleanSid]?.cookies, undefined, new URL(`https://${targetHost}/`));
      }
      if (!safeUrl) return next();
      proxyServer._onRequest(req, res);
    } catch (err: any) {
      if (!res.headersSent) {
        res.status(502).send(err?.message || 'Rammerhead proxy error');
      }
    }
  });
}
