import { extractYouTubeStreamsFastDetailed } from '../../src/server/youtubeInnertubeEngine';
import {
  hasPrivateCobaltConfigured,
  resolveCobaltAudio,
  resolveNonYoutubeFallbackAudio,
  resolvePipedAudioStream,
  verifyAudioStreamUrl,
} from '../../src/server/musicFallbackResolver';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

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
    const titleHint = (url.searchParams.get('title') || '').trim();
    const artistHint = (url.searchParams.get('artist') || '').trim();
    const durationHint = url.searchParams.get('duration') ? Number(url.searchParams.get('duration')) : undefined;

    let targetUrl: string | null = null;
    let contentTypeHint = audioOnly ? 'audio/mp4' : 'video/mp4';

    if (audioOnly) {
      // 1. Try verified progressive m4a/mp4 stream from Piped
      const pipedAudio = await resolvePipedAudioStream(videoId).catch(() => null);
      if (pipedAudio?.url && !/\.m3u8(\?|$)/i.test(pipedAudio.url)) {
        targetUrl = pipedAudio.url;
        contentTypeHint = pipedAudio.contentType || 'audio/mp4';
      }

      // 2. Try verified SoundCloud / Saavn direct MP3/AAC fallback when track title is provided
      if (!targetUrl && titleHint) {
        const directFallback = await resolveNonYoutubeFallbackAudio({
          title: titleHint,
          artist: artistHint,
          duration: durationHint,
        }).catch(() => null);
        if (directFallback?.streamUrl && !directFallback.isHls) {
          if (directFallback.streamUrl.startsWith('/api/music/stream')) {
            const parsedProxy = new URL(directFallback.streamUrl, url.origin);
            const rawUpstream = parsedProxy.searchParams.get('u');
            const rawCt = parsedProxy.searchParams.get('ct');
            if (rawUpstream && !/\.m3u8(\?|$)/i.test(rawUpstream)) {
              targetUrl = rawUpstream;
              contentTypeHint = rawCt || 'audio/mpeg';
            }
          } else if (!/\.m3u8(\?|$)/i.test(directFallback.streamUrl)) {
            targetUrl = directFallback.streamUrl;
            contentTypeHint = 'audio/mpeg';
          }
        }
      }

      // 3. Try private Cobalt if configured
      if (!targetUrl && hasPrivateCobaltConfigured(context.env)) {
        const cobalt = await resolveCobaltAudio(videoId, context.env).catch(() => null);
        if (cobalt?.url) {
          targetUrl = cobalt.url;
          contentTypeHint = cobalt.contentType || 'audio/mpeg';
        }
      }
    }

    // 4. Fallback to general Piped extraction (strictly excluding .m3u8 when audioOnly=1)
    if (!targetUrl) {
      const extracted = await extractYouTubeStreamsFastDetailed(videoId, undefined, refresh);
      if (extracted.success && extracted.stream) {
        const stream = extracted.stream;
        const candidate = audioOnly
          ? stream.bestAudioStream?.url ||
            stream.muxedStreams?.find((s: any) => s?.url && !/\.m3u8(\?|$)/i.test(s.url))?.url
          : stream.muxedStreams?.find((s: any) => s?.url)?.url ||
            stream.hlsUrl ||
            stream.adaptiveVideoStreams?.[0]?.url;
        if (candidate && (!audioOnly || !/\.m3u8(\?|$)/i.test(candidate))) {
          const ok = audioOnly ? await verifyAudioStreamUrl(candidate) : true;
          if (ok) targetUrl = candidate;
        }
      }
    }

    if (!targetUrl) {
      return new Response(JSON.stringify({ error: 'No playable stream URL found' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const parsedTarget = new URL(targetUrl);
    const baseHeaders = new Headers({ 'User-Agent': UA, Accept: '*/*' });
    if (parsedTarget.hostname.endsWith('sndcdn.com') || parsedTarget.hostname.endsWith('soundcloud.com')) {
      baseHeaders.set('Referer', 'https://soundcloud.com/');
      baseHeaders.set('Origin', 'https://soundcloud.com');
    }

    const forwardHeaders = new Headers(baseHeaders);
    const range = context.request.headers.get('range');
    if (range) forwardHeaders.set('Range', range);

    let upstream = await fetch(targetUrl, {
      method: context.request.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: forwardHeaders,
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });

    if ((upstream.status === 416 || upstream.status === 403 || upstream.status === 400) && range) {
      try { await upstream.body?.cancel(); } catch {}
      upstream = await fetch(targetUrl, {
        method: context.request.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: baseHeaders,
        redirect: 'follow',
        signal: AbortSignal.timeout(15000),
      });
    }

    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    if ((!upstream.ok && upstream.status !== 206) || ct.includes('text/html') || ct.includes('application/json')) {
      try { await upstream.body?.cancel(); } catch {}
      return new Response(JSON.stringify({ error: `Upstream rejected stream (${upstream.status})` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const outHeaders = new Headers(upstream.headers);
    if (!outHeaders.get('content-type') || outHeaders.get('content-type') === 'application/octet-stream') {
      outHeaders.set('Content-Type', contentTypeHint);
    }
    outHeaders.set('Access-Control-Allow-Origin', '*');
    outHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');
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
