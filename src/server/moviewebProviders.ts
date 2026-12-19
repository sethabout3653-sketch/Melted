import {
  buildProviders,
  flags,
  makeStandardFetcher,
  targets,
  type MovieMedia,
  type ShowMedia,
  type ScrapeMedia,
  type SourcererOutput,
  type Stream,
} from '@movie-web/providers';
import {
  resolveNumericTmdbId,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './x8rrMoviesEngine';
import {
  autoembedExtractRaw,
  fastFetch,
  twoembedAttempt,
  vidprimeExtractRaw,
  vidrockExtractRaw,
  vidsrcExtractRaw,
  vidzeeExtractRaw,
  vixsrcAttempt,
} from './x8rrExtractors';
import { VIDNEST_PROVIDERS } from './vidnestExtractors';
// NOTE: vidlinkExtractor (node:vm + Go-WASM) is imported lazily below so
// this module stays loadable on Cloudflare Workers, where node:vm and
// dynamic WASM compilation are unavailable.

const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';

function getTmdbKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY || TMDB_DEFAULT_KEY;
    }
  } catch {}
  return TMDB_DEFAULT_KEY;
}

type RawExtractFn = (
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
) => Promise<MovieStream[]>;

const rawCache = new Map<string, { at: number; promise: Promise<MovieStream[]> }>();
function cachedExtract(keyPrefix: string, fn: RawExtractFn): RawExtractFn {
  return (type, tmdbId, season, episode) => {
    const key = `${keyPrefix}:${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
    const hit = rawCache.get(key);
    if (hit && Date.now() - hit.at < 30_000) return hit.promise;
    const p = fn(type, tmdbId, season, episode).catch(() => [] as MovieStream[]);
    rawCache.set(key, { at: Date.now(), promise: p });
    if (rawCache.size > 200) {
      const oldest = rawCache.keys().next().value;
      if (oldest) rawCache.delete(oldest);
    }
    return p;
  };
}

const getVidrockCached = cachedExtract('vidrock', vidrockExtractRaw);
const getVidzeeCached = cachedExtract('vidzee', vidzeeExtractRaw);
const getVidprimeCached = cachedExtract('vidprime', vidprimeExtractRaw);
const getTwoembedCached = cachedExtract('twoembed', (type, tmdbId, season, episode) =>
  twoembedAttempt(tmdbId, type !== 'movie', season, episode)
);
const getVidsrcCached = cachedExtract('vidsrc', vidsrcExtractRaw);
const getAutoembedCached = cachedExtract('autoembed', autoembedExtractRaw);
const getVixsrcCached = cachedExtract('vixsrc', (type, tmdbId, season, episode) =>
  vixsrcAttempt(tmdbId, type !== 'movie', season, episode)
);
const getVidlinkCached = cachedExtract('vidlink', async (type, tmdbId, season, episode) => {
  const m = await import('./vidlinkExtractor');
  return m.vidlinkExtract(type, tmdbId, season, episode);
});
const getVidnestTaskCached = (id: string) =>
  cachedExtract(`vn-${id}`, (type, tmdbId, season, episode) => {
    const t = VIDNEST_PROVIDERS.find((p) => p.id === id);
    return t ? t.extract(type, tmdbId, season, episode) : Promise.resolve([]);
  });
const getVnFlixhqCached = getVidnestTaskCached('vn-flixhq');
const getVnPrimesrcCached = getVidnestTaskCached('vn-primesrc');
const getVnYflixCached = getVidnestTaskCached('vn-yflix');
const getVnRogflixCached = getVidnestTaskCached('vn-rogflix');
const getVnOphimCached = getVidnestTaskCached('vn-ophim');
const getVnVidzeeCached = getVidnestTaskCached('vn-vidzee');
const getVnVidlinkCached = getVidnestTaskCached('vn-vidlink');
const getVnAllmoviesCached = getVidnestTaskCached('vn-allmovies');
const getVnZetaCached = getVidnestTaskCached('vn-zeta');
const getVnHollymoviehdCached = getVidnestTaskCached('vn-hollymoviehd');

const rawHeadersByUrl = new Map<string, Record<string, string | null>>();

function toMovieWebStream(s: MovieStream, index: number): Stream | null {
  const captions = (s.captions || [])
    .filter((c) => c?.url && /^https?:\/\//i.test(c.url))
    .map((c, ci) => ({
      id: c.id || `cap-${index}-${ci}`,
      url: c.url,
      type: (/\.vtt(\?|$)/i.test(c.url) ? 'vtt' : 'srt') as 'vtt' | 'srt',
      hasCorsRestrictions: false,
      language: c.lang || 'en',
    }));

  if (s.headers && Object.keys(s.headers).length > 0) {
    rawHeadersByUrl.set(s.url, { ...s.headers });
    if (rawHeadersByUrl.size > 400) {
      const oldest = rawHeadersByUrl.keys().next().value;
      if (oldest) rawHeadersByUrl.delete(oldest);
    }
  }

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(s.headers || {})) {
    if (typeof v === 'string') headers[k] = v;
  }

  if (s.type === 'hls') {
    return {
      id: `${s.provider}-${index}`,
      type: 'hls',
      playlist: s.url,
      flags: [flags.CORS_ALLOWED],
      captions,
      ...(Object.keys(headers).length ? { headers } : {}),
    };
  }

  const qRaw = String(s.quality || '').replace(/p$/i, '');
  const qKey =
    qRaw === '2160' ? '4k' : qRaw === '1080' || qRaw === '720' || qRaw === '480' || qRaw === '360' ? qRaw : 'unknown';

  return {
    id: `${s.provider}-${index}`,
    type: 'file',
    qualities: {
      [qKey]: { type: 'mp4', url: s.url },
    },
    flags: [flags.CORS_ALLOWED],
    captions,
    ...(Object.keys(headers).length ? { headers } : {}),
  };
}

interface IndividualSourceSpec {
  id: string;
  name: string;
  rank: number;
  fetchAll: RawExtractFn;
  match?: (s: MovieStream) => boolean;
}

const INDIVIDUAL_SOURCES: IndividualSourceSpec[] = [
  {
    id: 'mw-vixsrc',
    name: 'VixSrc (MovieWeb)',
    rank: 360,
    fetchAll: getVixsrcCached,
  },
  ...[
    ['nova', 'Nova', 350],
    ['atlas', 'Atlas', 348],
    ['astra', 'Astra', 346],
    ['orion', 'Orion', 344],
    ['luna', 'Luna', 342],
    ['lyra', 'Lyra', 340],
    ['elara', 'Elara', 338],
    ['vega', 'Vega', 336],
    ['aether', 'Aether', 334],
    ['solara', 'Solara', 332],
    ['altair', 'Altair', 330],
    ['cyra', 'Cyra', 328],
    ['seren', 'Seren', 326],
    ['aeris', 'Aeris', 324],
    ['vela', 'Vela', 322],
  ].map(([slug, label, rank]) => ({
    id: `mw-vidrock-${slug}`,
    name: `VidRock ${label} (MovieWeb)`,
    rank: Number(rank),
    fetchAll: getVidrockCached,
    match: (s: MovieStream) =>
      s.provider === `vidrock-${slug}` || new RegExp(`\\b${slug}\\b`, 'i').test(s.providerName),
  })),
  ...[
    ['h5kq', 'Titan', 321],
    ['x9pv', 'Helix', 320],
    ['p9fx', 'Prime', 319],
    ['w7dn', 'Orion', 318],
    ['b4tz', 'Nova', 317],
    ['c7hw', 'Atlas', 316],
    ['d2lx', 'Lyra', 315],
    ['vjej', 'Zenith', 314],
  ].map(([key, label, rank]) => ({
    id: `mw-vidprime-${String(label).toLowerCase()}`,
    name: `VidPrime ${label} (MovieWeb)`,
    rank: Number(rank),
    fetchAll: getVidprimeCached,
    match: (s: MovieStream) =>
      s.provider === `vidprime-${key}` || new RegExp(`\\b${label}\\b`, 'i').test(s.providerName),
  })),
  {
    id: 'mw-vidzee-english',
    name: 'VidZee English (MovieWeb)',
    rank: 314,
    fetchAll: getVidzeeCached,
    match: (s) => s.provider === 'vidzee-v6english' || /vidzee english/i.test(s.providerName),
  },
  {
    id: 'mw-vidlink',
    name: 'VidLink (MovieWeb)',
    rank: 300,
    fetchAll: getVidlinkCached,
  },
  {
    id: 'mw-vidlink-hevc',
    name: 'VidLink 1080p HEVC (MovieWeb)',
    rank: 295,
    fetchAll: getVidlinkCached,
    match: (s) => s.quality === '1080p' || /hevc/i.test(s.providerName),
  },
  {
    id: 'mw-vidlink-hd',
    name: 'VidLink 720p (MovieWeb)',
    rank: 290,
    fetchAll: getVidlinkCached,
    match: (s) => s.quality === '720p',
  },
  {
    id: 'mw-vidlink-sd',
    name: 'VidLink 480p (MovieWeb)',
    rank: 285,
    fetchAll: getVidlinkCached,
    match: (s) => s.quality === '480p',
  },
  ...[
    ['server-vrs2-english', 'VRS2 English', 284],
    ['server-vrh1-english', 'VRH1 English', 283],
    ['server-xpt1', 'XPT1', 282],
    ['server-xpt2', 'XPT2', 281],
    ['server-xpk', 'XPK', 280],
    ['vrs2', 'VRS2', 279],
    ['vrh1', 'VRH1', 278],
    ['vip', 'VIP 1080p', 277],
    ['filemoon', 'FileMoon 1080p', 276],
    ['streamwish', 'StreamWish 1080p', 275],
    ['voe', 'Voe 1080p', 274],
    ['vidhide', 'VidHide 1080p', 273],
    ['mixdrop', 'MixDrop', 272],
    ['dood', 'DoodStream', 271],
    ['streamtape', 'StreamTape', 270],
    ['vidmoly', 'VidMoly', 269],
  ].map(([slug, label, rank]) => ({
    id: `mw-2embed-${slug}`,
    name: `2Embed ${label}`,
    rank: Number(rank),
    fetchAll: getTwoembedCached,
    match: (s: MovieStream) =>
      s.provider === `twoembed-${slug}` || s.providerName.toLowerCase().includes(String(slug).replace('server-', '').replace(/-/g, ' ')),
  })),
  ...[0, 1, 2, 3].map((idx) => ({
    id: `mw-vidsrc-node-${idx + 1}`,
    name: `VidSrc 1080p #${idx + 1}`,
    rank: 265 - idx,
    fetchAll: getVidsrcCached,
    match: (_s: MovieStream) => true,
  })),
  ...[0, 1, 2, 3].map((idx) => ({
    id: `mw-autoembed-node-${idx + 1}`,
    name: `AutoEmbed 1080p #${idx + 1}`,
    rank: 260 - idx,
    fetchAll: getAutoembedCached,
    match: (_s: MovieStream) => true,
  })),
  ...[
    ['server-vip', 'VIP 1080p', 255],
    ['upcloud', 'UpCloud 1080p', 254],
    ['vidcloud', 'VidCloud 1080p', 253],
    ['vidplay', 'VidPlay 1080p', 252],
    ['turbovid', 'TurboVid 1080p', 251],
    ['dropload', 'DropLoad 1080p', 250],
    ['filelions', 'FileLions 1080p', 249],
    ['mp4upload', 'Mp4Upload 1080p', 248],
    ['lulustream', 'LuluStream 1080p', 247],
    ['hydrax', 'HydraX 1080p', 246],
    ['streamwish-2', 'StreamWish #2', 245],
    ['filemoon-2', 'FileMoon #2', 244],
  ].map(([slug, label, rank]) => ({
    id: `mw-2embed-${slug}`,
    name: `2Embed ${label}`,
    rank: Number(rank),
    fetchAll: getTwoembedCached,
    match: (s: MovieStream) =>
      s.provider === `twoembed-${slug}` ||
      s.providerName.toLowerCase().includes(String(slug).replace('server-', '').replace('-2', '').replace(/-/g, ' ')),
  })),
  {
    id: 'mw-vn-flixhq-4k',
    name: 'FlixHQ 4K (2160p)',
    rank: 243,
    fetchAll: getVnFlixhqCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vn-flixhq-1080p',
    name: 'FlixHQ 1080p',
    rank: 242,
    fetchAll: getVnFlixhqCached,
    match: (s) => /1080/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vn-flixhq-master',
    name: 'FlixHQ Multi-Quality',
    rank: 241,
    fetchAll: getVnFlixhqCached,
  },
  ...[
    ['filemoon', 'FileMoon 1080p', 240],
    ['voe', 'Voe 1080p', 239],
    ['luluvdoo', 'Luluvdoo 1080p', 238],
    ['vidara', 'Vidara 1080p', 237],
    ['streamwish', 'StreamWish 1080p', 236],
    ['mixdrop', 'MixDrop 720p', 235],
    ['streamtape', 'StreamTape 1080p', 234],
    ['dood', 'DoodStream 720p', 233],
    ['vidmoly', 'VidMoly 1080p', 232],
    ['vinovo', 'Vinovo 1080p', 231],
  ].map(([host, label, rank]) => ({
    id: `mw-vn-primesrc-${host}`,
    name: `PrimeSrc ${label}`,
    rank: Number(rank),
    fetchAll: getVnPrimesrcCached,
    match: (s: MovieStream) => s.provider === `vn-primesrc-${host}` || s.providerName.toLowerCase().includes(String(host)),
  })),
  { id: 'mw-vn-yflix', name: 'YFlix 1080p', rank: 230, fetchAll: getVnYflixCached },
  { id: 'mw-vn-rogflix', name: 'RogFlix 1080p', rank: 229, fetchAll: getVnRogflixCached },
  { id: 'mw-vn-ophim', name: 'OPhim 1080p', rank: 228, fetchAll: getVnOphimCached },
  { id: 'mw-vn-vidzee', name: 'VidZee MKV Direct', rank: 227, fetchAll: getVnVidzeeCached },
  { id: 'mw-vn-vidlink', name: 'VidLink Vault 4K', rank: 226, fetchAll: getVnVidlinkCached },
  { id: 'mw-vn-allmovies', name: 'AllMovies 1080p', rank: 225, fetchAll: getVnAllmoviesCached },
  { id: 'mw-vn-zeta', name: 'Zeta 4K/HD', rank: 224, fetchAll: getVnZetaCached },
  { id: 'mw-vn-hollymoviehd', name: 'HollyMovieHD 4K/HD', rank: 223, fetchAll: getVnHollymoviehdCached },
  // Dedicated 4K (2160p) server variants — only return streams whose manifest/metadata is genuinely 4K/2160p
  {
    id: 'mw-vidrock-4k',
    name: 'VidRock 4K (2160p)',
    rank: 375,
    fetchAll: getVidrockCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vidlink-4k',
    name: 'VidLink 4K (2160p)',
    rank: 374,
    fetchAll: getVidlinkCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vn-vidlink-4k',
    name: 'VidLink Vault 4K (2160p)',
    rank: 373,
    fetchAll: getVnVidlinkCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vidsrc-4k',
    name: 'VidSrc 4K (2160p)',
    rank: 372,
    fetchAll: getVidsrcCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-autoembed-4k',
    name: 'AutoEmbed 4K (2160p)',
    rank: 371,
    fetchAll: getAutoembedCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vn-primesrc-4k',
    name: 'PrimeSrc 4K (2160p)',
    rank: 370,
    fetchAll: getVnPrimesrcCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vn-rogflix-4k',
    name: 'RogFlix 4K (2160p)',
    rank: 369,
    fetchAll: getVnRogflixCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vn-yflix-4k',
    name: 'YFlix 4K (2160p)',
    rank: 368,
    fetchAll: getVnYflixCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vn-vidzee-4k',
    name: 'VidZee Core 4K (2160p)',
    rank: 367,
    fetchAll: getVnVidzeeCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vn-zeta-4k',
    name: 'Zeta 4K (2160p)',
    rank: 366,
    fetchAll: getVnZetaCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
  {
    id: 'mw-vn-hollymoviehd-4k',
    name: 'HollyMovieHD 4K (2160p)',
    rank: 365,
    fetchAll: getVnHollymoviehdCached,
    match: (s) => /4k|2160/i.test(`${s.quality || ''} ${s.providerName}`),
  },
];

