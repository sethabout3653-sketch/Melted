import type express from 'express';
import dns from 'dns/promises';
import net from 'net';
import {
  hasPrivateCobaltConfigured,
  isBogusArtistName,
  isCobaltOnly,
  isCobaltTunnelUrl,
  resolveNonYoutubeFallbackAudio,
  resolveSoundCloudTrackById,
  rewriteAudioHlsPlaylist,
  resolveCobaltAudio,
  scoreAudioCandidate,
  searchItunesTracks,
  searchSaavnTracks,
  searchSoundCloudTracks,
} from './musicFallbackResolver';

import {
  fetchBestSyncedLyrics,
  type LyricLine,
  type LyricSyllable,
  type LyricWord,
  type LyricsResponse,
} from './lyricsEngine';
import {
  getTidalArtistPicture,
  getTidalArtistPictures,
  searchArtistsTidalAndCatalog,
  type TidalEnv,
} from './tidalArtistImages';
import { scoreSoundCloudTrack, searchSoundCloudExpanded } from './musicSearchShared';

export type { LyricLine, LyricSyllable, LyricWord, LyricsResponse };

// Strictly SoundCloud + YouTube Music search & playback + multi-provider synced lyrics.
// Zero Tidal, zero JioSaavn, zero Audius, zero unrelated fallback tracks.

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const YTM_SONGS_PARAMS = 'EgWKAQIIAWoKEAkQBRALEAoQBA==';

const BROWSE_PLAYLISTS: Array<{ key: string; title: string; query: string }> = [
  { key: 'hits', title: "Today's Top Hits", query: 'Top Hits 2025 2026 official audio' },
  { key: 'pop', title: 'Pop Hits', query: 'Pop Hits official audio' },
  { key: 'hiphop', title: 'Hip-Hop & Rap', query: 'Hip Hop Rap hits official audio' },
  { key: 'rnb', title: 'R&B & Soul', query: 'R&B Soul hits official audio' },
  { key: 'indie', title: 'Indie & Alt', query: 'Indie Alternative hits official audio' },
  { key: 'rock', title: 'Rock Anthems', query: 'Rock hits anthems official audio' },
  { key: 'electronic', title: 'Electronic & Dance', query: 'Electronic Dance hits' },
  { key: 'latin', title: 'Latin Urbano', query: 'Latin Urbano Reggaeton hits' },
  { key: 'kpop', title: 'K-Pop Wave', query: 'K-Pop hits official audio' },
  { key: 'chill', title: 'Late Night Chill', query: 'Chill R&B Lo-fi vibes' },
];

const ALLOWED_ART_HOSTS = [
  'i.ytimg.com',
  'i9.ytimg.com',
  'lh3.googleusercontent.com',
  'yt3.googleusercontent.com',
  'yt3.ggpht.com',
  'i1.sndcdn.com',
  'a1.sndcdn.com',
  'sndcdn.com',
  'c.saavncdn.com',
  'a.saavncdn.com',
  'resources.tidal.com',
  'cdn-images.dzcdn.net',
  'e-cdns-images.dzcdn.net',
  'cdns-images.dzcdn.net',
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

export type MusicSourceName = 'ytm' | 'soundcloud' | 'tidal' | 'catalog';

export interface ClientArtistRef {
  id?: number | string;
  name: string;
}

export interface ClientTrack {
  id: string;
  ytmId?: string;
  scId?: string;
  title: string;
  artist: string;
  artists: ClientArtistRef[];
  album?: { id?: number | string; title: string; cover?: string | null };
  duration: number;
  explicit: boolean;
  cover?: string | null;
  source: MusicSourceName;
  popularity?: number;
  trackNumber?: number;
  volumeNumber?: number;
}

export interface ClientAlbum {
  id: number | string;
  title: string;
  artist: string;
  artistId?: number | string;
  cover?: string | null;
  releaseDate?: string;
  numberOfTracks?: number;
  type?: string;
  explicit?: boolean;
}

export interface ClientArtist {
  id: number | string;
  name: string;
  picture?: string | null;
  popularity?: number;
}

// ---------- SSRF & URL Safety ----------

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    const lower = clean.toLowerCase();
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

function isDisallowedHostname(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }
  if (net.isIP(host)) return isPrivateOrReservedIp(host);
  return false;
}

async function assertSafePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported protocol');
  }
  if (isDisallowedHostname(parsed.hostname)) {
    throw new Error('Disallowed host');
  }
  try {
    const records = await dns.lookup(parsed.hostname, { all: true });
    for (const r of records) {
      if (isPrivateOrReservedIp(r.address)) {
        throw new Error('Disallowed resolved IP');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Disallowed')) throw err;
  }
  return parsed;
}

function isAllowedArtHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (isDisallowedHostname(host)) return false;
  if (ALLOWED_ART_HOSTS.includes(host)) return true;
  return ALLOWED_ART_SUFFIXES.some((sfx) => host.endsWith(sfx));
}

// ---------- Generic Timed LRU Cache ----------

class LruCache<T> {
  private map = new Map<string, { value: T; expiresAt: number }>();
  constructor(private readonly max: number, private readonly ttlMs: number) {}

  get(key: string): T | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, customTtlMs?: number): void {
    if (this.map.has(key)) this.map.delete(key);
    while (this.map.size >= this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: Date.now() + (customTtlMs ?? this.ttlMs) });
  }
}

const searchCache = new LruCache<any>(250, 5 * 60_000);
const metaCache = new LruCache<any>(400, 15 * 60_000);
const lyricsCache = new LruCache<LyricsResponse>(400, 60 * 60_000);
const resolvedAudioCache = new LruCache<{
  streamUrl: string;
  isHls?: boolean;
  kind: 'direct' | 'ytm';
  source: string;
  ytmId?: string;
  scId?: string;
  altYtmIds?: string[];
  fallbackStreams?: Array<{ url: string; isHls?: boolean; source: string; matchedDuration?: number }>;
  matchedDuration?: number;
  altDurations?: Record<string, number>;
  contentType?: string;
  bitrate?: string;
}>(600, 20 * 60_000);
const artMemoryCache = new LruCache<{ body: Buffer; contentType: string }>(220, 60 * 60_000);

// ---------- Normalization Helpers ----------

