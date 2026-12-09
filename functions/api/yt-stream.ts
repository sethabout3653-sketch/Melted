import { extractYouTubeStreamsFastDetailed } from '../../src/server/youtubeInnertubeEngine';

export async function onRequest(context: {
  request: Request;
  env?: Record<string, any>;
  params?: Record<string, string>;
}): Promise<Response> {
  try {
    const url = new URL(context.request.url);
    const videoId = (url.searchParams.get('v') || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return new Response(JSON.stringify({ error: 'Invalid videoId' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const audioOnly = url.searchParams.get('audio') === '1' || url.searchParams.get('audio') === 'true';
    const refresh = url.searchParams.get('refresh') === '1' || url.searchParams.get('refresh') === 'true';
    const extracted = await extractYouTubeStreamsFastDetailed(videoId, undefined, refresh);
    if (!extracted.success || !extracted.stream) {
      return new Response(JSON.stringify({ error: extracted.reason || 'Stream extraction failed' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const stream = extracted.stream;
    const targetUrl = audioOnly
      ? stream.bestAudioStream?.url || stream.hlsUrl || stream.muxedStreams?.[0]?.url
      : stream.hlsUrl || stream.muxedStreams?.[0]?.url || stream.adaptiveVideoStreams?.[0]?.url;

    if (!targetUrl) {
      return new Response(JSON.stringify({ error: 'No playable stream URL found' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const forwardHeaders = new Headers({
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    });
    const range = context.request.headers.get('range');
    if (range) forwardHeaders.set('Range', range);

    const upstream = await fetch(targetUrl, {
      method: context.request.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: forwardHeaders,
    });

    const outHeaders = new Headers(upstream.headers);
    outHeaders.set('Access-Control-Allow-Origin', '*');
    outHeaders.set('Cache-Control', 'no-transform, no-store');

    return new Response(context.request.method === 'HEAD' ? null : upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders,
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: String(err?.message || 'YouTube stream failed') }), {
      status: 502,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}
