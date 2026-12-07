// Cloudflare Pages Function & Worker handler: YouTube video/audio stream proxy via /api/yt-stream
// Supports ?audio=1, ?pot= (BotGuard WebPO token), ?vd= (visitorData), and HTTP Range seeking.

import {
  resolveWithInvidiousEdge as resolveWithInvidious,
  resolveWithYoutubeiJsEdge as resolveWithYoutubeiJs,
  type YoutubePoContext,
} from '../utils/youtubeBoostEdge';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface ResolvedEdgeStream {
  url: string;
  contentType: string;
  contentLength?: number;
}

const edgeStreamCache = new Map<string, ResolvedEdgeStream & { expiresAt: number }>();

async function verifyEdgeStream(streamUrl: string): Promise<{
  ok: boolean;
  contentType: string;
  contentLength?: number;
}> {
  try {
    const res = await fetch(streamUrl, {
      method: 'GET',
      headers: {
        Range: 'bytes=0-127',
        'User-Agent': USER_AGENT,
        Referer: 'https://www.youtube.com/',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status !== 200 && res.status !== 206) {
      return { ok: false, contentType: 'audio/mp4' };
    }
    const ct = String(res.headers.get('content-type') || 'video/mp4').split(';')[0].trim();
    const isMedia =
      ct.startsWith('audio/') || ct.startsWith('video/') || ct === 'application/octet-stream';
    if (!isMedia) return { ok: false, contentType: ct };
    const contentRange = String(res.headers.get('content-range') || '');
    const totalMatch = contentRange.match(/\/(\d+)$/);
    const totalLen = totalMatch
      ? Number(totalMatch[1])
      : res.headers.get('content-length')
        ? Number(res.headers.get('content-length'))
        : undefined;
    try {
      await res.body?.cancel();
    } catch {}
    return { ok: true, contentType: ct, contentLength: totalLen };
  } catch {
    return { ok: false, contentType: 'audio/mp4' };
  }
}

async function resolveVrDirect(
  videoId: string,
  audioOnly: boolean,
  poContext?: YoutubePoContext
): Promise<ResolvedEdgeStream | null> {
  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
        ...(poContext?.visitorData ? { 'X-Goog-Visitor-Id': poContext.visitorData } : {}),
      },
      body: JSON.stringify({
        videoId,
        ...(poContext?.poToken ? { serviceIntegrityDimensions: { poToken: poContext.poToken } } : {}),
        context: {
          client: {
            clientName: 'ANDROID_VR',
            clientVersion: '1.60.19',
            deviceMake: 'Oculus',
            deviceModel: 'Quest 3',
            osName: 'Android',
            osVersion: '12L',
            hl: 'en',
            gl: 'US',
            ...(poContext?.visitorData ? { visitorData: poContext.visitorData } : {}),
          },
        },
      }),
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const vrJson = (await res.json()) as Record<string, any>;
    if (vrJson?.playabilityStatus?.status !== 'OK') return null;

    const adaptive = Array.isArray(vrJson?.streamingData?.adaptiveFormats)
      ? vrJson.streamingData.adaptiveFormats
      : [];
    const formats = Array.isArray(vrJson?.streamingData?.formats) ? vrJson.streamingData.formats : [];

    const pick = audioOnly
      ? adaptive.find((f: any) => f?.url && String(f.mimeType || '').includes('audio/mp4')) ||
        adaptive.find((f: any) => f?.url && String(f.mimeType || '').startsWith('audio/')) ||
        formats.find((f: any) => f?.url && String(f.mimeType || '').includes('video/mp4')) ||
        formats.find((f: any) => f?.url)
      : formats.find((f: any) => f?.url && String(f.mimeType || '').includes('video/mp4')) ||
        formats.find((f: any) => f?.url);

    if (!pick?.url) return null;
    const check = await verifyEdgeStream(String(pick.url));
    if (!check.ok) return null;
    return {
      url: String(pick.url),
      contentType: check.contentType || String(pick.mimeType || (audioOnly ? 'audio/mp4' : 'video/mp4')),
      contentLength: check.contentLength,
    };
  } catch {
    return null;
  }
}

