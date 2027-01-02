// Custom movie scraper engine powered by our own p-stream-style provider
// framework (./runner + ./fetchers), combined with the sussy-code/providers
// (@movie-web/providers) ecosystem and configured direct scrapers.
// No dependency on x8rrMoviesEngine or x8rrExtractors.

import { getImdbTitleDetails, isImdbId } from '../imdbScraperService';
import { omdbGetTitleDetails } from '../omdbService';
import {
  NON_ENGLISH_NAME_REGEX,
  SCRAPER_UA,
  childUrl,
  fastFetch,
  isEdgeRuntime,
  isEnglishLanguageTag,
  isExplicitEnglishAudioLine,
  isNonEnglishAudioLine,
  isSuspectHscowCamUrl,
  isValidMediaUrl,
  makeStandardFetcher,
  upstreamHeaders,
} from './fetchers';
import { buildProviders } from './runner';
import { fetchWithFast403Bypass } from '../proxyBypass403';
import {
  targets,
  type AllowedMovieServer,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
  type ScrapeMovieOptions,
  type ScrapeProgressEvent,
} from './types';

export {
  NON_ENGLISH_NAME_REGEX,
  childUrl,
  isEnglishLanguageTag,
  isNonEnglishAudioLine,
  upstreamHeaders,
};
export type {
  AllowedMovieServer,
  MovieCaption,
  MovieStream,
  ProviderTask,
  ScrapeMovieOptions,
  ScrapeProgressEvent,
};

const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';
const CHECK_TIMEOUT = 6_500;
const MIN_SEGMENT_BYTES = 256;
const CACHE_TTL = isEdgeRuntime() ? 6 * 60 * 1000 : 20 * 60 * 1000;
const CACHE_MAX = 250;
const MAX_CONCURRENT_DESKTOP = 24;
const MAX_CONCURRENT_EDGE = 5;
const PROVIDER_TIMEOUT = Symbol('provider-timeout');

function getEnvVar(name: string): string | undefined {
  try {
    return typeof process !== 'undefined' && process.env ? process.env[name] : undefined;
  } catch {
    return undefined;
  }
}

function tmdbKey(): string {
  return getEnvVar('TMDB_API_KEY') || getEnvVar('VITE_TMDB_API_KEY') || TMDB_DEFAULT_KEY;
}

// ---------- TMDB / IMDb metadata helpers ----------

const numericTmdbCache = new Map<string, { at: number; tmdbId: string }>();
const imdbIdCache = new Map<string, { at: number; imdbId: string | null }>();
const imdbInflight = new Map<string, Promise<string | null>>();
const expectedRuntimeCache = new Map<string, { at: number; sec: number | null }>();
const runtimeInflight = new Map<string, Promise<number | null>>();
const titleLangCache = new Map<string, { at: number; lang: string | null }>();
const titleLangInflight = new Map<string, Promise<string | null>>();

export async function resolveNumericTmdbId(type: 'movie' | 'tv', rawId: string): Promise<string> {
  const clean = String(rawId || '').trim();
  if (!clean) return '';
  if (/^\d+$/.test(clean)) return clean;
  const key = `${type}:${clean}`;
  const cached = numericTmdbCache.get(key);
  if (cached && Date.now() - cached.at < 3600_000) return cached.tmdbId;
  let resolved = '';
  if (/^tt\d+$/i.test(clean)) {
    try {
      const resp = await fetch(
        `https://api.themoviedb.org/3/find/${encodeURIComponent(clean)}?api_key=${encodeURIComponent(tmdbKey())}&external_source=imdb_id`,
        { headers: { 'User-Agent': SCRAPER_UA }, signal: AbortSignal.timeout(8000) }
      );
      if (resp.ok) {
        const data = (await resp.json()) as any;
        const matched =
          type === 'tv'
            ? data?.tv_results?.[0]?.id || data?.movie_results?.[0]?.id
            : data?.movie_results?.[0]?.id || data?.tv_results?.[0]?.id;
        if (matched) resolved = String(matched);
      }
    } catch {}
  }
  if (!resolved) {
    resolved = clean.match(/^(\d+)/)?.[1] || clean;
  }
  numericTmdbCache.set(key, { at: Date.now(), tmdbId: resolved });
  return resolved;
}

export async function resolveImdbIdFromTmdb(type: 'movie' | 'tv', tmdbId: string): Promise<string | null> {
  const clean = String(tmdbId || '').trim();
  if (/^tt\d+$/i.test(clean)) return clean.toLowerCase();
  const key = `${type}:${clean}`;
  const hit = imdbIdCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.imdbId;
  const existing = imdbInflight.get(key);
  if (existing) return existing;
  const p = (async () => {
    try {
      const resp = await fetch(
        `https://api.themoviedb.org/3/${type}/${encodeURIComponent(clean)}/external_ids?api_key=${encodeURIComponent(tmdbKey())}`,
        { headers: { 'User-Agent': SCRAPER_UA }, signal: AbortSignal.timeout(6000) }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as { imdb_id?: string | null };
      const imdbId = data?.imdb_id && /^tt\d+$/.test(data.imdb_id) ? data.imdb_id : null;
      imdbIdCache.set(key, { at: Date.now(), imdbId });
      return imdbId;
    } catch {
      return null;
    } finally {
      imdbInflight.delete(key);
    }
  })();
  imdbInflight.set(key, p);
  return p;
}

async function getExpectedRuntimeSecDeduped(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<number | null> {
  const key = `${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  const hit = expectedRuntimeCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.sec;
  const existing = runtimeInflight.get(key);
  if (existing) return existing;
  const p = (async () => {
    let sec: number | null = null;
    try {
      if (isImdbId(tmdbId)) {
        const omdb = await omdbGetTitleDetails(tmdbId).catch(() => null);
        if (omdb?.runtime_seconds && omdb.runtime_seconds > 0) sec = omdb.runtime_seconds;
        else {
          const imdb = await getImdbTitleDetails(tmdbId).catch(() => null);
          if (imdb?.runtime_seconds && imdb.runtime_seconds > 0) sec = imdb.runtime_seconds;
        }
      } else {
        const apiKey = tmdbKey();
        const url =
          type === 'movie'
            ? `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${encodeURIComponent(apiKey)}`
            : `https://api.themoviedb.org/3/tv/${tmdbId}/season/${Number(season) || 1}/episode/${Number(episode) || 1}?api_key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(url, { headers: { 'User-Agent': SCRAPER_UA }, signal: AbortSignal.timeout(5000) });
        if (resp.ok) {
          const data = (await resp.json()) as any;
          const mins = Number(data?.runtime) || 0;
          if (mins > 0) sec = mins * 60;
          else if (type === 'tv') {
            const showResp = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${encodeURIComponent(apiKey)}`, {
              headers: { 'User-Agent': SCRAPER_UA },
              signal: AbortSignal.timeout(5000),
            });
            if (showResp.ok) {
              const show = (await showResp.json()) as any;
              const avg = Array.isArray(show?.episode_runtime) ? Number(show.episode_runtime[0]) || 0 : 0;
              if (avg > 0) sec = avg * 60;
            }
          }
        }
      }
    } catch {}
    expectedRuntimeCache.set(key, { at: Date.now(), sec });
    if (expectedRuntimeCache.size > 500) {
      const oldest = expectedRuntimeCache.keys().next().value;
      if (oldest) expectedRuntimeCache.delete(oldest);
    }
    return sec;
  })().finally(() => runtimeInflight.delete(key));
  runtimeInflight.set(key, p);
  return p;
}

async function getTitleLanguage(type: 'movie' | 'tv', tmdbId: string): Promise<string | null> {
  const key = `${type}:${tmdbId}`;
  const hit = titleLangCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.lang;
  const existing = titleLangInflight.get(key);
  if (existing) return existing;
  const p = (async () => {
    try {
      if (isImdbId(tmdbId)) {
        const omdb = await omdbGetTitleDetails(tmdbId).catch(() => null);
        const omdbLang = omdb?.spoken_languages?.[0]?.id ? String(omdb.spoken_languages[0].id).toLowerCase() : null;
        if (omdbLang) {
          titleLangCache.set(key, { at: Date.now(), lang: omdbLang });
          return omdbLang;
        }
        const imdb = await getImdbTitleDetails(tmdbId).catch(() => null);
        const firstLang = imdb?.spoken_languages?.[0]?.id ? String(imdb.spoken_languages[0].id).toLowerCase() : null;
        titleLangCache.set(key, { at: Date.now(), lang: firstLang });
        return firstLang;
      }
      const resp = await fetch(
        `https://api.themoviedb.org/3/${type}/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(tmdbKey())}`,
        { headers: { 'User-Agent': SCRAPER_UA }, signal: AbortSignal.timeout(5000) }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as { original_language?: string | null };
      const lang = data?.original_language ? String(data.original_language).toLowerCase() : null;
      titleLangCache.set(key, { at: Date.now(), lang });
      return lang;
    } catch {
      return null;
    } finally {
      titleLangInflight.delete(key);
    }
  })();
  titleLangInflight.set(key, p);
  return p;
}

// ---------- Liveness + decoy verification ----------

function findMaskedTsOffset(buf: Uint8Array): number {
  const limit = Math.min(buf.length - 189, 1024);
  for (let i = 0; i <= limit; i++) {
    if (
      buf[i] === 0x47 &&
      buf[i + 188] === 0x47 &&
      (i + 376 >= buf.length || buf[i + 376] === 0x47)
    ) {
      return i;
    }
  }
  return -1;
}

async function looksLikeMedia(r: Response): Promise<boolean> {
  if (!r.ok || !r.body) return false;
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  while (n < 2048) {
    const c = await reader.read();
    if (c.done) break;
    if (c.value) {
      chunks.push(c.value);
      n += c.value.length;
    }
  }
  reader.cancel().catch(() => {});
  if (n < MIN_SEGMENT_BYTES) return false;
  const merged = new Uint8Array(Math.min(n, 2048));
  let off = 0;
  for (const ch of chunks) {
    if (off >= merged.length) break;
    merged.set(ch.subarray(0, merged.length - off), off);
    off += ch.byteLength;
  }
  const head = new TextDecoder().decode(merged.subarray(0, 32)).trimStart();
  if (head.startsWith('<') || head.startsWith('{')) return false;
  if (findMaskedTsOffset(merged) >= 0) return true;
  const box = new TextDecoder().decode(merged.subarray(4, 8));
  if (box === 'ftyp' || box === 'styp' || box === 'moof' || box === 'mdat' || box === 'sidx' || box === 'emsg') return true;
  if (merged[0] === 0x1a && merged[1] === 0x45 && merged[2] === 0xdf && merged[3] === 0xa3) return true;
  if (merged[0] === 0x47) return true;
  return false;
}

let engineImpitPromise: Promise<{ fetch: typeof fetch } | null> | null = null;
async function getEngineImpitClient(): Promise<{ fetch: typeof fetch } | null> {
  if (isEdgeRuntime() || typeof process === 'undefined') return null;
  if (!engineImpitPromise) {
    engineImpitPromise = import('impit')
      .then(({ Impit }) => new Impit({ browser: 'chrome', ignoreTlsErrors: true, timeout: 7000 }) as unknown as { fetch: typeof fetch })
      .catch(() => null);
  }
  return engineImpitPromise;
}

function extractMasterVariants(text: string, masterUrl: string): Array<{ url: string; quality: string }> {
  if (!text.includes('#EXT-X-STREAM-INF')) return [];
  const token = (() => {
    try {
      return new URL(masterUrl).searchParams.get('token');
    } catch {
      return null;
    }
  })();
  const lines = text.split(/\r?\n/);
  const found: Array<{ url: string; quality: string; score: number }> = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('#EXT-X-STREAM-INF')) continue;
    const rm = line.match(/RESOLUTION=(\d+)x(\d+)/i);
    const w = Number(rm?.[1] || 0);
    const h = Number(rm?.[2] || 0);
    if (w < 1900 && h < 1080) continue;
    const quality = w >= 3800 || h >= 2160 ? '4K (2160p)' : '1080p';
    const score = Math.max(w, h);
    for (let j = i + 1; j < lines.length; j++) {
      const nextLine = lines[j].trim();
      if (!nextLine || nextLine.startsWith('#')) continue;
      try {
        const vUrl = childUrl(nextLine, masterUrl, token);
        if (vUrl !== masterUrl && !seen.has(vUrl) && isValidMediaUrl(vUrl)) {
          seen.add(vUrl);
          found.push({ url: vUrl, quality, score });
        }
      } catch {}
      break;
    }
  }
  return found.sort((a, b) => b.score - a.score).map(({ url, quality }) => ({ url, quality }));
}

