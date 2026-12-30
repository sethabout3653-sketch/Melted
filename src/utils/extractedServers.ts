// Real sub-server names extracted from live provider APIs / decrypted server lists.
// Sources:
//  - cinesrcProvider.ts (ECDH/HKDF/AES-GCM decrypted CineSrc server list)
//  - vidstuckProvider.ts (VidStuck.st / VidStuck.cc / zxcstream.cc / 0vidads.top server slugs)
//  - x8rrExtractors.ts vixsrcAttempt (VixSrc window.streams -> Server1 cf=1 / Server2 cf=0)
//  - vidsrcTsScraper.ts (cool-dev-guy/vidsrc.ts .serversList -> /rcp/ -> /prorcp/)
//  - player.cinezo.live live embed page
import type { BrowserMovieServer } from './browserMovieServers';

function mk(
  id: string,
  name: string,
  family: string,
  movie: (id: string) => string,
  tv: (id: string, s: number, e: number) => string
): BrowserMovieServer {
  return { id, name, family, movie, tv };
}

const out: BrowserMovieServer[] = [];
const add = (s: BrowserMovieServer) => out.push(s);

// --- CineSrc live decrypted servers (cinesrc.st confirmed live) ---
for (const [slug, label] of [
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
] as const) {
  add(mk(
    `extracted-cinesrc-${slug}`,
    `CineSrc ★ ${label}`,
    'CineSrc',
    (id) => `https://cinesrc.st/embed/movie/${id}?server=${slug}`,
    (id, s, e) => `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&server=${slug}`
  ));
}

// --- VidStuck / ZXCStream / 0VidAds live server slugs ---
for (const [base, tag, label] of [
  ['https://vidstuck.st', 'vidstuckst', 'VidStuck.st'],
  ['https://vidstuck.cc', 'vidstuckcc', 'VidStuck.cc'],
  ['https://zxcstream.cc', 'zxcstreamcc', 'ZXCStream.cc'],
  ['https://0vidads.top', '0vidadstop', '0VidAds'],
] as const) {
  for (const [slug, sname] of [
    ['milkyway', 'Milky Way 4K'],
    ['orion', 'Orion 4K'],
    ['atlas', 'Atlas'],
    ['daedalus', 'Daedalus'],
    ['andromeda', 'Andromeda'],
    ['ursa', 'Ursa'],
    ['aquarius', 'Aquarius'],
  ] as const) {
    add(mk(
      `extracted-${tag}-${slug}`,
      `${label} ${sname}`,
      label,
      (id) => `${base}/embed/movie/${id}/${slug}`,
      (id, s, e) => `${base}/embed/tv/${id}/${s}/${e}/${slug}`
    ));
  }
}

// --- VixSrc live window.streams (Server1 cf=1, Server2 cf=0) ---
for (const [cf, label] of [[1, 'Server1 (CF)'], [0, 'Server2 (Direct)']] as const) {
  add(mk(
    `extracted-vixsrc-cf${cf}`,
    `VixSrc ${label}`,
    'VixSrc',
    (id) => `https://vixsrc.to/movie/${id}?cf=${cf}&lang=en`,
    (id, s, e) => `https://vixsrc.to/tv/${id}/${s}/${e}?cf=${cf}&lang=en`
  ));
}

// --- VidSrc live official domains (vidsrc.community + vidsrc.ts) ---
for (const [base, tag, label] of [
  ['https://vidsrc.sh', 'vidsrcsh', 'VidSrc.sh'],
  ['https://vidsrc2.ru', 'vidsrc2ru', 'VidSrc2.ru'],
  ['https://vidsrc.ir', 'vidsrcir', 'VidSrc.ir'],
  ['https://vidsrc.net', 'vidsrcnet', 'VidSrc.net (vidsrc.ts)'],
  ['https://whisperingauroras.com', 'whisperingauroras', 'VidSrc Aurora (vidsrc.ts)'],
] as const) {
  add(mk(
    `extracted-${tag}`,
    label,
    'VidSrc',
    (id) => `${base}/embed/movie/${id}`,
    (id, s, e) => `${base}/embed/tv/${id}/${s}/${e}`
  ));
}

// --- VidFast live mirrors ---
for (const [base, tag, label] of [
  ['https://vidfast.vc', 'vidfastvc', 'VidFast.vc'],
  ['https://vidfast.pro', 'vidfastpro', 'VidFast.pro'],
  ['https://vidfast.xyz', 'vidfastxyz', 'VidFast.xyz'],
] as const) {
  add(mk(
    `extracted-${tag}`,
    label,
    'VidFast',
    (id) => `${base}/movie/${id}`,
    (id, s, e) => `${base}/tv/${id}/${s}/${e}`
  ));
}

// --- Other verified-live embed hosts ---
add(mk('extracted-playercinezo', 'Cinezo ★ Player', 'Cinezo',
  (id) => `https://player.cinezo.live/embed/movie/${id}`,
  (id, s, e) => `https://player.cinezo.live/embed/tv/${id}/${s}/${e}`));
add(mk('extracted-vidrockto', 'VidRock ★', 'VidRock',
  (id) => `https://vidrock.to/movie/${id}`,
  (id, s, e) => `https://vidrock.to/tv/${id}/${s}/${e}`));
add(mk('extracted-embedsu', 'Embed.su', 'Embed.su',
  (id) => `https://embed.su/embed/movie/${id}`,
  (id, s, e) => `https://embed.su/embed/tv/${id}/${s}/${e}`));
add(mk('extracted-vidupto', 'VidUP', 'VidUP',
  (id) => `https://vidup.to/embed/movie/${id}`,
  (id, s, e) => `https://vidup.to/embed/tv/${id}/${s}/${e}`));

export const EXTRACTED_LIVE_SERVERS: BrowserMovieServer[] = out;
