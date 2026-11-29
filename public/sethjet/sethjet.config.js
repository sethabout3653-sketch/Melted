// SethJet Proxy Configuration & Bot-Bypass Browser Profile (100% Custom SethJet Engine)
(function (g) {
  var SETHJET_PREFIX = '/sethjet/';
  var SETHJET_HTTP_PREFIX = '/sethjet-http/';

  function normalizeProtocol(raw) {
    return String(raw || '')
      .trim()
      .replace(/^https:\/+([^/])/i, 'https://$1')
      .replace(/^http:\/+([^/])/i, 'http://$1');
  }

  function enforceSafeSearchOff(u) {
    try {
      var h = u.hostname.toLowerCase();
      if (h === 'google.com' || h.endsWith('.google.com')) {
        if (u.pathname === '/search' || u.searchParams.has('q')) {
          u.searchParams.set('safe', 'off');
        }
      } else if (h === 'duckduckgo.com' || h.endsWith('.duckduckgo.com')) {
        if (u.searchParams.has('q') || u.pathname === '/') {
          u.searchParams.set('kp', '-2');
        }
      } else if (h === 'bing.com' || h.endsWith('.bing.com')) {
        if (u.pathname.startsWith('/search')) {
          u.searchParams.set('adlt', 'off');
        }
      }
    } catch (e) {}
    return u;
  }

  function encodeUrl(rawUrl, prefix) {
    var pfx = prefix || SETHJET_PREFIX;
    var clean = normalizeProtocol(rawUrl);
    if (!/^https?:\/\//i.test(clean)) {
      clean = clean.startsWith('//') ? 'https:' + clean : 'https://' + clean;
    }
    try {
      clean = enforceSafeSearchOff(new URL(clean)).href;
    } catch (e) {}
    return pfx + encodeURIComponent(clean);
  }

  function decodeUrl(rawOrPath) {
    var s = String(rawOrPath || '');
    var prefixes = [SETHJET_HTTP_PREFIX, SETHJET_PREFIX];
    for (var i = 0; i < prefixes.length; i++) {
      var pfx = prefixes[i];
      var idx = s.indexOf(pfx);
      if (idx !== -1) {
        var rest = s.slice(idx + pfx.length);
        var qIdx = rest.indexOf('?');
        var extraQuery = '';
        if (qIdx !== -1) {
          extraQuery = rest.slice(qIdx + 1);
          rest = rest.slice(0, qIdx);
        }
        var hIdx = rest.indexOf('#');
        if (hIdx !== -1) rest = rest.slice(0, hIdx);
        try {
          rest = decodeURIComponent(rest);
        } catch (e) {}
        rest = normalizeProtocol(rest);
        if (/^https?:\/\//i.test(rest)) {
          if (extraQuery) {
            try {
              var u = new URL(rest);
              var ep = new URLSearchParams(extraQuery);
              ep.forEach(function (v, k) {
                if (k !== '__sj_boot' && k !== '__sj_mode') u.searchParams.set(k, v);
              });
              return u.href;
            } catch (e) {}
          }
          return rest;
        }
      }
    }
    return '';
  }

  g.__SETHJET_CONFIG__ = {
    prefix: SETHJET_PREFIX,
    httpPrefix: SETHJET_HTTP_PREFIX,
    normalizeProtocol: normalizeProtocol,
    enforceSafeSearchOff: enforceSafeSearchOff,
    encodeUrl: encodeUrl,
    decodeUrl: decodeUrl,
    browserProfile: {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
      secChUa: '"Chromium";v="134", "Not:A-Brand";v="24", "Google Chrome";v="134"',
      secChUaPlatform: '"Windows"',
      secChUaMobile: '?0',
      acceptLanguage: 'en-US,en;q=0.9',
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
