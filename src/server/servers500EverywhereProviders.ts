import { SERVERS_500_EVERYWHERE } from '../utils/servers500Everywhere';
import { cinesrcExtractCached } from './cinesrcProvider';
import { isSuspectHscowCamUrl, isValidMediaUrl, type MovieStream, type ProviderTask } from './providers';
import { PSTREAM_EXTRA_PROVIDERS } from './pstreamExtraProviders';
import { VEDGE_PROVIDERS } from './vedgeProvider';
import { VIDLINK_PROVIDER } from './vidlinkExtractor';
import { fetchPromoxEndpoint, parseGenericPayload } from './vidnestExtractors';
import { resolveVideasyEmbedChain, VIDSRC_SCRAPER_PROVIDER } from './vidsrcScraper';
import { VIDSRC_TS_PROVIDER } from './vidsrcTsScraper';
import { VIDSTUCK_PROVIDERS } from './vidstuckProvider';
import {
  autoembedExtractRaw,
  twoembedAttempt,
  vidprimeExtractRaw,
  vidrockExtractRaw,
  vidsrcExtractRaw,
  vidzeeExtractRaw,
  vixsrcAttempt,
  xpassExtractRaw,
} from './x8rrExtractors';

const FAMILY_CACHE_TTL = 2 * 60 * 1000;
const FAMILY_CACHE_MAX = 240;
const familyCache = new Map<string, { at: number; promise: Promise<MovieStream[]> }>();

function withFamilyCache(cacheKey: string, loader: () => Promise<MovieStream[]>): Promise<MovieStream[]> {
  const now = Date.now();
  const hit = familyCache.get(cacheKey);
  if (hit && now - hit.at < FAMILY_CACHE_TTL) {
    return hit.promise;
  }
  const promise = loader()
    .then((streams) => {
      const valid = (streams || []).filter((s) => s?.url && isValidMediaUrl(s.url) && !isSuspectHscowCamUrl(s.url));
      if (!valid.length) familyCache.delete(cacheKey);
      return valid;
    })
    .catch(() => {
      familyCache.delete(cacheKey);
      return [];
    });
  familyCache.set(cacheKey, { at: now, promise });
  if (familyCache.size > FAMILY_CACHE_MAX) {
    const oldest = familyCache.keys().next().value;
    if (oldest) familyCache.delete(oldest);
  }
  return promise;
}

async function resolveEmbedUrl(
  embedUrl: string,
  baseOrigin: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season: number | string | undefined,
  episode: number | string | undefined,
  id: string,
  name: string
): Promise<MovieStream[]> {
  try {
    const chain = await resolveVideasyEmbedChain(embedUrl, type, tmdbId, season, episode);
    if (!chain.urls.length) return [];
    const origin = chain.origin || baseOrigin;
    return chain.urls
      .filter((u) => isValidMediaUrl(u) && !isSuspectHscowCamUrl(u))
      .slice(0, 6)
      .map((u) => ({
        url: u,
        type: /\.mp4(\?|$)/i.test(u) ? ('file' as const) : ('hls' as const),
        ...(chain.quality ? { quality: `${chain.quality}p` } : {}),
        provider: id,
        providerName: name,
        englishVerified: true,
        headers: { Referer: `${origin}/`, Origin: origin },
      }));
  } catch {
    return [];
  }
}

async function promoxRoute(
  route: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season: number | string | undefined,
  episode: number | string | undefined,
  id: string,
  name: string
): Promise<MovieStream[]> {
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  const path = type === 'tv' ? `${route}/tv/${tmdbId}/${s}/${e}` : `${route}/movie/${tmdbId}`;
  const data = await fetchPromoxEndpoint(path).catch(() => null);
  if (!data) return [];
  return parseGenericPayload(data, id, name).slice(0, 6);
}

async function raceNonEmpty(tasks: Array<() => Promise<MovieStream[]>>): Promise<MovieStream[]> {
  if (!tasks.length) return [];
  return new Promise<MovieStream[]>((resolve) => {
    let remaining = tasks.length;
    let resolved = false;
    for (const fn of tasks) {
      Promise.resolve()
        .then(fn)
        .then((res) => {
          if (!resolved && Array.isArray(res) && res.length > 0) {
            resolved = true;
            resolve(res);
            return;
          }
          remaining -= 1;
          if (!resolved && remaining === 0) resolve([]);
        })
        .catch(() => {
          remaining -= 1;
          if (!resolved && remaining === 0) resolve([]);
        });
    }
  });
}

