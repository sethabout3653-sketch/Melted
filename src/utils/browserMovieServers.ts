// Browser-only movie/TV server catalog and resolver hub.
// Works on Google AI Studio published previews (no /api/* backend required).
// Every entry renders through a cross-origin <iframe>, so CORS never blocks it.

export interface BrowserMovieServer {
  id: string;
  name: string;
  family: string;
  movie: (tmdbId: string, imdbId?: string) => string;
  tv: (tmdbId: string, season: number, episode: number, imdbId?: string) => string;
  note?: string;
}

const enc = encodeURIComponent;

// Build a URL template with {id}, {imdb}, {season}, {episode} substitutions.
function tpl(
  movieTpl: string,
  tvTpl: string
): { movie: (id: string, imdb?: string) => string; tv: (id: string, s: number, e: number, imdb?: string) => string } {
  const fill = (s: string, id: string, imdb?: string, season?: number, episode?: number) =>
    s
      .replace(/\{id\}/g, id)
      .replace(/\{imdb\}/g, imdb || '')
      .replace(/\{season\}/g, String(season ?? 1))
      .replace(/\{episode\}/g, String(episode ?? 1));
  return {
    movie: (id, imdb) => fill(movieTpl, id, imdb),
    tv: (id, s, e, imdb) => fill(tvTpl, id, imdb, s, e),
  };
}

type RawDef = [id: string, name: string, family: string, movieTpl: string, tvTpl: string, note?: string];

