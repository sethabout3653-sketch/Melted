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

export type YoutubeBrowseKind = 'video' | 'shorts';

export interface YoutubeBrowseItem {
  id: string;
  title: string;
  author: string;
  thumbnail: string;
  duration: number;
  durationText: string;
  views: string;
  published: string;
  isLive: boolean;
  isShort: boolean;
}

export interface YoutubeBrowsePage {
  items: YoutubeBrowseItem[];
  continuation?: string;
}

interface YoutubeBrowseSession {
  kind: YoutubeBrowseKind;
  cursor: any;
  createdAt: number;
}

const youtubeBrowseSessions = new Map<string, YoutubeBrowseSession>();
let youtubeBrowseSessionSeq = 0;

function createBrowseSessionId(): string {
  youtubeBrowseSessionSeq = (youtubeBrowseSessionSeq + 1) % 1_000_000;
  return `${Date.now().toString(36)}${youtubeBrowseSessionSeq.toString(36)}`;
}

function pruneBrowseSessions(): void {
  const now = Date.now();
  for (const [key, session] of youtubeBrowseSessions) {
    if (now - session.createdAt > 20 * 60_000) {
      youtubeBrowseSessions.delete(key);
    }
  }
}

function stringOf(value: any): string {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value.text === 'string') return value.text.trim();
  try {
    const str = String(value);
    return str === '[object Object]' ? '' : str.trim();
  } catch {
    return '';
  }
}

