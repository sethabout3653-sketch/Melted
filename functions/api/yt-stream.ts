// Cloudflare Pages Function: YouTube video stream proxy via /api/yt-stream
// Mirrors the Express server.ts handler but uses Cloudflare-native fetch
// and the youtubei.js cf-worker build (retrieve_player:false).

import Innertube from 'youtubei.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export async function onRequest(context: { request: Request; env: any; params: any }) {
  const { request } = context;

  const url = new URL(request.url);
  const videoId = (url.searchParams.get('v') || '').trim();
  const forceRefresh =
    url.searchParams.get('refresh') === '1' || url.searchParams.get('refresh') === 'true';

  // Validate videoId
  if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
    return new Response(JSON.stringify({ error: 'Invalid videoId' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  // Only allow GET/HEAD
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405 });
  }

  try {
    // Initialize Innertube (cf-worker, signed-out, no PO token/cookies)
    let yt: Innertube.Innertube;
    try {
      yt = await Innertube.create({
        fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
        cache: new (Innertube as any).UniversalCache(false),
        generate_session_locally: true,
        retrieve_player: false,
        client_type: 'WEB',
        lang: 'en',
        location: 'US',
      });
    } catch (e) {
      console.error('Innertube init failed:', e);
      return new Response(JSON.stringify({ error: 'YouTube Innertube init failed' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    // --- Strategy 0: Invidious public API extractor (skips bot-check HTML) ---
    let resolved: { url: string; contentType: string; contentLength?: number } | null = null;
    const invidiousInstances = [
      'https://inv.nadeko.net',
      'https://invidious.nerdvpn.de',
      'https://yt.chocolatemoo53.com',
      'https://invidious.tiekoetter.com',
      'https://yewtu.be',
    ];
    try {
      resolved = await Promise.any(
        invidiousInstances.map(async (base) => {
          const res = await fetch(`${base}/api/v1/videos/${encodeURIComponent(videoId)}`, {
            headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
          });
          if (!res.ok) throw new Error(`Invidious ${res.status}`);
          const raw = await res.text();
          if (!raw || /^\s*</.test(raw)) throw new Error('Invidious returned HTML');
          const data = JSON.parse(raw) as any;
          const fs = Array.isArray(data?.formatStreams) ? data.formatStreams : [];
          const muxed =
            fs.find((v: any) => v?.url && /video\/mp4/i.test(String(v?.type || ''))) ||
            fs.find((v: any) => v?.url);
          if (!muxed?.url) throw new Error('No muxed Invidious stream');
          const mediaUrl = String(muxed.url).startsWith('/') ? `${base}${muxed.url}` : String(muxed.url);
          return {
            url: mediaUrl,
            contentType: String(muxed.type || 'video/mp4'),
          };
        })
      );
    } catch {}

    // --- Strategy 1: ANDROID_VR-style getBasicInfo fallback ---
    if (!resolved) {
      try {
        const info = await yt.getBasicInfo(videoId, { client: 'ANDROID_VR' as any });
      const playability = info.playability_status?.status;
      if (playability && playability === 'OK') {
        const formats = info.streaming_data?.formats || [];
        const bestMuxed = formats.find(
          (f: any) =>
            f.hasVideo &&
            f.hasAudio &&
            f.url &&
            String(f.mimeType || '').includes('video/mp4')
        );
        if (bestMuxed?.url) {
          resolved = {
            url: bestMuxed.url,
            contentType: bestMuxed.mimeType || 'video/mp4',
            contentLength: bestMuxed.contentLength,
          };
        }
      }
      } catch {}
    }

    // --- Strategy 2: getVideoByID ---
    if (!resolved) {
      try {
        const streaming = await yt.getVideoByID(videoId);
        const formats = streaming?.streaming_data?.formats || [];
        const best = formats.find(
          (f: any) =>
            f.hasVideo &&
            f.hasAudio &&
            f.url &&
            String(f.mimeType || '').includes('video/mp4')
        );
        if (best?.url) {
          resolved = {
            url: best.url,
            contentType: best.mimeType || 'video/mp4',
            contentLength: best.contentLength,
          };
        }
      } catch {}
    }

    // --- Strategy 3: Fallback — return error ---
    if (!resolved) {
      return new Response(JSON.stringify({ error: 'Unable to resolve stream URL' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    // HEAD request — just return headers
    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: {
          'Content-Type': resolved.contentType,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(resolved.contentLength || 0),
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    // Fetch the actual video stream
    const fetchRes = await fetch(resolved.url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: '*/*',
      },
    });

    if (!fetchRes.ok) {
      return new Response(JSON.stringify({ error: 'Stream fetch failed', status: fetchRes.status }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const contentType = fetchRes.headers.get('content-type') || resolved.contentType;
    const contentLength =
      fetchRes.headers.get('content-length') || String(resolved.contentLength || 0);

    return new Response(fetchRes.body, {
      status: fetchRes.status,
      statusText: fetchRes.statusText,
      headers: {
        'Content-Type': contentType || resolved.contentType,
        'Accept-Ranges': 'bytes',
        'Content-Length': contentLength,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-transform, no-store',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      },
    });
  } catch (err: any) {
    console.error('Unhandled yt-stream error:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Internal server error' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}

export const config = {
  maxDuration: 120,
  staleWhileRevalidate: 0,
};