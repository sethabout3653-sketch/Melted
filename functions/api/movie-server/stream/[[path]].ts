import { scrapeMovieStreams, listMovieProviders, toClientStreams, toClientProviders, registerDefaultNodeProviders, registerExtraMovieProviders } from '../../../../src/server/x8rrMoviesEngine';
import { NODE_EXTRA_MOVIE_PROVIDERS } from '../../../../src/server/x8rrNodeProviders';
import { PSTREAM_SOURCE_PROVIDERS, PSTREAM_MOVIE_PROVIDERS } from '../../../../src/server/pstreamProviders';

// Cloudflare: register Hexa/VidLink/CineSrc/VidFast CDN providers (the
// local Express server does this in sethsrcEngine; CF had core only).
registerDefaultNodeProviders(NODE_EXTRA_MOVIE_PROVIDERS);
// P-Stream sources + embed scrapers (combos excluded: subrequest budget).
registerExtraMovieProviders([
  ...PSTREAM_SOURCE_PROVIDERS,
  ...PSTREAM_MOVIE_PROVIDERS.filter((p) => p.id.startsWith('pstream-embed-')),
]);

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
  try {
    if (parts[0] === 'movie' && parts[1]) {
      const streams = await scrapeMovieStreams('movie', decodeURIComponent(parts[1]), undefined, undefined, bypassCache, requestedProvider, { mode });
      return new Response(JSON.stringify({ streams: toClientStreams(streams), providers: toClientProviders(listMovieProviders()) }), { status: 200, headers: CORS_HEADERS });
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
      return new Response(JSON.stringify({ streams: toClientStreams(streams), providers: toClientProviders(listMovieProviders()) }), { status: 200, headers: CORS_HEADERS });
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
