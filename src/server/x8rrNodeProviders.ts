import type vm from 'node:vm';
import {
  isEnglishLanguageTag,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './x8rrMoviesEngine';

// Lazy node:vm loader. Static `import vm from 'node:vm'` breaks the
// Cloudflare Workers/Pages bundle (no vm there); a type-only import plus
// this runtime shim keeps types intact and fails gracefully per-provider.
let vmRuntime: any = null;
const vmReady: Promise<any> = import('node:vm')
  .then((m: any) => {
    vmRuntime = m.default || m;
    return vmRuntime;
  })
  .catch(() => null);
const vm: any = new Proxy(
  {},
  {
    get: (_t, prop) => {
      if (!vmRuntime) throw new Error('node:vm unavailable in this runtime');
      return vmRuntime[prop as any];
    },
  }
);

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// ---------- Lightweight JSDOM / Window Shim Helper ----------

let jsdomImportPromise: Promise<any | null> | null = null;

function getJsdom(): Promise<any | null> {
  if (!jsdomImportPromise) {
    // Variable specifier: bundlers (wrangler/esbuild) must NOT statically
    // bundle jsdom into the Cloudflare bundle — it stays a runtime import
    // that resolves locally in Node and fails gracefully (null) on CF.
    const specifier: string = 'jsdom';
    jsdomImportPromise = import(/* @vite-ignore */ specifier)
      .then((m: any) => m.JSDOM || m.default?.JSDOM || null)
      .catch(() => null);
  }
  return jsdomImportPromise;
}

function createMockElement(tag: string) {
  const listeners = new Map<string, Set<Function>>();
  const children: any[] = [];
  const dataset: Record<string, string> = {};
  const el: any = {
    tagName: String(tag).toUpperCase(),
    nodeName: String(tag).toUpperCase(),
    src: '',
    textContent: '',
    innerHTML: '',
    style: {},
    dataset,
    children,
    attributes: new Map<string, string>(),
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        dataset[camel] = String(v);
      }
      if (k === 'src') this.src = String(v);
    },
    getAttribute(k: string) {
      return this.attributes.get(k) ?? null;
    },
    appendChild(child: any) {
      children.push(child);
      return child;
    },
    removeChild(child: any) {
      const idx = children.indexOf(child);
      if (idx >= 0) children.splice(idx, 1);
      return child;
    },
    addEventListener(type: string, fn: Function) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: Function) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev: any) {
      const type = ev?.type || '';
      listeners.get(type)?.forEach((fn) => {
        try {
          fn(ev);
        } catch {}
      });
      return true;
    },
    play: () => Promise.resolve(),
    pause: () => {},
    load: () => {},
    canPlayType: () => '',
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
  };
  return el;
}

function createMinimalWindow(fullUrl: string, width = 1280, height = 720): any {
  const u = new URL(fullUrl);
  const store = new Map<string, string>();
  const sStore = new Map<string, string>();
  const head = createMockElement('head');
  const body = createMockElement('body');
  const docEl = createMockElement('html');
  const listeners = new Map<string, Set<Function>>();

  const makeStorage = (m: Map<string, string>) => ({
    getItem: (k: string) => m.get(String(k)) ?? null,
    setItem: (k: string, v: string) => m.set(String(k), String(v)),
    removeItem: (k: string) => m.delete(String(k)),
    clear: () => m.clear(),
    get length() {
      return m.size;
    },
  });

  const documentObj: any = {
    head,
    body,
    documentElement: docEl,
    location: u,
    cookie: '',
    readyState: 'complete',
    createElement: (t: string) => createMockElement(t),
    createTextNode: (t: string) => ({ textContent: String(t) }),
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementsByTagName: (tag: string) => (tag.toLowerCase() === 'script' ? [] : { length: 1 }),
    getElementById: () => null,
    addEventListener(type: string, fn: Function) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: Function) {
      listeners.get(type)?.delete(fn);
    },
  };

  return {
    document: documentObj,
    location: u,
    localStorage: makeStorage(store),
    sessionStorage: makeStorage(sStore),
    screen: {
      width,
      height,
      availWidth: width,
      availHeight: height - 40,
      colorDepth: 24,
      pixelDepth: 24,
    },
    innerWidth: width,
    innerHeight: height,
    addEventListener: documentObj.addEventListener,
    removeEventListener: documentObj.removeEventListener,
    dispatchEvent(ev: any) {
      const type = ev?.type || '';
      listeners.get(type)?.forEach((fn) => {
        try {
          fn(ev);
        } catch {}
      });
      return true;
    },
    Event: class MockEvent {
      type: string;
      detail: any;
      constructor(type: string, init?: { detail?: any }) {
        this.type = type;
        this.detail = init?.detail;
      }
    },
    CustomEvent: class MockCustomEvent {
      type: string;
      detail: any;
      constructor(type: string, init?: { detail?: any }) {
        this.type = type;
        this.detail = init?.detail;
      }
    },
    close() {},
  };
}

async function createBrowserWindow(fullUrl: string, width = 1280, height = 720): Promise<any> {
  return createMinimalWindow(fullUrl, width, height);
}

// ---------- 1. XPass Build String Discovery ----------

function decodeObfuscatorStrings(src: string): string[] {
  try {
    const arrFn = src.match(/function (a0_0x[0-9a-f]+)\(\)\{(?:const|var) _0x[0-9a-f]+=\[/)?.[1];
    const decFn = src.match(/function (a0_0x[0-9a-f]+)\(_0x[0-9a-f]+,_0x[0-9a-f]+\)\{_0x[0-9a-f]+=_0x[0-9a-f]+-0x[0-9a-f]+;/)?.[1];
    if (!arrFn || !decFn) return [];
    const body = (name: string) => {
      const i = src.indexOf(`function ${name}(`);
      for (let k = src.indexOf('{', i), d = 0; k < src.length; k++) {
        if (src[k] === '{') d++;
        else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1);
      }
      return '';
    };
    const rot = src.match(new RegExp(`\\(function\\(_0x[0-9a-f]+,_0x[0-9a-f]+\\)\\{.*?\\}\\(${arrFn},0x[0-9a-f]+\\)`, 's'))?.[0];
    if (!rot) return [];
    const ctx: any = {};
    vm.createContext(ctx);
    vm.runInContext(
      `${body(arrFn)};${body(decFn)};${rot});globalThis.out=[];` +
        `const n=${arrFn}().length;for(let i=0;i<0x2000&&out.length<n;i++){try{const s=${decFn}(i);if(typeof s==="string")out.push(s)}catch{}}`,
      ctx,
      { timeout: 3000 }
    );
    return Array.isArray(ctx.out) ? ctx.out : [];
  } catch {
    return [];
  }
}

export async function discoverXpassBuilds(): Promise<string[]> {
  const BASE = 'https://play.xpass.top';
  try {
    const get = (p: string) =>
      fetch(BASE + p, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) }).then((r) => r.text());
    const page = await get('/e/movie/550');
    const main = page.match(/src="(\/static\/mainmini\.js[^"]*)"/)?.[1];
    if (!main) return [];
    const player = (await get(main)).match(/['"](\/static\/\w+\.js(?:\?[^'"]*)?)['"]/)?.[1];
    if (!player) return [];
    return decodeObfuscatorStrings(await get(player)).filter((s) => /^spv3-build-[\w-]+$/.test(s));
  } catch {
    return [];
  }
}

// ---------- 2. Hexa (vidsrc.su / themoviedb.vidsrc.su) ----------

const HEXA_SITE = 'https://vidsrc.su';
const HEXA_API = 'https://themoviedb.vidsrc.su';
const HEXA_FINGERPRINT_LITE = 'e9136c41504646444';
const HEXA_WASM_TTL = 6 * 60 * 60 * 1000;

let hexaWasmCache: { at: number; promise: Promise<any> } | null = null;

async function loadHexaWasm(): Promise<any> {
  const v = Date.now();
  const [glue, bin] = await Promise.all([
    fetch(`${HEXA_API}/assets/wasm/img_data.js?v=${v}`, {
      headers: { 'User-Agent': UA, Referer: HEXA_SITE + '/' },
      signal: AbortSignal.timeout(8000),
    }).then((r) => {
      if (!r.ok) throw new Error('wasm glue ' + r.status);
      return r.text();
    }),
    fetch(`${HEXA_API}/assets/wasm/img_data_bg.wasm?v=${v}`, {
      headers: { 'User-Agent': UA, Referer: HEXA_SITE + '/' },
      signal: AbortSignal.timeout(8000),
    }).then((r) => {
      if (!r.ok) throw new Error('wasm binary ' + r.status);
      return r.arrayBuffer();
    }),
  ]);

  class Window {}
  class CanvasRenderingContext2D {
    font = '10px sans-serif';
    textBaseline = 'alphabetic';
    fillText() {}
  }
  class HTMLCanvasElement {
    width = 300;
    height = 150;
    getContext() {
      return new CanvasRenderingContext2D();
    }
    toDataURL() {
      return (
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAACWCAYAAABkW7XSAAAAAXNSR0IArs4c6QAAA' +
        'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
      );
    }
  }

  const store = new Map<string, string>();
  const start = performance.now();
  const win: any = Object.assign(new Window(), {
    document: {
      createElement: (t: string) => (t === 'canvas' ? new HTMLCanvasElement() : {}),
      getElementsByTagName: () => ({ length: 1 }),
    },
    navigator: { userAgent: UA, platform: 'Win32', language: 'en-US' },
    screen: { width: 1920, height: 1080, colorDepth: 24 },
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, val: string) => store.set(k, String(val)) },
    performance: { now: () => performance.now() - start + 8000 },
    Window,
    HTMLCanvasElement,
    CanvasRenderingContext2D,
    TextDecoder,
    TextEncoder,
    WebAssembly,
    Promise,
    Date,
    Math,
    Function,
    queueMicrotask,
    console: { log() {}, warn() {}, error() {} },
  });
  win.window = win.self = win.globalThis = win;

  const code = glue
    .replace(/^export function /gm, 'function ')
    .replace(/^export (\{[^}]*\}|default [^;\n]*);?$/gm, '')
    .replace(/import\.meta\.url/g, JSON.stringify(HEXA_API + '/assets/wasm/'));

  const ctx = vm.createContext(win);
  try {
    vm.runInContext('Object.setPrototypeOf(globalThis, Window.prototype);', ctx, { timeout: 1000 });
  } catch {}
  vm.runInContext(code + '\n;globalThis.__wasm = { initSync, get_img_key, process_img_data };', ctx, { timeout: 5000 });
  const m = win.__wasm;
  m.initSync(new WebAssembly.Module(bin));
  return m;
}

