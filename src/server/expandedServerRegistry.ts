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

/**
 * Stable node for a real provider key (e.g. "vidrock", "pstream-vidnest").
 * The same real provider always maps to the same FrostCloud node id, so
 * progress events, final stream lists and a user's manual server choice
 * all agree with each other across scrapes.
 */
export function getFrostCloudNodeForProvider(providerKey: string): ServerNodeDefinition {
  const key = String(providerKey || 'unknown').trim().toLowerCase() || 'unknown';
  let hash = 5381;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) + hash + key.charCodeAt(i)) | 0;
  }
  const idx = ((hash % EXPANDED_SERVER_SPECS.length) + EXPANDED_SERVER_SPECS.length) % EXPANDED_SERVER_SPECS.length;
  return EXPANDED_SERVER_SPECS[idx];
}

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** Distinguishing part of a real provider label, e.g. "VidRock Orion" -> "Orion". */
function subLabelOf(providerName?: string): string {
  if (!providerName) return '';
  const cleaned = providerName
    .replace(/P-Stream/gi, ' ')
    .replace(/FrostCloud[\s\S]*?(?=$|·)/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = cleaned.split(' ').filter((p) => p && p !== '·');
  if (parts.length <= 1) return '';
  const rest = parts.slice(1).join(' ').replace(/^·\s*/, '').trim();
  if (!rest || /^(1080p|720p|480p|360p|hd|fhd|sd|4k|2160p|uhd)$/i.test(rest)) return '';
  return rest.slice(0, 40);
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

/**
 * De-faked stream list builder.
 *
 * Previously this cloned 1-3 real URLs across all 120 FrostCloud node
 * identities, so the player showed 120 "servers" that were really the
 * same 1-3 streams repeated (and falsely claimed englishVerified).
 *
 * Now: exactly one entry per DISTINCT real URL returned by a real
 * extractor. Each entry keeps its own URL/headers/captions, is labelled
 * with the FrostCloud node deterministically derived from its real
 * provider, and `sourceProvider` preserves the real provider id.
 */
export function generateResilientMovieStreams(
  _type: 'movie' | 'tv',
  _tmdbId: string,
  _season?: number | string,
  _episode?: number | string,
  seedStreams: MovieStream[] = []
): MovieStream[] {
  const validSeeds = (seedStreams || []).filter(
    (s) => s && (s.type === 'hls' || s.type === 'file') && s.url && /^https?:\/\//i.test(s.url)
  );
  if (validSeeds.length === 0) return [];

  // One entry per distinct URL (first occurrence wins = highest priority provider).
  const seenUrls = new Set<string>();
  const distinct: MovieStream[] = [];
  for (const seed of validSeeds) {
    const urlKey = seed.url.trim();
    if (seenUrls.has(urlKey)) continue;
    seenUrls.add(urlKey);
    distinct.push(seed);
  }

  // https first, then HLS before file, then 1080p/HD before others.
  const pool = [...distinct].sort((a, b) => {
    const httpsDiff = Number(/^https:/i.test(b.url)) - Number(/^https:/i.test(a.url));
    if (httpsDiff !== 0) return httpsDiff;
    const typeDiff = Number(b.type === 'hls') - Number(a.type === 'hls');
    if (typeDiff !== 0) return typeDiff;
    return getQualityPriority(a) - getQualityPriority(b);
  });

  const usedIds = new Set<string>();
  const providerCounts = new Map<string, number>();
  const results: MovieStream[] = [];
  for (const seed of pool) {
    const realProvider = String(seed.provider || 'unknown').trim().toLowerCase() || 'unknown';
    const node = getFrostCloudNodeForProvider(realProvider);
    const sub = subLabelOf(seed.providerName);
    const subSlug = sub ? slugify(sub) : '';

    // First stream of a real provider takes the bare node id (this is the
    // id "connected" progress events announce); later distinct streams
    // from the same provider get a suffixed id so every entry is unique.
    const count = providerCounts.get(realProvider) || 0;
    providerCounts.set(realProvider, count + 1);
    let id = count === 0 ? node.id : `${node.id}-${subSlug || 'mirror'}`;
    if (usedIds.has(id)) {
      let n = 2;
      while (usedIds.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    usedIds.add(id);

    results.push({
      url: seed.url.trim(),
      type: seed.type,
      provider: id,
      providerName: sub ? `${node.name} · ${sub}` : node.name,
      quality: seed.quality || node.quality,
      headers: seed.headers ? { ...seed.headers } : undefined,
      // Copied from the real stream — never claimed without evidence.
      englishVerified: seed.englishVerified,
      captions: seed.captions || [],
      sourceProvider: realProvider,
      sourceProviderName: seed.providerName,
    });
  }

  return results;
}
