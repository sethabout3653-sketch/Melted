// SethJet Service Worker Engine (Wisp + Epoxy + Scramjet Interop + Persistent Cookies)
(function (g) {
  try {
    if (typeof g.WebSocket === 'undefined' || g.__sethjetWasmWsGuard) return;
    g.__sethjetWasmWsGuard = true;
    var proto = g.WebSocket.prototype;
    var map = new WeakMap();
    ['onopen', 'onclose', 'onerror', 'onmessage'].forEach(function (prop) {
      try {
        var desc = Object.getOwnPropertyDescriptor(proto, prop);
        if (!desc || !desc.configurable || typeof desc.set !== 'function') return;
        var origGet = desc.get;
        var origSet = desc.set;
        Object.defineProperty(proto, prop, {
          configurable: true,
          enumerable: desc.enumerable !== false,
          get: function () {
            var m = map.get(this);
            if (m && prop in m) return m[prop];
            return origGet ? origGet.call(this) : null;
          },
          set: function (val) {
            var m = map.get(this);
            if (!m) { m = {}; map.set(this, m); }
            if (val == null) { delete m[prop]; origSet.call(this, null); return; }
            var orig = typeof val === 'function' ? val.original : null;
            if (!orig || typeof orig !== 'object' || !('a' in orig) || !('cnt' in orig) || !('dtor' in orig)) {
              delete m[prop]; origSet.call(this, val); return;
            }
            if (orig.a === 0) { delete m[prop]; origSet.call(this, null); return; }
            m[prop] = val;
            origSet.call(this, function () {
              if (!orig || orig.a === 0) {
                var cm = map.get(this); if (cm) delete cm[prop];
                try { origSet.call(this, null); } catch (e) {}
                return;
              }
              try {
                return val.apply(this, arguments);
              } catch (err) {
                var msg = String((err && err.message) || err || '');
                if (msg.indexOf('closure invoked after being dropped') !== -1) {
                  var cm2 = map.get(this); if (cm2) delete cm2[prop];
                  try { origSet.call(this, null); } catch (e) {}
                  return;
                }
                throw err;
              }
            });
          },
        });
      } catch (e) {}
    });
  } catch (e) {}
})(self);

importScripts(
  '/sethjet/epoxy.bundle.js',
  '/sethjet/sethjet.config.js',
  '/sethjet/sethjet.rewriter.js'
);

var cfgApi = self.__SETHJET_CONFIG__;
var rewriter = self.$sethjetRewriter;
var wsProto = self.location.protocol === 'https:' ? 'wss:' : 'ws:';
var wispUrl = wsProto + '//' + self.location.host + '/wisp/';
var EpoxyCtor = self.EpoxyTransport && (self.EpoxyTransport.default || self.EpoxyTransport);
var transport = EpoxyCtor ? new EpoxyCtor({ wisp: wispUrl }) : null;
var initPromise = null;

var COOKIE_DB_NAME = 'sethjet_proxy_db';
var COOKIE_STORE_NAME = 'cookies';
var COOKIE_KEY = 'sethjet_jar_v2';
var NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
var cookieMap = new Map();
var cookiesLoaded = false;

var cookieChannel = null;
try {
  cookieChannel = new BroadcastChannel('sethjet-cookies');
  cookieChannel.addEventListener('message', function (ev) {
    if (ev && ev.data && ev.data.type === 'COOKIE_SET' && typeof ev.data.dump === 'string') {
      loadCookieDump(ev.data.dump);
      void saveCookiesToIdb(ev.data.dump);
    }
  });
} catch (e) {}

function loadCookieDump(dumpStr) {
  if (!dumpStr || typeof dumpStr !== 'string') return;
  try {
    var parsed = JSON.parse(dumpStr);
    if (parsed && typeof parsed === 'object') {
      Object.keys(parsed).forEach(function (k) {
        var c = parsed[k];
        if (c && c.name) cookieMap.set(k, c);
      });
    }
  } catch (e) {}
}

function dumpCookies() {
  var out = {};
  cookieMap.forEach(function (v, k) { out[k] = v; });
  return JSON.stringify(out);
}

