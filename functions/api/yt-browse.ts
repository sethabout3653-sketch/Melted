// Cloudflare Worker / Pages Function: Pure Web-API YouTube search/browse (zero youtubei.js / zero fflate)

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface BrowseItem {
  id: string;
  title: string;
  author: string;
  thumbnail: string;
  duration: number;
  durationText: string;
  views: string;
  isShort: boolean;
}

function textOf(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node.trim();
  if (typeof node.simpleText === 'string') return node.simpleText.trim();
  if (Array.isArray(node.runs)) {
    return node.runs.map((r: any) => String(r?.text || '')).join('').trim();
  }
  return '';
}

function parseDurationSec(text: string): number {
  const parts = String(text || '').trim().split(':').map((n) => parseInt(n, 10));
  if (!parts.length || parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function extractVideosFromPayload(
  root: any,
  type: 'video' | 'shorts',
  limit: number
): { items: BrowseItem[]; continuation: string | null } {
  const items: BrowseItem[] = [];
  const seen = new Set<string>();
  let continuation: string | null = null;

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = node as Record<string, any>;

    if (!continuation && obj.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token) {
      continuation = String(obj.continuationItemRenderer.continuationEndpoint.continuationCommand.token);
    }

    if (items.length < limit) {
      const vr = obj.videoRenderer;
      if (vr?.videoId && /^[A-Za-z0-9_-]{6,20}$/.test(vr.videoId) && !seen.has(vr.videoId)) {
        const isShort = Boolean(
          vr.navigationEndpoint?.reelWatchEndpoint ||
            String(vr.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url || '').includes('/shorts/')
        );
        if ((type === 'video' && !isShort) || (type === 'shorts' && isShort)) {
          seen.add(vr.videoId);
          const thumbs = vr.thumbnail?.thumbnails || [];
          const thumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`;
          const durationText = textOf(vr.lengthText);
          items.push({
            id: vr.videoId,
            title: textOf(vr.title) || 'Untitled',
            author: textOf(vr.ownerText || vr.longBylineText || vr.shortBylineText),
            thumbnail: thumb.startsWith('//') ? `https:${thumb}` : thumb,
            duration: parseDurationSec(durationText),
            durationText,
            views: textOf(vr.shortViewCountText || vr.viewCountText),
            isShort,
          });
        }
      }

      const reel = obj.reelItemRenderer || obj.shortsLockupViewModel;
      const reelId =
        reel?.videoId ||
        reel?.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ||
        reel?.entityId?.replace?.(/^shorts-shelf-item-/, '');
      if (
        type === 'shorts' &&
        reelId &&
        /^[A-Za-z0-9_-]{6,20}$/.test(reelId) &&
        !seen.has(reelId)
      ) {
        seen.add(reelId);
        const thumbs = reel?.thumbnail?.thumbnails || reel?.thumbnailViewModel?.thumbnailViewModel?.image?.sources || [];
        const thumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${reelId}/hqdefault.jpg`;
        items.push({
          id: reelId,
          title:
            textOf(reel?.headline) ||
            String(reel?.overlayMetadata?.primaryText?.content || '') ||
            'YouTube Short',
          author: '',
          thumbnail: thumb.startsWith('//') ? `https:${thumb}` : thumb,
          duration: 0,
          durationText: '',
          views: String(reel?.overlayMetadata?.secondaryText?.content || textOf(reel?.viewCountText) || ''),
          isShort: true,
        });
      }
    }

    for (const val of Object.values(obj)) walk(val);
  };

  walk(root);
  return { items, continuation };
}

export async function onRequest(context: { request: Request }) {
  const { request } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    });
  }

  if (request.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const url = new URL(request.url);
    const rawQuery = (url.searchParams.get('q') || '').trim();
    const type = (url.searchParams.get('type') === 'shorts' ? 'shorts' : 'video') as 'video' | 'shorts';
    const limit = Math.max(1, Math.min(60, Number.parseInt(url.searchParams.get('limit') || '30', 10)));
    const cursor = url.searchParams.get('cursor') || undefined;

    const searchQuery = rawQuery || (type === 'shorts' ? '#shorts' : 'trending now');
    const body: Record<string, any> = {
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250101.00.00',
          hl: 'en',
          gl: 'US',
        },
      },
      ...(cursor ? { continuation: cursor } : { query: searchQuery }),
    };

    const ytRes = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://www.youtube.com',
        'User-Agent': CHROME_UA,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6500),
    });

    if (!ytRes.ok) {
      return new Response(
        JSON.stringify({ ok: false, error: `YouTube search HTTP ${ytRes.status}` }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        }
      );
    }

    const data = await ytRes.json();
    const parsed = extractVideosFromPayload(data, type, limit);
    return new Response(JSON.stringify({ ok: true, ...parsed }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Internal server error' }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      }
    );
  }
}

export const config = {
  maxDuration: 60,
  staleWhileRevalidate: 0,
};