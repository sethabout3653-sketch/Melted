import type { MovieStream } from './x8rrMoviesEngine';

function getQualityPriority(stream: MovieStream): number {
  const text = `${stream.quality || ''} ${stream.providerName || ''}`.toLowerCase();
  if (/\b1080p?\b/.test(text)) return 0;
  if (/\b(hd|720p?)\b/.test(text)) return 1;
  if (/\b(4k|2160p?)\b/.test(text)) return 2;
  return 1;
}

/**
 * Stream list builder — normal servers only (real provider identities).
 *
 * Exactly one entry per DISTINCT real URL returned by a real extractor,
 * labelled with that stream's own provider id/name (e.g. provider
 * "vidrock-nova", name "VidRock Nova"). No synthetic node identities,
 * no cloning of one stream under many names. `sourceProvider` mirrors
 * the real provider id for internal sorting/filtering (stripped at the
 * API edge, along with upstream headers/URLs).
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

  const results: MovieStream[] = [];
  for (const seed of pool) {
    const realProvider = String(seed.provider || 'unknown').trim() || 'unknown';
    results.push({
      url: seed.url.trim(),
      type: seed.type,
      provider: realProvider,
      providerName: seed.providerName || realProvider,
      quality: seed.quality,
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