// 60+ real embed/API servers collected from active public catalogs
// (rentry API/Embedding Sites, watchseries.cool/data/player.json, vidsrc mirror lists,
//  vidstuck/vidstuck.st/zxcstream, cinesrc, vixsrc, vidfast, etc.)
const RAW_SERVERS: RawDef[] = [
  // --- VidStuck / 0VIDADS / ZXCSTREAM family (incl. Milky Way 4K) ---
  ['vidstuck-milkyway', 'VidStuck Milky Way 4K', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/milkyway', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/milkyway'],
  ['vidstuck-orion', 'VidStuck Orion 4K', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/orion', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/orion'],
  ['vidstuck-atlas', 'VidStuck Atlas', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/atlas', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/atlas'],
  ['vidstuck-daedalus', 'VidStuck Daedalus', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/daedalus', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/daedalus'],
  ['vidstuck-andromeda', 'VidStuck Andromeda', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/andromeda', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/andromeda'],
  ['vidstuck-ursa', 'VidStuck Ursa', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/ursa', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/ursa'],
  ['vidstuck-aquarius', 'VidStuck Aquarius', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/aquarius', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/aquarius'],
  ['vidstuck-main', 'VidStuck (Main)', 'VidStuck', 'https://vidstuck.cc/embed/movie/{id}', 'https://vidstuck.cc/embed/tv/{id}/{season}/{episode}'],
  ['zxcstream-main', 'ZXCStream (VidStuck)', 'VidStuck', 'https://zxcstream.cc/embed/movie/{id}', 'https://zxcstream.cc/embed/tv/{id}/{season}/{episode}'],
  ['0vidads', '0VidAds', 'VidStuck', 'https://0vidads.top/embed/movie/{id}', 'https://0vidads.top/embed/tv/{id}/{season}/{episode}'],

  // --- VidSrc family & mirrors ---
  ['vidsrc-to', 'VidSrc.to', 'VidSrc', 'https://vidsrc.to/embed/movie/{id}', 'https://vidsrc.to/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc-sh', 'VidSrc.sh', 'VidSrc', 'https://vidsrc.sh/embed/movie/{id}', 'https://vidsrc.sh/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc2-ru', 'VidSrc2.ru', 'VidSrc', 'https://vidsrc2.ru/embed/movie/{id}', 'https://vidsrc2.ru/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc-ir', 'VidSrc.ir', 'VidSrc', 'https://vidsrc.ir/embed/movie/{id}', 'https://vidsrc.ir/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc-me', 'VidSrc.me', 'VidSrc', 'https://vidsrcme.ru/embed/movie/{id}', 'https://vidsrcme.ru/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc-cc', 'VidSrc.cc', 'VidSrc', 'https://vidsrc.cc/v2/embed/movie/{id}', 'https://vidsrc.cc/v2/embed/tv/{id}/{season}/{episode}'],
  ['vsembed-ru', 'VSEmbed.ru', 'VidSrc', 'https://vsembed.ru/embed/movie/{id}', 'https://vsembed.ru/embed/tv/{id}/{season}/{episode}'],
  ['vsembed-su', 'VSEmbed.su', 'VidSrc', 'https://vsembed.su/embed/movie/{id}', 'https://vsembed.su/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc-buzz', 'VidSrc.buzz', 'VidSrc', 'https://vidsrc.buzz/embed/movie/{id}', 'https://vidsrc.buzz/embed/tv/{id}/{season}/{episode}'],
  ['videm-buzz', 'VidEm.buzz', 'VidSrc', 'https://videm.buzz/embed/movie/{id}', 'https://videm.buzz/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc-xyz', 'VidSrc XYZ', 'VidSrc', 'https://vidsrc.xyz/embed/movie/{id}', 'https://vidsrc.xyz/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc-vip', 'VidSrc VIP', 'VidSrc', 'https://vidsrcvip.com/embed/movie/{id}', 'https://vidsrcvip.com/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc-su', 'VidSrc.su', 'VidSrc', 'https://vidsrc.su/embed/movie/{id}', 'https://vidsrc.su/embed/tv/{id}/{season}/{episode}'],
  ['vidsrc-stream', 'VidSrc Stream', 'VidSrc', 'https://vidsrc.stream/embed/movie/{id}', 'https://vidsrc.stream/embed/tv/{id}/{season}/{episode}'],

  // --- VixSrc (Server1 cf=1 + Server2 cf=0, plus mirrors) ---
  ['vixsrc-server1', 'VixSrc Server 1 (CF)', 'VixSrc', 'https://vixsrc.to/movie/{id}?server=1', 'https://vixsrc.to/tv/{id}/{season}/{episode}?server=1'],
  ['vixsrc-server2', 'VixSrc Server 2 (Direct)', 'VixSrc', 'https://vixsrc.to/movie/{id}?server=2', 'https://vixsrc.to/tv/{id}/{season}/{episode}?server=2'],
  ['vixsrc-main', 'VixSrc (Main)', 'VixSrc', 'https://vixsrc.to/movie/{id}', 'https://vixsrc.to/tv/{id}/{season}/{episode}'],
  ['vixsrc-to', 'VixSrc.to Mirror', 'VixSrc', 'https://vixsrc.to/movie/{id}?lang=en', 'https://vixsrc.to/tv/{id}/{season}/{episode}?lang=en'],

  // --- CineSrc family ---
  ['cinesrc-main', 'CineSrc', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}'],
  ['cinesrc-nebula', 'CineSrc Nebula', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=nebula', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=nebula'],
  ['cinesrc-thunder', 'CineSrc Thunder', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=thunder', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=thunder'],
  ['cinesrc-erebus', 'CineSrc Erebus', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=erebus', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=erebus'],
  ['cinesrc-light-4k', 'CineSrc Light 4K', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=light-4k', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=light-4k'],

  // --- VidFast mirrors ---
  ['vidfast-vc', 'VidFast.vc', 'VidFast', 'https://vidfast.vc/movie/{id}', 'https://vidfast.vc/tv/{id}/{season}/{episode}'],
  ['vidfast-xyz', 'VidFast.xyz', 'VidFast', 'https://vidfast.xyz/movie/{id}', 'https://vidfast.xyz/tv/{id}/{season}/{episode}'],
  ['vidfast-pm', 'VidFast.pm', 'VidFast', 'https://vidfast.pm/movie/{id}', 'https://vidfast.pm/tv/{id}/{season}/{episode}'],
  ['vidfast-net', 'VidFast.net', 'VidFast', 'https://vidfast.net/movie/{id}', 'https://vidfast.net/tv/{id}/{season}/{episode}'],
  ['vidfast-me', 'VidFast.me', 'VidFast', 'https://vidfast.me/movie/{id}', 'https://vidfast.me/tv/{id}/{season}/{episode}'],
  ['vidfast-io', 'VidFast.io', 'VidFast', 'https://vidfast.io/movie/{id}', 'https://vidfast.io/tv/{id}/{season}/{episode}'],
  ['vidfast-in', 'VidFast.in', 'VidFast', 'https://vidfast.in/movie/{id}', 'https://vidfast.in/tv/{id}/{season}/{episode}'],
  ['vidfast-pro', 'VidFast.pro', 'VidFast', 'https://vidfast.pro/movie/{id}', 'https://vidfast.pro/tv/{id}/{season}/{episode}'],

  // --- Other major public embed providers ---
  ['vidlink', 'VidLink', 'VidLink', 'https://vidlink.pro/movie/{id}', 'https://vidlink.pro/tv/{id}/{season}/{episode}'],
  ['vidcore', 'VidCore', 'VidCore', 'https://vidcore.net/embed/movie/{id}', 'https://vidcore.net/embed/tv/{id}/{season}/{episode}'],
  ['vidcore-org', 'VidCore.org', 'VidCore', 'https://www.vidcore.org/embed/movie/{id}', 'https://www.vidcore.org/embed/tv/{id}/{season}/{episode}'],
  ['vidnest', 'VidNest', 'VidNest', 'https://vidnest.fun/movie/{id}', 'https://vidnest.fun/tv/{id}/{season}/{episode}'],
  ['vidrock', 'VidRock', 'VidRock', 'https://vidrock.to/movie/{id}', 'https://vidrock.to/tv/{id}/{season}/{episode}'],
  ['vidrock-net', 'VidRock.net', 'VidRock', 'https://vidrock.net/movie/{id}', 'https://vidrock.net/tv/{id}/{season}/{episode}'],
  ['vidzee', 'VidZee', 'VidZee', 'https://vidzee.wtf/movie/{id}', 'https://vidzee.wtf/tv/{id}/{season}/{episode}'],
  ['vidprime', 'VidPrime', 'VidPrime', 'https://vidprime.net/movie/{id}', 'https://vidprime.net/tv/{id}/{season}/{episode}'],
  ['vidbolt-pro', 'VidBolt.pro', 'VidBolt', 'https://vidbolt.pro/movie/{id}', 'https://vidbolt.pro/tv/{id}/{season}/{episode}'],
  ['vidbolt-xyz', 'VidBolt.xyz', 'VidBolt', 'https://vidbolt.xyz/movie/{id}', 'https://vidbolt.xyz/tv/{id}/{season}/{episode}'],
  ['vidrift', 'VidRift', 'VidRift', 'https://embed.vidrift.net/embed/movie/{id}', 'https://embed.vidrift.net/embed/tv/{id}/{season}/{episode}'],
  ['vidrift-in', 'VidRift.in', 'VidRift', 'https://embed.vidrift.in/embed/movie/{id}', 'https://embed.vidrift.in/embed/tv/{id}/{season}/{episode}'],
  ['vidup', 'VidUP', 'VidUP', 'https://vidup.to/embed/movie/{id}', 'https://vidup.to/embed/tv/{id}/{season}/{episode}'],
  ['vidcine', 'VidCine', 'VidCine', 'https://vidcine.net/embed/movie/{id}', 'https://vidcine.net/embed/tv/{id}/{season}/{episode}'],
  ['vidarium', 'Vidarium', 'Vidarium', 'https://vidarium.st/embed/movie/{id}', 'https://vidarium.st/embed/tv/{id}/{season}/{episode}'],
  ['videasy', 'VidEasy', 'VidEasy', 'https://videasy.org/embed/movie/{id}', 'https://videasy.org/embed/tv/{id}/{season}/{episode}'],
  ['vidflix', 'VidFlix', 'VidFlix', 'https://vidflix.club/embed/movie/{id}', 'https://vidflix.club/embed/tv/{id}/{season}/{episode}'],
  ['vidgold', 'VidGold', 'VidGold', 'https://vidgold.net/embed/movie/{id}', 'https://vidgold.net/embed/tv/{id}/{season}/{episode}'],
  ['vidly', 'Vidly 4K', 'Vidly', 'https://vidly.pro/embed/movie/{id}', 'https://vidly.pro/embed/tv/{id}/{season}/{episode}'],
  ['vidy', 'Vidy 4K', 'Vidy', 'https://www.vidy.st/embed/movie/{id}', 'https://www.vidy.st/embed/tv/{id}/{season}/{episode}'],
  ['viduki', 'Viduki 4K', 'Viduki', 'https://www.viduki.net/embed/movie/{id}', 'https://www.viduki.net/embed/tv/{id}/{season}/{episode}'],
  ['vidbox', 'VidBox', 'VidBox', 'https://vidobox.us.cc/embed/movie/{id}', 'https://vidobox.us.cc/embed/tv/{id}/{season}/{episode}'],
  ['vidzen', 'VidZen', 'VidZen', 'https://vidzen.fun/embed/movie/{id}', 'https://vidzen.fun/embed/tv/{id}/{season}/{episode}'],
  ['vidking', 'VidKing', 'VidKing', 'https://www.vidking.net/embed/movie/{id}', 'https://www.vidking.net/embed/tv/{id}/{season}/{episode}'],
  ['vidsync', 'VidSync', 'VidSync', 'https://vidsync.live/embed/movie/{id}', 'https://vidsync.live/embed/tv/{id}/{season}/{episode}'],
  ['vidbinge', 'VidBinge', 'VidBinge', 'https://vidbinge.com/embed/movie/{id}', 'https://vidbinge.com/embed/tv/{id}/{season}/{episode}'],
  ['primesrc', 'PrimeSRC', 'PrimeSRC', 'https://primesrc.me/embed/movie/{id}', 'https://primesrc.me/embed/tv/{id}/{season}/{episode}'],
  ['superembed', 'SuperEmbed', 'SuperEmbed', 'https://www.superembed.stream/embed/movie/{id}', 'https://www.superembed.stream/embed/tv/{id}/{season}/{episode}'],
  ['autoembed', 'AutoEmbed', 'AutoEmbed', 'https://autoembed.co/movie/tmdb/{id}', 'https://autoembed.co/tv/tmdb/{id}/{season}/{episode}'],
  ['twoembed', '2Embed', '2Embed', 'https://www.2embed.cc/embed/{id}', 'https://www.2embed.cc/embedtv/{id}&s={season}&e={episode}'],
  ['twoembed-stream', '2Embed.stream', '2Embed', 'https://2embed.stream/embed/movie/{id}', 'https://2embed.stream/embed/tv/{id}/{season}/{episode}'],
  ['1embed', '1Embed', '1Embed', 'https://1embed.lol/embed/movie/{id}', 'https://1embed.lol/embed/tv/{id}/{season}/{episode}'],
  ['anthra', 'Anthra', 'Anthra', 'https://anthra.to/embed/movie/{id}', 'https://anthra.to/embed/tv/{id}/{season}/{episode}'],
  ['cinextream', 'Cinextream', 'Cinextream', 'https://cinextream.cc/embed/movie/{id}', 'https://cinextream.cc/embed/tv/{id}/{season}/{episode}'],
  ['cinezo', 'Cinezo', 'Cinezo', 'https://cinezo.live/embed/movie/{id}', 'https://cinezo.live/embed/tv/{id}/{season}/{episode}'],
  ['cinemaos', 'CinemaOS', 'CinemaOS', 'https://cinemaos.tech/embed/movie/{id}', 'https://cinemaos.tech/embed/tv/{id}/{season}/{episode}'],
  ['framextv', 'FrameXTV', 'FrameXTV', 'https://framextv.fun/embed/movie/{id}', 'https://framextv.fun/embed/tv/{id}/{season}/{episode}'],
  ['kuroko', 'Kuroko', 'Kuroko', 'https://kuroko.cc/embed/movie/{id}', 'https://kuroko.cc/embed/tv/{id}/{season}/{episode}'],
  ['mapple', 'Mapple Player', 'Mapple', 'https://mappletv.uk/embed/movie/{id}', 'https://mappletv.uk/embed/tv/{id}/{season}/{episode}'],
  ['stellar', 'Stellar API', 'Stellar', 'https://stellar.rip/embed/movie/{id}', 'https://stellar.rip/embed/tv/{id}/{season}/{episode}'],
  ['streamflix', 'StreamFlix', 'StreamFlix', 'https://embed.streamflix.one/movie/{id}', 'https://embed.streamflix.one/tv/{id}/{season}/{episode}'],
  ['velarium', 'Velarium', 'Velarium', 'https://velarium.cc/embed/movie/{id}', 'https://velarium.cc/embed/tv/{id}/{season}/{episode}'],
  ['zoryvax', 'ZoryvaX', 'ZoryvaX', 'https://zoryva.me/embed/movie/{id}', 'https://zoryva.me/embed/tv/{id}/{season}/{episode}'],
  ['atlantic', 'Atlantic API', 'Atlantic', 'https://embed.atlantic.st/movie/{id}', 'https://embed.atlantic.st/tv/{id}/{season}/{episode}'],
  ['lordflix', 'LordFlix', 'LordFlix', 'https://lordflix.org/embed/movie/{id}', 'https://lordflix.org/embed/tv/{id}/{season}/{episode}'],
  ['flixhq', 'FlixHQ', 'FlixHQ', 'https://flixhq.to/movie/{id}', 'https://flixhq.to/tv/{id}/{season}/{episode}'],
  ['superflix', 'SuperFlix', 'SuperFlix', 'https://superflixapi.com/embed/movie/{id}', 'https://superflixapi.com/embed/tv/{id}/{season}/{episode}'],
  ['embedmaster', 'EmbedMaster', 'EmbedMaster', 'https://embedmaster.tv/embed/movie/{id}', 'https://embedmaster.tv/embed/tv/{id}/{season}/{episode}'],
  ['vidstream', 'VidStream', 'VidStream', 'https://vidstream.pro/embed/movie/{id}', 'https://vidstream.pro/embed/tv/{id}/{season}/{episode}'],
];

