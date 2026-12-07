// Runtime-agnostic Web API handler for /api/music/* (Cloudflare Workers & Pages Functions)
// Strictly implements x8rr/music sources (Tidal catalog + YouTube Music + SoundCloud/Audius fallback) + multi-provider synced lyrics.

import {
  resolveHifiMirrorStream,
  resolveNonYoutubeFallbackAudio,
  rewriteAudioHlsPlaylist,
} from './musicFallbackResolver';
import { fetchBestSyncedLyrics } from './lyricsEngine';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TIDAL_API = 'https://api.tidal.com/v1';
const TIDAL_AUTH = 'https://auth.tidal.com/v1/oauth2/token';
const DEFAULT_TIDAL_ID = 'txNoH4kkV41MfH25';
const DEFAULT_TIDAL_SECRET = 'dQjy0MinCEvxi1O4UmxvxWnDjt4cgHBPw8ll6nYBk98=';
const YTM_SONGS_PARAMS = 'EgWKAQIIAWoKEAkQBRALEAoQBA==';

const BROWSE_PLAYLISTS: Record<string, { title: string; uuid: string }> = {
  hits: { title: "Today's Top Hits", uuid: 'edf3b7d2-cb42-41d7-93c0-afa2a395521b' },
  pop: { title: 'Pop Hits', uuid: '36ea71a8-445e-41a4-82ab-6628c581535d' },
  hiphop: { title: 'Hip-Hop & Rap', uuid: '406948b1-a8d4-493d-9672-90df47580540' },
  rnb: { title: 'R&B & Soul', uuid: '3dd419f2-ab69-4c94-b418-9e8f7595c684' },
  indie: { title: 'Indie & Alt', uuid: '13f9d6c8-58e6-4869-8d9b-000d0ff95f0b' },
  rock: { title: 'Rock Anthems', uuid: '94fe2b9b-096d-4b39-8129-d5b8e774e9b3' },
  electronic: { title: 'Electronic & Dance', uuid: '4261748a-4287-4758-aaab-6d5be3e99e52' },
  latin: { title: 'Latin Urbano', uuid: 'e4d5a592-5957-421c-8106-a28616a5feff' },
  kpop: { title: 'K-Pop Wave', uuid: 'ef02ddf5-f1c3-46cb-8110-8cdc797fce82' },
  chill: { title: 'Late Night Chill', uuid: 'f2e0f969-2e48-49bc-b03f-9354ad50fe14' },
};

const ALLOWED_ART_SUFFIXES = [
  '.tidal.com',
  '.ytimg.com',
  '.googleusercontent.com',
  '.ggpht.com',
];

function isDisallowedHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host === '0.0.0.0' || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fe80:|fc|fd)/.test(host)) return true;
  return false;
}

function assertSafeUrl(rawUrl: string): URL {
  const u = new URL(rawUrl);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Bad protocol');
  if (isDisallowedHost(u.hostname)) throw new Error('Disallowed host');
  return u;
}

function jsonRes(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, Content-Type, Accept',
    },
  });
}

function artProxy(raw?: string | null): string | null {
  if (!raw) return null;
  return raw.startsWith('/api/music/art?') ? raw : `/api/music/art?u=${encodeURIComponent(raw)}`;
}

function tidalCover(uuid?: string | null, size = '640x640'): string | null {
  return uuid ? artProxy(`https://resources.tidal.com/images/${uuid.replace(/-/g, '/')}/${size}.jpg`) : null;
}