function makeIndividualSourcer(spec: IndividualSourceSpec, uniqueRank: number) {
  const scrape = async (ctx: any): Promise<SourcererOutput> => {
    const media = ctx?.media as ScrapeMedia | undefined;
    if (!media?.tmdbId) throw new Error('Missing TMDB ID');
    const isShow = media.type === 'show';
    const rawAll = await spec.fetchAll(
      isShow ? 'tv' : 'movie',
      media.tmdbId,
      isShow ? media.season?.number : undefined,
      isShow ? media.episode?.number : undefined
    );
    const filtered = spec.match ? rawAll.filter(spec.match) : rawAll;
    const streams = filtered
      .map((item, idx) => toMovieWebStream(item, idx))
      .filter((x): x is Stream => Boolean(x));
    if (!streams.length) throw new Error(`${spec.name}: no live streams`);
    return { embeds: [], stream: streams };
  };

  return {
    id: spec.id,
    name: spec.name,
    rank: uniqueRank,
    flags: [flags.CORS_ALLOWED],
    scrapeMovie: scrape,
    scrapeShow: scrape,
  };
}

const builder = buildProviders()
  .setTarget(targets.NATIVE)
  .setFetcher(makeStandardFetcher((url: any, init: any) => fastFetch(String(url), init) as any))
  // Must enable consistent IP here too: otherwise builder.build() pushes
  // IP_LOCKED into the library's shared target-features table, which then
  // filters IP-locked sources out of every later makeProviders() call.
  .enableConsistentIpForRequests();