async function isAlive(
  stream: MovieStream,
  expectedSec?: number | null,
  opts?: { edgeVariantCheck?: boolean; allowNonEnglishAudio?: boolean; outVariants?: Array<{ url: string; quality: string }> }
): Promise<'live' | 'unverified' | 'dead'> {
  if (!isValidMediaUrl(stream.url)) return 'dead';
  try {
    if (/(^|\.)lostareyou\.lol$/i.test(new URL(stream.url).hostname)) return 'dead';
  } catch {
    return 'dead';
  }
  if (NON_ENGLISH_NAME_REGEX.test(`${stream.providerName} ${stream.url}`)) return 'dead';
  if (!opts?.allowNonEnglishAudio && isSuspectHscowCamUrl(stream.url)) return 'dead';
  const edge = isEdgeRuntime();
  const get = async (url: string, extra: Record<string, string> = {}) => {
    const reqHeaders = { ...upstreamHeaders(url, stream.headers), ...extra };
    try {
      const res = await fetch(url, { headers: reqHeaders, signal: AbortSignal.timeout(edge ? 8000 : CHECK_TIMEOUT) });
      if ((res.status === 403 || res.status === 401) && !edge) {
        const impit = await getEngineImpitClient();
        if (impit) {
          res.body?.cancel().catch(() => {});
          return await impit.fetch(url, { headers: reqHeaders, signal: AbortSignal.timeout(CHECK_TIMEOUT) });
        }
      }
      return res;
    } catch (err) {
      if (!edge) {
        const impit = await getEngineImpitClient();
        if (impit) return await impit.fetch(url, { headers: reqHeaders, signal: AbortSignal.timeout(CHECK_TIMEOUT) });
      }
      throw err;
    }
  };

  try {
    if (stream.type !== 'hls') {
      const r = await get(stream.url, { Range: 'bytes=0-0' });
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      if (r.ok && !ct.includes('text/html') && !ct.includes('application/json')) {
        r.body?.cancel().catch(() => {});
        return 'live';
      }
      r.body?.cancel().catch(() => {});
      if (r.status === 404 || r.status === 410 || ct.includes('text/html')) return 'dead';
      return 'unverified';
    }
    let url = stream.url;
    const maxDepth = edge ? 1 : 3;
    for (let depth = 0; depth < maxDepth; depth++) {
      let r = await get(url);
      if (r.status === 404 || r.status === 410 || r.status === 400 || r.status >= 500) return 'dead';
      let ct = (r.headers.get('content-type') || '').toLowerCase();
      let text = r.ok ? await r.text() : '';
      if (r.status === 401 || r.status === 403) {
        r.body?.cancel().catch(() => {});
        const parsedCheck = new URL(url);
        if (parsedCheck.hostname.toLowerCase().endsWith('vidnest.fun')) return 'dead';
        const mediaOrigin = parsedCheck.origin;
        let winningHeaders: Record<string, string | null> | null = { Referer: mediaOrigin + '/', Origin: mediaOrigin };
        let alt = await get(url, { Referer: mediaOrigin + '/', Origin: mediaOrigin }).catch(() => null);
        if (!alt || alt.status === 401 || alt.status === 403) {
          alt?.body?.cancel().catch(() => {});
          winningHeaders = { Referer: null, Origin: null };
          alt = await fetch(url, { headers: { 'User-Agent': SCRAPER_UA, Accept: '*/*' }, signal: AbortSignal.timeout(CHECK_TIMEOUT) }).catch(() => null);
        }
        if ((!alt || alt.status === 401 || alt.status === 403) && !edge) {
          alt?.body?.cancel().catch(() => {});
          const bypassRes = await fetchWithFast403Bypass(
            url,
            upstreamHeaders(url, stream.headers),
            AbortSignal.timeout(CHECK_TIMEOUT)
          ).catch(() => null);
          if (bypassRes?.response?.ok) {
            alt = bypassRes.response;
            const hUsed = bypassRes.headersUsed || {};
            winningHeaders = {
              Referer: hUsed.Referer || hUsed.referer || null,
              Origin: hUsed.Origin || hUsed.origin || null,
            };
          }
        }
        if (!alt || alt.status >= 400) {
          alt?.body?.cancel().catch(() => {});
          return 'dead';
        }
        // Persist winning headers so the player's first proxy request succeeds with 200 (no 403).
        stream.headers = { ...(stream.headers || {}), ...winningHeaders };
        r = alt;
        ct = (r.headers.get('content-type') || '').toLowerCase();
        text = r.ok ? await r.text() : '';
      }
      if (!text || ct.includes('text/html') || text.trimStart().startsWith('<') || !text.trimStart().startsWith('#EXTM3U')) {
        return 'dead';
      }

      if (text.includes('#EXT-X-STREAM-INF')) {
        let maxW = 0;
        let maxH = 0;
        for (const m of text.matchAll(/RESOLUTION=(\d+)x(\d+)/gi)) {
          const w = Number(m[1]) || 0;
          const h = Number(m[2]) || 0;
          if (w > maxW) maxW = w;
          if (h > maxH) maxH = h;
        }
        if (maxW >= 3800 || maxH >= 2160) stream.quality = '4K (2160p)';
        else if ((maxW >= 1900 || maxH >= 1080) && !/4k|2160/i.test(stream.quality || '')) stream.quality = '1080p';
        else if ((maxW >= 1200 || maxH >= 720) && !stream.quality) stream.quality = '720p';
        if (opts?.outVariants && opts.outVariants.length === 0) {
          opts.outVariants.push(...extractMasterVariants(text, r.url || url));
        }
      }

      const audioLines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith('#EXT-X-MEDIA:') && l.includes('TYPE=AUDIO'));
      if (audioLines.length > 0) {
        const survivingAudio = audioLines.filter((l) => !isNonEnglishAudioLine(l));
        if (!opts?.allowNonEnglishAudio) {
          if (survivingAudio.length === 0) return 'dead';
          const hadForeignTrack = audioLines.some((l) => isNonEnglishAudioLine(l));
          if (hadForeignTrack && !survivingAudio.some(isExplicitEnglishAudioLine)) return 'dead';
        }
        if (survivingAudio.some(isExplicitEnglishAudioLine)) stream.englishVerified = true;
      }

      const ref = text.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
      if (!ref) return 'unverified';
      if (text.includes('#EXT-X-ENDLIST') && expectedSec && expectedSec > 300) {
        let totalSec = 0;
        for (const m of text.matchAll(/#EXTINF:(\d+(?:\.\d+)?)/g)) totalSec += parseFloat(m[1]) || 0;
        const minMult = expectedSec > 2400 ? 0.85 : 0.70;
        const maxMult = expectedSec > 2400 ? 1.22 : 1.35;
        if (totalSec > 0 && (totalSec < expectedSec * minMult || totalSec > expectedSec * maxMult)) return 'dead';
      }

      const next = childUrl(ref, r.url || url, new URL(url).searchParams.get('token'));
      if (edge) {
        if (!opts?.edgeVariantCheck) return 'live';
        try {
          if (!text.includes('#EXT-X-STREAM-INF')) {
            const vr = await get(next, { Range: 'bytes=0-2047' });
            if (vr.status >= 400) {
              vr.body?.cancel().catch(() => {});
              return vr.status === 429 || vr.status >= 500 ? 'unverified' : 'dead';
            }
            return (await looksLikeMedia(vr)) ? 'live' : 'dead';
          }
          const vr = await get(next);
          if (vr.status >= 400) {
            vr.body?.cancel().catch(() => {});
            return vr.status === 429 || vr.status >= 500 ? 'unverified' : 'dead';
          }
          const vtext = await vr.text();
          if (!vtext.trimStart().startsWith('#EXTM3U')) return 'dead';
          const segRef = vtext.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
          if (!segRef) return 'live';
          const segUrl = childUrl(segRef, vr.url || next, new URL(next).searchParams.get('token'));
          const sr = await get(segUrl, { Range: 'bytes=0-2047' });
          if (!sr.ok) {
            sr.body?.cancel().catch(() => {});
            return 'dead';
          }
          return (await looksLikeMedia(sr)) ? 'live' : 'dead';
        } catch (e: any) {
          return e?.name === 'TimeoutError' ? 'unverified' : 'dead';
        }
      }

      if (!text.includes('#EXT-X-STREAM-INF')) {
        if (text.includes('#EXTINF:')) {
          let totalSec = 0;
          for (const m of text.matchAll(/#EXTINF:(\d+(?:\.\d+)?)/g)) totalSec += parseFloat(m[1]) || 0;
          const isEndList = text.includes('#EXT-X-ENDLIST');
          if (totalSec > 0 && expectedSec && expectedSec > 300) {
            const minMult = expectedSec > 2400 ? 0.85 : 0.70;
            const maxMult = expectedSec > 2400 ? 1.22 : 1.35;
            if (totalSec < expectedSec * minMult || totalSec > expectedSec * maxMult) return 'dead';
          } else if (totalSec > 0 && isEndList && totalSec <= 45) {
            return 'dead';
          }
        }
        const isEncrypted = /#EXT-X-KEY:METHOD=(?!NONE)/i.test(text);
        let segRes = await get(next, { Range: 'bytes=0-2047' }).catch(() => null);
        if (!segRes || segRes.status === 400 || segRes.status === 403 || segRes.status === 405 || segRes.status === 416) {
          segRes?.body?.cancel().catch(() => {});
          segRes = await get(next).catch(() => null);
        }
        if (!segRes || segRes.status === 401 || segRes.status === 403) {
          segRes?.body?.cancel().catch(() => {});
          const segOrigin = new URL(next).origin;
          let altSeg = await get(next, { Referer: segOrigin + '/', Origin: segOrigin }).catch(() => null);
          if (altSeg && altSeg.ok) {
            stream.headers = { ...(stream.headers || {}), Referer: segOrigin + '/', Origin: segOrigin };
            segRes = altSeg;
          } else {
            altSeg?.body?.cancel().catch(() => {});
            altSeg = await fetch(next, { headers: { 'User-Agent': SCRAPER_UA, Accept: '*/*' }, signal: AbortSignal.timeout(CHECK_TIMEOUT) }).catch(() => null);
            if (altSeg && altSeg.ok) {
              stream.headers = { ...(stream.headers || {}), Referer: null, Origin: null };
              segRes = altSeg;
            } else {
              altSeg?.body?.cancel().catch(() => {});
              return 'dead';
            }
          }
        }
        if (!segRes || segRes.status >= 400) {
          segRes?.body?.cancel().catch(() => {});
          return 'dead';
        }
        if (isEncrypted) {
          const sct = (segRes.headers.get('content-type') || '').toLowerCase();
          segRes.body?.cancel().catch(() => {});
          return !sct.includes('text/html') && !sct.includes('application/json') ? 'live' : 'dead';
        }
        return (await looksLikeMedia(segRes).catch(() => false)) ? 'live' : 'dead';
      }
      url = next;
    }
    return 'unverified';
  } catch (e: any) {
    const code = e?.cause?.code || e?.code;
    if (code === 'ENOTFOUND' || code === 'ECONNREFUSED') return 'dead';
    if (edge && e?.name !== 'TimeoutError' && e?.name !== 'AbortError') return 'dead';
    return 'unverified';
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    }),
  ]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

// ---------- Provider registry powered by our custom builder + sussy-code/providers ----------

export const ALLOWED_MOVIE_SERVERS: AllowedMovieServer[] = [
  { id: 'cinesrc', name: 'Cinesrc', match: /cinesrc/i },
  { id: 'vidstuck', name: 'VidStuck', match: /vidstuck/i },
  { id: 'zxcstream', name: 'ZXCStream', match: /zxcstream/i },
  { id: 'flixhq', name: 'FlixHQ', match: /flixhq/i },
  { id: 'vidfast', name: 'VidFast', match: /vidfast/i },
  { id: 'vidcore', name: 'VidCore', match: /vidcore/i },
  { id: 'vidup', name: 'VidUp', match: /vidup/i },
  { id: 'vidlink', name: 'VidLink', match: /vidlink/i },
  { id: 'hexa', name: 'Hexa', match: /hexa/i },
  { id: 'vedge', name: 'Vedge', match: /vedge/i },
  { id: 'cursed-edge', name: 'CursedEdge', match: /cursed-edge/i },
  { id: 'streamflux', name: 'StreamFlux', match: /streamflux/i },
  { id: 'novacore', name: 'NovaCore', match: /novacore/i },
  { id: 'vidnest', name: 'VidNest', match: /vidnest/i },
  { id: 'videasy', name: 'Videasy', match: /videasy/i },
];

export function matchAllowedMovieServer(p: { id: string; name?: string }): AllowedMovieServer | null {
  const id = String(p.id || '');
  if (!id) return null;
  const hay = `${id} ${p.name || ''}`;
  const named = ALLOWED_MOVIE_SERVERS.find(
    (s) => s.id === id.toLowerCase() || s.match.test(hay)
  );
  return named || { id, name: p.name || id, match: /^$/ };
}

export function isAllowedMovieStream(s: MovieStream): boolean {
  return Boolean(s && matchAllowedMovieServer({ id: s.provider || '', name: s.providerName || '' }));
}

function canonicalizeStreamForServer(s: MovieStream): MovieStream {
  // Preserve distinct mirror IDs/names (e.g. cinesrc-nebula / "CineSrc Nebula",
  // vidrock-astra / "VidRock Astra", vn-primesrc-voe / "PrimeSrc Voe").
  if (s.provider && s.providerName && /[-_]/.test(s.provider)) return s;
  const def = matchAllowedMovieServer({ id: s.provider || '', name: s.providerName || '' });
  if (!def) return s;
  return { ...s, provider: def.id, providerName: def.name };
}

const REGISTERED_PROVIDERS = new Map<string, ProviderTask>();
const DEAD_PROVIDER_REGEX =
  /^(?:vidfast|vidup|hexa|(?:mwsrc|mzsrc|sussy)-(?:wecima|hdrezka|tugaflix|frembed|wiflix|coflix|nsbx|redstar|whvx|tasf|m4ufree|goojara|nites|gomovies|kissasian|remotestream|smashystream|bombtheirish|vidsrcto|showbox|vidsrcsu|zunime|animetsu|madplay|cinemaos|pirxcy|nunflix|slidemovies|vidapiclick|coitus|vidsrcvip|vidify))$/i;

type ProviderHealth = {
  cooldownUntil: number;
  fails: number;
  successes: number;
  attempts: number;
  lastAttemptAt: number;
  lastSuccessAt: number;
  lastFailureAt: number;
  averageLatencyMs: number;
  lastError?: string;
};

const PROVIDER_HEALTH = new Map<string, ProviderHealth>();

function readProviderHealth(id: string): ProviderHealth {
  return PROVIDER_HEALTH.get(id) || {
    cooldownUntil: 0,
    fails: 0,
    successes: 0,
    attempts: 0,
    lastAttemptAt: 0,
    lastSuccessAt: 0,
    lastFailureAt: 0,
    averageLatencyMs: 0,
  };
}

function recordProviderAttempt(id: string): void {
  const prev = readProviderHealth(id);
  PROVIDER_HEALTH.set(id, {
    ...prev,
    attempts: prev.attempts + 1,
    lastAttemptAt: Date.now(),
  });
}

function recordProviderFailure(id: string, reason = 'no stream'): void {
  const prev = readProviderHealth(id);
  const fails = Math.min(12, prev.fails + 1);
  // A server is cooled down temporarily, never permanently blacklisted.
  // This allows a provider to recover when its upstream changes or comes back.
  const cooldownMs = fails < 2 ? 0 : Math.min(15_000 * 2 ** Math.min(fails - 2, 4), 240_000);
  PROVIDER_HEALTH.set(id, {
    ...prev,
    fails,
    cooldownUntil: cooldownMs ? Date.now() + cooldownMs : 0,
    lastFailureAt: Date.now(),
    lastError: String(reason).slice(0, 180),
  });
}

function recordProviderSuccess(id: string, latencyMs = 0): void {
  const prev = readProviderHealth(id);
  const successes = prev.successes + 1;
  const safeLatency = Math.max(0, Number(latencyMs) || 0);
  const averageLatencyMs = prev.averageLatencyMs > 0
    ? Math.round(prev.averageLatencyMs * 0.7 + safeLatency * 0.3)
    : safeLatency;
  PROVIDER_HEALTH.set(id, {
    ...prev,
    fails: Math.max(0, prev.fails - 1),
    successes,
    cooldownUntil: 0,
    lastSuccessAt: Date.now(),
    averageLatencyMs,
    lastError: undefined,
  });
}

export function getMovieProviderHealth(): Array<{
  id: string;
  cooldownUntil: number;
  fails: number;
  successes: number;
  attempts: number;
  lastAttemptAt: number;
  lastSuccessAt: number;
  lastFailureAt: number;
  averageLatencyMs: number;
  lastError?: string;
}> {
  return [...PROVIDER_HEALTH.entries()]
    .map(([id, health]) => ({ id, ...health }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function resetMovieProviderHealth(providerId?: string): void {
  const id = String(providerId || '').trim();
  if (id) PROVIDER_HEALTH.delete(id);
  else PROVIDER_HEALTH.clear();
}

function createSemaphore(limit: number) {
  let active = 0;
  const waiting: Array<() => void> = [];
  return {
    async run<T>(work: () => Promise<T>): Promise<T> {
      if (active < limit) active++;
      else await new Promise<void>((resolve) => waiting.push(resolve));
      try {
        return await work();
      } finally {
        // Hand the occupied slot directly to the next waiter before freeing it.
        const next = waiting.shift();
        if (next) next();
        else active--;
      }
    },
  };
}

export const CUSTOM_RUNNER = buildProviders()
  .setTarget(targets.NATIVE)
  .setFetcher(makeStandardFetcher(fetch))
  .enableConsistentIpForRequests()
  .build();

export function registerExtraMovieProviders(
  tasks: ProviderTask[],
  hooks?: { discoverXpassBuilds?: () => Promise<string[]> }
) {
  void hooks;
  if (!Array.isArray(tasks)) return;
  for (const task of tasks) {
    const id = String(task?.id || '').trim();
    if (!id || id.length > 160 || typeof task?.extract !== 'function') continue;
    if (!/^[a-z0-9][a-z0-9._:-]*$/i.test(id) || DEAD_PROVIDER_REGEX.test(id)) continue;
    REGISTERED_PROVIDERS.set(id, { ...task, id });
  }
}

export function registerDefaultNodeProviders(_tasks: ProviderTask[]): void {}

// Bridge for sussy-code/providers (@movie-web/providers) built-in sources & embeds.
const SUSSY_PREFIX = 'sussy-';
const mediaMetaCache = new Map<string, { at: number; media: any }>();
const mediaMetaInflight = new Map<string, Promise<any | null>>();

async function buildScrapeMedia(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<any | null> {
  const id = String(tmdbId || '').trim();
  if (!/^\d+$/.test(id)) return null;
  const sNum = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const eNum = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cacheKey = `${type}:${id}:${sNum ?? ''}:${eNum ?? ''}`;
  const hit = mediaMetaCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 3600_000) return hit.media;
  const pending = mediaMetaInflight.get(cacheKey);
  if (pending) return pending;

  const p = (async () => {
    const endpoint = type === 'movie' ? `movie/${id}` : `tv/${id}`;
    const [details, imdbId, seasonDetails] = await Promise.all([
      fetch(`https://api.themoviedb.org/3/${endpoint}?api_key=${encodeURIComponent(tmdbKey())}`, {
        headers: { 'User-Agent': SCRAPER_UA },
        signal: AbortSignal.timeout(6500),
      }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      resolveImdbIdFromTmdb(type, id).catch(() => null),
      type === 'tv'
        ? fetch(`https://api.themoviedb.org/3/tv/${id}/season/${sNum}?api_key=${encodeURIComponent(tmdbKey())}`, {
            headers: { 'User-Agent': SCRAPER_UA },
            signal: AbortSignal.timeout(6000),
          }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
        : Promise.resolve(null),
    ]);
    const title = String(
      type === 'movie' ? details?.title || details?.original_title || '' : details?.name || details?.original_name || ''
    ).trim();
    if (!title) return null;
    const releaseDate = String(type === 'movie' ? details?.release_date || '' : details?.first_air_date || '');
    const media: any = {
      type: type === 'movie' ? 'movie' : 'show',
      title,
      releaseYear: Number(releaseDate.slice(0, 4)) || 0,
      tmdbId: id,
      ...(imdbId ? { imdbId } : {}),
    };
    if (type === 'tv') {
      const ep = Array.isArray(seasonDetails?.episodes)
        ? seasonDetails.episodes.find((item: any) => Number(item?.episode_number) === eNum)
        : null;
      media.season = { number: sNum, ...(seasonDetails?.id ? { tmdbId: String(seasonDetails.id) } : {}) };
      media.episode = { number: eNum, ...(ep?.id ? { tmdbId: String(ep.id) } : {}) };
    }
    mediaMetaCache.set(cacheKey, { at: Date.now(), media });
    return media;
  })().finally(() => mediaMetaInflight.delete(cacheKey));

  mediaMetaInflight.set(cacheKey, p);
  return p;
}

function convertLibraryStream(rawStream: any, providerId: string, providerName: string): MovieStream[] {
  if (!rawStream || typeof rawStream !== 'object') return [];
  const type = String(rawStream.type || '').toLowerCase();
  const mergedHeaders = { ...(rawStream.preferredHeaders || {}), ...(rawStream.headers || {}) };
  const hEntries = Object.entries(mergedHeaders).filter(([, v]) => v === null || typeof v === 'string') as Array<[string, string | null]>;
  const headers = hEntries.length ? Object.fromEntries(hEntries) : undefined;
  const captions: MovieCaption[] | undefined = Array.isArray(rawStream.captions)
    ? rawStream.captions
        .filter((c: any) => c && isValidMediaUrl(c.url))
        .map((c: any, idx: number) => ({
          id: String(c.id || `${providerId}-cap-${idx}`),
          url: String(c.url),
          label: String(c.language || c.lang || 'Subtitles'),
          lang: String(c.language || c.lang || 'und'),
          source: providerName,
        }))
    : undefined;

  const rawUrl = String(rawStream.playlist || rawStream.url || rawStream.file || rawStream.src || '').trim();
  const looksHls = type === 'hls' || type === 'm3u8' || typeof rawStream.playlist === 'string' || /\.m3u8(?:[?#]|$)/i.test(rawUrl);
  if (looksHls) {
    return isValidMediaUrl(rawUrl)
      ? [{ url: rawUrl, type: 'hls', provider: providerId, providerName, headers, captions }]
      : [];
  }

  if (rawStream.qualities && typeof rawStream.qualities === 'object') {
    const out: MovieStream[] = [];
    for (const [q, file] of Object.entries(rawStream.qualities) as Array<[string, any]>) {
      const url = String(file?.url || file?.file || '').trim();
      if (!isValidMediaUrl(url)) continue;
      const qLow = q.toLowerCase().trim();
      const quality =
        !qLow || qLow === 'unknown' || qLow === 'auto'
          ? undefined
          : qLow === '4k' || qLow === '2160' || qLow === '2160p'
            ? '4K (2160p)'
            : qLow.endsWith('p')
              ? qLow
              : `${qLow}p`;
      out.push({
        url,
        type: 'file',
        provider: providerId,
        providerName,
        quality,
        headers: { ...(headers || {}), ...(file?.headers || {}) },
        captions,
      });
    }
    if (out.length) return out;
  }

  // Some source/iframe adapters return a single direct file instead of a qualities map.
  if ((type === 'file' || type === 'mp4' || type === 'mkv' || type === 'webm' || /\.(mp4|mkv|webm)(?:[?#]|$)/i.test(rawUrl)) && isValidMediaUrl(rawUrl)) {
    return [{
      url: rawUrl,
      type: 'file',
      provider: providerId,
      providerName,
      ...(rawStream.quality ? { quality: String(rawStream.quality) } : {}),
      headers,
      captions,
    }];
  }
  return [];
}

let sussyRegistration: Promise<void> | null = null;
async function ensureSussyCodeRegistered(): Promise<void> {
  if (sussyRegistration) return sussyRegistration;
  sussyRegistration = (async () => {
    const pkg: any = await import('@movie-web/providers').catch(() => null);
    if (!pkg?.makeProviders || !pkg?.makeStandardFetcher) return;
    const chromeFetch = (url: any, init: any = {}) => fastFetch(String(url), init);
    const controls = pkg.makeProviders({
      fetcher: pkg.makeStandardFetcher(chromeFetch as any),
      target: pkg.targets?.ANY || targets.ANY,
      // Include the dependency's enabled external sources as well as its
      // normal built-in sources. Disabled upstream sources remain disabled.
      externalSources: 'all',
    });
    const sources: any[] = controls.listSources?.() || [];
    const embeds: any[] = controls.listEmbeds?.() || [];
    const embedMeta = new Map<string, any>();
    for (const e of embeds) if (e?.id) embedMeta.set(String(e.id), e);

    sources.forEach((source: any) => {
      if (!source?.id) return;
      const sourceId = String(source.id);
      const taskId = `${SUSSY_PREFIX}${sourceId}`;
      // Skip duplicate sussy-* wrapper when moviewebAllProviders already registers mwsrc-* for the same source.
      if (
        DEAD_PROVIDER_REGEX.test(taskId) ||
        REGISTERED_PROVIDERS.has(taskId) ||
        REGISTERED_PROVIDERS.has(`mwsrc-${sourceId}`)
      ) {
        return;
      }
      REGISTERED_PROVIDERS.set(taskId, {
        id: taskId,
        name: String(source.name || sourceId),
        timeout: 9_000,
        wave: 2,
        mediaTypes: Array.isArray(source.mediaTypes) ? source.mediaTypes : undefined,
        extract: async (type, tmdbId, season, episode) => {
          const media = await buildScrapeMedia(type, tmdbId, season, episode);
          if (!media) return [];
          const result: any = await withTimeout(
            Promise.resolve().then(() => controls.runSourceScraper({ id: sourceId, media })),
            8000,
            null
          );
          if (!result) return [];
          const out: MovieStream[] = [];
          const name = String(source.name || sourceId);
          if (result.stream) {
            const list = Array.isArray(result.stream) ? result.stream : [result.stream];
            for (const s of list) out.push(...convertLibraryStream(s, taskId, name));
          }
          const foundEmbeds = Array.isArray(result.embeds) ? result.embeds : [];
          if (foundEmbeds.length) {
            const embResults = await Promise.all(
              foundEmbeds.map(async (emb: any) => {
                const embId = String(emb?.embedId || '').trim();
                const embUrl = String(emb?.url || '').trim();
                if (!embId || !isValidMediaUrl(embUrl)) return [] as MovieStream[];
                const embOut: any = await withTimeout(
                  Promise.resolve().then(() => controls.runEmbedScraper({ id: embId, url: embUrl })),
                  6000,
                  null
                );
                if (!embOut?.stream) return [] as MovieStream[];
                const list = Array.isArray(embOut.stream) ? embOut.stream : [embOut.stream];
                const embName = String(embedMeta.get(embId)?.name || embId);
                return list.flatMap((s: any) => convertLibraryStream(s, `${taskId}-${embId}`, `${name} / ${embName}`));
              })
            );
            for (const list of embResults) out.push(...list);
          }
          return out;
        },
      });
    });
  })().catch(() => {
    sussyRegistration = null;
  });
  return sussyRegistration;
}

let wave1Registration: Promise<void> | null = null;
let buildDynamicE5kTask: ((id: string) => ProviderTask) | null = null;
function ensureWave1Registered(): Promise<void> {
  if (!wave1Registration) {
    wave1Registration = (async () => {
      let hadLoadFailure = false;
      const modules: Array<{ load: () => Promise<any>; pick: (m: any) => ProviderTask[] }> = [
        { load: () => import('../cinesrcProvider'), pick: (m) => (m.CINESRC_PROVIDERS || (m.CINESRC_PROVIDER ? [m.CINESRC_PROVIDER] : [])) },
        { load: () => import('../vidstuckProvider'), pick: (m) => m.VIDSTUCK_PROVIDERS || [] },
        { load: () => import('../altEmbedProviders'), pick: (m) => m.ALT_EMBED_PROVIDERS || [] },
        { load: () => import('../vedgeProvider'), pick: (m) => m.VEDGE_PROVIDERS || [] },
        { load: () => import('../vidnestExtractors'), pick: (m) => m.VIDNEST_PROVIDERS || [] },
        { load: () => import('../x8rrExtractors'), pick: (m) => m.OWN_PROVIDERS || [] },
        { load: () => import('../pstreamExtraProviders'), pick: (m) => m.PSTREAM_EXTRA_PROVIDERS || [] },
        { load: () => import('../vidsrcScraper'), pick: (m) => (m.VIDSRC_SCRAPER_PROVIDER ? [m.VIDSRC_SCRAPER_PROVIDER] : []) },
        { load: () => import('../vidsrcTsScraper'), pick: (m) => (m.VIDSRC_TS_PROVIDER ? [m.VIDSRC_TS_PROVIDER] : []) },
        { load: () => import('../vidlinkExtractor'), pick: (m) => (m.VIDLINK_PROVIDER ? [m.VIDLINK_PROVIDER] : []) },
        { load: () => import('../videasyVidnestServers'), pick: (m) => m.VIDEOASY_VIDNEST_PROVIDERS || [] },
        { load: () => import('../vidrockVidzee50Providers'), pick: (m) => m.VIDROCK_VIDZEE_50_PROVIDERS || [] },
        { load: () => import('../everywhere59Providers'), pick: (m) => m.EVERYWHERE_59_PROVIDERS || [] },
        {
          load: () => import('../servers500EverywhereProviders'),
          pick: (m) => {
            if (typeof m.createDynamicE5kTask === 'function') buildDynamicE5kTask = m.createDynamicE5kTask;
            return m.SERVERS_500_EVERYWHERE_PROVIDERS || [];
          },
        },
      ];
      await Promise.all(
        modules.map(async (mod) => {
          try {
            const m = await mod.load();
            const tasks = mod.pick(m);
            if (!Array.isArray(tasks)) return;
            for (const t of tasks) {
              const id = String(t?.id || '').trim();
              if (!id || typeof t?.extract !== 'function' || DEAD_PROVIDER_REGEX.test(id)) continue;
              if (!REGISTERED_PROVIDERS.has(id)) REGISTERED_PROVIDERS.set(id, { ...t, id, wave: 1 });
            }
          } catch {
            hadLoadFailure = true;
          }
        })
      );
      // Retry failed dynamic imports on the next discovery request rather than
      // permanently freezing a partially populated registry.
      if (hadLoadFailure) wave1Registration = null;
    })();
  }
  return wave1Registration;
}

let wave2Registration: Promise<void> | null = null;
function ensureWave2Registered(): Promise<void> {
  if (!wave2Registration) {
    wave2Registration = (async () => {
      let hadLoadFailure = false;
      const modules: Array<{ load: () => Promise<any>; pick: (m: any) => ProviderTask[] }> = [
        { load: () => import('../moviewebAllProviders'), pick: (m) => m.MOVIEWEB_ALL_TASKS || [] },
        { load: () => import('../mzProviders'), pick: (m) => m.MZ_ALL_TASKS || [] },
      ];
      await Promise.all(
        modules.map(async (mod) => {
          try {
            const m = await mod.load();
            const tasks = mod.pick(m);
            if (!Array.isArray(tasks)) return;
            for (const t of tasks) {
              const id = String(t?.id || '').trim();
              if (!id || typeof t?.extract !== 'function' || DEAD_PROVIDER_REGEX.test(id)) continue;
              if (!REGISTERED_PROVIDERS.has(id)) REGISTERED_PROVIDERS.set(id, { ...t, id, wave: 2 });
            }
          } catch {
            hadLoadFailure = true;
          }
        })
      );
      await ensureSussyCodeRegistered().catch(() => {});
      if (hadLoadFailure) wave2Registration = null;
    })();
  }
  return wave2Registration;
}

function ensureAllProvidersRegistered(): Promise<void> {
  return ensureWave1Registered().then(() => ensureWave2Registered());
}

function getAllTasks(type: 'movie' | 'tv'): ProviderTask[] {
  const requestedType = type === 'movie' ? 'movie' : 'show';
  return [...REGISTERED_PROVIDERS.values()].filter(
    (task) => !task.mediaTypes?.length || task.mediaTypes.includes(requestedType) || (type === 'tv' && task.mediaTypes.includes('tv'))
  );
}

const PRIORITY_INDEX = new Map<string, number>();

const PROVIDER_FAMILY_ALIASES: Record<string, string[]> = {
  '2embed': ['twoembed', '2embed'],
  twoembed: ['twoembed', '2embed'],
  zxc: ['zxcstream', 'vidstuck'],
  zxcstream: ['zxcstream', 'vidstuck'],
  vidstuck: ['vidstuck', 'zxcstream'],
  vidsrc: ['vidsrc', 'vidsrc-scraper', 'vidsrc-ts', 'vidsrc-ts-scraper'],
  'movie-web': ['mwsrc', 'sussy'],
  movieweb: ['mwsrc', 'sussy'],
  'movie web': ['mwsrc', 'sussy'],
  primesrc: ['primesrc', 'vn-primesrc'],
  cine: ['cinesrc', 'cinezo'],
};

function normalizeProviderSearch(value: unknown): string {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function providerSearchScore(provider: ProviderTask, query: string): number {
  const q = normalizeProviderSearch(query);
  if (!q) return 1;
  const id = normalizeProviderSearch(provider.id);
  const name = normalizeProviderSearch(provider.name);
  if (id === q || name === q) return 10_000;
  if (id.startsWith(q) || name.startsWith(q)) return 7_500;
  if (id.includes(q) || name.includes(q)) return 5_000;

  const aliasKey = Object.keys(PROVIDER_FAMILY_ALIASES).find((key) => normalizeProviderSearch(key) === q);
  if (aliasKey) {
    const aliases = PROVIDER_FAMILY_ALIASES[aliasKey].map(normalizeProviderSearch);
    if (aliases.some((alias) => id.includes(alias) || name.includes(alias))) return 4_500;
  }

  const tokens = String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 1);
  if (!tokens.length) return 0;
  const hay = `${provider.id} ${provider.name}`.toLowerCase();
  const matches = tokens.filter((token) => hay.includes(token)).length;
  return matches === tokens.length ? 2_500 + matches * 10 : 0;
}

function providerSortScore(provider: ProviderTask): number {
  if (PRIORITY_INDEX.size === 0) {
    let idx = 0;
    for (const id of FAST_WAVE1_IDS) PRIORITY_INDEX.set(id, idx++);
  }
  const health = PROVIDER_HEALTH.get(provider.id);
  const priority = PRIORITY_INDEX.get(provider.id) ?? 10_000;
  const failPenalty = (health?.fails || 0) * 30;
  const cooldownPenalty = health && health.cooldownUntil > Date.now()
    ? 50_000 + Math.ceil((health.cooldownUntil - Date.now()) / 1000)
    : 0;
  const latencyPenalty = health?.averageLatencyMs ? Math.min(400, health.averageLatencyMs / 100) : 0;
  return priority + failPenalty + cooldownPenalty + latencyPenalty;
}

function getActiveProviders(type: 'movie' | 'tv', requestedProvider?: string): ProviderTask[] {
  if (PRIORITY_INDEX.size === 0) {
    let idx = 0;
    for (const id of FAST_WAVE1_IDS) PRIORITY_INDEX.set(id, idx++);
  }

  const ordered = getAllTasks(type)
    .filter((p) => !DEAD_PROVIDER_REGEX.test(p.id) && !NON_ENGLISH_NAME_REGEX.test(`${p.id} ${p.name}`))
    .sort((a, b) => providerSortScore(a) - providerSortScore(b));

  let filter = (requestedProvider || '').trim().toLowerCase();
  if (filter === 'plus-zxc-vidstuckcc-orion') filter = 'zxcstream-orion';
  if (filter.startsWith('zxccc-')) filter = `zxcstream-${filter.slice(6)}`;
  if (!filter || filter === 'auto' || filter === 'all') return ordered;

  if (filter.startsWith('e5k-') && buildDynamicE5kTask) {
    try {
      const dynTask = buildDynamicE5kTask(filter);
      if (dynTask?.id && typeof dynTask.extract === 'function') {
        if (/^e5k-(?:zxcstream|vidstuck)/i.test(filter)) {
          const zxcBackup = ordered.filter((p) => /^(?:zxcstream|vidstuck)(?:-|$)/i.test(p.id));
          return [dynTask, ...zxcBackup.filter((p) => p.id !== dynTask.id)];
        }
        return [dynTask];
      }
    } catch {}
  }

  const serverAlias = filter.match(/^srv-(\d+)$/i);
  if (serverAlias) {
    const index = Math.max(0, Number(serverAlias[1]) - 1);
    return ordered[index] ? [ordered[index]] : [];
  }

  const stripped = filter.replace(/^(?:srv|plus|ultra|mega|extracted|ew59|vr50|vz50|e500|e5k)-/, '');
  const normalizedFilter = normalizeProviderSearch(stripped);
  const exact = ordered.filter((p) =>
    p.id.toLowerCase() === filter ||
    p.name.toLowerCase() === filter ||
    normalizeProviderSearch(p.id) === normalizedFilter ||
    normalizeProviderSearch(p.name) === normalizedFilter
  );
  if (exact.length) return exact;

  const aliases = Object.entries(PROVIDER_FAMILY_ALIASES).find(([key]) => normalizeProviderSearch(key) === normalizedFilter)?.[1] || [];
  const familyTerms = [stripped, ...aliases].map(normalizeProviderSearch).filter((x) => x.length >= 2);
  const familyHits = ordered.filter((p) => {
    const id = normalizeProviderSearch(p.id);
    const name = normalizeProviderSearch(p.name);
    return familyTerms.some((term) => id.includes(term) || name.includes(term));
  });
  if (familyHits.length) return familyHits;

  const partial = ordered.filter((p) => providerSearchScore(p, stripped) > 0);
  return partial;
}

/** Synchronous snapshot of providers already registered in memory. */
export function listMovieProviders(): Array<{ id: string; name: string; sourceProvider?: string }> {
  const seen = new Set<string>();
  const out: Array<{ id: string; name: string; sourceProvider: string }> = [];
  for (const p of getAllTasks('movie').sort((a, b) => providerSortScore(a) - providerSortScore(b))) {
    const id = String(p.id || '').trim();
    if (!id || seen.has(id) || DEAD_PROVIDER_REGEX.test(id)) continue;
    if (NON_ENGLISH_NAME_REGEX.test(`${id} ${p.name || ''}`)) continue;
    seen.add(id);
    out.push({ id, name: p.name || id, sourceProvider: id });
  }
  return out;
}

/** Search the currently registered, executable providers by id, family, or display name. */
export function findMovieProviders(
  query: string,
  type: 'movie' | 'tv' = 'movie',
  limit = 60
): Array<{ id: string; name: string }> {
  const cleanLimit = Math.max(1, Math.min(250, Math.floor(Number(limit) || 60)));
  const tasks = getAllTasks(type)
    .filter((p) => !DEAD_PROVIDER_REGEX.test(p.id) && !NON_ENGLISH_NAME_REGEX.test(`${p.id} ${p.name}`))
    .map((p) => ({ provider: p, match: providerSearchScore(p, query) }))
    .filter((x) => x.match > 0)
    .sort((a, b) => b.match - a.match || providerSortScore(a.provider) - providerSortScore(b.provider));
  return tasks.slice(0, cleanLimit).map(({ provider }) => ({ id: provider.id, name: provider.name || provider.id }));
}

/** Full discovery pass followed by a provider search. */
export async function findMovieProvidersAsync(
  query: string,
  type: 'movie' | 'tv' = 'movie',
  limit = 60
): Promise<Array<{ id: string; name: string }>> {
  await ensureAllProvidersRegistered();
  return findMovieProviders(query, type, limit);
}

export async function listMovieProvidersAsync(): Promise<Array<{ id: string; name: string }>> {
  await ensureAllProvidersRegistered();
  return listMovieProviders();
}

export async function listMovieSourcesAsync(): Promise<Array<{ id: string; name: string }>> {
  await ensureAllProvidersRegistered().catch(() => {});
  // Only expose providers backed by a registered extractor. A remote directory
  // can advertise a name, but without a local task this engine cannot execute it.
  return listMovieProviders().map(({ id, name }) => ({ id, name }));
}

// ---------- Scrape coordinator ----------

const streamCache = new Map<string, { at: number; streams: MovieStream[] }>();
function storeCache(key: string, streams: MovieStream[]) {
  if (!streams.length) return;
  streamCache.delete(key);
  streamCache.set(key, { at: Date.now(), streams });
  if (streamCache.size > CACHE_MAX) {
    const oldest = streamCache.keys().next().value;
    if (oldest) streamCache.delete(oldest);
  }
}

const FAST_WAVE1_IDS = new Set([
  'vidstuck',
  'vidstuck-orion',
  'vidstuck-daedalus',
  'vidstuck-atlas',
  'vidstuck-milkyway',
  'vidstuck-andromeda',
  'vidstuck-ursa',
  'vidstuck-aquarius',
  'zxcstream',
  'zxcstream-orion',
  'zxcstream-atlas',
  'zxcstream-daedalus',
  'zxcstream-icarus',
  'zxcstream-berkas',
  'zxcstream-athena',
  'cinesrc',
  'cinesrc-nebula',
  'cinesrc-thunder',
  'cinesrc-erebus',
  'cinesrc-ember',
  'cinesrc-comet',
  'cinesrc-nova',
  'cinesrc-vortex',
  'cinesrc-zenith',
  'cinesrc-light',
  'cinesrc-light-4k',
  'cinesrc-light-1080p',
  'cinesrc-fast',
  'cinesrc-ultra',
  'cinesrc-core',
  'vedge-direct',
  'vedge-4k',
  'vedge-1080p',
  'vedge-720p',
  'cursed-edge',
  'streamflux-direct',
  'streamflux-1080p',
  'streamflux-720p',
  'novacore-master',
  'novacore-1080p',
  'novacore-720p',
  'vn-flixhq',
  'vn-flixhq-4k',
  'vn-flixhq-1080p',
  'vn-flixhq-720p',
  'vn-flixhq-480p',
  'vn-primesrc',
  'vn-primesrc-4k',
  'vn-primesrc-1080p',
  'vn-primesrc-720p',
  'vidcore',
  'vn-vidlink',
  'vn-yflix',
  'vn-rogflix',
  'vn-vidzee',
  'vn-ophim',
  'vn-allmovies',
  'vn-zeta',
  'vn-hollymoviehd',
  'vidrock',
  'vidrock-astra',
  'vidrock-astra-1080p',
  'vidrock-nova',
  'vidrock-atlas',
  'vidrock-titan',
  'vidrock-orion',
  'vidzee',
  'vidzee-v6english',
  'vidzee-acme',
  'vidprime',
  'vidprime-zenith',
  'vidprime-prime',
  'vidprime-atlas',
  'vidprime-titan',
  'xpass',
  'twoembed',
  'pstream-streambox',
  'pstream-rgshows',
  'vg-flixhq',
]);

function sortAndDedupeStreams(list: MovieStream[]): MovieStream[] {
  const seenUrls = new Set<string>();
  const unique: MovieStream[] = [];
  for (const s of list) {
    const k = s.url.trim();
    if (!k || seenUrls.has(k)) continue;
    seenUrls.add(k);
    unique.push(s);
  }
  const RELIABLE_PRIMARY_RE = /^(?:vidstuck|zxcstream|vedge|cursed-edge|streamflux|novacore|cinesrc|flixhq|vidfast|vidcore|vidup|vidlink|hexa|vn-flixhq|vn-vidlink|vixsrc|vidprime|vidrock|twoembed|vn-primesrc|xpass|vidsrc-ts)/i;
  const rank = (s: MovieStream): number => {
    const label = `${s.quality || ''} ${s.providerName || ''}`.toLowerCase();
    let r = 3;
    if (/\b(4k|2160p?)\b/.test(label)) r = 0;
    else if (/\b1080p?\b/.test(label)) r = 1;
    else if (/\b(hd|720p?)\b/.test(label)) r = 2;
    if (s.englishVerified) r -= 0.25;
    if (Array.isArray(s.captions) && s.captions.length > 0) r -= 0.3;
    if (RELIABLE_PRIMARY_RE.test(s.provider || '')) r -= 0.2;
    return r;
  };
  return unique
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i)
    .map((x) => x.s);
}

export async function scrapeMovieStreams(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  bypassCache = false,
  requestedProvider?: string,
  options?: ScrapeMovieOptions
): Promise<MovieStream[]> {
  const rawId = String(tmdbId || '').trim();
  const rawIsImdb = isImdbId(rawId);
  const cleanId = await resolveNumericTmdbId(type, rawId);
  if (!cleanId && !rawIsImdb) return [];

  const metaId = rawIsImdb ? rawId.toLowerCase() : cleanId;
  const cleanSeason = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const cleanEpisode = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cleanProvider = (requestedProvider || '').trim().toLowerCase();
  const providerScope = cleanProvider && cleanProvider !== 'all' && cleanProvider !== 'auto' ? cleanProvider : 'all';
  const mode = options?.mode || 'auto';
  const key = ['en:v5', type, metaId, cleanSeason ?? '', cleanEpisode ?? '', providerScope, mode].join(':');
  const fullAutoKey = ['en:v5', type, metaId, cleanSeason ?? '', cleanEpisode ?? '', 'all', 'auto'].join(':');
  const edge = isEdgeRuntime();
  const edgeScale = edge ? 0.6 : 1;
  const expectedRuntimePromise = getExpectedRuntimeSecDeduped(type, metaId, cleanSeason, cleanEpisode).catch(() => null);
  const titleLangPromise = getTitleLanguage(type, metaId).catch(() => null);

  const emit = (event: ScrapeProgressEvent) => {
    try {
      options?.onProgress?.(event);
    } catch {}
  };

  if (!bypassCache && mode !== 'fallback') {
    const cacheKey = streamCache.has(key)
      ? key
      : providerScope === 'all' && streamCache.has(fullAutoKey)
        ? fullAutoKey
        : null;
    const hit = cacheKey ? streamCache.get(cacheKey) : undefined;
    if (hit && Date.now() - hit.at < CACHE_TTL) {
      const filtered = hit.streams.filter(isAllowedMovieStream).map(canonicalizeStreamForServer);
      const streams = filtered.length === hit.streams.length && filtered.length > 0 ? filtered : sortAndDedupeStreams(filtered);
      if (cacheKey) streamCache.set(cacheKey, { at: hit.at, streams });
      const first = streams[0];
      if (first) {
        const emittedCached = new Set<string>();
        for (const s of streams) {
          const pid = s.provider || '';
          if (!pid || emittedCached.has(pid)) continue;
          emittedCached.add(pid);
          emit({
            phase: pid.startsWith(SUSSY_PREFIX) ? 'pstream' : 'fallback',
            providerId: pid,
            providerName: s.providerName || pid,
            state: 'connected',
            message: `Connected to ${s.providerName || pid}`,
          });
        }
        return streams;
      }
      if (cacheKey) streamCache.delete(cacheKey);
    }
  }

  const scoped = providerScope !== 'all';
  await ensureWave1Registered();
  if (scoped) await ensureWave2Registered();
  let allProviders = getActiveProviders(type, providerScope);
  if (edge) {
    allProviders = allProviders.filter((p) => p.id !== 'cinesrc' && matchAllowedMovieServer(p));
  }
  if (!allProviders.length) return [];

  const liveSlots: Array<Array<MovieStream | undefined>> = allProviders.map(() => []);
  const fallbackSlots: Array<Array<MovieStream | undefined>> = allProviders.map(() => []);
  const aliveCheckCache = new Map<string, Promise<{ verdict: 'live' | 'unverified' | 'dead'; variants: Array<{ url: string; quality: string }> }>>();
  const verifySemaphore = createSemaphore(edge ? 4 : 12);

  const checkStreamAlive = (stream: MovieStream, edgeVariantCheck = false) => {
    const cacheKey = edgeVariantCheck ? `${stream.url}#deep` : stream.url;
    const existing = aliveCheckCache.get(cacheKey);
    if (existing) return existing;
    const p = (async () => {
      const [lang, expectedSec] = await Promise.all([titleLangPromise, expectedRuntimePromise]);
      const variants: Array<{ url: string; quality: string }> = [];
      const verdict = await verifySemaphore.run(() => isAlive(stream, expectedSec, {
        edgeVariantCheck,
        allowNonEnglishAudio: !!lang && lang !== 'en',
        outVariants: variants,
      }));
      return { verdict, variants };
    })();
    aliveCheckCache.set(cacheKey, p);
    return p;
  };

  const collectLiveOnly = (): MovieStream[] =>
    sortAndDedupeStreams(liveSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));
  const collect = (): MovieStream[] => {
    const live = collectLiveOnly();
    if (live.length > 0) return live;
    return sortAndDedupeStreams(fallbackSlots.flatMap((slot) => slot.filter((s): s is MovieStream => Boolean(s))));
  };
  const collectSeeds = (): MovieStream[] =>
    collect().filter((s) => !NON_ENGLISH_NAME_REGEX.test(`${s.providerName} ${s.url}`));

  const executeBatch = (
    batch: ProviderTask[],
    phase: 'pstream' | 'fallback',
    waveBudgetMs: number,
    onLive: (p: ProviderTask) => void,
    signal?: AbortSignal
  ) => {
    const limit = edge ? MAX_CONCURRENT_EDGE : MAX_CONCURRENT_DESKTOP;
    const now = Date.now();
    const healthy = batch.filter((p) => {
      const h = PROVIDER_HEALTH.get(p.id);
      return !h || h.cooldownUntil <= now;
    });
    const runnable = scoped
      ? batch
      : healthy.length
        ? healthy
        : [...batch]
            .sort((a, b) => (PROVIDER_HEALTH.get(a.id)?.cooldownUntil || 0) - (PROVIDER_HEALTH.get(b.id)?.cooldownUntil || 0))
            .slice(0, Math.min(limit, batch.length));
    const queue = [...runnable];

    const runOne = (provider: ProviderTask) => {
      const existingIdx = allProviders.indexOf(provider);
      const idx = existingIdx >= 0 ? existingIdx : allProviders.push(provider) - 1;
      if (!liveSlots[idx]) liveSlots[idx] = [];
      if (!fallbackSlots[idx]) fallbackSlots[idx] = [];
      const perProviderBudget = Math.min(provider.timeout ?? 11_000, Math.max(5_000, Math.min(waveBudgetMs, 12_000)));
      let didTimeout = false;
      const providerWork = Promise.resolve()
          .then(async () => {
            if (options?.signal?.aborted || signal?.aborted || didTimeout) return;
            const attemptStartedAt = Date.now();
            recordProviderAttempt(provider.id);
            emit({ phase, providerId: provider.id, providerName: provider.name, state: 'connecting', message: `Finding stream...` });
            const targetId = rawIsImdb && (provider.id === 'vidsrc-scraper' || provider.id === 'twoembed') ? rawId.toLowerCase() : cleanId;
            const extracted = await provider.extract(type, targetId, cleanSeason, cleanEpisode);
            if (options?.signal?.aborted || signal?.aborted || didTimeout) return;
            if (!Array.isArray(extracted) || !extracted.length) {
              recordProviderFailure(provider.id, 'extractor returned no streams');
              emit({ phase, providerId: provider.id, providerName: provider.name, state: 'unavailable', message: `${provider.name} unavailable` });
              return;
            }
            const candidates = extracted.filter((s) => s && isValidMediaUrl(s.url));
            const seenCand = new Set<string>();
            const dedupedCandidates = candidates.filter((s) => {
              const k = s.url.trim();
              if (seenCand.has(k)) return false;
              seenCand.add(k);
              return true;
            }).slice(0, 12);
            emit({ phase, providerId: provider.id, providerName: provider.name, state: 'checking', message: `Preparing ${provider.name}...` });
            let hadLive = false;
            const emittedLiveIds = new Set<string>();
            dedupedCandidates.forEach((stream, si) => {
              if (!NON_ENGLISH_NAME_REGEX.test(`${stream.providerName} ${stream.url}`)) {
                fallbackSlots[idx][si] = { ...stream, sourceProvider: stream.provider, sourceProviderName: stream.providerName };
              }
            });
            let edgeVariantBudget = 4;
            for (let ci = 0; ci < dedupedCandidates.length && liveSlots[idx].length < 12; ci += 4) {
              if (options?.signal?.aborted || signal?.aborted || didTimeout) break;
              const chunk = dedupedCandidates.slice(ci, ci + 4);
              await Promise.all(
                chunk.map(async (stream, offset) => {
                  const si = ci + offset;
                  if (!stream || !isValidMediaUrl(stream.url)) return;
                  const { verdict, variants } = await checkStreamAlive(stream, !edge || edgeVariantBudget-- > 0);
                  if (verdict === 'live') {
                    const stamped: MovieStream = { ...stream, sourceProvider: stream.provider, sourceProviderName: stream.providerName };
                    liveSlots[idx].push(stamped);
                    fallbackSlots[idx][si] = stamped;
                    for (const v of variants) {
                      if (isSuspectHscowCamUrl(v.url)) continue;
                      try {
                        const vHost = new URL(v.url).hostname.toLowerCase();
                        const mHost = new URL(stream.url).hostname.toLowerCase();
                        if (vHost.endsWith('vidnest.fun') && !mHost.endsWith('vidnest.fun')) continue;
                      } catch {}
                      liveSlots[idx].push({
                        ...stamped,
                        url: v.url,
                        quality: v.quality,
                        provider: `${stream.provider}-${v.quality.includes('4K') ? '4k' : '1080p'}`,
                        providerName: `${stream.providerName} ${v.quality.includes('4K') ? '4K' : '1080p'}`,
                      });
                    }
                    const notifyId = stream.provider || provider.id;
                    if (!emittedLiveIds.has(notifyId)) {
                      emittedLiveIds.add(notifyId);
                      console.info(`[MovieServer] [${notifyId}] ${stream.providerName || provider.name} -> CONNECTED`);
                      emit({ phase, providerId: notifyId, providerName: stream.providerName || provider.name, state: 'connected', message: `Ready on ${stream.providerName || provider.name}` });
                    }
                    if (!hadLive) {
                      hadLive = true;
                      recordProviderSuccess(provider.id, Date.now() - attemptStartedAt);
                      onLive(provider);
                    }
                  } else if (verdict === 'dead') {
                    fallbackSlots[idx][si] = undefined;
                  }
                })
              );
            }
            if (!hadLive) {
              recordProviderFailure(provider.id, 'no stream passed verification');
              emit({ phase, providerId: provider.id, providerName: provider.name, state: 'unavailable', message: `${provider.name} unavailable` });
            }
          })
          .catch((error: any) => {
            if (options?.signal?.aborted || signal?.aborted || didTimeout) return;
            recordProviderFailure(provider.id, error?.name === 'TimeoutError' ? 'provider timeout' : error?.message || 'provider error');
            emit({ phase, providerId: provider.id, providerName: provider.name, state: 'unavailable', message: `${provider.name} unavailable` });
          });
      return withTimeout(providerWork, perProviderBudget, PROVIDER_TIMEOUT as any).then((result) => {
        if (result === PROVIDER_TIMEOUT) {
          didTimeout = true;
          recordProviderFailure(provider.id, 'provider timeout');
          emit({ phase, providerId: provider.id, providerName: provider.name, state: 'unavailable', message: `${provider.name} timed out` });
        }
      });
    };

    const workerCount = Math.min(limit, Math.max(1, queue.length));
    return Array.from({ length: workerCount }, async () => {
      while (queue.length > 0 && !options?.signal?.aborted && !signal?.aborted) {
        const next = queue.shift();
        if (!next) break;
        await runOne(next);
      }
    });
  };

  const runBatch = async (batch: ProviderTask[], phase: 'pstream' | 'fallback', deadlineMs: number, graceMs: number, earlyDoneLive: number) => {
    if (!batch.length || options?.signal?.aborted) return;
    const liveIds = new Set<string>();
    let onHit = () => {};
    const waveAbort = new AbortController();
    const tasks = executeBatch(
      batch,
      phase,
      deadlineMs,
      (prov) => {
        liveIds.add(prov.id);
        const partial = collectLiveOnly();
        if (partial.length) {
          try {
            options?.onPartialStreams?.(partial);
          } catch {}
        }
        onHit();
      },
      waveAbort.signal
    );
    await new Promise<void>((resolve) => {
      let finished = false;
      let graceTimer: ReturnType<typeof setTimeout> | null = null;
      let hardTimer: ReturnType<typeof setTimeout>;
      const finish = () => {
        if (finished) return;
        finished = true;
        waveAbort.abort();
        clearTimeout(hardTimer);
        if (graceTimer) clearTimeout(graceTimer);
        options?.signal?.removeEventListener('abort', finish);
        resolve();
      };
      options?.signal?.addEventListener('abort', finish, { once: true });
      hardTimer = setTimeout(finish, deadlineMs);
      void Promise.all(tasks).then(finish);
      onHit = () => {
        if (finished) return;
        if (scoped) {
          if (!graceTimer) graceTimer = setTimeout(finish, 250);
          return;
        }
        if (liveIds.size >= earlyDoneLive) return finish();
        if (!graceTimer) graceTimer = setTimeout(finish, graceMs);
      };
    });
  };

  const firstTask = allProviders[0];
  emit({ phase: 'pstream', providerId: firstTask.id, providerName: firstTask.name, state: 'connecting', message: 'Loading stream...' });

  const isFastWave1 = (provider: ProviderTask) => {
    if (FAST_WAVE1_IDS.has(provider.id)) return true;
    return /^(?:videasy|vidnest)/i.test(String(provider.id || ''));
  };

  const isSrvAlias = /^srv-\d+$/i.test(cleanProvider);
  const runWaves = async () => {
    const wave1 = scoped ? allProviders : allProviders.filter(isFastWave1);
    if (wave1.length) {
      const scopedDeadline = isSrvAlias ? 7_500 : edge ? 12_500 : 12_000;
      await runBatch(wave1, 'pstream', scoped ? scopedDeadline : Math.round(12_000 * edgeScale), scoped ? 250 : 5_200, scoped ? 1 : 18);
    }
    if (!scoped && collectLiveOnly().length < 2 && !options?.signal?.aborted) {
      await ensureWave2Registered();
      const wave2 = getActiveProviders(type, providerScope).filter((p) => !isFastWave1(p));
      if (wave2.length) {
        emit({ phase: 'fallback', providerId: firstTask.id, providerName: firstTask.name, state: 'connecting', message: 'Trying backup stream...' });
        await runBatch(wave2, 'fallback', Math.round(8_000 * edgeScale), 2_500, 3);
      }
    }
    const livePrimary = collectLiveOnly();
    if (livePrimary.length) {
      try {
        options?.onPartialStreams?.(livePrimary);
      } catch {}
    }
  };

  await runWaves();
  let seedStreams = collectSeeds();

  if (!isSrvAlias && collectLiveOnly().length === 0 && seedStreams.length === 0 && !options?.signal?.aborted && !edge) {
    liveSlots.forEach((a) => (a.length = 0));
    fallbackSlots.forEach((a) => (a.length = 0));
    aliveCheckCache.clear();
    const wave1Only = allProviders.filter(isFastWave1);
    await runBatch(wave1Only, 'fallback', 8_500, 3_000, 3);
    seedStreams = collectSeeds();
  }

  let streams = sortAndDedupeStreams(seedStreams);
  // Never dead-end on a single requested server/family: if it produced nothing,
  // automatically resolve from every available provider instead.
  if (streams.length === 0 && scoped && !options?.signal?.aborted) {
    try {
      const fallbackStreams = await scrapeMovieStreams(type, rawId, season, episode, bypassCache, 'auto', options);
      if (fallbackStreams.length > 0) {
        streams = fallbackStreams;
        return streams;
      }
    } catch {}
  }
  const titleLang = await titleLangPromise;
  if (titleLang && titleLang !== 'en') {
    for (const s of streams) s.headers = { ...(s.headers || {}), __frostAllowNonEnglishAudio: '1' };
  }
  if (streams.length > 0) {
    storeCache(key, streams);
    if (providerScope === 'all' && mode === 'auto') storeCache(fullAutoKey, streams);
  }
  return streams;
}

// ---------- Stateless stream proxy ----------

export function mintProxyUrl(url: string, headers?: Record<string, string | null>): string {
  const params = new URLSearchParams({ url });
  if (headers && Object.keys(headers).length > 0) params.set('headers', JSON.stringify(headers));
  return `/api/movie-server/proxy?${params.toString()}`;
}

export function toClientStreams(streams: MovieStream[]): MovieStream[] {
  return (streams || []).map((s) => {
    const copy: MovieStream = { ...s };
    const headers = s.headers;
    delete copy.sourceProvider;
    delete copy.sourceProviderName;
    delete copy.headers;
    copy.url = mintProxyUrl(s.url, headers);
    return copy;
  });
}

export function toClientProviders(providers: Array<{ id: string; name: string; sourceProvider?: string }>): Array<{ id: string; name: string }> {
  return (providers || []).map((p) => ({ id: p.id, name: p.name }));
}

const BLOCKED_HEADERS = new Set(['host', 'content-length', 'connection', 'range']);
const PASS_HEADERS = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
const MAX_CHUNK = 8 * 1024 * 1024;

function parseProxyHeaders(raw: string | null): Record<string, string | null> {
  if (!raw) return {};
  try {
    const h = JSON.parse(raw) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(h).filter(
        (entry): entry is [string, string | null] =>
          (typeof entry[1] === 'string' || entry[1] === null) && !BLOCKED_HEADERS.has(entry[0].toLowerCase())
      )
    );
  } catch {
    return {};
  }
}

function isDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h.endsWith('.local') || h.endsWith('.internal');
}

interface CachedMediaChunk {
  at: number;
  status: number;
  contentType: string;
  contentRange?: string;
  body: Uint8Array;
}
const proxyMediaCache = new Map<string, CachedMediaChunk>();
let proxyMediaCacheBytes = 0;
const PROXY_CACHE_MAX_BYTES = 96 * 1024 * 1024;
const PROXY_CACHE_TTL = 45_000;

function cacheGetMedia(key: string): CachedMediaChunk | null {
  const hit = proxyMediaCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > PROXY_CACHE_TTL) {
    proxyMediaCache.delete(key);
    proxyMediaCacheBytes -= hit.body.byteLength;
    return null;
  }
  return hit;
}

function cachePutMedia(key: string, entry: Omit<CachedMediaChunk, 'at'>): void {
  const size = entry.body.byteLength;
  if (size > 4 * 1024 * 1024) return;
  while (proxyMediaCacheBytes + size > PROXY_CACHE_MAX_BYTES && proxyMediaCache.size) {
    const oldestKey = proxyMediaCache.keys().next().value as string | undefined;
    if (!oldestKey) break;
    const old = proxyMediaCache.get(oldestKey);
    proxyMediaCache.delete(oldestKey);
    if (old) proxyMediaCacheBytes -= old.body.byteLength;
  }
  proxyMediaCache.set(key, { ...entry, at: Date.now() });
  proxyMediaCacheBytes += size;
}

function mediaResponseFromCache(entry: CachedMediaChunk, corsHeaders: Record<string, string>, isPlaylist: boolean): Response {
  const h: Record<string, string> = {
    ...corsHeaders,
    'Content-Type': entry.contentType || (isPlaylist ? 'application/vnd.apple.mpegurl' : 'application/octet-stream'),
    'Content-Length': String(entry.body.byteLength),
    'Accept-Ranges': 'bytes',
    'X-Proxy-Cache': 'HIT',
  };
  if (entry.contentRange) h['Content-Range'] = entry.contentRange;
  const copy = new Uint8Array(entry.body.byteLength);
  copy.set(entry.body);
  return new Response(copy, { status: entry.status, headers: h });
}

export async function handleMovieStreamProxy(request: Request): Promise<Response> {
  const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });

  const reqUrl = new URL(request.url);
  const targetUrl = (reqUrl.searchParams.get('url') || '').trim();
  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'url required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return new Response(JSON.stringify({ error: 'invalid url' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isDisallowedHost(parsed.hostname)) {
    return new Response(JSON.stringify({ error: 'unsupported or disallowed target' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }

  const headers = upstreamHeaders(targetUrl, parseProxyHeaders(reqUrl.searchParams.get('headers')));
  const allowNonEnglishAudio = headers['__frostAllowNonEnglishAudio'] === '1';
  delete headers['__frostAllowNonEnglishAudio'];

  const reqRange = request.headers.get('range');
  const rangeMatch = reqRange?.match(/^bytes=(\d+)-(\d*)$/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = rangeMatch[2] ? Math.min(Number(rangeMatch[2]), start + MAX_CHUNK - 1) : start + 4 * 1024 * 1024 - 1;
    headers.Range = `bytes=${start}-${end}`;
  } else if (reqRange) {
    headers.Range = reqRange;
  }

  const cacheKey = `${targetUrl}|${reqRange || ''}|${headers.Referer || ''}`;
  const cached = cacheGetMedia(cacheKey);
  if (cached) return mediaResponseFromCache(cached, corsHeaders, cached.contentType.includes('mpegurl'));

  const controller = new AbortController();
  const onClientAbort = () => controller.abort();
  if (request.signal?.aborted) controller.abort();
  else request.signal?.addEventListener('abort', onClientAbort, { once: true });

  const isVidnestTarget = parsed.hostname.toLowerCase().endsWith('vidnest.fun');
  const timer = setTimeout(() => controller.abort(), isVidnestTarget ? 14000 : 15000);
  let activeHeaders = headers;

  try {
    let r: Response | null = null;
    if (!isEdgeRuntime()) {
      const fastBypass = await fetchWithFast403Bypass(targetUrl, headers, controller.signal);
      if (fastBypass.response && fastBypass.response.ok) {
        r = fastBypass.response;
        activeHeaders = fastBypass.headersUsed;
      }
    }
    if (!r) {
      const mediaOrigin = parsed.origin;
      const bareHeaders: Record<string, string> = { 'User-Agent': SCRAPER_UA, Accept: '*/*' };
      if (headers.Range) bareHeaders.Range = headers.Range;
      const primaryIsMediaProfile = headers.Referer === mediaOrigin + '/' && headers.Origin === mediaOrigin;
      const headerPlan: Array<Record<string, string>> = [
        headers,
        ...(primaryIsMediaProfile ? [] : [{ ...headers, Referer: mediaOrigin + '/', Origin: mediaOrigin }]),
        bareHeaders,
        ...(isVidnestTarget ? [{ ...bareHeaders, Referer: 'https://vidnest.fun/', Origin: 'https://vidnest.fun' }] : []),
      ];
      for (let attempt = 0; attempt < headerPlan.length; attempt++) {
        if (controller.signal.aborted) break;
        const useHeaders = headerPlan[attempt];
        activeHeaders = useHeaders;
        try {
          r = await fetch(targetUrl, { headers: useHeaders, redirect: 'follow', signal: controller.signal });
          if (!controller.signal.aborted && !isEdgeRuntime() && (r.status === 401 || r.status === 403)) {
            const impit = await getEngineImpitClient();
            if (impit) {
              r.body?.cancel().catch(() => {});
              r = await impit.fetch(targetUrl, { headers: useHeaders, redirect: 'follow', signal: controller.signal });
            }
          }
        } catch (fetchErr) {
          if (controller.signal.aborted) throw fetchErr;
          if (!isEdgeRuntime()) {
            const impit = await getEngineImpitClient();
            if (impit) {
              try {
                r = await impit.fetch(targetUrl, { headers: useHeaders, redirect: 'follow', signal: controller.signal });
              } catch {}
            }
          }
          if (!r) {
            if (attempt === 2 || controller.signal.aborted) throw fetchErr;
            await new Promise((resolve) => setTimeout(resolve, 200));
            continue;
          }
        }
        if (!r || r.ok) break;
        const status = r.status;
        r.body?.cancel().catch(() => {});
        if (status === 401 || status === 403 || status === 407) {
          if (attempt + 1 < headerPlan.length) continue;
          break;
        }
        if ((status === 429 || status === 502 || status === 503 || status === 504) && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          continue;
        }
        break;
      }
    }
    clearTimeout(timer);
    if (controller.signal.aborted) {
      r?.body?.cancel().catch(() => {});
      return new Response(null, { status: 499, headers: corsHeaders });
    }
    if (!r || !r.ok) return new Response(null, { status: r?.status || 502, headers: corsHeaders });

    const ct = r.headers.get('content-type') || '';
    const reader = r.body?.getReader();
    const first = reader ? await reader.read() : { done: true as const, value: undefined };
    const head = first.value ? new TextDecoder().decode(first.value.subarray(0, 16)) : '';
    const isPlaylist = ct.includes('mpegurl') || head.trimStart().startsWith('#EXTM3U');

    if (isPlaylist) {
      const chunks: Uint8Array[] = first.value ? [first.value] : [];
      if (reader) {
        for (let c = await reader.read(); !c.done; c = await reader.read()) {
          if (c.value) chunks.push(c.value);
        }
      }
      const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      const rawText = new TextDecoder().decode(merged);
      const hostToken = new URL(targetUrl).searchParams.get('token');
      const resolvedBase = r.url || targetUrl;
      const compactHeaders: Record<string, string | null> = {};
      for (const [hk, hv] of Object.entries(activeHeaders)) {
        const low = hk.toLowerCase();
        if (low === 'referer' || low === 'origin' || low === 'cookie' || low === '__frostallownonenglishaudio') {
          compactHeaders[hk] = hv == null ? null : String(hv);
        }
      }
      const wrap = (ref: string) => {
        const abs = childUrl(ref, resolvedBase, hostToken);
        return mintProxyUrl(abs, compactHeaders);
      };

      let firstEnglishAudioAssigned = false;
      const text = rawText
        .split(/\r?\n/)
        .filter((line) => {
          const t = line.trim();
          if (!allowNonEnglishAudio && isNonEnglishAudioLine(t)) return false;
          if (t.startsWith('#EXT-X-MEDIA:') && t.includes('TYPE=SUBTITLES')) {
            return !isNonEnglishAudioLine(t.replace('TYPE=SUBTITLES', 'TYPE=AUDIO'));
          }
          return true;
        })
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#EXT-X-MEDIA:') && trimmed.includes('TYPE=AUDIO')) {
            let updated = line;
            if (!firstEnglishAudioAssigned) {
              firstEnglishAudioAssigned = true;
              updated = updated.includes('DEFAULT=')
                ? updated.replace(/DEFAULT=(?:YES|NO)/g, 'DEFAULT=YES')
                : updated + ',DEFAULT=YES';
              updated = updated.includes('AUTOSELECT=')
                ? updated.replace(/AUTOSELECT=(?:YES|NO)/g, 'AUTOSELECT=YES')
                : updated + ',AUTOSELECT=YES';
            } else {
              updated = updated.replace(/DEFAULT=YES/g, 'DEFAULT=NO');
              if (updated.includes('AUTOSELECT=NO')) updated = updated.replace('AUTOSELECT=NO', 'AUTOSELECT=YES');
            }
            line = updated;
          }
          if (trimmed.startsWith('#')) {
            return line.replace(/URI="([^"]+)"/g, (_m, ref) => {
              const resolved = childUrl(ref, resolvedBase, hostToken);
              if (trimmed.includes('TYPE=SUBTITLES') && /\.srt(\?|$)/i.test(resolved)) {
                return `URI="/api/movie-server/caption?url=${encodeURIComponent(resolved)}"`;
              }
              return `URI="${wrap(ref)}"`;
            });
          }
          return wrap(trimmed);
        })
        .join('\n');

      if (text.includes('#EXT-X-ENDLIST') || /#EXT-X-PLAYLIST-TYPE:VOD/i.test(text)) {
        cachePutMedia(cacheKey, { status: 200, contentType: 'application/vnd.apple.mpegurl', body: new TextEncoder().encode(text) });
      }
      return new Response(text, {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-cache, no-store, must-revalidate' },
      });
    }

    const outHeaders = new Headers(corsHeaders);
    for (const h of PASS_HEADERS) {
      const v = r.headers.get(h);
      if (v) outHeaders.set(h, v);
    }
    if (r.headers.get('content-encoding')) {
      outHeaders.delete('content-length');
      outHeaders.delete('content-range');
    }
    if (!ct) outHeaders.set('Content-Type', 'application/octet-stream');
    if (first.done && !first.value) return new Response(null, { status: r.status, headers: outHeaders });

    let firstChunk = first.value;
    if (firstChunk && firstChunk.length > 256) {
      const box4 =
        firstChunk.length >= 8
          ? String.fromCharCode(firstChunk[4], firstChunk[5], firstChunk[6], firstChunk[7])
          : '';
      const isFmp4Box =
        box4 === 'ftyp' ||
        box4 === 'styp' ||
        box4 === 'moof' ||
        box4 === 'sidx' ||
        box4 === 'emsg' ||
        box4 === 'mdat' ||
        box4 === 'prft' ||
        box4 === 'free' ||
        box4 === 'skip';
      if (isFmp4Box) {
        if (!ct.startsWith('video/') && !ct.startsWith('audio/')) {
          outHeaders.set('Content-Type', 'video/mp4');
        }
      } else {
        const tsOffset = findMaskedTsOffset(firstChunk);
        if (tsOffset > 0) {
          firstChunk = firstChunk.subarray(tsOffset);
          outHeaders.set('Content-Type', 'video/mp2t');
          outHeaders.delete('content-length');
          outHeaders.delete('content-range');
        } else if (tsOffset === 0 && !ct.startsWith('video/') && !ct.startsWith('audio/')) {
          outHeaders.set('Content-Type', 'video/mp2t');
        }
      }
    }

    const clen = Number(outHeaders.get('content-length') || '0');
    // For un-ranged small/medium HLS segments (<= 2.5MB), read upstream chunks directly into a
    // clean buffer with an exact single Content-Length header — never drain & reuse a ReadableStream.
    if (r.status === 200 && !reqRange && (!clen || clen <= 2.5 * 1024 * 1024)) {
      const segChunks: Uint8Array[] = firstChunk ? [firstChunk] : [];
      let segTotal = firstChunk ? firstChunk.byteLength : 0;
      let exceedCache = false;
      if (reader && !first.done) {
        while (true) {
          const c = await reader.read();
          if (c.done) break;
          if (c.value && c.value.byteLength > 0) {
            segChunks.push(c.value);
            segTotal += c.value.byteLength;
            if (segTotal > 4 * 1024 * 1024) {
              exceedCache = true;
              break;
            }
          }
        }
      }
      if (!exceedCache) {
        const bytes = new Uint8Array(segTotal);
        let pos = 0;
        for (const ch of segChunks) {
          bytes.set(ch, pos);
          pos += ch.byteLength;
        }
        const finalHeaders = new Headers(outHeaders);
        finalHeaders.delete('content-range');
        finalHeaders.set('Content-Length', String(bytes.byteLength));
        if (bytes.byteLength > 0 && bytes.byteLength <= 2.5 * 1024 * 1024) {
          cachePutMedia(cacheKey, {
            status: 200,
            contentType: finalHeaders.get('content-type') || 'application/octet-stream',
            body: bytes,
          });
        }
        return new Response(bytes, { status: 200, headers: finalHeaders });
      }
      // Segment exceeded 4MB while reading: stream the already-read prefix + remainder without Content-Length
      outHeaders.delete('content-length');
      outHeaders.delete('content-range');
      let prefixIdx = 0;
      const tailStream = new ReadableStream<Uint8Array>({
        start(ctrl) {
          while (prefixIdx < segChunks.length) {
            ctrl.enqueue(segChunks[prefixIdx++]);
          }
        },
        async pull(ctrl) {
          if (!reader) return ctrl.close();
          try {
            const c = await reader.read();
            if (c.done) ctrl.close();
            else if (c.value) ctrl.enqueue(c.value);
          } catch (err) {
            try { ctrl.error(err); } catch {}
          }
        },
        cancel() {
          controller.abort();
          reader?.cancel().catch(() => {});
        },
      });
      return new Response(tailStream, { status: r.status, headers: outHeaders });
    }

    const bodyStream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        if (firstChunk) ctrl.enqueue(firstChunk);
        if (first.done) ctrl.close();
      },
      async pull(ctrl) {
        if (!reader) return ctrl.close();
        try {
          const c = await reader.read();
          if (c.done) ctrl.close();
          else if (c.value) ctrl.enqueue(c.value);
        } catch (err) {
          try { ctrl.error(err); } catch {}
        }
      },
      cancel() {
        controller.abort();
        reader?.cancel().catch(() => {});
      },
    });

    return new Response(bodyStream, { status: r.status, headers: outHeaders });
  } catch (err: any) {
    clearTimeout(timer);
    return new Response(JSON.stringify({ error: err?.message || 'Proxy error' }), { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
}

// ---------- Exact IMDb-matched subtitles & SRT/ASS -> VTT caption proxy ----------

const SUB_LANG_LABELS: Record<string, string> = {
  eng: 'English', en: 'English', spa: 'Spanish', es: 'Spanish', spl: 'Spanish (Latin America)',
  fra: 'French', fre: 'French', fr: 'French', deu: 'German', ger: 'German', de: 'German',
  por: 'Portuguese', pt: 'Portuguese', pob: 'Portuguese (Brazil)', ita: 'Italian', it: 'Italian',
  ara: 'Arabic', ar: 'Arabic', rus: 'Russian', ru: 'Russian', jpn: 'Japanese', ja: 'Japanese',
  kor: 'Korean', ko: 'Korean', chi: 'Chinese', zho: 'Chinese', zh: 'Chinese', hin: 'Hindi', hi: 'Hindi',
  tur: 'Turkish', tr: 'Turkish', nld: 'Dutch', dut: 'Dutch', nl: 'Dutch', pol: 'Polish', pl: 'Polish',
  vie: 'Vietnamese', vi: 'Vietnamese', tha: 'Thai', th: 'Thai', ind: 'Indonesian', id: 'Indonesian',
  ukr: 'Ukrainian', uk: 'Ukrainian', heb: 'Hebrew', he: 'Hebrew', ell: 'Greek', gre: 'Greek', el: 'Greek',
  ces: 'Czech', cs: 'Czech', hun: 'Hungarian', hu: 'Hungarian', fas: 'Persian', per: 'Persian', fa: 'Persian',
};

const captionCache = new Map<string, { at: number; captions: MovieCaption[] }>();

async function resolveImdbIdByTitle(type: 'movie' | 'tv', title: string): Promise<string | null> {
  const cleanTitle = title.trim();
  if (!cleanTitle) return null;
  const order: Array<'series' | 'movie'> = type === 'tv' ? ['series', 'movie'] : ['movie', 'series'];
  for (const kind of order) {
    try {
      const resp = await fetch(
        `https://v3-cinemeta.strem.io/catalog/${kind}/top/search=${encodeURIComponent(cleanTitle)}.json`,
        { headers: { 'User-Agent': SCRAPER_UA, Accept: 'application/json' }, signal: AbortSignal.timeout(5000) }
      );
      if (!resp.ok) continue;
      const data = (await resp.json()) as { metas?: Array<{ id?: string; name?: string }> };
      const metas = Array.isArray(data?.metas) ? data.metas : [];
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const targetNorm = norm(cleanTitle);
      const exact = metas.find((m) => m?.id && /^tt\d+$/i.test(m.id) && norm(m.name || '') === targetNorm);
      if (exact?.id) return exact.id.toLowerCase();
    } catch {}
  }
  return null;
}

export async function scrapeMovieCaptions(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  extra?: { imdbId?: string | null; title?: string | null; tmdbId?: string | null }
): Promise<MovieCaption[]> {
  const cleanId = String(tmdbId || '').trim();
  const explicitTmdb = extra?.tmdbId && /^\d+$/.test(extra.tmdbId.trim()) ? extra.tmdbId.trim() : null;
  const numericTmdb = explicitTmdb || (/^\d+$/.test(cleanId) ? cleanId : null);
  const explicitImdb = extra?.imdbId && /^tt\d+$/i.test(extra.imdbId.trim()) ? extra.imdbId.trim().toLowerCase() : null;
  const cleanTitle = (extra?.title || '').trim();
  const cacheKey = `${type}:${explicitImdb || cleanId}:${numericTmdb || ''}:${cleanTitle.toLowerCase()}:${season ?? ''}:${episode ?? ''}`;
  const hit = captionCache.get(cacheKey);
  if (hit && Date.now() - hit.at < (hit.captions.length > 0 ? CACHE_TTL : 15_000)) return hit.captions;

  const flixHqPromise: Promise<MovieCaption[]> = numericTmdb
    ? import('../vidnestExtractors').then((m) => m.fetchFlixHqCaptions(type, numericTmdb, season, episode)).catch(() => [])
    : Promise.resolve([]);

  const wyzieQueryId = explicitImdb || numericTmdb || (/^(tt\d+|\d+)$/i.test(cleanId) ? cleanId : '');
  const wyziePromise: Promise<MovieCaption[]> = wyzieQueryId
    ? (async () => {
        try {
          const qs = type === 'tv'
            ? `?id=${encodeURIComponent(wyzieQueryId)}&season=${Number(season || 1)}&episode=${Number(episode || 1)}`
            : `?id=${encodeURIComponent(wyzieQueryId)}`;
          const r = await fetch(`https://sub.wyzie.ru/search${qs}`, {
            headers: { 'User-Agent': SCRAPER_UA, Accept: 'application/json' },
            signal: AbortSignal.timeout(5500),
          });
          if (!r.ok) return [];
          const rows = (await r.json().catch(() => null)) as Array<Record<string, any>> | null;
          if (!Array.isArray(rows)) return [];
          const out: MovieCaption[] = [];
          const seen = new Set<string>();
          for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const url = typeof row?.url === 'string' ? row.url.trim() : '';
            if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
            const rawLang = String(row?.language || row?.lang || '').trim().toLowerCase();
            const rawDisplay = String(row?.display || row?.label || '').trim();
            if (rawLang !== 'en' && rawLang !== 'eng' && !/\benglish\b/i.test(rawDisplay)) continue;
            seen.add(url);
            const relText = String(row?.release || row?.fileName || row?.source || '').trim();
            const isWeb = /\b(web[-._]?dl|webrip|amzn|nf|netflix|dsnp|atvp|hmax|max|hulu|itunes)\b/i.test(relText);
            const tag = [isWeb ? 'WEB-DL Synced' : 'Wyzie Synced', row?.isHearingImpaired ? 'CC' : ''].filter(Boolean).join(' · ');
            out.push({
              id: `wyzie-${String(row?.id || i)}`,
              url,
              label: `English (${tag})`,
              lang: 'en',
              source: 'wyzie',
              release: relText || 'Wyzie Synced Subtitle',
            });
          }
          return out.slice(0, 8);
        } catch {
          return [];
        }
      })()
    : Promise.resolve([]);

  let imdbId: string | null = explicitImdb;
  if (!imdbId && /^tt\d+$/i.test(cleanId)) imdbId = cleanId.toLowerCase();
  if (!imdbId && numericTmdb) imdbId = await resolveImdbIdFromTmdb(type, numericTmdb);
  if (!imdbId && cleanTitle) imdbId = await resolveImdbIdByTitle(type, cleanTitle);
  if (!imdbId && numericTmdb) imdbId = await resolveImdbIdFromTmdb(type === 'tv' ? 'movie' : 'tv', numericTmdb);

  // Direct OpenSubtitles REST API (api.opensubtitles.com is the opensubtitles.org service)
  // when an API key is configured. Falls back to the OpenSubtitles mirror below.
  const openSubtitlesRestPromise: Promise<MovieCaption[]> = (async () => {
    const apiKey = (typeof process !== 'undefined' && (process.env.OPENSUBTITLES_API_KEY || process.env.OPENSUBTITLES_KEY)) || '';
    if (!apiKey) return [];
    const headers: Record<string, string> = {
      'Api-Key': apiKey,
      'User-Agent': 'MeltedPlayer v1.0',
      Accept: 'application/json',
    };
    try {
      const params = new URLSearchParams({ languages: 'en', order_by: 'download_count', order_direction: 'desc' });
      if (imdbId) params.set('imdb_id', imdbId.replace(/^tt/i, ''));
      else if (numericTmdb) params.set('tmdb_id', numericTmdb);
      else if (cleanTitle) params.set('query', cleanTitle);
      else return [];
      if (type === 'tv') {
        params.set('season_number', String(Math.max(1, Number(season) || 1)));
        params.set('episode_number', String(Math.max(1, Number(episode) || 1)));
      }
      const r = await fetch(`https://api.opensubtitles.com/api/v1/subtitles?${params.toString()}`, {
        headers,
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) return [];
      const json = (await r.json().catch(() => null)) as any;
      const rows: any[] = Array.isArray(json?.data) ? json.data : [];
      const out: MovieCaption[] = [];
      for (const row of rows) {
        if (out.length >= 6) break;
        const attr = row?.attributes;
        if (!attr) continue;
        const lang = String(attr.language || '').toLowerCase();
        if (lang && lang !== 'en' && lang !== 'eng') continue;
        const fileId = attr?.files?.[0]?.file_id ?? attr?.files?.[0]?.fileId;
        if (!fileId) continue;
        const release = String(attr.release || attr.feature_details?.title || attr.feature_details?.movie_name || 'OpenSubtitles');
        try {
          const dl = await fetch('https://api.opensubtitles.com/api/v1/download', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({ file_id: fileId }),
            signal: AbortSignal.timeout(6000),
          });
          if (!dl.ok) continue;
          const dj = (await dl.json().catch(() => null)) as any;
          const link = typeof dj?.link === 'string' ? dj.link.replace(/^http:/i, 'https:') : '';
          if (!/^https?:\/\//i.test(link)) continue;
          const tag = /\b(web[-._]?dl|webrip)\b/i.test(release) ? 'WEB-DL' : /\b(bluray|blu[-._]?ray|remux)\b/i.test(release) ? 'BluRay' : '';
          out.push({
            id: `os-${String(row.id ?? fileId)}`,
            url: link,
            label: `English${tag ? ` (${tag})` : ''} · OpenSubtitles.org`,
            lang: 'en',
            release,
            source: 'opensubtitles',
          });
        } catch {}
      }
      return out;
    } catch {
      return [];
    }
  })();

  let openSubCaptions: MovieCaption[] = [];
  if (imdbId) {
    const target =
      type === 'tv'
        ? `https://opensubtitles-v3.strem.io/subtitles/series/${imdbId}:${Number(season || 1)}:${Number(episode || 1)}.json`
        : `https://opensubtitles-v3.strem.io/subtitles/movie/${imdbId}.json`;
    try {
      const resp = await fetch(target, { headers: { 'User-Agent': SCRAPER_UA, Accept: 'application/json' }, signal: AbortSignal.timeout(7000) });
      if (resp.ok) {
        const data = (await resp.json()) as { subtitles?: Array<Record<string, any>> };
        const rawSubs = Array.isArray(data?.subtitles) ? data.subtitles : [];
        const seenUrls = new Set<string>();
        const filtered = rawSubs.filter((item) => {
          const url = typeof item?.url === 'string' ? item.url.trim() : '';
          if (!/^https?:\/\//i.test(url) || seenUrls.has(url)) return false;
          const fname = String(item?.subtitleFileName || item?.url || '').toLowerCase();
          if (/\.(sub|idx|sup|rar|zip|7z)(\?|$)/i.test(fname)) return false;
          seenUrls.add(url);
          return true;
        });
        const normCode = (c: unknown) => String(c || 'und').trim().toLowerCase();
        const isEn = (c: string) => c === 'eng' || c === 'en';
        const score = (item: Record<string, any>) => {
          const txt = `${item?.releaseFormat || ''} ${item?.subtitleFileName || ''} ${item?.movieReleaseName || ''} ${item?.releaseGroup || ''}`.toLowerCase();
          let s = 0;
          if (/\b(web[-._]?dl|webrip|web|amzn|nf|netflix|dsnp|atvp|hmax|max|hulu|itunes)\b/i.test(txt)) s += 135;
          if (/\b(bluray|blu[-._]?ray|bdrip|brrip|remux)\b/i.test(txt)) s += 40;
          if (/\b(forced|foreign[\s._-]*only|signs[\s._-]*only)\b/i.test(txt)) s -= 220;
          if (/\b(cam|hdcam|telesync|hdts|ts|tc|screener|trailer|sample)\b/i.test(txt)) s -= 160;
          return s;
        };
        const sorted = [...filtered].sort((a, b) => (isEn(normCode(b.lang)) ? 1 : 0) - (isEn(normCode(a.lang)) ? 1 : 0) || score(b) - score(a));
        openSubCaptions = sorted.map((item, idx) => {
          const code = normCode(item.lang);
          const baseName = isEn(code) ? 'English' : SUB_LANG_LABELS[code] || code.toUpperCase();
          const allMeta = `${item?.subtitleFileName || ''} ${item?.movieReleaseName || ''} ${item?.releaseGroup || ''}`;
          const tag = /web[-._]?dl|webrip|amzn|dsnp|atvp|hmax|nf\b/i.test(allMeta)
            ? 'WEB-DL'
            : /bluray|blu[-._]?ray|bdrip|brrip|remux/i.test(allMeta)
              ? 'BluRay'
              : '';
          return {
            id: String(item.id || `sub-${idx}`),
            url: String(item.url),
            label: tag ? `${baseName} (${tag}) · OpenSubtitles` : `${baseName} · OpenSubtitles`,
            lang: isEn(code) ? 'en' : code,
            release: tag || 'OpenSubtitles captions',
            source: 'opensubtitles',
          };
        });
      }
    } catch {}
  }

  const [flixHqCaps, wyzieCaps, openSubRestCaps] = await Promise.all([flixHqPromise, wyziePromise, openSubtitlesRestPromise]);
  const seenMerged = new Set<string>();
  const captions: MovieCaption[] = [];
  for (const c of [...openSubRestCaps, ...openSubCaptions, ...flixHqCaps, ...wyzieCaps]) {
    if (!c?.url || seenMerged.has(c.url)) continue;
    seenMerged.add(c.url);
    captions.push(c);
  }
  captionCache.set(cacheKey, { at: Date.now(), captions });
  return captions;
}

const SUB_SPAM_RE =
  /(?:opensubtitles\.org|opensubtitles\.com|subscene\.com|yts\.mx|yify|addic7ed\.com|podnapisi\.net|subdl\.com|advertise your product|become a vip|please rate this subtitle|downloaded from)/i;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;|&#160;/gi, ' ');
}

function parseTimestampToSeconds(raw: string): number | null {
  const clean = raw.trim().replace(/\s+/g, '').replace(',', '.');
  const m = clean.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) return null;
  const hh = parseInt(m[1] ?? '0', 10);
  const mm = parseInt(m[2], 10);
  const ss = parseInt(m[3], 10);
  const ms = parseInt((m[4] ?? '0').padEnd(3, '0'), 10);
  return [hh, mm, ss, ms].some(Number.isNaN) ? null : hh * 3600 + mm * 60 + ss + ms / 1000;
}

function formatSecondsToVtt(totalSec: number): string {
  const totalMs = Math.round(Math.max(0, totalSec) * 1000);
  const hh = Math.floor(totalMs / 3600000);
  const mm = Math.floor((totalMs % 3600000) / 60000);
  const ss = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function cleanCuePayload(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\N/gi, '\n')
      .replace(/\\n/gi, '\n')
      .replace(/<\/?(?:font|span|b|i|u|c|v|ruby|rt|lang)[^>]*>/gi, '')
      .replace(/<\d{2}:\d{2}(?::\d{2})?[.,]\d{3}>/g, '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  )
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

export function convertSubtitleTextToVtt(rawText: string, offsetSec = 0): string {
  const clean = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!clean) return 'WEBVTT\n\n';
  const shift = Number.isFinite(offsetSec) ? offsetSec : 0;
  const cues: Array<{ start: number; end: number; settings: string; text: string }> = [];

  if (clean.includes('[Events]') && /^Dialogue:/m.test(clean)) {
    for (const line of clean.split('\n')) {
      if (!line.startsWith('Dialogue:')) continue;
      const parts = line.slice(9).split(',');
      if (parts.length < 10) continue;
      const s = parseTimestampToSeconds(parts[1]);
      const e = parseTimestampToSeconds(parts[2]);
      if (s === null || e === null) continue;
      const start = Math.max(0, s + shift);
      const end = Math.max(0, e + shift);
      const text = cleanCuePayload(parts.slice(9).join(','));
      if (end > start && text && !(text.length <= 160 && SUB_SPAM_RE.test(text))) {
        cues.push({ start, end, settings: '', text });
      }
    }
  } else {
    const timingRe = /^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}|\d{1,2}:\d{2}[,.]\d{1,3})(.*)$/;
    let pending: { start: number; end: number; settings: string; lines: string[] } | null = null;
    const commit = () => {
      if (!pending) return;
      const text = cleanCuePayload(pending.lines.join('\n'));
      if (text && !(text.length <= 160 && SUB_SPAM_RE.test(text))) {
        cues.push({ start: pending.start, end: pending.end, settings: pending.settings, text });
      }
      pending = null;
    };
    const lines = clean.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      const match = line.match(timingRe);
      if (match) {
        commit();
        const s = parseTimestampToSeconds(match[1]);
        const e = parseTimestampToSeconds(match[2]);
        if (s !== null && e !== null) {
          const start = Math.max(0, s + shift);
          const end = Math.max(0, e + shift);
          if (end > start) pending = { start, end, settings: match[3]?.trim() ? ' ' + match[3].trim() : '', lines: [] };
        }
        continue;
      }
      if (!line || /^(?:WEBVTT|NOTE|STYLE|REGION)\b/i.test(line)) {
        commit();
        continue;
      }
      if (/^\d+$/.test(line) && lines[i + 1] && timingRe.test(lines[i + 1].trim())) {
        commit();
        continue;
      }
      if (pending) pending.lines.push(line);
    }
    commit();
  }

  cues.sort((a, b) => a.start - b.start || a.end - b.end);
  const out = ['WEBVTT', ''];
  for (const c of cues) {
    out.push(`${formatSecondsToVtt(c.start)} --> ${formatSecondsToVtt(c.end)}${c.settings}\n${c.text}\n`);
  }
  return out.join('\n');
}

