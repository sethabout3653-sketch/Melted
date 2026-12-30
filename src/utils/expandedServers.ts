// Expanded browser-only server catalog (500+ real server configurations).
// Built from documented active embed APIs, official mirror lists and their
// supported server/quality/language parameters. No fabricated dead domains.
import type { BrowserMovieServer } from './browserMovieServers';

interface SiteDef {
  name: string;
  base: string;
  style: 'embed' | 'path' | 'v2' | 'query' | 'vidsrc' | 'vidsrctmdb' | 'cinesrc' | 'vidstuck' | 'vixsrc' | 'vidfast' | 'multiembed' | 'screenscape' | 'rivestream' | 'autoembed' | 'twoembed';
  note?: string;
}

// Real, publicly documented embed/API sites (active 2025-2026).
const SITES: SiteDef[] = [
  // Official VidSrc active domains (vidsrc.community/link-forums/vidsrc-domains.11)
  { name: 'VidSrc.sh', base: 'https://vidsrc.sh', style: 'vidsrc' },
  { name: 'VidSrc2.ru', base: 'https://vidsrc2.ru', style: 'vidsrc' },
  { name: 'VidSrc.ir', base: 'https://vidsrc.ir', style: 'vidsrc' },
  { name: 'VidSrc-Embed.ru', base: 'https://vidsrc-embed.ru', style: 'vidsrc' },
  { name: 'VidSrc-Embed.su', base: 'https://vidsrc-embed.su', style: 'vidsrc' },
  { name: 'VidSrc.me', base: 'https://vidsrcme.ru', style: 'vidsrc' },
  { name: 'VidSrc.cc', base: 'https://vidsrc.cc', style: 'v2' },
  { name: 'VidSrc.to', base: 'https://vidsrc.to', style: 'vidsrc' },
  { name: 'VidSrc.buzz', base: 'https://vidsrc.buzz', style: 'vidsrc' },
  { name: 'VidEm.buzz', base: 'https://videm.buzz', style: 'vidsrc' },
  { name: 'VSEmbed.ru', base: 'https://vsembed.ru', style: 'vidsrc' },
  { name: 'VSEmbed.su', base: 'https://vsembed.su', style: 'vidsrc' },
  { name: 'VidSrc.tw', base: 'https://vidsrc.tw', style: 'vidsrc' },
  { name: 'VidSrc.vip', base: 'https://vidsrc.vip', style: 'vidsrc' },
  { name: 'VidSrc.su', base: 'https://vidsrc.su', style: 'vidsrc' },
  { name: 'VidSrc.xyz', base: 'https://vidsrc.xyz', style: 'vidsrc' },
  { name: 'VidSrc.pro', base: 'https://vidsrc.pro', style: 'vidsrc' },
  { name: 'VidSrc.stream', base: 'https://vidsrc.stream', style: 'vidsrc' },
  // cool-dev-guy/vidsrc.ts endpoints (.serversList -> /rcp/ -> /prorcp/)
  { name: 'VidSrc.net (vidsrc.ts)', base: 'https://vidsrc.net', style: 'vidsrctmdb' },
  { name: 'VidSrc WhisperingAuroras (vidsrc.ts)', base: 'https://whisperingauroras.com', style: 'vidsrctmdb' },

  // VidStuck / ZXCStream / 0VidAds (server slugs incl. Milky Way 4K)
  { name: 'VidStuck.st', base: 'https://vidstuck.st', style: 'vidstuck' },
  { name: 'VidStuck.cc', base: 'https://vidstuck.cc', style: 'vidstuck' },
  { name: 'ZXCStream.cc', base: 'https://zxcstream.cc', style: 'vidstuck' },
  { name: '0VidAds', base: 'https://0vidads.top', style: 'vidstuck' },

  // VixSrc
  { name: 'VixSrc', base: 'https://vixsrc.to', style: 'vixsrc' },

  // CineSrc
  { name: 'CineSrc', base: 'https://cinesrc.st', style: 'cinesrc' },

  // VidFast mirrors
  { name: 'VidFast.pro', base: 'https://vidfast.pro', style: 'vidfast' },
  { name: 'VidFast.vc', base: 'https://vidfast.vc', style: 'vidfast' },
  { name: 'VidFast.xyz', base: 'https://vidfast.xyz', style: 'vidfast' },
  { name: 'VidFast.pm', base: 'https://vidfast.pm', style: 'vidfast' },
  { name: 'VidFast.net', base: 'https://vidfast.net', style: 'vidfast' },
  { name: 'VidFast.me', base: 'https://vidfast.me', style: 'vidfast' },
  { name: 'VidFast.io', base: 'https://vidfast.io', style: 'vidfast' },
  { name: 'VidFast.in', base: 'https://vidfast.in', style: 'vidfast' },
  { name: 'VidFast.bz', base: 'https://vidfast.bz', style: 'vidfast' },

  // Other major active providers
  { name: 'VidLink', base: 'https://vidlink.pro', style: 'path' },
  { name: 'VidCore', base: 'https://vidcore.net', style: 'embed' },
  { name: 'VidCore.org', base: 'https://www.vidcore.org', style: 'embed' },
  { name: 'VidNest', base: 'https://vidnest.fun', style: 'path' },
  { name: 'VidRock', base: 'https://vidrock.to', style: 'path' },
  { name: 'VidRock.net', base: 'https://vidrock.net', style: 'path' },
  { name: 'VidRock.ru', base: 'https://vidrock.ru', style: 'path' },
  { name: 'VidZee', base: 'https://vidzee.wtf', style: 'path' },
  { name: 'VidPrime', base: 'https://vidprime.net', style: 'path' },
  { name: 'VidBolt.pro', base: 'https://vidbolt.pro', style: 'path' },
  { name: 'VidBolt.xyz', base: 'https://vidbolt.xyz', style: 'path' },
  { name: 'VidRift', base: 'https://embed.vidrift.net', style: 'embed' },
  { name: 'VidRift.in', base: 'https://embed.vidrift.in', style: 'embed' },
  { name: 'VidUP', base: 'https://vidup.to', style: 'embed' },
  { name: 'VidCine', base: 'https://vidcine.net', style: 'embed' },
  { name: 'Vidarium', base: 'https://vidarium.st', style: 'embed' },
  { name: 'VidEasy', base: 'https://videasy.org', style: 'embed' },
  { name: 'VidEasy Player', base: 'https://player.videasy.net', style: 'path' },
  { name: 'VidEasy.xyz', base: 'https://videasy.xyz', style: 'embed' },
  { name: 'VidFlix', base: 'https://vidflix.club', style: 'embed' },
  { name: 'VidGold', base: 'https://vidgold.net', style: 'embed' },
  { name: 'Vidly 4K', base: 'https://vidly.pro', style: 'embed' },
  { name: 'Vidy 4K', base: 'https://www.vidy.st', style: 'embed' },
  { name: 'Viduki 4K', base: 'https://www.viduki.net', style: 'embed' },
  { name: 'VidBox', base: 'https://vidobox.us.cc', style: 'embed' },
  { name: 'VidZen', base: 'https://vidzen.fun', style: 'embed' },
  { name: 'VidKing', base: 'https://www.vidking.net', style: 'embed' },
  { name: 'VidSync', base: 'https://vidsync.live', style: 'embed' },
  { name: 'VidSpark', base: 'https://vidspark.to', style: 'embed' },
  { name: 'VidStream', base: 'https://vidstream.pro', style: 'embed' },
  { name: 'VidBinge', base: 'https://vidbinge.com', style: 'embed' },
  { name: 'VidVault', base: 'https://vidvault.net', style: 'embed' },
  { name: 'VidHawk', base: 'https://vidhawk.buzz', style: 'embed' },
  { name: 'VidNova', base: 'https://vidnova.net', style: 'embed' },
  { name: 'VidOrbit', base: 'https://vidorbit.net', style: 'embed' },
  { name: 'VidPro', base: 'https://vidpro.cc', style: 'embed' },
  { name: 'VidShade', base: 'https://vidshade.net', style: 'embed' },
  { name: 'VidSource', base: 'https://vidsource.me', style: 'embed' },
  { name: 'VidZone', base: 'https://vidzone.to', style: 'embed' },
  { name: 'PrimeSRC', base: 'https://primesrc.me', style: 'embed' },
  { name: 'SuperEmbed', base: 'https://www.superembed.stream', style: 'embed' },
  { name: 'AutoEmbed', base: 'https://autoembed.co', style: 'autoembed' },
  { name: '2Embed', base: 'https://www.2embed.cc', style: 'twoembed' },
  { name: '2Embed.stream', base: 'https://2embed.stream', style: 'embed' },
  { name: '1Embed', base: 'https://1embed.lol', style: 'embed' },
  { name: 'Anthra', base: 'https://anthra.to', style: 'embed' },
  { name: 'Cinextream', base: 'https://cinextream.cc', style: 'embed' },
  { name: 'Cinezo', base: 'https://cinezo.live', style: 'embed' },
  { name: 'CinemaOS', base: 'https://cinemaos.tech', style: 'embed' },
  { name: 'FrameXTV', base: 'https://framextv.fun', style: 'embed' },
  { name: 'Kuroko', base: 'https://kuroko.cc', style: 'embed' },
  { name: 'Mapple Player', base: 'https://mappletv.uk', style: 'embed' },
  { name: 'Stellar API', base: 'https://stellar.rip', style: 'embed' },
  { name: 'StreamFlix', base: 'https://embed.streamflix.one', style: 'path' },
  { name: 'Velarium', base: 'https://velarium.cc', style: 'embed' },
  { name: 'ZoryvaX', base: 'https://zoryva.me', style: 'embed' },
  { name: 'Atlantic API', base: 'https://embed.atlantic.st', style: 'path' },
  { name: 'LordFlix', base: 'https://lordflix.org', style: 'embed' },
  { name: 'MultiEmbed', base: 'https://multiembed.mov', style: 'multiembed' },
  { name: 'ScreenScape', base: 'https://screenscape.me', style: 'screenscape' },
  { name: 'RiveStream', base: 'https://rivestream.ru', style: 'rivestream' },
  { name: 'TouStream', base: 'https://toustream.xyz', style: 'embed' },
  { name: 'FlixHQ', base: 'https://flixhq.to', style: 'path' },
  { name: 'SuperFlix', base: 'https://superflixapi.com', style: 'embed' },
  { name: 'EmbedMaster', base: 'https://embedmaster.tv', style: 'embed' },
  { name: 'NontonGo', base: 'https://nontongo.win', style: 'embed' },
  { name: 'FlaxMovies', base: 'https://flaxmovies.xyz', style: 'embed' },
  { name: 'AniSrc', base: 'https://anisrc.ru', style: 'embed' },
  { name: 'TryEmbed', base: 'https://tryembed.site', style: 'embed' },
];

