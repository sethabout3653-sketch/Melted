// SethJet Service Worker Engine (Wisp + Epoxy + idb-keyval + fflate Boost + Persistent Cookies)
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
  '/proxy-transports/index.js',
  '/sethjet/sethjet.config.js',
  '/sethjet/sethjet.rewriter.js',
  '/sethjet/sethjet.boost.js',
  '/sethjet/scramjet_bundled.js'
);

var cfgApi = self.__SETHJET_CONFIG__;
var rewriter = self.$sethjetRewriter;
var wsProto = self.location.protocol === 'https:' ? 'wss:' : 'ws:';
var swLocParams = new URL(self.location.href).searchParams;
var wispUrl = swLocParams.get('wisp') || (wsProto + '//' + self.location.host + '/wisp/');
var EpoxyCtor = self.EpoxyTransport && (self.EpoxyTransport.default || self.EpoxyTransport);
var BareCompatibleClientCtor = self.ProxyTransports && self.ProxyTransports.BareCompatibleClient;
var transport = EpoxyCtor ? new EpoxyCtor({ wisp: wispUrl, wisp_v2: false }) : null;
var bareClient = (transport && BareCompatibleClientCtor) ? new BareCompatibleClientCtor(transport) : null;
var initPromise = null;
var scramjetHandler = null;
var scramjetInitPromise = null;

async function ensureScramjetHandlerReady() {
  if (scramjetHandler) return scramjetHandler;
  if (!self.$scramjet) return null;
  if (scramjetInitPromise) return scramjetInitPromise;

  scramjetInitPromise = (async function () {
    try {
      var wasmRes = await fetch('/sethjet/scramjet.wasm');
      var wasmBuf = await wasmRes.arrayBuffer();
      self.$scramjet.setWasm(wasmBuf);

      var cookieJar = new self.$scramjet.CookieJar();
      cookieMap.forEach(function (c) {
        try {
          cookieJar.load({ [c.domain + '@' + c.path + '@' + c.name]: c });
        } catch (e) {}
      });

      var context = {
        config: self.$scramjet.defaultConfig,
        prefix: new URL('/sethjet/', self.location.origin),
        cookieJar: cookieJar,
        interface: {
          codecEncode: encodeURIComponent,
          codecDecode: decodeURIComponent,
          getInjectScripts: function (meta, handler, htmlcontext, scriptCtor) {
            return [
              scriptCtor('/sethjet/sethjet.config.js'),
              scriptCtor('/sethjet/sethjet.rewriter.js'),
              scriptCtor('/sethjet/sethjet.client.js'),
              scriptCtor('/sethjet/scramjet_bundled.js'),
            ];
          },
        },
      };

      scramjetHandler = new self.$scramjet.ScramjetFetchHandler({
        transport: await ensureTransportReady(false),
        context: context,
        sendSetCookie: async function () {},
        fetchDataUrl: async function () { return new Response(''); },
        fetchBlobUrl: async function () { return new Response(''); },
      });
      return scramjetHandler;
    } catch (err) {
      console.warn('[Scramjet SW Init Error]:', err);
      return null;
    } finally {
      scramjetInitPromise = null;
    }
  })();

  return scramjetInitPromise;
}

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
  var hasConsent = false;
  var hasSocs = false;
  var hasPref = false;
  cookieMap.forEach(function (c) {
    var dom = String(c.domain || '').toLowerCase();
    if ((!dom || host === dom || host.endsWith('.' + dom)) && (!c.path || pathname.startsWith(c.path))) {
      var cname = String(c.name || '').toUpperCase();
      if (cname === 'CONSENT') hasConsent = true;
      if (cname === 'SOCS') hasSocs = true;
      if (cname === 'PREF') hasPref = true;
      pairs.push(c.name + '=' + c.value);
    }
  });
  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
    if (!hasConsent) pairs.push('CONSENT=YES+cb.20210328-17-p0.en+FX+299');
    if (!hasSocs) pairs.push('SOCS=CAISHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiA_LyaBg');
    if (!hasPref) pairs.push('PREF=f6=40000000&hl=en&gl=US');
  }
  return pairs.join('; ');
}

