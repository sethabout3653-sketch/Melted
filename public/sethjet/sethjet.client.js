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

  // Cookie jar synced with SW & server fallback
  var cookieMap = new Map();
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
  loadCookieDump(meta.cookies);

  var cookieChannel = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      cookieChannel = new BroadcastChannel('sethjet-cookies');
      cookieChannel.addEventListener('message', function (ev) {
        if (ev && ev.data && ev.data.type === 'COOKIE_SYNC' && typeof ev.data.dump === 'string') {
          loadCookieDump(ev.data.dump);
        }
      });
    }
  } catch (e) {}

  function serializeCookiesForCurrentHost() {
    var u = getTargetUrl();
    var host = u.hostname.toLowerCase();
    var pathname = u.pathname || '/';
    var now = Date.now();
    var out = [];
    cookieMap.forEach(function (c, key) {
      if (c.expiresAt && c.expiresAt <= now) {
        cookieMap.delete(key);
        return;
      }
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
    var expiresAt = 0;
    for (var i = 1; i < parts.length; i++) {
      var p = parts[i];
      var aEq = p.indexOf('=');
      var aKey = (aEq !== -1 ? p.slice(0, aEq) : p).trim().toLowerCase();
      var aVal = aEq !== -1 ? p.slice(aEq + 1).trim() : '';
      if (aKey === 'domain' && aVal) domain = aVal.replace(/^\./, '').toLowerCase();
      else if (aKey === 'path' && aVal) cPath = aVal;
      else if (aKey === 'max-age' && aVal) {
        var secs = Number(aVal);
        if (isFinite(secs)) expiresAt = Date.now() + secs * 1000;
      } else if (aKey === 'expires' && aVal && !expiresAt) {
        var ts = Date.parse(aVal);
        if (isFinite(ts)) expiresAt = ts;
      }
    }
    var key = domain + '|' + cPath + '|' + name;
    if (expiresAt && expiresAt <= Date.now()) {
      cookieMap.delete(key);
    } else {
      cookieMap.set(key, { name: name, value: value, domain: domain, path: cPath, expiresAt: expiresAt || undefined });
    }
    var dumpObj = {};
    cookieMap.forEach(function (val, k) { dumpObj[k] = val; });
    var dumpStr = JSON.stringify(dumpObj);
    if (cookieChannel) {
      try { cookieChannel.postMessage({ type: 'COOKIE_SET', dump: dumpStr }); } catch (e) {}
    }
    if (activePrefix === '/sethjet-http/') {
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
  }

  function navigateToUpstream(nextRaw) {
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
      // Cross-origin frame above us (e.g., AI Studio container)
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
        if (prop === 'URL' || prop === 'documentURI') return getTargetUrl().href;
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
          // Inside SethJet sandbox, translate upstream origin strings cleanly so postMessage never throws SecurityError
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

  // Hook network APIs
  var origFetchRef = typeof g.fetch === 'function' ? g.fetch.bind(g) : null;
  if (origFetchRef) {
    g.fetch = function (input, init) {
      try {
        if (typeof input === 'string') {
          input = rewriteTargetUrl(input);
        } else if (input instanceof URL) {
          input = rewriteTargetUrl(input.href);
        } else if (input && typeof input === 'object' && typeof input.url === 'string') {
          var rw = rewriteTargetUrl(input.url);
          if (rw !== input.url && typeof g.Request === 'function') {
            input = new g.Request(rw, input);
          }
        }
      } catch (e) {}
      return origFetchRef(input, init);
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
      // Prevent proxied SPAs (like YouTube) from registering their own SW over FrostHub's SethJet SW
      if (g.navigator && g.navigator.serviceWorker && typeof g.navigator.serviceWorker.register === 'function') {
        g.navigator.serviceWorker.register = function () {
          return Promise.resolve({ active: null, installing: null, waiting: null, scope: '/', update: function () { return Promise.resolve(); }, unregister: function () { return Promise.resolve(false); } });
        };
      }
    } catch (e) {}

    // 2. DOM attribute & property interception
    function wrapAttrProp(Ctor, prop) {
      try {
        if (!Ctor || !Ctor.prototype) return;
        var desc = Object.getOwnPropertyDescriptor(Ctor.prototype, prop);
        if (!desc || !desc.configurable || typeof desc.set !== 'function') return;
        Object.defineProperty(Ctor.prototype, prop, {
          configurable: true,
          enumerable: desc.enumerable,
          get: desc.get,
          set: function (val) {
            return desc.set.call(this, rewriteTargetUrl(val));
          },
        });
      } catch (e) {}
    }

    wrapAttrProp(g.HTMLMediaElement, 'src');
    wrapAttrProp(g.HTMLSourceElement, 'src');
    wrapAttrProp(g.HTMLImageElement, 'src');
    wrapAttrProp(g.HTMLScriptElement, 'src');
    wrapAttrProp(g.HTMLIFrameElement, 'src');
    wrapAttrProp(g.HTMLLinkElement, 'href');
    wrapAttrProp(g.HTMLAnchorElement, 'href');
    wrapAttrProp(g.HTMLFormElement, 'action');

    if (g.Element && g.Element.prototype) {
      var origSetAttr = g.Element.prototype.setAttribute;
      g.Element.prototype.setAttribute = function (name, value) {
        try {
          var ln = String(name || '').toLowerCase();
          if (ln === 'src' || ln === 'href' || ln === 'action' || ln === 'poster' || ln === 'data') {
            value = rewriteTargetUrl(value);
          }
        } catch (e) {}
        return origSetAttr.call(this, name, value);
      };
    }

    // document.cookie & document.domain virtualization
    try {
      Object.defineProperty(g.document, 'cookie', {
        configurable: true,
        get: function () { return serializeCookiesForCurrentHost(); },
        set: function (val) { setClientCookie(String(val)); },
      });
    } catch (e) {}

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

    // Intercept escaped anchor clicks & GET forms
    g.addEventListener(
      'click',
      function (ev) {
        try {
          var el = ev.target;
          while (el && el.tagName !== 'A') el = el.parentElement;
          if (!el) return;
          var rawHref = el.getAttribute('href');
          if (!rawHref) return;
          var lh = rawHref.trim().toLowerCase();
          if (lh.charAt(0) === '#' || lh.startsWith('javascript:') || lh.startsWith('mailto:') || lh.startsWith('tel:')) {
            return;
          }
          if (rawHref.indexOf(activePrefix) === -1) {
            var rw = rewriteTargetUrl(rawHref);
            if (rw && rw !== rawHref) el.setAttribute('href', rw);
          }
        } catch (e) {}
      },
      true
    );

    g.addEventListener(
      'submit',
      function (ev) {
        try {
          var form = ev.target;
          if (!form || form.tagName !== 'FORM') return;
          var method = String(form.getAttribute('method') || 'GET').toUpperCase();
          var rawAct = form.getAttribute('action') || currentTargetHref;
          var decAct = decodeIfProxied(rawAct) || rawAct;
          var actUrl = new URL(decAct, getTargetUrl());
          if (method === 'GET') {
            ev.preventDefault();
            var fd = new g.FormData(form);
            fd.forEach(function (val, key) {
              if (typeof val === 'string') actUrl.searchParams.set(key, val);
            });
            if (cfg.enforceSafeSearchOff) cfg.enforceSafeSearchOff(actUrl);
            g.location.href = appOrigin + activePrefix + encodeURIComponent(actUrl.href);
          } else {
            form.setAttribute('action', appOrigin + activePrefix + encodeURIComponent(actUrl.href));
          }
        } catch (e) {}
      },
      true
    );

    g.addEventListener('DOMContentLoaded', notifyParentNav, { once: true });
    g.addEventListener('load', notifyParentNav, { once: true });
    g.addEventListener('popstate', notifyParentNav);
    g.addEventListener('hashchange', notifyParentNav);

    // YouTube Playback & Bot-Verification Fallback Guard (Desktop + Mobile YouTube)
    try {
      var initU = getTargetUrl();
      if (/(?:^|\.)youtube\.com$/i.test(initU.hostname)) {
        var patchedVid = '';
        var emptySrcSince = 0;
        var lastWatchVid = '';
        g.setInterval(function () {
          try {
            var cur = getTargetUrl();
            var vid = '';
            if (cur.pathname.startsWith('/watch')) {
              vid = cur.searchParams.get('v') || '';
            } else {
              var pm = cur.pathname.match(/^\/(?:shorts|live|embed)\/([a-zA-Z0-9_-]{6,20})/);
              if (pm) vid = pm[1];
            }
            if (!vid || !/^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
              emptySrcSince = 0;
              return;
            }

            if (vid !== lastWatchVid) {
              lastWatchVid = vid;
              emptySrcSince = 0;
              var staleFb = g.document.getElementById('sethjet-yt-fallback');
              if (staleFb && staleFb.parentNode) staleFb.parentNode.removeChild(staleFb);
            }

            var existingFb = g.document.getElementById('sethjet-yt-fallback');
            if (existingFb && patchedVid === vid) return;

            var pr = g.ytInitialPlayerResponse;
            var st = pr && pr.playabilityStatus && pr.playabilityStatus.status;
            var mp =
              g.document.querySelector('#movie_player') ||
              g.document.querySelector('#player-container-id') ||
              g.document.querySelector('.html5-video-player');
            var ytpErrorEl =
              g.document.querySelector('ytd-player-error-message-renderer') ||
              g.document.querySelector('ytm-player-error-renderer') ||
              g.document.querySelector('#movie_player.ytp-error') ||
              g.document.querySelector('.ytp-error-content-wrap');
            var vidEl =
              (mp && (mp.querySelector('video.html5-main-video') || mp.querySelector('video'))) ||
              g.document.querySelector('video.html5-main-video') ||
              g.document.querySelector('video');
            var vidErr = Boolean(vidEl && vidEl.error);
            if (!vidEl || vidEl.readyState < 2 || (!vidEl.currentSrc && vidEl.readyState === 0)) {
              if (!emptySrcSince) emptySrcSince = Date.now();
            } else {
              emptySrcSince = 0;
            }
            var stalledNoSrc = Boolean(emptySrcSince && Date.now() - emptySrcSince > 2500);

            var blocked =
              st === 'LOGIN_REQUIRED' ||
              st === 'UNPLAYABLE' ||
              st === 'ERROR' ||
              Boolean(ytpErrorEl) ||
              vidErr ||
              stalledNoSrc;

            if (!blocked) return;
            patchedVid = vid;
            var container =
              mp ||
              g.document.querySelector('#player-container-inner') ||
              g.document.querySelector('#player-container') ||
              g.document.querySelector('#player');
            if (!container) return;

            if (vidEl) {
              try {
                vidEl.pause();
                vidEl.muted = true;
              } catch (e) {}
            }
            var v = g.document.createElement('video');
            v.id = 'sethjet-yt-fallback';
            v.src = appOrigin + '/api/yt-stream?v=' + encodeURIComponent(vid);
            v.controls = true;
            v.autoplay = true;
            v.playsInline = true;
            v.setAttribute('playsinline', '');
            v.style.cssText = 'position:absolute;inset:0;z-index:2147483647;width:100%;height:100%;background:#000;object-fit:contain;';
            if (!container.style.position || container.style.position === 'static') {
              container.style.position = 'relative';
            }
            container.appendChild(v);
            var playP = v.play();
            if (playP && typeof playP.catch === 'function') {
              playP.catch(function () {
                try {
                  v.muted = true;
                  v.play().catch(function () {});
                } catch (e) {}
              });
            }
          } catch (e) {}
        }, 1000);
      }
    } catch (e) {}
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
