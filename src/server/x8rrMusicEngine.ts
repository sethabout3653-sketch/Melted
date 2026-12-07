import type express from 'express';
import dns from 'dns/promises';
import net from 'net';
import { resolveNonYoutubeFallbackAudio, rewriteAudioHlsPlaylist } from './musicFallbackResolver';

// Ported from https://github.com/x8rr/music
// Sources supported by x8rr/music:
// - Tidal: catalog, search, editorial browse shelves, albums, artists, artwork
// - YouTube Music (ytm): universal track resolution & audio playback
// - LRCLIB + lyrics.ovh: real-time word-synced and line-synced lyrics

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const TIDAL_API = 'https://api.tidal.com/v1';
const TIDAL_AUTH = 'https://auth.tidal.com/v1/oauth2/token';
const DEFAULT_TIDAL_ID = 'txNoH4kkV41MfH25';
const DEFAULT_TIDAL_SECRET = 'dQjy0MinCEvxi1O4UmxvxWnDjt4cgHBPw8ll6nYBk98=';

// Mirror list from x8rr/music/config/music-sources.json
const DEFAULT_HIFI_BASES = [
  'https://hifi.geeked.wtf',
  'https://eu-central.monochrome.tf',
  'https://us-west.monochrome.tf',
  'https://api.monochrome.tf',
  'https://maus.qqdl.site',
  'https://vogel.qqdl.site',
  'https://katze.qqdl.site',
  'https://hund.qqdl.site',
  'https://monochrome-api.samidy.com',
  'https://tidal.kinoplus.online',
  'https://wolf.qqdl.site',
];

const YTM_SONGS_PARAMS = 'EgWKAQIIAWoKEAkQBRALEAoQBA==';

// Curated editorial playlists from x8rr/music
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

const ALLOWED_ART_HOSTS = [
  'resources.tidal.com',
  'i.ytimg.com',
  'i9.ytimg.com',
  'lh3.googleusercontent.com',
  'yt3.googleusercontent.com',
  'yt3.ggpht.com',
];
const ALLOWED_ART_SUFFIXES = [
  '.tidal.com',
  '.ytimg.com',
  '.googleusercontent.com',
  '.ggpht.com',
];

export type MusicSourceName = 'tidal' | 'ytm';

export interface ClientArtistRef {
  id?: number | string;
  name: string;
}

export interface ClientTrack {
  id: string;
  tidalId?: number;
  ytmId?: string;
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
  id: number;
  title: string;
  artist: string;
  artistId?: number;
  cover?: string | null;
  releaseDate?: string;
  numberOfTracks?: number;
  type?: string;
  explicit?: boolean;
}

export interface ClientArtist {
  id: number;
  name: string;
  picture?: string | null;
  popularity?: number;
}

export interface LyricSyllable {
  text: string;
  romanized?: string;
  startMs: number;
  endMs: number;
}

export interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
  spaceAfter?: boolean;
  syllables?: LyricSyllable[];
}

export interface LyricLine {
  text: string;
  startMs: number;
  endMs: number;
  words: LyricWord[];
  romanization?: string;
  translation?: string;
}

export interface LyricsResponse {
  ok: boolean;
  found: boolean;
  syncType: 'syllable' | 'word' | 'line' | 'plain' | 'none';
  trackName?: string;
  artistName?: string;
  albumName?: string;
  source?: string;
  language?: string;
  hasRomanization?: boolean;
  hasTranslation?: boolean;
  instrumental?: boolean;
  lines: LyricLine[];
  plainLyrics?: string;
  offsetMs?: number;
  matchedDuration?: number;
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
    if (lower === '::1' || lower === '::' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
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
  kind: 'direct' | 'ytm';
  source: string;
  ytmId?: string;
  altYtmIds?: string[];
  matchedDuration?: number;
  altDurations?: Record<string, number>;
  contentType?: string;
  bitrate?: string;
}>(600, 30 * 60_000);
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
  const ct = normalizeMatchText(candidateTitle);
  const wt = normalizeMatchText(wantTitle);
  const ca = normalizeMatchText(candidateArtist);
  const wa = normalizeMatchText(wantArtist);

  if (!ct || !wt) return 0;

  let score = 0;
  if (ct === wt) score += 60;
  else if (ct.includes(wt) || wt.includes(ct)) score += 38;
  else {
    const wtWords = wt.split(' ').filter((w) => w.length > 1);
    const hits = wtWords.filter((w) => ct.includes(w)).length;
    if (wtWords.length > 0) score += Math.round((hits / wtWords.length) * 32);
  }

  if (wa && ca) {
    if (ca === wa || ca.includes(wa) || wa.includes(ca)) score += 35;
    else {
      const waWords = wa.split(' ').filter((w) => w.length > 1);
      const hits = waWords.filter((w) => ca.includes(w)).length;
      if (waWords.length > 0) score += Math.round((hits / waWords.length) * 24);
    }
  }

  const cLow = candidateTitle.toLowerCase();
  const wLow = wantTitle.toLowerCase();
  for (const tag of ['karaoke', 'tribute', 'cover', '8d audio', 'slowed', 'reverb', 'sped up', 'nightcore', 'instrumental', 'ringtone']) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 40;
  }
  for (const tag of ['official video', 'music video', 'lyric video', 'lyrics video', 'live at', 'concert']) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 25;
  }
  const caLow = candidateArtist.toLowerCase();
  if (caLow.endsWith('- topic') || cLow.includes('official audio')) {
    score += 18;
  }

  if (wantDuration && wantDuration > 20 && candidateDuration > 20) {
    const diff = Math.abs(candidateDuration - wantDuration);
    if (diff <= 3) score += 20;
    else if (diff <= 8) score += 12;
    else if (diff <= 20) score += 4;
    else if (diff > 60) score -= 25;
  }

  return score;
}

function proxiedArtUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (rawUrl.startsWith('/api/music/art?')) return rawUrl;
  return `/api/music/art?u=${encodeURIComponent(rawUrl)}`;
}

function tidalCoverUrl(uuid?: string | null, size = '640x640'): string | null {
  if (!uuid) return null;
  const raw = `https://resources.tidal.com/images/${uuid.replace(/-/g, '/')}/${size}.jpg`;
  return proxiedArtUrl(raw);
}

// ---------- Tidal Catalog Client ----------

let tidalToken: { token: string; expiresAt: number } | null = null;
let tidalTokenJob: Promise<string> | null = null;

async function getTidalToken(): Promise<string> {
  if (tidalToken && Date.now() < tidalToken.expiresAt - 60_000) return tidalToken.token;
  if (tidalTokenJob) return tidalTokenJob;

  tidalTokenJob = (async () => {
    const clientId = process.env.TIDAL_CLIENT_ID || DEFAULT_TIDAL_ID;
    const clientSecret = process.env.TIDAL_CLIENT_SECRET || DEFAULT_TIDAL_SECRET;
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const resp = await fetch(TIDAL_AUTH, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`Tidal OAuth HTTP ${resp.status}`);
    const data = (await resp.json()) as { access_token: string; expires_in?: number };
    tidalToken = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in ?? 86400) * 1000,
    };
    return tidalToken.token;
  })().finally(() => {
    tidalTokenJob = null;
  });

  return tidalTokenJob;
}