function norm(s: string): string {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
    .toLowerCase()
    .replace(/\([^)]*(feat|ft|with|remaster|deluxe|explicit|clean|version|edit|bonus|official|audio|video|lyric)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTitle(title: string): string {
  return String(title || '')
    .replace(/\s*\((feat\.?|ft\.?|with)\s+[^)]+\)/gi, '')
    .replace(/\s*\[(explicit|clean|remastered|deluxe|bonus track)\]/gi, '')
    .replace(/\s*-\s*(remastered.*|single version|album version|radio edit|explicit)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreMatch(cTitle: string, cArtist: string, cDur: number, wTitle: string, wArtist: string, wDur?: number): number {
  const ct = norm(cTitle);
  const wt = norm(wTitle);
  const ca = norm(cArtist);
  const wa = norm(wArtist);
  if (!ct || !wt) return 0;
  let score = 0;
  if (ct === wt) score += 60;
  else if (ct.includes(wt) || wt.includes(ct)) score += 38;
  else {
    const wWords = wt.split(' ').filter((w) => w.length > 1);
    const hits = wWords.filter((w) => ct.includes(w)).length;
    if (wWords.length) score += Math.round((hits / wWords.length) * 32);
  }
  if (wa && ca) {
    if (ca === wa || ca.includes(wa) || wa.includes(ca)) score += 35;
    else {
      const aWords = wa.split(' ').filter((w) => w.length > 1);
      const hits = aWords.filter((w) => ca.includes(w)).length;
      if (aWords.length) score += Math.round((hits / aWords.length) * 24);
    }
  }
  const cLow = cTitle.toLowerCase();
  const wLow = wTitle.toLowerCase();
  for (const tag of ['karaoke', 'tribute', 'cover', '8d audio', 'slowed', 'reverb', 'sped up', 'nightcore', 'instrumental', 'ringtone']) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 40;
  }
  for (const tag of ['official video', 'music video', 'lyric video', 'lyrics video', 'live at', 'concert']) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 25;
  }
  const caLow = cArtist.toLowerCase();
  if (caLow.endsWith('- topic') || cLow.includes('official audio')) {
    score += 18;
  }
  if (wDur && wDur > 20 && cDur > 20) {
    const diff = Math.abs(cDur - wDur);
    if (diff <= 3) score += 20;
    else if (diff <= 8) score += 12;
    else if (diff <= 20) score += 4;
    else if (diff > 60) score -= 25;
  }
  return score;
}

let tidalToken: { tok: string; exp: number } | null = null;
async function getTidalToken(): Promise<string> {
  if (tidalToken && Date.now() < tidalToken.exp - 60_000) return tidalToken.tok;
  const auth = btoa(`${DEFAULT_TIDAL_ID}:${DEFAULT_TIDAL_SECRET}`);
  const r = await fetch(TIDAL_AUTH, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  const d = (await r.json()) as { access_token: string; expires_in?: number };
  tidalToken = { tok: d.access_token, exp: Date.now() + (d.expires_in ?? 86400) * 1000 };
  return tidalToken.tok;
}

async function tidalApi(path: string, params: Record<string, string | number> = {}): Promise<any> {
  const tok = await getTidalToken();
  const qs = new URLSearchParams({ countryCode: 'US', ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) });
  const r = await fetch(`${TIDAL_API}${path}?${qs}`, { headers: { Authorization: `Bearer ${tok}` } });
  if (!r.ok) throw new Error(`Tidal ${r.status}`);
  return r.json();
}

function mapTidalTrack(t: any) {
  const cover = tidalCover(t.album?.cover);
  const artists = Array.isArray(t.artists) && t.artists.length ? t.artists.map((a: any) => ({ id: a.id, name: a.name })) : [{ name: t.artist?.name || 'Artist' }];
  return {
    id: `tidal:${t.id}`,
    tidalId: Number(t.id),
    title: t.title || 'Untitled',
    artist: artists.map((a: any) => a.name).join(', '),
    artists,
    album: t.album ? { id: t.album.id, title: t.album.title, cover } : undefined,
    duration: Number(t.duration || 0),
    explicit: Boolean(t.explicit),
    cover,
    source: 'tidal',
    trackNumber: t.trackNumber,
  };
}

function mapTidalAlbum(a: any) {
  return {
    id: Number(a.id),
    title: a.title || 'Untitled Album',
    artist: Array.isArray(a.artists) && a.artists.length ? a.artists.map((x: any) => x.name).join(', ') : (a.artist?.name || 'Artist'),
    artistId: a.artist?.id || a.artists?.[0]?.id,
    cover: tidalCover(a.cover),
    releaseDate: a.releaseDate,
    numberOfTracks: a.numberOfTracks,
    explicit: Boolean(a.explicit),
  };
}

function mapTidalArtist(a: any) {
  return { id: Number(a.id), name: a.name || 'Artist', picture: tidalCover(a.picture, '480x480'), popularity: Number(a.popularity || 0) };
}

async function searchYtm(q: string, limit = 16, songsOnly = true) {
  try {
    const r = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA,
        'X-Youtube-Client-Name': '67',
        'X-Youtube-Client-Version': '1.20250101.01.00',
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
      },
      body: JSON.stringify({
        context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'US' } },
        query: q,
        ...(songsOnly ? { params: YTM_SONGS_PARAMS } : {}),
      }),
    });
    if (!r.ok) return [];
    const d = (await r.json()) as any;
    const out: any[] = [];
    const seen = new Set<string>();

    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object' || out.length >= limit) return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      const obj = node as Record<string, any>;
      const it = obj.musicResponsiveListItemRenderer;
      if (it) {
        const vid =
          it?.playlistItemData?.videoId ||
          it?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId ||
          it?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.navigationEndpoint?.watchEndpoint?.videoId;
        if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid) && !seen.has(vid)) {
          seen.add(vid);
          const cols = it.flexColumns || [];
          const title = (cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((x: any) => x.text).join('').trim() || 'Untitled';
          const metaParts: string[] = [];
          for (const mr of cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []) {
            const t = String(mr.text || '').trim();
            if (t && t !== '•') metaParts.push(t);
          }
          let artist = metaParts[0] || 'Artist';
          let albumTitle = '';
          let duration = 0;
          for (const p of metaParts) {
            const dm = p.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
            if (dm) duration = dm[3] ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : Number(dm[1]) * 60 + Number(dm[2]);
          }
          if (metaParts.length >= 3 && !/^\d+:\d{2}/.test(metaParts[1])) albumTitle = metaParts[1];
          if (/^(song|video|single|ep)$/i.test(artist) && metaParts[1]) {
            artist = metaParts[1];
            albumTitle = metaParts[2] && !/^\d+:\d{2}/.test(metaParts[2]) ? metaParts[2] : '';
          }
          const thumbs = it?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
          const rawThumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          const cover = artProxy(rawThumb.replace(/=w\d+-h\d+/, '=w544-h544'));
          out.push({
            id: `ytm:${vid}`,
            ytmId: vid,
            title,
            artist,
            artists: [{ name: artist }],
            album: albumTitle ? { title: albumTitle, cover } : undefined,
            duration,
            explicit: Boolean(it?.badges?.some((b: any) => String(b?.musicInlineBadgeRenderer?.icon?.iconType || '').includes('EXPLICIT'))),
            cover,
            source: 'ytm',
          });
        }
      }
      for (const v of Object.values(obj)) walk(v);
    };

    walk(d);
    return out;
  } catch {
    return [];
  }
}