function getHexaWasm(): Promise<any> {
  if (!hexaWasmCache || Date.now() - hexaWasmCache.at > HEXA_WASM_TTL) {
    const promise = loadHexaWasm();
    hexaWasmCache = { at: Date.now(), promise };
    promise.catch(() => {
      hexaWasmCache = null;
    });
  }
  return hexaWasmCache.promise;
}

async function hexaServerTime(): Promise<number> {
  try {
    const r = await fetch(`${HEXA_API}/api/time?t=${Date.now()}`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(5000),
    });
    const { timestamp } = (await r.json()) as { timestamp?: number };
    if (typeof timestamp === 'number') return timestamp;
  } catch {}
  return Math.floor(Date.now() / 1000);
}

async function hexaSignedHeaders(key: string, path: string, ts: number): Promise<Record<string, string>> {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16)))
    .toString('base64')
    .replace(/[/+=]/g, '')
    .slice(0, 22);
  const enc = new TextEncoder();
  const hmac = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = Buffer.from(await crypto.subtle.sign('HMAC', hmac, enc.encode(`${key}:${ts}:${nonce}:${path}`))).toString('base64');
  return {
    'User-Agent': UA,
    Accept: 'text/plain',
    Origin: HEXA_SITE,
    Referer: HEXA_SITE + '/',
    'X-Api-Key': key,
    'X-Request-Timestamp': String(ts),
    'X-Request-Nonce': nonce,
    'X-Request-Signature': sig,
    'X-Client-Fingerprint': Math.abs(Math.floor(Math.random() * 2 ** 31)).toString(36),
    'x-fingerprint-lite': HEXA_FINGERPRINT_LITE,
  };
}

export async function hexaExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    await vmReady;
    const isTV = type !== 'movie';
    const path = isTV ? `/api/tmdb/tv/${tmdbId}/season/${season}/episode/${episode}/images` : `/api/tmdb/movie/${tmdbId}/images`;
    const [wasm, ts] = await Promise.all([getHexaWasm(), hexaServerTime()]);
    const key = wasm.get_img_key();
    if (typeof key !== 'string' || key.length !== 64) return [];

    const call = async (extra: Record<string, string>) => {
      const r = await fetch(HEXA_API + path, {
        headers: { ...(await hexaSignedHeaders(key, path, ts)), ...extra },
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) throw new Error(`api ${r.status}`);
      return JSON.parse(await wasm.process_img_data(await r.text(), key));
    };

    const list = await call({ bW90aGFmYWth: '1' });
    const servers: string[] =
      list?.servers && Object.keys(list.servers).length
        ? Object.keys(list.servers)
        : (list?.sources || []).map((s: any) => s?.server).filter(Boolean);
    if (!servers.length) return [];

    const results = await Promise.all(
      servers.map(async (server): Promise<MovieStream | null> => {
        try {
          const data = await call({ 'X-Only-Sources': '1', 'X-Server': server });
          const src = Array.isArray(data?.sources)
            ? data.sources.find((s: any) => s?.server === server) || data.sources[0]
            : data?.sources;
          const url = src?.url || src?.file;
          if (typeof url !== 'string' || !/^https?:\/\//.test(url)) return null;
          if (!isEnglishLanguageTag(src?.language || src?.lang)) return null;
          return {
            url,
            type: /\.mp4(\?|$)/i.test(url) ? 'file' : 'hls',
            // Each Hexa CDN server is its own server source.
            provider: `hexa-${server}`,
            providerName: 'Hexa ' + server[0].toUpperCase() + server.slice(1),
            headers: { Referer: HEXA_SITE + '/', Origin: HEXA_SITE },
          };
        } catch {
          return null;
        }
      })
    );
    return results.filter((x): x is MovieStream => Boolean(x));
  } catch {
    return [];
  }
}

// ---------- 3. VidLink (vidlink.pro) ----------

const VIDLINK_BASE = 'https://vidlink.pro';
const VIDLINK_TTL = 60 * 60 * 1000;
const VIDLINK_SODIUM_MODULE = '73551';

let vidlinkSandbox: Promise<(id: string) => string> | null = null;
let vidlinkSandboxExpiry = 0;

async function getVidlinkText(url: string): Promise<string> {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Referer: VIDLINK_BASE + '/' }, signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

async function buildVidlinkSandbox(): Promise<(id: string) => string> {
  // Dynamic import: node:vm is unavailable on Cloudflare Workers — there
  // the sandbox (and thus VidLink extraction) fails gracefully to [].
  let vm: any;
  try {
    const m: any = await import('node:vm');
    // Workers exposes node:vm as named exports (no .default) — accept either shape.
    vm = m.default || m;
    if (!vm?.createContext) throw new Error('node:vm shape unavailable');
  } catch {
    throw new Error('node:vm unavailable in this runtime');
  }
  const html = await getVidlinkText(`${VIDLINK_BASE}/movie/550`);
  const chunks = [...new Set(html.match(/\/_next\/static\/chunks\/[\w%./-]+?\.js/g) || [])].filter(
    (p) => !/\/(webpack|polyfills|main-app)-/.test(p)
  );
  const [wasm, sources] = await Promise.all([
    fetch(`${VIDLINK_BASE}/fu.wasm`, { headers: { 'User-Agent': UA, Referer: VIDLINK_BASE + '/' }, signal: AbortSignal.timeout(9000) }).then(
      (r) => {
        if (!r.ok) throw new Error(`fu.wasm HTTP ${r.status}`);
        return r.arrayBuffer();
      }
    ),
    Promise.all(chunks.map((p) => getVidlinkText(VIDLINK_BASE + p))),
  ]);

  const ver = new TextDecoder('latin1').decode(new Uint8Array(wasm)).match(/go1\.\d+(?:\.\d+)?/)?.[0];
  if (!ver) throw new Error('go version not found in fu.wasm');
  const minor = Number(ver.split('.')[1]);
  const runtimePath = minor >= 24 ? 'lib/wasm/wasm_exec.js' : 'misc/wasm/wasm_exec.js';
  const wasmExec = await getVidlinkText(`https://cdn.jsdelivr.net/gh/golang/go@${ver}/${runtimePath}`);

  const modules: Record<string, any> = {};
  const ctx: any = {
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    TextEncoder,
    TextDecoder,
    crypto,
    performance,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    WebAssembly,
    atob,
    btoa,
    Date,
    Uint8Array,
    Array,
    Object,
    JSON,
    Math,
    String,
    Number,
    Error,
    Promise,
    Reflect,
  };
  ctx.self = ctx.window = ctx.globalThis = ctx;
  ctx.webpackChunk_N_E = { push: ([, mods]: [any, Record<string, any>]) => Object.assign(modules, mods) };
  vm.createContext(ctx);
  for (const src of sources) {
    try {
      vm.runInContext(src, ctx);
    } catch {}
  }
  if (!modules[VIDLINK_SODIUM_MODULE]) throw new Error('sodium module not found');

  const cache: Record<string, { exports: any }> = {};
  const req: any = (id: string) => {
    if (cache[id]) return cache[id].exports;
    if (!modules[id]) throw new Error('missing webpack module ' + id);
    const m = (cache[id] = { exports: {} });
    modules[id].call(m.exports, m, m.exports, req);
    return m.exports;
  };
  req.d = (e: any, d: Record<string, any>) => {
    for (const k in d) Object.defineProperty(e, k, { enumerable: true, get: d[k] });
  };
  req.n = (m: any) => (m && m.__esModule ? () => m.default : () => m);
  req.g = ctx;
  req.o = (o: any, p: string) => Object.prototype.hasOwnProperty.call(o, p);
  req.r = (e: any) => Object.defineProperty(e, '__esModule', { value: true });

  const sodium = req.n(req(VIDLINK_SODIUM_MODULE))();
  await sodium.ready;
  ctx.sodium = sodium;

  vm.runInContext(wasmExec, ctx);
  const go = new ctx.Go();
  const { instance } = await WebAssembly.instantiate(wasm, go.importObject);
  go.run(instance);
  for (let i = 0; i < 300 && typeof ctx.getAdv !== 'function'; i++) {
    await new Promise((r) => setTimeout(r, 20));
  }
  if (typeof ctx.getAdv !== 'function') throw new Error('getAdv not exposed');
  return ctx.getAdv;
}

