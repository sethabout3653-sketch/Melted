import fs from 'fs';
import path from 'path';
import type http from 'http';
import type stream from 'stream';
import type express from 'express';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// Latest Rammerhead package (ONLY used for YouTube)
const RammerheadProxy = require('rammerhead/src/classes/RammerheadProxy');
const RammerheadLogging = require('rammerhead/src/classes/RammerheadLogging');
const RammerheadSession = require('rammerhead/src/classes/RammerheadSession');
const RammerheadSessionFileCache = require('rammerhead/src/classes/RammerheadSessionFileCache');
const RammerheadJSMemCache = require('rammerhead/src/classes/RammerheadJSMemCache');
const getSessionId = require('rammerhead/src/util/getSessionId');

const DEFAULT_YOUTUBE_SID = 'f0000000000000000000000000000001';
const RH_SESSIONS_DIR = path.join(process.cwd(), '.rammerhead-sessions');

const RAMMERHEAD_SERVICE_PATHS = new Set([
  '/rammerhead.js',
  '/hammerhead.js',
  '/worker-hammerhead.js',
  '/transport-worker.js',
  '/messaging',
  '/task.js',
  '/iframe-task.js',
  '/syncLocalStorage',
  '/api/shuffleDict',
  '/newsession',
  '/editsession',
  '/deletesession',
  '/sessionexists',
  '/needpassword',
  '/mainport',
]);

export function isRammerheadPath(rawUrl: string): boolean {
  if (!rawUrl) return false;
  const pathname = rawUrl.split('?')[0];
  if (RAMMERHEAD_SERVICE_PATHS.has(pathname)) return true;
  if (/^\/[a-f0-9]{32}(?:\/|$)/i.test(pathname)) return true;
  return false;
}

function getRequestServerInfo(req: http.IncomingMessage) {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const cfVisitor = String(req.headers['cf-visitor'] || '');
  const isHttps =
    xfProto === 'https' ||
    cfVisitor.includes('"scheme":"https"') ||
    Boolean((req.socket as any)?.encrypted);
  const protocol = isHttps ? 'https:' : 'http:';

  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
  const parsedHost = (() => {
    try {
      return new URL(`${protocol}//${rawHost}`);
    } catch {
      return new URL('http://localhost:3000');
    }
  })();

  const portNum = parsedHost.port ? Number(parsedHost.port) : isHttps ? 443 : 80;
  return {
    hostname: parsedHost.hostname,
    port: portNum,
    crossDomainPort: portNum,
    protocol,
  };
}

function sanitizeSessionId(raw?: string | null): string {
  const clean = String(raw || '').trim().toLowerCase();
  if (/^[a-f0-9]{32}$/.test(clean)) return clean;
  return DEFAULT_YOUTUBE_SID;
}

export interface RammerheadYoutubeBridge {
  proxyServer: any;
  sessionStore: any;
  ensureSession: (sessionId?: string) => string;
  handleRequest: (req: http.IncomingMessage, res: http.ServerResponse) => boolean;
  handleUpgrade: (req: http.IncomingMessage, socket: stream.Duplex, head: Buffer) => boolean;
}