async function tidalApi<T = any>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const token = await getTidalToken();
  const qs = new URLSearchParams({
    countryCode: process.env.TIDAL_COUNTRY || 'US',
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
  });
  const resp = await fetch(`${TIDAL_API}${path}?${qs}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (resp.status === 401) {
    tidalToken = null;
    const fresh = await getTidalToken();
    const retry = await fetch(`${TIDAL_API}${path}?${qs}`, {
      headers: { Authorization: `Bearer ${fresh}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!retry.ok) throw new Error(`Tidal HTTP ${retry.status}`);
    return (await retry.json()) as T;
  }
  if (!resp.ok) throw new Error(`Tidal HTTP ${resp.status}`);
  return (await resp.json()) as T;
}

function mapTidalTrack(t: any): ClientTrack {
  const artistsList: ClientArtistRef[] = Array.isArray(t.artists) && t.artists.length > 0
    ? t.artists.map((a: any) => ({ id: a.id, name: a.name }))
    : t.artist
      ? [{ id: t.artist.id, name: t.artist.name }]
      : [{ name: 'Unknown Artist' }];
  const cover = tidalCoverUrl(t.album?.cover, '640x640');
  return {
    id: `tidal:${t.id}`,
    tidalId: Number(t.id),
    title: t.title || 'Untitled',
    artist: artistsList.map((a) => a.name).join(', '),
    artists: artistsList,
    album: t.album ? { id: t.album.id, title: t.album.title, cover } : undefined,
    duration: Number(t.duration || 0),
    explicit: Boolean(t.explicit),
    cover,
    source: 'tidal',
    popularity: Number(t.popularity || 0),
    trackNumber: t.trackNumber,
    volumeNumber: t.volumeNumber,
  };
}

function mapTidalAlbum(a: any): ClientAlbum {
  return {
    id: Number(a.id),
    title: a.title || 'Untitled Album',
    artist: Array.isArray(a.artists) && a.artists.length > 0 ? a.artists.map((x: any) => x.name).join(', ') : (a.artist?.name || 'Various Artists'),
    artistId: a.artist?.id || a.artists?.[0]?.id,
    cover: tidalCoverUrl(a.cover, '640x640'),
    releaseDate: a.releaseDate,
    numberOfTracks: a.numberOfTracks,
    type: a.type,
    explicit: Boolean(a.explicit),
  };
}

function mapTidalArtist(a: any): ClientArtist {
  return {
    id: Number(a.id),
    name: a.name || 'Artist',
    picture: tidalCoverUrl(a.picture, '480x480'),
    popularity: Number(a.popularity || 0),
  };
}

function uniqueAlbums(albums: ClientAlbum[]): ClientAlbum[] {
  const seen = new Set<string>();
  const out: ClientAlbum[] = [];
  for (const a of albums) {
    const key = `${normalizeMatchText(a.artist)}::${normalizeMatchText(a.title)}`;
    if (!a.id || seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }
  return out;
}

// ---------- YouTube Music Innertube Search (Unrestricted / Explicit Enabled) ----------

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
      signal: AbortSignal.timeout(7000),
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

          let artist = metaParts[0] || 'Unknown Artist';
          let albumTitle = '';
          let duration = 0;

          for (const p of metaParts) {
            const dm = p.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
            if (dm) {
              if (dm[3]) duration = Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]);
              else duration = Number(dm[1]) * 60 + Number(dm[2]);
            }
          }
          if (metaParts.length >= 3 && !/^\d+:\d{2}/.test(metaParts[1])) {
            albumTitle = metaParts[1];
          }
          if (/^(song|video|single|ep)$/i.test(artist) && metaParts[1]) {
            artist = metaParts[1];
            albumTitle = metaParts[2] && !/^\d+:\d{2}/.test(metaParts[2]) ? metaParts[2] : '';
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
      for (const v of Object.values(obj)) walk(v);
    };

    walk(data);
    return out;
  } catch {
    return [];
  }
}

// ---------- HiFi Tidal Mirrors (from x8rr/music config) ----------

function getHifiBases(): string[] {
  const raw = process.env.MUSIC_API_BASES?.trim();
  if (!raw) return DEFAULT_HIFI_BASES;
  return raw.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
}

