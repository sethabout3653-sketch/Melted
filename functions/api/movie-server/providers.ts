import { listMovieProvidersAsync, toClientProviders } from '../../../src/server/x8rrMoviesEngine';

// Fresh x8rr/movies clone is self-contained (upstream providers + pstream
// included internally).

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
