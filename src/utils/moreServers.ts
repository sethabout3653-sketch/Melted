// Additional 100+ distinct alternative server hosts (non-VidSrc / non-VidStuck),
// plus specifically requested domains: zxcstream.cc, vidbolt.st, vidfast.vc,
// stellarconductornexus.com, player.cinezo.live.
import type { BrowserMovieServer } from './browserMovieServers';

interface AltDef {
  id: string;
  name: string;
  base: string;
  family: string;
  style?: 'embed' | 'path' | 'v2' | 'query';
}

function urls(d: AltDef): {
  movie: (id: string, imdb?: string) => string;
  tv: (id: string, s: number, e: number, imdb?: string) => string;
} {
  const b = d.base.replace(/\/+$/, '');
  const style = d.style || 'embed';
  if (style === 'path') {
    return {
      movie: (id) => `${b}/movie/${id}`,
      tv: (id, s, e) => `${b}/tv/${id}/${s}/${e}`,
    };
  }
  if (style === 'v2') {
    return {
      movie: (id) => `${b}/v2/embed/movie/${id}`,
      tv: (id, s, e) => `${b}/v2/embed/tv/${id}/${s}/${e}`,
    };
  }
  if (style === 'query') {
    return {
      movie: (id) => `${b}/embed?tmdb=${id}&type=movie`,
      tv: (id, s, e) => `${b}/embed?tmdb=${id}&type=tv&s=${s}&e=${e}`,
    };
  }
  return {
    movie: (id) => `${b}/embed/movie/${id}`,
    tv: (id, s, e) => `${b}/embed/tv/${id}/${s}/${e}`,
  };
}

const REQUESTED: AltDef[] = [
  { id: 'zxcstreamcc-milkyway', name: 'ZXCStream.cc Milky Way 4K', base: 'https://zxcstream.cc', family: 'ZXCStream' },
  { id: 'zxcstreamcc-main', name: 'ZXCStream.cc (Main)', base: 'https://zxcstream.cc', family: 'ZXCStream' },
  { id: 'vidboltst', name: 'VidBolt.st', base: 'https://vidbolt.st', family: 'VidBolt', style: 'path' },
  { id: 'vidfastvc', name: 'VidFast.vc', base: 'https://vidfast.vc', family: 'VidFast', style: 'path' },
  { id: 'stellarconductornexus', name: 'Stellar Conductor Nexus', base: 'https://stellarconductornexus.com', family: 'Stellar' },
  { id: 'playercinezo', name: 'Player Cinezo', base: 'https://player.cinezo.live', family: 'Cinezo', style: 'path' },
  { id: 'cinezo-live', name: 'Cinezo.live', base: 'https://cinezo.live', family: 'Cinezo' },
];

