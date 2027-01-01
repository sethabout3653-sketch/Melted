import { scrapeMovieStreams, listMovieProviders, toClientStreams, toClientProviders } from '../../../src/server/providers';

export const config = {
  maxDuration: 45,
};

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }

  try {
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
    const url = new URL(req.url || '/', `${proto}://${host}`);
    const rawPath = url.pathname.replace(/^\/api\/movie-server\/stream\/?/, '');
    const parts = rawPath.split('/').filter(Boolean);
    const bypassCache = url.searchParams.get('refresh') === '1';
    const requestedProvider = url.searchParams.get('provider') || url.searchParams.get('server') || undefined;
    const rawMode = (url.searchParams.get('mode') || 'auto').trim().toLowerCase();
    const mode: 'auto' | 'pstream' | 'fallback' =
      rawMode === 'pstream' || rawMode === 'fallback' ? rawMode : 'auto';

    let streams: Awaited<ReturnType<typeof scrapeMovieStreams>> = [];
    if (parts[0] === 'movie' && parts[1]) {
      streams = await scrapeMovieStreams('movie', decodeURIComponent(parts[1]), undefined, undefined, bypassCache, requestedProvider, { mode });
    } else if (parts[0] === 'tv' && parts[1] && parts[2] && parts[3]) {
      streams = await scrapeMovieStreams(
        'tv',
        decodeURIComponent(parts[1]),
        decodeURIComponent(parts[2]),
        decodeURIComponent(parts[3]),
        bypassCache,
        requestedProvider,
        { mode }
      );
    } else {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ error: 'Invalid movie stream path' }));
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.end(JSON.stringify({ streams: toClientStreams(streams), providers: toClientProviders(listMovieProviders()) }));
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: err?.message || 'Scrape failed' }));
  }
}
