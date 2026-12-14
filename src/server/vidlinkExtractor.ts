import vm from 'node:vm';
import type { MovieCaption, MovieStream, ProviderTask } from './x8rrMoviesEngine';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const VIDLINK_BASE = 'https://vidlink.pro';
const VIDLINK_TTL = 60 * 60 * 1000;
const VIDLINK_SODIUM_MODULE = '73551';

let vidlinkSandbox: Promise<(id: string) => string> | null = null;
let vidlinkSandboxExpiry = 0;

let vidlinkImpitPromise: Promise<{ fetch: typeof fetch } | null> | null = null;
async function getVidlinkFetcher(): Promise<typeof fetch> {
  if (typeof (globalThis as any).WebSocketPair === 'undefined' && typeof process !== 'undefined') {
    if (!vidlinkImpitPromise) {
      vidlinkImpitPromise = import('impit')
        .then(({ Impit }) => new Impit({ browser: 'chrome', timeout: 10000 }) as unknown as { fetch: typeof fetch })
        .catch(() => null);
    }
    const client = await vidlinkImpitPromise;
    if (client) return client.fetch.bind(client);
  }
  return fetch;
}

async function getVidlinkText(url: string): Promise<string> {
  const f = await getVidlinkFetcher();
  const r = await f(url, {
    headers: { 'User-Agent': UA, Referer: VIDLINK_BASE + '/' },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

async function buildVidlinkSandboxLive(): Promise<(id: string) => string> {
  const f = await getVidlinkFetcher();
  const html = await getVidlinkText(`${VIDLINK_BASE}/movie/550`);
  const chunks = [...new Set(html.match(/\/_next\/static\/chunks\/[\w%./-]+?\.js/g) || [])].filter(
    (p) => !/\/(webpack|polyfills|main-app)-/.test(p)
  );
  const [wasm, sources] = await Promise.all([
    f(`${VIDLINK_BASE}/fu.wasm`, {
      headers: { 'User-Agent': UA, Referer: VIDLINK_BASE + '/' },
      signal: AbortSignal.timeout(8000),
    }).then((r) => {
      if (!r.ok) throw new Error(`fu.wasm HTTP ${r.status}`);
      return r.arrayBuffer();
    }),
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

  let adv: ((id: string) => string) | null = null;
  const noop = () => {};
  ctx.document = { readyState: 'complete', createElement: () => ({ style: {} }) };
  ctx.window.addEventListener = ctx.addEventListener = noop;
  ctx.navigator = { userAgent: UA };
  ctx.location = { href: VIDLINK_BASE + '/movie/550', hostname: 'vidlink.pro' };
  ctx.process = undefined;
  ctx.require = undefined;
  ctx.module = undefined;
  ctx.Buffer = Buffer;
  ctx.fs = {
    constants: { O_WRONLY: 1, O_RDWR: 2, O_CREAT: 64, O_TRUNC: 512, O_APPEND: 1024, O_EXCL: 128 },
    writeSync(_fd: number, buf: Uint8Array) {
      return buf?.length || 0;
    },
    write(_fd: number, buf: Uint8Array, _off: number, len: number, _pos: unknown, cb?: (err: null, written: number) => void) {
      const written = len ?? buf?.length ?? 0;
      if (typeof cb === 'function') cb(null, written);
      return written;
    },
  };

  vm.runInContext(wasmExec, ctx);

  const modCache: Record<string, { exports: any }> = {};
  const req = (id: string) => {
    if (modCache[id]) return modCache[id].exports;
    const mod = { exports: {} as any };
    modCache[id] = mod;
    modules[id](mod, mod.exports, req);
    return mod.exports;
  };
  const sodiumMod = req(VIDLINK_SODIUM_MODULE);
  const sodium = sodiumMod?.default || sodiumMod;
  if (sodium?.ready) await sodium.ready;
  ctx.globalThis.sodium = sodium;
  const go = new ctx.Go();
  const inst = await WebAssembly.instantiate(wasm, go.importObject);
  go.run(inst.instance);

  for (let i = 0; i < 40; i++) {
    const k = Object.keys(ctx).find((x) => {
      try {
        return typeof ctx[x] === 'function' && /adv/i.test(x);
      } catch {
        return false;
      }
    });
    if (k && typeof ctx[k] === 'function') {
      adv = ctx[k];
      break;
    }
    await new Promise((r) => setTimeout(r, 25));
  }
  if (!adv) throw new Error('vidlink encoder symbol not found');
  return adv;
}

// Primary boot: bundled 4texas4/movie-scraper WASM pair (vendored in
// ./vidlinkRepo: fu.wasm + script.js Dm runtime) with libsodium global,
// exactly as that repo's api/index.js does. Version-matched pair, no
// live-site chunk scraping. Falls back to the live-site boot below.
async function buildVidlinkSandboxFromRepo(): Promise<(id: string) => string> {
  const fs = await import('node:fs');
  const pathMod = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const baseDir = pathMod.dirname(fileURLToPath(import.meta.url));
  const script = fs.readFileSync(pathMod.join(baseDir, 'vidlinkRepo', 'script.js'), 'utf8');
  const wasm = fs.readFileSync(pathMod.join(baseDir, 'vidlinkRepo', 'fu.wasm'));

  let sodium: any = null;
  try {
    const spec = 'libsodium' + '-wrappers';
    const s: any = await import(spec);
    sodium = s?.default || s;
    if (sodium?.ready) await sodium.ready;
  } catch {}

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
  ctx.sodium = sodium;
  ctx.document = { readyState: 'complete', createElement: () => ({ style: {} }), body: { appendChild: () => {} } };
  ctx.navigator = { userAgent: UA };
  ctx.location = { href: VIDLINK_BASE + '/movie/550', hostname: 'vidlink.pro' };
  ctx.process = undefined;
  ctx.require = undefined;
  ctx.module = undefined;
  ctx.Buffer = Buffer;
  ctx.fs = {
    constants: { O_WRONLY: 1, O_RDWR: 2, O_CREAT: 64, O_TRUNC: 512, O_APPEND: 1024, O_EXCL: 128 },
    writeSync(_fd: number, buf: Uint8Array) {
      return buf?.length || 0;
    },
    write(_fd: number, buf: Uint8Array, _off: number, len: number, _pos: unknown, cb?: (err: null, written: number) => void) {
      const written = len ?? buf?.length ?? 0;
      if (typeof cb === 'function') cb(null, written);
      return written;
    },
  };
  vm.createContext(ctx);
  vm.runInContext(script, ctx);
  const DmCtor = ctx.Dm || ctx.Go;
  if (typeof DmCtor !== 'function') throw new Error('repo Dm ctor not found');
  const go = new DmCtor();
  const inst = await WebAssembly.instantiate(wasm, go.importObject);
  go.run(inst.instance);
  await new Promise((r) => setTimeout(r, 800));

  let adv: ((id: string) => unknown) | null = null;
  for (let i = 0; i < 40 && !adv; i++) {
    const k = Object.keys(ctx).find((x) => {
      try {
        return typeof ctx[x] === 'function' && /adv/i.test(x);
      } catch {
        return false;
      }
    });
    if (k && typeof ctx[k] === 'function') adv = ctx[k];
    else await new Promise((r) => setTimeout(r, 25));
  }
  if (!adv) throw new Error('repo getAdv not found');
  const advFn = adv;
  return (id: string) => {
    try {
      const t = advFn(String(id));
      return t == null ? '' : String(t);
    } catch {
      return '';
    }
  };
}

async function buildVidlinkSandbox(): Promise<(id: string) => string> {
  try {
    return await buildVidlinkSandboxFromRepo();
  } catch {
    return buildVidlinkSandboxLive();
  }
}

async function getVidlinkEncoder(): Promise<(id: string) => string> {
  if (!vidlinkSandbox || Date.now() >= vidlinkSandboxExpiry) {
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
    const page =
      type === 'tv' ? `${VIDLINK_BASE}/tv/${tmdbId}/${season}/${episode}` : `${VIDLINK_BASE}/movie/${tmdbId}`;
    const f = await getVidlinkFetcher();
    const r = await f(api, {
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
      const out: Partial<MovieStream> = /^(hevc|h265|hvc1|hev1)$/i.test(codec || '')
        ? { providerName: 'VidLink (HEVC)' }
        : {};
      try {
        if (/\.hakunaymatata\.com$/.test(new URL(url).hostname)) {
          return { ...out, headers: { ...h, 'User-Agent': 'okhttp/4.12.0', Referer: null } };
        }
      } catch {}
      return h && Object.keys(h).length ? { ...out, headers: h } : out;
    };

    const isPlayableDirectUrl = (u: unknown): u is string =>
      typeof u === 'string' &&
      /^https?:\/\//i.test(u) &&
      !/\.html?(?:$|\?|\/)|\/info\/|fzmovies\./i.test(u);

    if (stream.type === 'hls' && isPlayableDirectUrl(stream.playlist)) {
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
        .filter(([, q]: [string, any]) => isPlayableDirectUrl(q?.url))
        .sort(([a], [b]) => (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0))
        .map(([q, v]: [string, any]) => {
          const qNorm = /4k|2160/i.test(q) ? '4K (2160p)' : /^\d+$/.test(q) ? `${q}p` : q;
          return {
            provider: 'vidlink',
            providerName: `VidLink ${qNorm}`,
            url: v.url,
            type: 'file' as const,
            quality: qNorm,
            ...(captions.length ? { captions } : {}),
            ...withHeaders(v.url, { ...(stream.headers || {}), ...(v.headers || {}) }, v.codecName),
          };
        });
    }
    return [];
  } catch {
    return [];
  }
}

export const VIDLINK_PROVIDER: ProviderTask = {
  id: 'vidlink',
  name: 'VidLink',
  timeout: 100000,
  extract: vidlinkExtract,
};