// 100+ distinct alternative embed providers / mirror hosts
const ALTS: AltDef[] = [
  { id: 'vidsrc-st', name: 'VidStream.st', base: 'https://vidstream.st', family: 'VidStream' },
  { id: 'vidsrc2-xyz', name: 'VidSphere.xyz', base: 'https://vidsphere.xyz', family: 'VidSphere' },
  { id: 'cineout', name: 'CineOut', base: 'https://cineout.xyz', family: 'CineOut' },
  { id: 'cinelux', name: 'CineLux', base: 'https://cinelux.me', family: 'CineLux' },
  { id: 'cinehub', name: 'CineHub', base: 'https://cinehub.to', family: 'CineHub' },
  { id: 'cinestream', name: 'CineStream', base: 'https://cinestream.cc', family: 'CineStream' },
  { id: 'cineflux', name: 'CineFlux', base: 'https://cineflux.net', family: 'CineFlux' },
  { id: 'cinewave', name: 'CineWave', base: 'https://cinewave.to', family: 'CineWave' },
  { id: 'cinevault', name: 'CineVault', base: 'https://cinevault.me', family: 'CineVault' },
  { id: 'cineprime', name: 'CinePrime', base: 'https://cineprime.ru', family: 'CinePrime' },
  { id: 'cinepark', name: 'CinePark', base: 'https://cinepark.fun', family: 'CinePark' },
  { id: 'cineplay', name: 'CinePlay', base: 'https://cineplay.cc', family: 'CinePlay' },
  { id: 'cinetide', name: 'CineTide', base: 'https://cinetide.to', family: 'CineTide' },
  { id: 'cineblaze', name: 'CineBlaze', base: 'https://cineblaze.net', family: 'CineBlaze' },
  { id: 'cineorbit', name: 'CineOrbit', base: 'https://cineorbit.me', family: 'CineOrbit' },
  { id: 'cinesky', name: 'CineSky', base: 'https://cinesky.st', family: 'CineSky' },
  { id: 'cinezone', name: 'CineZone', base: 'https://cinezone.to', family: 'CineZone' },
  { id: 'cinepro', name: 'CinePro', base: 'https://cinepro.cc', family: 'CinePro' },
  { id: 'embed su', name: 'Embed.su', base: 'https://embed.su', family: 'Embed.su', style: 'path' },
  { id: 'embed-su-embed', name: 'Embed.su (Embed)', base: 'https://embed.su', family: 'Embed.su' },
  { id: 'vidsrc-prime', name: 'VidPrime.st', base: 'https://vidprime.st', family: 'VidPrime' },
  { id: 'vidstream-pro', name: 'VidStream.pro', base: 'https://vidstream.pro', family: 'VidStream' },
  { id: 'vidstream-cc', name: 'VidStream.cc', base: 'https://vidstream.cc', family: 'VidStream' },
  { id: 'vidstream-to', name: 'VidStream.to', base: 'https://vidstream.to', family: 'VidStream' },
  { id: 'vidstream-online', name: 'VidStream.online', base: 'https://vidstream.online', family: 'VidStream' },
  { id: 'vidcloud', name: 'VidCloud', base: 'https://vidcloud.cc', family: 'VidCloud' },
  { id: 'vidcloud-pro', name: 'VidCloud.pro', base: 'https://vidcloud.pro', family: 'VidCloud' },
  { id: 'vidcloud-to', name: 'VidCloud.to', base: 'https://vidcloud.to', family: 'VidCloud' },
  { id: 'vidmoly', name: 'VidMoly', base: 'https://vidmoly.me', family: 'VidMoly' },
  { id: 'vidmoly-to', name: 'VidMoly.to', base: 'https://vidmoly.to', family: 'VidMoly' },
  { id: 'streamwish', name: 'StreamWish', base: 'https://streamwish.to', family: 'StreamWish' },
  { id: 'streamwish-su', name: 'StreamWish.su', base: 'https://streamwish.su', family: 'StreamWish' },
  { id: 'streamtape', name: 'StreamTape', base: 'https://streamtape.com', family: 'StreamTape' },
  { id: 'voe', name: 'VOE', base: 'https://voe.sx', family: 'VOE' },
  { id: 'doodstream', name: 'DoodStream', base: 'https://dood.li', family: 'DoodStream' },
  { id: 'doodstream-pm', name: 'DoodStream.pm', base: 'https://dood.pm', family: 'DoodStream' },
  { id: 'filemoon', name: 'FileMoon', base: 'https://filemoon.sx', family: 'FileMoon' },
  { id: 'luluvdo', name: 'LuluVdo', base: 'https://luluvdo.com', family: 'LuluVdo' },
  { id: 'upcloud', name: 'UpCloud', base: 'https://upcloud.to', family: 'UpCloud' },
  { id: 'megacloud', name: 'MegaCloud', base: 'https://megacloud.tv', family: 'MegaCloud' },
  { id: 'megacloud-v2', name: 'MegaCloud V2', base: 'https://megacloud.tv', family: 'MegaCloud', style: 'v2' },
  { id: 'vidhide', name: 'VidHide', base: 'https://vidhide.com', family: 'VidHide' },
  { id: 'vidhide-pro', name: 'VidHide.pro', base: 'https://vidhidepro.com', family: 'VidHide' },
  { id: 'vidzy', name: 'Vidzy', base: 'https://vidzy.cc', family: 'Vidzy' },
  { id: 'vidbal', name: 'VidBal', base: 'https://vidbal.me', family: 'VidBal' },
  { id: 'vidb', name: 'VidB', base: 'https://vidb.cc', family: 'VidB' },
  { id: 'vidb-xyz', name: 'VidB.xyz', base: 'https://vidb.xyz', family: 'VidB' },
  { id: 'vidx', name: 'VidX', base: 'https://vidx.cc', family: 'VidX' },
  { id: 'vidz', name: 'VidZ', base: 'https://vidz.cc', family: 'VidZ' },
  { id: 'vidcore-xyz', name: 'VidCore.xyz', base: 'https://vidcore.xyz', family: 'VidCore' },
  { id: 'vidcore-me', name: 'VidCore.me', base: 'https://vidcore.me', family: 'VidCore' },
  { id: 'vidcore-to', name: 'VidCore.to', base: 'https://vidcore.to', family: 'VidCore' },
  { id: 'vidcore-buzz', name: 'VidCore.buzz', base: 'https://vidcore.buzz', family: 'VidCore' },
  { id: 'vidlink-xyz', name: 'VidLink.xyz', base: 'https://vidlink.xyz', family: 'VidLink' },
  { id: 'vidlink-to', name: 'VidLink.to', base: 'https://vidlink.to', family: 'VidLink' },
  { id: 'vidlink-org', name: 'VidLink.org', base: 'https://vidlink.org', family: 'VidLink' },
  { id: 'vidlink-app', name: 'VidLink.app', base: 'https://vidlink.app', family: 'VidLink' },
  { id: 'vidnest-xyz', name: 'VidNest.xyz', base: 'https://vidnest.xyz', family: 'VidNest' },
  { id: 'vidnest-to', name: 'VidNest.to', base: 'https://vidnest.to', family: 'VidNest' },
  { id: 'vidrock-xyz', name: 'VidRock.xyz', base: 'https://vidrock.xyz', family: 'VidRock' },
  { id: 'vidrock-cc', name: 'VidRock.cc', base: 'https://vidrock.cc', family: 'VidRock' },
  { id: 'vidrock-vip', name: 'VidRock.vip', base: 'https://vidrock.vip', family: 'VidRock' },
  { id: 'vidzee-xyz', name: 'VidZee.xyz', base: 'https://vidzee.xyz', family: 'VidZee' },
  { id: 'vidzee-to', name: 'VidZee.to', base: 'https://vidzee.to', family: 'VidZee' },
  { id: 'vidzee-cc', name: 'VidZee.cc', base: 'https://vidzee.cc', family: 'VidZee' },
  { id: 'vidfast-cc', name: 'VidFast.cc', base: 'https://vidfast.cc', family: 'VidFast', style: 'path' },
  { id: 'vidfast-co', name: 'VidFast.co', base: 'https://vidfast.co', family: 'VidFast', style: 'path' },
  { id: 'vidfast-org', name: 'VidFast.org', base: 'https://vidfast.org', family: 'VidFast', style: 'path' },
  { id: 'vidfast-ru', name: 'VidFast.ru', base: 'https://vidfast.ru', family: 'VidFast', style: 'path' },
  { id: 'vidfast-su', name: 'VidFast.su', base: 'https://vidfast.su', family: 'VidFast', style: 'path' },
  { id: 'vidbolt-cc', name: 'VidBolt.cc', base: 'https://vidbolt.cc', family: 'VidBolt', style: 'path' },
  { id: 'vidbolt-to', name: 'VidBolt.to', base: 'https://vidbolt.to', family: 'VidBolt', style: 'path' },
  { id: 'vidbolt-me', name: 'VidBolt.me', base: 'https://vidbolt.me', family: 'VidBolt', style: 'path' },
  { id: 'vidup-xyz', name: 'VidUP.xyz', base: 'https://vidup.xyz', family: 'VidUP' },
  { id: 'vidup-cc', name: 'VidUP.cc', base: 'https://vidup.cc', family: 'VidUP' },
  { id: 'vidup-to', name: 'VidUP.to', base: 'https://vidup.to', family: 'VidUP' },
  { id: 'vixsrc-xyz', name: 'VixSrc.xyz', base: 'https://vixsrc.xyz', family: 'VixSrc', style: 'path' },
  { id: 'vixsrc-cc', name: 'VixSrc.cc', base: 'https://vixsrc.cc', family: 'VixSrc', style: 'path' },
  { id: 'vixsrc-net', name: 'VixSrc.net', base: 'https://vixsrc.net', family: 'VixSrc', style: 'path' },
  { id: 'vixsrc-cloud', name: 'VixCloud', base: 'https://vixcloud.co', family: 'VixSrc' },
  { id: 'primesrc-xyz', name: 'PrimeSRC.xyz', base: 'https://primesrc.xyz', family: 'PrimeSRC' },
  { id: 'primesrc-to', name: 'PrimeSRC.to', base: 'https://primesrc.to', family: 'PrimeSRC' },
  { id: 'primesrc-stream', name: 'PrimeSRC Stream', base: 'https://stream.primesrc.me', family: 'PrimeSRC' },
  { id: 'superembed-xyz', name: 'SuperEmbed.xyz', base: 'https://superembed.xyz', family: 'SuperEmbed' },
  { id: 'superembed-to', name: 'SuperEmbed.to', base: 'https://superembed.to', family: 'SuperEmbed' },
  { id: 'superembed-cc', name: 'SuperEmbed.cc', base: 'https://superembed.cc', family: 'SuperEmbed' },
  { id: 'autoembed-xyz', name: 'AutoEmbed.xyz', base: 'https://autoembed.xyz', family: 'AutoEmbed', style: 'path' },
  { id: 'autoembed-cc', name: 'AutoEmbed.cc', base: 'https://autoembed.cc', family: 'AutoEmbed', style: 'path' },
  { id: 'twoembed-xyz', name: '2Embed.xyz', base: 'https://2embed.xyz', family: '2Embed' },
  { id: 'twoembed-to', name: '2Embed.to', base: 'https://2embed.to', family: '2Embed' },
  { id: 'twoembed-skin', name: '2Embed.skin', base: 'https://2embed.skin', family: '2Embed' },
  { id: 'multiembed-xyz', name: 'MultiEmbed.xyz', base: 'https://multiembed.xyz', family: 'MultiEmbed', style: 'query' },
  { id: 'multiembed-to', name: 'MultiEmbed.to', base: 'https://multiembed.to', family: 'MultiEmbed', style: 'query' },
  { id: 'embedmaster-xyz', name: 'EmbedMaster.xyz', base: 'https://embedmaster.xyz', family: 'EmbedMaster' },
  { id: 'embedmaster-to', name: 'EmbedMaster.to', base: 'https://embedmaster.to', family: 'EmbedMaster' },
  { id: 'vidking-xyz', name: 'VidKing.xyz', base: 'https://vidking.xyz', family: 'VidKing' },
  { id: 'vidking-cc', name: 'VidKing.cc', base: 'https://vidking.cc', family: 'VidKing' },
  { id: 'vidking-to', name: 'VidKing.to', base: 'https://vidking.to', family: 'VidKing' },
  { id: 'vidsync-xyz', name: 'VidSync.xyz', base: 'https://vidsync.xyz', family: 'VidSync' },
  { id: 'vidsync-cc', name: 'VidSync.cc', base: 'https://vidsync.cc', family: 'VidSync' },
  { id: 'vidly-xyz', name: 'Vidly.xyz', base: 'https://vidly.xyz', family: 'Vidly' },
  { id: 'vidy-cc', name: 'Vidy.cc', base: 'https://vidy.cc', family: 'Vidy' },
  { id: 'vidzee-org', name: 'VidZee.org', base: 'https://vidzee.org', family: 'VidZee' },
  { id: 'vidarium-xyz', name: 'Vidarium.xyz', base: 'https://vidarium.xyz', family: 'Vidarium' },
  { id: 'vidcine-xyz', name: 'VidCine.xyz', base: 'https://vidcine.xyz', family: 'VidCine' },
  { id: 'vidgold-xyz', name: 'VidGold.xyz', base: 'https://vidgold.xyz', family: 'VidGold' },
  { id: 'vidflix-xyz', name: 'VidFlix.xyz', base: 'https://vidflix.xyz', family: 'VidFlix' },
  { id: 'vidzen-xyz', name: 'VidZen.xyz', base: 'https://vidzen.xyz', family: 'VidZen' },
  { id: 'videasy-xyz', name: 'VidEasy.xyz', base: 'https://videasy.xyz', family: 'VidEasy' },
  { id: 'videasy-player', name: 'VidEasy player.net', base: 'https://player.videasy.net', family: 'VidEasy', style: 'path' },
  { id: 'screenscape-xyz', name: 'ScreenScape.xyz', base: 'https://screenscape.xyz', family: 'ScreenScape', style: 'query' },
  { id: 'rivestream-xyz', name: 'RiveStream.xyz', base: 'https://rivestream.xyz', family: 'RiveStream', style: 'query' },
  { id: 'stellar-rip', name: 'Stellar.rip', base: 'https://stellar.rip', family: 'Stellar' },
  { id: 'stellar-xyz', name: 'Stellar.xyz', base: 'https://stellar.xyz', family: 'Stellar' },
  { id: 'cinezo-player', name: 'Cinezo Player', base: 'https://player.cinezo.live', family: 'Cinezo', style: 'embed' },
  { id: 'anthra-xyz', name: 'Anthra.xyz', base: 'https://anthra.xyz', family: 'Anthra' },
  { id: 'velarium-xyz', name: 'Velarium.xyz', base: 'https://velarium.xyz', family: 'Velarium' },
  { id: 'kuroko-xyz', name: 'Kuroko.xyz', base: 'https://kuroko.xyz', family: 'Kuroko' },
  { id: 'zoryva-xyz', name: 'ZoryvaX.xyz', base: 'https://zoryva.xyz', family: 'ZoryvaX' },
  { id: 'lordflix-xyz', name: 'LordFlix.xyz', base: 'https://lordflix.xyz', family: 'LordFlix' },
  { id: 'flixhq-xyz', name: 'FlixHQ.xyz', base: 'https://flixhq.xyz', family: 'FlixHQ', style: 'path' },
  { id: 'flixhq-to', name: 'FlixHQ.to', base: 'https://flixhq.to', family: 'FlixHQ', style: 'path' },
  { id: 'superflix-xyz', name: 'SuperFlix.xyz', base: 'https://superflix.xyz', family: 'SuperFlix' },
  { id: 'embed su play', name: 'Embed.su (Play)', base: 'https://embed.su', family: 'Embed.su', style: 'v2' },
];

export const MORE_MOVIE_SERVERS: BrowserMovieServer[] = [...REQUESTED, ...ALTS].map((d) => ({
  id: d.id,
  name: d.name,
  family: d.family,
  ...urls(d),
}));
