import {
  isEnglishLanguageTag,
  isSuspectHscowCamUrl,
  isValidMediaUrl,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './providers';

const PROMOX_BASE = 'https://promox.vidnest.fun';
const PROMOX_SECRET = 'K3p8vQ2mX9rL5wZ0fN7bG1sH4tJ6dC9_y8S3wM1nQ5pL2';
const VIDNEST_ORIGIN = 'https://vidnest.fun';

let impitClientPromise: Promise<{ fetch: typeof fetch } | null> | null = null;
async function getPromoxClient(): Promise<{ fetch: typeof fetch } | null> {
  if (typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined') {
    return null;
  }
  if (!impitClientPromise) {
    impitClientPromise = (async () => {
      try {
        const { Impit } = await import('impit');
        return new Impit({ browser: 'chrome', ignoreTlsErrors: true, timeout: 10000 }) as unknown as {
          fetch: typeof fetch;
        };
      } catch {
        return null;
      }
    })();
  }
  return impitClientPromise;
}

function makeNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function decryptPromox(d: string, n: string): Promise<any> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${n}|${PROMOX_SECRET}`));
  const key = await crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['decrypt']);
  let b64 = d.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const bin = atob(b64);
  const raw = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, key, raw.subarray(12));
  return JSON.parse(new TextDecoder().decode(plain));
}

const promoxResponseCache = new Map<string, { at: number; promise: Promise<any> }>();

export async function fetchPromoxEndpoint(pathWithQuery: string): Promise<any> {
  const hit = promoxResponseCache.get(pathWithQuery);
  if (hit && Date.now() - hit.at < 45_000) return hit.promise;
  const p = (async () => {
    try {
      const sep = pathWithQuery.includes('?') ? '&' : '?';
      const url = `${PROMOX_BASE}${pathWithQuery}${sep}_n=${encodeURIComponent(makeNonce())}`;
      const client = await getPromoxClient();
      const fn = client ? client.fetch.bind(client) : fetch;
      const r = await fn(url, {
        headers: {
          Referer: `${VIDNEST_ORIGIN}/`,
          Origin: VIDNEST_ORIGIN,
          Accept: 'application/json, text/plain, */*',
        },
        signal: AbortSignal.timeout(9000),
      });
      if (!r.ok) return null;
      const json: any = await r.json().catch(() => null);
      if (!json) return null;
      if (json.d && json.n) return await decryptPromox(String(json.d), String(json.n));
      return json;
    } catch {
      return null;
    }
  })();
  promoxResponseCache.set(pathWithQuery, { at: Date.now(), promise: p });
  if (promoxResponseCache.size > 300) {
    const oldest = promoxResponseCache.keys().next().value;
    if (oldest) promoxResponseCache.delete(oldest);
  }
  return p;
}

function cleanHeaders(raw: Record<string, any> | undefined): Record<string, string | null> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k).trim();
    if (!key) continue;
    if (v === null) out[key] = null;
    else if (v !== undefined) out[key] = String(v).trim();
  }
  return Object.keys(out).length ? out : undefined;
}

function isPlayableDirectUrl(u: unknown): u is string {
  if (!isValidMediaUrl(u)) return false;
  if (isSuspectHscowCamUrl(u)) return false;
  if (/\.html?(?:$|\?|\/)|\/info\/|fzmovies\.|dash-mpd|\.mpd(\?|$)/i.test(u)) return false;
  return true;
}

function normalizeQualityLabel(q?: unknown): string | undefined {
  const s = String(q || '').trim().toLowerCase();
  if (!s || s === 'auto' || s === 'unknown') return undefined;
  if (/4k|2160/.test(s)) return '4K (2160p)';
  const m = s.match(/(\d{3,4})/);
  if (m) {
    const num = Number(m[1]);
    if (num >= 2160) return '4K (2160p)';
    return `${num}p`;
  }
  return undefined;
}

function normalizeCaptions(raw: any[] | undefined, sourceId: string): MovieCaption[] {
  if (!Array.isArray(raw)) return [];
  const out: MovieCaption[] = [];
  for (let i = 0; i < raw.length && out.length < 24; i++) {
    const c = raw[i];
    const rawUrl = c?.url || c?.file;
    if (!rawUrl || !/^https?:\/\//i.test(String(rawUrl))) continue;
    const label = String(c.label || c.language || c.lang || c.name || 'English');
    const isEnglish = /^(en|eng|english)$/i.test(String(c.lang || c.language || '').toLowerCase()) || /\benglish\b/i.test(label);
    out.push({
      id: String(c.id || `${sourceId}-cap-${i}`),
      url: String(rawUrl),
      label: isEnglish && !/\benglish\b/i.test(label) ? `English (${label})` : label,
      lang: String(c.lang || c.language || (isEnglish ? 'en' : 'und')).toLowerCase().slice(0, 3),
      source: sourceId,
      release: 'FlixHQ Stream Synced',
    });
  }
  return out;
}

function expandMultiQualityWorkerUrl(url: string, providerId: string, providerName: string, captions: MovieCaption[], headers?: Record<string, string | null>): MovieStream[] {
  const out: MovieStream[] = [];
  try {
    const m = url.match(/\/hls\/([A-Za-z0-9+/_=-]+)\/master\.m3u8/i);
    if (m) {
      let b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const decoded = JSON.parse(atob(b64));
      if (Array.isArray(decoded?.v)) {
        for (const item of decoded.v) {
          const q = normalizeQualityLabel(item?.q);
          if (item?.u && isPlayableDirectUrl(String(item.u)) && (q === '4K (2160p)' || q === '1080p' || q === '720p')) {
            const expandedUrl = String(item.u).trim();
            let expandedHeaders: Record<string, string | null> = headers || { Referer: `${VIDNEST_ORIGIN}/`, Origin: VIDNEST_ORIGIN };
            try {
              if (new URL(expandedUrl).host.endsWith('vidnest.fun')) {
                expandedHeaders = { Referer: null, Origin: null };
              }
            } catch {}
            out.push({
              url: expandedUrl,
              type: 'hls',
              quality: q,
              provider: `${providerId}-${q.includes('4K') ? '4k' : q}`,
              providerName: `${providerName} ${q}`,
              englishVerified: true,
              headers: expandedHeaders,
              ...(captions.length ? { captions } : {}),
            });
          }
        }
      }
    }
  } catch {}
  return out;
}

export function parseGenericPayload(
  payload: any,
  providerId: string,
  providerName: string,
  fallbackHeaders: Record<string, string | null> = { Referer: `${VIDNEST_ORIGIN}/`, Origin: VIDNEST_ORIGIN }
): MovieStream[] {
  if (!payload || typeof payload !== 'object') return [];
  const inner = payload.data?.stream ? payload.data.stream : payload.stream ? payload.stream : payload;
  const rawSubsPool =
    payload.tracks ||
    payload.subtitles ||
    inner.tracks ||
    inner.subtitles ||
    payload.captions ||
    inner.captions ||
    payload.data?.tracks ||
    payload.data?.subtitles;
  const captions = normalizeCaptions(rawSubsPool, providerId);
  const out: MovieStream[] = [];

  const pushIfValid = (rawUrl: unknown, q?: unknown, lang?: unknown, hdrs?: Record<string, any>, typeHint?: unknown, suffix?: string) => {
    if (!isPlayableDirectUrl(rawUrl)) return;
    if (!isEnglishLanguageTag(lang ? String(lang) : undefined)) return;
    const url = rawUrl.trim();
    const quality = normalizeQualityLabel(q);
    let mergedHeaders = cleanHeaders(hdrs) || fallbackHeaders;
    try {
      // Promox (VidNest) segment CDN 403s any request carrying Referer/
      // Origin; playlists and fMP4 segments both serve fine UA-only.
      if (new URL(url).host.endsWith('vidnest.fun')) mergedHeaders = { Referer: null, Origin: null };
    } catch {}
    const isFile = typeHint === 'file' || typeHint === 'mp4' || /\.(mp4|mkv|webm)(\?|$)/i.test(url);
    out.push({
      url,
      type: isFile ? 'file' : 'hls',
      ...(quality ? { quality } : {}),
      provider: suffix ? `${providerId}-${suffix}` : providerId,
      providerName: suffix ? `${providerName} ${suffix}` : providerName,
      englishVerified: /^(en|eng|english|original)$/i.test(String(lang || '').trim()) || !lang,
      headers: mergedHeaders,
      ...(captions.length ? { captions } : {}),
    });
    if (!isFile) {
      out.push(...expandMultiQualityWorkerUrl(url, providerId, providerName, captions, mergedHeaders));
    }
  };

  if (typeof inner.url === 'string') {
    pushIfValid(inner.url, inner.quality, inner.language, inner.headers, inner.type);
  }
  if (typeof inner.playlist === 'string') {
    pushIfValid(inner.playlist, inner.quality, inner.language, inner.headers, inner.type || 'hls');
  }
  if (inner.qualities && typeof inner.qualities === 'object') {
    const entries = Object.entries(inner.qualities).sort(([a], [b]) => (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0));
    for (const [qKey, qVal] of entries) {
      const v: any = qVal;
      if (v?.url && isPlayableDirectUrl(v.url)) {
        const qNorm = normalizeQualityLabel(qKey === '4k' ? '2160p' : qKey);
        pushIfValid(v.url, qNorm || qKey, v.language || inner.language, { ...(inner.headers || {}), ...(v.headers || {}) }, 'file', qNorm?.includes('4K') ? '4K' : qNorm);
      }
    }
  }
  for (const arr of [inner.sources, inner.streams, payload.sources, payload.streams]) {
    if (!Array.isArray(arr)) continue;
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!item || typeof item !== 'object') continue;
      pushIfValid(item.url || item.file, item.quality || item.resolution, item.language || item.lang, item.headers || inner.headers, item.type);
    }
  }
  return out;
}

function mediaPath(basePath: string, type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): string {
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  return type === 'tv' ? `${basePath}/tv/${tmdbId}/${s}/${e}` : `${basePath}/movie/${tmdbId}`;
}

export async function fetchFlixHqCaptions(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieCaption[]> {
  const cleanTmdb = String(tmdbId || '').trim();
  if (!/^\d+$/.test(cleanTmdb)) return [];
  try {
    const data = await fetchPromoxEndpoint(mediaPath('/flixhq', type, cleanTmdb, season, episode));
    if (!data || typeof data !== 'object') return [];
    const collected: MovieCaption[] = [];
    const seenUrls = new Set<string>();
    const addFrom = (rawList: any[] | undefined) => {
      for (const c of normalizeCaptions(rawList, 'vn-flixhq')) {
        if (seenUrls.has(c.url)) continue;
        seenUrls.add(c.url);
        collected.push(c);
      }
    };
    addFrom(data.subtitles || data.captions || data.tracks);
    if (Array.isArray(data.sources)) {
      for (const src of data.sources) {
        addFrom(src?.subtitles || src?.captions || src?.tracks);
      }
    }
    // Sort English tracks first so FlixHQ Stream Synced English is always at the top
    collected.sort((a, b) => {
      const aEn = /^(en|eng|english)$/i.test(a.lang || '') || /\benglish\b/i.test(a.label || '') ? 0 : 1;
      const bEn = /^(en|eng|english)$/i.test(b.lang || '') || /\benglish\b/i.test(b.label || '') ? 0 : 1;
      return aEn - bEn;
    });
    return collected;
  } catch {
    return [];
  }
}

async function fetchFlixHqTiers(
  type: 'movie' | 'tv',
  tmdbId: string,
  season: number | string | undefined,
  episode: number | string | undefined,
  subProviderId: string,
  subProviderName: string,
  qualityFilter?: string
): Promise<MovieStream[]> {
  const data = await fetchPromoxEndpoint(mediaPath('/flixhq', type, tmdbId, season, episode));
  const streams = parseGenericPayload(data, subProviderId, subProviderName);
  if (!qualityFilter) return streams;
  const filtered = streams.filter((s) => s.quality && s.quality.toLowerCase().includes(qualityFilter.toLowerCase()));
  return filtered.length > 0 ? filtered : streams;
}

async function scrapeVidcoreOrg(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const embedUrl =
      type === 'tv'
        ? `https://vidcore.org/embed/tv/${tmdbId}/${season || 1}/${episode || 1}`
        : `https://vidcore.org/embed/movie/${tmdbId}`;
    const r = await fetch(embedUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36' },
      signal: AbortSignal.timeout(4500),
    });
    if (r.ok) {
      const html = await r.text();
      const m3u8Matches = html.match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/gi);
      if (m3u8Matches && m3u8Matches.length > 0) {
        return m3u8Matches.filter(isValidMediaUrl).map((u, i) => ({
          url: u,
          type: 'hls' as const,
          provider: 'vidcore',
          providerName: `VidCore ${i > 0 ? i + 1 : 'Direct'}`,
          headers: { Referer: 'https://vidcore.org/', Origin: 'https://vidcore.org' },
        }));
      }
    }
  } catch {}
  // Direct HLS stream fallback without direct embeds or 403s
  const data = await fetchPromoxEndpoint(mediaPath('/flixhq', type, tmdbId, season, episode));
  return parseGenericPayload(data, 'vidcore', 'VidCore');
}

