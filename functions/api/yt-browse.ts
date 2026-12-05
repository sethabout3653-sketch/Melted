// Cloudflare Pages Function: YouTube browse/search via youtubei.js cf-worker build
// Uses signed-out (no PO token) Innertube browsing with retrieve_player:false
// to avoid eval()/JS decipher on the edge.

import Innertube from 'youtubei.js';

const TYPE_VIDEO = 'video';
const TYPE_SHORTS = 'shorts';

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

  const url = new URL(request.url);
  const query = (url.searchParams.get('q') || '').trim();
  const type = (url.searchParams.get('type') || TYPE_VIDEO) as 'video' | 'shorts';
  const limit = Number.parseInt(url.searchParams.get('limit') || '30', 10);
  const cursor = url.searchParams.get('cursor') || undefined;

  const effectiveLimit = Math.max(1, Math.min(60, limit));

  // Use the cf-worker platform build of youtubei.js
  // With retrieve_player:false to avoid edge-incompatible JS evaluation
  let yt: any;
  try {
    yt = await Innertube.create({
      fetch: request,
      cache: new (Innertube as any).UniversalCache(false),
      generate_session_locally: true,
      retrieve_player: false,
      client_type: 'WEB',
      lang: 'en',
      location: 'US',
    });
  } catch (e) {
    console.error('YouTube Innertube init failed:', e);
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

  try {
    let page: any;
    if (cursor) {
      // Continuation-based pagination
      try {
        const sessionKey = `yt_cursors:${cursor}`;
        // In a full implementation, persist cursor sessions in KV or memory
        // For now, fall back to initial fetch
        page = await browseInitial(yt, query, type, effectiveLimit);
      } catch (e) {
        page = await browseInitial(yt, query, type, effectiveLimit);
      }
    } else {
      page = await browseInitial(yt, query, type, effectiveLimit);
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
    console.error('YouTube browse error:', err);
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'YouTube browse failed' }),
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
      // Fallback trending search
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
      // Extract video items from home feed
      cursor = extractItemsFromHome(home, limit);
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
  const items = normalizeItems(cursor, type, effectiveLimit);
  const continuation = cursor?.has_continuation ? 'session-' + Math.random().toString(36).slice(2) : null;

  return {
    ok: true,
    items,
    continuation,
  };
}

function extractItemsFromHome(home: any, limit: number): any {
  // Try to extract videos from Innertube home feed structure
  try {
    const videos = home?.videos || home?.results || [];
    return Array.isArray(videos) ? videos.slice(0, limit) : [];
  } catch {
    return [];
  }
}

function normalizeItems(cursor: any, type: 'video' | 'shorts', limit: number): any[] {
  try {
    let raw: any[] = [];
    if (cursor?.videos) {
      raw = Array.from(cursor.videos);
    } else if (cursor?.results) {
      raw = Array.from(cursor.results);
    }

    if (!raw.length) return [];

    const seen = new Set<string>();
    const items: any[] = [];

    for (const node of raw) {
      let id = '';
      let title = 'Untitled';
      let author = '';
      let thumbnail = '';
      let duration = 0;
      let durationText = '';
      let views = '';
      let isShort = false;

      // Extract video ID from various possible node shapes
      if (node?.video_id) id = node.video_id;
      else if (node?.id) id = String(node.id);
      else if (node?.entity_id) id = String(node.entity_id);

      if (!id) continue;

      // Avoid deduping against internal IDs
      if (seen.has(id)) continue;
      seen.add(id);

      // Title
      title = stringOf(node.title) || title;

      // Author
      author = stringOf(node.author?.name) || stringOf(node.long_byline_text) || '';

      // Thumbnail
      thumbnail = normalizeThumbnail(node) || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

      // Duration
      const durObj = node.duration;
      if (durObj && typeof durObj === 'object' && typeof durObj.seconds === 'number') {
        duration = durObj.seconds;
        durationText = stringOf(durObj.text);
      }
      if (!durationText) {
        durationText = node.length_text || '';
      }

      // Views
      views = stringOf(node.view_count) || stringOf(node.short_view_count) || stringOf(node.views) || '';

      // Shorts detection
      isShort =
        node.content_type === 'SHORT' ||
        node.is_short === true ||
        node.is_short === 'true' ||
        Boolean(node.overlay_metadata) ||
        Boolean(node.entity_id);

      // Kind filter: exclude Shorts from regular feeds, exclude regulars from Shorts feeds
      if (type === 'video' && isShort) continue;
      if (type === 'shorts' && !isShort) continue;

      items.push({
        id,
        title,
        author,
        thumbnail,
        duration,
        durationText,
        views,
        isShort,
      });

      if (items.length >= limit) break;
    }

    return items;
  } catch {
    return [];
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
    if (typeof url === 'string' && url) {
      return url.startsWith('//') ? `https:${url}` : url;
    }
  }
  return '';
}

export const config = {
  // Default Cache Max-Age in seconds for CDN
  maxDuration: 60,
  // Disable serving from edge cache; we want fresh YouTube data
  staleWhileRevalidate: 0,
};