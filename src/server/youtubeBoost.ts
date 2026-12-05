import { Innertube, ClientType, UniversalCache, Log, Parser } from 'youtubei.js';

try {
  Log.setLevel(Log.Level.NONE);
  Parser.setParserErrorHandler(() => {});
} catch {}

export interface YoutubeBoostResult {
  streamUrl: string;
  title: string;
  author: string;
  lengthSeconds: string;
  isLive: boolean;
  mimeType: string;
  width: number;
  height: number;
  qualityLabel: string;
  itag: number;
}

export interface YoutubePoContext {
  poToken?: string;
  visitorData?: string;
}

const innertubeByKey = new Map<string, Promise<Innertube>>();

async function getInnertubeInstance(
  proxyKey: string,
  customFetch: typeof fetch,
  poContext?: YoutubePoContext
): Promise<Innertube> {
  const cacheKey = poContext?.poToken
    ? `${proxyKey}::pot:${poContext.poToken.slice(0, 16)}`
    : proxyKey;

  const existing = innertubeByKey.get(cacheKey);
  if (existing) {
    try {
      return await existing;
    } catch {
      innertubeByKey.delete(cacheKey);
    }
  }

  const created = Innertube.create({
    fetch: customFetch as any,
    cache: new UniversalCache(false),
    generate_session_locally: true,
    retrieve_player: true,
    client_type: ClientType.WEB,
    lang: 'en',
    location: 'US',
    ...(poContext?.poToken ? { po_token: poContext.poToken } : {}),
    ...(poContext?.visitorData ? { visitor_data: poContext.visitorData } : {}),
  });
  innertubeByKey.set(cacheKey, created);
  return created;
}

export async function createYoutubeBotguardChallenge(customFetch: typeof fetch): Promise<{
  visitorData: string;
  globalName: string;
  program: string;
  interpreterUrl: string;
  requestKey?: string;
} | null> {
  try {
    const yt = await getInnertubeInstance('bg-challenge', customFetch);
    const visitorData = yt.session?.context?.client?.visitorData || '';
    const challRes = await yt.getAttestationChallenge('ENGAGEMENT_TYPE_UNBOUND');
    const bgChall = (challRes as any)?.bg_challenge;
    const rawUrl =
      bgChall?.interpreter_url?.private_do_not_access_or_else_trusted_resource_url_wrapped_value || '';
    const interpreterUrl = rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl;
    if (!visitorData || !bgChall?.global_name || !bgChall?.program || !interpreterUrl) {
      return null;
    }
    return {
      visitorData,
      globalName: String(bgChall.global_name),
      program: String(bgChall.program),
      interpreterUrl,
      requestKey: typeof bgChall.request_key === 'string' ? bgChall.request_key : undefined,
    };
  } catch {
    return null;
  }
}

export async function resolveWithYoutubeiJs(
  videoId: string,
  proxyKey: string,
  customFetch: typeof fetch,
  poContext?: YoutubePoContext,
  audioOnly = false
): Promise<YoutubeBoostResult | null> {
  try {
    const yt = await getInnertubeInstance(proxyKey, customFetch, poContext);
    const clients: Array<'ANDROID_VR' | 'IOS' | 'TV' | 'TV_EMBEDDED' | 'WEB_EMBEDDED' | 'MWEB' | 'WEB'> =
      poContext?.poToken
        ? ['MWEB', 'WEB', 'WEB_EMBEDDED', 'ANDROID_VR', 'TV', 'TV_EMBEDDED', 'IOS']
        : ['ANDROID_VR', 'IOS', 'TV', 'TV_EMBEDDED', 'WEB_EMBEDDED', 'MWEB', 'WEB'];

    for (const client of clients) {
      try {
        const info = await yt.getBasicInfo(videoId, { client: client as any });
        const playability = info.playability_status?.status;
        if (playability && playability !== 'OK') continue;

        const adaptiveAll = info.streaming_data?.adaptive_formats || [];
        const muxedAll = info.streaming_data?.formats || [];
        const audioFormats = adaptiveAll.filter((f) => f.has_audio && !f.has_video);

        const preferred = audioOnly
          ? audioFormats.find((f) => String(f.mime_type || '').includes('audio/mp4')) ||
            audioFormats.find((f) => String(f.mime_type || '').startsWith('audio/')) ||
            muxedAll.find((f) => f.has_audio && String(f.mime_type || '').includes('video/mp4')) ||
            muxedAll.find((f) => f.has_audio)
          : muxedAll.find((f) => f.has_video && f.has_audio && String(f.mime_type || '').includes('video/mp4')) ||
            muxedAll.find((f) => f.has_video && f.has_audio) ||
            adaptiveAll.find((f) => f.has_video && f.has_audio) ||
            muxedAll[0];

        if (!preferred) continue;

        const deciphered = await preferred.decipher(yt.session.player);
        if (!deciphered || !/^https?:\/\//i.test(deciphered)) continue;

        return {
          streamUrl: deciphered,
          title: info.basic_info?.title || 'YouTube Video',
          author: info.basic_info?.author || '',
          lengthSeconds: String(info.basic_info?.duration || 0),
          isLive: Boolean(info.basic_info?.is_live),
          mimeType: preferred.mime_type || 'video/mp4; codecs="avc1.42001E, mp4a.40.2"',
          width: preferred.width || 640,
          height: preferred.height || 360,
          qualityLabel: preferred.quality_label || '360p',
          itag: preferred.itag || 18,
        };
      } catch {}
    }
  } catch {}
  return null;
}

