// Port of https://github.com/cool-dev-guy/vidsrc.ts
// Implements the vidsrc.net embed -> serversList -> /rcp/ -> /prorcp/ -> decrypt flow
// with zero external DOM dependencies (works in both Node/Express and edge runtimes).

import type { MovieStream, ProviderTask } from './x8rrMoviesEngine';
import { isValidMediaUrl } from './x8rrExtractors';

export const VIDSRC_TS_MIRRORS = [
  'https://vidsrc.net',
  'https://vidsrc.sh',
  'https://vidsrc.me',
  'https://vidsrc.io',
  'https://vidsrc2.ru',
  'https://vidsrc.ir',
  'https://vidsrc.tw',
] as const;

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const CACHE_TTL_MS = 15 * 60 * 1000;
const streamCache = new Map<string, { at: number; streams: MovieStream[] }>();

export interface VidsrcTsServer {
  name: string | null;
  dataHash: string | null;
}

export interface VidsrcTsAPIResponse {
  name: string | null;
  image: string | null;
  mediaId: string | null;
  stream: string | null;
  referer: string;
}

interface RCPResponse {
  metadata: {
    image: string;
  };
  data: string;
}

// ---------- Safe base64 helper (Node + Web + Workers) ----------

function decodeBase64(input: string): string {
  if (typeof atob === 'function') {
    return atob(input);
  }
  return Buffer.from(input, 'base64').toString('binary');
}

// ---------- Port of src/helpers/decoder.ts ----------

function SqmOaLsKHv7vWtli(value: string): string {
  // Original browser code created a Blob URL on window; return the decoded text safely in server contexts.
  return value;
}

function bMGyx71TzQLfdonN(input: string): string {
  if (typeof input !== 'string') {
    throw new TypeError('Internal error');
  }
  const chunkSize = 3;
  const chunks: string[] = [];
  for (let i = 0; i < input.length; i += chunkSize) {
    chunks.push(input.slice(i, i + chunkSize));
  }
  return chunks.reverse().join('');
}

function Iry9MQXnLs(input: string): string {
  const key = 'pWB9V)[*4I`nJpp?ozyB~dbr9yt!_n4u';
  const pairs = input.match(/.{1,2}/g) || [];
  const hexDecoded = pairs.map((p) => String.fromCharCode(parseInt(p, 16))).join('');
  let xored = '';
  for (let i = 0; i < hexDecoded.length; i++) {
    xored += String.fromCharCode(hexDecoded.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  let shifted = '';
  for (let i = 0; i < xored.length; i++) {
    shifted += String.fromCharCode(xored.charCodeAt(i) - 3);
  }
  return decodeBase64(shifted);
}

function IGLImMhWrI(input: string): string {
  const rev = input.split('').reverse().join('');
  const rot = rev.replace(/[a-zA-Z]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) + (ch.toLowerCase() < 'n' ? 13 : -13))
  );
  const revBack = rot.split('').reverse().join('');
  return decodeBase64(revBack);
}

function GTAxQyTyBx(input: string): string {
  const rev = input.split('').reverse().join('');
  let everyOther = '';
  for (let i = 0; i < rev.length; i += 2) {
    everyOther += rev[i];
  }
  return decodeBase64(everyOther);
}

