import { isValidMediaUrl, isSuspectHscowCamUrl, type MovieStream, type ProviderTask } from './providers';
import {
  autoembedExtractRaw,
  twoembedAttempt,
  vidprimeExtractRaw,
  vidsrcExtractRaw,
  vixsrcAttempt,
  xpassExtractRaw,
} from './x8rrExtractors';
import { resolveVideasyEmbedChain } from './vidsrcScraper';
import { fetchPromoxEndpoint, parseGenericPayload } from './vidnestExtractors';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function scrapeHtmlStreams(url: string, base: string, id: string, name: string): Promise<MovieStream[]> {
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, Referer: `${base}/`, Origin: base },
      signal: AbortSignal.timeout(7500),
    });
    if (!r.ok) return [];
    const html = await r.text();
    const out: MovieStream[] = [];
    const seen = new Set<string>();
    for (const m of html.matchAll(/https?:\/\/[^"'\s\\<>]+?\.(?:m3u8|mp4)(?:\?[^"'\s\\<>]*)?/gi)) {
      const u = m[0].replace(/\\\//g, '/').trim();
      if (seen.has(u) || !isValidMediaUrl(u) || isSuspectHscowCamUrl(u)) continue;
      seen.add(u);
      out.push({
        url: u,
        type: /\.m3u8/i.test(u) ? 'hls' : 'file',
        provider: id,
        providerName: name,
        englishVerified: true,
        headers: { Referer: `${base}/`, Origin: base },
      });
      if (out.length >= 6) break;
    }
    return out;
  } catch {
    return [];
  }
}

async function resolveChainOrHtml(
  embedUrl: string,
  base: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season: number | string | undefined,
  episode: number | string | undefined,
  id: string,
  name: string
): Promise<MovieStream[]> {
  try {
    const chain = await resolveVideasyEmbedChain(embedUrl, type, tmdbId, season, episode);
    if (chain.urls.length) {
      const origin = chain.origin || base;
      const out: MovieStream[] = [];
      for (const u of chain.urls) {
        if (!isValidMediaUrl(u) || isSuspectHscowCamUrl(u)) continue;
        out.push({
          url: u,
          type: /\.mp4(\?|$)/i.test(u) ? 'file' : 'hls',
          ...(chain.quality ? { quality: `${chain.quality}p` } : {}),
          provider: id,
          providerName: name,
          englishVerified: true,
          headers: { Referer: `${origin}/`, Origin: origin },
        });
        if (out.length >= 6) break;
      }
      if (out.length) return out;
    }
  } catch {}
  return scrapeHtmlStreams(embedUrl, base, id, name);
}

const mkEmbed = (
  id: string,
  name: string,
  base: string,
  buildUrl: (type: 'movie' | 'tv', id: string, s: number, e: number) => string
): ProviderTask => ({
  id,
  name,
  timeout: 11000,
  extract: (type, tmdbId, season, episode) => {
    const s = Math.max(1, Number(season) || 1);
    const e = Math.max(1, Number(episode) || 1);
    return resolveChainOrHtml(buildUrl(type, String(tmdbId), s, e), base, type, String(tmdbId), s, e, id, name);
  },
});

const mkDelegate = (
  id: string,
  name: string,
  fn: (type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string) => Promise<MovieStream[]>,
  keyword?: string
): ProviderTask => ({
  id,
  name,
  timeout: 12000,
  extract: async (type, tmdbId, season, episode) => {
    const res = await fn(type, tmdbId, season, episode);
    if (!res.length) return [];
    const filtered = keyword
      ? res.filter((s) => `${s.provider || ''} ${s.providerName || ''} ${s.quality || ''}`.toLowerCase().includes(keyword.toLowerCase()))
      : res;
    return (filtered.length ? filtered : res).slice(0, 6).map((s) => ({
      ...s,
      provider: id,
      providerName: name,
    }));
  },
});

const mkPromox = (id: string, name: string, route: '/flixhq' | '/primesrc'): ProviderTask => ({
  id,
  name,
  timeout: 11000,
  extract: async (type, tmdbId, season, episode) => {
    const s = Math.max(1, Number(season) || 1);
    const e = Math.max(1, Number(episode) || 1);
    const endpoint = type === 'tv' ? `${route}/tv/${tmdbId}/${s}/${e}` : `${route}/movie/${tmdbId}`;
    const data = await fetchPromoxEndpoint(endpoint);
    if (!data) return [];
    return parseGenericPayload(data, id, name).slice(0, 6);
  },
});

export const EVERYWHERE_59_PROVIDERS: ProviderTask[] = [
  mkEmbed('ew59-cinesrc-main', 'CineSrc Main', 'https://cinesrc.st', (t, id, s, e) => t === 'tv' ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}` : `https://cinesrc.st/embed/movie/${id}`),
  mkEmbed('ew59-cinesrc-nebula', 'CineSrc Nebula 4K', 'https://cinesrc.st', (t, id, s, e) => t === 'tv' ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=nebula` : `https://cinesrc.st/embed/movie/${id}?server=nebula`),
  mkEmbed('ew59-cinesrc-thunder', 'CineSrc Thunder', 'https://cinesrc.st', (t, id, s, e) => t === 'tv' ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=thunder` : `https://cinesrc.st/embed/movie/${id}?server=thunder`),
  mkEmbed('ew59-cinesrc-erebus', 'CineSrc Erebus', 'https://cinesrc.st', (t, id, s, e) => t === 'tv' ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=erebus` : `https://cinesrc.st/embed/movie/${id}?server=erebus`),
  mkEmbed('ew59-cinesrc-ember', 'CineSrc Ember', 'https://cinesrc.st', (t, id, s, e) => t === 'tv' ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=ember` : `https://cinesrc.st/embed/movie/${id}?server=ember`),
  mkEmbed('ew59-cinesrc-comet', 'CineSrc Comet', 'https://cinesrc.st', (t, id, s, e) => t === 'tv' ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=comet` : `https://cinesrc.st/embed/movie/${id}?server=comet`),
  mkEmbed('ew59-cinesrc-nova', 'CineSrc Nova', 'https://cinesrc.st', (t, id, s, e) => t === 'tv' ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=nova` : `https://cinesrc.st/embed/movie/${id}?server=nova`),
  mkEmbed('ew59-cinesrc-vortex', 'CineSrc Vortex', 'https://cinesrc.st', (t, id, s, e) => t === 'tv' ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=vortex` : `https://cinesrc.st/embed/movie/${id}?server=vortex`),
  mkEmbed('ew59-cinesrc-zenith', 'CineSrc Zenith', 'https://cinesrc.st', (t, id, s, e) => t === 'tv' ? `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=zenith` : `https://cinesrc.st/embed/movie/${id}?server=zenith`),
  mkEmbed('ew59-vidcore-io', 'VidCore.io 4K', 'https://vidcore.io', (t, id, s, e) => t === 'tv' ? `https://vidcore.io/embed/tv/${id}/${s}/${e}` : `https://vidcore.io/embed/movie/${id}`),
  mkEmbed('ew59-vidcore-org', 'VidCore.org', 'https://vidcore.org', (t, id, s, e) => t === 'tv' ? `https://vidcore.org/embed/tv/${id}/${s}/${e}` : `https://vidcore.org/embed/movie/${id}`),
  mkEmbed('ew59-vidcore-net', 'VidCore.net', 'https://vidcore.net', (t, id, s, e) => t === 'tv' ? `https://vidcore.net/embed/tv/${id}/${s}/${e}` : `https://vidcore.net/embed/movie/${id}`),
  mkEmbed('ew59-vidcore-to', 'VidCore.to', 'https://vidcore.to', (t, id, s, e) => t === 'tv' ? `https://vidcore.to/embed/tv/${id}/${s}/${e}` : `https://vidcore.to/embed/movie/${id}`),
  mkDelegate('ew59-vixsrc-1', 'VixSrc Node 1', (t, id, s, e) => vixsrcAttempt(id, t !== 'movie', s, e), 'server1'),
  mkDelegate('ew59-vixsrc-2', 'VixSrc Node 2', (t, id, s, e) => vixsrcAttempt(id, t !== 'movie', s, e), 'server2'),
  mkDelegate('ew59-vixsrc-fhd', 'VixSrc 1080p FHD', (t, id, s, e) => vixsrcAttempt(id, t !== 'movie', s, e)),
  mkEmbed('ew59-vidfast-pro', 'VidFast.pro', 'https://vidfast.pro', (t, id, s, e) => t === 'tv' ? `https://vidfast.pro/tv/${id}/${s}/${e}` : `https://vidfast.pro/movie/${id}`),
  mkEmbed('ew59-vidfast-xyz', 'VidFast.xyz', 'https://vidfast.xyz', (t, id, s, e) => t === 'tv' ? `https://vidfast.xyz/tv/${id}/${s}/${e}` : `https://vidfast.xyz/movie/${id}`),
  mkEmbed('ew59-vidfast-pm', 'VidFast.pm', 'https://vidfast.pm', (t, id, s, e) => t === 'tv' ? `https://vidfast.pm/tv/${id}/${s}/${e}` : `https://vidfast.pm/movie/${id}`),
  mkEmbed('ew59-vidfast-io', 'VidFast.io', 'https://vidfast.io', (t, id, s, e) => t === 'tv' ? `https://vidfast.io/tv/${id}/${s}/${e}` : `https://vidfast.io/movie/${id}`),
  mkEmbed('ew59-vidlink-pro', 'VidLink.pro', 'https://vidlink.pro', (t, id, s, e) => t === 'tv' ? `https://vidlink.pro/tv/${id}/${s}/${e}` : `https://vidlink.pro/movie/${id}`),
  mkEmbed('ew59-vidlink-play', 'VidLink Play', 'https://play.vidlink.pro', (t, id, s, e) => t === 'tv' ? `https://play.vidlink.pro/tv/${id}/${s}/${e}` : `https://play.vidlink.pro/movie/${id}`),
  mkEmbed('ew59-vidlink-top', 'VidLink.top', 'https://vidlink.top', (t, id, s, e) => t === 'tv' ? `https://vidlink.top/tv/${id}/${s}/${e}` : `https://vidlink.top/movie/${id}`),
  mkDelegate('ew59-vidsrc-sh', 'VidSrc.sh', vidsrcExtractRaw),
  mkDelegate('ew59-vidsrc2-ru', 'VidSrc2.ru', vidsrcExtractRaw),
  mkDelegate('ew59-vidsrc-ir', 'VidSrc.ir', vidsrcExtractRaw),
  mkEmbed('ew59-vidsrc-xyz', 'VidSrc.xyz', 'https://vidsrc.xyz', (t, id, s, e) => t === 'tv' ? `https://vidsrc.xyz/embed/tv/${id}/${s}/${e}` : `https://vidsrc.xyz/embed/movie/${id}`),
  mkEmbed('ew59-vidsrc-su', 'VidSrc.su', 'https://vidsrc.su', (t, id, s, e) => t === 'tv' ? `https://vidsrc.su/embed/tv/${id}/${s}/${e}` : `https://vidsrc.su/embed/movie/${id}`),
  mkEmbed('ew59-vidsrc-to', 'VidSrc.to', 'https://vidsrc.to', (t, id, s, e) => t === 'tv' ? `https://vidsrc.to/embed/tv/${id}/${s}/${e}` : `https://vidsrc.to/embed/movie/${id}`),
  mkEmbed('ew59-vidsrc-cc', 'VidSrc.cc V2', 'https://vidsrc.cc', (t, id, s, e) => t === 'tv' ? `https://vidsrc.cc/v2/embed/tv/${id}/${s}/${e}` : `https://vidsrc.cc/v2/embed/movie/${id}`),
  mkEmbed('ew59-vidsrc-pm', 'VidSrc.pm', 'https://vidsrc.pm', (t, id, s, e) => t === 'tv' ? `https://vidsrc.pm/embed/tv/${id}/${s}/${e}` : `https://vidsrc.pm/embed/movie/${id}`),
  mkEmbed('ew59-vidsrc-icu', 'VidSrc.icu', 'https://vidsrc.icu', (t, id, s, e) => t === 'tv' ? `https://vidsrc.icu/embed/tv/${id}/${s}/${e}` : `https://vidsrc.icu/embed/movie/${id}`),
  mkDelegate('ew59-2embed-cc', '2Embed.cc', (t, id, s, e) => twoembedAttempt(id, t !== 'movie', s, e)),
  mkEmbed('ew59-2embed-skin', '2Embed.skin', 'https://2embed.skin', (t, id, s, e) => t === 'tv' ? `https://2embed.skin/embed/tv/${id}/${s}/${e}` : `https://2embed.skin/embed/movie/${id}`),
  mkEmbed('ew59-2embed-stream', '2Embed.stream', 'https://2embed.stream', (t, id, s, e) => t === 'tv' ? `https://2embed.stream/embed/tv/${id}/${s}/${e}` : `https://2embed.stream/embed/movie/${id}`),
  mkDelegate('ew59-autoembed-co', 'AutoEmbed.co', autoembedExtractRaw),
  mkEmbed('ew59-autoembed-vip', 'AutoEmbed VIP', 'https://player.autoembed.cc', (t, id, s, e) => t === 'tv' ? `https://player.autoembed.cc/embed/tv/${id}/${s}/${e}` : `https://player.autoembed.cc/embed/movie/${id}`),
  mkEmbed('ew59-embedsu', 'Embed.su', 'https://embed.su', (t, id, s, e) => t === 'tv' ? `https://embed.su/embed/tv/${id}/${s}/${e}` : `https://embed.su/embed/movie/${id}`),
  mkEmbed('ew59-smashystream', 'SmashyStream', 'https://embed.smashystream.com', (t, id, s, e) => t === 'tv' ? `https://embed.smashystream.com/playere.php?tmdb=${id}&season=${s}&episode=${e}` : `https://embed.smashystream.com/playere.php?tmdb=${id}`),
  mkDelegate('ew59-vidprime-main', 'VidPrime Main', vidprimeExtractRaw),
  mkDelegate('ew59-vidprime-zenith', 'VidPrime Zenith', vidprimeExtractRaw, 'zenith'),
  mkDelegate('ew59-vidprime-atlas', 'VidPrime Atlas 4K', vidprimeExtractRaw, 'atlas'),
  mkDelegate('ew59-vidspark', 'VidSpark HD', vidprimeExtractRaw),
  mkEmbed('ew59-moviesapi-club', 'MoviesAPI.club', 'https://moviesapi.club', (t, id, s, e) => t === 'tv' ? `https://moviesapi.club/tv/${id}-${s}-${e}` : `https://moviesapi.club/movie/${id}`),
  mkEmbed('ew59-moviesapi-to', 'MoviesAPI.to', 'https://moviesapi.to', (t, id, s, e) => t === 'tv' ? `https://moviesapi.to/tv/${id}-${s}-${e}` : `https://moviesapi.to/movie/${id}`),
  mkEmbed('ew59-bingeapi', 'BingeAPI', 'https://bingeapi.st', (t, id, s, e) => t === 'tv' ? `https://bingeapi.st/embed/tv/${id}/${s}/${e}` : `https://bingeapi.st/embed/movie/${id}`),
  mkEmbed('ew59-embedmaster', 'EmbedMaster', 'https://embedmaster.tv', (t, id, s, e) => t === 'tv' ? `https://embedmaster.tv/embed/tv/${id}/${s}/${e}` : `https://embedmaster.tv/embed/movie/${id}`),
  mkEmbed('ew59-vidplus', 'VidPlus.to', 'https://player.vidplus.to', (t, id, s, e) => t === 'tv' ? `https://player.vidplus.to/embed/tv/${id}/${s}/${e}` : `https://player.vidplus.to/embed/movie/${id}`),
  mkDelegate('ew59-xpass', 'XPass English', xpassExtractRaw),
  mkEmbed('ew59-vidbolt-pro', 'VidBolt.pro', 'https://vidbolt.pro', (t, id, s, e) => t === 'tv' ? `https://vidbolt.pro/tv/${id}/${s}/${e}` : `https://vidbolt.pro/movie/${id}`),
  mkEmbed('ew59-vidup-to', 'VidUp.to', 'https://vidup.to', (t, id, s, e) => t === 'tv' ? `https://vidup.to/embed/tv/${id}/${s}/${e}` : `https://vidup.to/embed/movie/${id}`),
  mkEmbed('ew59-cinemaos', 'CinemaOS', 'https://cinemaos.tech', (t, id, s, e) => t === 'tv' ? `https://cinemaos.tech/embed/tv/${id}/${s}/${e}` : `https://cinemaos.tech/embed/movie/${id}`),
  mkEmbed('ew59-mapple', 'MappleTV', 'https://mappletv.uk', (t, id, s, e) => t === 'tv' ? `https://mappletv.uk/embed/tv/${id}/${s}/${e}` : `https://mappletv.uk/embed/movie/${id}`),
  mkEmbed('ew59-frembed', 'Frembed', 'https://frembed.live', (t, id, s, e) => t === 'tv' ? `https://frembed.live/api/serie.php?id=${id}&sa=${s}&epi=${e}` : `https://frembed.live/api/film.php?id=${id}`),
  mkPromox('ew59-flixhq', 'FlixHQ Direct', '/flixhq'),
  mkPromox('ew59-primesrc', 'PrimeSRC Direct', '/primesrc'),
  mkEmbed('ew59-vedge-4k', 'Vedge 4K', 'https://vedge.st', (t, id, s, e) => t === 'tv' ? `https://vedge.st/embed/tv/${id}/${s}/${e}` : `https://vedge.st/embed/movie/${id}`),
  mkEmbed('ew59-streamflux', 'StreamFlux', 'https://streamflux.st', (t, id, s, e) => t === 'tv' ? `https://streamflux.st/embed/tv/${id}/${s}/${e}` : `https://streamflux.st/embed/movie/${id}`),
  mkEmbed('ew59-novacore', 'NovaCore', 'https://novacore.st', (t, id, s, e) => t === 'tv' ? `https://novacore.st/embed/tv/${id}/${s}/${e}` : `https://novacore.st/embed/movie/${id}`),
];