export async function handleMusicWorkerRequest(request: Request, subPath: string): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': '*' } });
  }

  const url = new URL(request.url);
  const clean = subPath.replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/').filter(Boolean);

  try {
    if (clean === 'source') return jsonRes({ sources: ['tidal', 'ytm'], primaryAudio: 'ytm', unrestricted: true, wordSyncLyrics: true });
    if (clean === 'ping') return jsonRes({ ok: true, timestamp: Date.now() });

    if (clean === 'browse') {
      const albums = await tidalApi('/featured/new/albums', { limit: 20 }).then((d) => (d?.items || []).map(mapTidalAlbum)).catch(() => []);
      const shelves = await Promise.all(
        Object.entries(BROWSE_PLAYLISTS).map(async ([key, meta]) => {
          try {
            const d = await tidalApi(`/playlists/${meta.uuid}/tracks`, { limit: 24 });
            const tracks = (d?.items || []).map(mapTidalTrack);
            return tracks.length > 0 ? { key, title: meta.title, tracks } : { key, title: meta.title, tracks: await searchYtm(`${meta.title} hits`, 16, true) };
          } catch {
            return { key, title: meta.title, tracks: await searchYtm(`${meta.title} hits`, 16, true) };
          }
        })
      );
      return jsonRes({ shelves: shelves.filter((s) => s.tracks.length > 0), albums });
    }

    if (clean === 'search') {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
      if (!q) return jsonRes({ tracks: [], albums: [], artists: [] });
      const source = (url.searchParams.get('source') || 'all').toLowerCase();
      const limit = Math.min(35, Math.max(5, Number(url.searchParams.get('limit')) || 24));
      const [td, ytm] = await Promise.allSettled([
        source !== 'ytm' ? tidalApi('/search', { query: q, limit, types: 'TRACKS,ALBUMS,ARTISTS' }) : Promise.resolve(null),
        source !== 'tidal' ? searchYtm(q, Math.min(20, limit), true) : Promise.resolve([]),
      ]);
      const tdVal = td.status === 'fulfilled' ? td.value : null;
      const tTracks = (tdVal?.tracks?.items || []).map(mapTidalTrack);
      const yTracks = ytm.status === 'fulfilled' ? ytm.value : [];
      const tracks: any[] = [];
      const seen = new Set<string>();
      for (const tr of source === 'tidal' ? tTracks : source === 'ytm' ? yTracks : [...tTracks, ...yTracks]) {
        const k = `${norm(tr.artist.split(',')[0] || '')}::${norm(tr.title)}`;
        if (seen.has(k)) continue;
        seen.add(k);
        tracks.push(tr);
      }
      return jsonRes({
        tracks,
        albums: (tdVal?.albums?.items || []).map(mapTidalAlbum),
        artists: (tdVal?.artists?.items || []).map(mapTidalArtist),
      });
    }

    if (parts[0] === 'album' && parts[1]) {
      if (parts[2] === 'similar') {
        const d = await tidalApi(`/albums/${parts[1]}/similar`, { limit: 12 }).catch(() => ({ items: [] }));
        return jsonRes({ albums: (d?.items || []).map(mapTidalAlbum) });
      }
      const [a, t] = await Promise.all([tidalApi(`/albums/${parts[1]}`), tidalApi(`/albums/${parts[1]}/tracks`, { limit: 100 })]);
      const album = mapTidalAlbum(a);
      return jsonRes({ album, tracks: (t?.items || []).map((x: any) => ({ ...mapTidalTrack(x), album: { id: album.id, title: album.title, cover: album.cover } })) });
    }

    if (parts[0] === 'artist' && parts[1]) {
      if (parts[2] === 'similar') {
        const d = await tidalApi(`/artists/${parts[1]}/similar`, { limit: 12 }).catch(() => ({ items: [] }));
        return jsonRes({ artists: (d?.items || []).map(mapTidalArtist) });
      }
      const [ar, top, alb, eps] = await Promise.all([
        tidalApi(`/artists/${parts[1]}`),
        tidalApi(`/artists/${parts[1]}/toptracks`, { limit: 20 }),
        tidalApi(`/artists/${parts[1]}/albums`, { limit: 30, filter: 'ALBUMS' }),
        tidalApi(`/artists/${parts[1]}/albums`, { limit: 30, filter: 'EPSANDSINGLES' }).catch(() => ({ items: [] })),
      ]);
      return jsonRes({
        artist: mapTidalArtist(ar),
        topTracks: (top?.items || []).map(mapTidalTrack),
        albums: (alb?.items || []).map(mapTidalAlbum),
        epsAndSingles: (eps?.items || []).map(mapTidalAlbum),
      });
    }

    if (clean === 'lookup/album') {
      const q = `${url.searchParams.get('artist') || ''} ${url.searchParams.get('title') || ''}`.trim();
      const d = await tidalApi('/search', { query: q, limit: 5, types: 'ALBUMS' });
      const id = d?.albums?.items?.[0]?.id;
      return id ? jsonRes({ id: Number(id) }) : jsonRes({ error: 'Not found' }, 404);
    }

    if (clean === 'lookup/artist') {
      const d = await tidalApi('/search', { query: url.searchParams.get('name') || '', limit: 5, types: 'ARTISTS' });
      const id = d?.artists?.items?.[0]?.id;
      return id ? jsonRes({ id: Number(id) }) : jsonRes({ error: 'Not found' }, 404);
    }

    if (clean === 'art') {
      const u = assertSafeUrl(url.searchParams.get('u') || '');
      if (!ALLOWED_ART_SUFFIXES.some((s) => u.hostname.toLowerCase().endsWith(s) || u.hostname.toLowerCase() === s.slice(1))) {
        return new Response('Forbidden', { status: 403 });
      }
      const up = await fetch(u.href, { headers: { 'User-Agent': UA } });
      return new Response(up.body, {
        status: up.status,
        headers: { 'Content-Type': up.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin' },
      });
    }

    if (clean === 'resolve') {
      const tidalId = url.searchParams.get('tidalId') ? Number(url.searchParams.get('tidalId')) : undefined;
      const ytmId = url.searchParams.get('ytmId') || '';
      const title = cleanTitle(url.searchParams.get('title') || '');
      const artist = (url.searchParams.get('artist') || '').split(/[,&]|feat\.|ft\.| x /i)[0].trim();
      const duration = url.searchParams.get('duration') ? Number(url.searchParams.get('duration')) : undefined;

      if (tidalId) {
        const hifiUrl = await resolveHifiMirrorStream(tidalId);
        if (hifiUrl) {
          return jsonRes({
            ok: true,
            streamUrl: `/api/music/stream?u=${encodeURIComponent(hifiUrl)}`,
            kind: 'direct',
            source: 'tidal',
            bitrate: 'HiFi',
            matchedDuration: duration && duration > 0 ? Math.round(duration) : undefined,
          });
        }
      }

      // Resolve high-quality direct stream (SoundCloud / Audius / HiFi) concurrently with YTM search
      const [fallbackAudio, ytmHits] = await Promise.all([
        resolveNonYoutubeFallbackAudio({ tidalId, title, artist, duration }).catch(() => null),
        (async () => {
          if (!title) return { ordered: [] as string[], durationById: {} as Record<string, number> };
          const topicQuery = artist ? `${artist} - ${title} Topic` : `${title} Topic`;
          const officialAudioQuery = artist ? `${artist} - ${title} Official Audio` : `${title} Official Audio`;
          const baseQuery = artist ? `${title} ${artist}` : title;

          const [topicHits, audioHits, baseHits] = await Promise.all([
            searchYtm(topicQuery, 8, true),
            searchYtm(officialAudioQuery, 6, true),
            searchYtm(baseQuery, 8, true),
          ]);
          let hits = [...topicHits, ...audioHits, ...baseHits];
          if (!hits.length && artist) hits = await searchYtm(title, 8, true);
          if (!hits.length) hits = await searchYtm(baseQuery, 8, false);

          const deduped = new Map<string, any>();
          for (const h of hits) {
            if (h.ytmId && !deduped.has(h.ytmId)) deduped.set(h.ytmId, h);
          }

          const scored = Array.from(deduped.values())
            .map((h) => ({
              ytmId: h.ytmId as string,
              duration: Number(h.duration || 0),
              score: scoreMatch(h.title, h.artist, h.duration, title, artist, duration),
            }))
            .sort((a, b) => b.score - a.score);

          const durById: Record<string, number> = {};
          const ord: string[] = [];
          if (ytmId && /^[a-zA-Z0-9_-]{6,20}$/.test(ytmId)) ord.push(ytmId);
          for (const s of scored) {
            if (s.duration > 0) durById[s.ytmId] = Math.round(s.duration);
            if (!ord.includes(s.ytmId)) ord.push(s.ytmId);
          }
          return { ordered: ord, durationById: durById };
        })().catch(() => ({ ordered: [] as string[], durationById: {} as Record<string, number> })),
      ]);

      const ordered = ytmHits.ordered;
      const durationById = ytmHits.durationById;
      const primaryDur =
        fallbackAudio?.matchedDuration ||
        (ordered[0] ? durationById[ordered[0]] : undefined) ||
        (duration && duration > 0 ? Math.round(duration) : undefined);

      if (fallbackAudio?.streamUrl) {
        return jsonRes({
          ok: true,
          streamUrl: fallbackAudio.streamUrl,
          isHls: fallbackAudio.isHls,
          kind: 'direct',
          source: fallbackAudio.source || 'soundcloud',
          bitrate: fallbackAudio.bitrate || 'High Quality (160kbps)',
          matchedDuration: primaryDur,
          ytmId: ordered[0],
          altYtmIds: ordered.slice(1, 5),
          altDurations: durationById,
        });
      }

      if (ordered.length > 0) {
        return jsonRes({
          ok: true,
          ytmId: ordered[0],
          altYtmIds: ordered.slice(1, 5),
          matchedDuration: primaryDur,
          altDurations: durationById,
          streamUrl: `/api/yt-stream?v=${encodeURIComponent(ordered[0])}&audio=1`,
          kind: 'ytm',
          source: 'ytm',
          bitrate: 'YouTube Music',
        });
      }

      return jsonRes({ ok: false, error: 'Track could not be resolved to a playable audio stream' }, 404);
    }

    if (clean === 'fallback') {
      const tidalId = url.searchParams.get('tidalId') ? Number(url.searchParams.get('tidalId')) : undefined;
      const title = cleanTitle(url.searchParams.get('title') || '') || (url.searchParams.get('title') || '').trim();
      const artist = (url.searchParams.get('artist') || '').trim();
      const duration = url.searchParams.get('duration') ? Number(url.searchParams.get('duration')) : undefined;
      if (!title && !tidalId) return jsonRes({ ok: false, error: 'Missing track metadata' }, 400);
      const fb = await resolveNonYoutubeFallbackAudio({ tidalId, title, artist, duration });
      if (!fb) return jsonRes({ ok: false, error: 'No fallback stream found' }, 404);
      return jsonRes({ ok: true, ...fb });
    }

    if (clean === 'stream') {
      const rawTarget = (url.searchParams.get('u') || '').trim();
      if (rawTarget.startsWith('/api/')) {
        return Response.redirect(`${url.origin}${rawTarget}`, 302);
      }
      if (!rawTarget) return new Response('Missing target URL', { status: 400 });
      const parsed = assertSafeUrl(rawTarget);
      const reqHeaders: Record<string, string> = { 'User-Agent': UA, Accept: '*/*' };
      const range = request.headers.get('range');
      if (range) reqHeaders['Range'] = range;

      const upstream = await fetch(parsed.href, { headers: reqHeaders, redirect: 'follow' });
      if (!upstream.ok && upstream.status !== 206) {
        return new Response(`Upstream HTTP ${upstream.status}`, { status: upstream.status });
      }

      const ct = upstream.headers.get('content-type') || 'audio/mp4';
      const isPlaylist =
        /mpegurl/i.test(ct) ||
        parsed.pathname.toLowerCase().endsWith('.m3u8') ||
        (upstream.url && new URL(upstream.url).pathname.toLowerCase().endsWith('.m3u8'));

      if (isPlaylist) {
        const rawText = await upstream.text();
        if (rawText.includes('#EXTM3U')) {
          const rewritten = rewriteAudioHlsPlaylist(rawText, upstream.url || parsed.href);
          return new Response(rewritten, {
            status: 200,
            headers: {
              'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
              'Cache-Control': 'no-store',
              'Access-Control-Allow-Origin': '*',
              'Cross-Origin-Resource-Policy': 'cross-origin',
            },
          });
        }
        return new Response(rawText, {
          status: 200,
          headers: {
            'Content-Type': ct,
            'Access-Control-Allow-Origin': '*',
            'Cross-Origin-Resource-Policy': 'cross-origin',
          },
        });
      }

      const outHeaders = new Headers({
        'Content-Type': ct,
        'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      });
      const cl = upstream.headers.get('content-length');
      if (cl) outHeaders.set('Content-Length', cl);
      const cr = upstream.headers.get('content-range');
      if (cr) outHeaders.set('Content-Range', cr);

      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: outHeaders,
      });
    }

    if (clean === 'lyrics') {
      const title = (url.searchParams.get('title') || '').trim().slice(0, 200);
      const artist = (url.searchParams.get('artist') || '').trim().slice(0, 200);
      if (!title || !artist) {
        return jsonRes({ ok: false, found: false, syncType: 'none', lines: [], error: 'Missing title or artist' }, 400);
      }
      const album = (url.searchParams.get('album') || '').trim().slice(0, 200) || undefined;
      const duration = url.searchParams.get('duration') ? Number(url.searchParams.get('duration')) : undefined;
      const audioDuration = url.searchParams.get('audioDuration') ? Number(url.searchParams.get('audioDuration')) : undefined;
      const catalogDuration = url.searchParams.get('catalogDuration') ? Number(url.searchParams.get('catalogDuration')) : undefined;
      const translate = url.searchParams.get('translate') === '1' || url.searchParams.get('translate') === 'true';
      const romanize = url.searchParams.get('romanize') === '1' || url.searchParams.get('romanize') === 'true';

      const result = await fetchBestSyncedLyrics({
        title,
        artist,
        album,
        duration,
        audioDuration,
        catalogDuration,
        translate,
        romanize,
      });
      return jsonRes(result);
    }

    return jsonRes({ error: `Unknown music route: ${clean}` }, 404);
  } catch (err: any) {
    return jsonRes({ error: err?.message || 'Music endpoint failed' }, 502);
  }
}