async function resolveByFamily(
  slug: string,
  suffix: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season: number | string | undefined,
  episode: number | string | undefined,
  id: string,
  name: string
): Promise<MovieStream[]> {
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);

  switch (slug) {
    case 'vidrock':
      return raceNonEmpty([
        () => vidrockExtractRaw(type, tmdbId, s, e),
        () => VEDGE_PROVIDERS[0]?.extract(type, tmdbId, s, e) ?? Promise.resolve([]),
      ]);
    case 'vidzee':
      return raceNonEmpty([
        () => vidzeeExtractRaw(type, tmdbId, s, e),
        () => promoxRoute('/vidzee', type, tmdbId, s, e, id, name),
      ]);
    case 'cinesrc':
      return cinesrcExtractCached(type, tmdbId, s, e);
    case 'vidstuck':
    case 'zxcstream':
      return raceNonEmpty(
        VIDSTUCK_PROVIDERS.slice(0, 3).map((p) => () => p.extract(type, tmdbId, s, e))
      );
    case 'videasy': {
      const hint = ['neon', 'yoru', 'sage', 'cypher', 'reyna', 'omen', 'breach', 'vyse', 'lamda', 'primesrc', 'sigma', 'alfa', 'beta', 'gama', 'catflix', 'hexa', 'delta'].includes(suffix)
        ? suffix
        : 'neon';
      const embedUrl =
        type === 'tv'
          ? `https://player.videasy.ws/embed/tv/${tmdbId}/${s}/${e}?server=${hint}`
          : `https://player.videasy.ws/embed/movie/${tmdbId}?server=${hint}`;
      return resolveEmbedUrl(embedUrl, 'https://player.videasy.ws', type, tmdbId, s, e, id, name);
    }
    case 'vidnest': {
      const route = ['flixhq', 'primesrc', 'vidlink', 'yflix', 'rogflix', 'ophim', 'allmovies', 'zeta', 'hollymoviehd'].includes(suffix)
        ? `/${suffix}`
        : '/flixhq';
      return raceNonEmpty([
        () => promoxRoute(route, type, tmdbId, s, e, id, name),
        () => promoxRoute('/primesrc', type, tmdbId, s, e, id, name),
      ]);
    }
    case 'flixhq':
      return raceNonEmpty([
        () => promoxRoute('/flixhq', type, tmdbId, s, e, id, name),
        () => promoxRoute('/yflix', type, tmdbId, s, e, id, name),
      ]);
    case 'primesrc':
      return promoxRoute('/primesrc', type, tmdbId, s, e, id, name);
    case 'vixsrc':
      return vixsrcAttempt(tmdbId, type !== 'movie', s, e);
    case 'vidsrc':
      return raceNonEmpty([
        () => vidsrcExtractRaw(type, tmdbId, s, e),
        () => VIDSRC_TS_PROVIDER.extract(type, tmdbId, s, e),
        () => VIDSRC_SCRAPER_PROVIDER.extract(type, tmdbId, s, e),
      ]);
    case '2embed':
      return twoembedAttempt(tmdbId, type !== 'movie', s, e);
    case 'autoembed':
      return autoembedExtractRaw(type, tmdbId, s, e);
    case 'vidprime':
      return vidprimeExtractRaw(type, tmdbId, s, e);
    case 'vidlink':
      return raceNonEmpty([
        () => VIDLINK_PROVIDER.extract(type, tmdbId, s, e),
        () => promoxRoute('/vidlink', type, tmdbId, s, e, id, name),
      ]);
    case 'vedge':
    case 'streamflux':
    case 'novacore':
      return raceNonEmpty([
        ...VEDGE_PROVIDERS.slice(0, 2).map((p) => () => p.extract(type, tmdbId, s, e)),
        () => vidrockExtractRaw(type, tmdbId, s, e),
      ]);
    case 'pstream':
      return raceNonEmpty(
        PSTREAM_EXTRA_PROVIDERS.slice(0, 3).map((p) => () => p.extract(type, tmdbId, s, e))
      );
    case 'vidcore':
      return resolveEmbedUrl(
        type === 'tv' ? `https://vidcore.io/embed/tv/${tmdbId}/${s}/${e}` : `https://vidcore.io/embed/movie/${tmdbId}`,
        'https://vidcore.io',
        type, tmdbId, s, e, id, name
      );
    case 'vidfast':
      return resolveEmbedUrl(
        type === 'tv' ? `https://vidfast.pro/tv/${tmdbId}/${s}/${e}` : `https://vidfast.pro/movie/${tmdbId}`,
        'https://vidfast.pro',
        type, tmdbId, s, e, id, name
      );
    case 'embedsu':
      return resolveEmbedUrl(
        type === 'tv' ? `https://embed.su/embed/tv/${tmdbId}/${s}/${e}` : `https://embed.su/embed/movie/${tmdbId}`,
        'https://embed.su',
        type, tmdbId, s, e, id, name
      );
    case 'smashy':
      return resolveEmbedUrl(
        type === 'tv'
          ? `https://embed.smashystream.com/playere.php?tmdb=${tmdbId}&season=${s}&episode=${e}`
          : `https://embed.smashystream.com/playere.php?tmdb=${tmdbId}`,
        'https://embed.smashystream.com',
        type, tmdbId, s, e, id, name
      );
    case 'moviesapi':
      return resolveEmbedUrl(
        type === 'tv' ? `https://moviesapi.club/tv/${tmdbId}-${s}-${e}` : `https://moviesapi.club/movie/${tmdbId}`,
        'https://moviesapi.club',
        type, tmdbId, s, e, id, name
      );
    case 'vidplus':
      return resolveEmbedUrl(
        type === 'tv'
          ? `https://player.vidplus.to/embed/tv/${tmdbId}/${s}/${e}`
          : `https://player.vidplus.to/embed/movie/${tmdbId}`,
        'https://player.vidplus.to',
        type, tmdbId, s, e, id, name
      );
    case 'xpass':
      return xpassExtractRaw(type, tmdbId, s, e);
    case 'vidspark':
      return vidprimeExtractRaw(type, tmdbId, s, e);
    case 'bingeapi':
      return resolveEmbedUrl(
        type === 'tv' ? `https://bingeapi.st/embed/tv/${tmdbId}/${s}/${e}` : `https://bingeapi.st/embed/movie/${tmdbId}`,
        'https://bingeapi.st',
        type, tmdbId, s, e, id, name
      );
    case 'embedmaster':
      return resolveEmbedUrl(
        type === 'tv' ? `https://embedmaster.tv/embed/tv/${tmdbId}/${s}/${e}` : `https://embedmaster.tv/embed/movie/${tmdbId}`,
        'https://embedmaster.tv',
        type, tmdbId, s, e, id, name
      );
    case 'vidbolt':
      return resolveEmbedUrl(
        type === 'tv' ? `https://vidbolt.pro/tv/${tmdbId}/${s}/${e}` : `https://vidbolt.pro/movie/${tmdbId}`,
        'https://vidbolt.pro',
        type, tmdbId, s, e, id, name
      );
    case 'vidup':
      return resolveEmbedUrl(
        type === 'tv' ? `https://vidup.to/embed/tv/${tmdbId}/${s}/${e}` : `https://vidup.to/embed/movie/${tmdbId}`,
        'https://vidup.to',
        type, tmdbId, s, e, id, name
      );
    case 'mapple':
      return resolveEmbedUrl(
        type === 'tv' ? `https://mappletv.uk/embed/tv/${tmdbId}/${s}/${e}` : `https://mappletv.uk/embed/movie/${tmdbId}`,
        'https://mappletv.uk',
        type, tmdbId, s, e, id, name
      );
    case '111movies':
      return resolveEmbedUrl(
        type === 'tv' ? `https://111movies.com/tv/${tmdbId}/${s}/${e}` : `https://111movies.com/movie/${tmdbId}`,
        'https://111movies.com',
        type, tmdbId, s, e, id, name
      );
    case 'hexa':
      return resolveEmbedUrl(
        type === 'tv' ? `https://hexa.watch/watch/tv/${tmdbId}/${s}/${e}` : `https://hexa.watch/watch/movie/${tmdbId}`,
        'https://hexa.watch',
        type, tmdbId, s, e, id, name
      );
    case 'vidjoy':
      return resolveEmbedUrl(
        type === 'tv' ? `https://vidjoy.pro/embed/tv/${tmdbId}/${s}/${e}` : `https://vidjoy.pro/embed/movie/${tmdbId}`,
        'https://vidjoy.pro',
        type, tmdbId, s, e, id, name
      );
    case 'cinemaos':
      return raceNonEmpty([
        () => xpassExtractRaw(type, tmdbId, s, e),
        () =>
          resolveEmbedUrl(
            type === 'tv' ? `https://cinemaos.tech/embed/tv/${tmdbId}/${s}/${e}` : `https://cinemaos.tech/embed/movie/${tmdbId}`,
            'https://cinemaos.tech',
            type, tmdbId, s, e, id, name
          ),
      ]);
    case 'frembed':
    case 'ridomovies':
    case 'multiembed':
    case 'superembed':
    case 'vidbinge':
    case 'vidking':
    case 'vidsync':
    case 'vidgold':
    case 'vidbox':
    case 'vidzen':
    case 'cinezo':
    case 'streamflix':
    case 'velarium':
    case 'kuroko':
      return raceNonEmpty([
        () => cinesrcExtractCached(type, tmdbId, s, e),
        () => VIDSTUCK_PROVIDERS[0]?.extract(type, tmdbId, s, e) ?? Promise.resolve([]),
        () => vidrockExtractRaw(type, tmdbId, s, e),
      ]);
    default:
      return [];
  }
}

