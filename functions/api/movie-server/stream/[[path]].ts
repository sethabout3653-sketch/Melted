import { scrapeMovieStreams, listMovieProviders, toClientStreams, toClientProviders } from '../../../../src/server/x8rrMoviesEngine';

// Fresh x8rr/movies clone is self-contained (upstream providers + pstream
// included internally); edge full scans are subsetted in the engine for
// the Cloudflare subrequest budget.

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Content-Type': 'application/json',
};

export async function onRequest(context: {
  request: Request;
  params?: { path?: string | string[] };
}): Promise<Response> {
  const { request } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const rawPath = context.params?.path
    ? Array.isArray(context.params.path)
      ? context.params.path.join('/')
      : context.params.path
    : url.pathname.replace(/^\/api\/movie-server\/stream\/?/, '');

  const parts = rawPath.split('/').filter(Boolean);
  const bypassCache = url.searchParams.get('refresh') === '1';
  const requestedProvider = url.searchParams.get('provider') || url.searchParams.get('server') || undefined;
  const rawMode = (url.searchParams.get('mode') || 'auto').trim().toLowerCase();
  const mode: 'auto' | 'pstream' | 'fallback' =
    rawMode === 'pstream' || rawMode === 'fallback' ? rawMode : 'auto';

  // Edge Cache API (free, per-PoP): cache successful scoped-job responses
  // for 5 minutes so repeat plays of the same title/provider cost zero
  // upstream subrequests. Signed stream URLs expire fast, hence the short
  // TTL; refresh=1 always bypasses. Guarded — no-op where unavailable.
  const edgeCache: any = (() => {
    try {
      return ((globalThis as any).caches?.default as any) || null;
    } catch {
      return null;
    }
  })();
  const cacheKeyUrl = new URL(url.toString());
  cacheKeyUrl.searchParams.delete('refresh');
  const cacheReq = new Request(cacheKeyUrl.toString(), { method: 'GET' });
  if (!bypassCache && edgeCache) {
    try {
      const hit = await edgeCache.match(cacheReq);
      if (hit) return hit;
    } catch {}
  }
  const jsonResponse = async (streams: Awaited<ReturnType<typeof scrapeMovieStreams>>) => {
    const res = new Response(JSON.stringify({ streams: toClientStreams(streams), providers: toClientProviders(listMovieProviders()) }), {
      status: 200,
      headers: { ...CORS_HEADERS, 'Cache-Control': 'public, max-age=300' },
    });
    if (!bypassCache && edgeCache && streams.length > 0) {
      try {
        await edgeCache.put(cacheReq, res.clone());
      } catch {}
    }
    return res;
  };

  try {
    if (parts[0] === 'movie' && parts[1]) {
      const streams = await scrapeMovieStreams('movie', decodeURIComponent(parts[1]), undefined, undefined, bypassCache, requestedProvider, { mode });
      return jsonResponse(streams);
    }
    if (parts[0] === 'tv' && parts[1] && parts[2] && parts[3]) {
      const streams = await scrapeMovieStreams(
        'tv',
        decodeURIComponent(parts[1]),
        decodeURIComponent(parts[2]),
        decodeURIComponent(parts[3]),
        bypassCache,
        requestedProvider,
        { mode }
      );
      return jsonResponse(streams);
    }
    return new Response(JSON.stringify({ error: 'Invalid movie stream path' }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Scrape failed' }), {
      status: 500,
      headers: CORS_HEADERS,
    });
  }
}