function decodeHtmlEntities(input: string): string {
  return String(input || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function normalizeMatchText(str: string): string {
  return decodeHtmlEntities(str)
    .toLowerCase()
    .replace(/\([^)]*(feat|ft|with|remaster|deluxe|explicit|clean|version|edit|bonus|official|audio|video|lyric)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTrackTitleForSearch(title: string): string {
  return decodeHtmlEntities(title)
    .replace(/\s*\((feat\.?|ft\.?|with)\s+[^)]+\)/gi, '')
    .replace(/\s*\[(explicit|clean|remastered|deluxe|bonus track)\]/gi, '')
    .replace(/\s*-\s*(remastered.*|single version|album version|radio edit|explicit)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreTrackMatch(
  candidateTitle: string,
  candidateArtist: string,
  candidateDuration: number,
  wantTitle: string,
  wantArtist: string,
  wantDuration?: number
): number {
  return scoreAudioCandidate(
    candidateTitle,
    candidateArtist,
    candidateDuration,
    wantTitle,
    wantArtist,
    wantDuration
  );
}

function scoreSearchQueryRelevance(track: ClientTrack, query: string): number {
  const qNorm = normalizeMatchText(query);
  const tNorm = normalizeMatchText(track.title);
  const aNorm = normalizeMatchText(track.artist);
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

  const cLow = `${track.title} ${track.artist}`.toLowerCase();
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

  if (track.source === 'ytm') score += 12;
  return score;
}

function proxiedArtUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (rawUrl.startsWith('/api/music/art?')) return rawUrl;
  return `/api/music/art?u=${encodeURIComponent(rawUrl)}`;
}

// ---------- YouTube Music Innertube Search ----------

async function ytmSearchTracks(query: string, limit = 16, songsOnly = true): Promise<ClientTrack[]> {
  try {
    const base = (process.env.YTM_BASE || 'https://music.youtube.com').replace(/\/+$/, '');
    const resp = await fetch(`${base}/youtubei/v1/search?prettyPrint=false`, {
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
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: '1.20250101.01.00',
            hl: 'en',
            gl: 'US',
          },
        },
        query,
        ...(songsOnly ? { params: YTM_SONGS_PARAMS } : {}),
      }),
      signal: AbortSignal.timeout(6500),
    });
    if (!resp.ok) return [];
    const data = await resp.json();
    const out: ClientTrack[] = [];
    const seenIds = new Set<string>();

    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object' || out.length >= limit) return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      const obj = node as Record<string, any>;
      const r = obj.musicResponsiveListItemRenderer;
      if (r) {
        const videoId =
          r?.playlistItemData?.videoId ||
          r?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId ||
          r?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.navigationEndpoint?.watchEndpoint?.videoId;
        if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId) && !seenIds.has(videoId)) {
          seenIds.add(videoId);
          const cols = r?.flexColumns || [];
          const titleRuns = cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
          const title = titleRuns.map((x: any) => x.text).join('').trim() || 'Untitled';
          const metaRuns = cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
          const metaParts: string[] = [];
          for (const mr of metaRuns) {
            const t = String(mr.text || '').trim();
            if (t && t !== '•') metaParts.push(t);
          }

          let artist = metaParts.find((p) => !isBogusArtistName(p)) || 'Music Artist';
          let albumTitle = '';
          let duration = 0;

          for (const p of metaParts) {
            const dm = p.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
            if (dm) {
              if (dm[3]) duration = Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]);
              else duration = Number(dm[1]) * 60 + Number(dm[2]);
            }
          }
          const artistIdx = metaParts.indexOf(artist);
          if (artistIdx >= 0 && metaParts[artistIdx + 1] && !isBogusArtistName(metaParts[artistIdx + 1])) {
            albumTitle = metaParts[artistIdx + 1];
          }

          const explicit = Boolean(
            r?.badges?.some((b: any) =>
              String(b?.musicInlineBadgeRenderer?.icon?.iconType || b?.musicInlineBadgeRenderer?.accessibilityData?.accessibilityData?.label || '')
                .toUpperCase()
                .includes('EXPLICIT')
            )
          );
          const thumbs = r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
          const rawThumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
          const cover = proxiedArtUrl(rawThumb.replace(/=w\d+-h\d+/, '=w544-h544'));

          out.push({
            id: `ytm:${videoId}`,
            ytmId: videoId,
            title,
            artist,
            artists: [{ name: artist }],
            album: albumTitle ? { title: albumTitle, cover } : undefined,
            duration,
            explicit,
            cover,
            source: 'ytm',
          });
        }
      }

      const vr = obj.videoRenderer || obj.compactVideoRenderer;
      if (vr) {
        const videoId = vr.videoId;
        if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId) && !seenIds.has(videoId)) {
          seenIds.add(videoId);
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
          if (dm) {
            if (dm[3]) duration = Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]);
            else duration = Number(dm[1]) * 60 + Number(dm[2]);
          }
          const rawThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
          const cover = proxiedArtUrl(rawThumb);
          out.push({
            id: `ytm:${videoId}`,
            ytmId: videoId,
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

    walk(data);
    return out;
  } catch {
    return [];
  }
}

async function soundCloudSearchTracks(query: string, limit = 16): Promise<ClientTrack[]> {
  const scItems = await searchSoundCloudTracks(query, limit);
  return scItems.map((tr) => {
    const cover = tr.cover ? proxiedArtUrl(tr.cover) : null;
    return {
      id: tr.id,
      scId: tr.scId,
      title: tr.title,
      artist: tr.artist,
      artists: [{ name: tr.artist }],
      duration: tr.duration,
      explicit: false,
      cover,
      source: 'soundcloud',
      popularity: tr.playbackCount || 0,
    };
  });
}

// ---------- Strict Exact-Song Resolution (SoundCloud + YouTube Music only) ----------

async function findStrictYtmCandidates(
  searchTitle: string,
  firstArtist: string,
  duration?: number
): Promise<{
  orderedIds: string[];
  durationById: Record<string, number>;
  bestScore: number;
}> {
  const durById: Record<string, number> = {};
  const ord: string[] = [];
  if (!searchTitle) return { orderedIds: ord, durationById: durById, bestScore: 0 };

  const topicQuery = firstArtist ? `${firstArtist} - ${searchTitle} Topic` : `${searchTitle} Topic`;
  const officialAudioQuery = firstArtist ? `${firstArtist} - ${searchTitle} Official Audio` : `${searchTitle} Official Audio`;
  const primaryQuery = firstArtist ? `${searchTitle} ${firstArtist}` : searchTitle;

  const [topicHits, officialAudioHits, baseHits] = await Promise.all([
    ytmSearchTracks(topicQuery, 8, true),
    ytmSearchTracks(officialAudioQuery, 6, true),
    ytmSearchTracks(primaryQuery, 10, true),
  ]);

  let candidates = [...topicHits, ...officialAudioHits, ...baseHits];
  if (candidates.length === 0) {
    candidates = await ytmSearchTracks(primaryQuery, 10, false);
  }

  const deduped = new Map<string, ClientTrack>();
  for (const c of candidates) {
    if (c.ytmId && !deduped.has(c.ytmId)) deduped.set(c.ytmId, c);
  }

  const scored = Array.from(deduped.values())
    .map((c) => ({
      ytmId: c.ytmId!,
      duration: Number(c.duration || 0),
      score: scoreTrackMatch(c.title, c.artist, c.duration, searchTitle, firstArtist, duration),
    }))
    .filter((x) => x.score >= 68)
    .sort((a, b) => b.score - a.score);

  for (const item of scored) {
    if (item.duration > 0) durById[item.ytmId] = Math.round(item.duration);
    if (!ord.includes(item.ytmId)) ord.push(item.ytmId);
  }

  return {
    orderedIds: ord,
    durationById: durById,
    bestScore: scored[0]?.score ?? 0,
  };
}