export function initRammerheadYoutube(app: express.Express): RammerheadYoutubeBridge {
  fs.mkdirSync(RH_SESSIONS_DIR, { recursive: true });

  const logger = new RammerheadLogging({ logLevel: 'disabled' });

  const proxyServer = new RammerheadProxy({
    logger,
    loggerGetIP: (req: http.IncomingMessage) =>
      String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1')
        .split(',')[0]
        .trim(),
    dontListen: true,
    crossDomainPort: null,
    disableLocalStorageSync: false,
    disableHttp2: false,
    jsCache: new RammerheadJSMemCache(64 * 1024 * 1024),
    getServerInfo: getRequestServerInfo,
  });

  // Never expire sessions forever & save cookies permanently to disk
  const sessionStore = new RammerheadSessionFileCache({
    saveDirectory: RH_SESSIONS_DIR,
    logger,
    cacheTimeout: 1000 * 60 * 60 * 24 * 365 * 10, // 10 years
    cacheCheckInterval: 1000 * 60 * 10,
    deleteUnused: false,
    staleCleanupOptions: null, // Never clean up stale sessions
    deleteCorruptedSessions: true,
  });
  sessionStore.attachToProxy(proxyServer);

  // Periodically flush all active Rammerhead sessions (including cookie jars + localStorage) to disk
  const flushTimer = setInterval(() => {
    try {
      for (const [sid, session] of sessionStore.cachedSessions.entries()) {
        try {
          fs.writeFileSync(sessionStore._getSessionFilePath(sid), session.serializeSession());
        } catch {}
      }
    } catch {}
  }, 15000);
  if (typeof flushTimer.unref === 'function') flushTimer.unref();

  // Strip iframe-blocking headers and strip CF/proxy headers that could cause 400s
  Object.assign(proxyServer.rewriteServerHeaders, {
    'x-frame-options': () => undefined,
    'content-security-policy': () => undefined,
    'content-security-policy-report-only': () => undefined,
    'cross-origin-opener-policy': () => 'same-origin-allow-popups',
    'cross-origin-embedder-policy': () => undefined,
    'cross-origin-resource-policy': () => 'cross-origin',
    'access-control-allow-origin': () => '*',
  });

  const ensureSession = (requestedId?: string): string => {
    const sid = sanitizeSessionId(requestedId);
    if (!sessionStore.has(sid)) {
      const session = new RammerheadSession({
        id: sid,
        disableShuffling: true, // Clean, fast URLs with zero shuffling lag
      });
      session.shuffleDict = null;
      sessionStore.addSerializedSession(sid, session.serializeSession());
    }
    // Warm into memory cache immediately
    const active = sessionStore.get(sid, true, true);
    if (active) {
      active.shuffleDict = null;
    }
    return sid;
  };

  // Pre-create default persistent YouTube session
  ensureSession(DEFAULT_YOUTUBE_SID);

  const STRIP_CLIENT_HEADERS = [
    'cf-ipcountry',
    'cf-ray',
    'x-forwarded-proto',
    'cf-visitor',
    'cf-connecting-ip',
    'cdn-loop',
    'x-forwarded-for',
  ];

  proxyServer.addToOnRequestPipeline((req: http.IncomingMessage, _res: http.ServerResponse, _serverInfo: any, isRoute: boolean) => {
    if (isRoute) return false;

    const reqSid = getSessionId(req.url) || getSessionId(String(req.headers.referer || ''));
    if (reqSid && /^[a-f0-9]{32}$/i.test(reqSid)) {
      ensureSession(reqSid);
    }

    for (const hdr of STRIP_CLIENT_HEADERS) {
      delete req.headers[hdr];
    }
    return false;
  });

  // Expose clean session bootstrap API ONLY for YouTube
  app.get('/api/rh/youtube-session', (req, res) => {
    const reqCookie = String(req.headers.cookie || '');
    const cookieMatch = reqCookie.match(/(?:^|;\s*)rh_yt_sid=([a-f0-9]{32})/i);
    const requestedSid = String(req.query.sid || cookieMatch?.[1] || DEFAULT_YOUTUBE_SID);
    const sid = ensureSession(requestedSid);

    const rawTarget = String(req.query.url || 'https://www.youtube.com/').trim();
    const safeTarget = /^https?:\/\//i.test(rawTarget) ? rawTarget : `https://${rawTarget}`;

    res.setHeader('Set-Cookie', `rh_yt_sid=${sid}; Path=/; Max-Age=315360000; SameSite=Lax`);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      engine: 'rammerhead',
      sessionId: sid,
      launchUrl: `/${sid}/${safeTarget}`,
    });
  });

  // Compatibility routes used by Rammerhead client/worker scripts
  const handleRequest = (req: http.IncomingMessage, res: http.ServerResponse): boolean => {
    const rawUrl = req.url || '';
    if (!isRammerheadPath(rawUrl)) {
      const ref = String(req.headers.referer || '');
      const refSid = getSessionId(ref);
      if (!refSid) return false;
    }

    const urlSid = getSessionId(rawUrl);
    if (urlSid) {
      ensureSession(urlSid);
    }

    proxyServer.server1.emit('request', req, res);
    return true;
  };

  const handleUpgrade = (req: http.IncomingMessage, socket: stream.Duplex, head: Buffer): boolean => {
    const rawUrl = req.url || '';
    const ref = String(req.headers.referer || '');
    if (!isRammerheadPath(rawUrl) && !getSessionId(ref)) {
      return false;
    }

    const urlSid = getSessionId(rawUrl) || getSessionId(ref);
    if (urlSid) {
      ensureSession(urlSid);
    }

    proxyServer.server1.emit('upgrade', req, socket, head);
    return true;
  };

  return {
    proxyServer,
    sessionStore,
    ensureSession,
    handleRequest,
    handleUpgrade,
  };
}