function getVidlinkEncoder(): Promise<(id: string) => string> {
  if (!vidlinkSandbox || Date.now() > vidlinkSandboxExpiry) {
    vidlinkSandboxExpiry = Date.now() + VIDLINK_TTL;
    vidlinkSandbox = buildVidlinkSandbox().catch((e) => {
      vidlinkSandbox = null;
      throw e;
    });
  }
  return vidlinkSandbox;
}

export async function vidlinkExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const getAdv = await getVidlinkEncoder();
    const enc = getAdv(String(tmdbId));
    if (!enc) return [];
    const api =
      type === 'tv'
        ? `${VIDLINK_BASE}/api/b/tv/${enc}/${season}/${episode}?multiLang=0`
        : `${VIDLINK_BASE}/api/b/movie/${enc}?multiLang=0`;
    const page = type === 'tv' ? `${VIDLINK_BASE}/tv/${tmdbId}/${season}/${episode}` : `${VIDLINK_BASE}/movie/${tmdbId}`;
    const r = await fetch(api, {
      headers: { 'User-Agent': UA, Referer: page, 'X-Playback-Environment': 'standard' },
      signal: AbortSignal.timeout(9000),
    });
    if (!r.ok) return [];
    const stream = ((await r.json()) as any)?.stream;
    if (!stream) return [];

    const captions: MovieCaption[] = Array.isArray(stream.captions)
      ? stream.captions
          .filter((c: any) => c?.url && /^https?:\/\//.test(String(c.url)))
          .map((c: any, idx: number) => ({
            id: `vidlink-cap-${idx}`,
            url: String(c.url),
            label: String(c.language || c.label || 'Caption'),
            lang: String(c.language || 'und').toLowerCase().slice(0, 3),
            source: 'vidlink',
          }))
      : [];

    const withHeaders = (url: string, h: Record<string, string | null> | undefined, codec?: string) => {
      const out: Partial<MovieStream> = /^(hevc|h265|hvc1|hev1)$/i.test(codec || '') ? { providerName: 'VidLink (HEVC)' } : {};
      try {
        if (/\.hakunaymatata\.com$/.test(new URL(url).hostname)) {
          return { ...out, headers: { ...h, 'User-Agent': 'okhttp/4.12.0', Referer: null } };
        }
      } catch {}
      return h && Object.keys(h).length ? { ...out, headers: h } : out;
    };

    if (stream.type === 'hls' && stream.playlist) {
      return [
        {
          provider: 'vidlink',
          providerName: 'VidLink',
          url: stream.playlist,
          type: 'hls',
          ...(captions.length ? { captions } : {}),
          ...withHeaders(stream.playlist, stream.headers),
        },
      ];
    }

    if (stream.type === 'file' && stream.qualities) {
      return Object.entries(stream.qualities)
        .filter(([, q]: [string, any]) => q?.url)
        .sort(([a], [b]) => (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0))
        .map(([q, v]: [string, any]) => ({
          provider: 'vidlink',
          providerName: 'VidLink',
          url: v.url,
          type: 'file' as const,
          quality: /^\d+$/.test(q) ? `${q}p` : q,
          ...(captions.length ? { captions } : {}),
          ...withHeaders(v.url, { ...(stream.headers || {}), ...(v.headers || {}) }, v.codecName),
        }));
    }
    return [];
  } catch {
    return [];
  }
}

// ---------- 4. VidFast / VidCore / VidUp White-Label Extractor ----------

const VF_SERVER_TIMEOUT = 45000;
const VF_TOTAL_TIMEOUT = 120000;
const VF_RATE_LIMIT_COOLDOWN = 60 * 1000;

const vfScriptCache = new Map<string, Promise<vm.Script>>();
const vfChunkNamers = new Map<string, Promise<(id: number) => string>>();
const vfCoolingUntil = new Map<string, number>();

function getVfScript(url: string): Promise<vm.Script> {
  if (!vfScriptCache.has(url)) {
    const p = fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(VF_TOTAL_TIMEOUT) })
      .then((r) => {
        if (!r.ok) throw new Error('chunk ' + r.status);
        return r.text();
      })
      .then((code) => new vm.Script(code, { filename: url }));
    p.catch(() => vfScriptCache.delete(url));
    vfScriptCache.set(url, p);
    if (vfScriptCache.size > 60) {
      const oldest = vfScriptCache.keys().next().value;
      if (oldest) vfScriptCache.delete(oldest);
    }
  }
  return vfScriptCache.get(url)!;
}

function findVfPlayerNode(node: any): { ref: string; props: any } | null {
  if (!Array.isArray(node)) return null;
  if (
    node.length >= 4 &&
    node[0] === '$' &&
    typeof node[1] === 'string' &&
    node[1].startsWith('$L') &&
    node[3] &&
    typeof node[3] === 'object' &&
    typeof node[3].en === 'string'
  ) {
    return { ref: node[1].slice(2), props: node[3] };
  }
  for (const child of node) {
    const found = findVfPlayerNode(child);
    if (found) return found;
  }
  return null;
}

function parseVfPage(html: string) {
  let flight = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      flight += JSON.parse(m[1]);
    } catch {}
  }
  const lines = flight.split('\n');
  const propsLine = lines.find((l) => l.includes('"en":"'));
  if (!propsLine) throw new Error('no player props');
  const parsed = JSON.parse(propsLine.slice(propsLine.indexOf(':') + 1));
  const hit = findVfPlayerNode(parsed);
  if (!hit) throw new Error('no player node');
  const { ref, props } = hit;
  for (const k of Object.keys(props)) if (props[k] === '$undefined') props[k] = undefined;
  const modLine = lines.find((l) => l.startsWith(ref + ':I['));
  if (!modLine) throw new Error('no player module ref');
  const modId = JSON.parse(modLine.slice(modLine.indexOf(':') + 2))[0];
  const srcs = [...new Set([...html.matchAll(/src="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map((m) => m[1]))];
  const chunks = srcs.filter((c) => !/\/(webpack|main-app|polyfills)-/.test(c));
  const runtime = srcs.find((c) => /\/webpack-/.test(c));
  return { props, modId, chunks, runtime };
}

function getVfPlayerVariants(src: string, artifact?: string) {
  if (artifact) {
    const esc = artifact.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`"${esc}":\\s*\\w+\\(\\(\\)=>Promise\\.all\\(\\[([^\\]]*)\\]\\)\\.then\\(\\w+\\.bind\\(\\w+,(\\d+)\\)\\)`);
    const m = src.match(re);
    if (m) {
      return [{ chunks: [...m[1].matchAll(/\.e\((\d+)\)/g)].map((c) => Number(c[1])), mod: Number(m[2]) }];
    }
  }
  if (!/variantIndex/.test(src)) return null;
  const out = [...src.matchAll(/Promise\.all\(\[([^\]]*)\]\)\.then\(\w+\.bind\(\w+,(\d+)\)\)/g)].map((m) => ({
    chunks: [...m[1].matchAll(/\.e\((\d+)\)/g)].map((c) => Number(c[1])),
    mod: Number(m[2]),
  }));
  return out.length ? out : null;
}

function getVfChunkNamer(url: string): Promise<(chunkId: number) => string> {
  if (!vfChunkNamers.has(url)) {
    const p = fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(7000) })
      .then((r) => {
        if (!r.ok) throw new Error('runtime ' + r.status);
        return r.text();
      })
      .then((code) => {
        const m = /\b(\w+)\.u=(\w+)=>(.+?),\1\.miniCssF=/.exec(code);
        if (!m) throw new Error('chunk namer not found');
        return vm.runInNewContext(`(${m[2]})=>${m[3]}`, {}, { timeout: 1000 });
      });
    p.catch(() => vfChunkNamers.delete(url));
    vfChunkNamers.set(url, p);
    if (vfChunkNamers.size > 8) {
      const oldest = vfChunkNamers.keys().next().value;
      if (oldest) vfChunkNamers.delete(oldest);
    }
  }
  return vfChunkNamers.get(url)!;
}

function vfNativeLike(name: string) {
  return Object.defineProperty(function () {}.bind(null), 'name', { value: name });
}

