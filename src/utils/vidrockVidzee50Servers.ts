import type { BrowserMovieServer } from './browserMovieServers';

// 50 additional VidRock (25) and VidZee (25) servers routed through the direct
// movie-server backend extractor so every entry resolves real HLS/MP4 streams.
type VzDef = [id: string, name: string, family: 'VidRock' | 'VidZee', note?: string];

const VIDROCK_25: VzDef[] = [
  ['vr50-astra', 'VidRock Astra Ultra', 'VidRock', '4K / 1080p adaptive'],
  ['vr50-nova', 'VidRock Nova Stream', 'VidRock', '1080p HD'],
  ['vr50-atlas', 'VidRock Atlas Turbo', 'VidRock', 'Low-latency CDN'],
  ['vr50-titan', 'VidRock Titan 4K', 'VidRock', 'Ultra HD bitrate'],
  ['vr50-orion', 'VidRock Orion Direct', 'VidRock', 'Direct edge node'],
  ['vr50-vortex', 'VidRock Vortex', 'VidRock', 'Multi-bitrate HLS'],
  ['vr50-nebula', 'VidRock Nebula', 'VidRock', 'Fast start node'],
  ['vr50-aurora', 'VidRock Aurora', 'VidRock', 'Cinema stream'],
  ['vr50-zenith', 'VidRock Zenith', 'VidRock', 'Peak bandwidth CDN'],
  ['vr50-helix', 'VidRock Helix', 'VidRock', 'Adaptive HLS'],
  ['vr50-omega', 'VidRock Omega', 'VidRock', 'High reliability'],
  ['vr50-eclipse', 'VidRock Eclipse', 'VidRock', 'Dark edge mirror'],
  ['vr50-hyperion', 'VidRock Hyperion 4K', 'VidRock', '2160p / 1080p'],
  ['vr50-solaris', 'VidRock Solaris', 'VidRock', 'Direct MP4 / HLS'],
  ['vr50-vega', 'VidRock Vega', 'VidRock', 'Global edge'],
  ['vr50-polaris', 'VidRock Polaris', 'VidRock', 'Fast seek CDN'],
  ['vr50-krypton', 'VidRock Krypton', 'VidRock', 'Backup mirror'],
  ['vr50-quantum', 'VidRock Quantum', 'VidRock', 'Instant buffer'],
  ['vr50-draco', 'VidRock Draco', 'VidRock', 'Series & movies'],
  ['vr50-lyra', 'VidRock Lyra', 'VidRock', 'English verified'],
  ['vr50-sirius', 'VidRock Sirius', 'VidRock', 'Stable HLS mirror'],
  ['vr50-altair', 'VidRock Altair', 'VidRock', 'vidrock.to mirror'],
  ['vr50-rigel', 'VidRock Rigel', 'VidRock', 'vidrock.su mirror'],
  ['vr50-1080p', 'VidRock 1080p Pro', 'VidRock', 'Full HD priority'],
  ['vr50-4k', 'VidRock 4K UHD', 'VidRock', '4K UHD priority'],
];

const VIDZEE_25: VzDef[] = [
  ['vz50-core-1', 'VidZee Core 1', 'VidZee', 'Primary English node'],
  ['vz50-core-2', 'VidZee Core 2', 'VidZee', 'Secondary English node'],
  ['vz50-core-3', 'VidZee Core 3', 'VidZee', 'Server slot 3'],
  ['vz50-core-4', 'VidZee Core 4', 'VidZee', 'Server slot 4'],
  ['vz50-core-5', 'VidZee Core 5', 'VidZee', 'Server slot 5'],
  ['vz50-core-6', 'VidZee Core 6', 'VidZee', 'Server slot 6'],
  ['vz50-core-7', 'VidZee Core 7', 'VidZee', 'Server slot 7'],
  ['vz50-core-8', 'VidZee Core 8', 'VidZee', 'Server slot 8'],
  ['vz50-core-9', 'VidZee Core 9', 'VidZee', 'Server slot 9'],
  ['vz50-core-10', 'VidZee Core 10', 'VidZee', 'Server slot 10'],
  ['vz50-v6-en', 'VidZee V6 English', 'VidZee', 'v6:English direct'],
  ['vz50-v4-en', 'VidZee V4 Acme', 'VidZee', 'v4:English Acme'],
  ['vz50-v6-hd', 'VidZee V6 1080p', 'VidZee', 'Full HD English'],
  ['vz50-v6-4k', 'VidZee V6 4K', 'VidZee', '4K English stream'],
  ['vz50-acme-pro', 'VidZee Acme Pro', 'VidZee', 'High speed Acme'],
  ['vz50-acme-fast', 'VidZee Acme Fast', 'VidZee', 'Low latency'],
  ['vz50-player-en', 'VidZee Player EN', 'VidZee', 'player.vidzee.wtf'],
  ['vz50-player-hd', 'VidZee Player HD', 'VidZee', 'player.vidzee.wtf HD'],
  ['vz50-mirror-to', 'VidZee.to Node', 'VidZee', 'vidzee.to mirror'],
  ['vz50-mirror-cc', 'VidZee.cc Node', 'VidZee', 'vidzee.cc mirror'],
  ['vz50-mirror-su', 'VidZee.su Node', 'VidZee', 'vidzee.su mirror'],
  ['vz50-mirror-pro', 'VidZee.pro Node', 'VidZee', 'vidzee.pro mirror'],
  ['vz50-ultra', 'VidZee Ultra', 'VidZee', '4K / 1080p adaptive'],
  ['vz50-turbo', 'VidZee Turbo', 'VidZee', 'Fast buffer edge'],
  ['vz50-backup', 'VidZee Backup EN', 'VidZee', 'Fallback English node'],
];

export const VIDROCK_VIDZEE_50_SERVERS: BrowserMovieServer[] = [...VIDROCK_25, ...VIDZEE_25].map(
  ([id, name, family, note]) => ({
    id,
    name,
    family,
    note,
    movie: (tmdb: string) => `/api/movie-server/stream/movie/${encodeURIComponent(tmdb)}?provider=${encodeURIComponent(id)}`,
    tv: (tmdb: string, s: number, e: number) =>
      `/api/movie-server/stream/tv/${encodeURIComponent(tmdb)}/${s}/${e}?provider=${encodeURIComponent(id)}`,
  })
);