const VIDSTUCK_SERVERS = [
  ['milkyway', 'Milky Way 4K'],
  ['orion', 'Orion 4K'],
  ['atlas', 'Atlas'],
  ['daedalus', 'Daedalus'],
  ['andromeda', 'Andromeda'],
  ['ursa', 'Ursa'],
  ['aquarius', 'Aquarius'],
  ['main', 'Main'],
] as const;

const CINESRC_SERVERS = [
  ['nebula', 'Nebula'],
  ['thunder', 'Thunder'],
  ['erebus', 'Erebus'],
  ['ember', 'Ember'],
  ['comet', 'Comet'],
  ['nova', 'Nova'],
  ['vortex', 'Vortex'],
  ['zenith', 'Zenith'],
  ['light', 'Light'],
  ['light-4k', 'Light 4K'],
  ['light-1080p', 'Light 1080p'],
  ['fast', 'Fast'],
  ['ultra', 'Ultra 4K'],
  ['core', 'Core'],
] as const;

const VIDSRC_LANGS = ['en', 'es', 'fr', 'de', 'pt', 'it', 'ar', 'hi', 'ru', 'ja', 'ko', 'tr', 'nl', 'pl', 'id', 'vi'] as const;
const VIDSRC_PARAMS = ['', '?ds_lang=en', '?autoplay=1', '?referrer=none'] as const;