function storeSetCookieHeaders(targetUrl, headersObj) {
  if (!headersObj) return false;
  var changed = false;
  var setCookies = [];
  if (headersObj instanceof Headers && typeof headersObj.getSetCookie === 'function') {
    setCookies = headersObj.getSetCookie();
  } else if (typeof headersObj.forEach === 'function') {
    headersObj.forEach(function (v, k) {
      if (String(k).toLowerCase() === 'set-cookie') setCookies.push(v);
    });
  } else {
    var raw = headersObj['set-cookie'];
    if (Array.isArray(raw)) setCookies = raw;
    else if (typeof raw === 'string') setCookies = [raw];
  }

  for (var i = 0; i < setCookies.length; i++) {
    var rawCookie = String(setCookies[i] || '');
    var parts = rawCookie.split(';').map(function (p) { return p.trim(); });
    if (!parts[0] || parts[0].indexOf('=') === -1) continue;
    var eq = parts[0].indexOf('=');
    var name = parts[0].slice(0, eq).trim();
    var value = parts[0].slice(eq + 1).trim();
    if (!name) continue;

    var domain = targetUrl.hostname.toLowerCase();
    var cPath = '/';
    for (var j = 1; j < parts.length; j++) {
      var attr = parts[j];
      var aEq = attr.indexOf('=');
      var aKey = (aEq !== -1 ? attr.slice(0, aEq) : attr).trim().toLowerCase();
      var aVal = aEq !== -1 ? attr.slice(aEq + 1).trim() : '';
      if (aKey === 'domain' && aVal) domain = aVal.replace(/^\./, '').toLowerCase();
      else if (aKey === 'path' && aVal) cPath = aVal;
    }

    var key = domain + '|' + cPath + '|' + name;
    // Save cookies forever across sessions and reloads
    cookieMap.set(key, { name: name, value: value, domain: domain, path: cPath });
    changed = true;
  }

  if (changed) {
    var dumpStr = dumpCookies();
    void saveCookiesToIdb(dumpStr);
    if (cookieChannel) {
      try { cookieChannel.postMessage({ type: 'COOKIE_SYNC', dump: dumpStr }); } catch (e) {}
    }
  }
  return changed;
}

function buildCookieHeader(targetUrl) {
  var host = targetUrl.hostname.toLowerCase();
  var pathname = targetUrl.pathname || '/';
  var pairs = [];
  cookieMap.forEach(function (c) {
    var dom = String(c.domain || '').toLowerCase();
    if ((!dom || host === dom || host.endsWith('.' + dom)) && (!c.path || pathname.startsWith(c.path))) {
      pairs.push(c.name + '=' + c.value);
    }
  });
  return pairs.join('; ');
}