function makeFakeReact(win: any, onChange: () => void) {
  const st: { hooks: any[]; i: number; effects: Array<() => void> } = { hooks: [], i: 0, effects: [] };
  const changed = (a: any[], b: any[]) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const R: any = {
    useState(init: any) {
      const i = st.i++;
      if (!(i in st.hooks)) st.hooks[i] = { v: typeof init === 'function' ? init() : init, state: true };
      const h = st.hooks[i];
      if (!h.set) {
        h.set = (nv: any) => {
          const v = typeof nv === 'function' ? nv(h.v) : nv;
          if (!Object.is(v, h.v)) {
            h.v = v;
            onChange();
          }
        };
      }
      return [h.v, h.set];
    },
    useReducer(red: any, init: any, f?: any) {
      const [s, set] = R.useState(f ? () => f(init) : init);
      return [s, (a: any) => set((p: any) => red(p, a))];
    },
    useRef(init: any) {
      const i = st.i++;
      if (!(i in st.hooks)) {
        st.hooks[i] = {
          current: init == null ? win.document.body.appendChild(win.document.createElement('video')) : init,
        };
      }
      return st.hooks[i];
    },
    useMemo(f: any, d: any[]) {
      const i = st.i++;
      if (!st.hooks[i] || changed(st.hooks[i].d, d)) st.hooks[i] = { v: f(), d };
      return st.hooks[i].v;
    },
    useCallback: (f: any, d: any[]) => R.useMemo(() => f, d),
    useEffect(f: any, d: any[]) {
      const i = st.i++;
      const old = st.hooks[i];
      if (old && !changed(old.d, d)) return;
      st.hooks[i] = { d };
      st.effects.push(() => {
        try {
          old?.c?.();
        } catch {}
        try {
          const c = f();
          st.hooks[i].c = typeof c === 'function' ? c : null;
        } catch {}
      });
    },
    useContext: () => undefined,
    useId: () => ':r0:',
    useSyncExternalStore: (_s: any, get: () => any) => get(),
    useTransition: () => [false, (f: () => void) => f()],
    useDeferredValue: (v: any) => v,
    useImperativeHandle() {},
    useDebugValue() {},
    useInsertionEffect() {},
    createContext: (v: any) => ({ Provider: () => null, Consumer: () => null, _currentValue: v }),
    forwardRef: (f: any) => f,
    memo: (f: any) => f,
    lazy: (f: any) => f,
    createElement: () => null,
    cloneElement: () => null,
    isValidElement: () => false,
    startTransition: (f: () => void) => f(),
    Children: { map: () => [], forEach() {}, toArray: () => [], count: () => 0, only: (x: any) => x },
    Fragment: 'f',
    Suspense: 's',
    Component: class {},
    PureComponent: class {},
  };
  R.useLayoutEffect = R.useEffect;
  return { R, st };
}

async function runVfPlayer(base: string, path: string) {
  const deadline = Date.now() + VF_TOTAL_TIMEOUT;
  const pageResp = await fetch(base + path, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(VF_TOTAL_TIMEOUT),
  });
  if (!pageResp.ok) throw new Error('page ' + pageResp.status);
  base = new URL(pageResp.url).origin;
  const parsed = parseVfPage(await pageResp.text());
  let { props, modId } = parsed;
  const { chunks, runtime } = parsed;
  const scripts = await Promise.all(chunks.map((c) => getVfScript(base + c)));

  const win = await createBrowserWindow(base + path, 1280, 720);
  const timers = new Set<any>();
  let closed = false;
  let lastStreamToken: string | null = null;
  const prefetched = new Map<string, Promise<Response>>();
  const prefetchByData = new Map<string, Promise<Response>>();
  let streamPrefix: string | null = null;
  let rateLimited = false;
  let getServers: () => any[] | null = () => null;

  const ctx: any = {};
  for (const k of Object.getOwnPropertyNames(globalThis)) {
    try {
      ctx[k] = (globalThis as any)[k];
    } catch {}
  }
  const hostKeys = new Set(Object.getOwnPropertyNames(globalThis));
  for (const k of Object.getOwnPropertyNames(win)) {
    if (!hostKeys.has(k)) {
      try {
        ctx[k] = win[k];
      } catch {}
    }
  }
  Object.assign(ctx, {
    window: ctx,
    self: ctx,
    globalThis: ctx,
    top: ctx,
    parent: { postMessage() {} },
    document: win.document,
    location: win.location,
    localStorage: win.localStorage,
    sessionStorage: win.sessionStorage,
    screen: win.screen,
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener() {},
    removeEventListener() {},
    postMessage() {},
    open: () => null,
    MediaSource: undefined,
    ManagedMediaSource: undefined,
    WebKitMediaSource: undefined,
    XMLHttpRequest: class {
      onerror?: (err: Error) => void;
      open() {}
      send() {
        setTimeout(() => this.onerror?.(new Error('blocked')), 0);
      }
      setRequestHeader() {}
      abort() {}
      addEventListener() {}
    },
    navigator: {
      userAgent: UA,
      platform: 'Win32',
      vendor: 'Google Inc.',
      language: 'en-US',
      languages: ['en-US'],
      maxTouchPoints: 0,
      cookieEnabled: true,
      onLine: true,
      plugins: { length: 0, namedItem: () => null, item: () => null },
      sendBeacon: () => true,
    },
    console: {
      log() {},
      warn() {},
      error() {},
      info() {},
      debug() {},
      dir() {},
      trace() {},
      group() {},
      groupEnd() {},
      time() {},
      timeEnd() {},
      table: vfNativeLike('table'),
      clear: vfNativeLike('clear'),
    },
    setTimeout: (f: Function, ms: number, ...a: any[]) => {
      const id = setTimeout(() => {
        timers.delete(id);
        if (!closed) f(...a);
      }, ms);
      timers.add(id);
      return id;
    },
    setInterval: (f: Function, ms: number, ...a: any[]) => {
      const id = setInterval(() => !closed && f(...a), Math.max(ms || 0, 50));
      timers.add(id);
      return id;
    },
    clearTimeout: (id: any) => {
      timers.delete(id);
      clearTimeout(id);
    },
    clearInterval: (id: any) => {
      timers.delete(id);
      clearInterval(id);
    },
    fetch: (input: any, opts: any = {}) => {
      if (closed) return new Promise(() => {});
      let url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith('/')) url = base + url;
      if (new URL(url).origin !== base || /\/wyzie\b/.test(url)) return Promise.resolve(new Response('', { status: 404 }));
      const h = new Headers(opts.headers);
      h.set('User-Agent', UA);
      h.set('Referer', base + path);
      h.set('Origin', base);
      const reqOpts = { ...opts, headers: h };
      const token = new URL(url).pathname.split('/').pop() || '';
      const done = (r: Response) => {
        lastStreamToken = token;
        return r;
      };
      const fromCache = () =>
        prefetched
          .get(url)!
          .then((r) => done(r.clone()))
          .catch(() => new Response('', { status: 504 }));
      if (prefetched.has(url)) return fromCache();
      const servers = getServers();
      if (servers && !streamPrefix && servers.some((s) => s.data === token)) {
        streamPrefix = url.slice(0, url.length - token.length);
        for (const srv of servers) {
          const u = streamPrefix + srv.data;
          const p = fetch(u, { ...reqOpts, signal: AbortSignal.timeout(VF_SERVER_TIMEOUT) }).then(async (r) => {
            const body = await r.arrayBuffer();
            return new Response(body, { status: r.status, headers: r.headers });
          });
          p.catch(() => {});
          prefetched.set(u, p);
          prefetchByData.set(srv.data, p);
        }
        return fromCache();
      }
      return fetch(url, { ...reqOpts, signal: AbortSignal.timeout(VF_SERVER_TIMEOUT) })
        .then((r) => {
          if (r.status === 429 && !servers) rateLimited = true;
          return done(r);
        })
        .catch(() => new Response('', { status: 504 }));
    },
    webpackChunk_N_E: [],
  });

  const teardown = () => {
    closed = true;
    for (const id of timers) {
      clearTimeout(id);
      clearInterval(id);
    }
    timers.clear();
    try {
      win.close?.();
    } catch {}
  };

  try {
    const vmCtx = vm.createContext(ctx);
    const runAll = (list: vm.Script[]) => {
      for (const s of list) {
        try {
          s.runInContext(vmCtx, { timeout: 15000 });
        } catch {}
      }
    };
    runAll(scripts);
    const modules: Record<string, any> = {};
    const collect = () => {
      for (const entry of ctx.webpackChunk_N_E) Object.assign(modules, entry[1]);
    };
    collect();
    if (!modules[modId]) throw new Error('player module missing');

    const variants = getVfPlayerVariants(modules[modId].toString(), props?.artifact);
    if (variants) {
      if (!runtime) throw new Error('no webpack runtime');
      const { variantIndex, artifact: _artifact, ...rest } = props;
      const v = (variantIndex != null ? variants[variantIndex] : null) || variants[0];
      const name = await getVfChunkNamer(base + runtime);
      const paths = v.chunks
        .map((id) => '/_next/' + name(id))
        .filter((p) => !/undefined/.test(p) && !chunks.includes(p));
      const extra = await Promise.allSettled(paths.map((p) => getVfScript(base + p)));
      runAll(extra.filter((r): r is PromiseFulfilledResult<vm.Script> => r.status === 'fulfilled').map((r) => r.value));
      collect();
      if (!modules[v.mod]) throw new Error('player variant module missing');
      modId = v.mod;
      props = rest;
    }

    let scheduled = false;
    let renders = 0;
    let render: () => void = () => {};
    const { R, st } = makeFakeReact(win, () => {
      if (scheduled || closed) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        if (!closed && renders < 200) render();
      }, 0);
    });
    const JSX = { jsx: () => null, jsxs: () => null, Fragment: 'f' };
    const nav = {
      useRouter: () => ({ push() {}, replace() {}, prefetch() {}, back() {}, refresh() {} }),
      useSearchParams: () => new URLSearchParams(''),
      usePathname: () => path,
      useParams: () => ({}),
    };
    const cache: Record<string, { exports: any; id: string }> = {};
    const req: any = (id: string) => {
      if (cache[id]) return cache[id].exports;
      const m = (cache[id] = { exports: {}, id });
      if (!modules[id]) return (m.exports = new Proxy(function () {}, { get: () => () => {} }));
      modules[id].call(m.exports, m, m.exports, req);
      const ex: any = m.exports;
      if (ex && ex.useState && ex.useEffect && ex.createElement) m.exports = R;
      else if (ex && ex.jsx && ex.jsxs) m.exports = JSX;
      else if (ex && ex.useRouter && ex.useSearchParams) m.exports = nav;
      return m.exports;
    };
    Object.assign(req, {
      d: (e: any, t: Record<string, any>) => {
        for (const k in t) {
          if (Object.hasOwn(t, k) && !Object.hasOwn(e, k)) Object.defineProperty(e, k, { enumerable: true, get: t[k] });
        }
      },
      o: (e: any, t: string) => Object.hasOwn(e, t),
      r: (e: any) => Object.defineProperty(e, '__esModule', { value: true }),
      n: (e: any) => {
        const t: any = e && e.__esModule ? () => e.default : () => e;
        req.d(t, { a: t });
        return t;
      },
      t(this: any, o: any, n: number): any {
        return 1 & n ? this(o) : o;
      },
      g: ctx,
      p: '/_next/',
      e: () => Promise.resolve(),
      nmd: (m: any) => m,
      hmd: (m: any) => m,
    });

    const Comp = req(modId).default;
    if (typeof Comp !== 'function') throw new Error('player component not found');
    render = () => {
      renders++;
      st.i = 0;
      try {
        Comp(props);
      } catch {}
      const effs = st.effects;
      st.effects = [];
      for (const f of effs) f();
    };

    const wait = (ms: number, pred: () => unknown) =>
      new Promise<void>((resolve) => {
        const t0 = Date.now();
        const tick = () => {
          if (closed || pred() || Date.now() - t0 > ms) return resolve();
          setTimeout(tick, 50);
        };
        tick();
      });

    render();

    const serversHook = () =>
      st.hooks.find((h) => h?.state && Array.isArray(h.v) && h.v.length && h.v.every((s: any) => s && s.name && s.data));
    getServers = () => serversHook()?.v || null;
    await wait(deadline - Date.now(), () => rateLimited || serversHook());
    const sh = serversHook();
    if (!sh) throw new Error(rateLimited ? 'rate limited (429)' : 'no server list');

    const seen = new Set<any>();
    const byServer = new Map<string, { name: string; description?: string; obj: any }>();
    const harvest = () => {
      for (const h of st.hooks) {
        const v = h && (h.state ? h.v : h.current);
        if (!v || typeof v !== 'object' || seen.has(v)) continue;
        if (typeof v.url !== 'string' || !/^https?:/.test(v.url) || !('tracks' in v || 'noReferrer' in v)) continue;
        seen.add(v);
        const srv = sh.v.find((s: any) => s.data === lastStreamToken);
        if (srv && !byServer.has(srv.name)) byServer.set(srv.name, { name: srv.name, description: srv.description, obj: v });
      }
    };
    const poller = setInterval(harvest, 20);
    try {
      for (const { name } of [...sh.v]) {
        if (Date.now() > deadline) break;
        harvest();
        if (byServer.has(name)) continue;
        const srvData = sh.v.find((s: any) => s.name === name)?.data;
        const pre = prefetchByData.get(srvData);
        if (pre) {
          const status = await Promise.race([
            pre.then((r) => r.status, () => 0),
            new Promise<number>((r) => setTimeout(() => r(-1), Math.max(0, deadline - Date.now()))),
          ]);
          if (status !== 200) continue;
        }
        sh.set((list: any[]) => list.map((s) => ({ ...s, selected: s.name === name, failed: s.name !== name })));
        await wait(Math.min(pre ? 3500 : VF_SERVER_TIMEOUT, deadline - Date.now()), () => byServer.has(name));
        await wait(Math.min(1500, deadline - Date.now()), () => sh.v.every((s: any) => s.failed || !s.selected));
      }
      harvest();
    } finally {
      clearInterval(poller);
    }
    const found = sh.v.map((s: any) => byServer.get(s.name)).filter(Boolean);
    return { base, found };
  } finally {
    teardown();
  }
}

