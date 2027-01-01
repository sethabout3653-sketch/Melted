// 100+ additional high-availability embed servers discovered from active public
// catalogs (CineSrc, VidStuck, VidCore, 2Embed, BingeAPI, EmbedMaster, VidFast,
// VidLink, VixSrc, VidRock, VidZee, VidPrime, VidBolt, VidUp, VidNest, EmbedSu,
// SmashyStream, Frembed, VidPlus and more).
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

const RAW_100_MORE: RawDef[] = [
  // 1-15: CineSrc internal servers (live mirror list from cinesrc.st)
  ['plus-cinesrc-main', 'CineSrc Main', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}'],
  ['plus-cinesrc-nebula', 'CineSrc Nebula', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=nebula', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=nebula'],
  ['plus-cinesrc-thunder', 'CineSrc Thunder', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=thunder', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=thunder'],
  ['plus-cinesrc-erebus', 'CineSrc Erebus', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=erebus', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=erebus'],
  ['plus-cinesrc-light-4k', 'CineSrc Light 4K', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=light-4k', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=light-4k'],
  ['plus-cinesrc-ember', 'CineSrc Ember', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=ember', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=ember'],
  ['plus-cinesrc-comet', 'CineSrc Comet', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=comet', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=comet'],
  ['plus-cinesrc-nova', 'CineSrc Nova', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=nova', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=nova'],
  ['plus-cinesrc-vortex', 'CineSrc Vortex', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=vortex', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=vortex'],
  ['plus-cinesrc-zenith', 'CineSrc Zenith', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=zenith', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=zenith'],
  ['plus-cinesrc-fast', 'CineSrc Fast', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=fast', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=fast'],
  ['plus-cinesrc-ultra', 'CineSrc Ultra', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=ultra', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=ultra'],
  ['plus-cinesrc-core', 'CineSrc Core', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=core', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=core'],
  ['plus-cinesrc-light-1080p', 'CineSrc Light 1080p', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?server=light-1080p', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&server=light-1080p'],
  ['plus-cinesrc-auto', 'CineSrc Auto', 'CineSrc', 'https://cinesrc.st/embed/movie/{id}?autoplay=1', 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&autoplay=1'],

  // 16-28: VidStuck / ZXCStream / 0VidAds servers
  ['plus-vidstuck-main', 'VidStuck (vidstuck.st)', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidstuck-milkyway', 'VidStuck Milky Way', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/milkyway', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/milkyway'],
  ['plus-vidstuck-orion', 'VidStuck Orion', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/orion', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/orion'],
  ['plus-vidstuck-atlas', 'VidStuck Atlas', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/atlas', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/atlas'],
  ['plus-vidstuck-daedalus', 'VidStuck Daedalus', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/daedalus', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/daedalus'],
  ['plus-vidstuck-andromeda', 'VidStuck Andromeda', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/andromeda', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/andromeda'],
  ['plus-vidstuck-ursa', 'VidStuck Ursa', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/ursa', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/ursa'],
  ['plus-vidstuck-aquarius', 'VidStuck Aquarius', 'VidStuck', 'https://vidstuck.st/embed/movie/{id}/aquarius', 'https://vidstuck.st/embed/tv/{id}/{season}/{episode}/aquarius'],
  ['plus-vidstuck-cc', 'VidStuck.cc', 'VidStuck', 'https://vidstuck.cc/embed/movie/{id}', 'https://vidstuck.cc/embed/tv/{id}/{season}/{episode}'],
  ['plus-zxc-vidstuckcc-orion', 'ZXCStream Orion (VidStuck.cc)', 'VidStuck', 'https://vidstuck.cc/embed/movie/{id}/orion', 'https://vidstuck.cc/embed/tv/{id}/{season}/{episode}/orion'],
  ['plus-zxc-milkyway', 'ZXCStream Milky Way', 'VidStuck', 'https://zxcstream.cc/embed/movie/{id}/milkyway', 'https://zxcstream.cc/embed/tv/{id}/{season}/{episode}/milkyway'],
  ['plus-zxc-orion', 'ZXCStream Orion', 'VidStuck', 'https://zxcstream.cc/embed/movie/{id}/orion', 'https://zxcstream.cc/embed/tv/{id}/{season}/{episode}/orion'],
  ['plus-zxc-atlas', 'ZXCStream Atlas', 'VidStuck', 'https://zxcstream.cc/embed/movie/{id}/atlas', 'https://zxcstream.cc/embed/tv/{id}/{season}/{episode}/atlas'],
  ['plus-0vidads', '0VidAds', 'VidStuck', 'https://0vidads.top/embed/movie/{id}', 'https://0vidads.top/embed/tv/{id}/{season}/{episode}'],

  // 29-38: VidCore (io / org / net / to) — 4K TMDB embeds
  ['plus-vidcore-io', 'VidCore.io', 'VidCore', 'https://vidcore.io/movie/{id}', 'https://vidcore.io/tv/{id}/{season}/{episode}'],
  ['plus-vidcore-io-embed', 'VidCore.io Embed', 'VidCore', 'https://vidcore.io/embed/movie/{id}', 'https://vidcore.io/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidcore-org', 'VidCore.org', 'VidCore', 'https://vidcore.org/embed/movie/{id}', 'https://vidcore.org/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidcore-org-root', 'VidCore.org Player', 'VidCore', 'https://vidcore.org/movie/{id}', 'https://vidcore.org/tv/{id}/{season}/{episode}'],
  ['plus-vidcore-net', 'VidCore.net', 'VidCore', 'https://vidcore.net/embed/movie/{id}', 'https://vidcore.net/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidcore-to', 'VidCore.to', 'VidCore', 'https://vidcore.to/embed/movie/{id}', 'https://vidcore.to/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidcore-to-root', 'VidCore.to Player', 'VidCore', 'https://vidcore.to/movie/{id}', 'https://vidcore.to/tv/{id}/{season}/{episode}'],
  ['plus-vidcore-www', 'VidCore WWW', 'VidCore', 'https://www.vidcore.org/embed/movie/{id}', 'https://www.vidcore.org/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidcore-io-auto', 'VidCore.io Auto', 'VidCore', 'https://vidcore.io/movie/{id}?autoplay=1', 'https://vidcore.io/tv/{id}/{season}/{episode}?autoplay=1'],
  ['plus-vidcore-org-auto', 'VidCore.org Auto', 'VidCore', 'https://vidcore.org/embed/movie/{id}?autoplay=1', 'https://vidcore.org/embed/tv/{id}/{season}/{episode}?autoplay=1'],

  // 39-50: 2Embed & its mirrors
  ['plus-2embed-cc', '2Embed.cc', '2Embed', 'https://www.2embed.cc/embed/{id}', 'https://www.2embed.cc/embedtv/{id}&s={season}&e={episode}'],
  ['plus-2embed-cc-v2', '2Embed.cc V2', '2Embed', 'https://www.2embed.cc/embed/{id}?autoplay=1', 'https://www.2embed.cc/embedtv/{id}&s={season}&e={episode}&autoplay=1'],
  ['plus-2embed-skin', '2Embed.skin', '2Embed', 'https://2embed.skin/embed/movie/{id}', 'https://2embed.skin/embed/tv/{id}/{season}/{episode}'],
  ['plus-2embed-stream', '2Embed.stream', '2Embed', 'https://2embed.stream/embed/movie/{id}', 'https://2embed.stream/embed/tv/{id}/{season}/{episode}'],
  ['plus-2embed-to', '2Embed.to', '2Embed', 'https://2embed.to/embed/movie/{id}', 'https://2embed.to/embed/tv/{id}/{season}/{episode}'],
  ['plus-2embed-org', '2Embed.org', '2Embed', 'https://2embed.org/embed/movie/{id}', 'https://2embed.org/embed/tv/{id}/{season}/{episode}'],
  ['plus-2embed-vidsrc-buzz', 'VidSrc.buzz (2Embed)', '2Embed', 'https://vidsrc.buzz/embed/movie/{id}', 'https://vidsrc.buzz/embed/tv/{id}/{season}/{episode}'],
  ['plus-2embed-vidsrc-pm', 'VidSrc.pm Embed', '2Embed', 'https://vidsrc.pm/embed/movie/{id}', 'https://vidsrc.pm/embed/tv/{id}/{season}/{episode}'],
  ['plus-2embed-vidsrc-cc', 'VidSrc.cc V2', '2Embed', 'https://vidsrc.cc/v2/embed/movie/{id}', 'https://vidsrc.cc/v2/embed/tv/{id}/{season}/{episode}'],
  ['plus-2embed-vidsrc-to', 'VidSrc.to', '2Embed', 'https://vidsrc.to/embed/movie/{id}', 'https://vidsrc.to/embed/tv/{id}/{season}/{episode}'],
  ['plus-2embed-vidsrcme', 'VidSrc.me', '2Embed', 'https://vidsrc.me/embed/movie?tmdb={id}', 'https://vidsrc.me/embed/tv?tmdb={id}&season={season}&episode={episode}'],
  ['plus-2embed-vidsrc-icu', 'VidSrc.icu', '2Embed', 'https://vidsrc.icu/embed/movie/{id}', 'https://vidsrc.icu/embed/tv/{id}/{season}/{episode}'],

  // 51-65: BingeAPI, EmbedMaster, VidFast, VidLink, VixSrc
  ['plus-bingeapi', 'BingeAPI (14-server failover)', 'BingeAPI', 'https://bingeapi.st/embed/movie/{id}', 'https://bingeapi.st/embed/tv/{id}/{season}/{episode}', 'Auto fails over across 14 servers'],
  ['plus-embedmaster', 'EmbedMaster', 'EmbedMaster', 'https://embedmaster.tv/embed/movie/{id}', 'https://embedmaster.tv/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidfast-pro', 'VidFast.pro', 'VidFast', 'https://vidfast.pro/movie/{id}', 'https://vidfast.pro/tv/{id}/{season}/{episode}'],
  ['plus-vidfast-vc', 'VidFast.vc', 'VidFast', 'https://vidfast.vc/movie/{id}', 'https://vidfast.vc/tv/{id}/{season}/{episode}'],
  ['plus-vidfast-xyz', 'VidFast.xyz', 'VidFast', 'https://vidfast.xyz/movie/{id}', 'https://vidfast.xyz/tv/{id}/{season}/{episode}'],
  ['plus-vidfast-pm', 'VidFast.pm', 'VidFast', 'https://vidfast.pm/movie/{id}', 'https://vidfast.pm/tv/{id}/{season}/{episode}'],
  ['plus-vidfast-net', 'VidFast.net', 'VidFast', 'https://vidfast.net/movie/{id}', 'https://vidfast.net/tv/{id}/{season}/{episode}'],
  ['plus-vidfast-me', 'VidFast.me', 'VidFast', 'https://vidfast.me/movie/{id}', 'https://vidfast.me/tv/{id}/{season}/{episode}'],
  ['plus-vidfast-io', 'VidFast.io', 'VidFast', 'https://vidfast.io/movie/{id}', 'https://vidfast.io/tv/{id}/{season}/{episode}'],
  ['plus-vidfast-in', 'VidFast.in', 'VidFast', 'https://vidfast.in/movie/{id}', 'https://vidfast.in/tv/{id}/{season}/{episode}'],
  ['plus-vidlink-pro', 'VidLink.pro', 'VidLink', 'https://vidlink.pro/movie/{id}', 'https://vidlink.pro/tv/{id}/{season}/{episode}'],
  ['plus-vidlink-play', 'VidLink Play', 'VidLink', 'https://play.vidlink.pro/movie/{id}', 'https://play.vidlink.pro/tv/{id}/{season}/{episode}'],
  ['plus-vixsrc-1', 'VixSrc Server 1', 'VixSrc', 'https://vixsrc.to/movie/{id}?server=1', 'https://vixsrc.to/tv/{id}/{season}/{episode}?server=1'],
  ['plus-vixsrc-2', 'VixSrc Server 2', 'VixSrc', 'https://vixsrc.to/movie/{id}?server=2', 'https://vixsrc.to/tv/{id}/{season}/{episode}?server=2'],
  ['plus-vixsrc-en', 'VixSrc English', 'VixSrc', 'https://vixsrc.to/movie/{id}?lang=en', 'https://vixsrc.to/tv/{id}/{season}/{episode}?lang=en'],

  // 66-80: VidSrc mirror family
  ['plus-vidsrc-sh', 'VidSrc.sh', 'VidSrc', 'https://vidsrc.sh/embed/movie/{id}', 'https://vidsrc.sh/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrc2-ru', 'VidSrc2.ru', 'VidSrc', 'https://vidsrc2.ru/embed/movie/{id}', 'https://vidsrc2.ru/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrc-ir', 'VidSrc.ir', 'VidSrc', 'https://vidsrc.ir/embed/movie/{id}', 'https://vidsrc.ir/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrcnet', 'VidSrcNet', 'VidSrc', 'https://vidsrcnet.ru/embed/movie/{id}', 'https://vidsrcnet.ru/embed/tv/{id}/{season}/{episode}'],
  ['plus-vsembed-ru', 'VSEmbed.ru', 'VidSrc', 'https://vsembed.ru/embed/movie/{id}', 'https://vsembed.ru/embed/tv/{id}/{season}/{episode}'],
  ['plus-vsembed-su', 'VSEmbed.su', 'VidSrc', 'https://vsembed.su/embed/movie/{id}', 'https://vsembed.su/embed/tv/{id}/{season}/{episode}'],
  ['plus-videm-buzz', 'VidEm.buzz', 'VidSrc', 'https://videm.buzz/embed/movie/{id}', 'https://videm.buzz/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrc-xyz', 'VidSrc.xyz', 'VidSrc', 'https://vidsrc.xyz/embed/movie/{id}', 'https://vidsrc.xyz/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrc-su', 'VidSrc.su', 'VidSrc', 'https://vidsrc.su/embed/movie/{id}', 'https://vidsrc.su/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrc-stream', 'VidSrc.stream', 'VidSrc', 'https://vidsrc.stream/embed/movie/{id}', 'https://vidsrc.stream/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrcvip', 'VidSrcVIP', 'VidSrc', 'https://vidsrcvip.com/embed/movie/{id}', 'https://vidsrcvip.com/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrc-zone', 'VidSrc.zone', 'VidSrc', 'https://vidsrc.zone/embed/movie/{id}', 'https://vidsrc.zone/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrc-direct', 'VidSrc.direct', 'VidSrc', 'https://vidsrc.direct/embed/movie/{id}', 'https://vidsrc.direct/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrc-latino', 'VidSrc Latino', 'VidSrc', 'https://vidsrclatino.top/embed/movie/{id}', 'https://vidsrclatino.top/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsrc-cloud', 'VidSrc Cloud', 'VidSrc', 'https://vidsrc-cloud.com/embed/movie/{id}', 'https://vidsrc-cloud.com/embed/tv/{id}/{season}/{episode}'],

  // 81-105: Independent providers from active catalogs
  ['plus-vidrock-to', 'VidRock.to', 'VidRock', 'https://vidrock.to/movie/{id}', 'https://vidrock.to/tv/{id}/{season}/{episode}'],
  ['plus-vidrock-net', 'VidRock.net', 'VidRock', 'https://vidrock.net/movie/{id}', 'https://vidrock.net/tv/{id}/{season}/{episode}'],
  ['plus-vidzee-wtf', 'VidZee.wtf', 'VidZee', 'https://vidzee.wtf/movie/{id}', 'https://vidzee.wtf/tv/{id}/{season}/{episode}'],
  ['plus-vidprime', 'VidPrime', 'VidPrime', 'https://vidprime.net/movie/{id}', 'https://vidprime.net/tv/{id}/{season}/{episode}'],
  ['plus-vidbolt-pro', 'VidBolt.pro', 'VidBolt', 'https://vidbolt.pro/movie/{id}', 'https://vidbolt.pro/tv/{id}/{season}/{episode}'],
  ['plus-vidbolt-st', 'VidBolt.st', 'VidBolt', 'https://vidbolt.st/movie/{id}', 'https://vidbolt.st/tv/{id}/{season}/{episode}'],
  ['plus-vidrift', 'VidRift', 'VidRift', 'https://embed.vidrift.net/embed/movie/{id}', 'https://embed.vidrift.net/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidup', 'VidUP', 'VidUP', 'https://vidup.to/embed/movie/{id}', 'https://vidup.to/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidcine', 'VidCine', 'VidCine', 'https://vidcine.net/embed/movie/{id}', 'https://vidcine.net/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidarium', 'Vidarium', 'Vidarium', 'https://vidarium.st/embed/movie/{id}', 'https://vidarium.st/embed/tv/{id}/{season}/{episode}'],
  ['plus-videasy', 'VidEasy', 'VidEasy', 'https://videasy.org/embed/movie/{id}', 'https://videasy.org/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidgold', 'VidGold', 'VidGold', 'https://vidgold.net/embed/movie/{id}', 'https://vidgold.net/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidly', 'Vidly 4K', 'Vidly', 'https://vidly.pro/embed/movie/{id}', 'https://vidly.pro/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidy', 'Vidy 4K', 'Vidy', 'https://www.vidy.st/embed/movie/{id}', 'https://www.vidy.st/embed/tv/{id}/{season}/{episode}'],
  ['plus-viduki', 'Viduki 4K', 'Viduki', 'https://www.viduki.net/embed/movie/{id}', 'https://www.viduki.net/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidbox', 'VidBox', 'VidBox', 'https://vidobox.us.cc/embed/movie/{id}', 'https://vidobox.us.cc/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidzen', 'VidZen', 'VidZen', 'https://vidzen.fun/embed/movie/{id}', 'https://vidzen.fun/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidking', 'VidKing', 'VidKing', 'https://www.vidking.net/embed/movie/{id}', 'https://www.vidking.net/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidsync', 'VidSync', 'VidSync', 'https://vidsync.live/embed/movie/{id}', 'https://vidsync.live/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidbinge', 'VidBinge', 'VidBinge', 'https://vidbinge.com/embed/movie/{id}', 'https://vidbinge.com/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidnest', 'VidNest', 'VidNest', 'https://vidnest.fun/movie/{id}', 'https://vidnest.fun/tv/{id}/{season}/{episode}'],
  ['plus-embedsu', 'EmbedSu', 'EmbedSu', 'https://embed.su/embed/movie/{id}', 'https://embed.su/embed/tv/{id}/{season}/{episode}'],
  ['plus-smashystream', 'SmashyStream', 'SmashyStream', 'https://embed.smashystream.com/playere.php?tmdb={id}', 'https://embed.smashystream.com/playere.php?tmdb={id}&season={season}&episode={episode}'],
  ['plus-primesrc', 'PrimeSRC', 'PrimeSRC', 'https://primesrc.me/embed/movie/{id}', 'https://primesrc.me/embed/tv/{id}/{season}/{episode}'],
  ['plus-superembed', 'SuperEmbed', 'SuperEmbed', 'https://www.superembed.stream/embed/movie/{id}', 'https://www.superembed.stream/embed/tv/{id}/{season}/{episode}'],
  ['plus-autoembed', 'AutoEmbed', 'AutoEmbed', 'https://autoembed.co/movie/tmdb/{id}', 'https://autoembed.co/tv/tmdb/{id}/{season}/{episode}'],
  ['plus-1embed', '1Embed', '1Embed', 'https://1embed.lol/embed/movie/{id}', 'https://1embed.lol/embed/tv/{id}/{season}/{episode}'],
  ['plus-anthra', 'Anthra', 'Anthra', 'https://anthra.to/embed/movie/{id}', 'https://anthra.to/embed/tv/{id}/{season}/{episode}'],
  ['plus-cinextream', 'Cinextream', 'Cinextream', 'https://cinextream.cc/embed/movie/{id}', 'https://cinextream.cc/embed/tv/{id}/{season}/{episode}'],
  ['plus-cinezo', 'Cinezo', 'Cinezo', 'https://cinezo.live/embed/movie/{id}', 'https://cinezo.live/embed/tv/{id}/{season}/{episode}'],
  ['plus-cinemaos', 'CinemaOS', 'CinemaOS', 'https://cinemaos.tech/embed/movie/{id}', 'https://cinemaos.tech/embed/tv/{id}/{season}/{episode}'],
  ['plus-framextv', 'FrameXTV', 'FrameXTV', 'https://framextv.fun/embed/movie/{id}', 'https://framextv.fun/embed/tv/{id}/{season}/{episode}'],
  ['plus-kuroko', 'Kuroko', 'Kuroko', 'https://kuroko.cc/embed/movie/{id}', 'https://kuroko.cc/embed/tv/{id}/{season}/{episode}'],
  ['plus-mapple', 'Mapple Player', 'Mapple', 'https://mappletv.uk/embed/movie/{id}', 'https://mappletv.uk/embed/tv/{id}/{season}/{episode}'],
  ['plus-stellar', 'Stellar API', 'Stellar', 'https://stellar.rip/embed/movie/{id}', 'https://stellar.rip/embed/tv/{id}/{season}/{episode}'],
  ['plus-streamflix', 'StreamFlix', 'StreamFlix', 'https://embed.streamflix.one/movie/{id}', 'https://embed.streamflix.one/tv/{id}/{season}/{episode}'],
  ['plus-velarium', 'Velarium', 'Velarium', 'https://velarium.cc/embed/movie/{id}', 'https://velarium.cc/embed/tv/{id}/{season}/{episode}'],
  ['plus-zoryvax', 'ZoryvaX', 'ZoryvaX', 'https://zoryva.me/embed/movie/{id}', 'https://zoryva.me/embed/tv/{id}/{season}/{episode}'],
  ['plus-atlantic', 'Atlantic API', 'Atlantic', 'https://embed.atlantic.st/movie/{id}', 'https://embed.atlantic.st/tv/{id}/{season}/{episode}'],
  ['plus-lordflix', 'LordFlix', 'LordFlix', 'https://lordflix.org/embed/movie/{id}', 'https://lordflix.org/embed/tv/{id}/{season}/{episode}'],
  ['plus-flixhq', 'FlixHQ', 'FlixHQ', 'https://flixhq.to/movie/{id}', 'https://flixhq.to/tv/{id}/{season}/{episode}'],
  ['plus-superflix', 'SuperFlix', 'SuperFlix', 'https://superflixapi.com/embed/movie/{id}', 'https://superflixapi.com/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidstream', 'VidStream', 'VidStream', 'https://vidstream.pro/embed/movie/{id}', 'https://vidstream.pro/embed/tv/{id}/{season}/{episode}'],
  ['plus-frembed', 'Frembed', 'Frembed', 'https://frembed.live/api/film.php?id={id}', 'https://frembed.live/api/serie.php?id={id}&sa={season}&epi={episode}'],
  ['plus-moviesapi', 'MoviesAPI', 'MoviesAPI', 'https://moviesapi.club/movie/{id}', 'https://moviesapi.club/tv/{id}-{season}-{episode}'],
  ['plus-vidplus', 'VidPlus', 'VidPlus', 'https://player.vidplus.to/embed/movie/{id}', 'https://player.vidplus.to/embed/tv/{id}/{season}/{episode}'],
  ['plus-xpass', 'XPass', 'XPass', 'https://xpass.me/embed/movie/{id}', 'https://xpass.me/embed/tv/{id}/{season}/{episode}'],
  ['plus-pstream', 'PStream', 'PStream', 'https://pstream.net/embed/movie/{id}', 'https://pstream.net/embed/tv/{id}/{season}/{episode}'],
  ['plus-vidfast-wtf', 'VidFast.wtf', 'VidFast', 'https://vidfast.wtf/movie/{id}', 'https://vidfast.wtf/tv/{id}/{season}/{episode}'],
  ['plus-vidlink-top', 'VidLink.top', 'VidLink', 'https://vidlink.top/movie/{id}', 'https://vidlink.top/tv/{id}/{season}/{episode}'],
  ['plus-2embed-cc-alt', '2Embed.cc Alt', '2Embed', 'https://2embed.cc/embed/{id}', 'https://2embed.cc/embedtv/{id}&s={season}&e={episode}'],
  ['plus-vidcore-pm', 'VidCore PM', 'VidCore', 'https://vidcore.io/embed/movie/{id}?quality=4k', 'https://vidcore.io/embed/tv/{id}/{season}/{episode}?quality=4k'],
];

export const EXTRA_100_SERVERS: BrowserMovieServer[] = RAW_100_MORE.map(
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
