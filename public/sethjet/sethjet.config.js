// SethJet Proxy Configuration & Bot-Bypass Browser Profile (100% Pure SethJet Engine)
(function (g) {
  var SETHJET_PREFIX = '/sethjet/';
  var SETHJET_HTTP_PREFIX = '/sethjet-http/';
  var ALL_PREFIXES = [SETHJET_HTTP_PREFIX, SETHJET_PREFIX];

  function normalizeProtocol(raw) {
    return String(raw || '')
      .trim()
      .replace(/^https:\/+([^/])/i, 'https://$1')
      .replace(/^http:\/+([^/])/i, 'http://$1');
  }

  function enforceSafeSearchOff(u) {
    try {
      var h = u.hostname.toLowerCase();
      if (h === 'google.com' || h === 'www.google.com' || /^(www\.|images\.|m\.)?google\.(com\.[a-z]{2}|co\.[a-z]{2}|[a-z]{2,3})$/.test(h)) {
        if (u.pathname === '/search' || u.pathname === '/' || u.pathname === '/webhp' || u.searchParams.has('q')) {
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
    for (var i = 0; i < ALL_PREFIXES.length; i++) {
      var pfx = ALL_PREFIXES[i];
      var idx = s.indexOf(pfx);
      if (idx !== -1) {
        var rest = s.slice(idx + pfx.length);
        var hIdx = rest.indexOf('#');
        if (hIdx !== -1) rest = rest.slice(0, hIdx);

        var qIdx = rest.indexOf('?');
        var extraQuery = '';
        if (qIdx !== -1) {
          extraQuery = rest.slice(qIdx + 1);
          rest = rest.slice(0, qIdx);
        }
        try {
          rest = decodeURIComponent(rest);
        } catch (e) {}
        rest = normalizeProtocol(rest);
        if (!/^https?:\/\//i.test(rest)) {
          if (rest.startsWith('//')) rest = 'https:' + rest;
          else if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$|:|\?)/i.test(rest)) rest = 'https://' + rest;
        }
        if (/^https?:\/\//i.test(rest)) {
          if (extraQuery) {
            var kept = extraQuery
              .split('&')
              .filter(function (pair) { return pair && !/^__sj_(?:boot|mode)=/i.test(pair); })
              .join('&');
            if (kept) {
              rest += (rest.indexOf('?') !== -1 ? '&' : '?') + kept;
            }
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
    allPrefixes: ALL_PREFIXES,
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
