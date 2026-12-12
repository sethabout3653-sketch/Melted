import { listMovieProvidersAsync, toClientProviders, registerDefaultNodeProviders, registerExtraMovieProviders } from '../../../src/server/x8rrMoviesEngine';
import { NODE_EXTRA_MOVIE_PROVIDERS } from '../../../src/server/x8rrNodeProviders';
import { PSTREAM_SOURCE_PROVIDERS, PSTREAM_MOVIE_PROVIDERS } from '../../../src/server/pstreamProviders';

// Cloudflare: register Hexa/VidLink/CineSrc/VidFast CDN providers.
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

export async function onRequest(context?: { request?: Request }): Promise<Response> {
  if (context?.request?.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  const providers = await listMovieProvidersAsync();
  return new Response(JSON.stringify({ providers: toClientProviders(providers) }), {
    status: 200,
    headers: CORS_HEADERS,
  });
}