async function vidfastFamilyExtract(
  opts: { base: string; id: string; name: string },
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    if (Date.now() < (vfCoolingUntil.get(opts.base) || 0)) return [];
    await vmReady;
    const isTV = type !== 'movie';
    const path = isTV ? `/tv/${tmdbId}/${season}/${episode}` : `/movie/${tmdbId}`;
    const { base: origin, found } = await runVfPlayer(opts.base, path).catch((e) => {
      if (/\b429\b/.test(e.message)) vfCoolingUntil.set(opts.base, Date.now() + VF_RATE_LIMIT_COOLDOWN);
      throw e;
    });

    const seen = new Set<string>();
    const streams: MovieStream[] = [];
    for (const item of found) {
      if (!item) continue;
      const { name: server, description, obj } = item;
      if (seen.has(obj.url)) continue;
      seen.add(obj.url);
      const isFile = obj.mp4 === true || /\.mp4(\?|$)/i.test(obj.url);
      const captions: MovieCaption[] = Array.isArray(obj.tracks)
        ? obj.tracks
            .filter((t: any) => t?.file && /^https?:\/\//.test(String(t.file)))
            .map((t: any, idx: number) => ({
              id: `${opts.id}-${server}-${idx}`,
              url: String(t.file),
              label: String(t.label || 'Caption'),
              lang: String(t.label || 'und').toLowerCase().slice(0, 3),
              source: opts.id,
            }))
        : [];

      const s: MovieStream = {
        url: obj.url,
        type: isFile ? 'file' : 'hls',
        provider: opts.id,
        providerName: `${opts.name} ${server}`,
        ...(captions.length ? { captions } : {}),
      };
      if (/4k/i.test(description || '')) s.quality = '2160p';
      if (!obj.noReferrer) s.headers = { Referer: origin + '/', Origin: origin };
      streams.push(s);
    }
    return streams;
  } catch {
    return [];
  }
}

export const vidfastExtract = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  vidfastFamilyExtract({ base: 'https://vidfast.pro', id: 'vidfast', name: 'VidFast' }, t, id, s, e);

export const vidfastIoExtract = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  vidfastFamilyExtract({ base: 'https://vidfast.in', id: 'vidfast-io', name: 'VidFast Mirror' }, t, id, s, e);

export const vidcoreExtract = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  vidfastFamilyExtract({ base: 'https://vidcore.io', id: 'vidcore', name: 'VidCore' }, t, id, s, e);

export const vidcoreNetExtract = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  vidfastFamilyExtract({ base: 'https://vidcore.net', id: 'vidcore-net', name: 'VidCore.net' }, t, id, s, e);

export const vidupExtract = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  vidfastFamilyExtract({ base: 'https://vidup.to', id: 'vidup', name: 'VidUp' }, t, id, s, e);

export const vidupLiveExtract = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  vidfastFamilyExtract({ base: 'https://vidup.la', id: 'vidup-live', name: 'VidUp Mirror' }, t, id, s, e);

export const vidfastXyzExtract = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  vidfastFamilyExtract({ base: 'https://vidfast.xyz', id: 'vidfast-xyz', name: 'VidFast.xyz' }, t, id, s, e);

// vidfast.io verified serving the same player app (probe: /movie/550 -> 200, 81KB).
export const vidfastIoPlayerExtract = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  vidfastFamilyExtract({ base: 'https://vidfast.io', id: 'vidfast-ioplayer', name: 'VidFast.io' }, t, id, s, e);

// vidfast.net verified serving the same player app (probe: /movie/550 -> 200, 81KB).
export const vidfastNetExtract = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  vidfastFamilyExtract({ base: 'https://vidfast.net', id: 'vidfast-net', name: 'VidFast.net' }, t, id, s, e);

// ---------- 5. CineSrc (cinesrc.st) ----------

const CINE_BASE = 'https://cinesrc.st';
const cineScriptCache = new Map<string, Promise<string>>();
let cineSiteConfig: {
  assets: { client: string; worker: string; wasm: string };
  providerListActionId: string;
  streamUrlActionId: string | null;
  streamPath: string;
} | null = null;
let cineConfigExpiry = 0;

function extractCookies(resp: Response): string {
  return ((resp.headers as any).getSetCookie?.() || [])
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

async function cineFetchWithCookies(url: string, opts: RequestInit = {}, cookies?: string) {
  const h: Record<string, string> = { 'User-Agent': UA, Referer: CINE_BASE + '/', ...(opts.headers as any) };
  if (cookies) h.Cookie = cookies;
  return fetch(url.startsWith('/') ? CINE_BASE + url : url, {
    ...opts,
    headers: h,
    signal: opts.signal || AbortSignal.timeout(9000),
  });
}

async function cineFetchScript(path: string, cookies?: string): Promise<string> {
  const url = path.startsWith('http') ? path : CINE_BASE + path;
  if (!cineScriptCache.has(url)) {
    const p = cineFetchWithCookies(url, {}, cookies).then((r) => r.text());
    p.catch(() => cineScriptCache.delete(url));
    cineScriptCache.set(url, p);
  }
  return cineScriptCache.get(url)!;
}

async function cineDiscoverConfig() {
  if (cineSiteConfig && Date.now() < cineConfigExpiry) return cineSiteConfig;
  const resp = await cineFetchWithCookies(CINE_BASE + '/embed/movie/0');
  const html = await resp.text();
  const chunkUrls = [...html.matchAll(/src="(\/_next\/static\/chunks\/[^"]+)"/g)].map((m) => m[1]);

  let assets: { client: string; worker: string; wasm: string } | null = null;
  let providerListActionId: string | null = null;
  let streamUrlActionId: string | null = null;
  let streamPath: string | null = null;

  const codes = await Promise.all(chunkUrls.map((c) => cineFetchScript(c)));
  for (const code of codes) {
    if (!assets) {
      const m = code.match(/assets:\{client:"([^"]+)",worker:"([^"]+)",wasm:"([^"]+)"\}/);
      if (m) assets = { client: m[1], worker: m[2], wasm: m[3] };
    }
    if (!providerListActionId) {
      const m = code.match(/createServerReference\)\("([a-f0-9]+)"[^)]*?"getProviderList"\)/);
      if (m) providerListActionId = m[1];
    }
    if (!streamUrlActionId) {
      const m = code.match(/createServerReference\)\("([a-f0-9]+)"[^)]*?"getStreamUrl"\)/);
      if (m) streamUrlActionId = m[1];
    }
    if (!streamPath) {
      const m = code.match(/fetch\("(\/api\/[A-Za-z0-9_-]+)",\{method:"POST"[^}]*\},body:JSON\.stringify\(\{id:\w+,type:/);
      if (m) streamPath = m[1];
    }
    if (assets && providerListActionId && streamUrlActionId && streamPath) break;
  }

  if (!assets || !providerListActionId || !streamPath) throw new Error('could not discover cinesrc endpoints');
  cineSiteConfig = { assets, providerListActionId, streamUrlActionId, streamPath };
  cineConfigExpiry = Date.now() + 3600_000;
  cineScriptCache.clear();
  return cineSiteConfig;
}

