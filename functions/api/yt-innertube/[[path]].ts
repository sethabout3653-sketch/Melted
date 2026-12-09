import {
  browseYouTubeHome,
  extractYouTubeStreamsFastDetailed,
  getYouTubeShortsFeed,
  getYouTubeWatchData,
  pollYouTubeTvOAuth,
  proxyYouTubeCaptionVtt,
  proxyYouTubeMediaWeb,
  searchYouTubeVideos,
  startYouTubeTvOAuth,
} from '../../../src/server/youtubeInnertubeEngine';

const jsonHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
};

export async function onRequest(context: {
  request: Request;
  params?: { path?: string | string[] };
}): Promise<Response> {
  try {
    const url = new URL(context.request.url);
    const rawPath = context.params?.path
      ? Array.isArray(context.params.path)
        ? context.params.path.join('/')
        : context.params.path
      : url.pathname.replace(/^\/api\/yt-innertube\/?/, '');
    const route = rawPath.replace(/^\/+|\/+$/g, '').toLowerCase();

    if (route === 'home') {
      const category = url.searchParams.get('category') || 'all';
      const continuation = url.searchParams.get('continuation');
      const vd = url.searchParams.get('vd') || undefined;
      const data = await browseYouTubeHome(category, continuation, vd);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }

    if (route === 'search') {
      const q = url.searchParams.get('q') || '';
      const filter = url.searchParams.get('filter') || 'videos';
      const continuation = url.searchParams.get('continuation');
      const vd = url.searchParams.get('vd') || undefined;
      const data = await searchYouTubeVideos(q, filter, continuation, vd);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }

    if (route === 'shorts') {
      const topic = url.searchParams.get('topic') || '';
      const continuation = url.searchParams.get('continuation');
      const vd = url.searchParams.get('vd') || undefined;
      const data = await getYouTubeShortsFeed(topic, continuation, vd);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }

    if (route === 'watch') {
      const videoId = (url.searchParams.get('v') || '').trim();
      if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return new Response(JSON.stringify({ error: 'Invalid videoId' }), { status: 400, headers: jsonHeaders });
      }
      const continuation = url.searchParams.get('continuation');
      const vd = url.searchParams.get('vd') || undefined;
      const data = await getYouTubeWatchData(videoId, continuation, vd);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }

    if (route === 'extract') {
      const videoId = (url.searchParams.get('v') || '').trim();
      if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return new Response(JSON.stringify({ error: 'Invalid videoId' }), { status: 400, headers: jsonHeaders });
      }
      const refresh = url.searchParams.get('refresh') === '1' || url.searchParams.get('refresh') === 'true';
      const result = await extractYouTubeStreamsFastDetailed(videoId, undefined, refresh);
      return new Response(JSON.stringify(result), { status: result.success ? 200 : 502, headers: jsonHeaders });
    }

    if (route === 'proxy') {
      return await proxyYouTubeMediaWeb(context.request);
    }

    if (route === 'caption') {
      const rawUrl = url.searchParams.get('url') || '';
      if (!rawUrl) {
        return new Response(JSON.stringify({ error: 'Missing caption url' }), { status: 400, headers: jsonHeaders });
      }
      const vtt = await proxyYouTubeCaptionVtt(rawUrl);
      return new Response(vtt, {
        status: 200,
        headers: {
          'Content-Type': 'text/vtt; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    if (route === 'auth/start') {
      const data = await startYouTubeTvOAuth(fetch);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }

    if (route === 'auth/poll') {
      const body = await context.request.json().catch(() => ({}));
      const data = await pollYouTubeTvOAuth(body, fetch);
      return new Response(JSON.stringify(data), { status: 200, headers: jsonHeaders });
    }

    return new Response(JSON.stringify({ error: `Unknown yt-innertube route: ${route}` }), {
      status: 404,
      headers: jsonHeaders,
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: String(err?.message || 'Innertube worker error') }), {
      status: 502,
      headers: jsonHeaders,
    });
  }
}
