import { listMovieProviders, registerExtraMovieProviders } from '../../../src/server/x8rrMoviesEngine';
import { PSTREAM_MOVIE_PROVIDERS } from '../../../src/server/pstreamProviders';

registerExtraMovieProviders(PSTREAM_MOVIE_PROVIDERS);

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
  return new Response(JSON.stringify({ providers: listMovieProviders() }), {
    status: 200,
    headers: CORS_HEADERS,
  });
}