var boost = self.$sethjetBoost;
var cookieStore = (boost && boost.idbCreateStore) ? boost.idbCreateStore(COOKIE_DB_NAME, COOKIE_STORE_NAME) : null;
var jsCacheStore = (boost && boost.idbCreateStore) ? boost.idbCreateStore('sethjet_asset_cache_v2', 'scripts') : null;

async function loadCookiesFromIdb() {
  try {
    if (boost && boost.idbGet && cookieStore) {
      return (await boost.idbGet(COOKIE_KEY, cookieStore)) || null;
    }
  } catch (e) {}
  return null;
}

async function saveCookiesToIdb(dumpStr) {
  try {
    if (boost && boost.idbSet && cookieStore) {
      await boost.idbSet(COOKIE_KEY, dumpStr, cookieStore);
    }
  } catch (e) {}
}

function isCacheableImmutableScript(targetUrl) {
  var host = targetUrl.hostname.toLowerCase();
  var p = targetUrl.pathname;
  return (
    (host.endsWith('.ytimg.com') && p.indexOf('/s/') !== -1) ||
    (host.endsWith('.youtube.com') && p.indexOf('/s/') !== -1) ||
    (host.endsWith('.gstatic.com') && (p.indexOf('/_/js/') !== -1 || p.indexOf('/s/') !== -1))
  );
}

async function getCachedRewrittenJs(href) {
  try {
    if (!boost || !jsCacheStore) return null;
    var raw = await boost.idbGet(href, jsCacheStore);
    if (!raw) return null;
    if (typeof raw === 'string') return raw;
    if (raw instanceof Uint8Array && boost.gunzipSync && boost.strFromU8) {
      return boost.strFromU8(boost.gunzipSync(raw));
    }
  } catch (e) {}
  return null;
}

async function setCachedRewrittenJs(href, text) {
  try {
    if (!boost || !jsCacheStore || !text || text.length > 3500000) return;
    var payload = (boost.gzipSync && boost.strToU8) ? boost.gzipSync(boost.strToU8(text)) : text;
    await boost.idbSet(href, payload, jsCacheStore);
  } catch (e) {}
}

