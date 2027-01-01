// Implementation of https://github.com/DivineChile/vidsrc-scraper
// Queries DivineChile/vidsrc-scraper's PROVIDERS list using:
//   movie: `${domain}/embed/movie/${tmdbId}`
//   tv:    `${domain}/embed/tv?tmdb=${tmdbId}&season=${season}&episode=${episode}`
// Extracts HLS (.m3u8) URLs and subtitle (.vtt/.srt) tracks cleanly in Node/TS
// (supports classic #the_frame / cloudnestra rcp->prorcp chains, modern
// data-api /vs_src.php -> CFG -> CONFIG -> WASM decrypt flows, and optional
// VIDSRC_PROXY_URL / impit Chrome TLS fingerprinting).

import {
  apiBrowserHeaders,
  decryptWasmUrls,
  isValidMediaUrl,
  parseTokenResponse,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './providers';

export const VIDSRC_SCRAPER_PROVIDERS = [
  'https://vidsrc.sh',
  'https://vidsrc2.ru',
  'https://vidsrc.ir',
  'https://vidsrcme.ru',
  'https://vidsrcme.su',
  'https://vidsrc-me.ru',
  'https://vidsrc.me',
  'https://vidsrc.io',
  'https://vidsrc.tw',
] as const;

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';

export interface VidsrcScraperProviderResult {
  hls_url: string | null;
  hls_urls?: string[];
  subtitles: string[];
  error: string | null;
}

export interface VidsrcScraperExtractResponse {
  success: boolean;
  results: Record<string, VidsrcScraperProviderResult>;
}

const SCRAPER_CACHE_TTL_MS = 15 * 60 * 1000;
const scraperCache = new Map<string, { timestamp: number; response: VidsrcScraperExtractResponse }>();

let impitClientPromise: Promise<{ fetch: typeof fetch } | null> | null = null;
async function getVidsrcHttpClient(): Promise<{ fetch: typeof fetch } | null> {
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
  const client = await getVidsrcHttpClient();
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

function isSubtitleUrl(url: string): boolean {
  return /\.(vtt|srt)(\?.*)?$/i.test(url) || url.includes('.vtt') || url.includes('.srt');
}

function extractSubtitlesFromText(text: string, baseUrl: string): string[] {
  const out = new Set<string>();
  const matches = text.match(/https?:\/\/[^"'`\s<>\\)]+\.(?:vtt|srt)(?:\?[^"'`\s<>\\)]*)?/gi) || [];
  for (const m of matches) {
    try {
      out.add(new URL(m, baseUrl).href);
    } catch {}
  }
  return [...out];
}

function extractDirectHlsFromText(text: string, baseUrl: string): string[] {
  const out = new Set<string>();
  const unescaped = text.replace(/\\\//g, '/');
  const absMatches = unescaped.match(/https?:\/\/[^"'`\s<>\\)]+\.m3u8(?:\?[^"'`\s<>\\)]*)?/gi) || [];
  for (const m of absMatches) {
    const clean = m.trim();
    if (isValidMediaUrl(clean)) out.add(clean);
  }
  const fileMatch = unescaped.match(/file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/gi) || [];
  for (const raw of fileMatch) {
    const inner = raw.replace(/^file\s*:\s*["']/i, '').replace(/["']$/, '');
    for (const part of inner.split(/\s+or\s+/i)) {
      const cand = part.trim();
      if (!cand) continue;
      try {
        const resolved = new URL(cand, baseUrl).href;
        if (isValidMediaUrl(resolved)) out.add(resolved);
      } catch {}
    }
  }
  return [...out];
}

function toCaptions(subUrls: string[], providerName: string): MovieCaption[] {
  return subUrls.slice(0, 12).map((u, idx) => ({
    id: `vidsrc-scraper-sub-${idx}`,
    url: u,
    label: `English${subUrls.length > 1 ? ` ${idx + 1}` : ''}`,
    lang: 'en',
    source: providerName,
  }));
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&#038;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'");
}

async function resolveClassicIframeChain(
  iframeSrc: string,
  referer: string,
  subtitles: Set<string>
): Promise<{ urls: string[]; origin: string }> {
  const visited = new Set<string>();
  const urls = new Set<string>();
  let currentUrl = new URL(decodeHtmlEntities(iframeSrc), referer).href;
  let currentRef = referer;
  let finalOrigin = new URL(currentUrl).origin;

  for (let hop = 0; hop < 4; hop++) {
    if (visited.has(currentUrl)) break;
    visited.add(currentUrl);

    const resp = await httpGet(
      currentUrl,
      apiBrowserHeaders(currentRef, { Accept: 'text/html,application/xhtml+xml,*/*;q=0.9' }),
      8000
    );
    if (!resp.ok) break;
    const html = await resp.text();
    const effectiveUrl = resp.url || currentUrl;
    finalOrigin = new URL(effectiveUrl).origin;

    for (const s of extractSubtitlesFromText(html, effectiveUrl)) subtitles.add(s);
    for (const h of extractDirectHlsFromText(html, effectiveUrl)) urls.add(h);
    if (urls.size > 0) break;

    const prorcpMatch = html.match(/\/(?:prorcp|srcrcp)\/[A-Za-z0-9+/=_-]+/);
    if (prorcpMatch) {
      currentRef = effectiveUrl;
      currentUrl = new URL(prorcpMatch[0], effectiveUrl).href;
      continue;
    }

    const nextIframe = html.match(/<iframe[^>]+src=["']([^"']+)["']/i)?.[1];
    if (nextIframe && !nextIframe.startsWith('about:')) {
      currentRef = effectiveUrl;
      currentUrl = new URL(decodeHtmlEntities(nextIframe), effectiveUrl).href;
      continue;
    }
    break;
  }

  return { urls: [...urls], origin: finalOrigin };
}

async function resolveVsSrcChain(
  apiPath: string,
  pageUrl: string,
  subtitles: Set<string>
): Promise<{ urls: string[]; origin: string; quality?: string }> {
  const baseOrigin = new URL(pageUrl).origin;
  const apiUrl = new URL(decodeHtmlEntities(apiPath), baseOrigin).href;
  const apiResp = await httpGet(
    apiUrl,
    apiBrowserHeaders(pageUrl, { Accept: 'application/json, text/plain, */*' }),
    8000
  );
  if (!apiResp.ok) return { urls: [], origin: baseOrigin };

  let src = '';
  const body = await apiResp.text();
  try {
    src = String(JSON.parse(body)?.src || '');
  } catch {
    return { urls: [], origin: baseOrigin };
  }
  if (!src) return { urls: [], origin: baseOrigin };

  const landResp = await httpGet(
    src,
    apiBrowserHeaders(baseOrigin + '/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.9' }),
    8000
  );
  if (!landResp.ok) return { urls: [], origin: new URL(src).origin };
  const landHtml = await landResp.text();
  const origin = new URL(landResp.url || src).origin;

  const cfgMatch = landHtml.match(/window\.CFG\s*=\s*(\{[^}]+\})/);
  if (!cfgMatch) return { urls: [], origin };
  const cfg = JSON.parse(cfgMatch[1]) as { playerUrl?: string };
  if (!cfg.playerUrl) return { urls: [], origin };

  const playerResp = await httpGet(
    new URL(cfg.playerUrl, origin).href,
    apiBrowserHeaders(origin + '/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.9' }),
    8000
  );
  if (!playerResp.ok) return { urls: [], origin };
  const playerHtml = await playerResp.text();

  for (const s of extractSubtitlesFromText(playerHtml, origin)) subtitles.add(s);

  const configMatch = playerHtml.match(/window\.CONFIG\s*=\s*(\{.*?\});/s);
  if (!configMatch) return { urls: [], origin };
  const config = JSON.parse(configMatch[1]) as {
    rateLimited?: boolean;
    apiToken?: string;
    mediaType?: string;
    mediaId?: string;
    tmdb?: string;
    season?: number | string | null;
    episode?: number | string | null;
    api?: string;
  };
  if (config.rateLimited || !config.apiToken) return { urls: [], origin };

  const isTV = config.mediaType === 'tv';
  const tmdb = encodeURIComponent(String(config.tmdb || config.mediaId || ''));
  const streamApiBase = config.api
    ? config.api
    : isTV
      ? `https://data.vidsrc.sh/api.php?type=tv&tmdb=${tmdb}&season=${config.season}&episode=${config.episode}&stream_urls`
      : `https://data.vidsrc.sh/api.php?type=movie&tmdb=${tmdb}&stream_urls`;
  const streamApiUrl = `${streamApiBase}${streamApiBase.includes('?') ? '&' : '?'}api_token=${encodeURIComponent(config.apiToken)}`;

  const streamJson = (await httpGet(
    streamApiUrl,
    apiBrowserHeaders(origin + '/', { Accept: 'application/json' }),
    9000
  ).then((r) => r.json())) as any;

  if (String(streamJson?.status_code) !== '200' || !streamJson?.data) {
    return { urls: [], origin };
  }

  let rawUrls: string[] = [];
  if (typeof streamJson.data.stream_urls === 'string' && streamJson.vs) {
    rawUrls = await decryptWasmUrls(streamJson.data.stream_urls, streamJson.vs);
  } else if (Array.isArray(streamJson.data.stream_urls)) {
    rawUrls = streamJson.data.stream_urls;
  }

  if (Array.isArray(streamJson.data.subtitles)) {
    for (const sub of streamJson.data.subtitles) {
      const subUrl = typeof sub === 'string' ? sub : sub?.url || sub?.file || sub?.src;
      if (typeof subUrl === 'string' && isSubtitleUrl(subUrl)) subtitles.add(subUrl);
    }
  }

  const validUrls = rawUrls.filter(isValidMediaUrl);
  if (!validUrls.length) return { urls: [], origin };

  const hostHeaders = apiBrowserHeaders(origin + '/', { Accept: 'application/json' });
  const hostTokens = new Map<string, Promise<string>>();
  for (const u of validUrls) {
    const host = new URL(u).origin;
    if (!hostTokens.has(host)) {
      hostTokens.set(
        host,
        httpGet(`${host}/generate.php?api_token=${encodeURIComponent(config.apiToken)}`, hostHeaders, 5000)
          .then((r) => (r.ok ? r.text() : ''))
          .then(parseTokenResponse)
          .catch(() => '')
      );
    }
  }

  const tokenized = await Promise.all(
    validUrls.map(async (u) => {
      const tk = await (hostTokens.get(new URL(u).origin) || Promise.resolve(''));
      if (!tk) return u;
      return u.includes('__TOKEN__')
        ? u.split('__TOKEN__').join(tk)
        : `${u}${u.includes('?') ? '&' : '?'}token=${tk}`;
    })
  );

  const quality = streamJson.data.file_name?.match(/\b(2160|1080|720|480)p\b/)?.[0];
  return { urls: tokenized, origin, quality };
}

export interface VideasyChainResult {
  urls: string[];
  subtitles: string[];
  quality?: string;
  origin: string;
}

// Resolves a Videasy-style embed (player.videasy.ws/embed/..., stellarconductornexus.com/embed/...)
// all the way to direct HLS/MP4 URLs + subtitle files. Never returns an embed iframe URL.
export async function resolveVideasyEmbedChain(
  embedUrl: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<VideasyChainResult> {
  const subtitles = new Set<string>();
  const empty: VideasyChainResult = { urls: [], subtitles: [], origin: '' };
  try {
    const first = await httpGet(
      embedUrl,
      apiBrowserHeaders(new URL(embedUrl).origin + '/', {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      }),
      9000
    );
    if (!first.ok) return empty;
    const firstHtml = await first.text();
    let origin = new URL(first.url || embedUrl).origin;
    let landHtml = firstHtml;
    let landUrl = first.url || embedUrl;

    // Hop 1: player embed -> data-api="/vs_src.php?..." -> { src: landingUrl }
    let src = '';
    const dataApi = firstHtml.match(/data-api=["']([^"']+)["']/i)?.[1];
    if (dataApi) {
      const apiUrl = new URL(decodeHtmlEntities(dataApi), landUrl).href;
      const ar = await httpGet(apiUrl, apiBrowserHeaders(landUrl, { Accept: 'application/json, text/plain, */*' }), 8000);
      if (ar.ok) {
        try {
          src = String((await ar.json())?.src || '');
        } catch {}
      }
    }
    if (src) {
      const lr = await httpGet(
        src,
        apiBrowserHeaders(origin + '/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.9' }),
        8000
      );
      if (!lr.ok) return empty;
      landHtml = await lr.text();
      landUrl = lr.url || src;
      origin = new URL(landUrl).origin;
      for (const s of extractSubtitlesFromText(landHtml, landUrl)) subtitles.add(s);
    }

    // Hop 2: landing page -> window.CFG.playerUrl (gated player shell)
    let playerHtml = landHtml;
    let playerBase = origin;
    const cfgMatch = landHtml.match(/window\.CFG\s*=\s*(\{[^}]+\})/);
    if (cfgMatch) {
      try {
        const cfg = JSON.parse(cfgMatch[1]) as { playerUrl?: string };
        if (cfg.playerUrl) {
          const playerUrl = new URL(cfg.playerUrl, origin).href;
          const pr = await httpGet(
            playerUrl,
            apiBrowserHeaders(origin + '/', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.9' }),
            8000
          );
          if (!pr.ok) return empty;
          playerHtml = await pr.text();
          playerBase = new URL(pr.url || playerUrl).origin;
        }
      } catch {}
    }

    for (const s of extractSubtitlesFromText(playerHtml, playerBase + '/')) subtitles.add(s);

    const configMatch = playerHtml.match(/window\.CONFIG\s*=\s*(\{.*?\});/s);
    if (!configMatch) return { urls: [], subtitles: [...subtitles], origin: playerBase };
    const config = JSON.parse(configMatch[1]) as {
      rateLimited?: boolean;
      apiToken?: string;
      mediaType?: string;
      tmdb?: string;
      season?: number | string | null;
      episode?: number | string | null;
      api?: string;
    };
    if (config.rateLimited || !config.apiToken) return { urls: [], subtitles: [...subtitles], origin: playerBase };

    const isTV = config.mediaType === 'tv';
    const tmdb = encodeURIComponent(String(config.tmdb || tmdbId || ''));
    const streamApiBase = config.api
      ? config.api
      : isTV
        ? `https://data.vidsrc.sh/api.php?type=tv&tmdb=${tmdb}&season=${config.season ?? season ?? 1}&episode=${config.episode ?? episode ?? 1}&stream_urls`
        : `https://data.vidsrc.sh/api.php?type=movie&tmdb=${tmdb}&stream_urls`;
    const streamApiUrl = `${streamApiBase}${streamApiBase.includes('?') ? '&' : '?'}api_token=${encodeURIComponent(config.apiToken)}`;

    const streamJson = (await httpGet(streamApiUrl, apiBrowserHeaders(playerBase + '/', { Accept: 'application/json' }), 9000).then(
      (r) => (r.ok ? r.json() : null)
    )) as any;
    if (String(streamJson?.status_code) !== '200' || !streamJson?.data) {
      return { urls: [], subtitles: [...subtitles], origin: playerBase };
    }

    let rawUrls: string[] = [];
    if (typeof streamJson.data.stream_urls === 'string' && streamJson.vs) {
      rawUrls = await decryptWasmUrls(streamJson.data.stream_urls, streamJson.vs);
    } else if (Array.isArray(streamJson.data.stream_urls)) {
      rawUrls = streamJson.data.stream_urls;
    }
    if (Array.isArray(streamJson.data.subtitles)) {
      for (const sub of streamJson.data.subtitles) {
        const subUrl = typeof sub === 'string' ? sub : sub?.url || sub?.file || sub?.src;
        if (typeof subUrl === 'string' && isSubtitleUrl(subUrl)) subtitles.add(subUrl);
      }
    }

    const validUrls = rawUrls.filter(isValidMediaUrl);
    if (!validUrls.length) return { urls: [], subtitles: [...subtitles], origin: playerBase };

    const hostHeaders = apiBrowserHeaders(playerBase + '/', { Accept: 'application/json' });
    const hostTokens = new Map<string, Promise<string>>();
    for (const u of validUrls) {
      const host = new URL(u).origin;
      if (!hostTokens.has(host)) {
        hostTokens.set(
          host,
          httpGet(`${host}/generate.php?api_token=${encodeURIComponent(config.apiToken)}`, hostHeaders, 5000)
            .then((r) => (r.ok ? r.text() : ''))
            .then(parseTokenResponse)
            .catch(() => '')
        );
      }
    }
    const tokenized = await Promise.all(
      validUrls.map(async (u) => {
        const tk = await (hostTokens.get(new URL(u).origin) || Promise.resolve(''));
        if (!tk) return u;
        return u.includes('__TOKEN__')
          ? u.split('__TOKEN__').join(tk)
          : `${u}${u.includes('?') ? '&' : '?'}token=${tk}`;
      })
    );
    const quality = streamJson.data.file_name?.match(/\b(2160|1080|720|480)p\b/)?.[0];
    return { urls: tokenized, subtitles: [...subtitles], quality, origin: playerBase };
  } catch {
    return { ...empty, subtitles: [...subtitles] };
  }
}

export function buildVidsrcScraperUrl(
  domain: string,
  type: 'movie' | 'tv',
  tmdbOrImdbId: string,
  season?: number | string,
  episode?: number | string
): string {
  const cleanDomain = domain.replace(/\/+$/, '');
  const cleanId = encodeURIComponent(String(tmdbOrImdbId || '').trim());
  const isImdb = /^tt\d+$/i.test(String(tmdbOrImdbId || '').trim());
  if (type === 'tv') {
    const s = Math.max(1, Number(season) || 1);
    const e = Math.max(1, Number(episode) || 1);
    return isImdb
      ? `${cleanDomain}/embed/tv?imdb=${cleanId}&season=${s}&episode=${e}`
      : `${cleanDomain}/embed/tv?tmdb=${cleanId}&season=${s}&episode=${e}`;
  }
  return `${cleanDomain}/embed/movie/${cleanId}`;
}

async function scrapeSingleProvider(
  domain: string,
  embedUrl: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<{ result: VidsrcScraperProviderResult; origin: string; quality?: string }> {
  const subtitles = new Set<string>();
  try {
    const resp = await httpGet(
      embedUrl,
      {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: `${domain}/`,
      },
      7000
    );

    if (!resp.ok) {
      return {
        result: { hls_url: null, subtitles: [], error: `HTTP ${resp.status}` },
        origin: domain,
      };
    }

    const effectiveUrl = resp.url || embedUrl;
    const effectiveOrigin = new URL(effectiveUrl).origin;
    const html = await resp.text();

    for (const s of extractSubtitlesFromText(html, effectiveUrl)) subtitles.add(s);

    // Check direct HLS URLs embedded on the page
    const directHls = extractDirectHlsFromText(html, effectiveUrl);
    if (directHls.length > 0) {
      return {
        result: {
          hls_url: directHls[0],
          hls_urls: directHls,
          subtitles: [...subtitles],
          error: null,
        },
        origin: effectiveOrigin,
      };
    }

    // Check #the_frame / #player_iframe src (classic DivineChile / cloudnestra flow)
    const iframeSrc =
      html.match(/<iframe[^>]+id=["'](?:the_frame|player_iframe)["'][^>]+src=["']([^"']+)["']/i)?.[1] ||
      html.match(/<iframe[^>]+src=["']([^"']*(?:rcp|cloudnestra|vidsrc)[^"']*)["']/i)?.[1];
    if (iframeSrc) {
      const chain = await resolveClassicIframeChain(iframeSrc, effectiveUrl, subtitles);
      if (chain.urls.length > 0) {
        return {
          result: {
            hls_url: chain.urls[0],
            hls_urls: chain.urls,
            subtitles: [...subtitles],
            error: null,
          },
          origin: chain.origin,
        };
      }
    }

    // Check modern data-api="/vs_src.php?..." flow served by vidsrc2.ru / vidsrc.ir / vidsrc.me
    const dataApi =
      html.match(/id=["']player_iframe["'][^>]*data-api=["']([^"']+)["']/i)?.[1] ||
      (html.includes('/vs_src.php')
        ? `/vs_src.php?type=${type === 'tv' ? 'tv' : 'movie'}&id=${
            type === 'tv' ? `${tmdbId}/${Math.max(1, Number(season) || 1)}/${Math.max(1, Number(episode) || 1)}` : tmdbId
          }`
        : '');

    if (dataApi) {
      const vs = await resolveVsSrcChain(dataApi, effectiveUrl, subtitles);
      if (vs.urls.length > 0) {
        return {
          result: {
            hls_url: vs.urls[0],
            hls_urls: vs.urls,
            subtitles: [...subtitles],
            error: null,
          },
          origin: vs.origin,
          quality: vs.quality,
        };
      }
      return {
        result: {
          hls_url: null,
          subtitles: [...subtitles],
          error: 'Embed requires interactive verification or no stream returned',
        },
        origin: vs.origin,
      };
    }

    return {
      result: {
        hls_url: null,
        subtitles: [...subtitles],
        error: '#the_frame / player_iframe stream not found',
      },
      origin: effectiveOrigin,
    };
  } catch (err: any) {
    return {
      result: {
        hls_url: null,
        subtitles: [...subtitles],
        error: err?.message || 'Scrape failed',
      },
      origin: domain,
    };
  }
}

export async function runVidsrcScraperExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<{ response: VidsrcScraperExtractResponse; streams: MovieStream[] }> {
  const cleanId = String(tmdbId || '').trim();
  const s = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const e = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cacheKey = `${type}:${cleanId}:${s ?? ''}:${e ?? ''}`;

  // Scrape all DivineChile/vidsrc-scraper providers concurrently in batches of 4
  const entries: Array<[string, VidsrcScraperProviderResult, string, string | undefined]> = [];
  for (let i = 0; i < VIDSRC_SCRAPER_PROVIDERS.length; i += 4) {
    const batch = VIDSRC_SCRAPER_PROVIDERS.slice(i, i + 4);
    const settled = await Promise.all(
      batch.map(async (domain) => {
        const embedUrl = buildVidsrcScraperUrl(domain, type, cleanId, s, e);
        const out = await scrapeSingleProvider(domain, embedUrl, type, cleanId, s, e);
        return [domain, out.result, out.origin, out.quality] as [
          string,
          VidsrcScraperProviderResult,
          string,
          string | undefined,
        ];
      })
    );
    entries.push(...settled);
    if (settled.some(([, res]) => Boolean(res.hls_url))) {
      break;
    }
  }

  const results: Record<string, VidsrcScraperProviderResult> = {};
  const streams: MovieStream[] = [];
  const seenUrls = new Set<string>();

  for (const [domain, res, origin, quality] of entries) {
    results[domain] = {
      hls_url: res.hls_url,
      subtitles: res.subtitles,
      error: res.error,
    };
    const hostLabel = domain.replace(/^https?:\/\//, '');
    const candidateUrls = res.hls_urls?.length ? res.hls_urls : res.hls_url ? [res.hls_url] : [];
    const captions = res.subtitles.length ? toCaptions(res.subtitles, `VidSrc Scraper (${hostLabel})`) : undefined;
    for (const u of candidateUrls) {
      if (!isValidMediaUrl(u) || seenUrls.has(u)) continue;
      seenUrls.add(u);
      streams.push({
        url: u,
        type: /\.mp4(\?|$)/i.test(u) ? 'file' : 'hls',
        provider: 'vidsrc-scraper',
        providerName: `VidSrc Scraper (${hostLabel})`,
        ...(quality ? { quality } : {}),
        ...(captions ? { captions } : {}),
        headers: { Referer: origin + '/', Origin: origin },
      });
    }
  }

  const response: VidsrcScraperExtractResponse = {
    success: streams.length > 0,
    results,
  };
  if (streams.length > 0) {
    scraperCache.set(cacheKey, { timestamp: Date.now(), response });
  }
  return { response, streams };
}

export async function getVidsrcScraperCachedResponse(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<VidsrcScraperExtractResponse> {
  const cleanId = String(tmdbId || '').trim();
  const s = type === 'tv' ? Math.max(1, Number(season) || 1) : undefined;
  const e = type === 'tv' ? Math.max(1, Number(episode) || 1) : undefined;
  const cacheKey = `${type}:${cleanId}:${s ?? ''}:${e ?? ''}`;
  const hit = scraperCache.get(cacheKey);
  if (hit && Date.now() - hit.timestamp < SCRAPER_CACHE_TTL_MS) {
    return hit.response;
  }
  const { response } = await runVidsrcScraperExtract(type, cleanId, s, e);
  return response;
}

export async function vidsrcScraperExtract(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const { streams } = await runVidsrcScraperExtract(type, tmdbId, season, episode);
    return streams;
  } catch {
    return [];
  }
}

export const VIDSRC_SCRAPER_PROVIDER: ProviderTask = {
  id: 'vidsrc-scraper',
  name: 'VidSrc Scraper',
  timeout: 22000,
  extract: vidsrcScraperExtract,
};