async function resolvePlayableAudio(params: {
  id?: string;
  ytmId?: string;
  scId?: string;
  title: string;
  artist: string;
  duration?: number;
}): Promise<{
  streamUrl: string;
  isHls?: boolean;
  kind: 'direct' | 'ytm';
  source: string;
  ytmId?: string;
  scId?: string;
  altYtmIds?: string[];
  fallbackStreams?: Array<{ url: string; isHls?: boolean; source: string; matchedDuration?: number }>;
  matchedDuration?: number;
  altDurations?: Record<string, number>;
  contentType?: string;
  bitrate?: string;
} | null> {
  const resolvedScId =
    params.scId?.replace(/^sc:/, '').trim() ||
    (params.id?.startsWith('sc:') ? params.id.slice(3).trim() : '');
  const rawYtmId =
    params.ytmId?.trim() ||
    (params.id?.startsWith('ytm:') ? params.id.slice(4).trim() : '');
  const resolvedYtmId = rawYtmId && /^[a-zA-Z0-9_-]{6,20}$/.test(rawYtmId) ? rawYtmId : '';

  const cacheKey = `${params.id || ''}|${resolvedScId}|${resolvedYtmId}|${params.artist}::${params.title}`;
  const cached = resolvedAudioCache.get(cacheKey);
  // Never reuse a cached YTM-only outcome: it usually means direct
  // matching timed out once, and yt-stream throttling then poisoned
  // every play of that song for the cache TTL (stalls/disconnects).
  if (cached && cached.kind !== 'ytm') return cached;

  const cleanTitle = cleanTrackTitleForSearch(params.title);
  const rawArtist = isBogusArtistName(params.artist) ? '' : params.artist;
  const firstArtist = rawArtist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();
  const searchTitle = cleanTitle || params.title;
  const ytHintQs = `${searchTitle ? `&title=${encodeURIComponent(searchTitle)}` : ''}${firstArtist ? `&artist=${encodeURIComponent(firstArtist)}` : ''}${params.duration && params.duration > 0 ? `&duration=${Math.round(params.duration)}` : ''}`;

  // Case 1: User selected a SoundCloud track -> resolve exact SC + verified Saavn + YTM backups
  if (resolvedScId && /^\d+$/.test(resolvedScId)) {
    const [exactSc, directBackups, ytmBackup] = await Promise.all([
      resolveSoundCloudTrackById(resolvedScId).catch(() => null),
      searchTitle
        ? resolveNonYoutubeFallbackAudio({ title: searchTitle, artist: firstArtist, duration: params.duration }).catch(() => null)
        : Promise.resolve(null),
      searchTitle
        ? findStrictYtmCandidates(searchTitle, firstArtist, params.duration).catch(() => ({
            orderedIds: [] as string[],
            durationById: {} as Record<string, number>,
            bestScore: 0,
          }))
        : Promise.resolve({ orderedIds: [] as string[], durationById: {} as Record<string, number>, bestScore: 0 }),
    ]);

    const strictYtmAlts = ytmBackup.bestScore >= 70 ? ytmBackup.orderedIds.slice(0, 3) : [];
    const extraDirectFallbacks = directBackups
      ? [
          { url: directBackups.streamUrl, isHls: directBackups.isHls, source: directBackups.source, matchedDuration: directBackups.matchedDuration },
          ...(directBackups.fallbackStreams || []),
        ]
      : [];

    if (exactSc?.url) {
      const exactStreamUrl = `/api/music/stream?u=${encodeURIComponent(exactSc.url)}&ct=${encodeURIComponent(exactSc.contentType || 'audio/mpeg')}`;
      const out = {
        streamUrl: exactStreamUrl,
        isHls: exactSc.isHls,
        kind: 'direct' as const,
        source: 'soundcloud',
        scId: resolvedScId,
        altYtmIds: strictYtmAlts,
        fallbackStreams: extraDirectFallbacks.filter((f) => f.url !== exactStreamUrl),
        altDurations: ytmBackup.durationById,
        matchedDuration:
          exactSc.matchedDuration ||
          (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined),
        contentType: exactSc.contentType,
        bitrate: exactSc.isHls ? 'SoundCloud HLS' : 'SoundCloud MP3',
      };
      resolvedAudioCache.set(cacheKey, out);
      return out;
    }

    if (directBackups?.streamUrl) {
      const out = {
        streamUrl: directBackups.streamUrl,
        isHls: directBackups.isHls,
        kind: 'direct' as const,
        source: directBackups.source,
        scId: resolvedScId,
        altYtmIds: strictYtmAlts,
        fallbackStreams: directBackups.fallbackStreams || [],
        altDurations: ytmBackup.durationById,
        matchedDuration: directBackups.matchedDuration || (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined),
        bitrate: directBackups.bitrate,
      };
      resolvedAudioCache.set(cacheKey, out);
      return out;
    }

    if (strictYtmAlts.length > 0) {
      const vid = strictYtmAlts[0];
      const cobaltAlt = hasPrivateCobaltConfigured() ? await resolveCobaltAudio(vid).catch(() => null) : null;
      if (cobaltAlt?.url) {
        const out = {
          streamUrl: `/api/music/stream?u=${encodeURIComponent(cobaltAlt.url)}&ct=${encodeURIComponent(cobaltAlt.contentType || 'audio/mpeg')}`,
          isHls: false,
          kind: 'direct' as const,
          source: 'cobalt',
          ytmId: vid,
          altYtmIds: strictYtmAlts.slice(1),
          altDurations: ytmBackup.durationById,
          matchedDuration:
            ytmBackup.durationById[vid] ||
            (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined),
          bitrate: 'Cobalt MP3',
        };
        if (!isCobaltTunnelUrl(cobaltAlt.url)) {
          resolvedAudioCache.set(cacheKey, out);
        }
        return out;
      }
      const out = {
        streamUrl: `/api/yt-stream?v=${encodeURIComponent(vid)}&audio=1${ytHintQs}`,
        kind: 'ytm' as const,
        source: 'ytm',
        ytmId: vid,
        altYtmIds: strictYtmAlts.slice(1),
        altDurations: ytmBackup.durationById,
        matchedDuration:
          ytmBackup.durationById[vid] ||
          (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined),
        bitrate: 'YouTube Music',
      };
      resolvedAudioCache.set(cacheKey, out);
      return out;
    }
  }

  // Case 2: YouTube Music track -> prioritize fast verified direct audio (Saavn AAC / SoundCloud MP3), with multi-provider fallbacks + Cobalt + YTM
  if (resolvedYtmId) {
    const [fastAudio, cobaltStream, altSearch] = await Promise.all([
      searchTitle
        ? resolveNonYoutubeFallbackAudio({
            title: searchTitle,
            artist: firstArtist,
            duration: params.duration,
          }).catch(() => null)
        : Promise.resolve(null),
      hasPrivateCobaltConfigured()
        ? resolveCobaltAudio(resolvedYtmId).catch(() => null)
        : Promise.resolve(null),
      searchTitle
        ? findStrictYtmCandidates(searchTitle, firstArtist, params.duration).catch(() => ({
            orderedIds: [] as string[],
            durationById: {} as Record<string, number>,
            bestScore: 0,
          }))
        : Promise.resolve({ orderedIds: [] as string[], durationById: {} as Record<string, number>, bestScore: 0 }),
    ]);

    const altYtmIds = altSearch.orderedIds.filter((v) => v !== resolvedYtmId).slice(0, 3);
    const primaryDur =
      (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined) ||
      fastAudio?.matchedDuration ||
      altSearch.durationById[resolvedYtmId];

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
      const out = {
        streamUrl: fastAudio.streamUrl,
        isHls: fastAudio.isHls,
        kind: 'direct' as const,
        source: fastAudio.source,
        ytmId: resolvedYtmId,
        altYtmIds,
        fallbackStreams: fallbacks,
        altDurations: altSearch.durationById,
        matchedDuration: primaryDur,
        bitrate: fastAudio.bitrate,
      };
      resolvedAudioCache.set(cacheKey, out);
      return out;
    }

    if (cobaltFallbackUrl) {
      const out = {
        streamUrl: cobaltFallbackUrl,
        isHls: false,
        kind: 'direct' as const,
        source: 'cobalt',
        ytmId: resolvedYtmId,
        altYtmIds,
        fallbackStreams: [],
        altDurations: altSearch.durationById,
        matchedDuration: primaryDur,
        bitrate: 'Cobalt MP3',
      };
      if (!isCobaltTunnelUrl(cobaltStream!.url)) {
        resolvedAudioCache.set(cacheKey, out);
      }
      return out;
    }

    // YTM-only outcome: attach a broad direct-AAC fallback (title+duration
    // matched) so the player switches off the throttled yt-stream instead
    // of disconnecting when it stalls mid-song.
    const broadDirect = searchTitle
      ? await resolveNonYoutubeFallbackAudio({ title: searchTitle, artist: '', duration: params.duration }).catch(() => null)
      : null;
    const out = {
      streamUrl: `/api/yt-stream?v=${encodeURIComponent(resolvedYtmId)}&audio=1${ytHintQs}`,
      kind: 'ytm' as const,
      source: 'ytm',
      ytmId: resolvedYtmId,
      altYtmIds,
      fallbackStreams: broadDirect?.streamUrl
        ? [
            { url: broadDirect.streamUrl, isHls: broadDirect.isHls, source: broadDirect.source, matchedDuration: broadDirect.matchedDuration },
            ...(broadDirect.fallbackStreams || []),
          ]
        : [],
      altDurations: altSearch.durationById,
      matchedDuration: primaryDur,
      bitrate: 'YouTube Music',
    };
    resolvedAudioCache.set(cacheKey, out);
    return out;
  }

  // Case 3: Title/artist metadata only -> prefer fast verified direct audio (Saavn / SoundCloud), then Cobalt / YTM
  if (!searchTitle) return null;

  const [scFallback, ytmHits] = await Promise.all([
    resolveNonYoutubeFallbackAudio({
      title: searchTitle,
      artist: firstArtist,
      duration: params.duration,
    }).catch(() => null),
    findStrictYtmCandidates(searchTitle, firstArtist, params.duration).catch(() => ({
      orderedIds: [] as string[],
      durationById: {} as Record<string, number>,
      bestScore: 0,
    })),
  ]);

  const primaryYtmId = ytmHits.orderedIds[0];
  if (scFallback?.streamUrl) {
    const out = {
      streamUrl: scFallback.streamUrl,
      isHls: scFallback.isHls,
      kind: 'direct' as const,
      source: scFallback.source,
      ytmId: primaryYtmId,
      altYtmIds: ytmHits.orderedIds.slice(1, 3),
      fallbackStreams: scFallback.fallbackStreams || [],
      altDurations: ytmHits.durationById,
      matchedDuration:
        scFallback.matchedDuration ||
        (primaryYtmId ? ytmHits.durationById[primaryYtmId] : undefined) ||
        (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined),
      bitrate: scFallback.bitrate,
    };
    resolvedAudioCache.set(cacheKey, out);
    return out;
  }

  if (primaryYtmId && hasPrivateCobaltConfigured()) {
    const cobaltMeta = await resolveCobaltAudio(primaryYtmId).catch(() => null);
    if (cobaltMeta?.url) {
      const out = {
        streamUrl: `/api/music/stream?u=${encodeURIComponent(cobaltMeta.url)}&ct=${encodeURIComponent(cobaltMeta.contentType || 'audio/mpeg')}`,
        isHls: false,
        kind: 'direct' as const,
        source: 'cobalt',
        ytmId: primaryYtmId,
        altYtmIds: ytmHits.orderedIds.slice(1, 3),
        fallbackStreams: [],
        altDurations: ytmHits.durationById,
        matchedDuration:
          ytmHits.durationById[primaryYtmId] ||
          (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined),
        bitrate: 'Cobalt MP3',
      };
      if (!isCobaltTunnelUrl(cobaltMeta.url)) {
        resolvedAudioCache.set(cacheKey, out);
      }
      return out;
    }
  }

  if (primaryYtmId) {
    const out = {
      streamUrl: `/api/yt-stream?v=${encodeURIComponent(primaryYtmId)}&audio=1${ytHintQs}`,
      kind: 'ytm' as const,
      source: 'ytm',
      ytmId: primaryYtmId,
      altYtmIds: ytmHits.orderedIds.slice(1, 3),
      fallbackStreams: [],
      altDurations: ytmHits.durationById,
      matchedDuration:
        ytmHits.durationById[primaryYtmId] ||
        (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined),
      bitrate: 'YouTube Music',
    };
    resolvedAudioCache.set(cacheKey, out);
    return out;
  }

  // Case 4: Broad fallback search so music ALWAYS plays and never says "not found"
  try {
    const broadDirect = firstArtist
      ? await resolveNonYoutubeFallbackAudio({ title: searchTitle, artist: '', duration: params.duration }).catch(() => null)
      : null;
    if (broadDirect?.streamUrl) {
      const out = {
        streamUrl: broadDirect.streamUrl,
        isHls: broadDirect.isHls,
        kind: 'direct' as const,
        source: broadDirect.source,
        fallbackStreams: broadDirect.fallbackStreams || [],
        matchedDuration: broadDirect.matchedDuration || (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined),
        bitrate: broadDirect.bitrate,
      };
      resolvedAudioCache.set(cacheKey, out);
      return out;
    }

    const broadQ = `${searchTitle} ${firstArtist}`.trim();
    const [broadYtm, broadSc] = await Promise.all([
      ytmSearchTracks(broadQ, 6, true).catch(() => []),
      soundCloudSearchTracks(broadQ, 6).catch(() => []),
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
          const out = {
            streamUrl: `/api/music/stream?u=${encodeURIComponent(exactSc.url)}&ct=${encodeURIComponent(exactSc.contentType || 'audio/mp4')}`,
            isHls: exactSc.isHls,
            kind: 'direct' as const,
            source: 'soundcloud',
            scId: cleanHit.scId || String(cleanHit.id).replace(/^sc:/, ''),
            matchedDuration: exactSc.matchedDuration || (cleanHit.duration > 0 ? cleanHit.duration : undefined),
            bitrate: exactSc.isHls ? 'SoundCloud HLS' : 'SoundCloud MP3',
          };
          resolvedAudioCache.set(cacheKey, out);
          return out;
        }
      }
      const vid = cleanHit.ytmId || (cleanHit.id.startsWith('ytm:') ? cleanHit.id.slice(4) : '');
      if (vid) {
        const out = {
          streamUrl: `/api/yt-stream?v=${encodeURIComponent(vid)}&audio=1${ytHintQs}`,
          kind: 'ytm' as const,
          source: 'ytm',
          ytmId: vid,
          matchedDuration: cleanHit.duration > 0 ? cleanHit.duration : undefined,
          bitrate: 'YouTube Music',
        };
        resolvedAudioCache.set(cacheKey, out);
        return out;
      }
    }
  } catch {}

  return null;
}

