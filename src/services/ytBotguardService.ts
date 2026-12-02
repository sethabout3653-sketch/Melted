import { BotGuardClient } from 'bgutils-js/botguard';
import { WebPoMinter } from 'bgutils-js/webpo';

interface BotguardInitResponse {
  ok: boolean;
  visitorData?: string;
  requestKey?: string;
  globalName?: string;
  program?: string;
  interpreterJs?: string;
}

interface BotguardSession {
  visitorData: string;
  minter: WebPoMinter;
  sessionPoToken: string;
  expiresAt: number;
}

let sessionPromise: Promise<BotguardSession | null> | null = null;
let cachedSession: BotguardSession | null = null;
const mintedVideoTokens = new Map<string, { token: string; expiresAt: number }>();

async function initializeBotguardSession(): Promise<BotguardSession | null> {
  if (typeof window === 'undefined') return null;
  if (cachedSession && cachedSession.expiresAt > Date.now() + 60_000) {
    return cachedSession;
  }

  try {
    const initRes = await fetch('/api/yt-bg-init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!initRes.ok) return null;

    const initData = (await initRes.json()) as BotguardInitResponse;
    if (
      !initData?.ok ||
      !initData.globalName ||
      !initData.program ||
      !initData.interpreterJs ||
      !initData.visitorData
    ) {
      return null;
    }

    if (!(window as any)[initData.globalName]) {
      new Function(initData.interpreterJs)();
    }

    const botguard = await BotGuardClient.create({
      globalName: initData.globalName,
      globalObject: window,
      program: initData.program,
    });

    const webPoSignalOutput: any[] = [];
    const bgResponse = await botguard.snapshot({ webPoSignalOutput });
    if (!bgResponse) return null;

    const tokenRes = await fetch('/api/yt-bg-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestKey: initData.requestKey || 'O43z0dpjhgX20SCx4KAo',
        botguardResponse: bgResponse,
      }),
    });
    if (!tokenRes.ok) return null;

    const tokenData = (await tokenRes.json()) as {
      ok: boolean;
      integrityToken?: string;
      estimatedTtlSecs?: number;
      mintRefreshThreshold?: number;
      websafeFallbackToken?: string;
    };

    const usableToken = tokenData?.integrityToken || tokenData?.websafeFallbackToken;
    if (!tokenData?.ok || !usableToken || !webPoSignalOutput[0]) {
      return null;
    }

    const minter = await WebPoMinter.create(
      {
        integrityToken: tokenData.integrityToken,
        estimatedTtlSecs: tokenData.estimatedTtlSecs || 43200,
        mintRefreshThreshold: tokenData.mintRefreshThreshold || 0,
        websafeFallbackToken: tokenData.websafeFallbackToken,
      },
      webPoSignalOutput
    );

    const sessionPoToken = await minter.mintAsWebsafeString(initData.visitorData);
    const ttlMs = Math.max(300_000, ((tokenData.estimatedTtlSecs || 3600) - 120) * 1000);
    const session: BotguardSession = {
      visitorData: initData.visitorData,
      minter,
      sessionPoToken,
      expiresAt: Date.now() + ttlMs,
    };
    cachedSession = session;

    void fetch('/api/yt-po-cache', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorData: session.visitorData,
        sessionPoToken: session.sessionPoToken,
      }),
    }).catch(() => {});

    return session;
  } catch {
    return null;
  }
}

export function warmYouTubeBotguard(): void {
  if (typeof window === 'undefined') return;
  if (cachedSession && cachedSession.expiresAt > Date.now() + 60_000) return;
  if (!sessionPromise) {
    sessionPromise = initializeBotguardSession().finally(() => {
      sessionPromise = null;
    });
  }
}

export async function getYouTubePoContextForVideo(
  videoId?: string | null
): Promise<{ visitorData: string; poToken: string } | null> {
  if (typeof window === 'undefined') return null;

  let session = cachedSession && cachedSession.expiresAt > Date.now() + 60_000 ? cachedSession : null;
  if (!session) {
    if (!sessionPromise) {
      sessionPromise = initializeBotguardSession().finally(() => {
        sessionPromise = null;
      });
    }
    session = await Promise.race([
      sessionPromise,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
    ]);
  }
  if (!session) return null;

  if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
    return {
      visitorData: session.visitorData,
      poToken: session.sessionPoToken,
    };
  }

  const cachedVid = mintedVideoTokens.get(videoId);
  if (cachedVid && cachedVid.expiresAt > Date.now()) {
    return {
      visitorData: session.visitorData,
      poToken: cachedVid.token,
    };
  }

  try {
    const token = await session.minter.mintAsWebsafeString(videoId);
    if (token) {
      mintedVideoTokens.set(videoId, { token, expiresAt: Date.now() + 15 * 60_000 });
      return {
        visitorData: session.visitorData,
        poToken: token,
      };
    }
  } catch {}

  return {
    visitorData: session.visitorData,
    poToken: session.sessionPoToken,
  };
}
