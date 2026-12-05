import { scrapeMovieCaptions } from '../../../../src/server/x8rrMoviesEngine';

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
    : url.pathname.replace(/^\/api\/movie-server\/subtitles\/?/, '');

  const parts = rawPath.split('/').filter(Boolean);
  try {
    if (parts[0] === 'movie' && parts[1]) {
      const captions = await scrapeMovieCaptions('movie', decodeURIComponent(parts[1]));
      return new Response(JSON.stringify({ captions }), { status: 200, headers: CORS_HEADERS });
    }
    if (parts[0] === 'tv' && parts[1] && parts[2] && parts[3]) {
      const captions = await scrapeMovieCaptions(
        'tv',
        decodeURIComponent(parts[1]),
        decodeURIComponent(parts[2]),
        decodeURIComponent(parts[3])
      );
      return new Response(JSON.stringify({ captions }), { status: 200, headers: CORS_HEADERS });
    }
    return new Response(JSON.stringify({ error: 'Invalid subtitles path' }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Subtitles lookup failed' }), {
      status: 500,
      headers: CORS_HEADERS,
    });
  }
}
