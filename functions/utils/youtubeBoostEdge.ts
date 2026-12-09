// Pure Web-API YouTube helpers for Cloudflare Workers & Pages Functions.
// Zero Node builtins, zero fflate/createRequire, zero runtime eval().

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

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

export async function createYoutubeBotguardChallenge(customFetch: typeof fetch): Promise<{
  visitorData: string;
  globalName: string;
  program: string;
  interpreterUrl: string;
  requestKey?: string;
} | null> {
  try {
    const client = {
      clientName: 'WEB',
      clientVersion: '2.20250101.00.00',
      hl: 'en',
      gl: 'US',
    };
    const vRes = await customFetch('https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://www.youtube.com',
        'User-Agent': CHROME_UA,
      },
      body: JSON.stringify({ context: { client } }),
      signal: AbortSignal.timeout(4500),
    });
    if (!vRes.ok) return null;
    const vJson = (await vRes.json()) as any;
    const visitorData = String(vJson?.responseContext?.visitorData || '').trim();
    if (!visitorData) return null;

    const aRes = await customFetch('https://www.youtube.com/youtubei/v1/att/get?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://www.youtube.com',
        'User-Agent': CHROME_UA,
        'X-Goog-Visitor-Id': visitorData,
      },
      body: JSON.stringify({
        context: { client: { ...client, visitorData } },
        engagementType: 'ENGAGEMENT_TYPE_UNBOUND',
      }),
      signal: AbortSignal.timeout(4500),
    });
    if (!aRes.ok) return null;
    const aJson = (await aRes.json()) as any;
    const bg = aJson?.bgChallenge;
    const rawUrl =
      bg?.interpreterUrl?.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue ||
      (typeof bg?.interpreterUrl === 'string' ? bg.interpreterUrl : '');
    const interpreterUrl = rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl;
    if (!bg?.globalName || !bg?.program || !interpreterUrl) return null;
    return {
      visitorData,
      globalName: String(bg.globalName),
      program: String(bg.program),
      interpreterUrl: String(interpreterUrl),
      requestKey: typeof bg.requestKey === 'string' ? bg.requestKey : 'O43z0dpjhgX20SCx4KAo',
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
  const clientConfigs: Array<{
    name: string;
    version: string;
    ua: string;
    origin?: string;
    extraClient?: Record<string, any>;
    thirdParty?: boolean;
  }> = [
    ...(poContext?.poToken
      ? [
          {
            name: 'MWEB',
            version: '2.20250101.00.00',
            ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
            origin: 'https://m.youtube.com',
          },
          {
            name: 'WEB_REMIX',
            version: '1.20250101.01.00',
            ua: CHROME_UA,
            origin: 'https://music.youtube.com',
          },
        ]
      : []),
    {
      name: 'ANDROID_VR',
      version: '1.60.19',
      ua: 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      extraClient: { deviceMake: 'Oculus', deviceModel: 'Quest 3', osName: 'Android', osVersion: '12L' },
    },
    {
      name: 'IOS',
      version: '20.10.4',
      ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
      extraClient: { deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' },
    },
    {
      name: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
      version: '2.0',
      ua: CHROME_UA,
      thirdParty: true,
    },
    ...(!poContext?.poToken
      ? [
          {
            name: 'MWEB',
            version: '2.20250101.00.00',
            ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
            origin: 'https://m.youtube.com',
          },
        ]
      : []),
  ];

  const tryClient = async (cfg: (typeof clientConfigs)[number]): Promise<YoutubeEdgeBoostResult> => {
    const res = await customFetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': cfg.ua,
        ...(cfg.origin ? { Origin: cfg.origin, Referer: `${cfg.origin}/` } : {}),
        ...(poContext?.visitorData ? { 'X-Goog-Visitor-Id': poContext.visitorData } : {}),
      },
      body: JSON.stringify({
        videoId,
        ...(poContext?.poToken ? { serviceIntegrityDimensions: { poToken: poContext.poToken } } : {}),
        context: {
          client: {
            clientName: cfg.name,
            clientVersion: cfg.version,
            hl: 'en',
            gl: 'US',
            ...(cfg.extraClient || {}),
            ...(poContext?.visitorData ? { visitorData: poContext.visitorData } : {}),
          },
          ...(cfg.thirdParty
            ? { thirdParty: { embedUrl: 'https://www.youtube.com/' } }
            : {}),
        },
      }),
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as Record<string, any>;
    if (json?.playabilityStatus?.status !== 'OK') throw new Error(String(json?.playabilityStatus?.status || 'UNPLAYABLE'));

    const adaptiveAll = Array.isArray(json?.streamingData?.adaptiveFormats)
      ? json.streamingData.adaptiveFormats
      : [];
    const muxedAll = Array.isArray(json?.streamingData?.formats) ? json.streamingData.formats : [];

    const audioFormats = adaptiveAll.filter(
      (f: any) => f?.url && String(f?.mimeType || '').startsWith('audio/')
    );
    const muxedWithUrl = muxedAll.filter((f: any) => f?.url);

    const preferred = audioOnly
      ? audioFormats.find((f: any) => String(f.mimeType || '').includes('audio/mp4')) ||
        audioFormats[0] ||
        muxedWithUrl.find((f: any) => String(f.mimeType || '').includes('video/mp4')) ||
        muxedWithUrl[0]
      : muxedWithUrl.find((f: any) => String(f.mimeType || '').includes('video/mp4')) ||
        muxedWithUrl[0];

    if (preferred?.url && /^https?:\/\//i.test(String(preferred.url))) {
      return {
        streamUrl: String(preferred.url),
        title: String(json?.videoDetails?.title || 'YouTube Video'),
        author: String(json?.videoDetails?.author || ''),
        lengthSeconds: String(json?.videoDetails?.lengthSeconds || 0),
        isLive: Boolean(json?.videoDetails?.isLiveContent),
        mimeType: String(preferred.mimeType || (audioOnly ? 'audio/mp4' : 'video/mp4')),
      };
    }
    throw new Error('No playable format');
  };

  try {
    return await Promise.any(clientConfigs.map(tryClient));
  } catch {
    return null;
  }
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
      headers: { Accept: 'application/json', 'User-Agent': CHROME_UA },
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
