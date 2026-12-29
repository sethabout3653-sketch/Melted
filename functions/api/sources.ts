import { listMovieProviders, listMovieSourcesAsync } from '../../src/server/x8rrMoviesEngine';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Content-Type': 'application/json',
};

// Live list of every configured server (provider) ID and name.
export async function onRequest(context?: { request?: Request }): Promise<Response> {
  if (context?.request?.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  let sources: Array<{ id: string; name: string }>;
  try {
    sources = await listMovieSourcesAsync();
  } catch {
    sources = listMovieProviders().map(({ id, name }) => ({ id, name }));
  }
  return new Response(JSON.stringify({ sources, providers: sources }), {
    status: 200,
    headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' },
  });
}
