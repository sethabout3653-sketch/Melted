import { makeProviders, makeStandardFetcher, targets } from '@movie-web/providers';
import type { MovieStream, MovieCaption } from './x8rrMoviesEngine';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const customFetch = (url: any, opts: any = {}) => {
  const headers = new Headers(opts.headers || {});
  if (!headers.has('User-Agent')) headers.set('User-Agent', UA);
  if (!headers.has('Accept-Language')) headers.set('Accept-Language', 'en-US,en;q=0.9');
  return fetch(url, { ...opts, headers });
};

// 1. Initialize the fetcher and provider engine
const providers = makeProviders({
  fetcher: makeStandardFetcher(customFetch as any),
  target: targets.NATIVE, // Node.js server-side execution
});

async function getMediaMeta(type: 'movie' | 'tv', tmdbId: string): Promise<{ title: string; releaseYear: number }> {
  try {
    const apiKey = 'e378bd904d6b4952f9261f8f27882a9c';
    const r = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${apiKey}`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(4000),
    });
    if (r.ok) {
      const data = (await r.json()) as any;
      const title = data.title || data.name || 'Movie';
      const dateStr = data.release_date || data.first_air_date || '2020';
      const releaseYear = parseInt(dateStr.slice(0, 4), 10) || 2020;
      return { title, releaseYear };
    }
  } catch {}
  return { title: 'Movie', releaseYear: 2020 };
}

export async function scrapeMovieWeb(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  try {
    const meta = await getMediaMeta(type, tmdbId);
    const isTV = type !== 'movie';
    const media: any = isTV
      ? {
          type: 'show',
          title: meta.title,
          releaseYear: meta.releaseYear,
          tmdbId: String(tmdbId),
          season: {
            number: Number(season) || 1,
            tmdbId: '',
          },
          episode: {
            number: Number(episode) || 1,
            tmdbId: '',
          },
        }
      : {
          type: 'movie',
          title: meta.title,
          releaseYear: meta.releaseYear,
          tmdbId: String(tmdbId),
        };

    const output = await providers.runAll({ media }).catch(() => null);
    if (!output || !output.stream) return [];

    const stream = output.stream;
    const sourceLabel = `MovieWeb ${output.sourceId ? String(output.sourceId).toUpperCase() : 'Stream'}`;
    const captions: MovieCaption[] = Array.isArray(stream.captions)
      ? stream.captions.map((c: any, idx: number) => ({
          id: `mw-cap-${idx}`,
          url: c.url,
          label: c.language || 'English',
          lang: (c.language || 'en').toLowerCase(),
        }))
      : [];

    if (stream.type === 'hls' && stream.playlist) {
      return [
        {
          url: stream.playlist,
          type: 'hls',
          provider: 'movieweb',
          providerName: sourceLabel,
          headers: stream.headers || {},
          englishVerified: true,
          captions,
        },
      ];
    }

    if (stream.type === 'file' && stream.qualities) {
      const results: MovieStream[] = [];
      const order: Array<'1080' | '720' | '480' | '360'> = ['1080', '720', '480', '360'];
      for (const q of order) {
        const item = stream.qualities[q];
        if (item?.url) {
          results.push({
            url: item.url,
            type: 'file',
            provider: 'movieweb',
            providerName: `${sourceLabel} (${q}p)`,
            quality: `${q}p`,
            headers: stream.headers || {},
            englishVerified: true,
            captions,
          });
        }
      }
      return results;
    }
  } catch (err) {
    console.error('[MovieWeb Engine] Scrape error:', err);
  }
  return [];
}