function cineEncodeQuery(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string) {
  const isTV = type !== 'movie';
  const arr = [isTV ? 'tv' : 'movie', String(tmdbId), isTV ? String(season) : null, isTV ? String(episode) : null];
  return Buffer.from(JSON.stringify(arr), 'utf8').toString('base64url');
}

async function cineBootstrap(encoded: string, cookies?: string) {
  const resp = await fetch(CINE_BASE + '/api/c/bootstrap', {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      Referer: CINE_BASE + '/',
      'x-cs-q': encoded,
      ...(cookies ? { Cookie: cookies } : {}),
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) throw new Error('bootstrap ' + resp.status);
  const fresh = extractCookies(resp);
  const data = (await resp.json()) as any;
  return { ...data, _cookies: mergeCookies(cookies, fresh) };
}

function cineParseServerAction(text: string) {
  for (const line of text.split('\n')) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    try {
      const parsed = JSON.parse(line.slice(idx + 1));
      if (typeof parsed === 'string' || Array.isArray(parsed) || (parsed && typeof parsed === 'object' && !parsed.a)) {
        return parsed;
      }
    } catch {}
  }
  return null;
}

async function cineCallAction(actionId: string, args: any[], path: string, headers: Record<string, string> = {}, cookies?: string) {
  const h: Record<string, string> = {
    'User-Agent': UA,
    Referer: CINE_BASE + path,
    'Next-Action': actionId,
    'Content-Type': 'text/plain;charset=UTF-8',
    ...headers,
  };
  if (cookies) h.Cookie = cookies;
  const resp = await fetch(CINE_BASE + path, {
    method: 'POST',
    headers: h,
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) throw new Error('action ' + resp.status);
  return cineParseServerAction(await resp.text());
}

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

function makeCineSandboxWorker(url: any, blobStore: Map<string, Blob>, cookies?: string) {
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
    location: { origin: CINE_BASE, href: CINE_BASE + '/' },
    crypto: globalThis.crypto,
    WebAssembly: globalThis.WebAssembly,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
  };

  const workerFetch = (...args: any[]) => {
    let u = typeof args[0] === 'string' ? args[0] : args[0]?.url || String(args[0]);
    if (u.startsWith('/')) u = CINE_BASE + u;
    const opts = typeof args[1] === 'object' ? { ...args[1] } : {};
    const h = new Headers(opts.headers);
    if (!h.has('User-Agent')) h.set('User-Agent', UA);
    if (cookies && !h.has('Cookie')) h.set('Cookie', cookies);
    return fetch(u, { ...opts, headers: h });
  };

  const scriptUrl =
    typeof url === 'string'
      ? url.startsWith('/')
        ? CINE_BASE + url
        : url
      : url instanceof URL
        ? url.href
        : String(url);

  const codePromise =
    scriptUrl.startsWith('blob:') && blobStore.has(scriptUrl)
      ? blobStore.get(scriptUrl)!.text()
      : scriptUrl.startsWith('blob:')
        ? Promise.reject(new Error('blob URL not in store'))
        : cineFetchScript(scriptUrl, cookies);

  const readyPromise = codePromise
    .then(async (code) => {
      const workerWin = await createBrowserWindow(CINE_BASE + '/');
      const workerCtx: any = {};
      for (const key of Object.getOwnPropertyNames(globalThis)) {
        try {
          workerCtx[key] = (globalThis as any)[key];
        } catch {}
      }
      for (const key of Object.getOwnPropertyNames(workerWin)) {
        if (!JS_BUILTINS.has(key)) {
          try {
            workerCtx[key] = workerWin[key];
          } catch {}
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
          userAgent: UA,
          language: 'en-US',
          languages: ['en-US'],
          platform: 'Win32',
          hardwareConcurrency: 8,
          onLine: true,
        },
      });
      workerCtx.self = workerCtx.window = workerCtx.globalThis = workerCtx;
      const wCtx = vm.createContext(workerCtx);
      vm.runInContext(code, wCtx, { timeout: 30000 });
      if (typeof workerCtx.onmessage === 'function') {
        workerOnmessage = (ev: any) => workerCtx.onmessage(ev);
      }
      try {
        workerWin.close?.();
      } catch {}
      return wCtx;
    })
    .catch(() => {});

  return {
    postMessage(data: any) {
      readyPromise.then(() => {
        const ev = { data };
        if (workerOnmessage) workerOnmessage(ev);
        if (workerSelf.onmessage) workerSelf.onmessage(ev);
      });
    },
    addEventListener(type: string, fn: (ev: any) => void) {
      if (type === 'message') messageCbs.push(fn);
    },
    terminate() {},
    set onmessage(fn: ((ev: any) => void) | null) {
      onmessageFn = fn;
    },
    get onmessage() {
      return onmessageFn;
    },
  };
}