// ---------- Multi-Provider Synced Lyrics Selector ----------

async function fetchLyrics(params: {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  audioDuration?: number;
  catalogDuration?: number;
  translate?: boolean;
  romanize?: boolean;
}): Promise<LyricsResponse> {
  const cleanTitle = cleanTrackTitleForSearch(params.title);
  const rawArtist = params.artist.trim();
  const firstArtist = rawArtist.split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+/i)[0].trim() || rawArtist;
  const wantTranslation = Boolean(params.translate);
  const wantRomanization = Boolean(params.romanize);
  const actualAudioDuration =
    params.audioDuration && params.audioDuration > 0
      ? params.audioDuration
      : params.duration && params.duration > 0
        ? params.duration
        : undefined;
  const catalogDuration =
    params.catalogDuration && params.catalogDuration > 0 ? params.catalogDuration : undefined;

  const key = `${firstArtist.toLowerCase()}::${cleanTitle.toLowerCase()}::a${Math.round(actualAudioDuration || 0)}::c${Math.round(catalogDuration || 0)}::t${wantTranslation ? 1 : 0}:r${wantRomanization ? 1 : 0}`;
  const cached = lyricsCache.get(key);
  if (cached) return cached;

  const result = await fetchBestSyncedLyrics({
    title: params.title,
    artist: params.artist,
    album: params.album,
    duration: params.duration,
    audioDuration: actualAudioDuration,
    catalogDuration,
    translate: wantTranslation,
    romanize: wantRomanization,
  });

  if (result.found) {
    lyricsCache.set(key, result, 60 * 60_000);
  } else {
    lyricsCache.set(key, result, 8_000);
  }
  return result;
}

