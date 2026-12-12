import { listMovieProvidersAsync, toClientProviders, registerDefaultNodeProviders } from '../../../src/server/x8rrMoviesEngine';
import { NODE_EXTRA_MOVIE_PROVIDERS } from '../../../src/server/x8rrNodeProviders';

// Cloudflare: register Hexa/VidLink/CineSrc/VidFast CDN providers.
registerDefaultNodeProviders(NODE_EXTRA_MOVIE_PROVIDERS);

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