export async function handleMovieCaptionProxy(request: Request): Promise<Response> {
  const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });

  const reqUrl = new URL(request.url);
  const targetUrl = (reqUrl.searchParams.get('url') || '').trim();
  const rawOffset = reqUrl.searchParams.get('offset');
  const offsetSec = rawOffset ? Math.max(-600, Math.min(600, parseFloat(rawOffset) || 0)) : 0;
  if (!targetUrl) {
    return new Response('WEBVTT\n\n', { status: 400, headers: { ...corsHeaders, 'Content-Type': 'text/vtt; charset=utf-8' } });
  }
  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return new Response('Invalid URL', { status: 400, headers: corsHeaders });
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isDisallowedHost(parsed.hostname)) {
    return new Response('Disallowed caption URL', { status: 400, headers: corsHeaders });
  }

  const rawReferer = (reqUrl.searchParams.get('referer') || '').trim();
  const safeReferer = (() => {
    try {
      const r = new URL(rawReferer);
      return (r.protocol === 'http:' || r.protocol === 'https:') && !isDisallowedHost(r.hostname) ? r : null;
    } catch {
      return null;
    }
  })();
  const headerAttempts: Array<Record<string, string>> = [
    ...(safeReferer ? [{ 'User-Agent': SCRAPER_UA, Accept: '*/*', Referer: safeReferer.href, Origin: safeReferer.origin }] : []),
    { 'User-Agent': SCRAPER_UA, Accept: '*/*' },
    { 'User-Agent': SCRAPER_UA, Accept: '*/*', Referer: 'https://vidnest.fun/', Origin: 'https://vidnest.fun' },
    { 'User-Agent': SCRAPER_UA, Accept: '*/*', Referer: `${parsed.origin}/`, Origin: parsed.origin },
  ];

  try {
    let upstream: Response | null = null;
    for (const hdrs of headerAttempts) {
      try {
        const res = await fetch(targetUrl, { headers: hdrs, redirect: 'follow', signal: AbortSignal.timeout(9000) });
        if (res.ok) {
          upstream = res;
          break;
        }
        if (!upstream) upstream = res;
      } catch {}
    }
    if (!upstream || !upstream.ok) {
      return new Response('Upstream subtitle error', { status: upstream?.status || 502, headers: corsHeaders });
    }
    const buf = new Uint8Array(await upstream.arrayBuffer());
    let text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    if (text.includes('\uFFFD')) {
      try { text = new TextDecoder('windows-1252').decode(buf); } catch {}
    }
    if (/^<!doctype|^<html/i.test(text.trimStart())) {
      return new Response('Invalid subtitle response', { status: 502, headers: corsHeaders });
    }
    return new Response(convertSubtitleTextToVtt(text, offsetSec), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'text/vtt; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
    });
  } catch (err: any) {
    return new Response(err?.message || 'Caption fetch failed', { status: 502, headers: corsHeaders });
  }
}