async function resolveFromHifiMirrors(tidalId: number): Promise<string | null> {
  const bases = getHifiBases();
  const attempts = bases.slice(0, 4).map(async (base) => {
    const resp = await fetch(`${base}/track/?id=${tidalId}&quality=HIGH`, {
      headers: { Accept: 'application/json', 'User-Agent': UA },
      signal: AbortSignal.timeout(2200),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const body = (await resp.json()) as any;
    const d = body?.data ?? body;
    if (typeof d?.OriginalTrackUrl === 'string' && d.OriginalTrackUrl.startsWith('http')) {
      return d.OriginalTrackUrl;
    }
    if (typeof d?.manifest === 'string' && d.manifestMimeType === 'application/vnd.tidal.bts') {
      const m = JSON.parse(Buffer.from(d.manifest, 'base64').toString('utf8'));
      if (Array.isArray(m?.urls) && typeof m.urls[0] === 'string') return m.urls[0];
    }
    throw new Error('No direct URL in HiFi payload');
  });
  try {
    return await Promise.any(attempts);
  } catch {
    return null;
  }
}

// ---------- x8rr/music Resolution: Tidal Catalog + Universal YouTube Music Audio ----------

async function resolvePlayableAudio(params: {
  id?: string;
  tidalId?: number;
  ytmId?: string;
  title: string;
  artist: string;
  duration?: number;
}): Promise<{
  streamUrl: string;
  kind: 'direct' | 'ytm';
  source: string;
  ytmId?: string;
  altYtmIds?: string[];
  matchedDuration?: number;
  altDurations?: Record<string, number>;
  contentType?: string;
  bitrate?: string;
} | null> {
  const cacheKey = `${params.id || ''}|${params.tidalId || ''}|${params.ytmId || ''}|${params.artist}::${params.title}`;
  const cached = resolvedAudioCache.get(cacheKey);
  if (cached) return cached;

  const cleanTitle = cleanTrackTitleForSearch(params.title);
  const firstArtist = params.artist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();

  // 1. Optional HiFi mirror lossless URL if any configured mirror responds quickly
  if (params.tidalId) {
    const hifiUrl = await resolveFromHifiMirrors(params.tidalId);
    if (hifiUrl) {
      const out = {
        streamUrl: `/api/music/stream?u=${encodeURIComponent(hifiUrl)}`,
        kind: 'direct' as const,
        source: 'tidal',
        contentType: 'audio/flac',
        bitrate: 'HiFi',
        matchedDuration: params.duration && params.duration > 0 ? Math.round(params.duration) : undefined,
      };
      resolvedAudioCache.set(cacheKey, out);
      return out;
    }
  }

  // 2. Direct YouTube Music videoId when track already came from YTM
  const orderedIds: string[] = [];
  const durationById: Record<string, number> = {};
  if (params.ytmId && /^[a-zA-Z0-9_-]{6,20}$/.test(params.ytmId)) {
    orderedIds.push(params.ytmId);
  }

  // 3. Resolve matching YouTube Music "Topic" / "Official Audio" master + alternate YTM video IDs
  if (cleanTitle || params.title) {
    const searchTitle = cleanTitle || params.title;
    const topicQuery = firstArtist ? `${firstArtist} - ${searchTitle} Topic` : `${searchTitle} Topic`;
    const officialAudioQuery = firstArtist ? `${firstArtist} - ${searchTitle} Official Audio` : `${searchTitle} Official Audio`;
    const primaryQuery = firstArtist ? `${searchTitle} ${firstArtist}` : searchTitle;

    const [topicHits, officialAudioHits, baseHits] = await Promise.all([
      ytmSearchTracks(topicQuery, 8, true),
      ytmSearchTracks(officialAudioQuery, 6, true),
      ytmSearchTracks(primaryQuery, 8, true),
    ]);
    let candidates = [...topicHits, ...officialAudioHits, ...baseHits];
    if (candidates.length === 0 && firstArtist) {
      candidates = await ytmSearchTracks(searchTitle, 8, true);
    }
    if (candidates.length === 0) {
      candidates = await ytmSearchTracks(primaryQuery, 8, false);
    }

    const deduped = new Map<string, ClientTrack>();
    for (const c of candidates) {
      if (c.ytmId && !deduped.has(c.ytmId)) deduped.set(c.ytmId, c);
    }

    const scored = Array.from(deduped.values())
      .map((c) => ({
        ytmId: c.ytmId!,
        duration: Number(c.duration || 0),
        score: scoreTrackMatch(c.title, c.artist, c.duration, searchTitle, firstArtist, params.duration),
      }))
      .sort((a, b) => b.score - a.score);

    for (const item of scored) {
      if (item.duration > 0) durationById[item.ytmId] = Math.round(item.duration);
      if (!orderedIds.includes(item.ytmId)) {
        orderedIds.push(item.ytmId);
      }
    }
  }

  if (orderedIds.length === 0) return null;

  const primaryYtmId = orderedIds[0];
  const altYtmIds = orderedIds.slice(1, 5);
  const matchedDuration = durationById[primaryYtmId] || (params.duration && params.duration > 0 ? Math.round(params.duration) : undefined);
  const out = {
    streamUrl: `/api/yt-stream?v=${encodeURIComponent(primaryYtmId)}&audio=1`,
    kind: 'ytm' as const,
    source: 'ytm',
    ytmId: primaryYtmId,
    altYtmIds,
    matchedDuration,
    altDurations: durationById,
    bitrate: 'YouTube Music',
  };
  resolvedAudioCache.set(cacheKey, out);
  return out;
}

// ---------- Synced Lyrics (Lyrica API + LRCLIB Word/Line-Sync + Syllable + Translation/Romanization) ----------

function unquoteYamlString(raw: string): string {
  const s = raw.trim();
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return s;
}

function splitWordIntoSyllables(word: LyricWord): LyricSyllable[] {
  if (Array.isArray(word.syllables) && word.syllables.length > 0) {
    return word.syllables;
  }
  const clean = word.text;
  if (!clean) return [];
  const startMs = word.startMs;
  const endMs = Math.max(startMs + 50, word.endMs);

  // Split CJK / Kana / Hangul character clusters or Latin vowel-syllable chunks
  let chunks: string[] = [];
  if (/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(clean)) {
    chunks = Array.from(clean);
  } else {
    const latinMatches = clean.match(/[^aeiouyAEIOUY]*[aeiouyAEIOUY]+(?:[^aeiouyAEIOUY](?![aeiouyAEIOUY]))*|[^aeiouyAEIOUY]+/g);
    chunks = latinMatches && latinMatches.length > 0 ? latinMatches : [clean];
  }

  if (chunks.length <= 1) {
    return [{ text: clean, startMs, endMs }];
  }

  const totalWeight = chunks.reduce((acc, c) => acc + Math.max(1, c.length), 0);
  const span = Math.max(60, endMs - startMs);
  let cursor = startMs;

  return chunks.map((chunk, idx) => {
    const share = (Math.max(1, chunk.length) / totalWeight) * span;
    const sStart = Math.round(cursor);
    const sEnd = idx === chunks.length - 1 ? endMs : Math.round(cursor + share);
    cursor += share;
    return {
      text: chunk,
      startMs: sStart,
      endMs: Math.max(sStart + 25, sEnd),
    };
  });
}

function attachSyllablesToLines(lines: LyricLine[]): LyricLine[] {
  return lines.map((line) => ({
    ...line,
    words: line.words.map((w) => ({
      ...w,
      syllables: splitWordIntoSyllables(w),
    })),
  }));
}

function synthesizeWordsForLine(text: string, startMs: number, endMs: number): LyricWord[] {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return [];
  const totalSpan = Math.max(400, endMs - startMs);
  const totalChars = parts.reduce((acc, w) => acc + Math.max(1, w.length), 0);
  let cursor = startMs;
  return parts.map((word, idx) => {
    const share = (Math.max(1, word.length) / totalChars) * totalSpan;
    const wStart = Math.round(cursor);
    const wEnd = idx === parts.length - 1 ? Math.max(wStart + 80, endMs) : Math.round(cursor + share);
    cursor += share;
    const lyricWord: LyricWord = { text: word, startMs: wStart, endMs: wEnd, spaceAfter: idx < parts.length - 1 };
    lyricWord.syllables = splitWordIntoSyllables(lyricWord);
    return lyricWord;
  });
}

function parseLrcLibWordYaml(yaml: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const rawLines = yaml.split(/\r?\n/);
  let currentLine: LyricLine | null = null;
  let currentWord: { text?: string; startMs?: number; endMs?: number } | null = null;
  let inLines = false;
  let inWords = false;

  const flushWord = () => {
    if (currentLine && currentWord && typeof currentWord.text === 'string') {
      const rawText = currentWord.text;
      const text = rawText.trim();
      if (text) {
        currentLine.words.push({
          text,
          startMs: currentWord.startMs ?? currentLine.startMs,
          endMs: currentWord.endMs ?? -1,
          spaceAfter: /\s$/.test(rawText),
        });
      }
    }
    currentWord = null;
  };

  const flushLine = () => {
    flushWord();
    if (currentLine && currentLine.text.trim()) {
      currentLine.text = currentLine.text.trim();
      if (currentLine.words.length === 0) {
        currentLine.words = synthesizeWordsForLine(currentLine.text, currentLine.startMs, currentLine.endMs);
      } else {
        const lineEnd =
          currentLine.endMs > currentLine.startMs
            ? currentLine.endMs
            : (currentLine.words[currentLine.words.length - 1]?.startMs || currentLine.startMs) + 800;
        currentLine.endMs = lineEnd;

        for (let i = 0; i < currentLine.words.length; i++) {
          const w = currentLine.words[i];
          const next = currentLine.words[i + 1];
          const maxAllowedEnd = next && next.startMs > w.startMs ? next.startMs : lineEnd;
          if (w.endMs <= w.startMs) {
            w.endMs = Math.max(w.startMs + 60, maxAllowedEnd);
          } else if (next && w.endMs > next.startMs && next.startMs > w.startMs) {
            w.endMs = next.startMs;
          }
          if (i === currentLine.words.length - 1) {
            w.spaceAfter = false;
          }
          w.syllables = splitWordIntoSyllables(w);
        }
      }
      lines.push(currentLine);
    }
    currentLine = null;
    inWords = false;
  };

  for (const raw of rawLines) {
    const line = raw;
    if (!inLines) {
      if (line.trim() === 'lines:') inLines = true;
      continue;
    }
    if (/^- text:\s*(.*)$/.test(line)) {
      flushLine();
      const match = line.match(/^- text:\s*(.*)$/);
      currentLine = {
        text: unquoteYamlString(match?.[1] || ''),
        startMs: 0,
        endMs: 0,
        words: [],
      };
      inWords = false;
      continue;
    }
    if (!currentLine) continue;

    if (!inWords) {
      const sm = line.match(/^\s{2}start_ms:\s*(\d+)/);
      if (sm) { currentLine.startMs = Number(sm[1]); continue; }
      const em = line.match(/^\s{2}end_ms:\s*(\d+)/);
      if (em) { currentLine.endMs = Number(em[1]); continue; }
      if (/^\s{2}words:\s*$/.test(line)) { inWords = true; continue; }
    } else {
      const wm = line.match(/^\s{2}- text:\s*(.*)$/);
      if (wm) {
        flushWord();
        currentWord = { text: unquoteYamlString(wm[1]) };
        continue;
      }
      if (currentWord) {
        const wsm = line.match(/^\s{4}start_ms:\s*(\d+)/);
        if (wsm) { currentWord.startMs = Number(wsm[1]); continue; }
        const wem = line.match(/^\s{4}end_ms:\s*(\d+)/);
        if (wem) { currentWord.endMs = Number(wem[1]); continue; }
      }
    }
  }
  flushLine();
  lines.sort((a, b) => a.startMs - b.startMs);
  return lines;
}

function parseTimestampMs(mins: string, secs: string, frac?: string): number {
  const m = Number(mins);
  const s = Number(secs);
  const f = frac || '0';
  const ms = f.length === 3 ? Number(f) : f.length === 2 ? Number(f) * 10 : Number(f) * 100;
  return m * 60_000 + s * 1000 + ms;
}

function parseEnhancedWords(rawBody: string, lineStartMs: number, lineEndMs: number): LyricWord[] | null {
  const tokenRegex = /<(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?>([^<]*)/g;
  const matches = [...rawBody.matchAll(tokenRegex)];
  if (matches.length === 0) return null;

  const rawWords: Array<{ text: string; startMs: number; spaceAfter: boolean }> = [];
  for (const m of matches) {
    const startMs = parseTimestampMs(m[1], m[2], m[3]);
    const text = (m[4] || '').trim();
    if (!text) continue;
    rawWords.push({
      text,
      startMs,
      spaceAfter: /\s$/.test(m[4] || '') || true,
    });
  }
  if (rawWords.length === 0) return null;

  const effLineEnd = Math.max(lineEndMs, (rawWords[rawWords.length - 1]?.startMs || lineStartMs) + 400);
  return rawWords.map((w, idx) => {
    const next = rawWords[idx + 1];
    const endMs = next ? Math.max(w.startMs + 50, next.startMs) : effLineEnd;
    const lw: LyricWord = {
      text: w.text,
      startMs: w.startMs,
      endMs,
      spaceAfter: idx < rawWords.length - 1 ? w.spaceAfter : false,
    };
    lw.syllables = splitWordIntoSyllables(lw);
    return lw;
  });
}

function parseStandardLrc(lrc: string, durationSec?: number): { lines: LyricLine[]; hasEnhancedWords: boolean } {
  const entries: Array<{ startMs: number; rawBody: string; text: string }> = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const tags = [...rawLine.matchAll(/\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
    if (tags.length === 0) continue;
    const rawBody = rawLine.replace(/\[[^\]]+\]/g, '').trim();
    const text = rawBody.replace(/<\d{1,3}:\d{2}(?:\.\d{1,3})?>/g, '').trim();
    if (!text) continue;
    for (const tag of tags) {
      entries.push({ startMs: parseTimestampMs(tag[1], tag[2], tag[3]), rawBody, text });
    }
  }
  entries.sort((a, b) => a.startMs - b.startMs);

  let hasEnhancedWords = false;
  const fallbackEndMs = durationSec && durationSec > 0 ? durationSec * 1000 : (entries[entries.length - 1]?.startMs || 0) + 5000;
  const lines = entries.map((entry, idx) => {
    const nextStart = entries[idx + 1]?.startMs;
    const endMs = nextStart ? Math.max(entry.startMs + 350, nextStart - 60) : Math.max(entry.startMs + 2500, fallbackEndMs);
    const enhanced = parseEnhancedWords(entry.rawBody, entry.startMs, endMs);
    if (enhanced && enhanced.length > 0) {
      hasEnhancedWords = true;
    }
    return {
      text: entry.text,
      startMs: entry.startMs,
      endMs,
      words: enhanced && enhanced.length > 0 ? enhanced : synthesizeWordsForLine(entry.text, entry.startMs, endMs),
    };
  });
  return { lines, hasEnhancedWords };
}

function hasLrcTimestampTags(raw?: unknown): raw is string {
  return typeof raw === 'string' && /\[\d{1,3}:\d{2}(?:\.\d{1,3})?\]/.test(raw);
}

function shiftLyricLinesByOffset(lines: LyricLine[], offsetMs: number): LyricLine[] {
  if (!offsetMs || !Number.isFinite(offsetMs)) return lines;
  return lines.map((line) => ({
    ...line,
    startMs: Math.max(0, line.startMs + offsetMs),
    endMs: Math.max(0, line.endMs + offsetMs),
    words: line.words.map((w) => ({
      ...w,
      startMs: Math.max(0, w.startMs + offsetMs),
      endMs: Math.max(0, w.endMs + offsetMs),
      syllables: w.syllables?.map((s) => ({
        ...s,
        startMs: Math.max(0, s.startMs + offsetMs),
        endMs: Math.max(0, s.endMs + offsetMs),
      })),
    })),
  }));
}

function mapLrcRecordToResponse(record: any, source: string, fallbackDuration?: number): LyricsResponse | null {
  if (!record) return null;
  const matchedDur = Number(record.duration || fallbackDuration || 0) || undefined;
  if (record.instrumental) {
    return {
      ok: true,
      found: true,
      syncType: 'plain',
      trackName: record.trackName,
      artistName: record.artistName,
      albumName: record.albumName,
      source,
      instrumental: true,
      matchedDuration: matchedDur,
      lines: [],
      plainLyrics: 'Instrumental track',
    };
  }
  if (record.hasWordSync && typeof record.lyricsfile === 'string' && record.lyricsfile.includes('words:')) {
    const lines = attachSyllablesToLines(parseLrcLibWordYaml(record.lyricsfile));
    if (lines.length > 0) {
      return {
        ok: true,
        found: true,
        syncType: 'word',
        trackName: record.trackName,
        artistName: record.artistName,
        albumName: record.albumName,
        source: `${source} (Word Sync)`,
        matchedDuration: matchedDur,
        lines,
        plainLyrics: record.plainLyrics || lines.map((l) => l.text).join('\n'),
      };
    }
  }
  if (hasLrcTimestampTags(record.syncedLyrics)) {
    const { lines, hasEnhancedWords } = parseStandardLrc(record.syncedLyrics, record.duration || fallbackDuration);
    if (lines.length > 0) {
      return {
        ok: true,
        found: true,
        syncType: hasEnhancedWords ? 'word' : 'line',
        trackName: record.trackName,
        artistName: record.artistName,
        albumName: record.albumName,
        source: `${source} (${hasEnhancedWords ? 'Enhanced Word Sync' : 'Line Sync'})`,
        matchedDuration: matchedDur,
        lines,
        plainLyrics: record.plainLyrics || lines.map((l) => l.text).join('\n'),
      };
    }
  }
  if (typeof record.plainLyrics === 'string' && record.plainLyrics.trim()) {
    return {
      ok: true,
      found: true,
      syncType: 'plain',
      trackName: record.trackName,
      artistName: record.artistName,
      albumName: record.albumName,
      source,
      matchedDuration: matchedDur,
      lines: [],
      plainLyrics: record.plainLyrics,
    };
  }
  return null;
}

function normalizeLyricaTimestampMs(val: any, fallbackMs = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallbackMs;
  // Lyrica API returns seconds as float (e.g. 12.34) or milliseconds if > 10000 in some forks; detect cleanly
  return n > 1000 && !String(val).includes('.') ? Math.round(n) : Math.round(n * 1000);
}

async function fetchFromLyricaApi(params: {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
}): Promise<LyricsResponse | null> {
  const baseUrl = String(process.env.LYRICA_API_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) return null;

  try {
    const qs = new URLSearchParams({
      title: params.title,
      artist: params.artist,
    });
    if (params.album) qs.set('album', params.album);
    if (params.duration && params.duration > 0) qs.set('duration', String(Math.round(params.duration)));

    const resp = await fetch(`${baseUrl}/lyrics?${qs}`, {
      headers: { 'User-Agent': 'FrostHubMusic/1.0' },
      signal: AbortSignal.timeout(5500),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as any;
    if (!data || !Array.isArray(data.lyrics) || data.lyrics.length === 0) {
      if (typeof data?.plain === 'string' && data.plain.trim()) {
        return {
          ok: true,
          found: true,
          syncType: 'plain',
          trackName: data.title || params.title,
          artistName: data.artist || params.artist,
          source: 'Lyrica API',
          language: data.language,
          lines: [],
          plainLyrics: data.plain.trim(),
        };
      }
      return null;
    }

    const lines: LyricLine[] = [];
    let hasSyllables = false;
    let hasRomanization = false;
    let hasTranslation = false;

    for (let i = 0; i < data.lyrics.length; i++) {
      const item = data.lyrics[i];
      const text = String(item?.text || '').trim();
      if (!text) continue;
      const startMs = normalizeLyricaTimestampMs(item.startTime ?? item.start_ms, i * 3000);
      const nextItem = data.lyrics[i + 1];
      const nextStart = nextItem ? normalizeLyricaTimestampMs(nextItem.startTime ?? nextItem.start_ms, startMs + 3000) : startMs + 3500;
      const endMs = Math.max(startMs + 250, normalizeLyricaTimestampMs(item.endTime ?? item.end_ms, nextStart));

      let words: LyricWord[] = [];
      if (Array.isArray(item.syllables) && item.syllables.length > 0) {
        hasSyllables = true;
        const sylls: LyricSyllable[] = item.syllables
          .map((s: any, sIdx: number) => {
            const sText = String(s?.text || '');
            const sStart = normalizeLyricaTimestampMs(s?.startTime ?? s?.start_ms, startMs + sIdx * 120);
            const sEnd = Math.max(sStart + 30, normalizeLyricaTimestampMs(s?.endTime ?? s?.end_ms, sStart + 180));
            return {
              text: sText,
              romanized: s?.romanized ? String(s.romanized) : undefined,
              startMs: sStart,
              endMs: sEnd,
            };
          })
          .filter((s: LyricSyllable) => s.text.length > 0);

        if (sylls.length > 0) {
          // Group syllables into display words preserving whitespace boundaries
          let buf: LyricSyllable[] = [];
          const flushBuf = (spaceAfter: boolean) => {
            if (buf.length === 0) return;
            words.push({
              text: buf.map((b) => b.text).join('').trim(),
              startMs: buf[0].startMs,
              endMs: buf[buf.length - 1].endMs,
              spaceAfter,
              syllables: buf.map((b) => ({ ...b, text: b.text.trim() })).filter((b) => b.text.length > 0),
            });
            buf = [];
          };
          for (let k = 0; k < sylls.length; k++) {
            const cur = sylls[k];
            const hasTrailingSpace = /\s$/.test(cur.text);
            const hasLeadingSpace = /^\s/.test(cur.text);
            if (hasLeadingSpace && buf.length > 0) flushBuf(true);
            buf.push(cur);
            if (hasTrailingSpace) flushBuf(true);
          }
          flushBuf(false);
        }
      } else if (Array.isArray(item.words) && item.words.length > 0) {
        words = item.words
          .map((w: any, wIdx: number) => {
            const wText = String(w?.text || '').trim();
            if (!wText) return null;
            const wStart = normalizeLyricaTimestampMs(w?.startTime ?? w?.start_ms, startMs + wIdx * 150);
            const wEnd = Math.max(wStart + 50, normalizeLyricaTimestampMs(w?.endTime ?? w?.end_ms, wStart + 250));
            const lw: LyricWord = {
              text: wText,
              startMs: wStart,
              endMs: wEnd,
              spaceAfter: wIdx < item.words.length - 1,
            };
            lw.syllables = splitWordIntoSyllables(lw);
            return lw;
          })
          .filter(Boolean) as LyricWord[];
      }

      if (words.length === 0) {
        words = synthesizeWordsForLine(text, startMs, endMs);
      }

      const romanization = item?.romanization ? String(item.romanization).trim() : undefined;
      const translation = item?.translation ? String(item.translation).trim() : undefined;
      if (romanization) hasRomanization = true;
      if (translation) hasTranslation = true;

      lines.push({
        text,
        startMs,
        endMs,
        words,
        romanization,
        translation,
      });
    }

    if (lines.length === 0) return null;
    const rawType = String(data.synced_type || data.syncType || '').toLowerCase();
    const syncType: LyricsResponse['syncType'] =
      hasSyllables || rawType === 'syllable'
        ? 'syllable'
        : rawType === 'word'
          ? 'word'
          : 'line';

    return {
      ok: true,
      found: true,
      syncType,
      trackName: data.title || params.title,
      artistName: data.artist || params.artist,
      albumName: data.album || params.album,
      source: data.source ? `Lyrica (${data.source})` : 'Lyrica API',
      language: data.language,
      hasRomanization,
      hasTranslation,
      lines,
      plainLyrics: lines.map((l) => l.text).join('\n'),
    };
  } catch {
    return null;
  }
}

const NON_LATIN_REGEX = /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u0370-\u03ff]/;

async function enrichLyricsWithTranslationAndRomanization(
  resp: LyricsResponse,
  opts: { wantTranslation: boolean; wantRomanization: boolean }
): Promise<LyricsResponse> {
  if (!resp.found || resp.instrumental) return resp;

  const sampleText =
    resp.lines.length > 0
      ? resp.lines.slice(0, 10).map((l) => l.text).join('\n')
      : (resp.plainLyrics || '').split('\n').slice(0, 10).join('\n');
  const hasNonLatin = NON_LATIN_REGEX.test(sampleText);

  const needTranslation = opts.wantTranslation && !resp.hasTranslation;
  const needRomanization = (opts.wantRomanization || hasNonLatin) && !resp.hasRomanization && hasNonLatin;

  if (!needTranslation && !needRomanization) return resp;

  const translateLinesBatch = async (texts: string[]) => {
    const joined = texts.join('\n');
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&dt=rm&q=${encodeURIComponent(joined)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!r.ok) return null;
    const json = (await r.json()) as any;
    const segments = Array.isArray(json?.[0]) ? (json[0] as any[]) : [];
    const detectedLang = typeof json?.[2] === 'string' ? json[2] : undefined;

    let fullTrans = '';
    let fullRom = '';
    for (const seg of segments) {
      if (typeof seg?.[0] === 'string') fullTrans += seg[0];
      if (typeof seg?.[3] === 'string') fullRom += (fullRom && !fullRom.endsWith('\n') && !seg[3].startsWith('\n') ? ' ' : '') + seg[3];
    }
    return {
      detectedLang,
      translations: fullTrans ? fullTrans.split('\n') : [],
      romanizations: fullRom ? fullRom.split('\n') : [],
    };
  };

  if (resp.lines.length > 0) {
    try {
      const batchSize = 28;
      let detectedLang = resp.language;
      const updatedLines = [...resp.lines];

      const tasks: Promise<void>[] = [];
      for (let start = 0; start < updatedLines.length; start += batchSize) {
        const end = Math.min(updatedLines.length, start + batchSize);
        const slice = updatedLines.slice(start, end).map((l) => l.text.replace(/\n/g, ' '));
        tasks.push(
          translateLinesBatch(slice).then((res) => {
            if (!res) return;
            if (res.detectedLang && !detectedLang) detectedLang = res.detectedLang;
            for (let offset = 0; offset < slice.length; offset++) {
              const targetIdx = start + offset;
              const tr = res.translations[offset]?.trim();
              const rm = res.romanizations[offset]?.trim();
              updatedLines[targetIdx] = {
                ...updatedLines[targetIdx],
                translation:
                  opts.wantTranslation && tr && tr.toLowerCase() !== updatedLines[targetIdx].text.toLowerCase()
                    ? tr
                    : updatedLines[targetIdx].translation,
                romanization:
                  (opts.wantRomanization || hasNonLatin) && rm && rm.toLowerCase() !== updatedLines[targetIdx].text.toLowerCase()
                    ? rm
                    : updatedLines[targetIdx].romanization,
              };
            }
          }).catch(() => {})
        );
      }
      await Promise.all(tasks);

      const hasRom = updatedLines.some((l) => Boolean(l.romanization));
      const hasTr = updatedLines.some((l) => Boolean(l.translation));
      return {
        ...resp,
        language: detectedLang,
        hasRomanization: resp.hasRomanization || hasRom,
        hasTranslation: resp.hasTranslation || hasTr,
        lines: updatedLines,
      };
    } catch {
      return resp;
    }
  }

  // Plain lyrics fallback enrichment
  if (resp.plainLyrics) {
    try {
      const plainLines = resp.plainLyrics.split(/\r?\n/).slice(0, 60);
      const res = await translateLinesBatch(plainLines);
      if (res) {
        const mappedLines: LyricLine[] = plainLines.map((txt, idx) => ({
          text: txt,
          startMs: 0,
          endMs: 0,
          words: [],
          translation: opts.wantTranslation ? res.translations[idx]?.trim() : undefined,
          romanization: opts.wantRomanization || hasNonLatin ? res.romanizations[idx]?.trim() : undefined,
        }));
        return {
          ...resp,
          language: res.detectedLang || resp.language,
          hasRomanization: mappedLines.some((l) => Boolean(l.romanization)),
          hasTranslation: mappedLines.some((l) => Boolean(l.translation)),
          lines: mappedLines,
        };
      }
    } catch {}
  }

  return resp;
}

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
  const firstArtist = params.artist.split(/[,&]|feat\.|ft\./i)[0].trim();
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

  const applyDurationOffset = (base: LyricsResponse): LyricsResponse => {
    if (base.syncType === 'plain' || base.syncType === 'none' || base.lines.length === 0) {
      return base;
    }
    const lrcDur = Number(base.matchedDuration || catalogDuration || 0);
    if (actualAudioDuration && actualAudioDuration > 20 && lrcDur > 20) {
      const diffSec = actualAudioDuration - lrcDur;
      if (Math.abs(diffSec) >= 1.5 && Math.abs(diffSec) <= 45) {
        const offsetMs = Math.round(diffSec * 1000);
        return {
          ...base,
          offsetMs,
          lines: shiftLyricLinesByOffset(base.lines, offsetMs),
        };
      }
    }
    return { ...base, offsetMs: 0 };
  };

  const finalize = async (base: LyricsResponse): Promise<LyricsResponse> => {
    const offsetAdjusted = applyDurationOffset(base);
    const enriched = await enrichLyricsWithTranslationAndRomanization(offsetAdjusted, {
      wantTranslation,
      wantRomanization,
    });
    lyricsCache.set(key, enriched);
    return enriched;
  };

  // 1. Query LRCLIB using the actual played audio duration first (falling back to catalog duration)
  const tryGetLrcLib = async (artistName: string, trackName: string, dur?: number) => {
    const qs = new URLSearchParams({ artist_name: artistName, track_name: trackName });
    if (params.album) qs.set('album_name', params.album);
    if (dur && dur > 0) qs.set('duration', String(Math.round(dur)));
    const resp = await fetch(`https://lrclib.net/api/get?${qs}`, {
      headers: { 'User-Agent': 'FrostHubMusic/1.0' },
      signal: AbortSignal.timeout(5500),
    });
    if (!resp.ok) return null;
    return await resp.json();
  };

  const [lyricaResp, lrcRecordPrimary] = await Promise.all([
    fetchFromLyricaApi({
      title: cleanTitle,
      artist: firstArtist,
      album: params.album,
      duration: actualAudioDuration || catalogDuration,
    }),
    tryGetLrcLib(params.artist, params.title, actualAudioDuration).catch(() => null),
  ]);

  let lrcRecord = lrcRecordPrimary;
  if ((!lrcRecord || (!hasLrcTimestampTags(lrcRecord.syncedLyrics) && !lrcRecord.hasWordSync)) && (cleanTitle !== params.title || firstArtist !== params.artist)) {
    const cleanRec = await tryGetLrcLib(firstArtist, cleanTitle, actualAudioDuration).catch(() => null);
    if (cleanRec && (hasLrcTimestampTags(cleanRec.syncedLyrics) || cleanRec.hasWordSync || !lrcRecord)) {
      lrcRecord = cleanRec;
    }
  }
  if (
    (!lrcRecord || (!hasLrcTimestampTags(lrcRecord.syncedLyrics) && !lrcRecord.hasWordSync)) &&
    catalogDuration &&
    actualAudioDuration &&
    Math.abs(catalogDuration - actualAudioDuration) >= 2
  ) {
    const catRec = await tryGetLrcLib(firstArtist, cleanTitle, catalogDuration).catch(() => null);
    if (catRec && (hasLrcTimestampTags(catRec.syncedLyrics) || catRec.hasWordSync || !lrcRecord)) {
      lrcRecord = catRec;
    }
  }
  const lrcMapped = mapLrcRecordToResponse(lrcRecord, 'LRCLIB', catalogDuration || actualAudioDuration);

  // Prefer Lyrica when it returns native syllable sync, otherwise use LRCLIB line/word precision
  if (lyricaResp && lyricaResp.syncType === 'syllable') {
    return finalize({ ...lyricaResp, matchedDuration: catalogDuration || actualAudioDuration });
  }
  if (lrcMapped && (lrcMapped.syncType === 'word' || lrcMapped.syncType === 'line')) {
    return finalize(lrcMapped);
  }
  if (lyricaResp && (lyricaResp.syncType === 'word' || lyricaResp.syncType === 'line')) {
    return finalize({ ...lyricaResp, matchedDuration: catalogDuration || actualAudioDuration });
  }

  // 2. Search LRCLIB open database — strictly prioritize syncedLyrics over plainLyrics
  try {
    const sResp = await fetch(
      `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(firstArtist)}`,
      { headers: { 'User-Agent': 'FrostHubMusic/1.0' }, signal: AbortSignal.timeout(6000) }
    );
    if (sResp.ok) {
      const list = (await sResp.json()) as any[];
      if (Array.isArray(list) && list.length > 0) {
        const targetDur = actualAudioDuration || catalogDuration;
        const sorted = [...list].sort((a, b) => {
          const score = (r: any) =>
            (r.hasWordSync && typeof r.lyricsfile === 'string'
              ? 400
              : hasLrcTimestampTags(r.syncedLyrics)
                ? 250
                : r.plainLyrics
                  ? 40
                  : 0) -
            (targetDur && r.duration ? Math.min(45, Math.abs(Number(r.duration) - targetDur)) : 0);
          return score(b) - score(a);
        });
        const best = mapLrcRecordToResponse(sorted[0], 'LRCLIB', targetDur);
        if (best && (best.syncType === 'word' || best.syncType === 'line' || !lrcMapped)) {
          return finalize(best);
        }
      }
    }
  } catch {}

  if (lrcMapped) return finalize(lrcMapped);
  if (lyricaResp) return finalize(lyricaResp);

  // 3. Fallback: Lyrics.ovh plain lyrics
  try {
    const ovhResp = await fetch(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(firstArtist)}/${encodeURIComponent(cleanTitle)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (ovhResp.ok) {
      const ovh = (await ovhResp.json()) as { lyrics?: string };
      if (ovh?.lyrics?.trim()) {
        const out: LyricsResponse = {
          ok: true,
          found: true,
          syncType: 'plain',
          trackName: cleanTitle,
          artistName: firstArtist,
          source: 'Lyrics.ovh',
          lines: [],
          plainLyrics: ovh.lyrics.trim(),
        };
        return finalize(out);
      }
    }
  } catch {}

  const empty: LyricsResponse = { ok: true, found: false, syncType: 'none', lines: [] };
  lyricsCache.set(key, empty, 5 * 60_000);
  return empty;
}

// ---------- Browse Helpers ----------

async function buildBrowsePayload() {
  const cached = metaCache.get('browse:home');
  if (cached) return cached;

  const albumsPromise = tidalApi<any>('/featured/new/albums', { limit: 20 })
    .then((d) => uniqueAlbums(((d?.items || []) as any[]).map(mapTidalAlbum)))
    .catch(() => [] as ClientAlbum[]);

  const playlistEntries = await Promise.all(
    Object.entries(BROWSE_PLAYLISTS).map(async ([key, meta]) => {
      try {
        const data = await tidalApi<any>(`/playlists/${meta.uuid}/tracks`, { limit: 24 });
        const tracks = ((data?.items || []) as any[]).map(mapTidalTrack);
        return { key, title: meta.title, tracks };
      } catch {
        return { key, title: meta.title, tracks: [] as ClientTrack[] };
      }
    })
  );

  // If any shelf fails on Tidal, fill from YouTube Music (the only fallback source in x8rr/music)
  const populatedShelves = await Promise.all(
    playlistEntries.map(async (shelf) => {
      if (shelf.tracks.length > 0) return shelf;
      const ytm = await ytmSearchTracks(`${shelf.title} hits`, 16, true).catch(() => []);
      return { ...shelf, tracks: ytm };
    })
  );

  const payload = {
    shelves: populatedShelves.filter((s) => s.tracks.length > 0),
    albums: await albumsPromise,
  };
  if (payload.shelves.length > 0) {
    metaCache.set('browse:home', payload, 20 * 60_000);
  }
  return payload;
}

// ---------- Express Router Mount ----------

export function initX8rrMusicEngine(app: express.Express): void {
  app.use('/api/music', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type, Accept');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
  });

  app.get('/api/music/source', (_req, res) => {
    res.json({
      sources: ['tidal', 'ytm'],
      primaryAudio: 'ytm',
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

  // Unified search strictly using x8rr/music sources (Tidal catalog + YouTube Music)
  app.get('/api/music/search', async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 200);
    if (!q) return res.json({ tracks: [], albums: [], artists: [] });

    const sourceParam = String(req.query.source || 'all').toLowerCase();
    const limit = Math.min(35, Math.max(5, Number(req.query.limit) || 24));

    const cacheKey = `${sourceParam}::${limit}::${q.toLowerCase()}`;
    const cached = searchCache.get(cacheKey);
    if (cached) return res.json(cached);

    try {
      const wantTidal = sourceParam !== 'ytm';
      const wantYtm = sourceParam !== 'tidal';

      const [tidalRes, ytmRes] = await Promise.allSettled([
        wantTidal
          ? tidalApi<any>('/search', { query: q, limit, types: 'TRACKS,ALBUMS,ARTISTS' })
          : Promise.resolve(null),
        wantYtm ? ytmSearchTracks(q, Math.min(20, limit), true) : Promise.resolve([]),
      ]);

      const tidalData = tidalRes.status === 'fulfilled' ? tidalRes.value : null;
      const tidalTracks: ClientTrack[] = (tidalData?.tracks?.items || []).map(mapTidalTrack);
      const albums: ClientAlbum[] = uniqueAlbums((tidalData?.albums?.items || []).map(mapTidalAlbum));
      const artists: ClientArtist[] = (tidalData?.artists?.items || []).map(mapTidalArtist);
      const ytmTracks: ClientTrack[] = ytmRes.status === 'fulfilled' ? ytmRes.value : [];

      let tracks: ClientTrack[] = [];
      if (sourceParam === 'tidal') {
        tracks = tidalTracks;
      } else if (sourceParam === 'ytm') {
        tracks = ytmTracks;
      } else {
        const seen = new Set<string>();
        const pushUnique = (list: ClientTrack[]) => {
          for (const tr of list) {
            const key = `${normalizeMatchText(tr.artist.split(',')[0] || '')}::${normalizeMatchText(tr.title)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            tracks.push(tr);
          }
        };
        pushUnique(tidalTracks);
        pushUnique(ytmTracks);
      }

      const result = { tracks, albums, artists };
      searchCache.set(cacheKey, result);
      res.json(result);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Search failed', tracks: [], albums: [], artists: [] });
    }
  });

  app.get('/api/music/album/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Invalid album id' });
    const cacheKey = `album:${id}`;
    const cached = metaCache.get(cacheKey);
    if (cached) return res.json(cached);

    try {
      const [albumRaw, tracksRaw] = await Promise.all([
        tidalApi<any>(`/albums/${id}`),
        tidalApi<any>(`/albums/${id}/tracks`, { limit: 100 }),
      ]);
      const album = mapTidalAlbum(albumRaw);
      const tracks = ((tracksRaw?.items || []) as any[]).map((t) => ({
        ...mapTidalTrack(t),
        album: { id: album.id, title: album.title, cover: album.cover },
      }));
      const payload = { album, tracks };
      metaCache.set(cacheKey, payload);
      res.json(payload);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Album unavailable' });
    }
  });

  app.get('/api/music/album/:id/similar', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^\d+$/.test(id)) return res.json({ albums: [] });
    const cacheKey = `album-sim:${id}`;
    const cached = metaCache.get(cacheKey);
    if (cached) return res.json(cached);
    try {
      const data = await tidalApi<any>(`/albums/${id}/similar`, { limit: 12 });
      const payload = { albums: uniqueAlbums(((data?.items || []) as any[]).map(mapTidalAlbum)) };
      metaCache.set(cacheKey, payload);
      res.json(payload);
    } catch {
      res.json({ albums: [] });
    }
  });

  app.get('/api/music/artist/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Invalid artist id' });
    const cacheKey = `artist:${id}`;
    const cached = metaCache.get(cacheKey);
    if (cached) return res.json(cached);

    try {
      const [artistRaw, topTracksRaw, albumsRaw, epsRaw] = await Promise.all([
        tidalApi<any>(`/artists/${id}`),
        tidalApi<any>(`/artists/${id}/toptracks`, { limit: 20 }),
        tidalApi<any>(`/artists/${id}/albums`, { limit: 30, filter: 'ALBUMS' }),
        tidalApi<any>(`/artists/${id}/albums`, { limit: 30, filter: 'EPSANDSINGLES' }).catch(() => ({ items: [] })),
      ]);
      const payload = {
        artist: mapTidalArtist(artistRaw),
        topTracks: ((topTracksRaw?.items || []) as any[]).map(mapTidalTrack),
        albums: uniqueAlbums(((albumsRaw?.items || []) as any[]).map(mapTidalAlbum)),
        epsAndSingles: uniqueAlbums(((epsRaw?.items || []) as any[]).map(mapTidalAlbum)),
      };
      metaCache.set(cacheKey, payload);
      res.json(payload);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Artist unavailable' });
    }
  });

  app.get('/api/music/artist/:id/similar', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^\d+$/.test(id)) return res.json({ artists: [] });
    const cacheKey = `artist-sim:${id}`;
    const cached = metaCache.get(cacheKey);
    if (cached) return res.json(cached);
    try {
      const data = await tidalApi<any>(`/artists/${id}/similar`, { limit: 12 });
      const payload = { artists: ((data?.items || []) as any[]).map(mapTidalArtist) };
      metaCache.set(cacheKey, payload);
      res.json(payload);
    } catch {
      res.json({ artists: [] });
    }
  });

  app.get('/api/music/lookup/album', async (req, res) => {
    const artist = String(req.query.artist || '').trim().slice(0, 120);
    const title = String(req.query.title || '').trim().slice(0, 120);
    if (!title) return res.status(400).json({ error: 'Missing title' });
    try {
      const data = await tidalApi<any>('/search', { query: `${artist} ${title}`.trim(), limit: 5, types: 'ALBUMS' });
      const id = data?.albums?.items?.[0]?.id;
      if (!id) return res.status(404).json({ error: 'Album not found' });
      res.json({ id: Number(id) });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Lookup failed' });
    }
  });

  app.get('/api/music/lookup/artist', async (req, res) => {
    const name = String(req.query.name || '').trim().slice(0, 120);
    if (!name) return res.status(400).json({ error: 'Missing name' });
    try {
      const data = await tidalApi<any>('/search', { query: name, limit: 5, types: 'ARTISTS' });
      const id = data?.artists?.items?.[0]?.id;
      if (!id) return res.status(404).json({ error: 'Artist not found' });
      res.json({ id: Number(id) });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Lookup failed' });
    }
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

  // Resolve any Tidal or YTM track via x8rr/music (HiFi mirrors -> YouTube Music universal catalog)
  app.get('/api/music/resolve', async (req, res) => {
    const id = String(req.query.id || '').trim().slice(0, 120);
    const tidalId = req.query.tidalId ? Number(req.query.tidalId) : undefined;
    const ytmId = req.query.ytmId ? String(req.query.ytmId).trim().slice(0, 30) : undefined;
    const title = String(req.query.title || '').trim().slice(0, 200);
    const artist = String(req.query.artist || '').trim().slice(0, 200);
    const duration = req.query.duration ? Number(req.query.duration) : undefined;

    if (!title && !tidalId && !ytmId) {
      return res.status(400).json({ ok: false, error: 'Missing track metadata' });
    }

    try {
      const resolved = await resolvePlayableAudio({ id, tidalId, ytmId, title, artist, duration });
      if (!resolved) {
        return res.status(404).json({ ok: false, error: 'Track could not be matched on YouTube Music' });
      }
      return res.json({ ok: true, ...resolved });
    } catch (err: any) {
      return res.status(502).json({ ok: false, error: err?.message || 'Failed to resolve track stream' });
    }
  });

  // Non-YouTube audio fallback resolver (Tidal HiFi mirrors, SoundCloud progressive/HLS, Audius)
  app.get('/api/music/fallback', async (req, res) => {
    const tidalId = req.query.tidalId ? Number(req.query.tidalId) : undefined;
    const title = String(req.query.title || '').trim().slice(0, 200);
    const artist = String(req.query.artist || '').trim().slice(0, 200);
    const duration = req.query.duration ? Number(req.query.duration) : undefined;

    if (!title && !tidalId) {
      return res.status(400).json({ ok: false, error: 'Missing track metadata' });
    }

    try {
      const fb = await resolveNonYoutubeFallbackAudio({
        tidalId,
        title: cleanTrackTitleForSearch(title) || title,
        artist,
        duration,
        hifiBases: getHifiBases(),
      });
      if (!fb) {
        return res.status(404).json({ ok: false, error: 'No fallback stream found' });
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
    if (!targetUrl && (req.query.title || req.query.tidalId || req.query.ytmId)) {
      const resolved = await resolvePlayableAudio({
        id: String(req.query.id || ''),
        tidalId: req.query.tidalId ? Number(req.query.tidalId) : undefined,
        ytmId: req.query.ytmId ? String(req.query.ytmId) : undefined,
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
      const headers: Record<string, string> = { 'User-Agent': UA, Accept: '*/*' };
      if (typeof req.headers.range === 'string') {
        headers['Range'] = req.headers.range;
      }
      const abortCtrl = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) abortCtrl.abort();
      });

      const upstream = await fetch(parsed.href, {
        headers,
        redirect: 'follow',
        signal: abortCtrl.signal,
      });

      if (!upstream.ok && upstream.status !== 206) {
        return res.status(upstream.status).send(`Upstream HTTP ${upstream.status}`);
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
          res.status(200);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
          return res.send(rewritten);
        }
        res.status(200);
        res.setHeader('Content-Type', ct);
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        return res.send(rawText);
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', ct);
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const cl = upstream.headers.get('content-length');
      if (cl) res.setHeader('Content-Length', cl);
      const cr = upstream.headers.get('content-range');
      if (cr) res.setHeader('Content-Range', cr);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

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

  // Real-time word/line/syllable-synced lyrics endpoint (Lyrica API + LRCLIB)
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

  console.log('🎵 x8rr Music Engine (Tidal + YouTube Music + LRCLIB + Lyrica) mounted at /api/music/*');
}