async function cineBuildContext(
  embedPath: string,
  searchStr: string,
  encoded: string,
  rToken: string,
  pToken: string,
  cookies: string
) {
  const loadedScripts = new Map<string, any>();
  const fullUrl = CINE_BASE + embedPath + searchStr;
  const win = await createBrowserWindow(fullUrl, 1920, 1080);

  const patchedFetch = (...args: any[]) => {
    let url =
      typeof args[0] === 'string' ? args[0] : args[0] instanceof URL ? args[0].href : args[0]?.url || String(args[0]);
    const opts = typeof args[1] === 'object' ? { ...args[1] } : {};
    if (url.startsWith('/')) url = CINE_BASE + url;
    const parsed = new URL(url);
    const h = new Headers(opts.headers);
    if (parsed.origin === CINE_BASE && (parsed.pathname === '/api/c/issue' || parsed.pathname === '/api/c/stage2/issue')) {
      h.set('x-cs-r', rToken);
      h.set('x-cs-q', encoded);
      if (parsed.pathname === '/api/c/issue') h.set('x-cs-p', pToken);
      h.set('User-Agent', UA);
      h.set('Referer', fullUrl);
      if (cookies) h.set('Cookie', cookies);
      return fetch(url, { ...opts, headers: h });
    }
    if (!h.has('User-Agent')) h.set('User-Agent', UA);
    if (!h.has('Referer')) h.set('Referer', CINE_BASE + '/');
    if (cookies && !h.has('Cookie')) h.set('Cookie', cookies);
    return fetch(url, { ...opts, headers: h });
  };

  const ctx: any = {};
  for (const key of Object.getOwnPropertyNames(globalThis)) {
    try {
      ctx[key] = (globalThis as any)[key];
    } catch {}
  }
  for (const key of Object.getOwnPropertyNames(win)) {
    if (!JS_BUILTINS.has(key)) {
      try {
        ctx[key] = win[key];
      } catch {}
    }
  }
  ctx.window = ctx.self = ctx.globalThis = ctx;
  ctx.fetch = patchedFetch;
  ctx.navigator = {
    userAgent: UA,
    language: 'en-US',
    languages: ['en-US'],
    platform: 'Win32',
    vendor: 'Google Inc.',
    appVersion: UA.slice(8),
    cookieEnabled: true,
    onLine: true,
    hardwareConcurrency: 8,
    maxTouchPoints: 0,
    doNotTrack: null,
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
    width: 1920,
    height: 1080,
    availWidth: 1920,
    availHeight: 1040,
    colorDepth: 24,
    pixelDepth: 24,
    orientation: { type: 'landscape-primary', angle: 0 },
  };
  ctx.devicePixelRatio = 1;
  ctx.innerWidth = 1920;
  ctx.innerHeight = 1080;
  ctx.outerWidth = 1920;
  ctx.outerHeight = 1080;

  const blobStore = new Map<string, Blob>();
  ctx.URL = { ...URL };
  ctx.URL.createObjectURL = (blob: Blob) => {
    const id = 'blob:cinesrc/' + Math.random().toString(36).slice(2);
    blobStore.set(id, blob);
    return id;
  };
  ctx.URL.revokeObjectURL = (url: string) => blobStore.delete(url);
  ctx.Worker = function WorkerShim(url: any) {
    return makeCineSandboxWorker(url, blobStore, cookies);
  };

  let vmCtx: vm.Context;
  const runCode = (code: string) => vm.runInContext(code, vmCtx, { timeout: 30000 });

  function makeCanvasMock() {
    const mock: any = {
      tagName: 'CANVAS',
      width: 300,
      height: 150,
      style: {},
      getContext() {
        return {
          fillStyle: '',
          strokeStyle: '',
          font: '10px sans-serif',
          textAlign: 'start',
          textBaseline: 'alphabetic',
          globalAlpha: 1,
          globalCompositeOperation: 'source-over',
          fillRect() {},
          clearRect() {},
          strokeRect() {},
          fillText() {},
          strokeText() {},
          measureText: () => ({ width: 0 }),
          beginPath() {},
          closePath() {},
          moveTo() {},
          lineTo() {},
          arc() {},
          arcTo() {},
          bezierCurveTo() {},
          quadraticCurveTo() {},
          rect() {},
          fill() {},
          stroke() {},
          clip() {},
          save() {},
          restore() {},
          translate() {},
          rotate() {},
          scale() {},
          transform() {},
          setTransform() {},
          drawImage() {},
          createLinearGradient: () => ({ addColorStop() {} }),
          createRadialGradient: () => ({ addColorStop() {} }),
          getImageData: () => ({ data: new Uint8ClampedArray(300 * 150 * 4) }),
          putImageData() {},
          canvas: mock,
        };
      },
      toDataURL: () => 'data:image/png;base64,iVBORw0KGgo=',
      toBlob: (cb?: (b: Blob) => void) => cb?.(new Blob()),
    };
    return mock;
  }

  function handleAppendChild(child: any) {
    if (child?.tagName === 'SCRIPT' || child?.tagName === 'script') {
      const src = child.src || child.dataset?.src;
      if (src) {
        loadedScripts.set(src, child);
        const url = src.startsWith('/') ? CINE_BASE + src : src;
        cineFetchScript(url, cookies)
          .then((code) => {
            try {
              runCode(code);
            } catch {}
            if (child.onload) child.onload();
            try {
              child.dispatchEvent?.(new ctx.Event('load'));
            } catch {}
          })
          .catch((e) => {
            if (child.onerror) child.onerror(e);
          });
      } else if (child.textContent) {
        try {
          runCode(child.textContent);
        } catch {}
      }
    }
    return child;
  }

  if (ctx.document) {
    const doc = ctx.document;
    const origCE = doc.createElement?.bind(doc);
    const origQS = doc.querySelector?.bind(doc);
    const origQSA = doc.querySelectorAll?.bind(doc);

    ctx.document = new Proxy(doc, {
      get(target, prop) {
        if (prop === 'createElement') {
          return (tag: string, ...rest: any[]) => {
            if (tag === 'canvas') return makeCanvasMock();
            return origCE(tag, ...rest);
          };
        }
        if (prop === 'head' || prop === 'body') {
          const el = target[prop];
          return new Proxy(el, {
            get(t, p) {
              if (p === 'appendChild') return handleAppendChild;
              const v = t[p];
              return typeof v === 'function' ? v.bind(t) : v;
            },
          });
        }
        if (prop === 'querySelector') {
          return (sel: string) => {
            const m = String(sel).match(/script\[data-src(?:\^)?="([^"]+)"\]/);
            if (m) {
              for (const [k, v] of loadedScripts) if (k.startsWith(m[1])) return v;
            }
            return origQS(sel);
          };
        }
        if (prop === 'querySelectorAll') {
          return (sel: string) => {
            const m = String(sel).match(/script\[data-src\^="([^"]+)"\]/);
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
  return { ctx, vmCtx, runCode, win };
}

async function cineSolveChallenge(
  config: NonNullable<typeof cineSiteConfig>,
  encoded: string,
  rToken: string,
  pToken: string,
  embedPath: string,
  searchStr: string,
  cookies: string
) {
  const { vmCtx, runCode, win } = await cineBuildContext(embedPath, searchStr, encoded, rToken, pToken, cookies);
  const [donutCode, clientCode] = await Promise.all([
    cineFetchScript('/donut.js', cookies),
    cineFetchScript(config.assets.client, cookies),
  ]);

  runCode(donutCode);
  await new Promise((r) => setTimeout(r, 300));
  runCode(`
    window.__csApi = null;
    window.addEventListener("_cs", function(ev) {
      window.__csApi = window[ev.detail] || ev.detail;
    });
  `);
  runCode(clientCode);
  await new Promise((r) => setTimeout(r, 500));

  let challengeApi: any = (vmCtx as any).__csApi;
  if (!challengeApi?.gc) {
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 500));
      challengeApi = (vmCtx as any).__csApi;
      if (challengeApi?.gc) break;
      for (const key of Object.getOwnPropertyNames(vmCtx)) {
        try {
          const v = (vmCtx as any)[key];
          if (v && typeof v === 'object' && typeof v.gc === 'function' && typeof v.dr === 'function') {
            challengeApi = v;
            break;
          }
        } catch {}
      }
      if (challengeApi?.gc) break;
    }
  }
  if (!challengeApi?.gc) throw new Error('challenge API not captured');
  const ss2 = (vmCtx as any).__ss2_challenge;
  if (!ss2?.gc) throw new Error('stage2 challenge not available');

  const [tok1, tok2] = await Promise.all([challengeApi.gc(), ss2.gc()]);
  try {
    win.close?.();
  } catch {}
  return {
    token: tok1 + '::c2::' + tok2 + '::c3::' + rToken,
    decrypt: challengeApi.dr?.bind(challengeApi),
  };
}

export async function cinesrcExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    await vmReady;
    const config = await cineDiscoverConfig();
    const isTV = type !== 'movie';
    const encoded = cineEncodeQuery(type, tmdbId, season, episode);
    const embedPath = isTV ? `/embed/tv/${tmdbId}` : `/embed/movie/${tmdbId}`;
    const searchStr = isTV ? `?s=${season}&e=${episode}` : '';
    const fullPath = embedPath + searchStr;

    const boot = await cineBootstrap(encoded);
    const providers = await cineCallAction(config.providerListActionId, [], fullPath, {}, boot._cookies);
    if (!Array.isArray(providers) || !providers.length) return [];

    const top = providers
      .filter((p: any) => (p.rank == null || p.rank >= 0) && isEnglishLanguageTag(p.language || p.lang))
      .sort((a: any, b: any) => (b.rank || 0) - (a.rank || 0))
      .slice(0, 18);

    const perServer = await Promise.all(
      top.map(async (prov: any, i: number): Promise<MovieStream[]> => {
        const results: MovieStream[] = [];
        try {
          const { r: rToken, p: pToken, _cookies: cookies } = i === 0 ? boot : await cineBootstrap(encoded);
          const { token: challenge, decrypt } = await cineSolveChallenge(
            config,
            encoded,
            rToken,
            pToken,
            embedPath,
            searchStr,
            cookies
          );
          const resp = await cineFetchWithCookies(
            config.streamPath,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Referer: CINE_BASE + fullPath, Origin: CINE_BASE },
              body: JSON.stringify({
                id: String(tmdbId),
                type: isTV ? 'show' : 'movie',
                season: isTV ? String(season) : undefined,
                episode: isTV ? String(episode) : undefined,
                challenge,
                provider: prov.id,
              }),
            },
            cookies
          );
          if (!resp.ok) return results;
          const raw = await resp.text();
          if (!raw || raw.startsWith('e1:')) return results;

          let data: any = null;
          try {
            data = decrypt ? await decrypt(raw) : JSON.parse(raw);
          } catch {}
          if (!data?.url) return results;

          const captions: MovieCaption[] = Array.isArray(data.subtitles)
            ? data.subtitles
                .filter((sub: any) => sub?.url && /^https?:\/\//.test(String(sub.url)))
                .map((sub: any, idx: number) => ({
                  id: `cinesrc-${prov.id}-${idx}`,
                  url: String(sub.url),
                  label: String(sub.label || sub.lang || 'Caption'),
                  lang: String(sub.lang || 'und').toLowerCase().slice(0, 3),
                  source: 'cinesrc',
                }))
            : [];

          const urls = Array.isArray(data.url) ? data.url : [data.url];
          for (const u of urls) {
            let streamUrl = typeof u === 'string' ? u : u?.url;
            if (!streamUrl && u?.hash && config.streamUrlActionId) {
              const r = await cineCallAction(config.streamUrlActionId, [u.hash], fullPath, {}, cookies).catch(() => null);
              streamUrl = r?.url;
            }
            if (!streamUrl) continue;
            if (streamUrl.startsWith('/')) streamUrl = CINE_BASE + streamUrl;
            const hls = u?.format === 'hls' || /m3u8/i.test(streamUrl);
            results.push({
              url: streamUrl,
              type: hls ? 'hls' : 'file',
              quality: u?.height ? `${u.height}p` : u?.quality || undefined,
              provider: 'cinesrc',
              providerName: 'CineSrc ' + String(prov.name || prov.id || '').replace(/[^\w\s]/g, '').trim(),
              headers: { Referer: CINE_BASE + '/', Origin: CINE_BASE },
              ...(captions.length ? { captions } : {}),
            });
          }
        } catch (e: any) {
        }
        return results;
      })
    );
    return perServer.flat();
  } catch (e: any) {
    return [];
  }
}

// ---------- Helper Server Task Constructors ----------

