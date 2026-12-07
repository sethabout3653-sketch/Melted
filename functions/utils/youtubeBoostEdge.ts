import { Innertube, ClientType, UniversalCache, Log, Parser } from 'youtubei.js/cf-worker';

try {
  Log.setLevel(Log.Level.NONE);
  Parser.setParserErrorHandler(() => {});
} catch {}

export interface YoutubeEdgeBoostResult {
  streamUrl: string;
  title: string;
  author: string;
  lengthSeconds: string;
  isLive: boolean;
  mimeType: string;
}

export interface YoutubePoContext {
  poToken?: string;
  visitorData?: string;
}

async function createEdgeInnertube(
  customFetch: typeof fetch,
  poContext?: YoutubePoContext
): Promise<Innertube> {
  return Innertube.create({
    fetch: customFetch as any,
    cache: new UniversalCache(false),
    generate_session_locally: true,
    retrieve_player: false,
    client_type: ClientType.WEB,
    lang: 'en',
    location: 'US',
    ...(poContext?.poToken ? { po_token: poContext.poToken } : {}),
    ...(poContext?.visitorData ? { visitor_data: poContext.visitorData } : {}),
  });
}

export async function createYoutubeBotguardChallenge(customFetch: typeof fetch): Promise<{
  visitorData: string;
  globalName: string;
  program: string;
  interpreterUrl: string;
  requestKey?: string;
} | null> {
  try {
    const yt = await createEdgeInnertube(customFetch);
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

export async function resolveWithYoutubeiJsEdge(
  videoId: string,
  customFetch: typeof fetch,
  poContext?: YoutubePoContext,
  audioOnly = false
): Promise<YoutubeEdgeBoostResult | null> {
  try {
    const yt = await createEdgeInnertube(customFetch, poContext);
    const clients: Array<'ANDROID_VR' | 'IOS' | 'MWEB' | 'TV' | 'WEB'> =
      poContext?.poToken
        ? ['ANDROID_VR', 'IOS', 'MWEB', 'TV', 'WEB']
        : ['ANDROID_VR', 'IOS', 'TV', 'MWEB'];

    for (const client of clients) {
      try {
        const info = await yt.getBasicInfo(videoId, { client: client as any });
        const playability = info.playability_status?.status;
        if (playability && playability !== 'OK') continue;

        const adaptiveAll = info.streaming_data?.adaptive_formats || [];
        const muxedAll = info.streaming_data?.formats || [];
        const audioFormats = adaptiveAll.filter((f: any) => f.has_audio && !f.has_video && f.url);
        const muxedWithUrl = muxedAll.filter((f: any) => f.url);

        const preferred = audioOnly
          ? audioFormats.find((f: any) => String(f.mime_type || '').includes('audio/mp4')) ||
            audioFormats.find((f: any) => String(f.mime_type || '').startsWith('audio/')) ||
            muxedWithUrl.find((f: any) => f.has_audio && String(f.mime_type || '').includes('video/mp4')) ||
            muxedWithUrl.find((f: any) => f.has_audio)
          : muxedWithUrl.find((f: any) => f.has_video && f.has_audio && String(f.mime_type || '').includes('video/mp4')) ||
            muxedWithUrl.find((f: any) => f.has_video && f.has_audio) ||
            muxedWithUrl[0];

        if (preferred?.url && /^https?:\/\//i.test(String(preferred.url))) {
          return {
            streamUrl: String(preferred.url),
            title: info.basic_info?.title || 'YouTube Video',
            author: info.basic_info?.author || '',
            lengthSeconds: String(info.basic_info?.duration || 0),
            isLive: Boolean(info.basic_info?.is_live),
            mimeType: preferred.mime_type || (audioOnly ? 'audio/mp4' : 'video/mp4'),
          };
        }
      } catch {}
    }
  } catch {}
  return null;
}

const PUBLIC_INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://invidious.tiekoetter.com',
  'https://yewtu.be',
  'https://invidious.ducks.party',
  'https://invidious.private.coffee',
];

function isBotVerifyHtml(text: string): boolean {
  const sample = text.slice(0, 600).toLowerCase();
  return (
    sample.includes('just a moment') ||
    sample.includes('not a bot') ||
    sample.includes('cf-browser-verification') ||
    sample.includes('within.website') ||
    sample.startsWith('<!doctype') ||
    sample.startsWith('<html')
  );
}

function normalizeInvidiousMediaUrl(rawUrl: unknown, instanceBase: string): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return `${instanceBase}${trimmed}`;
  return '';
}

export async function resolveWithInvidiousEdge(
  videoId: string,
  customFetch: typeof fetch,
  audioOnly = false
): Promise<YoutubeEdgeBoostResult | null> {
  const tryInstance = async (base: string): Promise<YoutubeEdgeBoostResult> => {
    const res = await customFetch(`${base}/api/v1/videos/${encodeURIComponent(videoId)}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`Invidious HTTP ${res.status}`);
    const rawText = await res.text();
    if (!rawText || isBotVerifyHtml(rawText)) {
      throw new Error('Invidious returned bot-check HTML');
    }
    const data = JSON.parse(rawText) as Record<string, any>;
    if (data?.error) throw new Error(String(data.error));

    const formatStreams = Array.isArray(data?.formatStreams) ? data.formatStreams : [];
    const adaptiveFormats = Array.isArray(data?.adaptiveFormats) ? data.adaptiveFormats : [];
    const title = String(data?.title || 'YouTube Video');
    const author = String(data?.author || '');
    const lengthSeconds = String(data?.lengthSeconds || 0);
    const isLive = Boolean(data?.liveNow);

    const audioStreams = adaptiveFormats.filter((f: any) =>
      String(f?.type || '').startsWith('audio/')
    );

    if (audioOnly) {
      const preferredAudio =
        audioStreams.find(
          (a: any) =>
            normalizeInvidiousMediaUrl(a?.url, base) && /mp4|m4a/i.test(String(a?.type || ''))
        ) || audioStreams.find((a: any) => normalizeInvidiousMediaUrl(a?.url, base));
      const audioUrl = normalizeInvidiousMediaUrl(preferredAudio?.url, base);
      if (!audioUrl) throw new Error('No Invidious audio stream');
      return {
        streamUrl: audioUrl,
        title,
        author,
        lengthSeconds,
        isLive,
        mimeType: String(preferredAudio?.type || 'audio/mp4'),
      };
    }

    const muxedMp4 =
      formatStreams.find(
        (f: any) =>
          normalizeInvidiousMediaUrl(f?.url, base) &&
          /video\/mp4/i.test(String(f?.type || f?.container || ''))
      ) || formatStreams.find((f: any) => normalizeInvidiousMediaUrl(f?.url, base));
    const muxedUrl = normalizeInvidiousMediaUrl(muxedMp4?.url, base);
    if (muxedUrl) {
      return {
        streamUrl: muxedUrl,
        title,
        author,
        lengthSeconds,
        isLive,
        mimeType: String(muxedMp4?.type || 'video/mp4'),
      };
    }

    throw new Error('No playable streams');
  };

  try {
    return await Promise.any(PUBLIC_INVIDIOUS_INSTANCES.map((base) => tryInstance(base)));
  } catch {
    return null;
  }
}