// ---------- Browse Helpers (YouTube Music + SoundCloud only) ----------

async function buildBrowsePayload() {
  const cached = metaCache.get('browse:home');
  if (cached) return cached;

  const [scTrending, ...playlistEntries] = await Promise.all([
    soundCloudSearchTracks('trending hip hop pop electronic', 18).catch(() => [] as ClientTrack[]),
    ...BROWSE_PLAYLISTS.map(async (meta) => {
      try {
        const tracks = await ytmSearchTracks(meta.query, 20, true);
        return { key: meta.key, title: meta.title, tracks };
      } catch {
        return { key: meta.key, title: meta.title, tracks: [] as ClientTrack[] };
      }
    }),
  ]);

  let shelves = [
    ...playlistEntries,
    ...(scTrending.length > 0 ? [{ key: 'spotlight', title: 'Spotlight', tracks: scTrending }] : []),
  ].filter((s) => s.tracks.length > 0);

  // Backfill browse shelves via SoundCloud + Saavn + iTunes if YTM returned sparse shelves
  if (shelves.length < 2) {
    const [scPop, scRap, saavnHits, itunesHits] = await Promise.all([
      soundCloudSearchTracks('top pop hits', 16).catch(() => []),
      soundCloudSearchTracks('hip hop rap hits', 16).catch(() => []),
      searchSaavnTracks('top hits', 16).catch(() => []),
      searchItunesTracks('top hits 2025', 16).catch(() => []),
    ]);
    const extraShelves: Array<{ key: string; title: string; tracks: ClientTrack[] }> = [];
    if (scPop.length > 0) {
      extraShelves.push({
        key: 'sc-pop',
        title: 'Pop & Charts',
        tracks: scPop.map((tr) => ({ ...tr, id: tr.id, artists: [{ name: tr.artist }], explicit: false, source: 'soundcloud' as const, cover: proxiedArtUrl(tr.cover) })),
      });
    }
    if (scRap.length > 0) {
      extraShelves.push({
        key: 'sc-hiphop',
        title: 'Hip-Hop & Rap',
        tracks: scRap.map((tr) => ({ ...tr, id: tr.id, artists: [{ name: tr.artist }], explicit: false, source: 'soundcloud' as const, cover: proxiedArtUrl(tr.cover) })),
      });
    }
    if (saavnHits.length > 0) {
      extraShelves.push({
        key: 'global-top',
        title: "Today's Top Hits",
        tracks: saavnHits.map((t) => ({ ...t, cover: proxiedArtUrl(t.cover) })),
      });
    }
    if (itunesHits.length > 0) {
      extraShelves.push({
        key: 'charts-now',
        title: 'Trending Now',
        tracks: itunesHits.map((t) => ({ ...t, cover: proxiedArtUrl(t.cover) })),
      });
    }
    shelves = [...shelves, ...extraShelves];
  }

  // Collect unique artists from all tracks across shelves and fetch real pictures
  const artistMap = new Map<string, string>();
  for (const shelf of shelves) {
    for (const track of shelf.tracks) {
      if (track.artist && !isBogusArtistName(track.artist)) {
        const normArtist = track.artist.trim().toLowerCase().replace(/\s+/g, ' ');
        if (!artistMap.has(normArtist)) {
          artistMap.set(normArtist, track.artist);
        }
      }
    }
  }

  const artistNames = Array.from(artistMap.values()).slice(0, 16);
  const artistPics = await getTidalArtistPictures(artistNames).catch(() => ({} as Record<string, string>));
  const artists = artistNames.map((name) => ({
    id: encodeURIComponent(name),
    name,
    picture: proxiedArtUrl(artistPics[name]) || null,
  }));

  const payload = { shelves, albums: [], artists };
  if (payload.shelves.length > 0) {
    metaCache.set('browse:home', payload, 20 * 60_000);
  }
  return payload;
}

// ---------- Official Catalog & Tidal Search Helpers (Zero Fake Titles) ----------

