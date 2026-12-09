// Cloudflare Pages Function & Worker handler: YouTube video/audio stream proxy via /api/yt-stream
// Supports ?audio=1, ?pot= (BotGuard WebPO token), ?vd= (visitorData), and HTTP Range seeking.

import {
  resolveWithInvidiousEdge as resolveWithInvidious,
  resolveWithYoutubeiJsEdge as resolveWithYoutubeiJs,
  type YoutubePoContext,
} from '../utils/youtubeBoostEdge';
import {
  hasPrivateCobaltConfigured,
  isCobaltOnly,
  isCobaltTunnelUrl,
  lookupYoutubeOEmbedMetadata,
  resolveCobaltAudio,
  resolveCobaltVideo,
  resolveDirectAudioStream,
  resolvePipedAudioStream,
  type CobaltEnv,
} from '../../src/server/musicFallbackResolver';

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

async function resolveFastNonYoutubeAudioForId(
  videoId: string,
  hint?: { title?: string; artist?: string; duration?: number }
): Promise<ResolvedEdgeStream | null> {
  const meta =
    hint?.title
      ? { title: hint.title, artist: hint.artist || '' }
      : await lookupYoutubeOEmbedMetadata(videoId).catch(() => null);
  if (!meta?.title) return null;
  const direct = await resolveDirectAudioStream({
    title: meta.title,
    artist: meta.artist,
    duration: hint?.duration,
  }).catch(() => null);
  if (!direct?.url || direct.isHls) return null;
  return {
    url: direct.url,
    contentType: direct.contentType || 'audio/mp4',
  };
}

async function resolveEdgeYoutubeStream(
  videoId: string,
  audioOnly: boolean,
  forceRefresh: boolean,
  poContext?: YoutubePoContext,
  env?: CobaltEnv,
  audioHint?: { title?: string; artist?: string; duration?: number }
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

  // For audio=1, race fast cookie-less audio (Saavn 320kbps / SoundCloud via oEmbed or hint) concurrently with Cobalt/Edge Innertube
  const fastAudioPromise = audioOnly
    ? resolveFastNonYoutubeAudioForId(videoId, audioHint).catch(() => null)
    : Promise.resolve(null);

  if (hasPrivateCobaltConfigured(env)) {
    const cobaltPromise = (audioOnly
      ? resolveCobaltAudio(videoId, env)
      : resolveCobaltVideo(videoId, '720', env)
    ).catch(() => null);
    const [fastAudio, cobaltRes] = await Promise.all([fastAudioPromise, cobaltPromise]);
    if (fastAudio?.url) {
      edgeStreamCache.set(cacheKey, { ...fastAudio, expiresAt: Date.now() + 10 * 60_000 });
      return fastAudio;
    }
    if (cobaltRes?.url) {
      const out: ResolvedEdgeStream = {
        url: cobaltRes.url,
        contentType: cobaltRes.contentType || (audioOnly ? 'audio/mpeg' : 'video/mp4'),
      };
      if (!isCobaltTunnelUrl(cobaltRes.url)) {
        edgeStreamCache.set(cacheKey, { ...out, expiresAt: Date.now() + 5 * 60_000 });
      }
      return out;
    }
  }

  const [fastAudio, vr, piped, inv, yti] = await Promise.all([
    fastAudioPromise,
    isCobaltOnly(env) ? Promise.resolve(null) : resolveVrDirect(videoId, audioOnly, poContext).catch(() => null),
    audioOnly && !isCobaltOnly(env) ? resolvePipedAudioStream(videoId).catch(() => null) : Promise.resolve(null),
    isCobaltOnly(env) ? Promise.resolve(null) : resolveWithInvidious(videoId, edgeFetch, audioOnly).catch(() => null),
    isCobaltOnly(env) ? Promise.resolve(null) : resolveWithYoutubeiJs(videoId, edgeFetch, poContext, audioOnly).catch(() => null),
  ]);

  if (fastAudio?.url) {
    edgeStreamCache.set(cacheKey, { ...fastAudio, expiresAt: Date.now() + 10 * 60_000 });
    return fastAudio;
  }

  if (vr?.url) {
    edgeStreamCache.set(cacheKey, { ...vr, expiresAt: Date.now() + 15 * 60_000 });
    return vr;
  }

  if (piped?.url) {
    const out: ResolvedEdgeStream = { url: piped.url, contentType: piped.contentType || 'audio/mp4' };
    edgeStreamCache.set(cacheKey, { ...out, expiresAt: Date.now() + 10 * 60_000 });
    return out;
  }

  for (const candidate of [yti, inv]) {
    if (candidate?.streamUrl) {
      const check = await verifyEdgeStream(candidate.streamUrl);
      if (check.ok) {
        const out = {
          url: candidate.streamUrl,
          contentType: check.contentType,
          contentLength: check.contentLength,
        };
        edgeStreamCache.set(cacheKey, { ...out, expiresAt: Date.now() + 15 * 60_000 });
        return out;
      }
    }
  }

  return null;
}

