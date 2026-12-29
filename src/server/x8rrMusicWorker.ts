// Runtime-agnostic Web API handler for /api/music/* (Cloudflare Workers & Pages Functions)
// Strictly implements SoundCloud + YouTube Music search & playback + multi-provider synced lyrics (NO Tidal).

import {
  hasPrivateCobaltConfigured,
  isBogusArtistName,
  isCobaltOnly,
  isCobaltTunnelUrl,
  resolveCobaltAudio,
  resolveNonYoutubeFallbackAudio,
  resolveSoundCloudTrackById,
  rewriteAudioHlsPlaylist,
  scoreAudioCandidate,
  searchItunesTracks,
  searchSaavnTracks,
  searchSoundCloudTracks,
  type CobaltEnv,
} from './musicFallbackResolver';
import { fetchBestSyncedLyrics } from './lyricsEngine';
import { getTidalArtistPicture, getTidalArtistPictures, type TidalEnv } from './tidalArtistImages';
import { scoreSoundCloudTrack, searchSoundCloudExpanded } from './musicSearchShared';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const YTM_SONGS_PARAMS = 'EgWKAQIIAWoKEAkQBRALEAoQBA==';

const BROWSE_PLAYLISTS: Array<{ key: string; title: string; query: string }> = [
  { key: 'hits', title: "Today's Top Hits", query: 'Top Hits 2025 2026 official audio' },
  { key: 'pop', title: 'Pop Hits', query: 'Pop Hits official audio' },
  { key: 'hiphop', title: 'Hip-Hop & Rap', query: 'Hip Hop Rap hits official audio' },
  { key: 'rnb', title: 'R&B & Soul', query: 'R&B Soul hits official audio' },
  { key: 'rock', title: 'Rock Anthems', query: 'Rock hits anthems official audio' },
  { key: 'electronic', title: 'Electronic & Dance', query: 'Electronic Dance hits' },
];

