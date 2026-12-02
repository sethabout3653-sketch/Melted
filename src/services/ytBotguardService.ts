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

interface BotguardTokenResponse {
  ok: boolean;
  integrityToken?: string;
  estimatedTtlSecs?: number;
  mintRefreshThreshold?: number;
  websafeFallbackToken?: string;
}

interface BotguardSession {
  visitorData: string;
  minter: WebPoMinter;
  sessionPoToken: string;
  expiresAt: number;
}

export interface YouTubePoContext {
  visitorData: string;
  poToken: string;
}

const DEFAULT_REQUEST_KEY = 'O43z0dpjhgX20SCx4KAo';
const REFRESH_SKEW_MS = 60_000;
const VIDEO_TOKEN_TTL_MS = 15 * 60_000;
const INIT_TIMEOUT_MS = 8_000;
const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{6,20}$/;

let sessionPromise: Promise<BotguardSession | null> | null = null;
let cachedSession: BotguardSession | null = null;
const mintedVideoTokens = new Map<string, { token: string; expiresAt: number }>();

function hasValidSession(session: BotguardSession | null): session is BotguardSession {
  return Boolean(session && session.expiresAt > Date.now() + REFRESH_SKEW_MS);
}

function pruneExpiredVideoTokens(now = Date.now()): void {
  for (const [id, entry] of mintedVideoTokens.entries()) {
    if (entry.expiresAt <= now) {
      mintedVideoTokens.delete(id);
    }
  }
}

async function createBotguardSession(): Promise<BotguardSession | null> {
  if (typeof window === 'undefined') return null;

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

    const globalWin = window as unknown as Record<string, unknown>;
    if (!globalWin[initData.globalName]) {
      new Function(initData.interpreterJs)();
    }

    const botguard = await BotGuardClient.create({
      globalName: initData.globalName,
      globalObject: window,
      program: initData.program,
    });

    const webPoSignalOutput: any[] = [];
    const bgResponse = await botguard.snapshot({ webPoSignalOutput: webPoSignalOutput as any });
    if (!bgResponse) return null;

    const tokenRes = await fetch('/api/yt-bg-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestKey: initData.requestKey || DEFAULT_REQUEST_KEY,
        botguardResponse: bgResponse,
      }),
    });
    if (!tokenRes.ok) return null;

    const tokenData = (await tokenRes.json()) as BotguardTokenResponse;
    const usableToken = tokenData?.integrityToken || tokenData?.websafeFallbackToken;
    if (!tokenData?.ok || !usableToken || !webPoSignalOutput[0]) {
      return null;
    }

    const minter = await WebPoMinter.create(
      {
        integrityToken: tokenData.integrityToken,
        estimatedTtlSecs: tokenData.estimatedTtlSecs ?? 43200,
        mintRefreshThreshold: tokenData.mintRefreshThreshold ?? 0,
        websafeFallbackToken: tokenData.websafeFallbackToken,
      },
      webPoSignalOutput
    );

    const sessionPoToken = await minter.mintAsWebsafeString(initData.visitorData);
    if (!sessionPoToken) return null;

    const ttlSecs = tokenData.estimatedTtlSecs ?? 3600;
    const ttlMs = Math.max(300_000, (ttlSecs - 120) * 1000);

    const session: BotguardSession = {
      visitorData: initData.visitorData,
      minter,
      sessionPoToken,
      expiresAt: Date.now() + ttlMs,
    };

    cachedSession = session;
    mintedVideoTokens.clear();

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

function getOrStartSession(forceRefresh = false): Promise<BotguardSession | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);

  if (!forceRefresh && hasValidSession(cachedSession)) {
    return Promise.resolve(cachedSession);
  }

  if (!sessionPromise) {
    sessionPromise = createBotguardSession().finally(() => {
      sessionPromise = null;
    });
  }

  return sessionPromise;
}

export function warmYouTubeBotguard(): void {
  if (typeof window === 'undefined') return;
  if (hasValidSession(cachedSession)) return;
  void getOrStartSession(false);
}

export function invalidateYouTubeBotguardSession(): void {
  cachedSession = null;
  mintedVideoTokens.clear();
}

export async function getYouTubePoContextForVideo(
  videoId?: string | null,
  options?: { forceRefresh?: boolean; timeoutMs?: number }
): Promise<YouTubePoContext | null> {
  if (typeof window === 'undefined') return null;

  const forceRefresh = options?.forceRefresh ?? false;
  const timeoutMs = options?.timeoutMs ?? INIT_TIMEOUT_MS;

  let session: BotguardSession | null = null;
  if (!forceRefresh && hasValidSession(cachedSession)) {
    session = cachedSession;
  } else {
    session = await Promise.race([
      getOrStartSession(forceRefresh),
      new Promise<null>((resolve) => {
        window.setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
  }

  if (!session) return null;

  if (!videoId || !VIDEO_ID_REGEX.test(videoId)) {
    return {
      visitorData: session.visitorData,
      poToken: session.sessionPoToken,
    };
  }

  const now = Date.now();
  pruneExpiredVideoTokens(now);

  const cachedVid = mintedVideoTokens.get(videoId);
  if (!forceRefresh && cachedVid && cachedVid.expiresAt > now) {
    return {
      visitorData: session.visitorData,
      poToken: cachedVid.token,
    };
  }

  try {
    const token = await session.minter.mintAsWebsafeString(videoId);
    if (token) {
      mintedVideoTokens.set(videoId, {
        token,
        expiresAt: now + VIDEO_TOKEN_TTL_MS,
      });
      return {
        visitorData: session.visitorData,
        poToken: token,
      };
    }
  } catch {
    // Fall back to the session PO token if per-video minting fails.
  }

  return {
    visitorData: session.visitorData,
    poToken: session.sessionPoToken,
  };
}