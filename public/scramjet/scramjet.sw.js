// Scramjet v2.1.0 Service Worker Engine (Wisp + Epoxy + RemoteTransport + CookieJar + YouTube Boost)
(function (g) {
  try {
    if (typeof g.WebSocket === 'undefined' || g.__scramjetWasmWsGuard) return;
    g.__scramjetWasmWsGuard = true;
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
  '/scramjet/epoxy.bundle.js',
  '/proxy-transports/index.js',
  '/scramjet/scramjet_bundled.js'
);

var $sj = self.$scramjet;
var wsProto = self.location.protocol === 'https:' ? 'wss:' : 'ws:';
var swLocParams = new URL(self.location.href).searchParams;
var primaryWispUrl = swLocParams.get('wisp') || 'wss://diamondstudsbaseball.com/wisp/';
var fallbackLocalWispUrl = wsProto + '//' + self.location.host + '/wisp/';
var activeWispUrl = primaryWispUrl;

var EpoxyCtor = self.EpoxyTransport && (self.EpoxyTransport.default || self.EpoxyTransport);
var transport = EpoxyCtor ? new EpoxyCtor({ wisp: activeWispUrl, wisp_v2: false }) : null;
var initPromise = null;

var COOKIE_DB_NAME = 'scramjet_proxy_db';
var COOKIE_STORE_NAME = 'cookies';
var COOKIE_KEY = 'scramjet_jar_v2';
var cookiesLoaded = false;

function openCookieDb() {
  return new Promise(function (resolve) {
    try {
      var req = indexedDB.open(COOKIE_DB_NAME, 1);
      req.onupgradeneeded = function (ev) {
        var db = ev.target.result;
        if (!db.objectStoreNames.contains(COOKIE_STORE_NAME)) {
          db.createObjectStore(COOKIE_STORE_NAME);
        }
      };
      req.onsuccess = function (ev) { resolve(ev.target.result); };
      req.onerror = function () { resolve(null); };
    } catch (e) {
      resolve(null);
    }
  });
}

async function loadCookiesFromIdb() {
  try {
    var db = await openCookieDb();
    if (!db) return null;
    return new Promise(function (resolve) {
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
    if (!db) return;
    var tx = db.transaction(COOKIE_STORE_NAME, 'readwrite');
    var store = tx.objectStore(COOKIE_STORE_NAME);
    store.put(dumpStr, COOKIE_KEY);
  } catch (e) {}
}

function seedDefaultCookies(jar) {
  try {
    var ytUrl = new URL('https://www.youtube.com/');
    var existing = jar.getCookies(ytUrl, false) || '';
    if (!/CONSENT=/i.test(existing)) {
      jar.setCookies('CONSENT=YES+cb.20210328-17-p0.en+FX+299; Domain=.youtube.com; Path=/', ytUrl);
    }
    if (!/SOCS=/i.test(existing)) {
      jar.setCookies('SOCS=CAISHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiA_LyaBg; Domain=.youtube.com; Path=/', ytUrl);
    }
    if (!/PREF=/i.test(existing)) {
      jar.setCookies('PREF=f6=40000000&hl=en&gl=US; Domain=.youtube.com; Path=/', ytUrl);
    }
  } catch (e) {}
}

var cookieJar = new $sj.CookieJar();
seedDefaultCookies(cookieJar);

function toBase64Utf8(str) {
  var bytes = new TextEncoder().encode(str);
  var bin = '';
  for (var i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

var prefixUrl = new URL('/scramjet/', self.location.origin);
var sjConfig = Object.assign({}, $sj.defaultConfig, {
  flags: Object.assign({}, $sj.defaultConfig.flags, {
    allowFailedIntercepts: true,
  }),
  maskedfiles: ['inject.js', 'scramjet.wasm.js'],
});

var scramjetControllerConfig = {
  prefix: '/scramjet/',
  scramjetPath: '/scramjet/scramjet.js',
  injectPath: '/scramjet/controller.inject.js',
  wasmPath: '/scramjet/scramjet.wasm',
  virtualWasmPath: 'scramjet.wasm.js',
};

function codecEncode(u) {
  return u ? encodeURIComponent(u) : u;
}

function codecDecode(u) {
  return u ? decodeURIComponent(u) : u;
}

function buildInjectScriptsFn(cfg, sjCfg, pfx, jar, enc, dec) {
  return function (_meta, _handler, htmlcontext, script) {
    var bootCode =
      'document.querySelectorAll("script[scramjet-injected]").forEach(function(s){s.remove();});' +
      '$scramjetController.load({' +
      'config:' + JSON.stringify(cfg) + ',' +
      'sjconfig:' + JSON.stringify(sjCfg) + ',' +
      'prefix:new URL(' + JSON.stringify(pfx.href) + '),' +
      'cookies:' + JSON.stringify(jar.dump()) + ',' +
      'yieldGetInjectScripts:' + buildInjectScriptsFn.toString() + ',' +
      'codecEncode:' + enc.toString() + ',' +
      'codecDecode:' + dec.toString() + ',' +
      'initHeaders:' + JSON.stringify((htmlcontext && htmlcontext.headers) || []) + ',' +
      'history:' + JSON.stringify((htmlcontext && htmlcontext.history) || []) +
      '});';
    return [
      script(cfg.scramjetPath),
      script(pfx.href + cfg.virtualWasmPath),
      script(cfg.injectPath),
      script('data:text/javascript;charset=utf-8;base64,' + toBase64Utf8(bootCode)),
    ];
  };
}

var scramjetContext = {
  config: sjConfig,
  prefix: prefixUrl,
  cookieJar: cookieJar,
  interface: {
    codecEncode: codecEncode,
    codecDecode: codecDecode,
    getInjectScripts: buildInjectScriptsFn(
      scramjetControllerConfig,
      sjConfig,
      prefixUrl,
      cookieJar,
      codecEncode,
      codecDecode
    ),
    getWorkerInjectScripts: function (_meta, _isModule, script) {
      var workerCode =
        '(()=>{const{ScramjetClient,setWasm}=$scramjet;' +
        'setWasm(Uint8Array.from(atob(self.WASM),c=>c.charCodeAt(0)));' +
        'delete self.WASM;' +
        'const sjconfig=' + JSON.stringify(sjConfig) + ';' +
        'const prefix=new URL(' + JSON.stringify(prefixUrl.href) + ',location.href);' +
        'const context={config:sjconfig,prefix,interface:{codecEncode:' + codecEncode.toString() + ',codecDecode:' + codecDecode.toString() + '}};' +
        'const client=new ScramjetClient(globalThis,{context,transport:null});' +
        'client.hook();})();';
      return (
        [
          script(scramjetControllerConfig.scramjetPath),
          script(prefixUrl.href + scramjetControllerConfig.virtualWasmPath),
          script('data:text/javascript;charset=utf-8;base64,' + toBase64Utf8(workerCode)),
        ].join('\n') + '\n'
      );
    },
  },
};

var fetchHandler = null;

function resetTransport(useUrl) {
  if (useUrl) activeWispUrl = useUrl;
  transport = null;
  fetchHandler = null;
  initPromise = null;
}

async function initTransportUrl(wispEndpoint, timeoutMs) {
  if (!EpoxyCtor) throw new Error('EpoxyTransport unavailable');
  var candidate = new EpoxyCtor({ wisp: wispEndpoint, wisp_v2: false });
  await Promise.race([
    candidate.init(),
    new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error('Wisp timeout: ' + wispEndpoint)); }, timeoutMs);
    }),
  ]);
  return candidate;
}

async function ensureTransportReady(forceFresh) {
  if (!cookiesLoaded) {
    cookiesLoaded = true;
    var saved = await loadCookiesFromIdb();
    if (saved) {
      try { cookieJar.load(saved); } catch (e) {}
    }
    seedDefaultCookies(cookieJar);
  }
  if (!EpoxyCtor) throw new Error('EpoxyTransport unavailable');
  if (forceFresh) resetTransport();
  if (transport && transport.ready) return transport;
  if (initPromise) return initPromise;

  initPromise = (async function () {
    try {
      transport = await initTransportUrl(activeWispUrl, 4500);
      return transport;
    } catch (primaryErr) {
      if (activeWispUrl !== fallbackLocalWispUrl) {
        console.warn('[Scramjet] Primary Wisp failed (' + activeWispUrl + '), falling back to local /wisp/:', primaryErr);
        activeWispUrl = fallbackLocalWispUrl;
        transport = await initTransportUrl(activeWispUrl, 5000);
        return transport;
      }
      throw primaryErr;
    }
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

async function getFetchHandler(forceFresh) {
  var t = await ensureTransportReady(forceFresh);
  if (fetchHandler) {
    if (fetchHandler.client && fetchHandler.client.transport !== t) {
      fetchHandler.client.transport = t;
    }
    return fetchHandler;
  }

  fetchHandler = new $sj.ScramjetFetchHandler({
    transport: t,
    context: scramjetContext,
    crossOriginIsolated: Boolean(self.crossOriginIsolated),
    sendSetCookie: async function (cookies, options) {
      try {
        if (options && options.clear) {
          cookieJar.clear();
          seedDefaultCookies(cookieJar);
        }
        if (Array.isArray(cookies)) {
          for (var i = 0; i < cookies.length; i++) {
            var entry = cookies[i];
            if (entry && entry.url && typeof entry.cookie === 'string') {
              cookieJar.setCookies(entry.cookie, entry.url instanceof URL ? entry.url : new URL(entry.url));
            }
          }
        }
        void saveCookiesToIdb(cookieJar.dump());
      } catch (e) {}
    },
    fetchDataUrl: async function (dataUrl) {
      return await fetch(dataUrl);
    },
    fetchBlobUrl: async function (blobUrl) {
      return await fetch(blobUrl);
    },
  });

  function setRawOrObjHeader(hdrs, key, val) {
    if (!hdrs) return;
    if (Array.isArray(hdrs)) {
      var lower = key.toLowerCase();
      for (var i = 0; i < hdrs.length; i++) {
        if (hdrs[i] && String(hdrs[i][0]).toLowerCase() === lower) {
          hdrs[i][1] = val;
          return;
        }
      }
      hdrs.push([key, val]);
    } else if (typeof hdrs === 'object') {
      hdrs[key] = val;
    }
  }

  if ($sj.Tap && fetchHandler.hooks && fetchHandler.hooks.fetch && fetchHandler.hooks.fetch.request) {
    $sj.Tap.tap(fetchHandler.hooks.fetch.request, function (ctx, props) {
      try {
        var u = props && props.url;
        if (!u) return;
        var host = u.hostname.toLowerCase();
        var hdrs = props.init && props.init.headers;

        if (host === 'm.youtube.com' || host.startsWith('m.')) {
          setRawOrObjHeader(
            hdrs,
            'User-Agent',
            'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
          );
          setRawOrObjHeader(hdrs, 'Sec-CH-UA-Mobile', '?1');
          setRawOrObjHeader(hdrs, 'Sec-CH-UA-Platform', '"Android"');
        }
        if ((host === 'duckduckgo.com' || host.endsWith('.duckduckgo.com')) && (u.pathname === '/' || u.searchParams.has('q'))) {
          u.searchParams.set('kp', '-2');
        }
      } catch (e) {}
    });
  }

  return fetchHandler;
}

// RemoteTransport RPC bridge for ScramjetClient inside proxied iframes
var remoteTransportPortPost = MessagePort.prototype.postMessage;
function createRemoteTransportRpc(port) {
  var rpc = {
    counter: 0,
    callbacks: new Map(),
    sendRaw: function (msg, transfer) {
      remoteTransportPortPost.call(port, msg, transfer || []);
    },
    receive: function (data) {
      if (!data || typeof data !== 'object') return;
      var msg = data['transport'];
      if (!msg || typeof msg !== 'object') return;
      if (msg.$type === 'response') {
        var cb = this.callbacks.get(msg.$token);
        if (!cb) return;
        this.callbacks.delete(msg.$token);
        if (msg.$error !== undefined) cb.reject(new Error(msg.$error));
        else cb.resolve(msg.$data);
      } else if (msg.$type === 'request') {
        handleRemoteRpcMethod(msg.$method, msg.$args)
          .then(function (res) {
            rpc.sendRaw({ transport: { $type: 'response', $token: msg.$token, $data: res ? res[0] : undefined } }, res ? res[1] : []);
          })
          .catch(function (err) {
            rpc.sendRaw({ transport: { $type: 'response', $token: msg.$token, $error: (err && err.message) || String(err) } }, []);
          });
      }
    },
    call: function (method, args, transfer) {
      var token = this.counter++;
      return new Promise(function (resolve, reject) {
        rpc.callbacks.set(token, { resolve: resolve, reject: reject });
        rpc.sendRaw({ transport: { $type: 'request', $method: method, $args: args, $token: token } }, transfer || []);
      });
    },
  };
  return rpc;
}

async function handleRemoteRpcMethod(method, args) {
  if (method === 'request') {
    var t = await ensureTransportReady(false);
    var res = await t.request(new URL(args.remote), args.method, args.body, args.headers, undefined);
    var transfers = res.body instanceof ReadableStream || res.body instanceof ArrayBuffer ? [res.body] : [];
    return [res, transfers];
  }
  if (method === 'sendSetCookie') {
    if (args && args.options && args.options.clear) {
      cookieJar.clear();
      seedDefaultCookies(cookieJar);
    }
    if (args && Array.isArray(args.cookies)) {
      for (var i = 0; i < args.cookies.length; i++) {
        var c = args.cookies[i];
        if (c && typeof c.url === 'string' && typeof c.cookie === 'string') {
          try { cookieJar.setCookies(c.cookie, new URL(c.url)); } catch (e) {}
        }
      }
    }
    void saveCookiesToIdb(cookieJar.dump());
    return [undefined, []];
  }
  if (method === 'connect') {
    var tWs = await ensureTransportReady(false);
    var wsPort = args.port;
    var resolved = false;
    return new Promise(function (resolve) {
      var connectResult = tWs.connect(
        new URL(args.url),
        args.protocols,
        args.requestHeaders,
        function (protocol, extensions) {
          if (!resolved) {
            resolved = true;
            resolve([{ result: 'success', protocol: protocol, extensions: extensions }, []]);
          }
        },
        function (data) {
          var tx = data instanceof ArrayBuffer ? [data] : [];
          remoteTransportPortPost.call(wsPort, { type: 'data', data: data }, tx);
        },
        function (code, reason) {
          remoteTransportPortPost.call(wsPort, { type: 'close', code: code, reason: reason }, []);
        },
        function (err) {
          if (!resolved) {
            resolved = true;
            resolve([{ result: 'failure', error: String(err) }, []]);
          }
        }
      );
      var sendData = connectResult[0];
      var sendClose = connectResult[1];
      wsPort.onmessage = function (ev) {
        var d = ev.data;
        if (d && d.type === 'data') sendData(d.data);
        else if (d && d.type === 'close') sendClose(d.code, d.reason);
      };
    });
  }
  throw new Error('Unknown RPC method: ' + method);
}

self.addEventListener('message', function (event) {
  if (!event.data || typeof event.data !== 'object') return;
  if (event.data.$sw$initRemoteTransport && typeof event.data.$sw$initRemoteTransport === 'object') {
    var port = event.data.$sw$initRemoteTransport.port;
    if (!port) return;
    var rpc = createRemoteTransportRpc(port);
    port.onmessage = function (ev) {
      rpc.receive(ev.data);
    };
    if (typeof port.start === 'function') port.start();
    void rpc.call('ready', undefined, []);
  }
});

function isStaticScramjetAsset(pathname) {
  return (
    pathname === '/scramjet/scramjet.sw.js' ||
    pathname === '/scramjet/scramjet.js' ||
    pathname === '/scramjet/scramjet_bundled.js' ||
    pathname === '/scramjet/scramjet.wasm' ||
    pathname === '/scramjet/scramjet.wasm.js' ||
    pathname === '/scramjet/controller.inject.js' ||
    pathname === '/scramjet/controller.api.js' ||
    pathname === '/scramjet/controller.sw.js' ||
    pathname === '/scramjet/epoxy.bundle.js' ||
    pathname.startsWith('/proxy-transports/') ||
    pathname.startsWith('/epoxy/') ||
    pathname === '/sw.js' ||
    pathname === '/scramjet.sw.js'
  );
}

function isHostOnlyBypassPath(pathname) {
  return (
    pathname === '/' ||
    pathname === '/index.html' ||
    pathname === '/_aistudio-iframe.js' ||
    pathname === '/warmup.html' ||
    pathname === '/__scramjet_cookie' ||
    pathname.startsWith('/__aistudio') ||
    pathname.startsWith('/scramjet-http/') ||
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
    pathname.startsWith('/assets/') ||
    pathname === '/favicon.ico' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/icon.svg' ||
    pathname === '/epg-cache.json' ||
    pathname === '/esrb-cache.json' ||
    pathname.startsWith('/pwa-')
  );
}

async function handleServerHttpFallback(event, targetUrl) {
  var serverUrl = self.location.origin + '/scramjet-http/' + encodeURIComponent(targetUrl.href);
  if (event.request.mode === 'navigate') {
    return Response.redirect(serverUrl, 307);
  }
  return fetch(serverUrl, {
    method: event.request.method,
    headers: event.request.headers,
    credentials: 'include',
  });
}

function applyYoutubeUiFix(bodyText, urlHint) {
  if (typeof bodyText !== 'string') return bodyText;
  if (!urlHint.includes('youtube.com') && !bodyText.includes('ytm-app') && !bodyText.includes('ytd-app')) {
    return bodyText;
  }
  var ytBridge = '<style data-scramjet-yt="true">' +
    'ytm-app, ytd-app { display: block !important; visibility: visible !important; opacity: 1 !important; }' +
    '</style>' +
    '<script data-scramjet-yt="true">(function(){function d(){var sk=document.getElementById("skeleton");if(sk&&sk.parentNode){sk.style.display="none";sk.style.opacity="0";sk.style.pointerEvents="none";}var app=document.querySelector("ytm-app,ytd-app");if(app){app.style.display="block";app.style.visibility="visible";}}setTimeout(d,2500);setTimeout(d,5000);})();</script>';
  if (bodyText.includes('</head>')) {
    return bodyText.replace('</head>', ytBridge + '</head>');
  }
  return bodyText;
}

self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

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
  if (isStaticScramjetAsset(p)) {
    return;
  }

  if (p.startsWith('/scramjet/')) {
    event.respondWith(
      (async function () {
        var reqBody = null;
        if (event.request.method !== 'GET' && event.request.method !== 'HEAD') {
          try {
            var ab = await event.request.arrayBuffer();
            if (ab && ab.byteLength > 0) reqBody = ab;
          } catch (e) {}
        }

        try {
          var decoded = '';
          try {
            decoded = decodeURIComponent(p.slice('/scramjet/'.length));
          } catch (e) {}
          if (decoded.includes('__frost_yt_stream__')) {
            var streamTarget = self.location.origin + '/api/yt-stream' + new URL(decoded).search;
            return fetch(streamTarget, { method: event.request.method, headers: event.request.headers });
          }

          var fh = await getFetchHandler(false);
          var initialHeaders = new $sj.ScramjetHeaders();
          event.request.headers.forEach(function (v, k) {
            initialHeaders.set(k, v);
          });

          var clientObj = event.clientId ? await self.clients.get(event.clientId) : null;
          var fetchReq = {
            rawUrl: reqUrl,
            rawReferrer: event.request.referrer || null,
            rawDestination: event.request.destination || 'document',
            mode: event.request.mode || 'navigate',
            referrer: event.request.referrer || '',
            method: event.request.method || 'GET',
            body: reqBody,
            cache: event.request.cache || 'default',
            initialHeaders: initialHeaders,
            rawClientUrl: clientObj && clientObj.url ? new URL(clientObj.url) : undefined,
            clientId: event.clientId || event.resultingClientId || 'default-client',
          };

          var res;
          try {
            res = await fh.handleFetch(fetchReq);
          } catch (firstFetchErr) {
            if (activeWispUrl !== fallbackLocalWispUrl) {
              console.warn('[Scramjet] Remote Wisp request failed, switching to local /wisp/:', firstFetchErr);
              resetTransport(fallbackLocalWispUrl);
              fh = await getFetchHandler(true);
              res = await fh.handleFetch(fetchReq);
            } else {
              throw firstFetchErr;
            }
          }

          var nativeHeaders = res.headers.toNativeHeaders();
          nativeHeaders.delete('x-frame-options');
          nativeHeaders.delete('content-security-policy');
          nativeHeaders.delete('content-security-policy-report-only');
          nativeHeaders.set('Access-Control-Allow-Origin', '*');
          nativeHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');

          if (res.status >= 200 && res.status < 300) {
            var ct = nativeHeaders.get('content-type') || '';
            if (ct.includes('text/html') && typeof res.body === 'string') {
              res.body = applyYoutubeUiFix(res.body, decoded || reqUrl.href);
            }
          }

          var nullBodyStatuses = [101, 204, 205, 304];
          return new Response(nullBodyStatuses.indexOf(res.status) !== -1 ? undefined : res.body, {
            status: res.status,
            statusText: res.statusText,
            headers: nativeHeaders,
          });
        } catch (err) {
          console.error('[Scramjet SW Error]:', err);
          try {
            var rawEncoded = reqUrl.pathname.slice('/scramjet/'.length);
            var fallbackDecoded = decodeURIComponent(rawEncoded);
            if (reqUrl.search && !fallbackDecoded.includes('?')) {
              fallbackDecoded += reqUrl.search;
            } else if (reqUrl.search) {
              fallbackDecoded += '&' + reqUrl.search.slice(1);
            }
            if (fallbackDecoded.startsWith('http://') || fallbackDecoded.startsWith('https://')) {
              return await handleServerHttpFallback(event, new URL(fallbackDecoded));
            }
          } catch (e) {}
          return new Response('Scramjet SW Error: ' + (err && err.message ? err.message : err), { status: 502 });
        }
      })()
    );
    return;
  }

  if (isHostOnlyBypassPath(p)) {
    return;
  }

  var ref = event.request.referrer || '';
  var refIsProxy = Boolean(
    ref && (ref.includes('/scramjet/') || ref.includes('/scramjet-http/'))
  );

  if (p === '/' && !refIsProxy) {
    return;
  }

  if (ref && ref.startsWith(self.location.origin + '/') && !refIsProxy) {
    return;
  }

  // Escaped relative-path recovery
  var clientLookupId = event.clientId || (refIsProxy ? event.resultingClientId : '');
  if (clientLookupId) {
    event.respondWith(
      (async function () {
        try {
          var client = await self.clients.get(clientLookupId);
          if (client && client.url && (client.url.includes('/scramjet/') || client.url.includes('/scramjet-http/'))) {
            var upstreamBaseStr = decodeURIComponent(client.url.split(/\/scramjet\/|\/scramjet-http\//)[1] || '');
            if (upstreamBaseStr) {
              var upstreamBase = new URL(upstreamBaseStr);
              var resolvedUpstream = new URL(p + reqUrl.search + reqUrl.hash, upstreamBase.origin);
              var proxiedUrl = self.location.origin + '/scramjet/' + encodeURIComponent(resolvedUpstream.href);
              if (event.request.mode === 'navigate') {
                return Response.redirect(proxiedUrl, 307);
              }
              var fh = await getFetchHandler(false);
              var initialHeaders = new $sj.ScramjetHeaders();
              event.request.headers.forEach(function (v, k) { initialHeaders.set(k, v); });
              var res = await fh.handleFetch({
                rawUrl: new URL(proxiedUrl),
                rawReferrer: event.request.referrer || null,
                rawDestination: event.request.destination || 'document',
                mode: event.request.mode || 'navigate',
                referrer: event.request.referrer || '',
                method: event.request.method || 'GET',
                body: event.request.body,
                cache: event.request.cache || 'default',
                initialHeaders: initialHeaders,
                rawClientUrl: new URL(client.url),
                clientId: event.clientId || event.resultingClientId || '',
              });
              return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers.toNativeHeaders() });
            }
          }
        } catch (e) {}
        return fetch(event.request);
      })()
    );
  }
});
