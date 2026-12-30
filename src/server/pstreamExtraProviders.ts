// Community-maintained extractors adapted cleanly from:
// - ThePrimeDev/pstream-providers (p-stream/providers ecosystem)
// - giammirove/videogatherer (AJAX search -> episode/server -> sources -> UpCloud/MegaCloud)
//
// Note on Pipepito/acestream-scraper:
// Pipepito/acestream-scraper discovers Live TV P2P `acestream://` channel IDs
// and EPG metadata (which require a local AceStream Engine / Docker daemon
// and are not browser-playable on-demand TMDB movie/episode streams). Public
// browser-playable Live TV + EPG lives in `src/server/epgService.ts`.

import {
  apiBrowserHeaders,
  fastFetch,
  isEnglishLanguageTag,
  isSuspectHscowCamUrl,
  isValidMediaUrl,
  SCRAPER_UA,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './providers';

const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';

function getTmdbKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY || TMDB_DEFAULT_KEY;
    }
  } catch {}
  return TMDB_DEFAULT_KEY;
}

const titleCache = new Map<string, { title: string; year: number }>();

async function resolveTmdbTitleYear(type: 'movie' | 'tv', tmdbId: string): Promise<{ title: string; year: number } | null> {
  const key = `${type}:${tmdbId}`;
  const hit = titleCache.get(key);
  if (hit) return hit;
  try {
    const endpoint = type === 'tv' ? `tv/${tmdbId}` : `movie/${tmdbId}`;
    const r = await fetch(`https://api.themoviedb.org/3/${endpoint}?api_key=${encodeURIComponent(getTmdbKey())}`, {
      headers: { 'User-Agent': SCRAPER_UA },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    const d: any = await r.json().catch(() => null);
    const title = String(type === 'tv' ? d?.name || d?.original_name || '' : d?.title || d?.original_title || '').trim();
    if (!title) return null;
    const dateStr = String(type === 'tv' ? d?.first_air_date || '' : d?.release_date || '');
    const year = Number(dateStr.slice(0, 4)) || 0;
    const res = { title, year };
    titleCache.set(key, res);
    if (titleCache.size > 300) {
      const oldest = titleCache.keys().next().value;
      if (oldest) titleCache.delete(oldest);
    }
    return res;
  } catch {
    return null;
  }
}

function collectSetCookies(res: Response): string {
  const getSetCookie = (res.headers as any).getSetCookie?.();
  if (Array.isArray(getSetCookie) && getSetCookie.length) {
    return getSetCookie.map((c: string) => c.split(';')[0].trim()).filter(Boolean).join('; ');
  }
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw
    .split(/,(?=[^;,\s]+=)/g)
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

// Follows Joken (`window.location.replace('...?ch=1&js=...')`) cookie challenges politely (max 2 hops)
async function fetchWithJsRedirect(url: string, referer: string, extra: Record<string, string> = {}): Promise<Response> {
  let currentUrl = url;
  let cookieJar = '';
  for (let hop = 0; hop < 3; hop++) {
    const hdrs: Record<string, string> = {
      ...apiBrowserHeaders(referer, extra),
      ...(cookieJar ? { Cookie: cookieJar } : {}),
    };
    const r = await fastFetch(currentUrl, { headers: hdrs, signal: AbortSignal.timeout(6500) });
    const fresh = collectSetCookies(r);
    if (fresh) cookieJar = cookieJar ? `${cookieJar}; ${fresh}` : fresh;
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('application/json')) return r;
    const clone = r.clone();
    const text = await clone.text().catch(() => '');
    const nextMatch = text.match(/window\.location\.replace\(['"]([^'"]+)['"]\)/i);
    if (nextMatch?.[1] && text.length < 2500) {
      r.body?.cancel?.().catch(() => {});
      currentUrl = new URL(nextMatch[1], currentUrl).href;
      continue;
    }
    return r;
  }
  return fastFetch(currentUrl, { headers: apiBrowserHeaders(referer, extra), signal: AbortSignal.timeout(6500) });
}

// ---------- 1. p-stream StreamBox / VidJoy (vidjoy.pro/embed/api/fastfetch) ----------

async function scrapePstreamStreamBox(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const s = Math.max(1, Number(season) || 1);
    const e = Math.max(1, Number(episode) || 1);
    const apiUrl =
      type === 'tv'
        ? `https://vidjoy.pro/embed/api/fastfetch/${encodeURIComponent(tmdbId)}/${s}/${e}?sr=0`
        : `https://vidjoy.pro/embed/api/fastfetch/${encodeURIComponent(tmdbId)}?sr=0`;

    const r = await fetchWithJsRedirect(apiUrl, 'https://vidjoy.pro/', { Accept: 'application/json, text/html, */*' });
    if (!r.ok) return [];
    const data: any = await r.json().catch(() => null);
    if (!data || !Array.isArray(data.url) || !data.url.length) return [];

    const captions: MovieCaption[] = Array.isArray(data.tracks)
      ? data.tracks
          .filter((t: any) => isValidMediaUrl(t?.url))
          .slice(0, 12)
          .map((t: any, idx: number) => ({
            id: `pstream-sb-cap-${idx}`,
            url: String(t.url).trim(),
            label: String(t.lang || t.code || 'Subtitle'),
            lang: String(t.code || t.lang || 'en').toLowerCase().slice(0, 3),
            source: 'pstream-streambox',
          }))
      : [];

    const hdrs: Record<string, string | null> =
      data.headers && typeof data.headers === 'object'
        ? data.headers
        : { Referer: 'https://vidjoy.pro/', Origin: 'https://vidjoy.pro' };

    const out: MovieStream[] = [];
    const seen = new Set<string>();
    for (const item of data.url) {
      const link = String(item?.link || item?.url || '').trim();
      if (!isValidMediaUrl(link) || isSuspectHscowCamUrl(link) || seen.has(link)) continue;
      if (!isEnglishLanguageTag(item?.lang || item?.language)) continue;
      seen.add(link);
      const resRaw = String(item?.resulation || item?.resolution || item?.quality || '').trim();
      const quality = /2160|4k/i.test(resRaw)
        ? '4K (2160p)'
        : /^\d{3,4}$/.test(resRaw)
          ? `${resRaw}p`
          : resRaw || undefined;
      out.push({
        url: link,
        type: /\.(mp4|mkv|webm)(\?|$)/i.test(link) ? 'file' : 'hls',
        ...(quality ? { quality } : {}),
        provider: 'pstream-streambox',
        providerName: data.provider ? `StreamBox (${data.provider})` : 'StreamBox',
        headers: hdrs,
        ...(captions.length ? { captions } : {}),
      });
    }
    return out;
  } catch {
    return [];
  }
}

// ---------- 2. p-stream RGShows (api.rgshows.ru) ----------

async function scrapePstreamRgShows(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const s = Math.max(1, Number(season) || 1);
    const e = Math.max(1, Number(episode) || 1);
    const apiUrl =
      type === 'tv'
        ? `https://api.rgshows.ru/main/tv/${encodeURIComponent(tmdbId)}/${s}/${e}`
        : `https://api.rgshows.ru/main/movie/${encodeURIComponent(tmdbId)}`;

    const r = await fastFetch(apiUrl, {
      headers: {
        'User-Agent': SCRAPER_UA,
        Accept: 'application/json, text/plain, */*',
        Referer: 'https://rgshows.me/',
        Origin: 'https://rgshows.me',
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!r.ok) return [];
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    const raw = await r.text();
    if (!ct.includes('json') && !raw.trimStart().startsWith('{')) return [];
    const data: any = JSON.parse(raw);
    const streamUrl = String(data?.stream?.url || '').trim();
    if (!isValidMediaUrl(streamUrl) || isSuspectHscowCamUrl(streamUrl)) return [];
    if (streamUrl.includes('vidsrc.stream')) return [];

    return [
      {
        url: streamUrl,
        type: /\.(mp4|mkv|webm)(\?|$)/i.test(streamUrl) ? 'file' : 'hls',
        provider: 'pstream-rgshows',
        providerName: 'RGShows',
        headers: { Referer: 'https://rgshows.me/', Origin: 'https://rgshows.me' },
      },
    ];
  } catch {
    return [];
  }
}

// ---------- 3. VideoGatherer AJAX FlixHQ / ZoeChip / LookMovie mirror scraper ----------

async function scrapeVideoGathererFlix(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const meta = await resolveTmdbTitleYear(type, tmdbId);
    if (!meta?.title) return [];

    const slugQuery = meta.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const sNum = Math.max(1, Number(season) || 1);
    const eNum = Math.max(1, Number(episode) || 1);
    const mirrors = ['https://zoechip.org', 'https://flixhq.pe'];

    for (const base of mirrors) {
      try {
        const searchResp = await fetchWithJsRedirect(`${base}/search/${encodeURIComponent(slugQuery)}`, `${base}/`);
        if (!searchResp.ok) continue;
        const html = await searchResp.text();
        if (html.includes('Just a moment') || html.includes('cf-browser-verification')) continue;

        const wantKind = type === 'tv' ? '/tv/' : '/movie/';
        const linkRe = new RegExp(`href=["'](/${type === 'tv' ? 'tv' : 'movie'}/[^"']+-(\\d+))["']`, 'gi');
        const matches = [...html.matchAll(linkRe)];
        const picked =
          matches.find((m) => m[1].toLowerCase().includes(slugQuery.slice(0, 8))) ||
          matches.find((m) => m[1].includes(wantKind));
        if (!picked?.[2]) continue;

        const mediaNumericId = picked[2];
        let ajaxId = '';

        if (type === 'movie') {
          const r = await fetchWithJsRedirect(`${base}/ajax/episode/list/${mediaNumericId}`, `${base}/`);
          if (!r.ok) continue;
          const epHtml = await r.text();
          ajaxId =
            epHtml.match(/data-linkid=["'](\d+)["']/i)?.[1] ||
            epHtml.match(/data-id=["'](\d+)["']/i)?.[1] ||
            '';
        } else {
          const sr = await fetchWithJsRedirect(`${base}/ajax/season/list/${mediaNumericId}`, `${base}/`);
          if (!sr.ok) continue;
          const seasonsHtml = await sr.text();
          const seasonPairs = [...seasonsHtml.matchAll(/data-id=["'](\d+)["'][^>]*>[^<]*?(\d+)/gi)];
          const seasonId =
            seasonPairs.find((p) => Number(p[2]) === sNum)?.[1] || seasonPairs[sNum - 1]?.[1] || seasonPairs[0]?.[1];
          if (!seasonId) continue;

          const er = await fetchWithJsRedirect(`${base}/ajax/season/episodes/${seasonId}`, `${base}/`);
          if (!er.ok) continue;
          const epsHtml = await er.text();
          const epIds = [...epsHtml.matchAll(/data-id=["'](\d+)["']/gi)].map((m) => m[1]);
          const epDataId = epIds[eNum - 1] || epIds[0];
          if (!epDataId) continue;

          const svr = await fetchWithJsRedirect(`${base}/ajax/episode/servers/${epDataId}`, `${base}/`);
          if (!svr.ok) continue;
          const svHtml = await svr.text();
          ajaxId = svHtml.match(/data-id=["'](\d+)["']/i)?.[1] || '';
        }

        if (!ajaxId) continue;
        const srcResp = await fetchWithJsRedirect(`${base}/ajax/episode/sources/${ajaxId}`, `${base}/`, {
          Accept: 'application/json, text/plain, */*',
        });
        if (!srcResp.ok) continue;
        const srcJson: any = await srcResp.json().catch(() => null);
        const embedLink = String(srcJson?.link || '').trim();
        if (!isValidMediaUrl(embedLink)) continue;

        // Resolve RabbitStream / MegaCloud / UpCloud getSources endpoint cleanly without embedding an iframe
        const embedUrlObj = new URL(embedLink);
        const embedIdMatch = embedUrlObj.pathname.match(/\/(?:e-\d+\/)?([A-Za-z0-9]+)/);
        const clipId = embedIdMatch?.[1];
        if (!clipId) continue;

        const sourcesApi = `${embedUrlObj.origin}/embed-2/v2/e-1/getSources?id=${encodeURIComponent(clipId)}`;
        const gs = await fastFetch(sourcesApi, {
          headers: apiBrowserHeaders(embedLink, {
            'X-Requested-With': 'XMLHttpRequest',
            Accept: 'application/json',
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (!gs.ok) continue;
        const gJson: any = await gs.json().catch(() => null);
        if (!gJson) continue;

        const captions: MovieCaption[] = Array.isArray(gJson.tracks)
          ? gJson.tracks
              .filter((t: any) => isValidMediaUrl(t?.file) && t?.kind !== 'thumbnails')
              .slice(0, 12)
              .map((t: any, idx: number) => ({
                id: `vg-cap-${idx}`,
                url: String(t.file),
                label: String(t.label || 'Subtitle'),
                lang: String(t.label || 'en').toLowerCase().slice(0, 3),
                source: 'vg-flixhq',
              }))
          : [];

        const rawSources = Array.isArray(gJson.sources) ? gJson.sources : [];
        const streams: MovieStream[] = [];
        for (const s of rawSources) {
          const u = String(s?.file || s?.url || '').trim();
          if (!isValidMediaUrl(u) || isSuspectHscowCamUrl(u)) continue;
          streams.push({
            url: u,
            type: /\.(mp4|mkv)(\?|$)/i.test(u) ? 'file' : 'hls',
            provider: 'vg-flixhq',
            providerName: `FlixGather (${new URL(base).hostname})`,
            headers: { Referer: embedUrlObj.origin + '/', Origin: embedUrlObj.origin },
            ...(captions.length ? { captions } : {}),
          });
        }
        if (streams.length) return streams;
      } catch {}
    }
    return [];
  } catch {
    return [];
  }
}

export const PSTREAM_EXTRA_PROVIDERS: ProviderTask[] = [
  {
    id: 'pstream-streambox',
    name: 'StreamBox (P-Stream)',
    timeout: 9_000,
    extract: scrapePstreamStreamBox,
  },
  {
    id: 'pstream-rgshows',
    name: 'RGShows (P-Stream)',
    timeout: 8_000,
    extract: scrapePstreamRgShows,
  },
  {
    id: 'vg-flixhq',
    name: 'VideoGatherer FlixHQ',
    timeout: 11_000,
    extract: scrapeVideoGathererFlix,
  },
];
