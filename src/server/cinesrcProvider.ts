import vm from 'node:vm';
import { fastFetch, type MovieStream, type ProviderTask } from './providers';

type CinesrcMirror = { id: string; name: string; rank?: number };

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BASE = 'https://cinesrc.st';

const JS_BUILTINS = new Set([
  'Object', 'Function', 'Array', 'Number', 'String', 'Boolean', 'Symbol',
  'Date', 'RegExp', 'Error', 'TypeError', 'RangeError', 'ReferenceError',
  'SyntaxError', 'URIError', 'EvalError', 'Map', 'Set', 'WeakMap', 'WeakSet',
  'Promise', 'Proxy', 'Reflect', 'Math', 'JSON', 'parseInt', 'parseFloat',
  'isNaN', 'isFinite', 'NaN', 'Infinity', 'undefined', 'eval', 'globalThis',
  'encodeURI', 'decodeURI', 'encodeURIComponent', 'decodeURIComponent',
  'escape', 'unescape', 'ArrayBuffer', 'SharedArrayBuffer', 'DataView',
  'Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array',
  'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array',
  'BigUint64Array', 'BigInt', 'WeakRef', 'FinalizationRegistry', 'Atomics',
  'TextEncoder', 'TextDecoder', 'URL', 'URLSearchParams', 'atob', 'btoa',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'queueMicrotask', 'structuredClone', 'console', 'crypto', 'performance',
  'WebAssembly', 'Blob', 'File', 'FormData', 'Headers', 'Request', 'Response',
  'AbortController', 'AbortSignal', 'Intl',
]);

const MIRROR_GRACE = 2000;
const DEADLINE = 14000;
const CONFIG_TTL = 3600_000;
const MIRROR_CACHE_TTL = 10 * 60_000;