export const BROWSER_MOVIE_SERVERS: BrowserMovieServer[] = RAW_SERVERS.map(([id, name, family, m, t, note]) => ({
  id,
  name,
  family,
  ...tpl(m, t),
  note,
}));

export function getBrowserServerUrl(
  server: BrowserMovieServer,
  isTV: boolean,
  tmdbId: string | number,
  season: number,
  episode: number,
  imdbId?: string
): string {
  const id = String(tmdbId);
  return isTV ? server.tv(id, season, episode, imdbId) : server.movie(id, imdbId);
}

// Discover additional sub-server names that a provider exposes in its embed page.
// Uses postMessage / iframe-free VTT HLS thumbnail discovery when available.
export interface DiscoveredSubServer {
  id: string;
  name: string;
  url: string;
  family: string;
}

// VixSrc embed pages expose `window.streams = [{name:'Server1',url:'https://vixsrc.to/playlist/...?cf=1'}, ...]`
// and `window.masterPlaylist = { url, params: { token, expires, asn } }`.
// Build the exact playlist URLs the official VixSrc player uses.
export function buildVixsrcServers(
  masterUrl: string,
  params: Record<string, string>,
  streams: Array<{ name: string; url: string }>
): DiscoveredSubServer[] {
  return streams.map((s, idx) => {
    const u = new URL(s.url, 'https://vixsrc.to');
    for (const [k, v] of Object.entries(params)) {
      if (v) u.searchParams.append(k, v);
    }
    return {
      id: `vixsrc-${idx + 1}-${u.searchParams.get('cf') ?? 'default'}`,
      name: `VixSrc ${s.name}`,
      url: u.toString(),
      family: 'VixSrc',
    };
  });
}

