// SethJet Custom Client Runtime & Sandbox (100% Original SethJet Engine)
(function (g) {
  if (g.__sj$) return;

  var cfg = g.__SETHJET_CONFIG__ || {
    prefix: '/sethjet/',
    httpPrefix: '/sethjet-http/',
    enforceSafeSearchOff: function (u) { return u; },
    decodeUrl: function () { return ''; },
  };

  var meta = g.__SETHJET_META__ || {};
  var activePrefix =
    meta.prefix ||
    (g.location && g.location.pathname && g.location.pathname.indexOf('/sethjet-http/') === 0
      ? '/sethjet-http/'
      : '/sethjet/');
  var appOrigin =
    g.location && g.location.origin && g.location.origin !== 'null'
      ? g.location.origin
      : 'http://localhost:3000';

  var currentTargetHref = meta.targetHref || cfg.decodeUrl(g.location ? g.location.href : '') || appOrigin + '/';
  var inWorker = typeof WorkerGlobalScope !== 'undefined' && typeof g.importScripts === 'function' && !('document' in g);

  function getTargetUrl() {
    try {
      return new URL(currentTargetHref);
    } catch (e) {
      return new URL(appOrigin + '/');
    }
  }

  function rewriteTargetUrl(raw) {
    if (raw == null) return raw;
    var s = String(raw).trim();
    if (!s) return raw;
    var lower = s.toLowerCase();
    if (
      s.charAt(0) === '#' ||
      lower.startsWith('data:') ||
      lower.startsWith('blob:') ||
      lower.startsWith('javascript:') ||
      lower.startsWith('mailto:') ||
      lower.startsWith('tel:') ||
      lower.startsWith('about:') ||
      s.indexOf('/sethjet/') !== -1 ||
      s.indexOf('/sethjet-http/') !== -1 ||
      s.indexOf('/api/yt-') !== -1 ||
      s.indexOf('/__sethjet_cookie') !== -1
    ) {
      return s;
    }
    try {
      if (s.indexOf('__frost_yt_stream__') !== -1) {
        var ytU = new URL(s, getTargetUrl());
        return appOrigin + '/api/yt-stream' + ytU.search;
      }
    } catch (e) {}
    try {
      var base = getTargetUrl();
      if (s.startsWith(appOrigin + '/')) {
        s = s.slice(appOrigin.length);
      }
      var resolved = new URL(s, base);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
        return raw;
      }
      if (cfg.enforceSafeSearchOff) cfg.enforceSafeSearchOff(resolved);
      return appOrigin + activePrefix + encodeURIComponent(resolved.href);
    } catch (e) {
      return raw;
    }
  }

  function decodeIfProxied(raw) {
    if (!raw || typeof raw !== 'string') return '';
    return cfg.decodeUrl ? cfg.decodeUrl(raw) : '';
  }

  // Persistent Cookie Jar — cookies NEVER expire and sync across tabs, SW, localStorage, and edge/server
  var PERSISTENT_COOKIE_KEY = '__sethjet_forever_cookies_v1';
  var cookieMap = new Map();

  function loadCookieDump(dumpStr) {
    if (!dumpStr || typeof dumpStr !== 'string') return;
    try {
      var parsed = JSON.parse(dumpStr);
      if (parsed && typeof parsed === 'object') {
        Object.keys(parsed).forEach(function (k) {
          var c = parsed[k];
          if (c && c.name) {
            cookieMap.set(k, {
              name: c.name,
              value: c.value,
              domain: c.domain || '',
              path: c.path || '/',
            });
          }
        });
      }
    } catch (e) {}
  }

  function dumpCookieJson() {
    var dumpObj = {};
    cookieMap.forEach(function (val, k) { dumpObj[k] = val; });
    return JSON.stringify(dumpObj);
  }

  function saveCookiesLocally() {
    try {
      if (typeof g.localStorage !== 'undefined') {
        g.localStorage.setItem(PERSISTENT_COOKIE_KEY, dumpCookieJson());
      }
    } catch (e) {}
  }

  try {
    if (typeof g.localStorage !== 'undefined') {
      loadCookieDump(g.localStorage.getItem(PERSISTENT_COOKIE_KEY) || '');
    }
  } catch (e) {}
  loadCookieDump(meta.cookies);
  saveCookiesLocally();

  var cookieChannel = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      cookieChannel = new BroadcastChannel('sethjet-cookies');
      cookieChannel.addEventListener('message', function (ev) {
        if (ev && ev.data && ev.data.type === 'COOKIE_SYNC' && typeof ev.data.dump === 'string') {
          loadCookieDump(ev.data.dump);
          saveCookiesLocally();
        }
      });
    }
  } catch (e) {}

  function serializeCookiesForCurrentHost() {
    var u = getTargetUrl();
    var host = u.hostname.toLowerCase();
    var pathname = u.pathname || '/';
    var out = [];
    cookieMap.forEach(function (c) {
      var dom = String(c.domain || '').toLowerCase();
      var domMatch = !dom || host === dom || host.endsWith('.' + dom);
      var pathMatch = !c.path || pathname.startsWith(c.path);
      if (domMatch && pathMatch) {
        out.push(c.name + '=' + c.value);
      }
    });
    return out.join('; ');
  }

  function setClientCookie(cookieStr) {
    if (!cookieStr || typeof cookieStr !== 'string') return;
    var u = getTargetUrl();
    var parts = cookieStr.split(';').map(function (p) { return p.trim(); });
    if (!parts[0] || parts[0].indexOf('=') === -1) return;
    var eq = parts[0].indexOf('=');
    var name = parts[0].slice(0, eq).trim();
    var value = parts[0].slice(eq + 1).trim();
    if (!name) return;
    var domain = u.hostname.toLowerCase();
    var cPath = '/';
    for (var i = 1; i < parts.length; i++) {
      var p = parts[i];
      var aEq = p.indexOf('=');
      var aKey = (aEq !== -1 ? p.slice(0, aEq) : p).trim().toLowerCase();
      var aVal = aEq !== -1 ? p.slice(aEq + 1).trim() : '';
      if (aKey === 'domain' && aVal) domain = aVal.replace(/^\./, '').toLowerCase();
      else if (aKey === 'path' && aVal) cPath = aVal;
    }
    var key = domain + '|' + cPath + '|' + name;
    // Save cookies forever (never prune by max-age/expires)
    cookieMap.set(key, { name: name, value: value, domain: domain, path: cPath });
    saveCookiesLocally();
    var dumpStr = dumpCookieJson();
    if (cookieChannel) {
      try { cookieChannel.postMessage({ type: 'COOKIE_SET', dump: dumpStr }); } catch (e) {}
    }
    try {
      var fetchFn = origFetchRef || (typeof g.fetch === 'function' ? g.fetch.bind(g) : null);
      if (fetchFn) {
        fetchFn(appOrigin + '/__sethjet_cookie', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUrl: u.href, cookie: cookieStr }),
          keepalive: true,
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function navigateToUpstream(nextRaw) {
    var trimmed = String(nextRaw || '').trim();
    if (trimmed.charAt(0) === '#') {
      var u = getTargetUrl();
      u.hash = trimmed;
      currentTargetHref = u.href;
      if (g.location) g.location.hash = trimmed;
      return;
    }
    var proxied = rewriteTargetUrl(nextRaw);
    if (proxied && g.location) {
      g.location.href = proxied;
    }
  }

  // Virtual Location Object for AST-rewritten scripts
  var virtualLocation = {
    get href() { return getTargetUrl().href; },
    set href(v) { navigateToUpstream(String(v)); },
    get origin() { return getTargetUrl().origin; },
    get protocol() { return getTargetUrl().protocol; },
    get host() { return getTargetUrl().host; },
    get hostname() { return getTargetUrl().hostname; },
    get port() { return getTargetUrl().port; },
    get pathname() { return getTargetUrl().pathname; },
    set pathname(v) {
      var u = getTargetUrl();
      u.pathname = String(v);
      navigateToUpstream(u.href);
    },
    get search() { return getTargetUrl().search; },
    set search(v) {
      var u = getTargetUrl();
      u.search = String(v);
      navigateToUpstream(u.href);
    },
    get hash() { return getTargetUrl().hash; },
    set hash(v) {
      var s = String(v || '');
      if (s && s.charAt(0) !== '#') s = '#' + s;
      var u = getTargetUrl();
      u.hash = s;
      currentTargetHref = u.href;
      if (g.location) g.location.hash = s;
    },
    get ancestorOrigins() { return []; },
    assign: function (u) { navigateToUpstream(String(u)); },
    replace: function (u) {
      var proxied = rewriteTargetUrl(String(u));
      if (proxied && g.location) g.location.replace(proxied);
    },
    reload: function () {
      if (g.location) g.location.reload();
    },
    toString: function () { return getTargetUrl().href; },
    valueOf: function () { return getTargetUrl().href; },
  };

  function isSameFrameTop(obj) {
    try {
      return obj === g || obj === g.top || obj === g.parent || (g.document && obj === g.document);
    } catch (e) {
      return obj === g || (g.document && obj === g.document);
    }
  }

  function isFrostHubParentWindow(winRef) {
    try {
      if (!winRef || winRef === g) return false;
      return Boolean(winRef.frameElement === null && winRef.document && winRef.document.getElementById && winRef.document.getElementById('root'));
    } catch (e) {
      return true;
    }
  }

  function resolveFrameBoundary(winRef) {
    if (!winRef || winRef === g) return g;
    if (isFrostHubParentWindow(winRef)) return g;
    try {
      if (winRef.frameElement && winRef.frameElement.getAttribute && winRef.frameElement.getAttribute('data-frosthub-embed') === 'true') {
        return g;
      }
      if (winRef.name && winRef.name.indexOf('sethjet-frame-') === 0) {
        return winRef;
      }
    } catch (e) {
      return g;
    }
    return winRef;
  }

  var sjRuntime = {
    url: function (raw) { return rewriteTargetUrl(raw); },
    loc: function () { return virtualLocation; },
    top: function () { return resolveFrameBoundary(g.top); },
    parent: function () { return resolveFrameBoundary(g.parent); },
    frame: function () { return sjRuntime.global('frameElement', g.frameElement); },
    domain: function () { return getTargetUrl().hostname; },
    cookie: function () { return serializeCookiesForCurrentHost(); },
    ref: function () { return g.document ? sjRuntime.member(g.document, 'referrer') : ''; },
    docUrl: function () { return getTargetUrl().href; },
    origin: function () { return getTargetUrl().origin; },
    setLoc: function (val, obj) {
      if (!obj || obj === g || (g.document && obj === g.document)) {
        navigateToUpstream(String(val));
        return val;
      }
      obj.location = val;
      return val;
    },
    global: function (name, actual) {
      if (name === 'location') return virtualLocation;
      if (name === 'top') return resolveFrameBoundary(actual);
      if (name === 'parent') return resolveFrameBoundary(actual);
      if (name === 'frameElement') {
        try {
          if (actual && actual.getAttribute && actual.getAttribute('data-frosthub-embed') === 'true') return null;
        } catch (e) {
          return null;
        }
        return actual;
      }
      return actual;
    },
    member: function (obj, prop) {
      if (obj == null) return obj[prop];
      if (prop === 'location' && isSameFrameTop(obj)) return virtualLocation;
      if (prop === 'origin' && (obj === g || obj === g.location)) return getTargetUrl().origin;
      if (prop === 'top' && obj === g) return resolveFrameBoundary(obj.top);
      if (prop === 'parent' && obj === g) return resolveFrameBoundary(obj.parent);
      if (prop === 'frameElement' && obj === g) {
        try {
          if (obj.frameElement && obj.frameElement.getAttribute && obj.frameElement.getAttribute('data-frosthub-embed') === 'true') {
            return null;
          }
        } catch (e) {
          return null;
        }
      }
      if (g.document && obj === g.document) {
        if (prop === 'domain') return getTargetUrl().hostname;
        if (prop === 'cookie') return serializeCookiesForCurrentHost();
        if (prop === 'URL' || prop === 'documentURI' || prop === 'baseURI') return getTargetUrl().href;
        if (prop === 'referrer') {
          var rawRef = obj.referrer || '';
          return decodeIfProxied(rawRef) || getTargetUrl().origin + '/';
        }
      }
      return obj[prop];
    },
    setMember: function (obj, prop, val) {
      if (prop === 'location' && isSameFrameTop(obj)) {
        navigateToUpstream(String(val));
        return val;
      }
      if (g.document && obj === g.document) {
        if (prop === 'domain') return val;
        if (prop === 'cookie') {
          setClientCookie(String(val));
          return val;
        }
      }
      obj[prop] = val;
      return val;
    },
    postMsg: function (target, msg, targetOrigin, transfer) {
      if (!target || typeof target.postMessage !== 'function') return;
      var safeOrigin = targetOrigin;
      if (typeof targetOrigin === 'string' && targetOrigin !== '*' && targetOrigin !== '/') {
        try {
          if (/^https?:\/\//i.test(targetOrigin)) {
            safeOrigin = appOrigin;
          }
        } catch (e) {}
      }
      if (transfer !== undefined) return target.postMessage(msg, safeOrigin, transfer);
      if (safeOrigin !== undefined) return target.postMessage(msg, safeOrigin);
      return target.postMessage(msg);
    },
    rewriteJs: function (code) {
      if (typeof code === 'string' && g.$sethjetRewriter && typeof g.$sethjetRewriter.rewriteJs === 'function') {
        try {
          return g.$sethjetRewriter.rewriteJs(code, { baseUrl: getTargetUrl(), prefix: activePrefix });
        } catch (e) {}
      }
      return code;
    },
  };

  g.__sj$ = sjRuntime;

  // Hook network APIs safely (avoid Request cloning errors or SRI/CORS incompatibilities)
  var origFetchRef = typeof g.fetch === 'function' ? g.fetch.bind(g) : null;
  if (origFetchRef) {
    g.fetch = function (input, init) {
      var target = input;
      var reqInit = init;
      try {
        if (typeof input === 'string') {
          target = rewriteTargetUrl(input);
        } else if (input instanceof URL) {
          target = rewriteTargetUrl(input.href);
        } else if (input && typeof input === 'object' && typeof input.url === 'string') {
          var rw = rewriteTargetUrl(input.url);
          if (rw !== input.url && typeof g.Request === 'function') {
            var cloneOpts = {
              method: (init && init.method) || input.method || 'GET',
              headers: (init && init.headers) || input.headers,
              credentials: 'include',
            };
            if (cloneOpts.method !== 'GET' && cloneOpts.method !== 'HEAD') {
              cloneOpts.body = (init && init.body !== undefined) ? init.body : input.body;
              if (cloneOpts.body && typeof cloneOpts.body.getReader === 'function') {
                cloneOpts.duplex = 'half';
              }
            }
            if ((init && init.signal) || input.signal) {
              cloneOpts.signal = (init && init.signal) || input.signal;
            }
            target = rw;
            reqInit = cloneOpts;
          }
        }
      } catch (e) {}
      if (reqInit && typeof reqInit === 'object' && 'integrity' in reqInit) {
        try {
          reqInit = Object.assign({}, reqInit, { integrity: undefined });
        } catch (e) {}
      }
      var targetStr = typeof target === 'string' ? target : (target && target.url) || '';
      if (targetStr.indexOf('youtubei/v1/player') !== -1 && g.location) {
        return origFetchRef(target, reqInit).then(function (resp) {
          try {
            var cloned = resp.clone();
            return cloned.json().then(function (data) {
              var st = data && data.playabilityStatus && data.playabilityStatus.status;
              var vid = (data && data.videoDetails && data.videoDetails.videoId) || '';
              if (!vid) {
                try {
                  var sp = new URL(getTargetUrl().href).searchParams;
                  vid = sp.get('v') || '';
                } catch (e) {}
              }
              if (vid && st && st !== 'OK') {
                return origFetchRef(appOrigin + '/api/yt-player-fallback', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ videoId: vid }),
                })
                  .then(function (fbRes) { return fbRes.ok ? fbRes.json() : null; })
                  .then(function (fbJson) {
                    if (fbJson && fbJson.ok && fbJson.playerResponse) {
                      return new Response(JSON.stringify(fbJson.playerResponse), {
                        status: 200,
                        headers: { 'Content-Type': 'application/json' },
                      });
                    }
                    return resp;
                  })
                  .catch(function () { return resp; });
              }
              return resp;
            }).catch(function () { return resp; });
          } catch (e) {
            return resp;
          }
        });
      }
      return origFetchRef(target, reqInit);
    };
  }

  if (g.XMLHttpRequest && g.XMLHttpRequest.prototype) {
    var origXhrOpen = g.XMLHttpRequest.prototype.open;
    g.XMLHttpRequest.prototype.open = function (method, url) {
      var args = Array.prototype.slice.call(arguments);
      try {
        if (typeof url === 'string' || url instanceof URL) {
          args[1] = rewriteTargetUrl(String(url));
        }
      } catch (e) {}
      return origXhrOpen.apply(this, args);
    };
  }

  if (g.navigator && typeof g.navigator.sendBeacon === 'function') {
    var origBeacon = g.navigator.sendBeacon.bind(g.navigator);
    g.navigator.sendBeacon = function (url, data) {
      try {
        return origBeacon(rewriteTargetUrl(String(url)), data);
      } catch (e) {
        return false;
      }
    };
  }

  if (typeof g.Audio === 'function') {
    var OrigAudio = g.Audio;
    g.Audio = function (src) {
      return src !== undefined ? new OrigAudio(rewriteTargetUrl(String(src))) : new OrigAudio();
    };
    g.Audio.prototype = OrigAudio.prototype;
  }

  // Worker / importScripts support
  if (inWorker && typeof g.importScripts === 'function') {
    var origImportScripts = g.importScripts;
    g.importScripts = function () {
      var args = Array.prototype.slice.call(arguments).map(function (u) {
        return rewriteTargetUrl(String(u));
      });
      return origImportScripts.apply(g, args);
    };
  }

  if (!inWorker && typeof g.Worker === 'function') {
    var OrigWorker = g.Worker;
    g.Worker = function (scriptUrl, options) {
      return new OrigWorker(rewriteTargetUrl(String(scriptUrl)), options);
    };
    g.Worker.prototype = OrigWorker.prototype;
  }

  if (!inWorker && typeof g.document !== 'undefined') {
    // 1. Bot-Verification Anti-Detection Spoofs
    try {
      if (g.Navigator && g.Navigator.prototype) {
        Object.defineProperty(g.Navigator.prototype, 'webdriver', { get: function () { return false; }, configurable: true });
      }
      Object.defineProperty(g.navigator, 'webdriver', { get: function () { return false; }, configurable: true });
    } catch (e) {}
    try {
      if (!g.chrome) {
        Object.defineProperty(g, 'chrome', {
          value: {
            runtime: {},
            app: { isInstalled: false, InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' } },
            csi: function () { return {}; },
            loadTimes: function () { return {}; },
          },
          configurable: true,
        });
      }
    } catch (e) {}
    try {
      if (!g.navigator.languages || g.navigator.languages.length === 0) {
        Object.defineProperty(g.navigator, 'languages', { get: function () { return ['en-US', 'en']; }, configurable: true });
      }
      if (!g.navigator.plugins || g.navigator.plugins.length === 0) {
        var fakePlugins = [
          { name: 'PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format', length: 1 },
          { name: 'Chrome PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format', length: 1 },
          { name: 'Chromium PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format', length: 1 },
        ];
        Object.defineProperty(g.navigator, 'plugins', { get: function () { return fakePlugins; }, configurable: true });
      }
      if (g.outerWidth === 0) {
        Object.defineProperty(g, 'outerWidth', { get: function () { return g.innerWidth || 1280; }, configurable: true });
        Object.defineProperty(g, 'outerHeight', { get: function () { return g.innerHeight || 720; }, configurable: true });
      }
    } catch (e) {}
    try {
      g.document.hasFocus = function () { return true; };
      if (g.Navigator && g.Navigator.prototype) {
        Object.defineProperty(g.Navigator.prototype, 'onLine', { get: function () { return true; }, configurable: true });
      }
      Object.defineProperty(g.navigator, 'onLine', { get: function () { return true; }, configurable: true });
      if (g.navigator && g.navigator.serviceWorker) {
        try {
          g.navigator.serviceWorker.register = function () {
            return Promise.resolve({ active: null, installing: null, waiting: null, scope: '/', update: function () { return Promise.resolve(); }, unregister: function () { return Promise.resolve(false); } });
          };
          g.navigator.serviceWorker.getRegistrations = function () {
            return Promise.resolve([]);
          };
          g.navigator.serviceWorker.getRegistration = function () {
            return Promise.resolve(undefined);
          };
        } catch (e) {}
      }
      if (g.trustedTypes && typeof g.trustedTypes.createPolicy === 'function') {
        var origCreatePolicy = g.trustedTypes.createPolicy.bind(g.trustedTypes);
        g.trustedTypes.createPolicy = function (policyName, rules) {
          var wrappedRules = rules ? Object.assign({}, rules) : {};
          if (typeof wrappedRules.createScriptURL === 'function') {
            var origScriptUrlFn = wrappedRules.createScriptURL;
            wrappedRules.createScriptURL = function (input) {
              var res = origScriptUrlFn.apply(this, arguments);
              return rewriteTargetUrl(String(res));
            };
          } else {
            wrappedRules.createScriptURL = function (input) {
              return rewriteTargetUrl(String(input));
            };
          }
          try {
            return origCreatePolicy(policyName, wrappedRules);
          } catch (e) {
            return origCreatePolicy(policyName + '_' + Math.random().toString(36).slice(2, 7), wrappedRules);
          }
        };
      }
    } catch (e) {}

    // 2. DOM attribute & property interception
    function wrapAttrProp(Ctor, prop, decodeGetter) {
      try {
        if (!Ctor || !Ctor.prototype) return;
        var desc = Object.getOwnPropertyDescriptor(Ctor.prototype, prop);
        if (!desc || !desc.configurable || typeof desc.set !== 'function') return;
        Object.defineProperty(Ctor.prototype, prop, {
          configurable: true,
          enumerable: desc.enumerable,
          get: decodeGetter && typeof desc.get === 'function'
            ? function () {
                var raw = desc.get.call(this);
                var dec = decodeIfProxied(raw);
                return dec || raw;
              }
            : desc.get,
          set: function (val) {
            return desc.set.call(this, rewriteTargetUrl(val));
          },
        });
      } catch (e) {}
    }

    wrapAttrProp(g.HTMLMediaElement, 'src', false);
    wrapAttrProp(g.HTMLSourceElement, 'src', false);
    wrapAttrProp(g.HTMLImageElement, 'src', false);
    wrapAttrProp(g.HTMLScriptElement, 'src', false);
    wrapAttrProp(g.HTMLIFrameElement, 'src', true);
    wrapAttrProp(g.HTMLLinkElement, 'href', true);
    wrapAttrProp(g.HTMLAnchorElement, 'href', true);
    wrapAttrProp(g.HTMLAreaElement, 'href', true);
    wrapAttrProp(g.HTMLFormElement, 'action', true);

    // Virtualize URL breakdown getters on <a> and <area> so SPA routers read upstream URL parts
    [g.HTMLAnchorElement, g.HTMLAreaElement].forEach(function (Ctor) {
      if (!Ctor || !Ctor.prototype) return;
      var hrefDesc = Object.getOwnPropertyDescriptor(Ctor.prototype, 'href');
      var getDecodedUrl = function (el) {
        try {
          var val = hrefDesc && hrefDesc.get ? hrefDesc.get.call(el) : '';
          var dec = decodeIfProxied(val);
          return dec ? new URL(dec) : (val ? new URL(val, getTargetUrl()) : null);
        } catch (e) {
          return null;
        }
      };
      ['origin', 'protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash'].forEach(function (part) {
        try {
          var d = Object.getOwnPropertyDescriptor(Ctor.prototype, part);
          if (!d || !d.configurable) return;
          Object.defineProperty(Ctor.prototype, part, {
            configurable: true,
            enumerable: d.enumerable,
            get: function () {
              var u = getDecodedUrl(this);
              if (u && part in u) return u[part];
              return d.get ? d.get.call(this) : '';
            },
            set: d.set,
          });
        } catch (e) {}
      });
      try {
        Ctor.prototype.toString = function () {
          var u = getDecodedUrl(this);
          return u ? u.href : (hrefDesc && hrefDesc.get ? hrefDesc.get.call(this) : '');
        };
      } catch (e) {}
    });

    var origGetAttr = g.Element && g.Element.prototype ? g.Element.prototype.getAttribute : null;
    var origSetAttr = g.Element && g.Element.prototype ? g.Element.prototype.setAttribute : null;
    if (g.Element && g.Element.prototype && origSetAttr) {
      g.Element.prototype.setAttribute = function (name, value) {
        try {
          var ln = String(name || '').toLowerCase();
          if (ln === 'src' || ln === 'href' || ln === 'action' || ln === 'formaction' || ln === 'poster' || ln === 'data') {
            value = rewriteTargetUrl(value);
          }
        } catch (e) {}
        return origSetAttr.call(this, name, value);
      };
    }
    if (g.Element && g.Element.prototype && origGetAttr) {
      g.Element.prototype.getAttribute = function (name) {
        var rawVal = origGetAttr.call(this, name);
        try {
          var ln = String(name || '').toLowerCase();
          if (
            rawVal &&
            (ln === 'href' || ln === 'action' || ln === 'formaction') &&
            (this.tagName === 'A' || this.tagName === 'AREA' || this.tagName === 'FORM' || this.tagName === 'LINK')
          ) {
            var dec = decodeIfProxied(rawVal);
            if (dec) {
              var u = new URL(dec);
              if (u.origin === getTargetUrl().origin) {
                return u.pathname + u.search + u.hash;
              }
              return u.href;
            }
          }
        } catch (e) {}
        return rawVal;
      };
    }

    // Rewrite dynamic HTML injected via document.write / innerHTML / insertAdjacentHTML
    function rewriteDynamicHtml(html) {
      if (typeof html !== 'string' || !/(?:src|href|action|formaction|poster)\s*=/i.test(html)) {
        return html;
      }
      return html.replace(
        /(<(?:script|img|iframe|source|video|audio|track|embed|link|a|area|form|base)\b[^>]*?\s(?:src|href|action|formaction|poster)\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi,
        function (_m, pre, dq, sq) {
          var val = dq !== undefined ? dq : sq;
          var q = dq !== undefined ? '"' : "'";
          return pre + q + rewriteTargetUrl(val) + q;
        }
      );
    }

    try {
      if (typeof g.document.write === 'function') {
        var origDocWrite = g.document.write.bind(g.document);
        g.document.write = function () {
          var args = Array.prototype.slice.call(arguments).map(rewriteDynamicHtml);
          return origDocWrite.apply(g.document, args);
        };
      }
      if (typeof g.document.writeln === 'function') {
        var origDocWriteln = g.document.writeln.bind(g.document);
        g.document.writeln = function () {
          var args = Array.prototype.slice.call(arguments).map(rewriteDynamicHtml);
          return origDocWriteln.apply(g.document, args);
        };
      }
    } catch (e) {}

    try {
      var innerHtmlDesc = Object.getOwnPropertyDescriptor(g.Element.prototype, 'innerHTML');
      if (innerHtmlDesc && innerHtmlDesc.configurable && typeof innerHtmlDesc.set === 'function') {
        Object.defineProperty(g.Element.prototype, 'innerHTML', {
          configurable: true,
          enumerable: innerHtmlDesc.enumerable,
          get: innerHtmlDesc.get,
          set: function (val) {
            return innerHtmlDesc.set.call(this, rewriteDynamicHtml(val));
          },
        });
      }
      if (typeof g.Element.prototype.insertAdjacentHTML === 'function') {
        var origInsertAdjacent = g.Element.prototype.insertAdjacentHTML;
        g.Element.prototype.insertAdjacentHTML = function (pos, html) {
          return origInsertAdjacent.call(this, pos, rewriteDynamicHtml(html));
        };
      }
    } catch (e) {}

    // document.cookie, document.domain, document.URL, document.documentURI, document.baseURI, document.referrer virtualization
    try {
      Object.defineProperty(g.document, 'cookie', {
        configurable: true,
        get: function () { return serializeCookiesForCurrentHost(); },
        set: function (val) { setClientCookie(String(val)); },
      });
    } catch (e) {}
    try {
      Object.defineProperty(g.document, 'domain', {
        configurable: true,
        get: function () { return getTargetUrl().hostname; },
        set: function () {},
      });
    } catch (e) {}
    ['URL', 'documentURI', 'baseURI'].forEach(function (docProp) {
      try {
        Object.defineProperty(g.document, docProp, {
          configurable: true,
          get: function () { return getTargetUrl().href; },
        });
      } catch (e) {}
    });

    // History pushState/replaceState + SETHJET_NAV bridge
    function notifyParentNav() {
      try {
        if (g.parent && g.parent !== g) {
          g.parent.postMessage(
            {
              type: 'SETHJET_NAV',
              url: currentTargetHref,
              title: g.document ? g.document.title : '',
            },
            '*'
          );
        }
      } catch (e) {}
    }

    if (g.history) {
      ['pushState', 'replaceState'].forEach(function (fnName) {
        var origFn = g.history[fnName];
        if (typeof origFn !== 'function') return;
        g.history[fnName] = function (state, title, url) {
          if (url != null) {
            var sUrl = String(url);
            var dec = decodeIfProxied(sUrl);
            if (dec) {
              currentTargetHref = dec;
            } else {
              try {
                var nextAbs = new URL(sUrl, getTargetUrl()).href;
                currentTargetHref = nextAbs;
                url = appOrigin + activePrefix + encodeURIComponent(nextAbs);
              } catch (e) {}
            }
          }
          var res = origFn.call(this, state, title, url);
          notifyParentNav();
          return res;
        };
      });
    }

    var origWinOpen = g.open;
    if (typeof origWinOpen === 'function') {
      g.open = function (url, target, features) {
        return origWinOpen.call(this, url ? rewriteTargetUrl(String(url)) : url, target, features);
      };
    }

    // Intercept escaped anchor clicks & GET forms in bubble phase so SPAs can handle preventDefault() cleanly
    g.addEventListener(
      'click',
      function (ev) {
        try {
          if (ev.defaultPrevented) return;
          var el = ev.target;
          while (el && el.tagName !== 'A') el = el.parentElement;
          if (!el) return;
          var rawHref = origGetAttr ? origGetAttr.call(el, 'href') : el.getAttribute('href');
          if (!rawHref) return;
          var lh = rawHref.trim().toLowerCase();
          if (lh.charAt(0) === '#' || lh.startsWith('javascript:') || lh.startsWith('mailto:') || lh.startsWith('tel:')) {
            return;
          }
          if (rawHref.indexOf(activePrefix) === -1 && origSetAttr) {
            var rw = rewriteTargetUrl(rawHref);
            if (rw && rw !== rawHref) origSetAttr.call(el, 'href', rw);
          }
        } catch (e) {}
      },
      false
    );

    function handleProxiedFormSubmit(form, ev) {
      var method = String((origGetAttr ? origGetAttr.call(form, 'method') : form.getAttribute('method')) || 'GET').toUpperCase();
      var rawAct = (origGetAttr ? origGetAttr.call(form, 'action') : form.getAttribute('action')) || currentTargetHref;
      var decAct = decodeIfProxied(rawAct) || rawAct;
      var actUrl = new URL(decAct, getTargetUrl());
      if (method === 'GET') {
        if (ev) ev.preventDefault();
        var fd = new g.FormData(form);
        fd.forEach(function (val, key) {
          if (typeof val === 'string') actUrl.searchParams.set(key, val);
        });
        if (cfg.enforceSafeSearchOff) cfg.enforceSafeSearchOff(actUrl);
        g.location.href = appOrigin + activePrefix + encodeURIComponent(actUrl.href);
        return true;
      } else if (origSetAttr) {
        origSetAttr.call(form, 'action', appOrigin + activePrefix + encodeURIComponent(actUrl.href));
      }
      return false;
    }

    g.addEventListener(
      'submit',
      function (ev) {
        try {
          if (ev.defaultPrevented) return;
          var form = ev.target;
          if (!form || form.tagName !== 'FORM') return;
          handleProxiedFormSubmit(form, ev);
        } catch (e) {}
      },
      false
    );

    if (g.HTMLFormElement && g.HTMLFormElement.prototype && typeof g.HTMLFormElement.prototype.submit === 'function') {
      var origFormSubmit = g.HTMLFormElement.prototype.submit;
      g.HTMLFormElement.prototype.submit = function () {
        try {
          if (handleProxiedFormSubmit(this, null)) return;
        } catch (e) {}
        return origFormSubmit.call(this);
      };
    }

    g.addEventListener('DOMContentLoaded', notifyParentNav, { once: true });
    g.addEventListener('load', notifyParentNav, { once: true });
    g.addEventListener('popstate', function () {
      try {
        var dec = decodeIfProxied(g.location ? g.location.href : '');
        if (dec) currentTargetHref = dec;
      } catch (e) {}
      notifyParentNav();
    });
    g.addEventListener('hashchange', function () {
      try {
        var dec = decodeIfProxied(g.location ? g.location.href : '');
        if (dec) currentTargetHref = dec;
      } catch (e) {}
      notifyParentNav();
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
