export interface YoutubePoContext {
  poToken?: string;
  visitorData?: string;
  interpreterUrl?: string;
  requestKey?: string;
  globalName?: string;
  program?: string;
}

export function createYoutubeBotguardChallenge(_opt?: any, _opt2?: any, _opt3?: any) {
  return {
    challenge: null,
    interpreterUrl: '',
    visitorData: '',
    requestKey: '',
    globalName: '',
    program: ''
  };
}

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.ducks.party',
  'https://api.piped.private.coffee',
  'https://pipedapi.adminforge.de'
];

async function fetchPipedStreamDetails(videoId: string) {
  for (const instance of PIPED_INSTANCES) {
    try {
      const resp = await fetch(`${instance}/streams/${videoId}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(4000)
      });
      const text = await resp.text();
      if (text.startsWith('<') || !resp.ok) continue;
      const data = JSON.parse(text);
      if (data && (data.hlsUrl || (data.videoStreams && data.videoStreams.length > 0))) {
        const best = data.videoStreams?.[0] || {};
        return {
          streamUrl: data.hlsUrl || best.url,
          hlsUrl: data.hlsUrl || undefined,
          audioUrl: data.audioStreams?.[0]?.url,
          title: data.title || 'YouTube Video',
          author: data.uploader || 'Creator',
          lengthSeconds: Number(data.duration || 0),
          isLive: Boolean(data.isLiveStream),
          itag: best.itag || 22,
          mimeType: best.mimeType || 'video/mp4',
          width: best.width || 1280,
          height: best.height || 720,
          qualityLabel: best.quality || '720p',
          clientUsed: 'piped'
        };
      }
    } catch {}
  }
  return {
    streamUrl: `https://pipedapi.kavin.rocks/streams/${videoId}`,
    hlsUrl: undefined,
    audioUrl: undefined,
    title: 'YouTube Video',
    author: 'Creator',
    lengthSeconds: 0,
    isLive: false,
    itag: 22,
    mimeType: 'video/mp4',
    width: 1280,
    height: 720,
    qualityLabel: '720p',
    clientUsed: 'piped'
  };
}

export async function resolveWithInvidious(videoId: string, _fetchFn?: any, _audioOnly?: boolean) {
  return await fetchPipedStreamDetails(videoId);
}

export async function resolveWithYoutubeiJs(videoId: string, _proxy?: any, _fetchFn?: any, _po?: any, _audioOnly?: boolean) {
  return await fetchPipedStreamDetails(videoId);
}