INDIVIDUAL_SOURCES.forEach((spec, idx) => {
  builder.addSource(makeIndividualSourcer(spec, 950 - idx) as any);
});

// NOTE: builtin embeds are intentionally not registered — the individual
// sourcers above return direct streams (embeds: []), and registering 33
// embed scrapers at module load risks blowing the Cloudflare free-tier
// per-invocation CPU budget on cold isolates.

const providers = builder.build();
const mediaCache = new Map<string, { at: number; media: ScrapeMedia | null }>();

async function resolveScrapeMedia(
  type: 'movie' | 'tv',
  rawId: string,
  season?: number | string,
  episode?: number | string
): Promise<ScrapeMedia | null> {
  const tmdbId = await resolveNumericTmdbId(type, rawId);
  if (!tmdbId) return null;

  const sNum = Math.max(1, Number(season) || 1);
  const eNum = Math.max(1, Number(episode) || 1);
  const cacheKey = `${type}:${tmdbId}:${type === 'tv' ? `${sNum}:${eNum}` : ''}`;
  const hit = mediaCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 3600_000) return hit.media;

  const apiKey = getTmdbKey();
  try {
    if (type === 'movie') {
      const r = await fetch(
        `https://api.themoviedb.org/3/movie/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (!r.ok) return null;
      const d = (await r.json()) as any;
      const media: MovieMedia = {
        type: 'movie',
        title: String(d.title || d.original_title || `Movie ${tmdbId}`),
        releaseYear: Number(String(d.release_date || '2024').slice(0, 4)) || 2024,
        tmdbId: String(tmdbId),
        ...(d.external_ids?.imdb_id || d.imdb_id ? { imdbId: String(d.external_ids?.imdb_id || d.imdb_id) } : {}),
      };
      mediaCache.set(cacheKey, { at: Date.now(), media });
      return media;
    }

    const [showRes, seasonRes] = await Promise.all([
      fetch(
        `https://api.themoviedb.org/3/tv/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
        { signal: AbortSignal.timeout(7000) }
      ),
      fetch(
        `https://api.themoviedb.org/3/tv/${encodeURIComponent(tmdbId)}/season/${sNum}?api_key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(7000) }
      ),
    ]);
    if (!showRes.ok) return null;
    const show = (await showRes.json()) as any;
    const seasonData = seasonRes.ok ? ((await seasonRes.json()) as any) : null;
    const epObj = Array.isArray(seasonData?.episodes)
      ? seasonData.episodes.find((ep: any) => Number(ep.episode_number) === eNum)
      : null;

    const media: ShowMedia = {
      type: 'show',
      title: String(show.name || show.original_name || `Show ${tmdbId}`),
      releaseYear: Number(String(show.first_air_date || '2024').slice(0, 4)) || 2024,
      tmdbId: String(tmdbId),
      ...(show.external_ids?.imdb_id ? { imdbId: String(show.external_ids.imdb_id) } : {}),
      season: {
        number: sNum,
        tmdbId: String(seasonData?.id || tmdbId),
        ...(seasonData?.name ? { title: String(seasonData.name) } : {}),
      },
      episode: {
        number: eNum,
        tmdbId: String(epObj?.id || tmdbId),
      },
    };
    mediaCache.set(cacheKey, { at: Date.now(), media });
    return media;
  } catch {
    return null;
  }
}

function convertStream(stream: Stream, providerId: string, providerName: string): MovieStream[] {
  const baseHeaders: Record<string, string | null> = {
    ...(stream.preferredHeaders || {}),
    ...(stream.headers || {}),
  };

  const captions: MovieCaption[] = (stream.captions || [])
    .filter((c) => c?.url && /^https?:\/\//i.test(c.url))
    .map((c, idx) => ({
      id: c.id || `${providerId}-cap-${idx}`,
      url: c.url,
      label: c.language || 'Caption',
      lang: (c.language || 'en').toLowerCase().slice(0, 3),
      source: providerId,
    }));

  const out: MovieStream[] = [];
  if (stream.type === 'hls' && stream.playlist) {
    const mergedHeaders = { ...(rawHeadersByUrl.get(stream.playlist) || {}), ...baseHeaders };
    out.push({
      url: stream.playlist,
      type: 'hls',
      provider: providerId,
      providerName,
      ...(Object.keys(mergedHeaders).length ? { headers: mergedHeaders } : {}),
      ...(captions.length ? { captions } : {}),
    });
  } else if (stream.type === 'file' && stream.qualities) {
    const order = ['4k', '1080', '720', '480', '360', 'unknown'] as const;
    for (const q of order) {
      const f = stream.qualities[q];
      if (!f?.url) continue;
      const mergedHeaders = { ...(rawHeadersByUrl.get(f.url) || {}), ...baseHeaders };
      out.push({
        url: f.url,
        type: 'file',
        quality: q === '4k' ? '2160p' : /^\d+$/.test(q) ? `${q}p` : undefined,
        provider: providerId,
        providerName,
        ...(Object.keys(mergedHeaders).length ? { headers: mergedHeaders } : {}),
        ...(captions.length ? { captions } : {}),
      });
    }
  }
  return out;
}

function makeSeparateMovieWebTask(spec: IndividualSourceSpec): ProviderTask {
  return {
    id: spec.id,
    name: spec.name,
    timeout: 12000,
    extract: async (type, tmdbId, season, episode) => {
      try {
        const media = await resolveScrapeMedia(type, tmdbId, season, episode);
        if (!media) return [];
        const res = await providers.runSourceScraper({ id: spec.id, media });
        if (!res?.stream?.length) return [];
        return res.stream.flatMap((s) => convertStream(s, spec.id, spec.name));
      } catch {
        return [];
      }
    },
  };
}

export const MOVIEWEB_PROVIDERS: ProviderTask[] = INDIVIDUAL_SOURCES.map(makeSeparateMovieWebTask);