function C66jPHx8qu(input: string): string {
  const rev = input.split('').reverse().join('');
  const key = 'X9a(O;FMV2-7VO5x;Ao :dN1NoFs?j,';
  const pairs = rev.match(/.{1,2}/g) || [];
  const hexDecoded = pairs.map((p) => String.fromCharCode(parseInt(p, 16))).join('');
  let out = '';
  for (let i = 0; i < hexDecoded.length; i++) {
    out += String.fromCharCode(hexDecoded.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

function MyL1IRSfHe(input: string): string {
  const rev = input.split('').reverse().join('');
  let shifted = '';
  for (let i = 0; i < rev.length; i++) {
    shifted += String.fromCharCode(rev.charCodeAt(i) - 1);
  }
  let out = '';
  for (let i = 0; i < shifted.length; i += 2) {
    out += String.fromCharCode(parseInt(shifted.substr(i, 2), 16));
  }
  return out;
}

function detdj7JHiK(input: string): string {
  const sliced = input.slice(10, -16);
  const key = '3SAY~#%Y(V%>5d/Yg"$G[Lh1rK4a;7ok';
  const decoded = decodeBase64(sliced);
  const repeatedKey = key.repeat(Math.ceil(decoded.length / key.length)).substring(0, decoded.length);
  let out = '';
  for (let i = 0; i < decoded.length; i++) {
    out += String.fromCharCode(decoded.charCodeAt(i) ^ repeatedKey.charCodeAt(i));
  }
  return out;
}

const CAESAR_MAP: Record<string, string> = {
  x: 'a', y: 'b', z: 'c', a: 'd', b: 'e', c: 'f', d: 'g', e: 'h', f: 'i', g: 'j', h: 'k', i: 'l', j: 'm',
  k: 'n', l: 'o', m: 'p', n: 'q', o: 'r', p: 's', q: 't', r: 'u', s: 'v', t: 'w', u: 'x', v: 'y', w: 'z',
  X: 'A', Y: 'B', Z: 'C', A: 'D', B: 'E', C: 'F', D: 'G', E: 'H', F: 'I', G: 'J', H: 'K', I: 'L', J: 'M',
  K: 'N', L: 'O', M: 'P', N: 'Q', O: 'R', P: 'S', Q: 'T', R: 'U', S: 'V', T: 'W', U: 'X', V: 'Y', W: 'Z',
};

function nZlUnj2VSo(input: string): string {
  return input.replace(/[a-zA-Z]/g, (ch) => CAESAR_MAP[ch] ?? ch);
}

function urlSafeB64Shift(input: string, shift: number): string {
  const rev = input.split('').reverse().join('');
  const b64 = rev.replace(/-/g, '+').replace(/_/g, '/');
  const decoded = decodeBase64(b64);
  let out = '';
  for (let i = 0; i < decoded.length; i++) {
    out += String.fromCharCode(decoded.charCodeAt(i) - shift);
  }
  return out;
}

function laM1dAi3vO(input: string): string {
  return urlSafeB64Shift(input, 5);
}

function GuxKGDsA2T(input: string): string {
  return urlSafeB64Shift(input, 7);
}

function LXVUMCoAHJ(input: string): string {
  return urlSafeB64Shift(input, 3);
}

export function decrypt(param: string, type: string): string | null {
  try {
    switch (type) {
      case 'LXVUMCoAHJ': return LXVUMCoAHJ(param);
      case 'GuxKGDsA2T': return GuxKGDsA2T(param);
      case 'laM1dAi3vO': return laM1dAi3vO(param);
      case 'nZlUnj2VSo': return nZlUnj2VSo(param);
      case 'Iry9MQXnLs': return Iry9MQXnLs(param);
      case 'IGLImMhWrI': return IGLImMhWrI(param);
      case 'GTAxQyTyBx': return GTAxQyTyBx(param);
      case 'C66jPHx8qu': return C66jPHx8qu(param);
      case 'MyL1IRSfHe': return MyL1IRSfHe(param);
      case 'detdj7JHiK': return detdj7JHiK(param);
      case 'SqmOaLsKHv7vWtli': return SqmOaLsKHv7vWtli(param);
      case 'bMGyx71TzQLfdonN': return bMGyx71TzQLfdonN(param);
      default: return null;
    }
  } catch {
    return null;
  }
}

// ---------- HTTP client (impit Chrome TLS in Node, fetch fallback) ----------

let impitClientPromise: Promise<{ fetch: typeof fetch } | null> | null = null;
async function getHttpClient(): Promise<{ fetch: typeof fetch } | null> {
  if (typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined') {
    return null;
  }
  if (!impitClientPromise) {
    impitClientPromise = (async () => {
      try {
        const proxyUrl =
          (typeof process !== 'undefined' && (process.env.VIDSRC_PROXY_URL || process.env.VIXSRC_PROXY_URL)) ||
          undefined;
        const { Impit } = await import('impit');
        return new Impit({
          browser: 'chrome',
          ignoreTlsErrors: true,
          ...(proxyUrl ? { proxyUrl } : {}),
        }) as unknown as { fetch: typeof fetch };
      } catch {
        return null;
      }
    })();
  }
  return impitClientPromise;
}

async function httpGet(url: string, headers: Record<string, string>, timeoutMs = 8000): Promise<Response> {
  const client = await getHttpClient();
  const fn = client ? client.fetch.bind(client) : fetch;
  try {
    return await fn(url, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (client) {
      return await fetch(url, {
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
    }
    throw err;
  }
}

// ---------- Zero-dependency HTML helpers matching cool-dev-guy/vidsrc.ts ----------

function isParkedHtml(html: string): boolean {
  return /router\.parklogic\.com/i.test(html) || /<title>\s*Redirecting\.\.\.\s*<\/title>/i.test(html);
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '').trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractElementTextById(html: string, id: string): string | null {
  if (!id) return null;
  const re = new RegExp(`<([a-z0-9]+)[^>]*\\bid=["']${escapeRegex(id)}["'][^>]*>([\\s\\S]*?)<\\/\\1>`, 'i');
  const match = html.match(re);
  return match ? match[2].trim() : null;
}

function serversLoad(html: string, fallbackOrigin: string): { servers: VidsrcTsServer[]; title: string; baseDom: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : '';

  const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  let baseDom = fallbackOrigin;
  if (iframeMatch?.[1]) {
    try {
      const rawSrc = iframeMatch[1].trim();
      baseDom = new URL(rawSrc.startsWith('//') ? `https:${rawSrc}` : rawSrc).origin || fallbackOrigin;
    } catch {}
  }

  const servers: VidsrcTsServer[] = [];
  const serverRegex = /<([a-z0-9]+)[^>]*class=["'][^"']*\bserver\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = serverRegex.exec(html)) !== null) {
    const tag = m[0];
    const hashMatch = tag.match(/data-hash=["']([^"']+)["']/i);
    if (!hashMatch?.[1]) continue;
    servers.push({
      name: stripTags(m[2]) || null,
      dataHash: hashMatch[1],
    });
  }

  // Also support elements with data-hash directly if class markup shifted
  if (!servers.length) {
    const fallbackRegex = /<[^>]*data-hash=["']([^"']+)["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/gi;
    while ((m = fallbackRegex.exec(html)) !== null) {
      servers.push({
        name: stripTags(m[2]) || null,
        dataHash: m[1],
      });
    }
  }

  return { servers, title, baseDom };
}

function rcpGrabber(html: string): RCPResponse | null {
  const match = html.match(/src:\s*['"]([^'"]+)['"]/);
  if (!match?.[1]) return null;
  return {
    metadata: { image: '' },
    data: match[1],
  };
}

async function PRORCPhandler(baseDom: string, prorcp: string): Promise<string | null> {
  const cleanProrcp = prorcp.replace(/^\/prorcp\//, '').replace(/^\/+/, '');
  if (!cleanProrcp) return null;

  const prorcpRes = await httpGet(`${baseDom}/prorcp/${cleanProrcp}`, {
    'User-Agent': CHROME_UA,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    Referer: `${baseDom}/`,
  });
  if (!prorcpRes.ok) return null;
  const prorcpHtml = await prorcpRes.text();

  const scripts = prorcpHtml.match(/<script\s+src="\/([^"]*\.js)\?_=([^"]*)"><\/script>/gm);
  if (!scripts?.length) {
    const direct = prorcpHtml.match(/https?:\/\/[^"'`\s<>\\)]+\.m3u8(?:\?[^"'`\s<>\\)]*)?/i)?.[0];
    return direct || null;
  }

  const lastScript = scripts[scripts.length - 1];
  const chosenScript =
    lastScript.includes('cpt.js') && scripts.length >= 2 ? scripts[scripts.length - 2] : lastScript;
  const scriptPath = chosenScript.replace(/.*src="\/([^"]*\.js)\?_=([^"]*)".*/, '$1?_=$2');
  if (!scriptPath || scriptPath === chosenScript) return null;

  const jsRes = await httpGet(`${baseDom}/${scriptPath}`, {
    accept: '*/*',
    'accept-language': 'en-US,en;q=0.9',
    priority: 'u=1',
    'sec-ch-ua': '"Chromium";v="128", "Not;A=Brand";v="24", "Google Chrome";v="128"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'sec-fetch-dest': 'script',
    'sec-fetch-mode': 'no-cors',
    'sec-fetch-site': 'same-origin',
    Referer: `${baseDom}/`,
    'Referrer-Policy': 'origin',
    'User-Agent': CHROME_UA,
  });
  if (!jsRes.ok) return null;
  const jsCode = await jsRes.text();

  const decryptMatches = jsCode.match(/{}\}window\[([^"]+)\("([^"]+)"\)/);
  if (!decryptMatches || decryptMatches.length < 3) return null;

  const fnName = decryptMatches[1].trim();
  const arg = decryptMatches[2].trim();
  const id = decrypt(arg, fnName);
  if (!id) return null;

  const encodedText = extractElementTextById(prorcpHtml, id);
  if (!encodedText) return null;

  return decrypt(encodedText, arg);
}

function extractPlayableUrls(raw: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  const out = new Set<string>();
  const unescaped = trimmed.replace(/\\\//g, '/');

  for (const part of unescaped.split(/\s+or\s+/i)) {
    const candidate = part.trim();
    if (isValidMediaUrl(candidate)) out.add(candidate);
  }
  const matches = unescaped.match(/https?:\/\/[^"'`\s<>\\)]+\.(?:m3u8|mp4)(?:\?[^"'`\s<>\\)]*)?/gi) || [];
  for (const m of matches) {
    if (isValidMediaUrl(m)) out.add(m);
  }
  return [...out];
}

// ---------- Live VidSrc.buzz / VidEm.buzz fallback (no Turnstile gate) ----------

async function scrapeVidsrcBuzzMirrors(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number,
  episode?: number
): Promise<MovieStream[]> {
  const MIRRORS = ['https://vidsrc.buzz', 'https://videm.buzz'];
  const path =
    type === 'tv'
      ? `/embed/tv/${tmdbId}/${Math.max(1, Number(season) || 1)}/${Math.max(1, Number(episode) || 1)}`
      : `/embed/movie/${tmdbId}`;

  for (const base of MIRRORS) {
    try {
      const embedUrl = `${base}${path}`;
      const resp = await httpGet(embedUrl, {
        'User-Agent': CHROME_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        Referer: 'https://www.2embed.cc/',
      }, 7000);
      if (!resp.ok) continue;
      const html = await resp.text();
      const qStart = html.indexOf('var Q =');
      if (qStart < 0) continue;
      const open = html.indexOf('{', qStart);
      if (open < 0) continue;
      let q: any = null;
      let depth = 0;
      let inStr = false;
      let esc = false;
      for (let j = open; j < html.length; j++) {
        const ch = html[j];
        if (inStr) {
          if (esc) esc = false;
          else if (ch === '\\') esc = true;
          else if (ch === '"') inStr = false;
        } else if (ch === '"') inStr = true;
        else if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) {
            try { q = JSON.parse(html.slice(open, j + 1)); } catch {}
            break;
          }
        }
      }
      const servers: Array<{ name?: string; ref?: string; lang?: string | null; flag?: string | null }> = q?.ssr?.servers || [];
      if (!q?.t || !servers.length) continue;

      const englishOnly = servers.filter((s) => {
        const nameStr = String(s.name || '');
        const langStr = String(s.lang || '');
        const flagStr = String(s.flag || '').trim().toLowerCase();
        if (/\b(spanish|espanol|french|german|hindi|italian|portuguese|russian|arabic|chinese|japanese|korean|turkish)\b/i.test(`${nameStr} ${langStr}`)) {
          return false;
        }
        if (flagStr && !['', 'us', 'gb', 'uk', 'ca', 'au', 'nz', 'ie', 'en', 'usa'].includes(flagStr)) {
          return false;
        }
        return Boolean(s.ref);
      });
      if (!englishOnly.length) continue;

      const api = `${base}/pl/api.php`;
      const refs = englishOnly.slice(0, 6).map((s) => s.ref!).join(',');
      const raceRes = await httpGet(`${api}?a=race&refs=${encodeURIComponent(refs)}`, {
        'User-Agent': CHROME_UA,
        Accept: 'application/json, text/plain, */*',
        Referer: embedUrl,
        Origin: base,
      }, 6500);
      const raceJson: any = raceRes.ok ? await raceRes.json().catch(() => null) : null;
      const cands: Array<{ ref: string; url: string; type?: string }> = Array.isArray(raceJson?.cands) ? raceJson.cands : [];
      const haveRefs = new Set(cands.map((c) => c.ref));
      const missing = englishOnly.filter((s) => s.ref && !haveRefs.has(s.ref)).slice(0, 6);
      const minted = await Promise.all(
        missing.map(async (s) => {
          try {
            const mr = await httpGet(`${api}?a=play&ref=${encodeURIComponent(s.ref!)}&t=${encodeURIComponent(q.t)}`, {
              'User-Agent': CHROME_UA,
              Accept: 'application/json, text/plain, */*',
              Referer: embedUrl,
              Origin: base,
            }, 6500);
            const mj: any = mr.ok ? await mr.json().catch(() => null) : null;
            return mj?.url ? { ref: s.ref!, url: String(mj.url), type: mj.type ? String(mj.type) : undefined } : null;
          } catch {
            return null;
          }
        })
      );

      const out: MovieStream[] = [];
      const seen = new Set<string>();
      for (const c of [...cands, ...minted.filter((x): x is NonNullable<typeof x> => Boolean(x))]) {
        let abs = '';
        try { abs = new URL(c.url, `${base}/`).href; } catch { continue; }
        if (!isValidMediaUrl(abs) || seen.has(abs)) continue;
        seen.add(abs);
        out.push({
          url: abs,
          type: c.type === 'mp4' || /\.mp4(\?|$)/i.test(abs) ? 'file' : 'hls',
          provider: 'vidsrc-ts',
          providerName: `VidSrc (${new URL(base).hostname})`,
          englishVerified: true,
          headers: { Referer: embedUrl, Origin: base },
        });
      }
      if (out.length > 0) return out;
    } catch {}
  }
  return [];
}

// ---------- Exported vidsrc.ts API ----------

export async function tmdbScrape(
  tmdbId: string,
  type: 'movie' | 'tv',
  season?: number,
  episode?: number
): Promise<VidsrcTsAPIResponse[]> {
  if (season && episode && type === 'movie') {
    throw new Error('Invalid Data.');
  }
  const cleanId = String(tmdbId || '').trim();
  if (!/^\d+$/.test(cleanId)) return [];

  const path =
    type === 'movie'
      ? `/embed/movie?tmdb=${cleanId}`
      : `/embed/tv?tmdb=${cleanId}&season=${Math.max(1, Number(season) || 1)}&episode=${Math.max(1, Number(episode) || 1)}`;

  for (const mirror of VIDSRC_TS_MIRRORS) {
    try {
      const embedUrl = `${mirror}${path}`;
      const embedRes = await httpGet(embedUrl, {
        'User-Agent': CHROME_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        Referer: `${mirror}/`,
      }, 5000);
      if (!embedRes.ok) continue;

      const embedHtml = await embedRes.text();
      if (!embedHtml || isParkedHtml(embedHtml)) continue;

      const { servers, title, baseDom } = serversLoad(embedHtml, mirror);
      if (!servers.length) continue;

      const rcpResults = await Promise.allSettled(
        servers.map(async (srv) => {
          if (!srv.dataHash) return null;
          const rcpRes = await httpGet(`${baseDom}/rcp/${srv.dataHash}`, {
            'User-Agent': CHROME_UA,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            Referer: `${embedUrl}`,
          }, 5500);
          if (!rcpRes.ok) return null;
          return rcpGrabber(await rcpRes.text());
        })
      );

      const apiResponse: VidsrcTsAPIResponse[] = [];
      for (const settled of rcpResults) {
        if (settled.status !== 'fulfilled' || !settled.value) continue;
        const item = settled.value;
        if (item.data.startsWith('/prorcp/')) {
          try {
            const stream = await PRORCPhandler(baseDom, item.data);
            if (stream) {
              apiResponse.push({
                name: title || null,
                image: item.metadata.image || null,
                mediaId: cleanId,
                stream,
                referer: baseDom,
              });
            }
          } catch {}
        }
      }

      if (apiResponse.length > 0) return apiResponse;
    } catch {}
  }

  return [];
}

export async function vidsrcTsExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const cleanId = String(tmdbId || '').trim();
  if (!/^\d+$/.test(cleanId)) return [];
  const s = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const e = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cacheKey = `${type}:${cleanId}:${s ?? ''}:${e ?? ''}`;

  const hit = streamCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return hit.streams;
  }

  try {
    // Run live VidSrc Buzz/VidEm mirrors in parallel with classic vidsrc.ts rcp/prorcp scraping
    const [buzzResult, classicItems] = await Promise.all([
      scrapeVidsrcBuzzMirrors(type, cleanId, s, e).catch(() => [] as MovieStream[]),
      tmdbScrape(cleanId, type, s, e).catch(() => [] as VidsrcTsAPIResponse[]),
    ]);

    const streams: MovieStream[] = [];
    const seen = new Set<string>();

    for (const item of classicItems) {
      const urls = extractPlayableUrls(item.stream);
      for (const url of urls) {
        if (seen.has(url)) continue;
        seen.add(url);
        streams.push({
          url,
          type: /\.mp4(\?|$)/i.test(url) ? 'file' : 'hls',
          provider: 'vidsrc-ts',
          providerName: 'VidSrc',
          headers: {
            Referer: `${item.referer}/`,
            Origin: item.referer,
          },
        });
      }
    }

    for (const bs of buzzResult) {
      if (seen.has(bs.url)) continue;
      seen.add(bs.url);
      streams.push(bs);
    }

    if (streams.length > 0) {
      streamCache.set(cacheKey, { at: Date.now(), streams });
    }
    return streams;
  } catch {
    return [];
  }
}

export const VIDSRC_TS_PROVIDER: ProviderTask = {
  id: 'vidsrc-ts',
  name: 'VidSrc',
  timeout: 18000,
  extract: vidsrcTsExtract,
};
