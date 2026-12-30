import {
  apiBrowserHeaders,
  fastFetch,
  isValidMediaUrl,
  resolveNumericTmdbId,
  type MovieStream,
  type ProviderTask,
} from './providers';
import { resolveImdbIdFromTmdb } from './providers/engine';

const VEDGE_ORIGIN = 'https://vidrock.net';
const VEDGE_CDN = 'https://vedge.cursed.st';
const PLAY_HEADERS = {
  Referer: VEDGE_ORIGIN + '/',
  Origin: VEDGE_ORIGIN,
};

interface QualityVariant {
  url: string;
  quality: string;
  resolution: string;
}

// Parses master M3U8 manifest into individual quality variants (4K, 1080p, 720p, etc.)
function parseMasterVariants(m3u8Text: string, baseUrl: string): QualityVariant[] {
  const lines = m3u8Text.split(/\r?\n/);
  const variants: QualityVariant[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('#EXT-X-STREAM-INF')) {
      const resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
      const w = Number(resMatch?.[1] || 0);
      const h = Number(resMatch?.[2] || 0);
      let quality = '720p';
      if (w >= 3800 || h >= 2160) quality = '4K (2160p)';
      else if (w >= 1900 || h >= 1080) quality = '1080p';
      else if (w >= 1200 || h >= 720) quality = '720p';
      else if (w >= 800 || h >= 480) quality = '480p';

      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j].trim();
        if (!next || next.startsWith('#')) continue;
        try {
          const resolvedUrl = new URL(next, baseUrl).toString();
          variants.push({
            url: resolvedUrl,
            quality,
            resolution: `${w}x${h}`,
          });
        } catch {}
        break;
      }
    }
  }
  return variants;
}

async function extractVedgeStreams(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string,
  providerId: string = 'vedge-direct',
  providerName: string = 'Vedge Direct',
  qualityPreference?: '4k' | '1080p' | '720p'
): Promise<MovieStream[]> {
  try {
    const cleanTmdbId = await resolveNumericTmdbId(type, tmdbId);
    if (!cleanTmdbId) return [];

    const imdbId = await resolveImdbIdFromTmdb(type, cleanTmdbId);
    if (!imdbId) return [];

    const isTV = type === 'tv';
    const s = Math.max(1, Number(season) || 1);
    const e = Math.max(1, Number(episode) || 1);

    const masterPath = isTV
      ? `${VEDGE_CDN}/tv/${imdbId}/${s}/${e}/master.m3u8`
      : `${VEDGE_CDN}/movie/${imdbId}/master.m3u8`;

    const headers = {
      ...PLAY_HEADERS,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: '*/*',
    };

    const resp = await fastFetch(masterPath, {
      headers,
      signal: AbortSignal.timeout(7000),
    });

    if (!resp.ok) return [];
    const text = await resp.text();
    if (!text.trimStart().startsWith('#EXTM3U')) return [];

    const variants = parseMasterVariants(text, masterPath);
    const results: MovieStream[] = [];

    if (qualityPreference === '4k') {
      const q4k = variants.find((v) => /4k|2160/i.test(v.quality));
      if (q4k) {
        results.push({
          url: q4k.url,
          type: 'hls',
          quality: '4K (2160p)',
          provider: providerId,
          providerName: `${providerName} 4K`,
          headers: PLAY_HEADERS,
          englishVerified: true,
        });
      }
    } else if (qualityPreference === '1080p') {
      const q1080 = variants.find((v) => /1080/i.test(v.quality));
      if (q1080) {
        results.push({
          url: q1080.url,
          type: 'hls',
          quality: '1080p',
          provider: providerId,
          providerName: `${providerName} 1080p`,
          headers: PLAY_HEADERS,
          englishVerified: true,
        });
      }
    } else if (qualityPreference === '720p') {
      const q720 = variants.find((v) => /720/i.test(v.quality));
      if (q720) {
        results.push({
          url: q720.url,
          type: 'hls',
          quality: '720p',
          provider: providerId,
          providerName: `${providerName} 720p`,
          headers: PLAY_HEADERS,
          englishVerified: true,
        });
      }
    }

    // Always include master playlist with full adaptive bitrate support
    results.push({
      url: masterPath,
      type: 'hls',
      quality: variants.some((v) => /4k|2160/i.test(v.quality))
        ? '4K (2160p)'
        : variants.some((v) => /1080/i.test(v.quality))
        ? '1080p'
        : '720p',
      provider: providerId,
      providerName,
      headers: PLAY_HEADERS,
      englishVerified: true,
    });

    // Also include other distinct resolution streams
    for (const v of variants) {
      if (results.some((r) => r.url === v.url)) continue;
      results.push({
        url: v.url,
        type: 'hls',
        quality: v.quality,
        provider: providerId,
        providerName: `${providerName} (${v.quality})`,
        headers: PLAY_HEADERS,
        englishVerified: true,
      });
    }

    return results;
  } catch {
    return [];
  }
}

export const VEDGE_PROVIDERS: ProviderTask[] = [
  {
    id: 'vedge-direct',
    name: 'Vedge Direct (4K/HD)',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'vedge-direct', 'Vedge Direct'),
  },
  {
    id: 'vedge-4k',
    name: 'Vedge Ultra 4K',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'vedge-4k', 'Vedge', '4k'),
  },
  {
    id: 'vedge-1080p',
    name: 'Vedge 1080p Full HD',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'vedge-1080p', 'Vedge', '1080p'),
  },
  {
    id: 'vedge-720p',
    name: 'Vedge 720p Fast',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'vedge-720p', 'Vedge', '720p'),
  },
  {
    id: 'cursed-edge',
    name: 'CursedEdge Multi',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'cursed-edge', 'CursedEdge'),
  },
  {
    id: 'streamflux-direct',
    name: 'StreamFlux Direct (4K/HD)',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'streamflux-direct', 'StreamFlux Direct'),
  },
  {
    id: 'streamflux-1080p',
    name: 'StreamFlux 1080p FHD',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'streamflux-1080p', 'StreamFlux', '1080p'),
  },
  {
    id: 'streamflux-720p',
    name: 'StreamFlux 720p Fast',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'streamflux-720p', 'StreamFlux', '720p'),
  },
  {
    id: 'novacore-master',
    name: 'NovaCore Direct',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'novacore-master', 'NovaCore Direct'),
  },
  {
    id: 'novacore-1080p',
    name: 'NovaCore 1080p HD',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'novacore-1080p', 'NovaCore', '1080p'),
  },
  {
    id: 'novacore-720p',
    name: 'NovaCore 720p Fast',
    timeout: 10000,
    extract: (type, tmdbId, season, episode) =>
      extractVedgeStreams(type, tmdbId, season, episode, 'novacore-720p', 'NovaCore', '720p'),
  },
];
