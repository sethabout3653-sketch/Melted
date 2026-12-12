export interface ExtractedYouTubeStreamResponse {
  videoId?: string;
  success: boolean;
  stream?: any;
  streamUrl?: string;
  audioUrl?: string;
  hlsUrl?: string;
  title?: string;
  author?: string;
  thumbnail?: string;
  lengthSeconds?: number;
  isLive?: boolean;
  mimeType?: string;
  width?: number;
  height?: number;
  qualityLabel?: string;
  itag?: number;
  clientUsed?: string;
  reason?: string;
  updatedCredentials?: any;
  muxedStreams?: any[];
  adaptiveVideoStreams?: any[];
  bestAudioStream?: any;
  captions?: any[];
  videoDetails?: any;
}

export interface YoutubePoContext {
  poToken?: string;
  visitorData?: string;
  interpreterUrl?: string;
  requestKey?: string;
  globalName?: string;
  program?: string;
}

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.ducks.party',
  'https://api.piped.private.coffee',
  'https://pipedapi.adminforge.de'
];

async function fetchPipedJson(path: string): Promise<any> {
  for (const instance of PIPED_INSTANCES) {
    try {
      const resp = await fetch(`${instance}${path}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(4000)
      });
      const text = await resp.text();
      const trimmed = text.trim();
      if (trimmed.startsWith('<') || !resp.ok) continue;
      const json = JSON.parse(trimmed);
      if (json) return json;
    } catch {}
  }
  throw new Error('All Piped instances failed');
}

async function fetchPipedStreamDetails(videoId: string) {
  try {
    const data = await fetchPipedJson(`/streams/${videoId}`);
    const videoStreams = Array.isArray(data?.videoStreams) ? data.videoStreams : [];
    const audioStreams = Array.isArray(data?.audioStreams) ? data.audioStreams : [];
    const muxedBest =
      videoStreams.find((v: any) => v?.url && !v.videoOnly && /mp4/i.test(String(v.mimeType || v.format || ''))) ||
      videoStreams.find((v: any) => v?.url && !v.videoOnly) ||
      videoStreams.find((v: any) => v?.url) ||
      null;
    const audioBest =
      audioStreams.find((a: any) => a?.url && /m4a|mp4/i.test(String(a.mimeType || a.format || ''))) ||
      audioStreams.find((a: any) => a?.url) ||
      null;

    const primaryUrl = muxedBest?.url || data?.hlsUrl || audioBest?.url || null;
    if (data && primaryUrl) {
      return {
        streamUrl: primaryUrl,
        hlsUrl: data.hlsUrl || null,
        audioUrl: audioBest?.url || undefined,
        audioMimeType: String(audioBest?.mimeType || 'audio/mp4').split(';')[0].trim(),
        title: data.title || 'YouTube Video',
        author: data.uploader || 'Creator',
        lengthSeconds: Number(data.duration || 0),
        isLive: Boolean(data.isLiveStream),
        itag: muxedBest?.itag || 22,
        mimeType: String(muxedBest?.mimeType || 'video/mp4').split(';')[0].trim(),
        width: muxedBest?.width || 1280,
        height: muxedBest?.height || 720,
        qualityLabel: muxedBest?.quality || '720p',
        clientUsed: 'piped',
      };
    }
  } catch {}
  return null;
}

export async function browseYouTubeHome(_category = 'all', _continuation?: string | null, _visitorData?: string) {
  try {
    const data = await fetchPipedJson('/trending?region=US');
    const items = (Array.isArray(data) ? data : data.items || []).map((item: any) => {
      const id = (item.url || '').split('v=')[1] || item.videoId || item.id || '';
      return {
        id,
        title: item.title || 'YouTube Video',
        author: item.uploaderName || item.uploader || 'Creator',
        thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        views: item.views ? `${Number(item.views).toLocaleString()} views` : undefined,
        duration: item.duration ? String(item.duration) : undefined,
      };
    }).filter((i: any) => i.id);
    return { items, continuation: null };
  } catch {
    return { items: [], continuation: null };
  }
}

export async function searchYouTubeVideos(query: string, filter = 'videos', _continuation?: string | null, _visitorData?: string) {
  try {
    const filterParam = filter === 'shorts' ? 'videos' : filter;
    const data = await fetchPipedJson(`/search?q=${encodeURIComponent(query)}&filter=${filterParam}`);
    const items = (data.items || []).map((item: any) => {
      const id = (item.url || '').split('v=')[1] || item.videoId || item.id || '';
      return {
        id,
        title: item.title || 'YouTube Video',
        author: item.uploaderName || item.uploader || 'Creator',
        thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        views: item.views ? `${Number(item.views).toLocaleString()} views` : undefined,
        duration: item.duration ? String(item.duration) : undefined,
      };
    }).filter((i: any) => i.id);
    return { items, continuation: null };
  } catch {
    return { items: [], continuation: null };
  }
}

export async function getYouTubeShortsFeed(_topic = '', _continuation?: string | null, _visitorData?: string) {
  try {
    const data = await fetchPipedJson('/trending?region=US');
    const items = (Array.isArray(data) ? data : data.items || []).filter((item: any) => {
      const dur = Number(item.duration || 0);
      return dur > 0 && dur <= 60;
    }).map((item: any) => {
      const id = (item.url || '').split('v=')[1] || item.videoId || item.id || '';
      return {
        id,
        title: item.title || 'YouTube Short',
        author: item.uploaderName || item.uploader || 'Creator',
        thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        views: item.views ? `${Number(item.views).toLocaleString()} views` : undefined,
      };
    }).filter((i: any) => i.id);
    return { items, continuation: null };
  } catch {
    return { items: [], continuation: null };
  }
}

export async function getYouTubeWatchData(videoId: string, _continuation?: string | null, _visitorData?: string) {
  try {
    const data = await fetchPipedJson(`/streams/${videoId}`);
    return {
      title: data.title,
      author: data.uploader,
      description: data.description,
      relatedStreams: (data.relatedStreams || []).map((item: any) => ({
        id: (item.url || '').split('v=')[1] || item.videoId || '',
        title: item.title,
        author: item.uploaderName,
        thumbnail: item.thumbnail,
        views: item.views ? `${Number(item.views).toLocaleString()} views` : undefined,
      })).filter((i: any) => i.id)
    };
  } catch {
    return { title: 'YouTube Video', author: 'Creator', relatedStreams: [] };
  }
}

export async function extractYouTubeStreamsFastDetailed(
  videoId: string,
  _poCtx?: any,
  _refresh = false,
  decipherFallback?: any,
  fetchFn?: any,
  oauthCreds?: any
): Promise<{ success: boolean; stream?: any; reason?: string; updatedCredentials?: any }> {
  try {
    if (decipherFallback) {
      const fallbackStream = await decipherFallback(videoId, _poCtx, fetchFn, oauthCreds);
      if (fallbackStream) {
        return { success: true, stream: fallbackStream };
      }
    }
    const pipedData = await fetchPipedStreamDetails(videoId);
    if (pipedData?.streamUrl) {
      const streamObj = {
        videoId,
        clientUsed: 'YOUTUBEI_PIPED',
        hlsUrl: pipedData.hlsUrl || null,
        muxedStreams: [{
          url: pipedData.streamUrl,
          proxiedUrl: `/api/yt-innertube/proxy?url=${encodeURIComponent(pipedData.streamUrl)}&c=mweb`,
          qualityLabel: pipedData.qualityLabel || '720p',
          height: pipedData.height || 720,
          width: pipedData.width || 1280,
          fps: 30,
          mimeType: pipedData.mimeType || 'video/mp4',
          bitrate: 0,
          itag: pipedData.itag || 22,
          hasAudio: true,
          client: 'mweb',
        }],
        adaptiveVideoStreams: [],
        bestAudioStream: pipedData.audioUrl
          ? {
              url: pipedData.audioUrl,
              proxiedUrl: `/api/yt-innertube/proxy?url=${encodeURIComponent(pipedData.audioUrl)}&c=mweb`,
              mimeType: pipedData.audioMimeType || 'audio/mp4',
              itag: 140,
            }
          : null,
        captions: [],
        videoDetails: {
          title: pipedData.title || 'YouTube Video',
          author: pipedData.author || '',
          channelId: '',
          lengthSeconds: Number(pipedData.lengthSeconds || 0),
          viewCount: '0',
          isLive: pipedData.isLive,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          description: '',
        }
      };
      return { success: true, stream: streamObj };
    }
  } catch (err: any) {
    return { success: false, reason: String(err?.message || 'Extraction failed') };
  }
  return { success: false, reason: 'No playable streams found' };
}

export async function proxyYouTubeMediaWeb(req: Request): Promise<Response> {
  const urlObj = new URL(req.url);
  const target = urlObj.searchParams.get('url');
  if (!target) return new Response('Missing URL', { status: 400 });
  const resp = await fetch(target, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      ...(req.headers.get('range') ? { Range: req.headers.get('range')! } : {})
    }
  });
  return new Response(resp.body, {
    status: resp.status,
    headers: resp.headers
  });
}

export async function proxyYouTubeCaptionVtt(_url: string): Promise<string> {
  return '';
}

export function parseYouTubeOAuthHeader(_header?: string) {
  return { accessToken: undefined };
}

export async function startYouTubeTvOAuth(_fetchFn: any) {
  return { device_code: '', user_code: '', verification_url: '', interval: 5 };
}

export async function pollYouTubeTvOAuth(_creds: any, _fetchFn?: any) {
  return { access_token: null };
}

// ---- Invidious extraction (https://invidious.tiekoetter.com) ----
// Returns a muxed (audio+video) format URL proxied through our own
// stream-through proxy — never a direct YouTube iframe embed. Only muxed
// formatStreams are accepted; video-only adaptive formats are rejected so
// the caller falls back to the Innertube yt-stream path (server-muxed).
export async function handleInvidiousExtract(req: Request, instanceOverride?: string): Promise<Response> {
  const cors: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Content-Type': 'application/json',
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const urlObj = new URL(req.url);
  const videoId = String(urlObj.searchParams.get('v') || '').trim();
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
    return new Response(JSON.stringify({ error: 'invalid video id' }), { status: 400, headers: cors });
  }
  const UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const instances = [instanceOverride, 'https://invidious.tiekoetter.com'].filter(
    (v, i, a): v is string => !!v && a.indexOf(v) === i
  );
  for (const instance of instances) {
    const apiUrl = `${instance.replace(/\/+$/, '')}/api/v1/videos/${encodeURIComponent(videoId)}?fields=title,formatStreams,adaptiveFormats`;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await fetch(apiUrl, {
          headers: { 'User-Agent': UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(12000),
        });
        if (!r.ok) {
          if ((r.status === 429 || r.status >= 500) && attempt === 0) {
            await new Promise((res) => setTimeout(res, 600));
            continue;
          }
          break;
        }
        const data: any = await r.json().catch(() => null);
        const formats: any[] = Array.isArray(data?.formatStreams) ? data.formatStreams : [];
        const muxed =
          formats.find((f) => f?.url && /mp4/i.test(String(f.type || f.mimeType || '')) && Number(f.itag) === 22) ||
          formats.find((f) => f?.url && /mp4/i.test(String(f.type || f.mimeType || ''))) ||
          formats.find((f) => f?.url);
        if (muxed?.url) {
          const proxied = `/api/movie-server/proxy?url=${encodeURIComponent(String(muxed.url))}&headers=${encodeURIComponent(
            JSON.stringify({ Referer: 'https://www.youtube.com/' })
          )}`;
          return new Response(
            JSON.stringify({ url: proxied, title: data.title || 'YouTube Video', source: 'invidious', height: muxed.height || null }),
            { status: 200, headers: cors }
          );
        }
        break;
      } catch {
        if (attempt === 0) {
          await new Promise((res) => setTimeout(res, 400));
          continue;
        }
        break;
      }
    }
  }
  return new Response(JSON.stringify({ error: 'Invidious extraction unavailable' }), { status: 502, headers: cors });
}