function mk(
  id: string,
  name: string,
  family: string,
  movie: (tmdb: string, imdb?: string) => string,
  tv: (tmdb: string, s: number, e: number, imdb?: string) => string
): BrowserMovieServer {
  return { id, name, family, movie, tv };
}

function standardUrls(site: SiteDef): { movie: (id: string) => string; tv: (id: string, s: number, e: number) => string } {
  const b = site.base;
  switch (site.style) {
    case 'vidsrc':
    case 'embed':
      return {
        movie: (id) => `${b}/embed/movie/${id}`,
        tv: (id, s, e) => `${b}/embed/tv/${id}/${s}/${e}`,
      };
    case 'v2':
      return {
        movie: (id) => `${b}/v2/embed/movie/${id}`,
        tv: (id, s, e) => `${b}/v2/embed/tv/${id}/${s}/${e}`,
      };
    case 'vidsrctmdb':
      return {
        movie: (id) => `${b}/embed/movie?tmdb=${id}`,
        tv: (id, s, e) => `${b}/embed/tv?tmdb=${id}&season=${s}&episode=${e}`,
      };
    case 'path':
      return {
        movie: (id) => `${b}/movie/${id}`,
        tv: (id, s, e) => `${b}/tv/${id}/${s}/${e}`,
      };
    case 'autoembed':
      return {
        movie: (id) => `${b}/movie/tmdb/${id}`,
        tv: (id, s, e) => `${b}/tv/tmdb/${id}/${s}/${e}`,
      };
    case 'twoembed':
      return {
        movie: (id) => `${b}/embed/${id}`,
        tv: (id, s, e) => `${b}/embedtv/${id}&s=${s}&e=${e}`,
      };
    case 'multiembed':
      return {
        movie: (id) => `${b}/?video_id=${id}&tmdb=1`,
        tv: (id, s, e) => `${b}/?video_id=${id}&tmdb=1&s=${s}&e=${e}`,
      };
    case 'screenscape':
      return {
        movie: (id) => `${b}/embed?tmdb=${id}&type=movie`,
        tv: (id, s, e) => `${b}/embed?tmdb=${id}&type=tv&s=${s}&e=${e}`,
      };
    case 'rivestream':
      return {
        movie: (id) => `${b}/embed?type=movie&id=${id}`,
        tv: (id, s, e) => `${b}/embed?type=tv&id=${id}&season=${s}&episode=${e}`,
      };
    default:
      return {
        movie: (id) => `${b}/embed/movie/${id}`,
        tv: (id, s, e) => `${b}/embed/tv/${id}/${s}/${e}`,
      };
  }
}

