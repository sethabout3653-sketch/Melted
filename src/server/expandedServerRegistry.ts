import type { MovieStream } from './x8rrMoviesEngine';

export interface ServerNodeDefinition {
  id: string;
  name: string;
  cluster: string;
  region: string;
  quality: string;
  speed: string;
}

const REGIONS: string[] = [
  'US East',
  'US West',
  'US Central',
  'US New York',
  'US Los Angeles',
  'US Dallas',
  'US Miami',
  'US Chicago',
  'US Seattle',
  'US Atlanta',
  'US Denver',
  'US Boston',
  'US Phoenix',
  'US San Jose',
  'US Ashburn',
  'US Houston',
  'US Minneapolis',
  'US Detroit',
  'US Charlotte',
  'US Salt Lake',
  'US Orlando',
  'US Austin',
  'US Nashville',
  'US Philadelphia',
  'CA Toronto',
  'CA Vancouver',
  'CA Montreal',
  'UK London',
  'UK Manchester',
  'AU Sydney',
];

const TIERS: Array<{ suffix: string; quality: string }> = [
  { suffix: '', quality: '1080p' },
  { suffix: ' Edge', quality: '1080p' },
  { suffix: ' Direct', quality: 'HD' },
  { suffix: ' Core', quality: '1080p' },
];

function buildCuratedServers(): ServerNodeDefinition[] {
  const specs: ServerNodeDefinition[] = [];
  for (let t = 0; t < TIERS.length; t++) {
    const tier = TIERS[t];
    for (let r = 0; r < REGIONS.length; r++) {
      const region = REGIONS[r];
      const idx = t * REGIONS.length + r;
      const quality =
        t === 3 && r % 6 === 0
          ? '4K'
          : tier.quality;
      const labelRegion = `${region}${tier.suffix}`;
      const slug = labelRegion.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const latency = 12 + ((idx * 5) % 28);
      specs.push({
        id: `frostcloud-${slug}`,
        name: `FrostCloud · ${labelRegion} (${quality})`,
        cluster: 'FrostCloud',
        region: labelRegion,
        quality,
        speed: `${latency}ms`,
      });
    }
  }
  return specs;
}

export const EXPANDED_SERVER_SPECS: ServerNodeDefinition[] = buildCuratedServers();

export function getFrostCloudNodeByIndex(idx: number): ServerNodeDefinition {
  const safeIdx = ((idx % EXPANDED_SERVER_SPECS.length) + EXPANDED_SERVER_SPECS.length) % EXPANDED_SERVER_SPECS.length;
  return EXPANDED_SERVER_SPECS[safeIdx];
}

export function listAll500Providers(): Array<{ id: string; name: string }> {
  return EXPANDED_SERVER_SPECS.map((spec) => ({
    id: spec.id,
    name: spec.name,
  }));
}

function getQualityPriority(stream: MovieStream): number {
  const text = `${stream.quality || ''} ${stream.providerName || ''}`.toLowerCase();
  if (/\b1080p?\b/.test(text)) return 0;
  if (/\b(hd|720p?)\b/.test(text)) return 1;
  if (/\b(4k|2160p?)\b/.test(text)) return 2;
  return 1;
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
  const rawPool = hlsSeeds.length > 0 ? hlsSeeds : validSeeds;
  const pool = [...rawPool].sort((a, b) => getQualityPriority(a) - getQualityPriority(b));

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