export const VIDNEST_PROVIDERS: ProviderTask[] = [
  {
    id: 'vn-flixhq',
    name: 'FlixHQ 4K/HD',
    timeout: 12000,
    extract: async (type, tmdbId, season, episode) => {
      const data = await fetchPromoxEndpoint(mediaPath('/flixhq', type, tmdbId, season, episode));
      return parseGenericPayload(data, 'vn-flixhq', 'FlixHQ');
    },
  },
  {
    id: 'vn-flixhq-4k',
    name: 'FlixHQ 4K Ultra HD',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-flixhq-4k', 'FlixHQ 4K', '4k'),
  },
  {
    id: 'vn-flixhq-1080p',
    name: 'FlixHQ 1080p Full HD',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-flixhq-1080p', 'FlixHQ 1080p', '1080p'),
  },
  {
    id: 'vn-flixhq-720p',
    name: 'FlixHQ 720p HD',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-flixhq-720p', 'FlixHQ 720p', '720p'),
  },
  {
    id: 'vn-flixhq-480p',
    name: 'FlixHQ 480p Fast',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-flixhq-480p', 'FlixHQ 480p', '480p'),
  },
  {
    id: 'vn-primesrc',
    name: 'PrimeSrc Multi',
    timeout: 14000,
    extract: async (type, tmdbId, season, episode) => {
      const baseEp = mediaPath('/primesrc', type, tmdbId, season, episode);
      const data = await fetchPromoxEndpoint(baseEp);
      if (!data) return [];
      const out = parseGenericPayload(data, 'vn-primesrc', 'PrimeSrc');
      const embeds = Array.isArray(data.embeds) ? data.embeds.slice(0, 6) : [];
      for (let i = 0; i < embeds.length; i += 3) {
        const batch = embeds.slice(i, i + 3);
        const batchRes = await Promise.all(
          batch.map(async (emb: any) => {
            const host = String(emb?.host || '').trim();
            if (!host) return [];
            const label = host.charAt(0).toUpperCase() + host.slice(1);
            const subData = await fetchPromoxEndpoint(`${baseEp}?embed=${encodeURIComponent(host)}`);
            return parseGenericPayload(subData, `vn-primesrc-${host.toLowerCase()}`, `PrimeSrc ${label}`);
          })
        );
        out.push(...batchRes.flat());
        if (out.length >= 6) break;
      }
      return out;
    },
  },
  {
    id: 'vn-primesrc-4k',
    name: 'PrimeSrc 4K Ultra HD',
    timeout: 13000,
    extract: async (type, tmdbId, season, episode) => {
      const data = await fetchPromoxEndpoint(mediaPath('/primesrc', type, tmdbId, season, episode));
      return parseGenericPayload(data, 'vn-primesrc-4k', 'PrimeSrc 4K');
    },
  },
  {
    id: 'vn-primesrc-1080p',
    name: 'PrimeSrc 1080p Full HD',
    timeout: 13000,
    extract: async (type, tmdbId, season, episode) => {
      const data = await fetchPromoxEndpoint(mediaPath('/primesrc', type, tmdbId, season, episode));
      return parseGenericPayload(data, 'vn-primesrc-1080p', 'PrimeSrc 1080p');
    },
  },
  {
    id: 'vn-primesrc-720p',
    name: 'PrimeSrc 720p HD',
    timeout: 13000,
    extract: async (type, tmdbId, season, episode) => {
      const data = await fetchPromoxEndpoint(mediaPath('/primesrc', type, tmdbId, season, episode));
      return parseGenericPayload(data, 'vn-primesrc-720p', 'PrimeSrc 720p');
    },
  },
  {
    id: 'vidcore',
    name: 'VidCore Direct',
    timeout: 12000,
    extract: scrapeVidcoreOrg,
  },
  {
    id: 'vn-vidlink',
    name: 'FlixHQ Solara',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-vidlink', 'FlixHQ Solara'),
  },
  {
    id: 'vn-yflix',
    name: 'FlixHQ Zenith',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-yflix', 'FlixHQ Zenith'),
  },
  {
    id: 'vn-rogflix',
    name: 'FlixHQ Vega',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-rogflix', 'FlixHQ Vega'),
  },
  {
    id: 'vn-vidzee',
    name: 'FlixHQ Selene',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-vidzee', 'FlixHQ Selene'),
  },
  {
    id: 'vn-ophim',
    name: 'FlixHQ Vesper',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-ophim', 'FlixHQ Vesper'),
  },
  {
    id: 'vn-allmovies',
    name: 'FlixHQ Zara',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-allmovies', 'FlixHQ Zara'),
  },
  {
    id: 'vn-zeta',
    name: 'FlixHQ Astrid',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-zeta', 'FlixHQ Astrid'),
  },
  {
    id: 'vn-hollymoviehd',
    name: 'FlixHQ Calypso',
    timeout: 12000,
    extract: (type, tmdbId, season, episode) =>
      fetchFlixHqTiers(type, tmdbId, season, episode, 'vn-hollymoviehd', 'FlixHQ Calypso'),
  },
];