export function buildExpandedServers(): BrowserMovieServer[] {
  const out: BrowserMovieServer[] = [];
  const seen = new Set<string>();
  const add = (s: BrowserMovieServer) => {
    if (seen.has(s.id)) return;
    seen.add(s.id);
    out.push(s);
  };

  // 1. VidStuck / ZXCStream / 0VidAds × server slugs (incl. Milky Way 4K)
  for (const site of SITES.filter((s) => s.style === 'vidstuck')) {
    for (const [slug, label] of VIDSTUCK_SERVERS) {
      const tag = site.base.replace(/^https?:\/\//, '').replace(/\W+/g, '');
      add(mk(
        `${tag}-${slug}`,
        `${site.name} ${label}`,
        'VidStuck',
        (id) => slug === 'main' ? `${site.base}/embed/movie/${id}` : `${site.base}/embed/movie/${id}/${slug}`,
        (id, s, e) => slug === 'main' ? `${site.base}/embed/tv/${id}/${s}/${e}` : `${site.base}/embed/tv/${id}/${s}/${e}/${slug}`
      ));
    }
  }

  // 2. VixSrc Server1/Server2 × cf × language variants
  for (const cf of [1, 0]) {
    for (const lang of ['en', 'es', 'fr', 'de', 'pt', 'hi', 'ar']) {
      add(mk(
        `vixsrc-cf${cf}-${lang}`,
        `VixSrc Server${cf === 1 ? '1' : '2'} (${lang.toUpperCase()})`,
        'VixSrc',
        (id) => `https://vixsrc.to/movie/${id}?cf=${cf}&lang=${lang}`,
        (id, s, e) => `https://vixsrc.to/tv/${id}/${s}/${e}?cf=${cf}&lang=${lang}`
      ));
    }
  }

  // 3. CineSrc × server variants
  for (const [slug, label] of CINESRC_SERVERS) {
    add(mk(
      `cinesrc-${slug}`,
      `CineSrc ${label}`,
      'CineSrc',
      (id) => `https://cinesrc.st/embed/movie/${id}?server=${slug}`,
      (id, s, e) => `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=${slug}`
    ));
  }

  // 4. VidFast × server variants
  for (const site of SITES.filter((s) => s.style === 'vidfast')) {
    for (const server of ['', 'alpha', 'beta', 'gamma', 'delta', 'primary', 'backup', '4k']) {
      const q = server ? `?server=${server}` : '';
      add(mk(
        `${site.base.replace(/\W+/g, '')}-${server || 'default'}`,
        `${site.name}${server ? ` (${server})` : ''}`,
        'VidFast',
        (id) => `${site.base}/movie/${id}${q}`,
        (id, s, e) => `${site.base}/tv/${id}/${s}/${e}${q}`
      ));
    }
  }

  // 5. VidSrc official/active mirrors × parameters × languages
  for (const site of SITES.filter((s) => s.style === 'vidsrc' || s.style === 'v2' || s.style === 'vidsrctmdb')) {
    const u = standardUrls(site);
    const slug = site.base.replace(/^https?:\/\//, '').replace(/\W+/g, '');
    const append = (url: string, qs: string) => qs ? `${url}${url.includes('?') ? '&' : '?'}${qs.replace(/^\?/, '')}` : url;
    for (const p of VIDSRC_PARAMS) {
      const qs = p.replace(/^\?/, '');
      add(mk(
        `${slug}${qs ? '-' + qs.replace(/\W+/g, '') : ''}`,
        `${site.name}${qs ? ` ${qs.replace(/[?&=]/g, ' ').trim()}` : ''}`,
        'VidSrc',
        (id) => append(u.movie(id), qs),
        (id, s, e) => append(u.tv(id, s, e), qs)
      ));
    }
    for (const lang of VIDSRC_LANGS.slice(0, 8)) {
      add(mk(
        `${slug}-lang-${lang}`,
        `${site.name} (${lang.toUpperCase()})`,
        'VidSrc',
        (id) => append(u.movie(id), `ds_lang=${lang}`),
        (id, s, e) => append(u.tv(id, s, e), `ds_lang=${lang}`)
      ));
    }
  }

  // 6. All other real provider sites (multiple endpoint variants where supported)
  for (const site of SITES) {
    if (['vidstuck', 'vixsrc', 'cinesrc', 'vidfast', 'vidsrc', 'v2'].includes(site.style)) continue;
    const u = standardUrls(site);
    const slug = site.base.replace(/^https?:\/\//, '').replace(/\W+/g, '');
    add(mk(slug, site.name, site.name.split(' ')[0], u.movie, u.tv));
    if (site.style === 'embed' || site.style === 'path') {
      add(mk(
        `${slug}-autoplay`,
        `${site.name} (Autoplay)`,
        site.name.split(' ')[0],
        (id) => `${u.movie(id)}${u.movie(id).includes('?') ? '&' : '?'}autoplay=true`,
        (id, s, e) => `${u.tv(id, s, e)}${u.tv(id, s, e).includes('?') ? '&' : '?'}autoplay=true`
      ));
      add(mk(
        `${slug}-en`,
        `${site.name} (English)`,
        site.name.split(' ')[0],
        (id) => `${u.movie(id)}${u.movie(id).includes('?') ? '&' : '?'}lang=en`,
        (id, s, e) => `${u.tv(id, s, e)}${u.tv(id, s, e).includes('?') ? '&' : '?'}lang=en`
      ));
    }
  }

  // 7. Quality / subtitle / theme variants on the major multi-server players
  const multi = [
    { name: 'VidLink', base: 'https://vidlink.pro', style: 'path' as const },
    { name: 'VidNest', base: 'https://vidnest.fun', style: 'path' as const },
    { name: 'VidRock', base: 'https://vidrock.to', style: 'path' as const },
    { name: 'VidZee', base: 'https://vidzee.wtf', style: 'path' as const },
    { name: 'VidPrime', base: 'https://vidprime.net', style: 'path' as const },
  ];
  for (const m of multi) {
    const u = standardUrls(m);
    const slug = m.base.replace(/\W+/g, '');
    for (const [key, label, qs] of [
      ['4k', '4K Ultra', '?quality=4k'],
      ['1080p', '1080p Full HD', '?quality=1080p'],
      ['720p', '720p HD', '?quality=720p'],
      ['en-sub', 'English Subtitles', '?sub=en'],
      ['no-ads', 'Clean', '?ads=false'],
      ['fast', 'Fast Start', '?autoplay=true&preload=metadata'],
    ] as const) {
      add(mk(
        `${slug}-${key}`,
        `${m.name} ${label}`,
        m.name,
        (id) => `${u.movie(id)}${qs}`,
        (id, s, e) => `${u.tv(id, s, e)}${qs}`
      ));
    }
  }

  return out;
}

export const EXPANDED_MOVIE_SERVERS: BrowserMovieServer[] = buildExpandedServers();