// Per-server tasks share ONE underlying family extract per title (60s TTL),
// so registering e.g. 18 CineSrc server tasks costs one CineSrc scrape.
const familyExtractCache = new Map<string, { at: number; promise: Promise<MovieStream[]> }>();
function memoizedFamilyExtract(key: string, fn: () => Promise<MovieStream[]>): Promise<MovieStream[]> {
  const hit = familyExtractCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.promise;
  const promise = fn().catch(() => [] as MovieStream[]);
  familyExtractCache.set(key, { at: Date.now(), promise });
  if (familyExtractCache.size > 200) {
    const oldest = familyExtractCache.keys().next().value;
    if (oldest) familyExtractCache.delete(oldest);
  }
  return promise;
}
function familyKey(family: string, type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): string {
  return `${family}:${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
}

function hexaServerTask(serverKey: string, serverLabel: string): ProviderTask {
  return {
    id: `hexa-${serverKey.toLowerCase()}`,
    name: `Hexa ${serverLabel}`,
    timeout: 45000,
    extract: async (type, tmdbId, season, episode) => {
      const all = await memoizedFamilyExtract(familyKey('hexa', type, tmdbId, season, episode), () =>
        hexaExtract(type, tmdbId, season, episode)
      );
      const matched = all.filter(
        (s) =>
          s.providerName.toLowerCase().includes(serverKey.toLowerCase()) ||
          s.providerName.toLowerCase().includes(serverLabel.toLowerCase())
      );
      return matched.length ? matched : all.length ? [all[0]] : [];
    },
  };
}

function vidlinkServerTask(
  id: string,
  label: string,
  filterFn: (s: MovieStream) => boolean
): ProviderTask {
  return {
    id: `vidlink-${id}`,
    name: `VidLink ${label}`,
    timeout: 45000,
    extract: async (type, tmdbId, season, episode) => {
      const all = await memoizedFamilyExtract(familyKey('vidlink', type, tmdbId, season, episode), () =>
        vidlinkExtract(type, tmdbId, season, episode)
      );
      const matched = all.filter(filterFn);
      return matched.length ? matched : all.length ? [all[0]] : [];
    },
  };
}

// CineSrc quality tiers over the memoized combined extract: the hi tier
// only returns streams whose own reported quality is >= 1080.
function cinesrcQualityTask(tier: 'hi' | 'lite' | '1080' | '720'): ProviderTask {
  const hi = tier === 'hi';
  const label = hi ? '1080p/4K' : tier === 'lite' ? 'Lite' : tier === '1080' ? '1080p' : '720p';
  return {
    id: `cinesrc-${hi ? '1080p4k' : tier === 'lite' ? 'lite' : tier === '1080' ? '1080p' : '720p'}`,
    name: `CineSrc ${label}`,
    timeout: 60000,
    extract: async (type, tmdbId, season, episode) => {
      const all = await memoizedFamilyExtract(familyKey('cinesrc', type, tmdbId, season, episode), () =>
        cinesrcExtract(type, tmdbId, season, episode)
      );
      return all.filter((s) => {
        const raw = String(s.quality || '');
        const q = /4k/i.test(raw) ? 2160 : parseInt(raw.replace(/\D/g, ''), 10) || 0;
        if (tier === '1080') return q === 1080;
        if (tier === '720') return q === 720;
        return hi ? q >= 1080 : q < 1080;
      });
    },
  };
}

function cinesrcServerTask(provId: string, provName: string): ProviderTask {
  return {
    id: `cinesrc-${provId.toLowerCase()}`,
    name: `CineSrc ${provName}`,
    timeout: 60000,
    extract: async (type, tmdbId, season, episode) => {
      const all = await memoizedFamilyExtract(familyKey('cinesrc', type, tmdbId, season, episode), () =>
        cinesrcExtract(type, tmdbId, season, episode)
      );
      const matched = all.filter(
        (s) =>
          s.providerName.toLowerCase().includes(provId.toLowerCase()) ||
          s.providerName.toLowerCase().includes(provName.toLowerCase())
      );
      return matched.length ? matched : all.length ? [all[0]] : [];
    },
  };
}

// Combined family tasks share the same memoized extract as their
// per-server tasks, so a scrape runs each family extraction once.
const hexaExtractMemo = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  memoizedFamilyExtract(familyKey('hexa', t, id, s, e), () => hexaExtract(t, id, s, e));
const vidlinkExtractMemo = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  memoizedFamilyExtract(familyKey('vidlink', t, id, s, e), () => vidlinkExtract(t, id, s, e));
const cinesrcExtractMemo = (t: 'movie' | 'tv', id: string, s?: number | string, e?: number | string) =>
  memoizedFamilyExtract(familyKey('cinesrc', t, id, s, e), () => cinesrcExtract(t, id, s, e));

// ---------- Registry Export for sethsrcEngine.ts ----------

export const NODE_EXTRA_MOVIE_PROVIDERS: ProviderTask[] = [
  { id: 'cinesrc', name: 'CineSrc', extract: cinesrcExtractMemo, timeout: 60000 },
  { id: 'hexa', name: 'Hexa', extract: hexaExtractMemo, timeout: 45000 },
  { id: 'vidlink', name: 'VidLink', extract: vidlinkExtractMemo, timeout: 45000 },
  { id: 'vidfast-xyz', name: 'VidFast.xyz', extract: vidfastXyzExtract, timeout: 120000 },
  { id: 'vidfast-ioplayer', name: 'VidFast.io', extract: vidfastIoPlayerExtract, timeout: 120000 },
  { id: 'vidfast-net', name: 'VidFast.net', extract: vidfastNetExtract, timeout: 120000 },
  { id: 'vidfast', name: 'VidFast', extract: vidfastExtract, timeout: 120000 },
  { id: 'vidcore', name: 'VidCore', extract: vidcoreExtract, timeout: 120000 },
  { id: 'vidup', name: 'VidUp', extract: vidupExtract, timeout: 120000 },
  { id: 'vidcore-net', name: 'VidCore.net', extract: vidcoreNetExtract, timeout: 120000 },
  { id: 'vidfast-io', name: 'VidFast Mirror', extract: vidfastIoExtract, timeout: 120000 },
  { id: 'vidup-live', name: 'VidUp Mirror', extract: vidupLiveExtract, timeout: 120000 },

  // Hexa Real Individual Servers (8)
  hexaServerTask('alpha', 'Alpha (TheMovieDB)'),
  hexaServerTask('charlie', 'Charlie'),
  hexaServerTask('echo', 'Echo'),
  hexaServerTask('delta', 'Delta'),
  hexaServerTask('bravo', 'Bravo'),
  hexaServerTask('mirror1', 'Mirror 1'),
  hexaServerTask('mirror2', 'Mirror 2'),
  hexaServerTask('mirror3', 'Mirror 3'),

  // VidLink Real Individual Servers (7)
  vidlinkServerTask('1080p', '1080p FHD', (s) => s.quality === '1080p' || !s.providerName.includes('HEVC')),
  vidlinkServerTask('720p', '720p HD', (s) => s.quality === '720p'),
  vidlinkServerTask('480p', '480p SD', (s) => s.quality === '480p' || s.quality === '360p'),
  vidlinkServerTask('hevc', 'HEVC 4K/FHD', (s) => s.providerName.includes('HEVC')),
  vidlinkServerTask('hevc-1080', 'HEVC 1080p', (s) => s.providerName.includes('HEVC') && s.quality === '1080p'),
  vidlinkServerTask('hevc-720', 'HEVC 720p', (s) => s.providerName.includes('HEVC') && s.quality === '720p'),
  vidlinkServerTask('auto', 'Adaptive Master', (s) => s.type === 'hls'),
  vidlinkServerTask('2160p', '2160p 4K UHD', (s) => s.quality === '2160p' || /4k/i.test(s.quality || '')),
  vidlinkServerTask('1440p', '1440p QHD', (s) => s.quality === '1440p'),
  vidlinkServerTask('1080p-h264', '1080p H.264', (s) => s.quality === '1080p' && !s.providerName.includes('HEVC')),
  vidlinkServerTask('720p-h264', '720p H.264', (s) => s.quality === '720p' && !s.providerName.includes('HEVC')),
  vidlinkServerTask('360p', '360p SD', (s) => s.quality === '360p'),
  vidlinkServerTask('hevc-2160', 'HEVC 2160p 4K', (s) => s.providerName.includes('HEVC') && (s.quality === '2160p' || /4k/i.test(s.quality || ''))),

  // CineSrc Real Individual Servers (18)
  cinesrcServerTask('nebula', 'Nebula'),
  cinesrcServerTask('light', 'Light'),
  cinesrcServerTask('flux', 'Flux'),
  cinesrcServerTask('erebus', 'Erebus'),
  cinesrcServerTask('ember', 'Ember'),
  cinesrcServerTask('comet', 'Comet'),
  cinesrcServerTask('frost', 'Frost'),
  cinesrcServerTask('wave', 'Wave'),
  cinesrcServerTask('orbit', 'Orbit'),
  cinesrcServerTask('storm', 'Storm'),
  cinesrcServerTask('aurora', 'Aurora'),
  cinesrcServerTask('river', 'River'),
  cinesrcServerTask('surge', 'Surge'),
  cinesrcServerTask('mist', 'Mist'),
  cinesrcServerTask('tempest', 'Tempest'),
  cinesrcServerTask('thunder', 'Thunder'),
  cinesrcServerTask('paris', 'Paris'),
  cinesrcServerTask('brisa', 'Brisa'),

  // (CineSrc quality-tier tasks removed: subsets of the same memoized
  // streams, deduped away downstream — only added scan-progress noise.)
];
