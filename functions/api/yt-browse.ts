// Cloudflare Pages Function: YouTube browse/search via youtubei.js cf-worker build
// Signed-out mode (retrieve_player:false) avoids eval()/JS decipher on the edge.
// No cookies or bot verification required.

import Innertube from 'youtubei.js/cf-worker';

const TYPE_VIDEO = 'video';
const TYPE_SHORTS = 'shorts';

export async function onRequest(context: { request: Request }) {
  const { request } = context;

  // Handle preflight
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

  // Only allow GET
  if (request.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const url = new URL(request.url);
    const query = (url.searchParams.get('q') || '').trim();
    const type = (url.searchParams.get('type') || TYPE_VIDEO) as 'video' | 'shorts';
    const limit = Math.max(1, Math.min(60, Number.parseInt(url.searchParams.get('limit') || '30', 10)));
    const cursor = url.searchParams.get('cursor') || undefined;

    // Initialize Innertube with cf-worker platform build
    // retrieve_player:false avoids edge-incompatible JavaScript evaluation
    // generate_session_locally:true enables signed-out mode (no cookies/PO token)
    let yt: Innertube.Innertube;
    try {
      yt = await Innertube.create({
        fetch: (input, init) => fetch(input, init),
        cache: new (Innertube as any).UniversalCache(false),
        generate_session_locally: true,
        retrieve_player: false,
        client_type: 'WEB',
        lang: 'en',
        location: 'US',
      });
    } catch (initErr) {
      console.error('Innertube init failed:', initErr);
      return new Response(
        JSON.stringify({ ok: false, error: 'YouTube Innertube initialization failed' }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
        }
      );
    }

    // --- Browse / search ---
    let page: any;
    try {
      if (cursor) {
        // Continuation-based pagination
        // (In a full implementation, persist cursor sessions in KV; here we fall back)
        page = await browseWithCursor(yt, query, type, limit);
      } else {
        page = await browseInitial(yt, query, type, limit);
      }
    } catch (browseErr) {
      console.error('YouTube browse error:', browseErr);
      return new Response(
        JSON.stringify({ ok: false, error: (browseErr as Error).message || 'YouTube browse failed' }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
        }
      );
    }

    return new Response(JSON.stringify(page), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (err: any) {
    console.error('Unhandled yt-browse error:', err);
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Internal server error' }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  }
}

// --- Initial browse (no cursor) ---
async function browseInitial(
  yt: Innertube.Innertube,
  query: string,
  type: 'video' | 'shorts',
  limit: number
): Promise<any> {
  let cursor: any;

  if (query) {
    // Signed-out search
    try {
      const result = await yt.search(query, { type });
      cursor = result;
    } catch {
      // Fallback to trending
      try {
        const result = await yt.search('trending now', { type });
        cursor = result;
      } catch {
        return { ok: true, items: [], continuation: null };
      }
    }
  } else if (type === 'shorts') {
    // Signed-out #shorts search
    try {
      const result = await yt.search('#shorts', { type: 'shorts' });
      cursor = result;
    } catch {
      return { ok: true, items: [], continuation: null };
    }
  } else {
    // Home feed fallback
    try {
      const home = await yt.getHomeFeed();
      // Extract items from home
      cursor = extractHomeItems(home, limit);
    } catch {
      try {
        const result = await yt.search('trending now', { type: 'video' });
        cursor = result;
      } catch {
        return { ok: true, items: [], continuation: null };
      }
    }
  }

  // Normalize items
  const items = normalizeItems(cursor, type, limit);
  const continuation = cursor?.has_continuation ? 'session-' + Math.random().toString(36).slice(2) : null;

  return {
    ok: true,
    items,
    continuation,
  };
}

// --- Continuation-based browse ---
async function browseWithCursor(
  yt: Innertube.Innertube,
  query: string,
  type: 'video' | 'shorts',
  limit: number
): Promise<any> {
  // Try to get continuation from session storage
  // For now, fall back to initial browse
  return await browseInitial(yt, query, type, limit);
}

// --- Home feed item extraction ---
function extractHomeItems(home: any, limit: number): any[] {
  try {
    const videos = home?.videos || home?.results || [];
    if (!Array.isArray(videos)) return [];
    return videos
      .slice(0, limit)
      .map((v: any) => ({
        video_id: v?.video_id || v?.id || '',
        title: stringOf(v.title),
        author: stringOf(v.author?.name) || '',
        thumbnail: normalizeThumbnail(v) || '',
        duration: 0,
        durationText: '',
        views: stringOf(v.view_count),
        isShort: false,
      }))
      .filter((x: any) => x.video_id);
  } catch {
    return [];
  }
}

// --- Item normalization ---
function normalizeItems(cursor: any, type: 'video' | 'shorts', limit: number): any[] {
  try {
    let raw: any[] = [];
    if (cursor?.videos) raw = Array.from(cursor.videos);
    else if (cursor?.results) raw = Array.from(cursor.results);

    if (!raw.length) return [];

    const seen = new Set<string>();
    const items: any[] = [];

    for (const node of raw) {
      let id = '';
      if (node?.video_id) id = String(node.video_id);
      else if (node?.id) id = String(node.id);
      else if (node?.entity_id) id = String(node.entity_id);

      if (!id || seen.has(id)) continue;
      seen.add(id);

      const isShort =
        node?.content_type === 'SHORT' ||
        node?.is_short === true ||
        node?.is_short === 'true' ||
        Boolean(node?.overlay_metadata) ||
        Boolean(node?.entity_id);

      // Kind filter
      if (type === 'video' && isShort) continue;
      if (type === 'shorts' && !isShort) continue;

      items.push({
        id,
        title: stringOf(node.title) || 'Untitled',
        author: stringOf(node.author?.name) || stringOf(node.long_byline_text) || '',
        thumbnail: normalizeThumbnail(node) || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        duration: 0,
        durationText: node?.length_text || '',
        views: stringOf(node.view_count) || stringOf(node.short_view_count) || '',
        isShort,
      });

      if (items.length >= limit) break;
    }

    return items;
  } catch {
    return [];
  }
}

// --- Utility: stringOf ---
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

// --- Utility: thumbnail ---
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
    const url = group[group.length - 1]?.url || group[0]?.url;
    if (typeof url === 'string' && url) return url.startsWith('//') ? `https:${url}` : url;
  }
  return '';
}

// Export Cloudflare-friendly config
export const config = {
  maxDuration: 60,
  staleWhileRevalidate: 0,
};