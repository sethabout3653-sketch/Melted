import { Innertube, ClientType, UniversalCache } from 'youtubei.js';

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

const innertubeByKey = new Map<string, Promise<Innertube>>();

async function getInnertubeInstance(
  proxyKey: string,
  customFetch: typeof fetch
): Promise<Innertube> {
  const existing = innertubeByKey.get(proxyKey);
  if (existing) {
    try {
      return await existing;
    } catch {
      innertubeByKey.delete(proxyKey);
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
  });
  innertubeByKey.set(proxyKey, created);
  return created;
}

export async function resolveWithYoutubeiJs(
  videoId: string,
  proxyKey: string,
  customFetch: typeof fetch
): Promise<YoutubeBoostResult | null> {
  try {
    const yt = await getInnertubeInstance(proxyKey, customFetch);
    const clients: Array<'ANDROID_VR' | 'TV' | 'WEB_EMBEDDED' | 'IOS' | 'WEB'> = [
      'ANDROID_VR',
      'TV',
      'WEB_EMBEDDED',
      'IOS',
      'WEB',
    ];

    for (const client of clients) {
      try {
        const info = await yt.getBasicInfo(videoId, { client });
        const playability = info.playability_status?.status;
        if (playability && playability !== 'OK') continue;

        const formats = [
          ...(info.streaming_data?.formats || []),
          ...(info.streaming_data?.adaptive_formats || []).filter(
            (f) => f.has_video && f.has_audio
          ),
        ];

        const preferred =
          formats.find((f) => f.has_video && f.has_audio && String(f.mime_type || '').includes('video/mp4')) ||
          formats.find((f) => f.has_video && f.has_audio) ||
          formats[0];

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