function parseDurationText(value: string): number {
  if (!value) return 0;
  const parts = value
    .trim()
    .split(':')
    .map((part) => parseInt(part, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return 0;
}

function normalizeVideoId(node: any): string {
  const endpoint =
    node?.on_tap_endpoint ||
    node?.endpoint ||
    node?.service_endpoint ||
    node?.navigation_endpoint;
  const candidates = [
    node?.video_id,
    node?.id,
    node?.content_id,
    node?.entity_id,
    endpoint?.payload?.videoId,
    endpoint?.payload?.video_id,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && /^[A-Za-z0-9_-]{11}$/.test(candidate)) {
      return candidate;
    }
  }
  return '';
}

function normalizeThumbnail(node: any): string {
  const groups = [
    node?.thumbnails,
    node?.thumbnail,
    node?.content_image?.image,
    node?.content_image?.primary_thumbnail?.image,
    node?.content_image?.thumbnails,
  ];
  for (const group of groups) {
    if (!Array.isArray(group) || group.length === 0) continue;
    // Most Innertube payloads order thumbnails from smallest to largest.
    const url = group[group.length - 1]?.url || group[0]?.url;
    if (typeof url === 'string' && url) {
      return url.startsWith('//') ? `https:${url}` : url;
    }
  }
  return '';
}

function collectLockupMetadataText(node: any): string[] {
  const rows = node?.metadata?.metadata?.metadata_rows;
  if (!Array.isArray(rows)) return [];
  const parts: string[] = [];
  for (const row of rows) {
    const rowParts = row?.metadata_parts;
    if (!Array.isArray(rowParts)) continue;
    for (const part of rowParts) {
      const text = stringOf(part?.text);
      if (text) parts.push(text);
    }
  }
  return parts;
}

function normalizeBrowseNode(node: any, kind: YoutubeBrowseKind): YoutubeBrowseItem | null {
  if (!node || typeof node !== 'object') return null;
  const id = normalizeVideoId(node);
  if (!id) return null;

  const title =
    stringOf(node.title) ||
    stringOf(node.metadata?.title) ||
    stringOf(node.overlay_metadata?.primary_text) ||
    'Untitled video';

  const lockupParts = collectLockupMetadataText(node);
  const author =
    stringOf(node.author?.name) ||
    (typeof node.author === 'string' ? node.author.trim() : '') ||
    stringOf(node.long_byline_text) ||
    stringOf(node.short_byline_text) ||
    lockupParts.find((part) => !/views?|watching|ago|streamed|premiere/i.test(part)) ||
    '';

  const durationObj = node.duration;
  let duration = 0;
  let durationText = '';
  if (durationObj && typeof durationObj === 'object' && typeof durationObj.seconds === 'number') {
    duration = durationObj.seconds;
    durationText = stringOf(durationObj.text);
  }
  if (!duration) {
    const durationCandidate =
      node.length_text ||
      (durationObj && typeof durationObj.text === 'string' ? durationObj : null) ||
      (typeof durationObj === 'string' ? durationObj : null);
    const rawText = stringOf(durationCandidate);
    if (rawText) {
      duration = parseDurationText(rawText);
      durationText = rawText;
    }
  }
  if (!durationText && duration > 0) {
    const mins = Math.floor(duration / 60);
    const secs = Math.floor(duration % 60);
    durationText = `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  const views =
    stringOf(node.view_count) ||
    stringOf(node.short_view_count) ||
    stringOf(node.views) ||
    stringOf(node.overlay_metadata?.secondary_text) ||
    lockupParts.find((part) => /views?|watching/i.test(part)) ||
    '';
  const published =
    stringOf(node.published) ||
    lockupParts.find((part) => /ago|streamed|premiere/i.test(part)) ||
    '';

  let isLive = Boolean(node.is_live);
  if (!isLive && Array.isArray(node.badges)) {
    isLive = node.badges.some((badge: any) =>
      /^live$/i.test(stringOf(badge?.text) || stringOf(badge))
    );
  }

  const rawIsShort =
    node.content_type === 'SHORT' ||
    node.is_short === true ||
    node.is_short === 'true' ||
    Boolean(node.overlay_metadata) ||
    Boolean(node.entity_id);

  return {
    id,
    title,
    author,
    thumbnail: normalizeThumbnail(node) || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    duration,
    durationText,
    views,
    published,
    isLive,
    isShort: kind === 'shorts' || rawIsShort,
  };
}

function extractBrowseItems(
  cursor: any,
  kind: YoutubeBrowseKind,
  limit: number
): YoutubeBrowseItem[] {
  let raw: any[] = [];
  try {
    raw = Array.from(cursor?.videos || []);
  } catch {}
  if (!raw.length) {
    try {
      raw = Array.from(cursor?.results || []);
    } catch {}
  }

  const seen = new Set<string>();
  const items: YoutubeBrowseItem[] = [];
  for (const node of raw) {
    const item = normalizeBrowseNode(node, kind);
    if (!item || seen.has(item.id)) continue;
    if (kind === 'video' && item.isShort) continue;
    seen.add(item.id);
    items.push(item);
    if (items.length >= limit) break;
  }
  return items;
}

async function fetchInitialBrowse(
  yt: Innertube,
  query: string,
  kind: YoutubeBrowseKind
): Promise<any> {
  if (query) {
    return yt.search(query, { type: kind === 'shorts' ? 'shorts' : 'video' });
  }
  if (kind === 'shorts') {
    return yt.search('#shorts', { type: 'shorts' });
  }
  try {
    const home = await yt.getHomeFeed();
    const homeItems = extractBrowseItems(home, 'video', 30);
    if (homeItems.length >= 4) return home;
  } catch {}
  return yt.search('trending now', { type: 'video' });
}

/**
 * Browses YouTube through Innertube (search, home feed, and Shorts) and
 * returns normalized, cursor-paginated video metadata for the custom player.
 */
export async function browseYoutubeInnertube(
  options: {
    query?: string;
    kind?: YoutubeBrowseKind;
    continuation?: string;
    limit?: number;
  },
  proxyKey: string,
  customFetch: typeof fetch,
  poContext?: YoutubePoContext
): Promise<YoutubeBrowsePage> {
  const kind: YoutubeBrowseKind = options.kind === 'shorts' ? 'shorts' : 'video';
  const limit = Math.max(1, Math.min(60, options.limit || 30));
  pruneBrowseSessions();

  let continuationId = (options.continuation || '').trim();
  let cursor: any = null;

  if (continuationId) {
    const session = youtubeBrowseSessions.get(continuationId);
    if (session && session.kind === kind) {
      try {
        cursor = await session.cursor.getContinuation();
      } catch {
        youtubeBrowseSessions.delete(continuationId);
        continuationId = '';
        cursor = null;
      }
    } else {
      continuationId = '';
    }
  }

  if (!cursor) {
    const yt = await getInnertubeInstance(proxyKey, customFetch, poContext);
    const query = (options.query || '').trim();
    cursor = await fetchInitialBrowse(yt, query, kind);
    continuationId = '';
  }

  let items = extractBrowseItems(cursor, kind, limit);

  // The signed-out home feed can be empty; fall back to a trending search.
  if (
    !items.length &&
    !continuationId &&
    !(options.query || '').trim() &&
    kind === 'video'
  ) {
    try {
      const yt = await getInnertubeInstance(proxyKey, customFetch, poContext);
      cursor = await yt.search('trending now', { type: 'video' });
      items = extractBrowseItems(cursor, kind, limit);
    } catch {}
  }

  let nextContinuation: string | undefined;
  try {
    if (cursor?.has_continuation) {
      if (!continuationId) continuationId = createBrowseSessionId();
      youtubeBrowseSessions.set(continuationId, { kind, cursor, createdAt: Date.now() });
      nextContinuation = continuationId;
    } else if (continuationId) {
      youtubeBrowseSessions.delete(continuationId);
    }
  } catch {}

  return { items, continuation: nextContinuation };
}