function resetTransport() {
  transport = null;
  bareClient = null;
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
    if (!transport) {
      transport = new EpoxyCtor({ wisp: wispUrl, wisp_v2: false });
      bareClient = BareCompatibleClientCtor ? new BareCompatibleClientCtor(transport) : null;
    }
    try {
      await Promise.race([
        transport.init(),
        new Promise(function (_, reject) {
          setTimeout(function () { reject(new Error('SethJet Wisp transport timeout')); }, 6000);
        }),
      ]);
    } catch (firstErr) {
      transport = new EpoxyCtor({ wisp: wispUrl, wisp_v2: false });
      bareClient = BareCompatibleClientCtor ? new BareCompatibleClientCtor(transport) : null;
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
    pathname === '/sethjet/sethjet.boost.js' ||
    pathname === '/sethjet/epoxy.bundle.js' ||
    pathname === '/sw.js' ||
    pathname === '/sethjet.sw.js' ||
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

  var isMobileTarget = targetUrl.hostname === 'm.youtube.com' || targetUrl.hostname.startsWith('m.');
  if (isMobileTarget) {
    rawHeaders['User-Agent'] =
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    rawHeaders['Sec-CH-UA-Mobile'] = '?1';
    rawHeaders['Sec-CH-UA-Platform'] = '"Android"';
  } else {
    rawHeaders['User-Agent'] = bp.userAgent;
    rawHeaders['Sec-CH-UA-Mobile'] = bp.secChUaMobile;
    rawHeaders['Sec-CH-UA-Platform'] = bp.secChUaPlatform;
  }
  if (!rawHeaders['accept'] && !rawHeaders['Accept']) {
    rawHeaders['Accept'] = event.request.mode === 'navigate'
      ? 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'
      : '*/*';
  }
  if (!rawHeaders['accept-language'] && !rawHeaders['Accept-Language']) {
    rawHeaders['Accept-Language'] = bp.acceptLanguage;
  }
  rawHeaders['Sec-CH-UA'] = bp.secChUa;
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

  if (targetUrl.hostname === 'www.youtube.com' && targetUrl.pathname === '/__frost_yt_stream__') {
    var streamTarget = self.location.origin + '/api/yt-stream' + targetUrl.search;
    var rangeFwd = event.request.headers.get('range');
    var ytFwdHeaders = new Headers();
    if (rangeFwd) ytFwdHeaders.set('Range', rangeFwd);
    return fetch(streamTarget, { method: method, headers: ytFwdHeaders });
  }

  if (method === 'GET' && isCacheableImmutableScript(targetUrl)) {
    var cachedScript = await getCachedRewrittenJs(targetUrl.href);
    if (cachedScript) {
      return new Response(cachedScript, {
        status: 200,
        headers: {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }
  }

  var body = null;
  if (method !== 'GET' && method !== 'HEAD') {
    var buf = await event.request.arrayBuffer();
    if (buf && buf.byteLength > 0) {
      body = new Uint8Array(buf);
    }
  }

  var epRes;
  var resHeaders;
  var status = 200;
  var curMethod = method;
  var curBody = body;

  for (var hop = 0; hop < 6; hop++) {
    var rawHeaders = buildUpstreamHeaders(event, targetUrl, curMethod);
    try {
      epRes = await requestWithWispRecovery(targetUrl, curMethod, curBody, rawHeaders);
    } catch (wispErr) {
      if (event.request.signal && event.request.signal.aborted) {
        return new Response('', { status: 499 });
      }
      return await fallbackViaServerHttp(event, targetUrl, curMethod, curBody);
    }

    resHeaders = new Headers(epRes.headers || {});
    storeSetCookieHeaders(targetUrl, resHeaders);
    status = typeof epRes.status === 'number' ? epRes.status : 200;

    if ([301, 302, 303, 307, 308].includes(status) && resHeaders.has('location')) {
      var locVal = resHeaders.get('location');
      try {
        var nextAbs = cfgApi.enforceSafeSearchOff(new URL(locVal, targetUrl));
        if (event.request.mode === 'navigate') {
          var nextProxied = self.location.origin + '/sethjet/' + encodeURIComponent(nextAbs.href);
          return Response.redirect(nextProxied, status);
        }
        // Follow subrequest redirects transparently inside SW
        if (status === 301 || status === 302 || status === 303) {
          curMethod = 'GET';
          curBody = null;
        }
        targetUrl = nextAbs;
        continue;
      } catch (e) {}
    }
    break;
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
    var rawEncoding = String(resHeaders.get('content-encoding') || '').toLowerCase();
    resHeaders.delete('content-length');
    resHeaders.delete('content-encoding');

    var rawText;
    try {
      var ab = await new Response(epRes.body).arrayBuffer();
      var u8 = new Uint8Array(ab);
      if (boost && u8.length > 2) {
        if (rawEncoding.indexOf('gzip') !== -1 || (u8[0] === 0x1f && u8[1] === 0x8b)) {
          try { u8 = boost.gunzipSync(u8); } catch (e) {}
        } else if (rawEncoding.indexOf('deflate') !== -1) {
          try { u8 = boost.inflateSync(u8); } catch (e) {}
        }
      }
      rawText = (boost && boost.strFromU8) ? boost.strFromU8(u8) : new TextDecoder('utf-8', { fatal: false }).decode(u8);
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
        if (targetUrl.hostname.toLowerCase().includes('youtube.com')) {
          var ytBridge = '<style data-sethjet-yt="true">' +
            'ytm-app, ytd-app { display: block !important; visibility: visible !important; opacity: 1 !important; }' +
            '</style>' +
            '<script data-sethjet-yt="true">(function(){function d(){var sk=document.getElementById("skeleton");if(sk&&sk.parentNode){sk.style.display="none";sk.style.opacity="0";sk.style.pointerEvents="none";}var app=document.querySelector("ytm-app,ytd-app");if(app){app.style.display="block";app.style.visibility="visible";}}setTimeout(d,2500);setTimeout(d,5000);})();</script>';
          rawText = rawText.replace('</head>', ytBridge + '</head>');
        }
      } else if (isCss) {
        rawText = rewriter.rewriteCss(rawText, targetUrl, '/sethjet/');
      } else if (isJs) {
        rawText = rewriter.rewriteJsWithEsmUrls(rawText, targetUrl, '/sethjet/', false);
        if (method === 'GET' && status === 200 && isCacheableImmutableScript(targetUrl)) {
          void setCachedRewrittenJs(targetUrl.href, rawText);
        }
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

function isHostOnlyBypassPath(pathname) {
  return (
    pathname === '/index.html' ||
    pathname === '/_aistudio-iframe.js' ||
    pathname === '/warmup.html' ||
    pathname === '/__sethjet_cookie' ||
    pathname.startsWith('/__aistudio') ||
    pathname.startsWith('/sethjet-http/') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/__/') ||
    pathname.startsWith('/wisp') ||
    pathname.startsWith('/ws-db') ||
    pathname.startsWith('/uploads/') ||
    pathname.startsWith('/embed/') ||
    pathname.startsWith('/@vite') ||
    pathname.startsWith('/@fs') ||
    pathname.startsWith('/@id') ||
    pathname.startsWith('/node_modules/') ||
    pathname.startsWith('/assets/cloaks/') ||
    pathname.startsWith('/assets/esrb/') ||
    pathname.startsWith('/assets/aistudio/') ||
    pathname === '/favicon.ico' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/icon.svg' ||
    pathname === '/epg-cache.json' ||
    pathname === '/esrb-cache.json' ||
    pathname.startsWith('/pwa-')
  );
}

self.addEventListener('fetch', function (event) {
  if (event.request.cache === 'only-if-cached' && event.request.mode !== 'same-origin') {
    return;
  }

  var reqUrl;
  try {
    reqUrl = new URL(event.request.url);
  } catch (e) {
    return;
  }

  if (reqUrl.origin !== self.location.origin) {
    return;
  }

  var p = reqUrl.pathname;
  if (isStaticSethjetAsset(p)) {
    return;
  }

  if (p.startsWith('/sethjet/')) {
    event.respondWith(
      (async function () {
        try {
          var handler = await ensureScramjetHandlerReady();
          if (handler) {
            var scramjetReq = {
              rawUrl: new URL(event.request.url),
              rawReferrer: event.request.referrer || null,
              rawDestination: event.request.destination || 'document',
              mode: event.request.mode || 'navigate',
              referrer: event.request.referrer || '',
              method: event.request.method || 'GET',
              body: event.request.method !== 'GET' && event.request.method !== 'HEAD' ? await event.request.arrayBuffer() : null,
              cache: event.request.cache || 'default',
              initialHeaders: new self.$scramjet.ScramjetHeaders(event.request.headers),
              clientId: event.clientId || '',
            };
            var res = await handler.handleFetch(scramjetReq);
            return new Response(res.body, {
              status: res.status,
              statusText: res.statusText,
              headers: typeof res.headers.toHeaders === 'function' ? res.headers.toHeaders() : new Headers(),
            });
          }
        } catch (scramjetErr) {
          console.warn('[Scramjet Fetch Handler fallback]:', scramjetErr);
        }
        return handleProxiedFetch(event).catch(function () {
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
        });
      })()
    );
    return;
  }

  // Never intercept FrostHub host app assets, Vite dev requests, APIs, or root navigation
  if (isHostOnlyBypassPath(p)) {
    return;
  }

  var ref = event.request.referrer || '';
  var refIsProxy = Boolean(
    ref &&
      (ref.startsWith(self.location.origin + '/sethjet/') ||
        ref.startsWith(self.location.origin + '/sethjet-http/'))
  );

  // Never intercept FrostHub's own root "/" load unless a proxied client explicitly referred to it
  if (p === '/' && !refIsProxy) {
    return;
  }

  // If the request already has a non-proxy same-origin referrer, it came from FrostHub itself
  if (ref && ref.startsWith(self.location.origin + '/') && !refIsProxy) {
    return;
  }

  // Escaped relative-path recovery for requests originating inside /sethjet/ or /sethjet-http/ frames
  var clientLookupId = event.clientId || (refIsProxy ? event.resultingClientId : '');
  if (clientLookupId) {
    event.respondWith(
      (async function () {
        try {
          var client = await self.clients.get(clientLookupId);
          var isProxiedClient = client && client.url && (
            client.url.startsWith(self.location.origin + '/sethjet/') ||
            client.url.startsWith(self.location.origin + '/sethjet-http/')
          );
          if (isProxiedClient) {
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
