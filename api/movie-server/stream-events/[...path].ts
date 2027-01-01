import { scrapeMovieStreams, listMovieProviders, toClientStreams, toClientProviders, type ScrapeProgressEvent } from '../../../src/server/providers';

export const config = {
  maxDuration: 60,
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

  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
  const url = new URL(req.url || '/', `${proto}://${host}`);
  const rawPath = url.pathname.replace(/^\/api\/movie-server\/stream-events\/?/, '');
  const parts = rawPath.split('/').filter(Boolean);
  const isMovie = parts[0] === 'movie' && Boolean(parts[1]);
  const isTv = parts[0] === 'tv' && Boolean(parts[1]) && Boolean(parts[2]) && Boolean(parts[3]);

  if (!isMovie && !isTv) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'Invalid movie stream-events path' }));
  }

  const bypassCache = url.searchParams.get('refresh') === '1';
  const requestedProvider = url.searchParams.get('provider') || url.searchParams.get('server') || undefined;
  const rawMode = (url.searchParams.get('mode') || 'auto').trim().toLowerCase();
  const mode: 'auto' | 'pstream' | 'fallback' =
    rawMode === 'pstream' || rawMode === 'fallback' ? rawMode : 'auto';

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
  res.setHeader('Connection', 'keep-alive');

  let closed = false;
  req.on('close', () => {
    closed = true;
  });

  const sendEvent = (event: string, payload: unknown) => {
    if (closed) return;
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      closed = true;
    }
  };

  const keepAlive = setInterval(() => {
    if (!closed) {
      try {
        res.write(': ping\n\n');
      } catch {
        closed = true;
      }
    }
  }, 12000);

  try {
    let partialSent = false;
    const streams = await scrapeMovieStreams(
      isTv ? 'tv' : 'movie',
      decodeURIComponent(parts[1]),
      isTv ? decodeURIComponent(parts[2]) : undefined,
      isTv ? decodeURIComponent(parts[3]) : undefined,
      bypassCache,
      requestedProvider,
      {
        mode,
        onProgress: (evt: ScrapeProgressEvent) => {
          sendEvent('status', evt);
        },
        onPartialStreams: (partialStreams) => {
          if (partialStreams.length > 0) {
            partialSent = true;
            sendEvent('streams', { streams: toClientStreams(partialStreams), partial: true });
          }
        },
      }
    );
    sendEvent('done', { streams: toClientStreams(streams), partialSent, providers: toClientProviders(listMovieProviders()) });
  } catch {
    sendEvent('error', { error: 'Stream resolution failed' });
  } finally {
    clearInterval(keepAlive);
    if (!closed) {
      try {
        res.end();
      } catch {}
    }
  }
}