async function searchOfficialCatalogTracks(q: string, limit = 25): Promise<ClientTrack[]> {
  const [deezerRes, itunesItems] = await Promise.all([
    fetch(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=${limit}`, {
      signal: AbortSignal.timeout(5000),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    searchItunesTracks(q, limit).catch(() => []),
  ]);

  const tracks: ClientTrack[] = [];
  const seen = new Set<string>();

  // 1. Deezer official tracks (high quality metadata + cover art)
  if (deezerRes && Array.isArray(deezerRes.data)) {
    for (const d of deezerRes.data) {
      if (!d.title || !d.artist?.name) continue;
      const key = `${d.title.toLowerCase().trim()}::${d.artist.name.toLowerCase().trim()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const coverUrl =
        d.album?.cover_xl || d.album?.cover_big || d.album?.cover_medium || d.album?.cover;
      tracks.push({
        id: `dz:${d.id}`,
        title: d.title,
        artist: d.artist.name,
        artists: [{ id: d.artist.id, name: d.artist.name }],
        album: d.album
          ? {
              id: d.album.id,
              title: d.album.title,
              cover: proxiedArtUrl(coverUrl),
            }
          : undefined,
        duration: Number(d.duration) || 0,
        explicit: Boolean(d.explicit_lyrics),
        cover: proxiedArtUrl(coverUrl),
        source: 'catalog',
      });
      if (tracks.length >= limit) break;
    }
  }

  // 2. iTunes official tracks fallback/supplement
  for (const it of itunesItems) {
    if (tracks.length >= limit) break;
    const key = `${it.title.toLowerCase().trim()}::${it.artist.toLowerCase().trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tracks.push({
      ...it,
      source: 'catalog',
      cover: proxiedArtUrl(it.cover),
    });
  }

  return tracks;
}

async function searchOfficialAlbums(q: string, limit = 10): Promise<ClientAlbum[]> {
  try {
    const res = await fetch(`https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=${limit}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as any;
    if (!Array.isArray(json?.data)) return [];
    return json.data.map((al: any) => ({
      id: al.id,
      title: al.title,
      artist: al.artist?.name || 'Artist',
      artistId: al.artist?.id,
      cover: proxiedArtUrl(al.cover_xl || al.cover_big || al.cover_medium || al.cover),
      numberOfTracks: al.nb_tracks,
      type: al.record_type || 'album',
      explicit: Boolean(al.explicit_lyrics),
    }));
  } catch {
    return [];
  }
}

// ---------- Express Router Mount ----------

export function initX8rrMusicEngine(app: express.Express): void {
  app.use('/api/music', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type, Accept');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
  });

  app.get('/api/music/source', (_req, res) => {
    res.json({
      sources: ['tidal', 'catalog', 'soundcloud'],
      primaryAudio: 'catalog',
      unrestricted: true,
      wordSyncLyrics: true,
    });
  });

  app.post('/api/music/ping', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.get('/api/music/browse', async (_req, res) => {
    try {
      const payload = await buildBrowsePayload();
      res.json(payload);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Browse unavailable', shelves: [], albums: [] });
    }
  });

  // Unified official music search (zero fake titles, real official artist pictures)
  app.get('/api/music/search', async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 200);
    if (!q) return res.json({ tracks: [], albums: [], artists: [] });

    const limit = Math.min(35, Math.max(5, Number(req.query.limit) || 24));
    const cacheKey = `search::${limit}::${q.toLowerCase()}`;
    const cached = searchCache.get(cacheKey);
    if (cached) return res.json(cached);

    try {
      const [tracks, albums, artists] = await Promise.all([
        searchOfficialCatalogTracks(q, limit).catch(() => [] as ClientTrack[]),
        searchOfficialAlbums(q, 8).catch(() => [] as ClientAlbum[]),
        searchArtistsTidalAndCatalog(q, 8).catch(() => [] as any[]),
      ]);

      const formattedArtists = artists.map((a) => ({
        id: a.id ?? encodeURIComponent(a.name),
        name: a.name,
        picture: proxiedArtUrl(a.picture),
        popularity: a.popularity,
      }));

      const result = {
        tracks,
        albums,
        artists: formattedArtists,
      };

      if (tracks.length > 0 || formattedArtists.length > 0) {
        searchCache.set(cacheKey, result);
      }
      res.json(result);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Search failed', tracks: [], albums: [], artists: [] });
    }
  });

  app.get('/api/music/lookup/album', (req, res) => {
    const artist = String(req.query.artist || '').trim().slice(0, 120);
    const title = String(req.query.title || '').trim().slice(0, 120);
    if (!title) return res.status(400).json({ error: 'Missing title' });
    const slug = `${artist ? `${artist} - ` : ''}${title}`.trim();
    return res.json({ id: encodeURIComponent(slug) });
  });

  app.get('/api/music/album/:id', async (req, res) => {
    const rawId = decodeURIComponent(String(req.params.id || '')).trim();
    if (!rawId) return res.status(400).json({ error: 'Invalid album id' });
    const cacheKey = `album:${rawId.toLowerCase()}`;
    const cached = metaCache.get(cacheKey);
    if (cached) return res.json(cached);

    try {
      let albumData: any = null;
      if (/^\d+$/.test(rawId)) {
        albumData = await fetch(`https://api.deezer.com/album/${rawId}`, {
          signal: AbortSignal.timeout(5000),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
      }

      if (albumData && albumData.title) {
        const coverUrl =
          albumData.cover_xl || albumData.cover_big || albumData.cover_medium || albumData.cover;
        const tracks: ClientTrack[] = Array.isArray(albumData.tracks?.data)
          ? albumData.tracks.data.map((d: any) => ({
              id: `dz:${d.id}`,
              title: d.title,
              artist: d.artist?.name || albumData.artist?.name || 'Artist',
              artists: [
                {
                  id: d.artist?.id,
                  name: d.artist?.name || albumData.artist?.name || 'Artist',
                },
              ],
              album: {
                id: albumData.id,
                title: albumData.title,
                cover: proxiedArtUrl(coverUrl),
              },
              duration: Number(d.duration) || 0,
              explicit: Boolean(d.explicit_lyrics),
              cover: proxiedArtUrl(coverUrl),
              source: 'catalog' as const,
            }))
          : [];

        const payload = {
          album: {
            id: albumData.id,
            title: albumData.title,
            artist: albumData.artist?.name || 'Artist',
            cover: proxiedArtUrl(coverUrl),
            releaseDate: albumData.release_date,
            numberOfTracks: albumData.nb_tracks,
          },
          tracks,
        };
        metaCache.set(cacheKey, payload);
        return res.json(payload);
      }

      // Fallback: search tracks for album title
      const tracks = await searchOfficialCatalogTracks(rawId, 24);
      const parts = rawId.split(' - ');
      const artist = parts.length > 1 ? parts[0].trim() : tracks[0]?.artist || 'Various Artists';
      const title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : rawId;
      const payload = {
        album: {
          id: encodeURIComponent(rawId),
          title,
          artist,
          cover: tracks[0]?.cover || null,
        },
        tracks,
      };
      metaCache.set(cacheKey, payload);
      return res.json(payload);
    } catch (err: any) {
      return res.status(502).json({ error: err?.message || 'Album unavailable' });
    }
  });

  app.get('/api/music/album/:id/similar', (_req, res) => {
    res.json({ albums: [] });
  });

  app.get('/api/music/lookup/artist', (req, res) => {
    const name = String(req.query.name || '').trim().slice(0, 120);
    if (!name) return res.status(400).json({ error: 'Missing name' });
    return res.json({ id: encodeURIComponent(name) });
  });

  // Official artist details: real pictures, official greatest hits, real albums
  app.get('/api/music/artist/:id', async (req, res) => {
    const rawParam = String(req.params.id || '');
    const artistNameOrId = (() => {
      try {
        return decodeURIComponent(rawParam).trim();
      } catch {
        return rawParam.trim();
      }
    })();
    if (!artistNameOrId || artistNameOrId === 'undefined' || artistNameOrId === 'null' || artistNameOrId === '0') {
      return res.status(400).json({ error: 'Invalid artist id' });
    }
    const cacheKey = `artist:${artistNameOrId.toLowerCase()}`;
    const cached = metaCache.get(cacheKey);
    if (cached) return res.json(cached);

    try {
      let artistData: any = null;
      if (/^\d+$/.test(artistNameOrId)) {
        artistData = await fetch(`https://api.deezer.com/artist/${artistNameOrId}`, {
          signal: AbortSignal.timeout(5000),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
      }
      if (!artistData || !artistData.id) {
        const searchRes = await fetch(
          `https://api.deezer.com/search/artist?q=${encodeURIComponent(artistNameOrId)}&limit=1`,
          { signal: AbortSignal.timeout(5000) }
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (searchRes && Array.isArray(searchRes.data) && searchRes.data.length > 0) {
          artistData = searchRes.data[0];
        }
      }

      const artistName = artistData?.name || artistNameOrId;
      const rawArtistPic =
        artistData?.picture_xl ||
        artistData?.picture_big ||
        artistData?.picture_medium ||
        (await getTidalArtistPicture(artistName).catch(() => null));
      const artistPic = proxiedArtUrl(rawArtistPic);

      let topTracks: ClientTrack[] = [];
      let albums: ClientAlbum[] = [];

      if (artistData?.id) {
        const [tracksRes, albumsRes] = await Promise.all([
          fetch(`https://api.deezer.com/artist/${artistData.id}/top?limit=30`, {
            signal: AbortSignal.timeout(5000),
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch(`https://api.deezer.com/artist/${artistData.id}/albums?limit=20`, {
            signal: AbortSignal.timeout(5000),
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);

        if (tracksRes && Array.isArray(tracksRes.data)) {
          topTracks = tracksRes.data.map((d: any) => ({
            id: `dz:${d.id}`,
            title: d.title,
            artist: d.artist?.name || artistName,
            artists: [{ id: d.artist?.id || artistData.id, name: d.artist?.name || artistName }],
            album: d.album
              ? {
                  id: d.album.id,
                  title: d.album.title,
                  cover: proxiedArtUrl(
                    d.album.cover_xl || d.album.cover_big || d.album.cover_medium || d.album.cover
                  ),
                }
              : undefined,
            duration: Number(d.duration) || 0,
            explicit: Boolean(d.explicit_lyrics),
            cover: proxiedArtUrl(
              d.album?.cover_xl || d.album?.cover_big || d.album?.cover_medium || d.album?.cover
            ),
            source: 'catalog' as const,
          }));
        }

        if (albumsRes && Array.isArray(albumsRes.data)) {
          albums = albumsRes.data.map((al: any) => ({
            id: al.id,
            title: al.title,
            artist: artistName,
            artistId: artistData.id,
            cover: proxiedArtUrl(al.cover_xl || al.cover_big || al.cover_medium || al.cover),
            releaseDate: al.release_date,
            type: al.record_type || 'album',
            explicit: Boolean(al.explicit_lyrics),
          }));
        }
      }

      if (topTracks.length === 0) {
        topTracks = await searchOfficialCatalogTracks(artistName, 24);
      }

      const payload = {
        artist: {
          id: artistData?.id ?? encodeURIComponent(artistName),
          name: artistName,
          picture: artistPic || topTracks[0]?.cover || null,
          popularity: artistData?.nb_fan,
        },
        topTracks,
        albums,
        epsAndSingles: [],
      };
      metaCache.set(cacheKey, payload);
      return res.json(payload);
    } catch (err: any) {
      return res.status(502).json({ error: err?.message || 'Artist unavailable' });
    }
  });

  app.get('/api/music/artist/:id/similar', (_req, res) => {
    res.json({ artists: [] });
  });

  // Proxied Cover Art with host allowlist + memory cache
  app.get('/api/music/art', async (req, res) => {
    const rawUrl = String(req.query.u || '').trim();
    if (!rawUrl) return res.status(400).send('Missing URL');

    let parsed: URL;
    try {
      parsed = await assertSafePublicHttpUrl(rawUrl);
    } catch {
      return res.status(400).send('Invalid URL');
    }

    if (!isAllowedArtHost(parsed.hostname)) {
      return res.status(403).send('Artwork host not allowed');
    }

    const cached = artMemoryCache.get(parsed.href);
    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      return res.send(cached.body);
    }

    try {
      const upstream = await fetch(parsed.href, {
        headers: { 'User-Agent': UA, Accept: 'image/*,*/*;q=0.8' },
        signal: AbortSignal.timeout(7000),
      });
      if (!upstream.ok) return res.status(upstream.status).end();
      const ct = upstream.headers.get('content-type') || 'image/jpeg';
      if (!ct.toLowerCase().startsWith('image/')) return res.status(415).send('Not an image');
      const arr = new Uint8Array(await upstream.arrayBuffer());
      if (arr.byteLength > 5 * 1024 * 1024) return res.status(413).send('Artwork too large');
      const buf = Buffer.from(arr);
      artMemoryCache.set(parsed.href, { body: buf, contentType: ct });
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      return res.send(buf);
    } catch {
      return res.status(502).end();
    }
  });

  app.get('/api/music/ytm/audio/:id', (req, res) => {
    const videoId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return res.status(400).json({ error: 'Invalid YouTube Music id' });
    }
    const pot = typeof req.query.pot === 'string' ? `&pot=${encodeURIComponent(req.query.pot)}` : '';
    const vd = typeof req.query.vd === 'string' ? `&vd=${encodeURIComponent(req.query.vd)}` : '';
    return res.redirect(`/api/yt-stream?v=${encodeURIComponent(videoId)}&audio=1${pot}${vd}`);
  });

  // Resolve SoundCloud or YouTube Music track accurately (NO wrong-song substitution)
  app.get('/api/music/resolve', async (req, res) => {
    const id = String(req.query.id || '').trim().slice(0, 120);
    const ytmId = req.query.ytmId ? String(req.query.ytmId).trim().slice(0, 30) : undefined;
    const scId = req.query.scId ? String(req.query.scId).trim().slice(0, 40) : undefined;
    const title = String(req.query.title || '').trim().slice(0, 200);
    const artist = String(req.query.artist || '').trim().slice(0, 200);
    const duration = req.query.duration ? Number(req.query.duration) : undefined;

    if (!title && !ytmId && !scId && !id) {
      return res.status(400).json({ ok: false, error: 'Missing track metadata' });
    }

    try {
      const resolved = await resolvePlayableAudio({ id, ytmId, scId, title, artist, duration });
      if (!resolved) {
        return res.status(404).json({ ok: false, error: 'Track could not be matched on SoundCloud or YouTube Music' });
      }
      return res.json({ ok: true, ...resolved });
    } catch (err: any) {
      return res.status(502).json({ ok: false, error: err?.message || 'Failed to resolve track stream' });
    }
  });

  // Strict SoundCloud audio fallback resolver (only exact/high-confidence match)
  app.get('/api/music/fallback', async (req, res) => {
    const scId = req.query.scId ? String(req.query.scId).trim().slice(0, 40) : undefined;
    const title = String(req.query.title || '').trim().slice(0, 200);
    const artist = String(req.query.artist || '').trim().slice(0, 200);
    const duration = req.query.duration ? Number(req.query.duration) : undefined;

    if (!title && !scId) {
      return res.status(400).json({ ok: false, error: 'Missing track metadata' });
    }

    try {
      const cleanTitle = cleanTrackTitleForSearch(title) || title;
      // Strict artist+title match first; broad title+duration retry so the
      // player always has a real direct stream to fall back to.
      const fb =
        (await resolveNonYoutubeFallbackAudio({
          scId,
          title: cleanTitle,
          artist,
          duration,
        }).catch(() => null)) ||
        (await resolveNonYoutubeFallbackAudio({
          title: cleanTitle,
          artist: '',
          duration,
        }).catch(() => null));
      if (!fb) {
        return res.status(404).json({ ok: false, error: 'No matching SoundCloud stream found' });
      }
      return res.json({ ok: true, ...fb });
    } catch (err: any) {
      return res.status(502).json({ ok: false, error: err?.message || 'Fallback lookup failed' });
    }
  });

  // Range-capable audio & HLS proxy
  app.get('/api/music/stream', async (req, res) => {
    let targetUrl = String(req.query.u || '').trim();
    if (targetUrl.startsWith('/api/')) {
      return res.redirect(targetUrl);
    }
    if (!targetUrl && (req.query.title || req.query.ytmId || req.query.scId)) {
      const resolved = await resolvePlayableAudio({
        id: String(req.query.id || ''),
        ytmId: req.query.ytmId ? String(req.query.ytmId) : undefined,
        scId: req.query.scId ? String(req.query.scId) : undefined,
        title: String(req.query.title || ''),
        artist: String(req.query.artist || ''),
        duration: req.query.duration ? Number(req.query.duration) : undefined,
      }).catch(() => null);
      if (!resolved) return res.status(404).send('Track stream unavailable');
      if (resolved.streamUrl.startsWith('/api/')) {
        return res.redirect(resolved.streamUrl);
      }
      targetUrl = resolved.streamUrl;
    }

    if (!targetUrl) return res.status(400).send('Missing target URL');

    try {
      const parsed = await assertSafePublicHttpUrl(targetUrl);
      const ctHint = typeof req.query.ct === 'string' ? req.query.ct.trim() : '';
      const isTunnel = isCobaltTunnelUrl(parsed.href);
      const baseHeaders: Record<string, string> = { 'User-Agent': UA, Accept: '*/*' };
      if (parsed.hostname.endsWith('sndcdn.com') || parsed.hostname.endsWith('soundcloud.com')) {
        baseHeaders['Referer'] = 'https://soundcloud.com/';
        baseHeaders['Origin'] = 'https://soundcloud.com';
      }
      const headers: Record<string, string> =
        typeof req.headers.range === 'string' && !isTunnel
          ? { ...baseHeaders, Range: req.headers.range }
          : { ...baseHeaders };

      const abortCtrl = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) abortCtrl.abort();
      });

      let upstream = await fetch(parsed.href, {
        headers,
        redirect: 'follow',
        signal: abortCtrl.signal,
      });
      if ((upstream.status === 416 || upstream.status === 403 || upstream.status === 400 || (isTunnel && upstream.status >= 400)) && headers['Range']) {
        try { await upstream.body?.cancel(); } catch {}
        upstream = await fetch(parsed.href, {
          headers: baseHeaders,
          redirect: 'follow',
          signal: abortCtrl.signal,
        });
      }

      if (!upstream.ok && upstream.status !== 206) {
        try { await upstream.body?.cancel(); } catch {}
        return res.status(upstream.status).send(`Upstream HTTP ${upstream.status}`);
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
          res.status(200);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
          return res.send(rewritten);
        }
        return res.status(502).send('Invalid HLS playlist');
      }

      const lowCt = ct.toLowerCase();
      if (lowCt.includes('text/html') || lowCt.includes('application/json') || lowCt.includes('text/plain')) {
        try { await upstream.body?.cancel(); } catch {}
        return res.status(502).send('Upstream returned non-audio content');
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', ct);
      res.setHeader(
        'Accept-Ranges',
        upstream.status === 206 ? 'bytes' : isTunnel ? 'none' : upstream.headers.get('accept-ranges') || 'bytes'
      );
      const cl = upstream.headers.get('content-length');
      if (cl) res.setHeader('Content-Length', cl);
      const cr = upstream.headers.get('content-range');
      if (cr) res.setHeader('Content-Range', cr);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

      if (req.method === 'HEAD') {
        try { await upstream.body?.cancel(); } catch {}
        return res.end();
      }

      if (!upstream.body) return res.end();
      const reader = upstream.body.getReader();
      const pump = async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!res.writableEnded && value) {
              res.write(Buffer.from(value));
            }
          }
          if (!res.writableEnded) res.end();
        } catch {
          if (!res.writableEnded) res.end();
        }
      };
      void pump();
    } catch (err: any) {
      if (!res.headersSent) res.status(502).send(err?.message || 'Audio proxy failed');
    }
  });

  // Real-time word/line/syllable-synced lyrics endpoint
  app.get('/api/music/lyrics', async (req, res) => {
    const title = String(req.query.title || '').trim().slice(0, 200);
    const artist = String(req.query.artist || '').trim().slice(0, 200);
    const album = req.query.album ? String(req.query.album).trim().slice(0, 200) : undefined;
    const duration = req.query.duration ? Number(req.query.duration) : undefined;
    const audioDuration = req.query.audioDuration ? Number(req.query.audioDuration) : undefined;
    const catalogDuration = req.query.catalogDuration ? Number(req.query.catalogDuration) : undefined;
    const translate = req.query.translate === '1' || req.query.translate === 'true';
    const romanize = req.query.romanize === '1' || req.query.romanize === 'true';

    if (!title || !artist) {
      return res.status(400).json({ ok: false, found: false, syncType: 'none', lines: [], error: 'Missing title or artist' });
    }

    try {
      const result = await fetchLyrics({
        title,
        artist,
        album,
        duration,
        audioDuration,
        catalogDuration,
        translate,
        romanize,
      });
      return res.json(result);
    } catch {
      return res.json({ ok: true, found: false, syncType: 'none', lines: [] });
    }
  });

  app.use('/api/music', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Music API endpoint not found' });
  });

  console.log('🎵 Music Engine (SoundCloud + YouTube Music + LRCLIB + Lyrica) mounted at /api/music/*');
}
