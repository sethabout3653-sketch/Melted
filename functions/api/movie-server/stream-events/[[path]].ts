import { scrapeMovieStreams, listMovieProviders, toClientStreams, toClientProviders, getDirectEmbedPayloadForProvider, type ScrapeProgressEvent } from '../../../../src/server/x8rrMoviesEngine';

// Fresh x8rr/movies clone is self-contained (upstream providers + pstream
// included internally); edge full scans are subsetted in the engine.

const SSE_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-store, no-transform',
  Connection: 'keep-alive',
};

export async function onRequest(context: {
  request: Request;
  params?: { path?: string | string[] };
}): Promise<Response> {
  const { request } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: SSE_HEADERS });
  }
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  const url = new URL(request.url);
  const rawPath = context.params?.path
    ? Array.isArray(context.params.path)
      ? context.params.path.join('/')
      : context.params.path
    : url.pathname.replace(/^\/api\/movie-server\/stream-events\/?/, '');

  const parts = rawPath.split('/').filter(Boolean);
  const isMovie = parts[0] === 'movie' && Boolean(parts[1]);
  const isTv = parts[0] === 'tv' && Boolean(parts[1]) && Boolean(parts[2]) && Boolean(parts[3]);

  if (!isMovie && !isTv) {
    return new Response(JSON.stringify({ error: 'Invalid movie stream-events path' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  const bypassCache = url.searchParams.get('refresh') === '1';
  const requestedProvider = url.searchParams.get('provider') || url.searchParams.get('server') || undefined;
  const rawMode = (url.searchParams.get('mode') || 'auto').trim().toLowerCase();
  const mode: 'auto' | 'pstream' | 'fallback' =
    rawMode === 'pstream' || rawMode === 'fallback' ? rawMode : 'auto';
  const forceServer = url.searchParams.get('force') === 'server';

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  let closed = false;

  const writeChunk = (text: string) => {
    if (closed) return;
    writer.write(encoder.encode(text)).catch(() => {
      closed = true;
    });
  };

  const sendEvent = (event: string, payload: unknown) => {
    writeChunk(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const closeStream = () => {
    if (closed) return;
    closed = true;
    writer.close().catch(() => {});
  };

  const keepAlive = setInterval(() => {
    if (!closed) writeChunk(': ping\n\n');
  }, 12000);

  void (async () => {
    try {
      // cfProtected source (VidSrc): direct-embed payload, no upstream fetch.
      if (!forceServer && requestedProvider === 'vidsrc') {
        const payload = getDirectEmbedPayloadForProvider(
          'vidsrc',
          isTv ? 'tv' : 'movie',
          decodeURIComponent(parts[1]),
          isTv ? decodeURIComponent(parts[2]) : undefined,
          isTv ? decodeURIComponent(parts[3]) : undefined,
          {
            color: url.searchParams.get('color') || undefined,
            autoplay: url.searchParams.get('autoplay') || undefined,
            subLang: url.searchParams.get('sub_lang') || undefined,
          }
        );
        if (payload) {
          sendEvent('direct-embed', payload);
          sendEvent('done', { streams: [], partialSent: false, providers: toClientProviders(listMovieProviders()) });
          return;
        }
      }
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
          signal: request.signal,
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
      closeStream();
    }
  })();

  return new Response(readable, { status: 200, headers: SSE_HEADERS });
}