export async function onRequest(context: { request: Request; env?: any; params?: any }) {
  const { request, env } = context;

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
  const hintTitle = (url.searchParams.get('title') || '').trim();
  const hintArtist = (url.searchParams.get('artist') || '').trim();
  const hintDuration = url.searchParams.get('duration') ? Number(url.searchParams.get('duration')) : undefined;
  const audioHint = hintTitle ? { title: hintTitle, artist: hintArtist, duration: hintDuration } : undefined;
  const poContext: YoutubePoContext | undefined = pot ? { poToken: pot, visitorData: vd || undefined } : undefined;

  try {
    let resolved = await resolveEdgeYoutubeStream(videoId, audioOnly, forceRefresh, poContext, env, audioHint);
    if (!resolved) {
      return new Response(JSON.stringify({ error: 'Unable to resolve stream URL' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const isTunnel = isCobaltTunnelUrl(resolved.url);

    if (request.method === 'HEAD') {
      const h: Record<string, string> = {
        'Content-Type': resolved.contentType,
        'Accept-Ranges': isTunnel ? 'none' : 'bytes',
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      };
      if (!isTunnel && resolved.contentLength) h['Content-Length'] = String(resolved.contentLength);
      return new Response(null, { status: 200, headers: h });
    }

    const baseHeaders: Record<string, string> = {
      'User-Agent': USER_AGENT,
      Referer: 'https://www.youtube.com/',
      Accept: '*/*',
    };
    const range = request.headers.get('range');
    const reqHeaders: Record<string, string> =
      range && !isTunnel ? { ...baseHeaders, Range: range } : baseHeaders;

    let fetchRes = await fetch(resolved.url, { headers: reqHeaders, redirect: 'follow' });
    if ([400, 403, 404, 410, 416, 500, 502].includes(fetchRes.status) && !forceRefresh) {
      edgeStreamCache.delete(`${videoId}:${audioOnly ? 'a' : 'v'}`);
      resolved = await resolveEdgeYoutubeStream(videoId, audioOnly, true, poContext, env, audioHint);
      if (resolved) {
        const retryTunnel = isCobaltTunnelUrl(resolved.url);
        const retryHeaders = range && !retryTunnel ? { ...baseHeaders, Range: range } : baseHeaders;
        fetchRes = await fetch(resolved.url, { headers: retryHeaders, redirect: 'follow' });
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

    const rawCt = String(fetchRes.headers.get('content-type') || '').trim();
    const effectiveCt =
      !rawCt || rawCt.toLowerCase().startsWith('application/octet-stream')
        ? resolved?.contentType || (audioOnly ? 'audio/mpeg' : 'video/mp4')
        : rawCt;
    const isResolvedTunnel = resolved ? isCobaltTunnelUrl(resolved.url) : isTunnel;

    const outHeaders = new Headers({
      'Content-Type': effectiveCt,
      'Accept-Ranges':
        fetchRes.status === 206
          ? 'bytes'
          : isResolvedTunnel
            ? 'none'
            : fetchRes.headers.get('accept-ranges') || 'bytes',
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