function openCookieDb() {
  return new Promise(function (resolve, reject) {
    try {
      var req = indexedDB.open(COOKIE_DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(COOKIE_STORE_NAME)) {
          db.createObjectStore(COOKIE_STORE_NAME);
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    } catch (e) {
      reject(e);
    }
  });
}

async function loadCookiesFromIdb() {
  try {
    var db = await openCookieDb();
    return await new Promise(function (resolve) {
      var tx = db.transaction(COOKIE_STORE_NAME, 'readonly');
      var store = tx.objectStore(COOKIE_STORE_NAME);
      var req = store.get(COOKIE_KEY);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { resolve(null); };
    });
  } catch (e) {
    return null;
  }
}

async function saveCookiesToIdb(dumpStr) {
  try {
    var db = await openCookieDb();
    await new Promise(function (resolve) {
      var tx = db.transaction(COOKIE_STORE_NAME, 'readwrite');
      var store = tx.objectStore(COOKIE_STORE_NAME);
      store.put(dumpStr, COOKIE_KEY);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  } catch (e) {}
}

function resetTransport() {
  transport = null;
  initPromise = null;
}

function isWispOrMuxError(err) {
  var msg = String((err && (err.message || err.stack)) || err || '').toLowerCase();
  return (
    msg.indexOf('muxtaskended') !== -1 ||
    msg.indexOf('multiplexor') !== -1 ||
    msg.indexOf('wisp') !== -1 ||
    msg.indexOf('hyper_util') !== -1 ||
    msg.indexOf('connect') !== -1 ||
    msg.indexOf('websocket') !== -1 ||
    msg.indexOf('closure invoked') !== -1 ||
    msg.indexOf('transport') !== -1 ||
    msg.indexOf('closed') !== -1 ||
    msg.indexOf('aborted') !== -1
  );
}

async function ensureTransportReady(forceFresh) {
  if (!cookiesLoaded) {
    cookiesLoaded = true;
    var saved = await loadCookiesFromIdb();
    if (saved) loadCookieDump(saved);
  }
  if (!EpoxyCtor) throw new Error('EpoxyTransport unavailable');
  if (forceFresh) resetTransport();
  if (transport && transport.ready) return transport;
  if (initPromise) return initPromise;

  initPromise = (async function () {
    if (!transport) transport = new EpoxyCtor({ wisp: wispUrl });
    try {
      await Promise.race([
        transport.init(),
        new Promise(function (_, reject) {
          setTimeout(function () { reject(new Error('SethJet Wisp transport timeout')); }, 6000);
        }),
      ]);
    } catch (firstErr) {
      transport = new EpoxyCtor({ wisp: wispUrl });
      await Promise.race([
        transport.init(),
        new Promise(function (_, reject) {
          setTimeout(function () { reject(firstErr || new Error('SethJet Wisp transport failed')); }, 6000);
        }),
      ]);
    }
    return transport;
  })();

  try {
    return await initPromise;
  } catch (err) {
    resetTransport();
    throw err;
  } finally {
    initPromise = null;
  }
}

async function requestWithWispRecovery(targetUrl, method, body, rawHeaders) {
  try {
    var t1 = await ensureTransportReady(false);
    return await t1.request(targetUrl, method, body, new Headers(rawHeaders), undefined);
  } catch (err1) {
    if (!isWispOrMuxError(err1)) {
      throw err1;
    }
    resetTransport();
    var t2 = await ensureTransportReady(true);
    return await t2.request(targetUrl, method, body, new Headers(rawHeaders), undefined);
  }
}

function isStaticSethjetAsset(pathname) {
  return (
    pathname === '/sethjet/sethjet.sw.js' ||
    pathname === '/sethjet/sethjet.client.js' ||
    pathname === '/sethjet/sethjet.config.js' ||
    pathname === '/sethjet/sethjet.rewriter.js' ||
    pathname === '/sethjet/epoxy.bundle.js' ||
    pathname === '/sj-sw.js' ||
    pathname === '/sethjet.sw.js' ||
    pathname.startsWith('/scram/') ||
    pathname.startsWith('/proxy-transports/') ||
    pathname.startsWith('/epoxy/')
  );
}

function isFrostHubAppPath(pathname) {
  return (
    pathname === '/' ||
    pathname === '/_aistudio-iframe.js' ||
    pathname === '/warmup.html' ||
    pathname === '/__sethjet_cookie' ||
    pathname === '/rammerhead.js' ||
    pathname === '/hammerhead.js' ||
    pathname === '/worker-hammerhead.js' ||
    pathname === '/transport-worker.js' ||
    pathname === '/messaging' ||
    pathname === '/task.js' ||
    pathname === '/iframe-task.js' ||
    pathname.startsWith('/syncLocalStorage') ||
    pathname.startsWith('/api/shuffleDict') ||
    pathname.startsWith('/newsession') ||
    pathname.startsWith('/editsession') ||
    pathname.startsWith('/sessionexists') ||
    pathname.startsWith('/deletesession') ||
    pathname.startsWith('/needpassword') ||
    pathname.startsWith('/mainport') ||
    /^\/[a-f0-9]{32}(?:\/|$)/i.test(pathname) ||
    pathname.startsWith('/__aistudio_internal_control_plane/') ||
    pathname.startsWith('/sethjet-http/') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/__/') ||
    pathname.startsWith('/wisp') ||
    pathname.startsWith('/ws-db') ||
    pathname.startsWith('/uploads/') ||
    pathname.startsWith('/embed/') ||
    pathname.startsWith('/@vite') ||
    pathname.startsWith('/@fs') ||
    pathname.startsWith('/@id') ||
    pathname.startsWith('/node_modules/') ||
    pathname === '/favicon.ico' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/icon.svg' ||
    pathname === '/epg-cache.json' ||
    pathname === '/esrb-cache.json' ||
    pathname.startsWith('/pwa-')
  );
}

async function fallbackViaServerHttp(event, targetUrl, method, body) {
  var serverUrl = self.location.origin + '/sethjet-http/' + encodeURIComponent(targetUrl.href);
  if (event.request.mode === 'navigate') {
    return Response.redirect(serverUrl, 307);
  }
  var fwdHeaders = new Headers();
  event.request.headers.forEach(function (v, k) {
    var lk = String(k).toLowerCase();
    if (
      lk === 'host' ||
      lk === 'connection' ||
      lk === 'content-length' ||
      lk === 'origin' ||
      lk === 'referer' ||
      lk === 'cookie'
    ) {
      return;
    }
    fwdHeaders.set(k, v);
  });
  return fetch(serverUrl, {
    method: method,
    headers: fwdHeaders,
    body: body && method !== 'GET' && method !== 'HEAD' ? body : undefined,
    credentials: 'include',
  });
}

function buildUpstreamHeaders(event, targetUrl, method) {
  var bp = cfgApi.browserProfile;
  var rawHeaders = {};
  var SKIP_REQ_HEADERS = new Set([
    'host', 'connection', 'content-length', 'origin', 'referer', 'cookie',
    'accept-encoding', 'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'sec-fetch-user'
  ]);

  // Preserve Authorization, X-Goog-*, X-Requested-With, Content-Type, Accept, Range, etc. (fixes 401 & 400 Malformed)
  event.request.headers.forEach(function (val, key) {
    var lk = String(key).toLowerCase();
    if (SKIP_REQ_HEADERS.has(lk) || lk.startsWith('cf-') || lk.startsWith('x-forwarded-')) return;
    rawHeaders[key] = val;
  });

  rawHeaders['User-Agent'] = bp.userAgent;
  if (!rawHeaders['accept'] && !rawHeaders['Accept']) {
    rawHeaders['Accept'] = event.request.mode === 'navigate'
      ? 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'
      : '*/*';
  }
  if (!rawHeaders['accept-language'] && !rawHeaders['Accept-Language']) {
    rawHeaders['Accept-Language'] = bp.acceptLanguage;
  }
  rawHeaders['Sec-CH-UA'] = bp.secChUa;
  rawHeaders['Sec-CH-UA-Mobile'] = bp.secChUaMobile;
  rawHeaders['Sec-CH-UA-Platform'] = bp.secChUaPlatform;
  rawHeaders['Sec-Fetch-Site'] = 'none';
  rawHeaders['Sec-Fetch-Mode'] = event.request.mode || 'navigate';
  rawHeaders['Sec-Fetch-Dest'] = event.request.destination || (event.request.mode === 'navigate' ? 'document' : 'empty');
  if (event.request.mode === 'navigate') {
    rawHeaders['Upgrade-Insecure-Requests'] = '1';
  }
  rawHeaders['Referer'] = targetUrl.origin + '/';
  if (method !== 'GET' && method !== 'HEAD') {
    rawHeaders['Origin'] = targetUrl.origin;
  }

  var cookieStr = buildCookieHeader(targetUrl);
  if (cookieStr) {
    rawHeaders['Cookie'] = cookieStr;
  }
  return rawHeaders;
}

async function handleProxiedFetch(event, overrideTargetHref) {
  if (event.request.signal && event.request.signal.aborted) {
    return new Response('', { status: 499 });
  }

  var reqUrl = new URL(event.request.url);
  var targetHref = overrideTargetHref || cfgApi.decodeUrl(reqUrl.pathname + reqUrl.search);
  if (!targetHref) {
    return new Response('Invalid SethJet URL', { status: 400 });
  }

  var targetUrl = cfgApi.enforceSafeSearchOff(new URL(targetHref));
  var method = event.request.method || 'GET';
  var body = null;
  if (method !== 'GET' && method !== 'HEAD') {
    var buf = await event.request.arrayBuffer();
    if (buf && buf.byteLength > 0) {
      body = new Uint8Array(buf);
    }
  }

  var rawHeaders = buildUpstreamHeaders(event, targetUrl, method);

  var epRes;
  try {
    epRes = await requestWithWispRecovery(targetUrl, method, body, rawHeaders);
  } catch (wispErr) {
    if (event.request.signal && event.request.signal.aborted) {
      return new Response('', { status: 499 });
    }
    return await fallbackViaServerHttp(event, targetUrl, method, body);
  }

  var resHeaders = new Headers(epRes.headers || {});
  storeSetCookieHeaders(targetUrl, resHeaders);

  var status = typeof epRes.status === 'number' ? epRes.status : 200;

  if ([301, 302, 303, 307, 308].includes(status) && resHeaders.has('location')) {
    var locVal = resHeaders.get('location');
    try {
      var nextAbs = new URL(locVal, targetUrl);
      var nextProxied = self.location.origin + '/sethjet/' + encodeURIComponent(nextAbs.href);
      return Response.redirect(nextProxied, status);
    } catch (e) {}
  }

  resHeaders.delete('x-frame-options');
  resHeaders.delete('content-security-policy');
  resHeaders.delete('content-security-policy-report-only');
  resHeaders.delete('strict-transport-security');
  resHeaders.delete('cross-origin-embedder-policy');
  resHeaders.delete('cross-origin-opener-policy');
  resHeaders.delete('cross-origin-resource-policy');
  resHeaders.delete('alt-svc');
  resHeaders.delete('set-cookie');
  resHeaders.delete('content-length');
  resHeaders.delete('content-encoding');
  resHeaders.delete('transfer-encoding');
  resHeaders.set('Access-Control-Allow-Origin', '*');
  resHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');

  if (NULL_BODY_STATUSES.has(status)) {
    return new Response(null, { status: status, statusText: epRes.statusText || '', headers: resHeaders });
  }

  var ct = String(resHeaders.get('content-type') || '').toLowerCase();
  var isHtml = ct.includes('text/html') || ct.includes('application/xhtml+xml');
  var isCss = ct.includes('text/css');
  var isJs = ct.includes('javascript') || ct.includes('ecmascript');

  if (isHtml || isCss || isJs) {
    var rawText;
    try {
      rawText = await new Response(epRes.body).text();
    } catch (bodyErr) {
      if (event.request.signal && event.request.signal.aborted) {
        return new Response('', { status: 499 });
      }
      return await fallbackViaServerHttp(event, targetUrl, method, body);
    }

    if (rewriter) {
      if (isHtml) {
        rawText = rewriter.rewriteHtml(rawText, targetUrl, {
          prefix: '/sethjet/',
          cookieDump: dumpCookies(),
          clientScripts: [
            '/sethjet/sethjet.config.js',
            '/sethjet/sethjet.rewriter.js',
            '/sethjet/sethjet.client.js',
          ],
        });
      } else if (isCss) {
        rawText = rewriter.rewriteCss(rawText, targetUrl, '/sethjet/');
      } else if (isJs) {
        rawText = rewriter.rewriteJsWithEsmUrls(rawText, targetUrl, '/sethjet/', false);
      }
    }

    return new Response(rawText, {
      status: status,
      statusText: epRes.statusText || '',
      headers: resHeaders,
    });
  }

  return new Response(epRes.body, {
    status: status,
    statusText: epRes.statusText || '',
    headers: resHeaders,
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (event) {
  var reqUrl;
  try {
    reqUrl = new URL(event.request.url);
  } catch (e) {
    return;
  }

  if (reqUrl.origin !== self.location.origin) {
    return;
  }

  if (isStaticSethjetAsset(reqUrl.pathname)) {
    return;
  }

  var p = reqUrl.pathname;
  if (
    p.startsWith('/sethjet/') ||
    p.startsWith('/scramjet/') ||
    p.startsWith('/sj/') ||
    p.startsWith('/uv/') ||
    p.startsWith('/service/')
  ) {
    event.respondWith(
      handleProxiedFetch(event).catch(function () {
        if (event.request.signal && event.request.signal.aborted) {
          return new Response('', { status: 499 });
        }
        try {
          var decoded = cfgApi.decodeUrl(reqUrl.pathname + reqUrl.search);
          if (decoded) {
            return fallbackViaServerHttp(event, new URL(decoded), event.request.method || 'GET', null);
          }
        } catch (e) {}
        return new Response('', { status: 204 });
      })
    );
    return;
  }

  // Escaped relative-path recovery for requests originating inside /sethjet/ frames
  if (!isFrostHubAppPath(p) && event.clientId) {
    event.respondWith(
      (async function () {
        try {
          var client = await self.clients.get(event.clientId);
          if (client && client.url && client.url.startsWith(self.location.origin + '/sethjet/')) {
            var upstreamBaseStr = cfgApi.decodeUrl(client.url);
            if (upstreamBaseStr) {
              var upstreamBase = new URL(upstreamBaseStr);
              var resolvedUpstream = new URL(p + reqUrl.search + reqUrl.hash, upstreamBase.origin);
              var proxiedUrl = self.location.origin + '/sethjet/' + encodeURIComponent(resolvedUpstream.href);
              if (event.request.mode === 'navigate') {
                return Response.redirect(proxiedUrl, 307);
              }
              return await handleProxiedFetch(event, resolvedUpstream.href);
            }
          }
        } catch (e) {}
        return fetch(event.request);
      })()
    );
  }
});
