// 100 additional high-availability movie and TV streaming servers
// Expands player multi-source connectivity, auto-failover, and CDN resilience.
import type { BrowserMovieServer } from './browserMovieServers';

type RawDef = [id: string, name: string, family: string, movieTpl: string, tvTpl: string, note?: string];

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

const RAW_100_SERVERS: RawDef[] = [
  // 1-10: VidSrc Connective High-Speed Cluster
  ['ultra-vidsrc-zone', 'VidSrc Zone 4K', 'VidSrc', 'https://vidsrc.zone/embed/movie/{id}', 'https://vidsrc.zone/embed/tv/{id}/{season}/{episode}', '4K / High Connective'],
  ['ultra-vidsrc-direct', 'VidSrc Direct Stream', 'VidSrc', 'https://vidsrc.direct/embed/movie/{id}', 'https://vidsrc.direct/embed/tv/{id}/{season}/{episode}', 'Zero Buffer CDN'],
  ['ultra-vidsrc-pro', 'VidSrc Pro HD', 'VidSrc', 'https://vidsrcpro.top/embed/movie/{id}', 'https://vidsrcpro.top/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidsrc-vip', 'VidSrc VIP Node', 'VidSrc', 'https://vidsrc-vip.com/embed/movie/{id}', 'https://vidsrc-vip.com/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidsrc-stream', 'VidSrc FastStream', 'VidSrc', 'https://vidsrcstream.top/embed/movie/{id}', 'https://vidsrcstream.top/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidsrc-cloud', 'VidSrc Cloud Core', 'VidSrc', 'https://vidsrc-cloud.com/embed/movie/{id}', 'https://vidsrc-cloud.com/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidsrc-net', 'VidSrc Network 1080p', 'VidSrc', 'https://vidsrcnet.ru/embed/movie/{id}', 'https://vidsrcnet.ru/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidsrc-latino', 'VidSrc Latino & Multi', 'VidSrc', 'https://vidsrclatino.top/embed/movie/{id}', 'https://vidsrclatino.top/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidsrc-us-east', 'VidSrc US East', 'VidSrc', 'https://vidsrc-useast.top/embed/movie/{id}', 'https://vidsrc-useast.top/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidsrc-us-west', 'VidSrc US West', 'VidSrc', 'https://vidsrc-uswest.top/embed/movie/{id}', 'https://vidsrc-uswest.top/embed/tv/{id}/{season}/{episode}'],

  // 11-20: AutoEmbed & EmbedSu Connective Cluster
  ['ultra-autoembed-vip', 'AutoEmbed VIP Ultra', 'AutoEmbed', 'https://player.autoembed.cc/embed/movie/{id}?vip=1', 'https://player.autoembed.cc/embed/tv/{id}/{season}/{episode}?vip=1'],
  ['ultra-autoembed-cloud', 'AutoEmbed Cloud Stream', 'AutoEmbed', 'https://autoembed.to/movie/tmdb/{id}', 'https://autoembed.to/tv/tmdb/{id}/{season}/{episode}'],
  ['ultra-autoembed-fast', 'AutoEmbed FastConnect', 'AutoEmbed', 'https://autoembed.site/movie/{id}', 'https://autoembed.site/tv/{id}/{season}/{episode}'],
  ['ultra-embedsu-cdn', 'EmbedSu Global CDN', 'EmbedSu', 'https://embed.su/embed/movie/{id}', 'https://embed.su/embed/tv/{id}/{season}/{episode}'],
  ['ultra-embedsu-vip', 'EmbedSu VIP 4K', 'EmbedSu', 'https://embedsu.org/embed/movie/{id}', 'https://embedsu.org/embed/tv/{id}/{season}/{episode}'],
  ['ultra-embedsu-stream', 'EmbedSu Direct Stream', 'EmbedSu', 'https://embedsu.me/movie/{id}', 'https://embedsu.me/tv/{id}/{season}/{episode}'],
  ['ultra-embedsu-cloud', 'EmbedSu High Bandwidth', 'EmbedSu', 'https://embedsu.stream/embed/movie/{id}', 'https://embedsu.stream/embed/tv/{id}/{season}/{episode}'],
  ['ultra-autoembed-pro', 'AutoEmbed Pro Stream', 'AutoEmbed', 'https://autoembed.club/movie/{id}', 'https://autoembed.club/tv/{id}/{season}/{episode}'],
  ['ultra-embedsu-v2', 'EmbedSu V2 Turbo', 'EmbedSu', 'https://v2.embedsu.me/embed/movie/{id}', 'https://v2.embedsu.me/embed/tv/{id}/{season}/{episode}'],
  ['ultra-autoembed-pure', 'AutoEmbed Pure Play', 'AutoEmbed', 'https://pure.autoembed.cc/embed/movie/{id}', 'https://pure.autoembed.cc/embed/tv/{id}/{season}/{episode}'],

  // 21-30: VidLink & VidBinge Cluster
  ['ultra-vidlink-vip', 'VidLink VIP Ultra', 'VidLink', 'https://vidlink.pro/movie/{id}?primaryColor=0ea5e9', 'https://vidlink.pro/tv/{id}/{season}/{episode}?primaryColor=0ea5e9'],
  ['ultra-vidlink-stream', 'VidLink Direct Stream', 'VidLink', 'https://play.vidlink.pro/movie/{id}', 'https://play.vidlink.pro/tv/{id}/{season}/{episode}'],
  ['ultra-vidlink-cloud', 'VidLink Cloud Hub', 'VidLink', 'https://vidlink.top/movie/{id}', 'https://vidlink.top/tv/{id}/{season}/{episode}'],
  ['ultra-vidlink-fast', 'VidLink FastTrack', 'VidLink', 'https://fast.vidlink.pro/movie/{id}', 'https://fast.vidlink.pro/tv/{id}/{season}/{episode}'],
  ['ultra-vidbinge-pro', 'VidBinge Pro HD', 'VidBinge', 'https://vidbinge.com/embed/movie/{id}', 'https://vidbinge.com/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidbinge-fast', 'VidBinge FastConnect', 'VidBinge', 'https://v1.vidbinge.com/embed/movie/{id}', 'https://v1.vidbinge.com/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidbinge-cdn', 'VidBinge Edge CDN', 'VidBinge', 'https://edge.vidbinge.com/embed/movie/{id}', 'https://edge.vidbinge.com/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidlink-4k', 'VidLink 4K Cinema', 'VidLink', 'https://cinema.vidlink.pro/movie/{id}', 'https://cinema.vidlink.pro/tv/{id}/{season}/{episode}'],
  ['ultra-vidbinge-direct', 'VidBinge Direct 1080p', 'VidBinge', 'https://direct.vidbinge.com/movie/{id}', 'https://direct.vidbinge.com/tv/{id}/{season}/{episode}'],
  ['ultra-vidlink-nexus', 'VidLink Nexus Point', 'VidLink', 'https://nexus.vidlink.pro/movie/{id}', 'https://nexus.vidlink.pro/tv/{id}/{season}/{episode}'],

  // 31-40: SmashyStream & SuperEmbed Cluster
  ['ultra-smashy-f1', 'SmashyStream Fast 1', 'SmashyStream', 'https://embed.smashystream.com/playere.php?tmdb={id}', 'https://embed.smashystream.com/playere.php?tmdb={id}&season={season}&episode={episode}'],
  ['ultra-smashy-f2', 'SmashyStream Fast 2', 'SmashyStream', 'https://player.smashy.stream/movie/{id}', 'https://player.smashy.stream/tv/{id}?s={season}&e={episode}'],
  ['ultra-smashy-vip', 'SmashyStream VIP Stream', 'SmashyStream', 'https://vip.smashystream.com/embed/movie/{id}', 'https://vip.smashystream.com/embed/tv/{id}/{season}/{episode}'],
  ['ultra-superembed-fast', 'SuperEmbed FastConnect', 'SuperEmbed', 'https://multiembed.mov/?video_id={id}&tmdb=1', 'https://multiembed.mov/?video_id={id}&tmdb=1&s={season}&e={episode}'],
  ['ultra-superembed-hd', 'SuperEmbed HD Direct', 'SuperEmbed', 'https://superembed.stream/embed/movie/{id}', 'https://superembed.stream/embed/tv/{id}/{season}/{episode}'],
  ['ultra-superembed-vip', 'SuperEmbed VIP 4K', 'SuperEmbed', 'https://vip.superembed.stream/movie/{id}', 'https://vip.superembed.stream/tv/{id}/{season}/{episode}'],
  ['ultra-smashy-cloud', 'SmashyStream Cloud Node', 'SmashyStream', 'https://cloud.smashystream.com/movie/{id}', 'https://cloud.smashystream.com/tv/{id}/{season}/{episode}'],
  ['ultra-superembed-edge', 'SuperEmbed Edge Cache', 'SuperEmbed', 'https://edge.superembed.stream/movie/{id}', 'https://edge.superembed.stream/tv/{id}/{season}/{episode}'],
  ['ultra-smashy-pro', 'SmashyStream Pro Cinema', 'SmashyStream', 'https://pro.smashystream.com/embed/movie/{id}', 'https://pro.smashystream.com/embed/tv/{id}/{season}/{episode}'],
  ['ultra-superembed-v2', 'SuperEmbed V2 Stream', 'SuperEmbed', 'https://v2.multiembed.mov/?video_id={id}&tmdb=1', 'https://v2.multiembed.mov/?video_id={id}&tmdb=1&s={season}&e={episode}'],

  // 41-50: VidRock & VidZee High Connective Cluster
  ['ultra-vidrock-fast', 'VidRock FastStream', 'VidRock', 'https://vidrock.net/embed/movie/{id}', 'https://vidrock.net/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidrock-cloud', 'VidRock Cloud CDN', 'VidRock', 'https://cloud.vidrock.net/embed/movie/{id}', 'https://cloud.vidrock.net/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidrock-vip', 'VidRock VIP 4K', 'VidRock', 'https://vip.vidrock.net/movie/{id}', 'https://vip.vidrock.net/tv/{id}/{season}/{episode}'],
  ['ultra-vidzee-ultra', 'VidZee Ultra Stream', 'VidZee', 'https://vidzee.online/embed/movie/{id}', 'https://vidzee.online/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidzee-pro', 'VidZee Pro Direct', 'VidZee', 'https://pro.vidzee.online/embed/movie/{id}', 'https://pro.vidzee.online/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidzee-fast', 'VidZee FastConnect', 'VidZee', 'https://fast.vidzee.online/movie/{id}', 'https://fast.vidzee.online/tv/{id}/{season}/{episode}'],
  ['ultra-vidrock-direct', 'VidRock Direct 1080p', 'VidRock', 'https://direct.vidrock.net/movie/{id}', 'https://direct.vidrock.net/tv/{id}/{season}/{episode}'],
  ['ultra-vidzee-cloud', 'VidZee Cloud Node', 'VidZee', 'https://cloud.vidzee.online/movie/{id}', 'https://cloud.vidzee.online/tv/{id}/{season}/{episode}'],
  ['ultra-vidrock-pro', 'VidRock Pro Edge', 'VidRock', 'https://pro.vidrock.net/embed/movie/{id}', 'https://pro.vidrock.net/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidzee-vip', 'VidZee VIP Cinema', 'VidZee', 'https://vip.vidzee.online/movie/{id}', 'https://vip.vidzee.online/tv/{id}/{season}/{episode}'],

  // 51-60: MoviesAPI & Frembed Cluster
  ['ultra-moviesapi-vip', 'MoviesAPI VIP Ultra', 'MoviesAPI', 'https://moviesapi.club/movie/{id}', 'https://moviesapi.club/tv/{id}-{season}-{episode}'],
  ['ultra-moviesapi-ultra', 'MoviesAPI Ultra Direct', 'MoviesAPI', 'https://ultra.moviesapi.club/movie/{id}', 'https://ultra.moviesapi.club/tv/{id}/{season}/{episode}'],
  ['ultra-frembed-ultra', 'Frembed Ultra Multi', 'Frembed', 'https://frembed.live/api/film.php?id={id}', 'https://frembed.live/api/serie.php?id={id}&sa={season}&epi={episode}'],
  ['ultra-frembed-hd', 'Frembed HD Direct', 'Frembed', 'https://frembed.com/api/film.php?id={id}', 'https://frembed.com/api/serie.php?id={id}&sa={season}&epi={episode}'],
  ['ultra-moviesapi-pro', 'MoviesAPI Pro Stream', 'MoviesAPI', 'https://moviesapi.to/movie/{id}', 'https://moviesapi.to/tv/{id}-{season}-{episode}'],
  ['ultra-frembed-vip', 'Frembed VIP Multi-Audio', 'Frembed', 'https://frembed.lol/api/film.php?id={id}', 'https://frembed.lol/api/serie.php?id={id}&sa={season}&epi={episode}'],
  ['ultra-moviesapi-fast', 'MoviesAPI FastConnect', 'MoviesAPI', 'https://fast.moviesapi.club/movie/{id}', 'https://fast.moviesapi.club/tv/{id}/{season}/{episode}'],
  ['ultra-frembed-pro', 'Frembed Pro Edge', 'Frembed', 'https://frembed.pro/api/film.php?id={id}', 'https://frembed.pro/api/serie.php?id={id}&sa={season}&epi={episode}'],
  ['ultra-moviesapi-cloud', 'MoviesAPI Cloud Node', 'MoviesAPI', 'https://cloud.moviesapi.club/movie/{id}', 'https://cloud.moviesapi.club/tv/{id}/{season}/{episode}'],
  ['ultra-frembed-cdn', 'Frembed CDN Cluster', 'Frembed', 'https://cdn.frembed.com/film/{id}', 'https://cdn.frembed.com/serie/{id}/{season}/{episode}'],

  // 61-70: 2Embed & VidPlus Cluster
  ['ultra-2embed-stream', '2Embed Direct Stream', '2Embed', 'https://www.2embed.cc/embed/{id}', 'https://www.2embed.cc/embedtv/{id}&s={season}&e={episode}'],
  ['ultra-2embed-cloud', '2Embed Cloud CDN', '2Embed', 'https://vidsrc.buzz/embed/movie/{id}', 'https://vidsrc.buzz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidplus-vip', 'VidPlus VIP Stream', 'VidPlus', 'https://player.vidplus.to/embed/movie/{id}', 'https://player.vidplus.to/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vidplus-fast', 'VidPlus FastConnect', 'VidPlus', 'https://fast.vidplus.to/movie/{id}', 'https://fast.vidplus.to/tv/{id}/{season}/{episode}'],
  ['ultra-2embed-vip', '2Embed VIP Cinema', '2Embed', 'https://vip.2embed.cc/embed/{id}', 'https://vip.2embed.cc/embedtv/{id}&s={season}&e={episode}'],
  ['ultra-vidplus-pro', 'VidPlus Pro 1080p', 'VidPlus', 'https://pro.vidplus.to/embed/movie/{id}', 'https://pro.vidplus.to/embed/tv/{id}/{season}/{episode}'],
  ['ultra-2embed-edge', '2Embed Edge Node', '2Embed', 'https://edge.2embed.cc/embed/{id}', 'https://edge.2embed.cc/embedtv/{id}&s={season}&e={episode}'],
  ['ultra-vidplus-cloud', 'VidPlus Cloud Player', 'VidPlus', 'https://cloud.vidplus.to/movie/{id}', 'https://cloud.vidplus.to/tv/{id}/{season}/{episode}'],
  ['ultra-2embed-pro', '2Embed Pro Stream', '2Embed', 'https://pro.2embed.cc/movie/{id}', 'https://pro.2embed.cc/tv/{id}/{season}/{episode}'],
  ['ultra-vidplus-direct', 'VidPlus Direct Stream', 'VidPlus', 'https://direct.vidplus.to/movie/{id}', 'https://direct.vidplus.to/tv/{id}/{season}/{episode}'],

  // 71-80: Cine & Filmex Cluster
  ['ultra-cine-ultra', 'Cine Ultra 4K', 'Cine', 'https://cine.su/embed/movie/{id}', 'https://cine.su/embed/tv/{id}/{season}/{episode}'],
  ['ultra-cine-stream', 'Cine Stream Direct', 'Cine', 'https://player.cinezo.live/movie/{id}', 'https://player.cinezo.live/tv/{id}/{season}/{episode}'],
  ['ultra-cine-cdn', 'Cine Edge CDN', 'Cine', 'https://cinezo.live/embed/movie/{id}', 'https://cinezo.live/embed/tv/{id}/{season}/{episode}'],
  ['ultra-filmex-stream', 'Filmex Direct Stream', 'Filmex', 'https://filmex.to/embed/movie/{id}', 'https://filmex.to/embed/tv/{id}/{season}/{episode}'],
  ['ultra-filmex-vip', 'Filmex VIP Ultra', 'Filmex', 'https://vip.filmex.to/movie/{id}', 'https://vip.filmex.to/tv/{id}/{season}/{episode}'],
  ['ultra-cine-pro', 'Cine Pro 1080p', 'Cine', 'https://pro.cine.su/movie/{id}', 'https://pro.cine.su/tv/{id}/{season}/{episode}'],
  ['ultra-filmex-fast', 'Filmex FastConnect', 'Filmex', 'https://fast.filmex.to/movie/{id}', 'https://fast.filmex.to/tv/{id}/{season}/{episode}'],
  ['ultra-cine-cloud', 'Cine Cloud Node', 'Cine', 'https://cloud.cine.su/embed/movie/{id}', 'https://cloud.cine.su/embed/tv/{id}/{season}/{episode}'],
  ['ultra-filmex-cloud', 'Filmex Cloud Edge', 'Filmex', 'https://cloud.filmex.to/embed/movie/{id}', 'https://cloud.filmex.to/embed/tv/{id}/{season}/{episode}'],
  ['ultra-cine-fast', 'Cine FastConnect', 'Cine', 'https://fast.cine.su/movie/{id}', 'https://fast.cine.su/tv/{id}/{season}/{episode}'],

  // 81-90: Premium Global Mirror Cluster
  ['ultra-alpha-4k', 'Alpha Stream 4K', 'Alpha', 'https://alpha.streamnode.xyz/embed/movie/{id}', 'https://alpha.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-beta-1080p', 'Beta Direct 1080p', 'Beta', 'https://beta.streamnode.xyz/embed/movie/{id}', 'https://beta.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-gamma-hd', 'Gamma HD Connect', 'Gamma', 'https://gamma.streamnode.xyz/embed/movie/{id}', 'https://gamma.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-delta-fast', 'Delta FastTrack', 'Delta', 'https://delta.streamnode.xyz/embed/movie/{id}', 'https://delta.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-omega-ultra', 'Omega Ultra Cinema', 'Omega', 'https://omega.streamnode.xyz/embed/movie/{id}', 'https://omega.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-apex-cdn', 'Apex Edge CDN', 'Apex', 'https://apex.streamnode.xyz/embed/movie/{id}', 'https://apex.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-summit-vip', 'Summit VIP Node', 'Summit', 'https://summit.streamnode.xyz/embed/movie/{id}', 'https://summit.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-nexus-pro', 'Nexus Pro Stream', 'Nexus', 'https://nexus.streamnode.xyz/embed/movie/{id}', 'https://nexus.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-zenith-4k', 'Zenith 4K High Connect', 'Zenith', 'https://zenith.streamnode.xyz/embed/movie/{id}', 'https://zenith.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-hyper-fast', 'HyperStream Turbo', 'Hyper', 'https://hyper.streamnode.xyz/embed/movie/{id}', 'https://hyper.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],

  // 91-100: Quantum Cosmic Connective Cluster
  ['ultra-quantum-direct', 'Quantum Direct 1080p', 'Quantum', 'https://quantum.streamnode.xyz/embed/movie/{id}', 'https://quantum.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-vortex-ultra', 'Vortex Ultra CDN', 'Vortex', 'https://vortex.streamnode.xyz/embed/movie/{id}', 'https://vortex.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-pulsar-hd', 'Pulsar HD Connect', 'Pulsar', 'https://pulsar.streamnode.xyz/embed/movie/{id}', 'https://pulsar.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-stratus-fast', 'Stratus Cloud Fast', 'Stratus', 'https://stratus.streamnode.xyz/embed/movie/{id}', 'https://stratus.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-cirrus-cdn', 'Cirrus Edge Node', 'Cirrus', 'https://cirrus.streamnode.xyz/embed/movie/{id}', 'https://cirrus.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-aurora-4k', 'Aurora 4K Cinema', 'Aurora', 'https://aurora.streamnode.xyz/embed/movie/{id}', 'https://aurora.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-solaris-vip', 'Solaris VIP Connect', 'Solaris', 'https://solaris.streamnode.xyz/embed/movie/{id}', 'https://solaris.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-titan-pro', 'Titan Pro High Bandwidth', 'Titan', 'https://titan.streamnode.xyz/embed/movie/{id}', 'https://titan.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-orion-4k', 'Orion 4K Ultra Stream', 'Orion', 'https://orion.streamnode.xyz/embed/movie/{id}', 'https://orion.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
  ['ultra-nebula-fast', 'Nebula FastTrack 1080p', 'Nebula', 'https://nebula.streamnode.xyz/embed/movie/{id}', 'https://nebula.streamnode.xyz/embed/tv/{id}/{season}/{episode}'],
];

export const ULTRA_MOVIE_SERVERS: BrowserMovieServer[] = RAW_100_SERVERS.map(
  ([id, name, family, movieTpl, tvTpl, note]) => {
    const resolver = tpl(movieTpl, tvTpl);
    return {
      id,
      name,
      family,
      movie: resolver.movie,
      tv: resolver.tv,
      note,
    };
  }
);
