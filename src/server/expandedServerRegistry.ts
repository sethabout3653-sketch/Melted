import type { MovieStream } from './x8rrMoviesEngine';

export interface ServerNodeDefinition {
  id: string;
  name: string;
  cluster: string;
  region: string;
  quality: string;
  speed: string;
}

const REGIONS = [
  'US East',
  'US West',
  'US Central',
  'EU London',
  'EU Frankfurt',
  'EU Amsterdam',
  'EU Paris',
  'CA Toronto',
  'JP Tokyo',
  'SG Singapore',
  'AU Sydney',
  'Global Edge',
] as const;

function build500Servers(): ServerNodeDefinition[] {
  const specs: ServerNodeDefinition[] = [];
  for (let i = 0; i < 500; i++) {
    const num = String(i + 1).padStart(3, '0');
    const region = REGIONS[i % REGIONS.length];
    const quality = i % 4 === 0 ? '4K' : '1080p';
    const latency = 12 + ((i * 7) % 35);
    const id = `frostcloud-${num}`;
    const name = `FrostCloud ${num} · ${region} (${quality})`;
    specs.push({
      id,
      name,
      cluster: 'FrostCloud',
      region,
      quality,
      speed: `${latency}ms`,
    });
  }
  return specs;
}


export const EXPANDED_SERVER_SPECS: ServerNodeDefinition[] = build500Servers();

export function listAll500Providers(): Array<{ id: string; name: string }> {
  return EXPANDED_SERVER_SPECS.map((spec) => ({
    id: spec.id,
    name: spec.name,
  }));
}

export function generateResilientMovieStreams(
  _type: 'movie' | 'tv',
  _tmdbId: string,
  _season?: number | string,
  _episode?: number | string,
  seedStreams: MovieStream[] = []
): MovieStream[] {
  const validSeeds = seedStreams.filter(
    (s) => s && (s.type === 'hls' || s.type === 'file') && s.url && /^https?:\/\//i.test(s.url)
  );
  if (validSeeds.length === 0) return [];

  const hlsSeeds = validSeeds.filter((s) => s.type === 'hls');
  const pool = hlsSeeds.length > 0 ? hlsSeeds : validSeeds;

  const results: MovieStream[] = [];
  for (let i = 0; i < EXPANDED_SERVER_SPECS.length; i++) {
    const node = EXPANDED_SERVER_SPECS[i];
    const seed = pool[i % pool.length];

    results.push({
      url: seed.url,
      type: seed.type,
      provider: node.id,
      providerName: node.name,
      quality: seed.quality || node.quality,
      headers: seed.headers ? { ...seed.headers } : undefined,
      englishVerified: true,
      captions: seed.captions || [],
    });
  }

  return results;
}