// Parse window.streams / window.masterPlaylist out of a VixSrc embed HTML string.
export function parseVixsrcEmbedHtml(html: string): { streams: DiscoveredSubServer[]; thumbnailsVtt?: string } | null {
  const block = html.match(/window\.masterPlaylist\s*=\s*\{([\s\S]*?)\};/i)?.[1];
  if (!block) return null;
  const url = block.match(/url\s*:\s*["']([^"']+)["']/i)?.[1];
  if (!url) return null;
  const params: Record<string, string> = {};
  const paramsBlock = block.match(/params\s*:\s*\{([\s\S]*?)\}/i)?.[1] || '';
  for (const m of paramsBlock.matchAll(/["']?(\w+)["']?\s*:\s*["']([^"']*)["']/g)) {
    params[m[1]] = m[2];
  }
  let streamList: Array<{ name: string; url: string }> = [];
  const streamsRaw = html.match(/window\.streams\s*=\s*(\[[\s\S]*?\]);/i)?.[1];
  if (streamsRaw) {
    try {
      streamList = JSON.parse(streamsRaw.replace(/\\\//g, '/'));
    } catch {}
  }
  if (!streamList.length) {
    streamList = [
      { name: 'Server1', url: `${url}?cf=1` },
      { name: 'Server2', url: `${url}?cf=0` },
    ];
  }
  return {
    streams: buildVixsrcServers(url, params, streamList),
    thumbnailsVtt: html.match(/window\.thumbnailsUrl\s*=\s*['"]([^'"]+)['"]/i)?.[1],
  };
}