const ALLOWED_ART_SUFFIXES = [
  '.ytimg.com',
  '.googleusercontent.com',
  '.ggpht.com',
  '.sndcdn.com',
  '.saavncdn.com',
  '.mzstatic.com',
  '.tidal.com',
  '.dzcdn.net',
  'deezer.com',
  '.apple.com',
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

function norm(s: string): string {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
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

function scoreQueryRelevance(title: string, artist: string, source: 'ytm' | 'soundcloud', query: string): number {
  const qNorm = norm(query);
  const tNorm = norm(title);
  const aNorm = norm(artist);
  if (!qNorm) return 0;

  let score = 0;
  if (tNorm === qNorm) score += 75;
  else if (`${aNorm} ${tNorm}` === qNorm || `${tNorm} ${aNorm}` === qNorm) score += 88;
  else if (tNorm.includes(qNorm) || qNorm.includes(tNorm)) score += 48;

  const qWords = qNorm.split(' ').filter((w) => w.length > 1);
  if (qWords.length > 0) {
    const combined = `${tNorm} ${aNorm}`;
    const matched = qWords.filter((w) => combined.includes(w)).length;
    score += Math.round((matched / qWords.length) * 44);
  }

  const cLow = `${title} ${artist}`.toLowerCase();
  const qLow = query.toLowerCase();
  for (const spam of [
    'karaoke',
    'tribute',
    'cover',
    '8d audio',
    '3d audio',
    'slowed',
    'reverb',
    'sped up',
    'sped-up',
    'nightcore',
    'instrumental',
    'ringtone',
    'remix',
    'mashup',
    'remake',
    'bootleg',
    '1 hour',
    'type beat',
    'reaction',
    'credits',
    'end credit',
    'pilot',
    'live',
    'concert',
    'fortnite',
    'lofi',
    'lo-fi',
    'parody',
  ]) {
    if (cLow.includes(spam) && !qLow.includes(spam)) score -= 90;
  }
  if (source === 'ytm') score += 12;
  return score;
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
          let artist = metaParts.find((p) => !isBogusArtistName(p)) || 'Music Artist';
          let albumTitle = '';
          let duration = 0;
          for (const p of metaParts) {
            const dm = p.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
            if (dm) duration = dm[3] ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : Number(dm[1]) * 60 + Number(dm[2]);
          }
          const artistIdx = metaParts.indexOf(artist);
          if (artistIdx >= 0 && metaParts[artistIdx + 1] && !isBogusArtistName(metaParts[artistIdx + 1])) {
            albumTitle = metaParts[artistIdx + 1];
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
      const vr = obj.videoRenderer || obj.compactVideoRenderer;
      if (vr) {
        const vid = vr.videoId;
        if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid) && !seen.has(vid)) {
          seen.add(vid);
          let title = vr?.title?.runs?.[0]?.text || vr?.title?.simpleText || 'Untitled';
          const candidateRuns = [
            ...(vr?.ownerText?.runs || []),
            ...(vr?.longBylineText?.runs || []),
            ...(vr?.shortBylineText?.runs || []),
          ];
          let artist =
            candidateRuns
              .map((run: any) => String(run?.text || '').trim())
              .find((txt: string) => txt && txt !== '•' && !isBogusArtistName(txt)) || '';
          if (!artist) {
            const dashMatch = title.match(/^([^-–—]{2,40})\s*[-–—]\s+(.+)$/);
            if (dashMatch) {
              artist = dashMatch[1].trim();
              title = dashMatch[2].trim();
            } else {
              artist = 'Music Artist';
            }
          }
          const lengthText = vr?.lengthText?.simpleText || '';
          let duration = 0;
          const dm = lengthText.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
          if (dm) duration = dm[3] ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : Number(dm[1]) * 60 + Number(dm[2]);
          const cover = artProxy(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
          out.push({
            id: `ytm:${vid}`,
            ytmId: vid,
            title,
            artist,
            artists: [{ name: artist }],
            duration,
            explicit: false,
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

async function searchSc(q: string, limit = 16) {
  const scItems = await searchSoundCloudTracks(q, limit);
  return scItems.map((tr) => ({
    id: tr.id,
    scId: tr.scId,
    title: tr.title,
    artist: tr.artist,
    artists: [{ name: tr.artist }],
    duration: tr.duration,
    explicit: false,
    cover: artProxy(tr.cover),
    source: 'soundcloud' as const,
  }));
}

async function findStrictYtmCandidates(title: string, artist: string, duration?: number) {
  if (!title) return { ordered: [] as string[], durationById: {} as Record<string, number>, bestScore: 0 };
  const topicQuery = artist ? `${artist} - ${title} Topic` : `${title} Topic`;
  const officialAudioQuery = artist ? `${artist} - ${title} Official Audio` : `${title} Official Audio`;
  const baseQuery = artist ? `${title} ${artist}` : title;

  const [topicHits, audioHits, baseHits] = await Promise.all([
    searchYtm(topicQuery, 8, true),
    searchYtm(officialAudioQuery, 6, true),
    searchYtm(baseQuery, 8, true),
  ]);
  let hits = [...topicHits, ...audioHits, ...baseHits];
  if (!hits.length) hits = await searchYtm(baseQuery, 8, false);

  const deduped = new Map<string, any>();
  for (const h of hits) {
    if (h.ytmId && !deduped.has(h.ytmId)) deduped.set(h.ytmId, h);
  }

  const scored = Array.from(deduped.values())
    .map((h) => ({
      ytmId: h.ytmId as string,
      duration: Number(h.duration || 0),
      score: scoreAudioCandidate(h.title, h.artist, h.duration, title, artist, duration),
    }))
    .filter((x) => x.score >= 68)
    .sort((a, b) => b.score - a.score);

  const durById: Record<string, number> = {};
  const ord: string[] = [];
  for (const s of scored) {
    if (s.duration > 0) durById[s.ytmId] = Math.round(s.duration);
    if (!ord.includes(s.ytmId)) ord.push(s.ytmId);
  }
  return { ordered: ord, durationById: durById, bestScore: scored[0]?.score ?? 0 };
}

function safeDecodeURIComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function handleMusicWorkerRequest(
  request: Request,
  subPath: string,
  env?: CobaltEnv & TidalEnv
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': '*' } });
  }

  const url = new URL(request.url);
  const clean = subPath.replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/').filter(Boolean);

  try {
    if (clean === 'source') return jsonRes({ sources: ['ytm', 'soundcloud'], primaryAudio: 'ytm', unrestricted: true, wordSyncLyrics: true });
    if (clean === 'ping') return jsonRes({ ok: true, timestamp: Date.now() });

    if (clean === 'browse') {
      const [scSpotlight, ...ytmShelves] = await Promise.all([
        searchSc('trending hip hop pop electronic', 16).catch(() => []),
        ...BROWSE_PLAYLISTS.map(async (meta) => ({
          key: meta.key,
          title: meta.title,
          tracks: await searchYtm(meta.query, 18, true).catch(() => []),
        })),
      ]);
      let shelves = [
        ...ytmShelves,
        ...(scSpotlight.length > 0 ? [{ key: 'spotlight', title: 'Spotlight', tracks: scSpotlight }] : []),
      ].filter((s) => s.tracks.length > 0);

      if (shelves.length < 2) {
        const [scPop, scRap, saavnHits, itunesHits] = await Promise.all([
          searchSc('top pop hits', 16).catch(() => []),
          searchSc('hip hop rap hits', 16).catch(() => []),
          searchSaavnTracks('top hits', 16).catch(() => []),
          searchItunesTracks('top hits 2025', 16).catch(() => []),
        ]);
        if (scPop.length > 0) shelves.push({ key: 'sc-pop', title: 'Pop & Charts', tracks: scPop });
        if (scRap.length > 0) shelves.push({ key: 'sc-hiphop', title: 'Hip-Hop & Rap', tracks: scRap });
        if (saavnHits.length > 0) {
          shelves.push({
            key: 'global-top',
            title: "Today's Top Hits",
            tracks: saavnHits.map((t) => ({ ...t, cover: artProxy(t.cover) })),
          });
        }
        if (itunesHits.length > 0) {
          shelves.push({
            key: 'charts-now',
            title: 'Trending Now',
            tracks: itunesHits.map((t) => ({ ...t, cover: artProxy(t.cover) })),
          });
        }
      }
      return jsonRes({ shelves, albums: [] });
    }

    if (clean === 'search') {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
      if (!q) return jsonRes({ tracks: [], albums: [], artists: [] });
      const limit = Math.min(35, Math.max(5, Number(url.searchParams.get('limit')) || 24));

      // SoundCloud-only search: avoids YouTube Music podcasts/covers/unlisted junk.
      const mapScTrack = (tr: any) => ({
        id: tr.id,
        scId: tr.scId,
        title: tr.title,
        artist: tr.artist,
        artists: [{ id: encodeURIComponent(tr.artist), name: tr.artist }],
        duration: tr.duration,
        explicit: false,
        cover: artProxy(tr.cover),
        source: 'soundcloud' as const,
      });

      let scItems = await searchSoundCloudExpanded(q, limit).catch(() => []);
      if (scItems.length === 0) {
        const words = q.replace(/[^a-zA-Z0-9\s]/g, ' ').trim().split(/\s+/).filter((w) => w.length > 1);
        const broadQ = words.slice(0, Math.min(3, words.length)).join(' ') || q;
        if (broadQ.toLowerCase() !== q.toLowerCase()) {
          scItems = await searchSoundCloudExpanded(broadQ, limit).catch(() => []);
        }
      }

      const scored = scItems
        .map((tr, idx) => ({ t: mapScTrack(tr), s: scoreSoundCloudTrack(tr, q), idx }))
        .sort((a, b) => b.s - a.s || a.idx - b.idx);
      const tracks = scored.slice(0, limit).map((x) => x.t);

      // Unique artists from the ranked pool, with Tidal pictures.
      const artistOrder: string[] = [];
      const seenArtists = new Set<string>();
      for (const item of [...scored.slice(0, limit), ...scored.slice(limit)]) {
        const name = String(item.t.artist || '').trim();
        if (!name || isBogusArtistName(name)) continue;
        const key = name.toLowerCase();
        if (seenArtists.has(key)) continue;
        seenArtists.add(key);
        artistOrder.push(name);
        if (artistOrder.length >= 18) break;
      }
      const pictureTargets = artistOrder.slice(0, 6);
      const pictures = await getTidalArtistPictures(pictureTargets, env).catch(
        () => ({} as Record<string, string>)
      );
      const artists = artistOrder.map((name) => ({
        id: encodeURIComponent(name),
        name,
        picture: pictures[name] || null,
      }));

      return jsonRes({ tracks, albums: [], artists });
    }

    if (parts[0] === 'album' && parts[1]) {
      if (parts[2] === 'similar') return jsonRes({ albums: [] });
      const rawId = decodeURIComponent(parts[1]).trim();
      const [yTracks, sTracks] = await Promise.all([
        searchYtm(rawId, 18, true),
        searchSc(rawId, 8),
      ]);
      const tracks = [...yTracks, ...sTracks].slice(0, 24);
      const segs = rawId.split(' - ');
      const artist = segs.length > 1 ? segs[0].trim() : tracks[0]?.artist || 'Various Artists';
      const title = segs.length > 1 ? segs.slice(1).join(' - ').trim() : rawId;
      return jsonRes({
        album: { id: encodeURIComponent(rawId), title, artist, cover: tracks[0]?.cover || null },
        tracks,
      });
    }

    if (parts[0] === 'artist' && parts[1]) {
      if (parts[2] === 'similar') return jsonRes({ artists: [] });
      const artistName = safeDecodeURIComponent(parts[1]).trim();
      if (!artistName || artistName === 'undefined' || artistName === 'null' || artistName === '0') {
        return jsonRes({ error: 'Invalid artist id' }, 400);
      }
      const scItems = await searchSoundCloudExpanded(artistName, 24).catch(() => []);
      const aNorm = norm(artistName);
      const mapped = scItems.map((tr, idx) => ({
        t: {
          id: tr.id,
          scId: tr.scId,
          title: tr.title,
          artist: tr.artist,
          artists: [{ id: encodeURIComponent(tr.artist), name: tr.artist }],
          duration: tr.duration,
          explicit: false,
          cover: artProxy(tr.cover),
          source: 'soundcloud' as const,
        },
        s: scoreSoundCloudTrack(tr, artistName),
        idx,
      }));
      const filtered = mapped.filter(({ t }) => {
        const ta = norm(t.artist);
        const tt = norm(t.title);
        return !aNorm || ta.includes(aNorm) || aNorm.includes(ta) || tt.includes(aNorm);
      });
      const ranked = (filtered.length > 0 ? filtered : mapped).sort(
        (a, b) => b.s - a.s || a.idx - b.idx
      );
      const topTracks = ranked.slice(0, 24).map((x) => x.t);
      const artistPic = await getTidalArtistPicture(artistName, env).catch(() => null);
      return jsonRes({
        artist: {
          id: encodeURIComponent(artistName),
          name: artistName,
          picture: artistPic || topTracks[0]?.cover || null,
        },
        topTracks,
        albums: [],
        epsAndSingles: [],
      });
    }

    if (clean === 'lookup/album') {
      const artist = (url.searchParams.get('artist') || '').trim();
      const title = (url.searchParams.get('title') || '').trim();
      if (!title) return jsonRes({ error: 'Missing title' }, 400);
      return jsonRes({ id: encodeURIComponent(`${artist ? `${artist} - ` : ''}${title}`.trim()) });
    }

    if (clean === 'lookup/artist') {
      const name = (url.searchParams.get('name') || '').trim();
      if (!name) return jsonRes({ error: 'Missing name' }, 400);
      return jsonRes({ id: encodeURIComponent(name) });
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
      const id = (url.searchParams.get('id') || '').trim();
      const rawScId = (url.searchParams.get('scId') || '').trim() || (id.startsWith('sc:') ? id.slice(3).trim() : '');
      const rawYtmId = (url.searchParams.get('ytmId') || '').trim() || (id.startsWith('ytm:') ? id.slice(4).trim() : '');
      const ytmId = /^[a-zA-Z0-9_-]{6,20}$/.test(rawYtmId) ? rawYtmId : '';
      const title = cleanTitle(url.searchParams.get('title') || '');
      const rawArtist = url.searchParams.get('artist') || '';
      const cleanArtist = isBogusArtistName(rawArtist) ? '' : rawArtist;
      const artist = cleanArtist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();
      const duration = url.searchParams.get('duration') ? Number(url.searchParams.get('duration')) : undefined;
      const ytHintQs = `${title ? `&title=${encodeURIComponent(title)}` : ''}${artist ? `&artist=${encodeURIComponent(artist)}` : ''}${duration && duration > 0 ? `&duration=${Math.round(duration)}` : ''}`;

      // Case 1: Exact SoundCloud track
      if (rawScId && /^\d+$/.test(rawScId)) {
        const [exactSc, directBackups, ytmBackup] = await Promise.all([
          resolveSoundCloudTrackById(rawScId).catch(() => null),
          title ? resolveNonYoutubeFallbackAudio({ title, artist, duration }).catch(() => null) : Promise.resolve(null),
          findStrictYtmCandidates(title, artist, duration).catch(() => ({
            ordered: [] as string[],
            durationById: {} as Record<string, number>,
            bestScore: 0,
          })),
        ]);
        const strictAlts = ytmBackup.bestScore >= 70 ? ytmBackup.ordered.slice(0, 3) : [];
        const extraDirectFallbacks = directBackups
          ? [
              { url: directBackups.streamUrl, isHls: directBackups.isHls, source: directBackups.source, matchedDuration: directBackups.matchedDuration },
              ...(directBackups.fallbackStreams || []),
            ]
          : [];
        if (exactSc?.url) {
          const exactStreamUrl = `/api/music/stream?u=${encodeURIComponent(exactSc.url)}&ct=${encodeURIComponent(exactSc.contentType || 'audio/mpeg')}`;
          return jsonRes({
            ok: true,
            streamUrl: exactStreamUrl,
            isHls: exactSc.isHls,
            kind: 'direct',
            source: 'soundcloud',
            scId: rawScId,
            altYtmIds: strictAlts,
            fallbackStreams: extraDirectFallbacks.filter((f) => f.url !== exactStreamUrl),
            altDurations: ytmBackup.durationById,
            matchedDuration: exactSc.matchedDuration || (duration && duration > 0 ? Math.round(duration) : undefined),
            bitrate: exactSc.isHls ? 'SoundCloud HLS' : 'SoundCloud MP3',
          });
        }
        if (directBackups?.streamUrl) {
          return jsonRes({
            ok: true,
            streamUrl: directBackups.streamUrl,
            isHls: directBackups.isHls,
            kind: 'direct',
            source: directBackups.source,
            scId: rawScId,
            altYtmIds: strictAlts,
            fallbackStreams: directBackups.fallbackStreams || [],
            altDurations: ytmBackup.durationById,
            matchedDuration: directBackups.matchedDuration || (duration && duration > 0 ? Math.round(duration) : undefined),
            bitrate: directBackups.bitrate,
          });
        }
        if (strictAlts.length > 0) {
          const vid = strictAlts[0];
          const cobaltAlt = hasPrivateCobaltConfigured(env) ? await resolveCobaltAudio(vid, env).catch(() => null) : null;
          if (cobaltAlt?.url) {
            return jsonRes({
              ok: true,
              ytmId: vid,
              altYtmIds: strictAlts.slice(1),
              altDurations: ytmBackup.durationById,
              matchedDuration: ytmBackup.durationById[vid] || (duration && duration > 0 ? Math.round(duration) : undefined),
              streamUrl: `/api/music/stream?u=${encodeURIComponent(cobaltAlt.url)}&ct=${encodeURIComponent(cobaltAlt.contentType || 'audio/mpeg')}`,
              isHls: false,
              kind: 'direct',
              source: 'cobalt',
              bitrate: 'Cobalt MP3',
            });
          }
          return jsonRes({
            ok: true,
            ytmId: vid,
            altYtmIds: strictAlts.slice(1),
            altDurations: ytmBackup.durationById,
            matchedDuration: ytmBackup.durationById[vid] || (duration && duration > 0 ? Math.round(duration) : undefined),
            streamUrl: `/api/yt-stream?v=${encodeURIComponent(vid)}&audio=1${ytHintQs}`,
            kind: 'ytm',
            source: 'ytm',
            bitrate: 'YouTube Music',
          });
        }
      }

      // Case 2: YouTube Music track
      if (ytmId) {
        const [fastAudio, cobaltStream, altSearch] = await Promise.all([
          title
            ? resolveNonYoutubeFallbackAudio({ title, artist, duration }).catch(() => null)
            : Promise.resolve(null),
          hasPrivateCobaltConfigured(env)
            ? resolveCobaltAudio(ytmId, env).catch(() => null)
            : Promise.resolve(null),
          title
            ? findStrictYtmCandidates(title, artist, duration).catch(() => ({
                ordered: [] as string[],
                durationById: {} as Record<string, number>,
                bestScore: 0,
              }))
            : Promise.resolve({ ordered: [] as string[], durationById: {} as Record<string, number>, bestScore: 0 }),
        ]);

        const alts = altSearch.ordered.filter((v) => v !== ytmId).slice(0, 3);
        const primaryDur =
          (duration && duration > 0 ? Math.round(duration) : undefined) ||
          fastAudio?.matchedDuration ||
          altSearch.durationById[ytmId];

        const cobaltFallbackUrl = cobaltStream?.url
          ? `/api/music/stream?u=${encodeURIComponent(cobaltStream.url)}&ct=${encodeURIComponent(cobaltStream.contentType || 'audio/mpeg')}`
          : null;

        if (fastAudio?.streamUrl) {
          const fallbacks = [
            ...(fastAudio.fallbackStreams || []),
            ...(cobaltFallbackUrl
              ? [{ url: cobaltFallbackUrl, isHls: false, source: 'cobalt', matchedDuration: primaryDur }]
              : []),
          ];
          return jsonRes({
            ok: true,
            ytmId,
            altYtmIds: alts,
            fallbackStreams: fallbacks,
            altDurations: altSearch.durationById,
            matchedDuration: primaryDur,
            streamUrl: fastAudio.streamUrl,
            isHls: fastAudio.isHls,
            kind: 'direct',
            source: fastAudio.source,
            bitrate: fastAudio.bitrate,
          });
        }

        if (cobaltFallbackUrl) {
          return jsonRes({
            ok: true,
            ytmId,
            altYtmIds: alts,
            fallbackStreams: [],
            altDurations: altSearch.durationById,
            matchedDuration: primaryDur,
            streamUrl: cobaltFallbackUrl,
            isHls: false,
            kind: 'direct',
            source: 'cobalt',
            bitrate: 'Cobalt MP3',
          });
        }

        return jsonRes({
          ok: true,
          ytmId,
          altYtmIds: alts,
          fallbackStreams: [],
          altDurations: altSearch.durationById,
          matchedDuration: primaryDur,
          streamUrl: `/api/yt-stream?v=${encodeURIComponent(ytmId)}&audio=1${ytHintQs}`,
          kind: 'ytm',
          source: 'ytm',
          bitrate: 'YouTube Music',
        });
      }

      // Case 3: Title/artist metadata only
      const [scFb, ytmHits] = await Promise.all([
        resolveNonYoutubeFallbackAudio({ title, artist, duration }).catch(() => null),
        findStrictYtmCandidates(title, artist, duration).catch(() => ({
          ordered: [] as string[],
          durationById: {} as Record<string, number>,
          bestScore: 0,
        })),
      ]);

      const primaryYtmId = ytmHits.ordered[0];
      if (scFb?.streamUrl) {
        return jsonRes({
          ok: true,
          ytmId: primaryYtmId,
          altYtmIds: ytmHits.ordered.slice(1, 3),
          fallbackStreams: scFb.fallbackStreams || [],
          altDurations: ytmHits.durationById,
          streamUrl: scFb.streamUrl,
          isHls: scFb.isHls,
          kind: 'direct',
          source: scFb.source,
          bitrate: scFb.bitrate,
          matchedDuration:
            scFb.matchedDuration ||
            (primaryYtmId ? ytmHits.durationById[primaryYtmId] : undefined) ||
            (duration && duration > 0 ? Math.round(duration) : undefined),
        });
      }

      if (primaryYtmId && hasPrivateCobaltConfigured(env)) {
        const cobaltMeta = await resolveCobaltAudio(primaryYtmId, env).catch(() => null);
        if (cobaltMeta?.url) {
          return jsonRes({
            ok: true,
            ytmId: primaryYtmId,
            altYtmIds: ytmHits.ordered.slice(1, 3),
            fallbackStreams: [],
            altDurations: ytmHits.durationById,
            streamUrl: `/api/music/stream?u=${encodeURIComponent(cobaltMeta.url)}&ct=${encodeURIComponent(cobaltMeta.contentType || 'audio/mpeg')}`,
            isHls: false,
            kind: 'direct',
            source: 'cobalt',
            bitrate: 'Cobalt MP3',
            matchedDuration:
              ytmHits.durationById[primaryYtmId] ||
              (duration && duration > 0 ? Math.round(duration) : undefined),
          });
        }
      }

      if (primaryYtmId) {
        return jsonRes({
          ok: true,
          ytmId: primaryYtmId,
          altYtmIds: ytmHits.ordered.slice(1, 3),
          fallbackStreams: [],
          altDurations: ytmHits.durationById,
          matchedDuration:
            ytmHits.durationById[primaryYtmId] ||
            (duration && duration > 0 ? Math.round(duration) : undefined),
          streamUrl: `/api/yt-stream?v=${encodeURIComponent(primaryYtmId)}&audio=1${ytHintQs}`,
          kind: 'ytm',
          source: 'ytm',
          bitrate: 'YouTube Music',
        });
      }

      // Case 4: Broad fallback search so Cloudflare Worker NEVER fails on valid tracks
      if (title) {
        const broadDirect = artist
          ? await resolveNonYoutubeFallbackAudio({ title, artist: '', duration }).catch(() => null)
          : null;
        if (broadDirect?.streamUrl) {
          return jsonRes({
            ok: true,
            streamUrl: broadDirect.streamUrl,
            isHls: broadDirect.isHls,
            kind: 'direct',
            source: broadDirect.source,
            fallbackStreams: broadDirect.fallbackStreams || [],
            matchedDuration: broadDirect.matchedDuration || (duration && duration > 0 ? Math.round(duration) : undefined),
            bitrate: broadDirect.bitrate,
          });
        }
        const broadQ = `${title} ${artist}`.trim();
        const [broadYtm, broadSc] = await Promise.all([
          searchYtm(broadQ, 6, true).catch(() => []),
          searchSc(broadQ, 6).catch(() => []),
        ]);
        const cleanHit =
          broadSc.find((t) => !/karaoke|slowed|reverb|8d audio|nightcore|cover/i.test(t.title)) ||
          broadYtm.find((t) => !/karaoke|slowed|reverb|8d audio|nightcore|cover/i.test(t.title)) ||
          broadSc[0] ||
          broadYtm[0];
        if (cleanHit) {
          if (cleanHit.source === 'soundcloud' || cleanHit.scId) {
            const exactSc = await resolveSoundCloudTrackById(cleanHit.scId || cleanHit.id).catch(() => null);
            if (exactSc?.url) {
              return jsonRes({
                ok: true,
                streamUrl: `/api/music/stream?u=${encodeURIComponent(exactSc.url)}&ct=${encodeURIComponent(exactSc.contentType || 'audio/mpeg')}`,
                isHls: exactSc.isHls,
                kind: 'direct',
                source: 'soundcloud',
                scId: cleanHit.scId || String(cleanHit.id).replace(/^sc:/, ''),
                matchedDuration: exactSc.matchedDuration || (cleanHit.duration > 0 ? cleanHit.duration : undefined),
                bitrate: exactSc.isHls ? 'SoundCloud HLS' : 'SoundCloud MP3',
              });
            }
          }
          const vid = cleanHit.ytmId || (String(cleanHit.id).startsWith('ytm:') ? String(cleanHit.id).slice(4) : '');
          if (vid) {
            return jsonRes({
              ok: true,
              ytmId: vid,
              streamUrl: `/api/yt-stream?v=${encodeURIComponent(vid)}&audio=1${ytHintQs}`,
              kind: 'ytm',
              source: 'ytm',
              matchedDuration: cleanHit.duration > 0 ? cleanHit.duration : undefined,
              bitrate: 'YouTube Music',
            });
          }
        }
      }

      return jsonRes({ ok: false, error: 'Track could not be matched cleanly' }, 404);
    }

    if (clean === 'fallback') {
      const scId = (url.searchParams.get('scId') || '').trim() || undefined;
      const title = cleanTitle(url.searchParams.get('title') || '') || (url.searchParams.get('title') || '').trim();
      const artist = (url.searchParams.get('artist') || '').trim();
      const duration = url.searchParams.get('duration') ? Number(url.searchParams.get('duration')) : undefined;
      if (!title && !scId) return jsonRes({ ok: false, error: 'Missing track metadata' }, 400);
      const fb = await resolveNonYoutubeFallbackAudio({ scId, title, artist, duration });
      if (!fb) return jsonRes({ ok: false, error: 'No matching SoundCloud stream found' }, 404);
      return jsonRes({ ok: true, ...fb });
    }

    if (clean === 'stream') {
      const rawTarget = (url.searchParams.get('u') || '').trim();
      const ctHint = (url.searchParams.get('ct') || '').trim();
      if (rawTarget.startsWith('/api/')) {
        return Response.redirect(`${url.origin}${rawTarget}`, 302);
      }
      if (!rawTarget) return new Response('Missing target URL', { status: 400 });
      const parsed = assertSafeUrl(rawTarget);
      const isTunnel = isCobaltTunnelUrl(parsed.href);

      if (request.method === 'HEAD' && isTunnel) {
        return new Response(null, {
          status: 200,
          headers: {
            'Content-Type': ctHint || 'audio/mpeg',
            'Accept-Ranges': 'none',
            'Access-Control-Allow-Origin': '*',
            'Cross-Origin-Resource-Policy': 'cross-origin',
          },
        });
      }

      const baseHeaders: Record<string, string> = { 'User-Agent': UA, Accept: '*/*' };
      if (parsed.hostname.endsWith('sndcdn.com') || parsed.hostname.endsWith('soundcloud.com')) {
        baseHeaders['Referer'] = 'https://soundcloud.com/';
        baseHeaders['Origin'] = 'https://soundcloud.com';
      }
      const range = request.headers.get('range');
      const reqHeaders: Record<string, string> =
        range && !isTunnel ? { ...baseHeaders, Range: range } : { ...baseHeaders };

      let upstream = await fetch(parsed.href, { headers: reqHeaders, redirect: 'follow' });
      if ((upstream.status === 416 || upstream.status === 403 || upstream.status === 400 || (isTunnel && upstream.status >= 400)) && reqHeaders['Range']) {
        try { await upstream.body?.cancel(); } catch {}
        upstream = await fetch(parsed.href, { headers: baseHeaders, redirect: 'follow' });
      }
      if (!upstream.ok && upstream.status !== 206) {
        try { await upstream.body?.cancel(); } catch {}
        return new Response(`Upstream HTTP ${upstream.status}`, { status: upstream.status });
      }

      const rawCt = String(upstream.headers.get('content-type') || '').trim();
      const ct =
        !rawCt || rawCt.toLowerCase().startsWith('application/octet-stream')
          ? ctHint || (isTunnel ? 'audio/mpeg' : 'audio/mp4')
          : rawCt;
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
        return new Response('Invalid HLS playlist', { status: 502 });
      }

      const lowCt = ct.toLowerCase();
      if (lowCt.includes('text/html') || lowCt.includes('application/json') || lowCt.includes('text/plain')) {
        try { await upstream.body?.cancel(); } catch {}
        return new Response('Upstream returned non-audio content', { status: 502 });
      }

      const outHeaders = new Headers({
        'Content-Type': ct,
        'Accept-Ranges':
          upstream.status === 206
            ? 'bytes'
            : isTunnel
              ? 'none'
              : upstream.headers.get('accept-ranges') || 'bytes',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-transform, no-store',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      });
      const cl = upstream.headers.get('content-length');
      if (cl) outHeaders.set('Content-Length', cl);
      const cr = upstream.headers.get('content-range');
      if (cr) outHeaders.set('Content-Range', cr);

      if (request.method === 'HEAD') {
        try { await upstream.body?.cancel(); } catch {}
        return new Response(null, { status: 200, headers: outHeaders });
      }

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