async function resolveEdgeYoutubeStream(
  videoId: string,
  audioOnly: boolean,
  forceRefresh: boolean,
  poContext?: YoutubePoContext
): Promise<ResolvedEdgeStream | null> {
  const cacheKey = `${videoId}:${audioOnly ? 'a' : 'v'}`;
  if (!forceRefresh) {
    const hit = edgeStreamCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return { url: hit.url, contentType: hit.contentType, contentLength: hit.contentLength };
    }
  } else {
    edgeStreamCache.delete(cacheKey);
  }

  const edgeFetch: typeof fetch = (input, init) => fetch(input, init);

  // Strategy 1: If we have a WebPO token, try Innertube + ANDROID_VR directly first (fast)
  if (poContext?.poToken) {
    const vr = await resolveVrDirect(videoId, audioOnly, poContext);
    if (vr) {
      edgeStreamCache.set(cacheKey, { ...vr, expiresAt: Date.now() + 15 * 60_000 });
      return vr;
    }
    const yti = await resolveWithYoutubeiJs(videoId, edgeFetch, poContext, audioOnly);
    if (yti?.streamUrl) {
      const check = await verifyEdgeStream(yti.streamUrl);
      if (check.ok) {
        const out = { url: yti.streamUrl, contentType: check.contentType, contentLength: check.contentLength };
        edgeStreamCache.set(cacheKey, { ...out, expiresAt: Date.now() + 15 * 60_000 });
        return out;
      }
    }
  }

  // Strategy 2: Invidious public extractors (skips YouTube datacenter bot-checks)
  const inv = await resolveWithInvidious(videoId, edgeFetch, audioOnly);
  if (inv?.streamUrl) {
    const check = await verifyEdgeStream(inv.streamUrl);
    if (check.ok) {
      const out = { url: inv.streamUrl, contentType: check.contentType, contentLength: check.contentLength };
      edgeStreamCache.set(cacheKey, { ...out, expiresAt: Date.now() + 15 * 60_000 });
      return out;
    }
  }

  // Strategy 3: ANDROID_VR direct without PO token
  const vrFallback = await resolveVrDirect(videoId, audioOnly, poContext);
  if (vrFallback) {
    edgeStreamCache.set(cacheKey, { ...vrFallback, expiresAt: Date.now() + 15 * 60_000 });
    return vrFallback;
  }

  // Strategy 4: youtubei.js multi-client direct formats (IOS / TV / MWEB)
  const ytiFallback = await resolveWithYoutubeiJs(videoId, edgeFetch, poContext, audioOnly);
  if (ytiFallback?.streamUrl) {
    const check = await verifyEdgeStream(ytiFallback.streamUrl);
    if (check.ok) {
      const out = {
        url: ytiFallback.streamUrl,
        contentType: check.contentType,
        contentLength: check.contentLength,
      };
      edgeStreamCache.set(cacheKey, { ...out, expiresAt: Date.now() + 15 * 60_000 });
      return out;
    }
  }

  return null;
}

export async function onRequest(context: { request: Request; env: any; params: any }) {
  const { request } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    });
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405 });
  }

  const url = new URL(request.url);
  const videoId = (url.searchParams.get('v') || '').trim();
  if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
    return new Response(JSON.stringify({ error: 'Invalid videoId' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  const forceRefresh =
    url.searchParams.get('refresh') === '1' || url.searchParams.get('refresh') === 'true';
  const audioOnly =
    url.searchParams.get('audio') === '1' || url.searchParams.get('audio') === 'true';
  const pot = (url.searchParams.get('pot') || '').trim();
  const vd = (url.searchParams.get('vd') || '').trim();
  const poContext: YoutubePoContext | undefined = pot ? { poToken: pot, visitorData: vd || undefined } : undefined;

  try {
    let resolved = await resolveEdgeYoutubeStream(videoId, audioOnly, forceRefresh, poContext);
    if (!resolved) {
      return new Response(JSON.stringify({ error: 'Unable to resolve stream URL' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    if (request.method === 'HEAD') {
      const h: Record<string, string> = {
        'Content-Type': resolved.contentType,
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      };
      if (resolved.contentLength) h['Content-Length'] = String(resolved.contentLength);
      return new Response(null, { status: 200, headers: h });
    }

    const reqHeaders: Record<string, string> = {
      'User-Agent': USER_AGENT,
      Referer: 'https://www.youtube.com/',
      Accept: '*/*',
    };
    const range = request.headers.get('range');
    if (range) reqHeaders['Range'] = range;

    let fetchRes = await fetch(resolved.url, { headers: reqHeaders });
    if ((fetchRes.status === 403 || fetchRes.status === 410) && !forceRefresh) {
      resolved = await resolveEdgeYoutubeStream(videoId, audioOnly, true, poContext);
      if (resolved) {
        fetchRes = await fetch(resolved.url, { headers: reqHeaders });
      }
    }

    if (!fetchRes.ok && fetchRes.status !== 206) {
      return new Response(
        JSON.stringify({ error: 'Stream fetch failed', status: fetchRes.status }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        }
      );
    }

    const outHeaders = new Headers({
      'Content-Type': fetchRes.headers.get('content-type') || resolved?.contentType || (audioOnly ? 'audio/mp4' : 'video/mp4'),
      'Accept-Ranges': fetchRes.headers.get('accept-ranges') || 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-transform, no-store',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    const cl = fetchRes.headers.get('content-length');
    if (cl) outHeaders.set('Content-Length', cl);
    const cr = fetchRes.headers.get('content-range');
    if (cr) outHeaders.set('Content-Range', cr);

    return new Response(fetchRes.body, {
      status: fetchRes.status,
      statusText: fetchRes.statusText,
      headers: outHeaders,
    });
  } catch (err: any) {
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