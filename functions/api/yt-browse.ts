import { browseYouTubeHome, searchYouTubeVideos } from '../../src/server/youtubeInnertubeEngine';

export async function onRequest(context: { request: Request }): Promise<Response> {
  try {
    const url = new URL(context.request.url);
    const q = url.searchParams.get('q')?.trim();
    const category = url.searchParams.get('category') || 'all';
    const filter = url.searchParams.get('filter') || 'videos';
    const continuation = url.searchParams.get('continuation');
    const vd = url.searchParams.get('vd') || undefined;

    const data = q
      ? await searchYouTubeVideos(q, filter, continuation, vd)
      : await browseYouTubeHome(category, continuation, vd);

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: String(err?.message || 'Browse failed') }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }
}
