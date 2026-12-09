export interface YouTubePoContext {
  poToken?: string;
  visitorData?: string;
}

export function warmYouTubeBotguard(): void {}

export async function getYouTubePoContextForVideo(
  _videoId?: string | null,
  _options?: { forceRefresh?: boolean; timeoutMs?: number }
): Promise<YouTubePoContext | null> {
  return null;
}