const assetCache = new Map<string, Promise<any>>();
let siteConfig: Promise<any> | null = null;
let configExpiry = 0;
let cachedMirrors: { at: number; mirrors: CinesrcMirror[] } | null = null;
const deadMirrorIds = new Set<string>();

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function extractCookies(resp: any): string {
  return (resp.headers.getSetCookie?.() || [])
    .map((c: string) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

function mergeCookies(existing: string | undefined, fresh: string | undefined): string {
  if (!fresh) return existing || '';
  if (!existing) return fresh;
  const map = new Map<string, string>();
  for (const part of (existing + '; ' + fresh).split('; ')) {
    const eq = part.indexOf('=');
    if (eq > 0) map.set(part.slice(0, eq), part);
  }
  return [...map.values()].join('; ');
}

async function fetchWithCookies(url: string, opts: any = {}, cookies?: string) {
  const h: Record<string, string> = { 'User-Agent': UA, Referer: BASE + '/', ...(opts.headers || {}) };
  if (cookies) h.Cookie = cookies;
  return fastFetch(url.startsWith('/') ? BASE + url : url, { ...opts, headers: h });
}

function fetchAsset(path: string, cookies?: string, as: 'text' | 'arrayBuffer' = 'text') {
  const url = new URL(path, BASE).href;
  let asset = assetCache.get(url);
  if (!asset) {
    asset = fetchWithCookies(url, {}, cookies).then((r: any) => {
      if (!r.ok) throw new Error(`asset ${r.status} ${url}`);
      return r[as]();
    });
    asset.catch(() => assetCache.delete(url));
    assetCache.set(url, asset);
  }
  return asset as Promise<any>;
}

function getConfig() {
  if (!siteConfig || Date.now() > configExpiry) {
    assetCache.clear();
    configExpiry = Date.now() + CONFIG_TTL;
    siteConfig = discoverConfig();
    siteConfig.catch(() => {
      siteConfig = null;
    });
  }
  return siteConfig;
}

async function discoverConfig() {
  const resp = await fetchWithCookies(BASE + '/embed/movie/0');
  const html = await resp.text();

  const chunkUrls = [...html.matchAll(/src="(\/_next\/static\/chunks\/[^"]+)"/g)].map((m) => m[1]);

  let assetConfig: any = null;
  let streamUrlActionId: string | null = null;
  let streamPath: string | null = null;
  let serverListPath: string | null = null;

  const codes = await Promise.all(chunkUrls.map((c) => fetchAsset(c)));
  for (const code of codes) {
    const src = String(code);
    if (!assetConfig) {
      const m = src.match(/assets:\{client:"([^"]+)",worker:"([^"]+)",wasm:"([^"]+)"\}/);
      if (m) assetConfig = { client: m[1], worker: m[2], wasm: m[3] };
    }

    if (!streamUrlActionId) {
      const m = src.match(/createServerReference\)\("([a-f0-9]+)"[^)]*?"getStreamUrl"\)/);
      if (m) streamUrlActionId = m[1];
    }
    // POST stream endpoint: fetch("/api/<slug>",{method:"POST",headers:{...},body:JSON.stringify({id:...,type:...})})
    if (!streamPath) {
      const m =
        src.match(/fetch\("(\/api\/[A-Za-z0-9_-]+)"\s*,\s*\{method:"POST"[^\n]{0,200}?body:JSON\.stringify\(\{\s*id:[a-zA-Z_$][\w$]*,type:/) ||
        src.match(/fetch\("(\/api\/[A-Za-z0-9_-]+)"\s*,\s*\{method:"POST"[^\n]{0,200}?provider:[a-zA-Z_$][\w$]*\}\)/);
      if (m) streamPath = m[1];
    }
    // Encrypted server-list endpoint: fetch(`/api/<slug>?k=${...}`,{cache:"no-store",...})
    if (!serverListPath) {
      const m =
        src.match(/fetch\(`(\/api\/[A-Za-z0-9_-]+)\?k=\$\{/) ||
        src.match(/fetch\(`(\/api\/[A-Za-z0-9_-]+)\?k=/);
      if (m) serverListPath = m[1];
    }

    if (assetConfig && streamUrlActionId && streamPath && serverListPath) break;
  }

  if (!assetConfig) throw new Error('could not discover asset config');
  if (!streamPath) throw new Error('could not discover stream endpoint');
  if (!serverListPath) throw new Error('could not discover server list endpoint');

  return {
    assets: assetConfig,
    streamUrlActionId,
    streamPath,
    serverListPath,
  };
}

function b64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const norm = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64Url(u8: Uint8Array): string {
  let bin = '';
  for (const b of u8) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Fetches and ECDH/HKDF/AES-GCM-decrypts the live server list from cinesrc.
async function fetchServerListRaw(serverListPath: string, cookies?: string): Promise<CinesrcMirror[]> {
  const subtle = crypto.subtle;
  const curve: EcKeyGenParams = { name: 'ECDH', namedCurve: 'P-256' };
  const pair = await subtle.generateKey(curve, false, ['deriveBits']);
  const rawPub = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  const kParam = bytesToB64Url(rawPub);

  const resp = await fetchWithCookies(`${serverListPath}?k=${kParam}`, { cache: 'no-store' } as any, cookies);
  if (!resp.ok) throw new Error(`server list ${resp.status}`);
  const body = (await resp.text()).trim();
  const parts = body.split('.');
  if (parts.length !== 5 || parts[0] !== 's1') throw new Error('server list invalid');
  const [, pubB64, saltB64, ivB64, ctB64] = parts;

  const serverPub = await subtle.importKey('raw', b64UrlToBytes(pubB64), curve, false, []);
  const shared = await subtle.deriveBits({ name: 'ECDH', public: serverPub }, pair.privateKey, 256);
  const hkdfKey = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  const aesKey = await subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: b64UrlToBytes(saltB64),
      info: new TextEncoder().encode('cinesrc-servers|v1'),
    } as HkdfParams,
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const plain = await subtle.decrypt(
    { name: 'AES-GCM', iv: b64UrlToBytes(ivB64), additionalData: new TextEncoder().encode(`s1|${pubB64}`) },
    aesKey,
    b64UrlToBytes(ctB64)
  );
  const parsed = JSON.parse(new TextDecoder().decode(plain));
  if (!Array.isArray(parsed)) throw new Error('server list not an array');
  return parsed;
}

function encodeQuery(type: string, tmdbId: string, season?: number | string, episode?: number | string) {
  const isTV = type !== 'movie';
  const arr = [
    isTV ? 'tv' : 'movie',
    String(tmdbId),
    isTV ? String(season) : null,
    isTV ? String(episode) : null,
  ];
  const bytes = new TextEncoder().encode(JSON.stringify(arr));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function callBootstrap(encoded: string, cookies?: string) {
  const resp = await fastFetch(BASE + '/api/c/bootstrap', {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      Referer: BASE + '/',
      'x-cs-q': encoded,
      ...(cookies ? { Cookie: cookies } : {}),
    } as any,
  });
  if (!resp.ok) throw new Error('bootstrap ' + resp.status);
  const fresh = extractCookies(resp);
  const data: any = await resp.json();
  return { ...data, _cookies: mergeCookies(cookies, fresh) };
}

function parseServerAction(text: string) {
  for (const line of text.split('\n')) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    try {
      const parsed = JSON.parse(line.slice(idx + 1));
      if (typeof parsed === 'string' || Array.isArray(parsed) || (parsed && typeof parsed === 'object' && !parsed.a)) return parsed;
    } catch {}
  }
  return null;
}

async function callAction(actionId: string, args: any[], path: string, headers: any = {}, cookies?: string) {
  const h: Record<string, string> = {
    'User-Agent': UA,
    Referer: BASE + path,
    'Next-Action': actionId,
    'Content-Type': 'text/plain;charset=UTF-8',
    ...headers,
  };
  if (cookies) h.Cookie = cookies;
  const resp = await fastFetch(BASE + path, {
    method: 'POST',
    headers: h as any,
    body: JSON.stringify(args),
  });
  if (!resp.ok) throw new Error('action ' + resp.status);
  return parseServerAction(await resp.text());
}

function makeSandboxWorker(url: any, blobStore: Map<string, Blob>, _parentFetch: any, cookies?: string) {
  const messageCbs: Array<(ev: any) => void> = [];
  let onmessageFn: ((ev: any) => void) | null = null;
  let workerOnmessage: ((ev: any) => void) | null = null;

  const postToMain = (data: any) => {
    queueMicrotask(() => {
      const ev = { data };
      for (const fn of messageCbs) fn(ev);
      if (onmessageFn) onmessageFn(ev);
    });
  };

  const workerSelf: any = {
    postMessage: postToMain,
    addEventListener(type: string, fn: (ev: any) => void) {
      if (type === 'message') workerOnmessage = fn;
    },
    onmessage: null,
    importScripts() {},
    location: { origin: BASE, href: BASE + '/' },
    crypto: globalThis.crypto,
    WebAssembly: globalThis.WebAssembly,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
  };

  const workerFetch = (...args: any[]) => {
    let u = typeof args[0] === 'string' ? args[0] : args[0]?.url || String(args[0]);
    if (u.startsWith('/')) u = BASE + u;
    const opts = typeof args[1] === 'object' ? { ...args[1] } : {};
    const h = new Headers(opts.headers);
    if (!h.has('User-Agent')) h.set('User-Agent', UA);
    if (cookies && !h.has('Cookie')) h.set('Cookie', cookies);
    if (new URL(u).pathname.endsWith('.wasm')) {
      return fetchAsset(u, cookies, 'arrayBuffer').then(
        (bytes: ArrayBuffer) => new Response(bytes, { headers: { 'Content-Type': 'application/wasm' } }),
      );
    }
    return fastFetch(u, { ...opts, headers: h });
  };

  let codePromise: Promise<string>;
  const scriptUrl = typeof url === 'string' ? (url.startsWith('/') ? BASE + url : url) : url instanceof URL ? url.href : String(url);

  if (scriptUrl.startsWith('blob:') && blobStore?.has(scriptUrl)) {
    codePromise = (blobStore.get(scriptUrl) as any).text();
  } else if (scriptUrl.startsWith('blob:')) {
    codePromise = Promise.reject(new Error('blob URL not in store'));
  } else {
    codePromise = fetchAsset(scriptUrl, cookies);
  }

  const readyPromise = codePromise
    .then(async (code) => {
      const { Window } = await import('happy-dom');
      const workerWin: any = new Window({ url: BASE + '/' });
      const workerCtx: any = {};
      for (const key of Object.getOwnPropertyNames(globalThis)) {
        try { workerCtx[key] = (globalThis as any)[key]; } catch {}
      }
      for (const key of Object.getOwnPropertyNames(workerWin)) {
        if (!JS_BUILTINS.has(key)) {
          try { workerCtx[key] = workerWin[key]; } catch {}
        }
      }

      Object.assign(workerCtx, {
        postMessage: postToMain,
        addEventListener: workerSelf.addEventListener.bind(workerSelf),
        onmessage: null,
        importScripts() {},
        fetch: workerFetch,
        location: workerSelf.location,
        navigator: {
          userAgent: UA, language: 'en-US', languages: ['en-US'],
          platform: 'Win32', hardwareConcurrency: 8, onLine: true,
        },
      });
      workerCtx.self = workerCtx;
      workerCtx.window = workerCtx;
      workerCtx.globalThis = workerCtx;
      const wCtx = vm.createContext(workerCtx);
      vm.runInContext(code, wCtx, { timeout: 30000 });
      if (typeof workerCtx.onmessage === 'function') {
        workerOnmessage = (ev: any) => workerCtx.onmessage(ev);
      }
      try { workerWin.close(); } catch {}
      return wCtx;
    })
    .catch((e) => {
      console.error('[cinesrc worker]', e?.message || e);
    });

  return {
    postMessage(data: any) {
      void readyPromise.then(() => {
        const ev = { data };
        if (workerOnmessage) workerOnmessage(ev);
        if (workerSelf.onmessage) workerSelf.onmessage(ev);
      });
    },
    addEventListener(type: string, fn: (ev: any) => void) {
      if (type === 'message') messageCbs.push(fn);
    },
    terminate() {},
    set onmessage(fn: ((ev: any) => void) | null) { onmessageFn = fn; },
    get onmessage() { return onmessageFn; },
  };
}

function buildContext(embedPath: string, searchStr: string, encoded: string, rToken: string, pToken: string, cookies?: string) {
  const loadedScripts = new Map<string, any>();
  const fullUrl = BASE + embedPath + searchStr;

  const win: any = null; // lazy
  let vmCtx: any;
  const runCode = (code: string) => vm.runInContext(code, vmCtx, { timeout: 30000 });

  const blobStore = new Map<string, Blob>();
  const patchedFetch = (...args: any[]) => {
    let url =
      typeof args[0] === 'string'
        ? args[0]
        : args[0] instanceof URL
          ? args[0].href
          : args[0]?.url || String(args[0]);
    const opts = typeof args[1] === 'object' ? { ...args[1] } : {};

    if (url.startsWith('/')) url = BASE + url;

    const parsed = new URL(url);
    if (parsed.origin === BASE && (parsed.pathname === '/api/c/issue' || parsed.pathname === '/api/c/stage2/issue')) {
      const h = new Headers(opts.headers);
      h.set('x-cs-r', rToken);
      h.set('x-cs-q', encoded);
      if (parsed.pathname === '/api/c/issue') h.set('x-cs-p', pToken);
      h.set('User-Agent', UA);
      h.set('Referer', fullUrl);
      if (cookies) h.set('Cookie', cookies);
      return fastFetch(url, { ...opts, headers: h });
    }

    const h = new Headers(opts.headers);
    if (!h.has('User-Agent')) h.set('User-Agent', UA);
    if (!h.has('Referer')) h.set('Referer', BASE + '/');
    if (cookies && !h.has('Cookie')) h.set('Cookie', cookies);
    return fastFetch(url, { ...opts, headers: h });
  };

  function makeCanvasMock() {
    const mock: any = {
      tagName: 'CANVAS', width: 300, height: 150, style: {},
      getContext() {
        return {
          fillStyle: '', strokeStyle: '', font: '10px sans-serif',
          textAlign: 'start', textBaseline: 'alphabetic',
          globalAlpha: 1, globalCompositeOperation: 'source-over',
          fillRect() {}, clearRect() {}, strokeRect() {},
          fillText() {}, strokeText() {},
          measureText() { return { width: 0 }; },
          beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
          arc() {}, arcTo() {}, bezierCurveTo() {}, quadraticCurveTo() {}, rect() {},
          fill() {}, stroke() {}, clip() {},
          save() {}, restore() {},
          translate() {}, rotate() {}, scale() {}, transform() {}, setTransform() {},
          drawImage() {},
          createLinearGradient() { return { addColorStop() {} }; },
          createRadialGradient() { return { addColorStop() {} }; },
          getImageData() { return { data: new Uint8ClampedArray(300 * 150 * 4) }; },
          putImageData() {},
          canvas: mock,
        };
      },
      toDataURL() { return 'data:image/png;base64,iVBORw0KGgo='; },
      toBlob(cb: any) { cb?.(new Blob()); },
    };
    return mock;
  }

  function handleAppendChild(child: any) {
    if (child?.tagName === 'SCRIPT' || child?.tagName === 'script') {
      const src = child.src || child.dataset?.src;
      if (src) {
        loadedScripts.set(src, child);
        const url = src.startsWith('/') ? BASE + src : src;
        fetchAsset(url, cookies)
          .then((code: string) => {
            try { runCode(code); } catch (e: any) {
              console.error('[cinesrc eval]', src, e?.message || e);
            }
            if (child.onload) child.onload();
            try { child.dispatchEvent?.(new Event('load')); } catch {}
          })
          .catch((e: any) => {
            console.error('[cinesrc fetch]', src, e?.message || e);
            if (child.onerror) child.onerror(e);
          });
      } else if (child.textContent) {
        try { runCode(child.textContent); } catch {}
      }
      return child;
    }
    return child;
  }

  return (async () => {
    const { Window } = await import('happy-dom');
    const w: any = new Window({ url: fullUrl });

    const ctx: any = {};
    for (const key of Object.getOwnPropertyNames(globalThis)) {
      try { ctx[key] = (globalThis as any)[key]; } catch {}
    }
    for (const key of Object.getOwnPropertyNames(w)) {
      if (!JS_BUILTINS.has(key)) {
        try { ctx[key] = w[key]; } catch {}
      }
    }

    ctx.window = ctx;
    ctx.self = ctx;
    ctx.globalThis = ctx;
    ctx.fetch = patchedFetch;
    ctx.navigator = {
      userAgent: UA, language: 'en-US', languages: ['en-US'],
      platform: 'Win32', vendor: 'Google Inc.', appVersion: UA.slice(8),
      cookieEnabled: true, onLine: true, hardwareConcurrency: 8,
      maxTouchPoints: 0, doNotTrack: null,
      plugins: { length: 5, item: () => null, namedItem: () => null, refresh: () => {} },
      mimeTypes: { length: 4, item: () => null, namedItem: () => null },
      connection: { effectiveType: '4g', rtt: 50, downlink: 10, saveData: false },
      getBattery: () => Promise.resolve({ charging: true, chargingTime: 0, dischargingTime: Infinity, level: 1 }),
      sendBeacon: () => true,
      mediaDevices: { enumerateDevices: () => Promise.resolve([]) },
      storage: { estimate: () => Promise.resolve({ quota: 1e10, usage: 0 }) },
      permissions: { query: () => Promise.resolve({ state: 'prompt' }) },
      clipboard: { readText: () => Promise.resolve(''), writeText: () => Promise.resolve() },
    };
    ctx.screen = {
      width: 1920, height: 1080, availWidth: 1920, availHeight: 1040,
      colorDepth: 24, pixelDepth: 24,
      orientation: { type: 'landscape-primary', angle: 0 },
    };
    ctx.devicePixelRatio = 1;
    ctx.innerWidth = 1920;
    ctx.innerHeight = 1080;
    ctx.outerWidth = 1920;
    ctx.outerHeight = 1080;

    ctx.URL = { ...URL };
    ctx.URL.createObjectURL = (blob: Blob) => {
      const id = 'blob:cinesrc/' + Math.random().toString(36).slice(2);
      blobStore.set(id, blob);
      return id;
    };
    ctx.URL.revokeObjectURL = (url: string) => blobStore.delete(url);
    ctx.Worker = function WorkerShim(this: any, url: any) { return makeSandboxWorker(url, blobStore, patchedFetch, cookies); };

    if (ctx.document) {
      const doc = ctx.document;
      const origCE = doc.createElement?.bind(doc);
      const origQS = doc.querySelector?.bind(doc);
      const origQSA = doc.querySelectorAll?.bind(doc);

      ctx.document = new Proxy(doc, {
        get(target: any, prop: string) {
          if (prop === 'createElement') {
            return (tag: string, ...rest: any[]) => {
              if (tag === 'canvas') return makeCanvasMock();
              return origCE(tag, ...rest);
            };
          }
          if (prop === 'head' || prop === 'body') {
            const el = target[prop];
            return new Proxy(el, {
              get(t: any, p: string) {
                if (p === 'appendChild') return handleAppendChild;
                const v = t[p];
                return typeof v === 'function' ? v.bind(t) : v;
              },
            });
          }
          if (prop === 'querySelector') {
            return (sel: string) => {
              const m = sel.match(/script\[data-src(?:\^)?="([^"]+)"\]/);
              if (m) {
                for (const [k, v] of loadedScripts) if (k.startsWith(m[1])) return v;
              }
              return origQS(sel);
            };
          }
          if (prop === 'querySelectorAll') {
            return (sel: string) => {
              const m = sel.match(/script\[data-src\^="([^"]+)"\]/);
              if (m) {
                const out: any[] = [];
                for (const [k, v] of loadedScripts) if (k.startsWith(m[1])) out.push(v);
                if (out.length) return out;
              }
              return origQSA(sel);
            };
          }
          const val = target[prop];
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });
    }

    vmCtx = vm.createContext(ctx);
    return { vmCtx, runCode, win: w };
  })();
}

async function solveChallenge(config: any, encoded: string, rToken: string, pToken: string, embedPath: string, searchStr: string, cookies?: string) {
  const { vmCtx, runCode, win } = await buildContext(embedPath, searchStr, encoded, rToken, pToken, cookies);

  const [donutCode, clientCode] = await Promise.all([
    fetchAsset('/donut.js', cookies),
    fetchAsset(config.assets.client, cookies),
  ]);

  runCode(donutCode);

  runCode(`
    window.__csApi = null;
    window.addEventListener("_cs", function(ev) {
      window.__csApi = window[ev.detail] || ev.detail;
    });
  `);

  runCode(clientCode);

  const giveUp = Date.now() + 5000;
  while (!(vmCtx.__csApi?.gc && vmCtx.__ss2_challenge?.gc)) {
    if (Date.now() > giveUp) throw new Error('challenge API not captured');
    await sleep(20);
  }
  const challengeApi = vmCtx.__csApi;
  const ss2 = vmCtx.__ss2_challenge;

  const [tok1, tok2] = await Promise.all([challengeApi.gc(), ss2.gc()]);

  try { win.close(); } catch {}

  return {
    token: tok1 + '::c2::' + tok2 + '::c3::' + rToken,
    decrypt: challengeApi.dr?.bind(challengeApi),
  };
}

// Automatically fetch CineSrc's live server list. English mirrors are
// preferred; mirrors that fail get deleted from the cached list so later
// movies never waste time on them.
async function getMirrors(config: any, cookies?: string, forceRefresh = false): Promise<CinesrcMirror[]> {
  const now = Date.now();
  if (!forceRefresh && cachedMirrors && now - cachedMirrors.at < MIRROR_CACHE_TTL) {
    const alive = cachedMirrors.mirrors.filter((m) => !deadMirrorIds.has(m.id));
    if (alive.length) return alive;
    // Everything got deleted as dead — drop the list so we re-fetch fresh servers.
  }

  const isEnglish = (p: any) => {
    const flags = Array.isArray(p.flags) ? p.flags.map((f: any) => String(f).toLowerCase()) : [];
    return flags.length === 0 || flags.includes('us') || flags.includes('en');
  };

  let all: CinesrcMirror[] = [];
  try {
    const raw = await fetchServerListRaw(config.serverListPath, cookies);
    const candidates = raw.filter((p: any) => p?.id && (p.rank == null || Number(p.rank) >= 0));
    const english = candidates.filter(isEnglish);
    all = (english.length ? english : candidates).sort(
      (a, b) => (Number(b.rank) || 0) - (Number(a.rank) || 0)
    );
  } catch (e) {
    if (!cachedMirrors) throw e;
    return cachedMirrors.mirrors.filter((m) => !deadMirrorIds.has(m.id));
  }

  // Delete known-dead servers from the fresh list too.
  const live = all.filter((m) => !deadMirrorIds.has(m.id));
  const effective = live.length ? live : all;
  if (live.length) deadMirrorIds.clear();
  cachedMirrors = { at: now, mirrors: effective };
  return effective;
}

export async function cinesrcExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const started = Date.now();
    const isTV = type !== 'movie';
    const encoded = encodeQuery(type, tmdbId, season, episode);
    const embedPath = isTV ? `/embed/tv/${tmdbId}` : `/embed/movie/${tmdbId}`;
    const searchStr = isTV ? `?s=${season}&e=${episode}` : '';
    const fullPath = embedPath + searchStr;

    const [config, boot] = await Promise.all([getConfig(), callBootstrap(encoded)]);
    for (const path of ['/donut.js', config.assets.client, config.assets.worker]) {
      fetchAsset(path).catch(() => {});
    }
    fetchAsset(config.assets.wasm, undefined, 'arrayBuffer').catch(() => {});
    const mirrors: CinesrcMirror[] = await getMirrors(config, boot._cookies);
    if (!mirrors.length) return [];

    const solveOnce = async (cookies: string | undefined, reuseBoot = false) => {
      const b = reuseBoot ? boot : await callBootstrap(encoded, cookies);
      const { token: challenge, decrypt } = await solveChallenge(
        config, encoded, b.r, b.p, embedPath, searchStr, b._cookies,
      );
      return { challenge, decrypt, cookies: b._cookies };
    };

    const fromMirror = async (prov: CinesrcMirror, i: number): Promise<MovieStream[]> => {
      const results: MovieStream[] = [];
      try {
        let data: any = null;
        // Retry once on invalid/missing challenge, exactly like the official player.
        for (let attempt = 0; attempt < 2; attempt++) {
          const { challenge, decrypt, cookies } = await solveOnce(undefined, i === 0 && attempt === 0);
          const resp = await fetchWithCookies(
            config.streamPath,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Referer: BASE + fullPath, Origin: BASE },
              body: JSON.stringify({
                id: String(tmdbId),
                type: isTV ? 'show' : 'movie',
                season: isTV ? String(season) : undefined,
                episode: isTV ? String(episode) : undefined,
                challenge,
                provider: prov.id,
              }),
            },
            cookies,
          );
          if (!resp.ok) throw new Error('stream ' + resp.status);
          const raw = await resp.text();
          if (!raw || raw.startsWith('e1:')) {
            if (attempt === 0 && /invalid_challenge|missing_challenge/.test(raw)) continue;
            break;
          }
          data = decrypt ? await decrypt(raw) : JSON.parse(raw);
          const hasUrl = Array.isArray(data?.url) ? data.url.length > 0 : Boolean(data?.url);
          if (hasUrl) break;
          if (attempt === 0 && (data?.error === 'invalid_challenge' || data?.error === 'missing_challenge')) continue;
          break;
        }

        const rawUrls = data?.url ? (Array.isArray(data.url) ? data.url : [data.url]) : [];
        if (!rawUrls.length) {
          deadMirrorIds.add(prov.id);
          return results;
        }
        const mirrorSlug = String(prov.id || `m${i + 1}`).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `m${i + 1}`;
        const mirrorLabelRaw = String(prov.name || prov.id || `Mirror ${i + 1}`).trim();
        const mirrorLabel = mirrorLabelRaw.charAt(0).toUpperCase() + mirrorLabelRaw.slice(1);
        for (const u of rawUrls) {
          let streamUrl = typeof u === 'string' ? u : u?.url;
          if (!streamUrl && u?.hash && config.streamUrlActionId) {
            const r: any = await callAction(config.streamUrlActionId, [u.hash], fullPath, {}, boot._cookies).catch(() => null);
            streamUrl = r?.url;
          }
          if (!streamUrl) continue;
          if (streamUrl.startsWith('/')) streamUrl = BASE + streamUrl;
          const hls = u?.format === 'hls' || /m3u8/i.test(streamUrl);
          const label = u?.source || u?.label || u?.quality;
          results.push({
            url: streamUrl,
            type: hls ? 'hls' : 'file',
            quality: u?.height ? `${u.height}p` : label ? String(label) : undefined,
            provider: `cinesrc-${mirrorSlug}`,
            providerName: `CineSrc ${mirrorLabel}`,
            headers: { Referer: BASE + '/', Origin: BASE },
          });
        }
        if (results.length) deadMirrorIds.delete(prov.id);
      } catch (e: any) {
        deadMirrorIds.add(prov.id);
        console.log(`[cinesrc] ${prov.id}:`, e?.message || e);
      }
      return results;
    };

    const topMirrors = mirrors.slice(0, 14);
    const perMirror = topMirrors.map((): MovieStream[] => []);
    await new Promise<void>((resolve) => {
      let grace: ReturnType<typeof setTimeout> | undefined;
      const cap = setTimeout(resolve, Math.max(500, DEADLINE - (Date.now() - started)));
      const done = () => {
        clearTimeout(cap);
        if (grace) clearTimeout(grace);
        resolve();
      };
      Promise.all(
        topMirrors.map(async (prov, i) => {
          perMirror[i] = await fromMirror(prov, i);
          if (perMirror[i].length && !grace) grace = setTimeout(done, MIRROR_GRACE);
        })
      ).then(done, done);
    });

    return perMirror.flat();
  } catch (e: any) {
    console.warn('[cinesrc] unavailable:', e?.message || e);
    return [];
  }
}

const cinesrcRunCache = new Map<string, { at: number; promise: Promise<MovieStream[]> }>();

export function cinesrcExtractCached(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const key = `${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  const hit = cinesrcRunCache.get(key);
  if (hit && Date.now() - hit.at < 45_000) return hit.promise;
  const p = cinesrcExtract(type, tmdbId, season, episode).catch(() => [] as MovieStream[]);
  cinesrcRunCache.set(key, { at: Date.now(), promise: p });
  if (cinesrcRunCache.size > 150) {
    const oldest = cinesrcRunCache.keys().next().value;
    if (oldest) cinesrcRunCache.delete(oldest);
  }
  return p;
}

function makeCinesrcMirrorTask(id: string, name: string, matchRe: RegExp): ProviderTask {
  return {
    id,
    name,
    timeout: 16000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await cinesrcExtractCached(type, tmdbId, season, episode);
      return res.filter(
        (s) => matchRe.test(s.provider || '') || matchRe.test(s.providerName || '')
      );
    },
  };
}

export const CINESRC_PROVIDER: ProviderTask = {
  id: 'cinesrc',
  name: 'CineSrc (4K/HD)',
  timeout: 16000,
  extract: cinesrcExtractCached,
};

export const CINESRC_PROVIDERS: ProviderTask[] = [
  CINESRC_PROVIDER,
  makeCinesrcMirrorTask('cinesrc-nebula', 'CineSrc Nebula', /nebula/i),
  makeCinesrcMirrorTask('cinesrc-thunder', 'CineSrc Thunder', /thunder/i),
  makeCinesrcMirrorTask('cinesrc-erebus', 'CineSrc Erebus', /erebus/i),
  makeCinesrcMirrorTask('cinesrc-ember', 'CineSrc Ember', /ember/i),
  makeCinesrcMirrorTask('cinesrc-comet', 'CineSrc Comet', /comet/i),
  makeCinesrcMirrorTask('cinesrc-nova', 'CineSrc Nova', /nova/i),
  makeCinesrcMirrorTask('cinesrc-vortex', 'CineSrc Vortex', /vortex/i),
  makeCinesrcMirrorTask('cinesrc-zenith', 'CineSrc Zenith', /zenith/i),
  {
    id: 'cinesrc-light',
    name: 'CineSrc Light',
    timeout: 16000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await cinesrcExtractCached(type, tmdbId, season, episode);
      const filtered = res.filter((s) => /light/i.test(s.provider || '') || /light/i.test(s.providerName || ''));
      return filtered.length ? filtered : res;
    },
  },
  {
    id: 'cinesrc-light-4k',
    name: 'CineSrc Light 4K',
    timeout: 16000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await cinesrcExtractCached(type, tmdbId, season, episode);
      const q4k = res.filter((s) => /4k|2160/i.test(s.quality || ''));
      return q4k.length ? q4k : res;
    },
  },
  {
    id: 'cinesrc-light-1080p',
    name: 'CineSrc Light 1080p',
    timeout: 16000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await cinesrcExtractCached(type, tmdbId, season, episode);
      const q1080 = res.filter((s) => /1080/i.test(s.quality || ''));
      return q1080.length ? q1080 : res;
    },
  },
  {
    id: 'cinesrc-fast',
    name: 'CineSrc Fast',
    timeout: 16000,
    extract: cinesrcExtractCached,
  },
  {
    id: 'cinesrc-ultra',
    name: 'CineSrc Ultra (4K)',
    timeout: 16000,
    extract: cinesrcExtractCached,
  },
  {
    id: 'cinesrc-core',
    name: 'CineSrc Core',
    timeout: 16000,
    extract: cinesrcExtractCached,
  },
];
