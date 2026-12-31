// Additional 70+ distinct documented movie/TV embed & streaming providers
// sourced from public catalogs (tmdb-embed-providers, Inside4ndroid/TMDB-Embed-API,
// vidplus, moviesapi, smashystream, frembed, vidsrc mirrors, cine.su, etc.).
import type { BrowserMovieServer } from './browserMovieServers';

type RawServer = [
  id: string,
  name: string,
  family: string,
  movie: (id: string, imdb?: string) => string,
  tv: (id: string, season: number, episode: number, imdb?: string) => string,
  note?: string,
];

const RAW_ADDITIONAL: RawServer[] = [
  // --- VidPlus & Modern Multi-Host Players ---
  ['vidplus-player', 'VidPlus Player', 'VidPlus', (id) => `https://player.vidplus.to/embed/movie/${id}`, (id, s, e) => `https://player.vidplus.to/embed/tv/${id}/${s}/${e}`, 'Customizable TMDB player'],
  ['moviesapi-club', 'MoviesAPI.club', 'MoviesAPI', (id) => `https://moviesapi.club/movie/${id}`, (id, s, e) => `https://moviesapi.club/tv/${id}-${s}-${e}`],
  ['moviesapi-to', 'MoviesAPI.to', 'MoviesAPI', (id) => `https://moviesapi.to/movie/${id}`, (id, s, e) => `https://moviesapi.to/tv/${id}-${s}-${e}`],
  ['smashystream-embed', 'SmashyStream', 'SmashyStream', (id) => `https://embed.smashystream.com/playere.php?tmdb=${id}`, (id, s, e) => `https://embed.smashystream.com/playere.php?tmdb=${id}&season=${s}&episode=${e}`],
  ['smashystream-player', 'Smashy Player', 'SmashyStream', (id) => `https://player.smashy.stream/movie/${id}`, (id, s, e) => `https://player.smashy.stream/tv/${id}?s=${s}&e=${e}`],
  ['frembed-com', 'Frembed', 'Frembed', (id) => `https://frembed.com/api/film.php?id=${id}`, (id, s, e) => `https://frembed.com/api/serie.php?id=${id}&sa=${s}&epi=${e}`, 'FR / Multi audio'],
  ['frembed-lol', 'Frembed.lol', 'Frembed', (id) => `https://frembed.lol/api/film.php?id=${id}`, (id, s, e) => `https://frembed.lol/api/serie.php?id=${id}&sa=${s}&epi=${e}`],
  ['frembed-live', 'Frembed.live', 'Frembed', (id) => `https://frembed.live/api/film.php?id=${id}`, (id, s, e) => `https://frembed.live/api/serie.php?id=${id}&sa=${s}&epi=${e}`],
  ['frembed-pro', 'Frembed.pro', 'Frembed', (id) => `https://frembed.pro/api/film.php?id=${id}`, (id, s, e) => `https://frembed.pro/api/serie.php?id=${id}&sa=${s}&epi=${e}`],
  ['vidjoy-pro', 'VidJoy Pro', 'VidJoy', (id) => `https://vidjoy.pro/embed/movie/${id}`, (id, s, e) => `https://vidjoy.pro/embed/tv/${id}/${s}/${e}`],
  ['111movies-com', '111Movies', '111Movies', (id) => `https://111movies.com/movie/${id}`, (id, s, e) => `https://111movies.com/tv/${id}/${s}/${e}`],
  ['111movies-net', '111Movies.net', '111Movies', (id) => `https://111movies.net/movie/${id}`, (id, s, e) => `https://111movies.net/tv/${id}/${s}/${e}`],
  ['hexa-watch', 'Hexa Watch', 'Hexa', (id) => `https://hexa.watch/watch/movie/${id}`, (id, s, e) => `https://hexa.watch/watch/tv/${id}/${s}/${e}`],
  ['vidfy-top', 'VidFy', 'VidFy', (id) => `https://vidfy.top/movie/${id}`, (id, s, e) => `https://vidfy.top/tv/${id}/${s}/${e}`],
  ['vidify-top', 'Vidify Player', 'Vidify', (id) => `https://player.vidify.top/embed/movie/${id}`, (id, s, e) => `https://player.vidify.top/embed/tv/${id}/${s}/${e}`],
  ['vidora-stream', 'Vidora Stream', 'Vidora', (id) => `https://vidora.stream/movie/${id}`, (id, s, e) => `https://vidora.stream/tv/${id}/${s}/${e}`],
  ['vidora-ac', 'Vidora.ac', 'Vidora', (id) => `https://vidora.ac/embed/movie/${id}`, (id, s, e) => `https://vidora.ac/embed/tv/${id}/${s}/${e}`],
  ['vidora-su', 'Vidora.su', 'Vidora', (id) => `https://vidora.su/embed/movie/${id}`, (id, s, e) => `https://vidora.su/embed/tv/${id}/${s}/${e}`],
  ['spenflix-ru', 'Spenflix', 'Spenflix', (id) => `https://spenflix.ru/embed/movie/${id}`, (id, s, e) => `https://spenflix.ru/embed/tv/${id}/${s}/${e}`],
  ['cine-su', 'Cine.su', 'CineSu', (id) => `https://cine.su/embed/movie/${id}`, (id, s, e) => `https://cine.su/embed/tv/${id}/${s}/${e}`],
  ['pstream-org', 'PStream', 'PStream', (id) => `https://pstream.org/media/tmdb-movie-${id}`, (id, s, e) => `https://pstream.org/media/tmdb-tv-${id}-${s}-${e}`],
  ['autoembed-player', 'AutoEmbed Player', 'AutoEmbed', (id) => `https://player.autoembed.cc/embed/movie/${id}`, (id, s, e) => `https://player.autoembed.cc/embed/tv/${id}/${s}/${e}`],
  ['filmex-to', 'Filmex', 'Filmex', (id) => `https://filmex.to/embed/movie/${id}`, (id, s, e) => `https://filmex.to/embed/tv/${id}/${s}/${e}`],
  ['vidstorm-ru', 'VidStorm', 'VidStorm', (id) => `https://vidstorm.ru/embed/movie/${id}`, (id, s, e) => `https://vidstorm.ru/embed/tv/${id}/${s}/${e}`],
  ['vaplayer-to', 'VaPlayer', 'VaPlayer', (id) => `https://vaplayer.to/embed/movie/${id}`, (id, s, e) => `https://vaplayer.to/embed/tv/${id}/${s}/${e}`],
  ['embed-api-stream', 'Embed-API Stream', 'EmbedAPI', (id) => `https://player.embed-api.stream/?id=${id}`, (id, s, e) => `https://player.embed-api.stream/?id=${id}&s=${s}&e=${e}`],

  // --- Extended VidSrc Active Mirrors ---
  ['vidsrc-pm', 'VidSrc.pm', 'VidSrc', (id) => `https://vidsrc.pm/embed/movie/${id}`, (id, s, e) => `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-icu', 'VidSrc.icu', 'VidSrc', (id) => `https://vidsrc.icu/embed/movie/${id}`, (id, s, e) => `https://vidsrc.icu/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-nl', 'VidSrc.nl', 'VidSrc', (id) => `https://vidsrc.nl/embed/movie/${id}`, (id, s, e) => `https://vidsrc.nl/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-rip', 'VidSrc.rip', 'VidSrc', (id) => `https://vidsrc.rip/embed/movie/${id}`, (id, s, e) => `https://vidsrc.rip/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-in', 'VidSrc.in', 'VidSrc', (id) => `https://vidsrc.in/embed/movie/${id}`, (id, s, e) => `https://vidsrc.in/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-dev', 'VidSrc.dev', 'VidSrc', (id) => `https://vidsrc.dev/embed/movie/${id}`, (id, s, e) => `https://vidsrc.dev/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-me-official', 'VidSrc.me (Query)', 'VidSrc', (id) => `https://vidsrc.me/embed/movie?tmdb=${id}`, (id, s, e) => `https://vidsrc.me/embed/tv?tmdb=${id}&season=${s}&episode=${e}`],
  ['vidsrc-wtf', 'VidSrc.wtf', 'VidSrc', (id) => `https://vidsrc.wtf/embed/movie/${id}`, (id, s, e) => `https://vidsrc.wtf/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-lol', 'VidSrc.lol', 'VidSrc', (id) => `https://vidsrc.lol/embed/movie/${id}`, (id, s, e) => `https://vidsrc.lol/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-store', 'VidSrc.store', 'VidSrc', (id) => `https://vidsrc.store/embed/movie/${id}`, (id, s, e) => `https://vidsrc.store/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-win', 'VidSrc.win', 'VidSrc', (id) => `https://vidsrc.win/embed/movie/${id}`, (id, s, e) => `https://vidsrc.win/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-sbs', 'VidSrc.sbs', 'VidSrc', (id) => `https://vidsrc.sbs/embed/movie/${id}`, (id, s, e) => `https://vidsrc.sbs/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-ws', 'VidSrc.ws', 'VidSrc', (id) => `https://vidsrc.ws/embed/movie/${id}`, (id, s, e) => `https://vidsrc.ws/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-click', 'VidSrc.click', 'VidSrc', (id) => `https://vidsrc.click/embed/movie/${id}`, (id, s, e) => `https://vidsrc.click/embed/tv/${id}/${s}/${e}`],
  ['vidsrc-co', 'VidSrc.co', 'VidSrc', (id) => `https://vidsrc.co/embed/movie/${id}`, (id, s, e) => `https://vidsrc.co/embed/tv/${id}/${s}/${e}`],
  ['vidsrc2-to', 'VidSrc2.to', 'VidSrc', (id) => `https://vidsrc2.to/embed/movie/${id}`, (id, s, e) => `https://vidsrc2.to/embed/tv/${id}/${s}/${e}`],
  ['vid-src-top', 'Vid-Src.top', 'VidSrc', (id) => `https://vid-src.top/embed/movie/${id}`, (id, s, e) => `https://vid-src.top/embed/tv/${id}/${s}/${e}`],

  // --- Classic & Community Embed Resolvers ---
  ['warezcdn-com', 'WarezCDN', 'WarezCDN', (id, imdb) => `https://embed.warezcdn.com/filme/${imdb || id}`, (id, s, e, imdb) => `https://embed.warezcdn.com/serie/${imdb || id}/${s}/${e}`, 'PT-BR / EN'],
  ['warezcdn-link', 'WarezCDN.link', 'WarezCDN', (id, imdb) => `https://embed.warezcdn.link/filme/${imdb || id}`, (id, s, e, imdb) => `https://embed.warezcdn.link/serie/${imdb || id}/${s}/${e}`],
  ['embed-lc', 'Embed.lc', 'EmbedLC', (id) => `https://embed.lc/embed/movie/${id}`, (id, s, e) => `https://embed.lc/embed/tv/${id}/${s}/${e}`],
  ['embed-filmu', 'FilmU Embed', 'FilmU', (id) => `https://embed.filmu.fun/media/tmdb-movie-${id}`, (id, s, e) => `https://embed.filmu.fun/media/tmdb-tv-${id}/${s}/${e}`],
  ['uembed-site', 'UEmbed', 'UEmbed', (id) => `https://uembed.site/?id=${id}`, (id, s, e) => `https://uembed.site/?id=${id}&season=${s}&episode=${e}`],
  ['letsembed-cc', 'LetsEmbed', 'LetsEmbed', (id) => `https://letsembed.cc/?id=${id}`, (id, s, e) => `https://letsembed.cc/?id=${id}&season=${s}&episode=${e}`],
  ['gomo-to', 'GoMo', 'GoMo', (id, imdb) => `https://gomo.to/movie/${imdb || id}`, (id, s, e, imdb) => `https://gomo.to/show/${imdb || id}/${s}-${e}`],
  ['dbgo-fun', 'DBGo', 'DBGo', (id, imdb) => `https://dbgo.fun/imdb.php?id=${imdb || id}`, (id, s, e, imdb) => `https://dbgo.fun/tv-imdb.php?id=${imdb || id}&s=${s}&e=${e}`],
  ['blackvid-space', 'BlackVid', 'BlackVid', (id) => `https://blackvid.space/embed?tmdb=${id}`, (id, s, e) => `https://blackvid.space/embed?tmdb=${id}&season=${s}&episode=${e}`],
  ['filmku-stream', 'FilmKu', 'FilmKu', (id) => `https://filmku.stream/embed/${id}`, (id, s, e) => `https://filmku.stream/embed/series?tmdb=${id}&sea=${s}&epi=${e}`],
  ['flicky-host', 'Flicky Host', 'Flicky', (id) => `https://flicky.host/embed/movie/?id=${id}`, (id, s, e) => `https://flicky.host/embed/tv/?id=${id}/${s}/${e}`],
  ['vidapi-xyz', 'VidAPI', 'VidAPI', (id) => `https://vidapi.xyz/embed/movie/${id}`, (id, s, e) => `https://vidapi.xyz/embed/tv/${id}&s=${s}&e=${e}`],
  ['embed-rip', 'Embed.rip', 'EmbedRip', (id) => `https://embed.rip/embed/movie/${id}`, (id, s, e) => `https://embed.rip/embed/tv/${id}/${s}/${e}`],
  ['rgshows-embed', 'RGShows', 'RGShows', (id) => `https://embed.rgshows.me/api/1/movie/?id=${id}`, (id, s, e) => `https://embed.rgshows.me/api/1/tv/?id=${id}&s=${s}&e=${e}`],
  ['anyembed-xyz', 'AnyEmbed', 'AnyEmbed', (id) => `https://anyembed.xyz/movie/${id}`, (id, s, e) => `https://anyembed.xyz/tv/${id}/${s}/${e}`],
  ['embedsoap-com', 'EmbedSoap', 'EmbedSoap', (id) => `https://embedsoap.com/embed/movie/?id=${id}`, (id, s, e) => `https://embedsoap.com/embed/tv/?id=${id}&s=${s}&e=${e}`],
  ['remotestream', 'RemoteStream', 'RemoteStream', (id) => `https://remotestre.am/e/?tmdb=${id}`, (id, s, e) => `https://remotestre.am/e/?tmdb=${id}&s=${s}&e=${e}`],
  ['curtstream-com', 'CurtStream', 'CurtStream', (id) => `https://curtstream.com/movies/tmdb/${id}`, (id, s, e) => `https://curtstream.com/series/tmdb/${id}/${s}/${e}`],
  ['getsuperembed', 'GetSuperEmbed', 'SuperEmbed', (id) => `https://getsuperembed.link/?video_id=${id}&tmdb=1`, (id, s, e) => `https://getsuperembed.link/?video_id=${id}&tmdb=1&s=${s}&e=${e}`],
  ['2embed-org', '2Embed.org', '2Embed', (id) => `https://2embed.org/embed/movie/${id}`, (id, s, e) => `https://2embed.org/embed/tv/${id}/${s}/${e}`],
  ['embed-2embed-org', '2Embed.org (Embed)', '2Embed', (id) => `https://embed.2embed.org/embed/movie/${id}`, (id, s, e) => `https://embed.2embed.org/embed/tv/${id}/${s}/${e}`],

  // --- Newer 2025–2026 Mirrors for Core Families ---
  ['vidbinge-dev', 'VidBinge.dev', 'VidBinge', (id) => `https://vidbinge.dev/embed/movie/${id}`, (id, s, e) => `https://vidbinge.dev/embed/tv/${id}/${s}/${e}`],
  ['vidbinge-to', 'VidBinge.to', 'VidBinge', (id) => `https://vidbinge.to/embed/movie/${id}`, (id, s, e) => `https://vidbinge.to/embed/tv/${id}/${s}/${e}`],
  ['vidfast-gg', 'VidFast.gg', 'VidFast', (id) => `https://vidfast.gg/movie/${id}`, (id, s, e) => `https://vidfast.gg/tv/${id}/${s}/${e}`],
  ['vidnest-io', 'VidNest.io', 'VidNest', (id) => `https://vidnest.io/movie/${id}`, (id, s, e) => `https://vidnest.io/tv/${id}/${s}/${e}`],
  ['vidzee-pro', 'VidZee.pro', 'VidZee', (id) => `https://vidzee.pro/movie/${id}`, (id, s, e) => `https://vidzee.pro/tv/${id}/${s}/${e}`],
  ['cinemaos-live', 'CinemaOS.live', 'CinemaOS', (id) => `https://cinemaos.live/embed/movie/${id}`, (id, s, e) => `https://cinemaos.live/embed/tv/${id}/${s}/${e}`],
  ['mapple-tv', 'Mapple.tv', 'Mapple', (id) => `https://mapple.tv/embed/movie/${id}`, (id, s, e) => `https://mapple.tv/embed/tv/${id}/${s}/${e}`],
  ['rivestream-live', 'RiveStream.live', 'RiveStream', (id) => `https://rivestream.live/embed?type=movie&id=${id}`, (id, s, e) => `https://rivestream.live/embed?type=tv&id=${id}&season=${s}&episode=${e}`],
  ['rivestream-org', 'RiveStream.org', 'RiveStream', (id) => `https://rivestream.org/embed?type=movie&id=${id}`, (id, s, e) => `https://rivestream.org/embed?type=tv&id=${id}&season=${s}&episode=${e}`],
  ['vidrock-org', 'VidRock.org', 'VidRock', (id) => `https://vidrock.org/movie/${id}`, (id, s, e) => `https://vidrock.org/tv/${id}/${s}/${e}`],
  ['vixsrc-ru', 'VixSrc.ru', 'VixSrc', (id) => `https://vixsrc.ru/movie/${id}`, (id, s, e) => `https://vixsrc.ru/tv/${id}/${s}/${e}`],
];

export const ADDITIONAL_MOVIE_SERVERS: BrowserMovieServer[] = RAW_ADDITIONAL.map(
  ([id, name, family, movie, tv, note]) => ({ id, name, family, movie, tv, note })
);