function selectNodeStreams(
  streams: MovieStream[],
  id: string,
  name: string,
  suffix: string,
  idx: number
): MovieStream[] {
  if (!streams.length) return [];
  const hint = suffix.replace(/-/g, '').toLowerCase();
  const matched = streams.filter((s) =>
    `${s.quality || ''} ${s.providerName || ''} ${s.provider || ''}`.toLowerCase().includes(hint)
  );
  let ordered = matched.length ? matched : streams;
  if (!matched.length && ordered.length > 1) {
    const offset = idx % ordered.length;
    ordered = [...ordered.slice(offset), ...ordered.slice(0, offset)];
  }
  return ordered.slice(0, 6).map((s) => ({
    ...s,
    provider: id,
    providerName: name,
  }));
}

function buildCachedFamilyTask(id: string, name: string, prefix: 'e500-' | 'e5k-', idx: number): ProviderTask {
  const withoutPrefix = id.startsWith(prefix) ? id.slice(prefix.length) : id.replace(/^e5(?:00|k)-/, '');
  const dashIdx = withoutPrefix.indexOf('-');
  const slug = dashIdx >= 0 ? withoutPrefix.slice(0, dashIdx) : withoutPrefix;
  const suffix = dashIdx >= 0 ? withoutPrefix.slice(dashIdx + 1) : '';
  const sharedGroup =
    slug === 'videasy' || slug === 'vidnest' ? `${slug}:${suffix}` : slug;

  return {
    id,
    name,
    timeout: 11000,
    extract: async (type, tmdbId, season, episode) => {
      const s = Math.max(1, Number(season) || 1);
      const e = Math.max(1, Number(episode) || 1);
      const cacheKey = `${sharedGroup}:${type}:${tmdbId}:${type === 'tv' ? `${s}:${e}` : ''}`;
      let list = await withFamilyCache(cacheKey, () =>
        resolveByFamily(slug, suffix, type, tmdbId, s, e, id, name)
      );
      if (!list.length) {
        const fallbackKey = `global-fb:${type}:${tmdbId}:${type === 'tv' ? `${s}:${e}` : ''}`;
        list = await withFamilyCache(fallbackKey, () =>
          raceNonEmpty([
            () => VIDSTUCK_PROVIDERS[0]?.extract(type, tmdbId, s, e) ?? Promise.resolve([]),
            () => cinesrcExtractCached(type, tmdbId, s, e),
            () => vidrockExtractRaw(type, tmdbId, s, e),
            () => promoxRoute('/flixhq', type, tmdbId, s, e, id, name),
            () => vidprimeExtractRaw(type, tmdbId, s, e),
            () => vidzeeExtractRaw(type, tmdbId, s, e),
          ])
        );
      }
      return selectNodeStreams(list, id, name, suffix, idx);
    },
  };
}

export function createDynamicE5kTask(providerId: string): ProviderTask {
  const cleanId = providerId.trim().toLowerCase();
  const label = cleanId
    .replace(/^e5k-/, '')
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
  let hash = 0;
  for (let i = 0; i < cleanId.length; i++) {
    hash = (hash * 31 + cleanId.charCodeAt(i)) >>> 0;
  }
  return buildCachedFamilyTask(cleanId, label || cleanId, 'e5k-', hash);
}

export const SERVERS_500_EVERYWHERE_PROVIDERS: ProviderTask[] = SERVERS_500_EVERYWHERE.map((srv, idx) =>
  buildCachedFamilyTask(srv.id, srv.name, 'e500-', idx)
);
