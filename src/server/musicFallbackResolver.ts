// Runtime-agnostic (Node 20+ & Cloudflare Workers) multi-provider audio & metadata resolver.
// Verifies CDN URLs before returning them so 404/bot-check streams are never handed to the player.

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface SoundCloudSearchTrack {
  scId: string;
  id: string;
  title: string;
  artist: string;
  uploader?: string;
  duration: number;
  cover: string | null;
  permalinkUrl?: string;
  playbackCount?: number;
}

export interface CatalogFallbackTrack {
  id: string;
  title: string;
  artist: string;
  artists: Array<{ name: string }>;
  album?: { title: string; cover?: string | null };
  duration: number;
  explicit: boolean;
  cover: string | null;
  source: 'ytm' | 'soundcloud';
}

export interface DirectAudioCandidate {
  url: string;
  contentType: string;
  source: 'soundcloud' | 'direct';
  isHls: boolean;
  bitrate: string;
  matchedDuration?: number;
  score: number;
}

export function isBogusArtistName(raw?: string | null): boolean {
  const s = String(raw || '').trim();
  if (!s) return true;
  const low = s.toLowerCase();
  if (
    low === 'unknown' ||
    low === 'unknown artist' ||
    low === 'various artists' ||
    low === 'artist' ||
    low === 'soundcloud artist' ||
    low === 'youtube' ||
    low === 'song' ||
    low === 'video' ||
    low === 'single' ||
    low === 'ep'
  ) {
    return true;
  }
  if (/^\d+(?:[.,]\d+)?\s*[kmb]?\s*views?$/i.test(s)) return true;
  if (/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}$/i.test(s)) {
    return true;
  }
  if (/^\d+\s+(?:second|minute|hour|day|week|month|year)s?\s+ago$/i.test(s)) return true;
  if (/^\d{4}$/.test(s)) return true;
  if (/^\d+:\d{2}(?::\d{2})?$/.test(s)) return true;
  return false;
}

function normText(s: string): string {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .toLowerCase()
    .replace(/\([^)]*(feat|ft|featuring|with|remaster|deluxe|explicit|clean|version|edit|bonus|official|audio|video|lyric|original|dirty|album|single|radio|studio|uncensored|unreleased|hq|hd|full|track)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreAudioCandidate(
  cTitle: string,
  cArtist: string,
  cDurSec: number,
  wTitle: string,
  wArtist: string,
  wDurSec?: number
): number {
  const ct = normText(cTitle);
  const wt = normText(wTitle);
  const caClean = isBogusArtistName(cArtist) ? '' : cArtist;
  const waClean = isBogusArtistName(wArtist) ? '' : wArtist;
  const ca = normText(caClean);
  const wa = normText(waClean);
  if (!ct || !wt) return 0;

  // Handle common "Artist - Track Title" formatting on SoundCloud / YouTube uploads
  let ctStripped = ct;
  if (wa && ct.startsWith(`${wa} `)) {
    ctStripped = ct.slice(wa.length).trim();
  }

  let titleScore = 0;
  if (ct === wt || ctStripped === wt) titleScore = 60;
  else if (ctStripped.includes(wt) || wt.includes(ctStripped) || ct.includes(wt) || wt.includes(ct)) titleScore = 44;
  else {
    const wWords = wt.split(' ').filter((w) => w.length > 1);
    const hits = wWords.filter((w) => ct.includes(w)).length;
    if (wWords.length > 0 && hits > 0) {
      titleScore = Math.round((hits / wWords.length) * 34);
    }
  }

  // Never match an unrelated song just because the artist and duration match
  if (titleScore < 20) return 0;

  let score = titleScore;

  if (wa && ca) {
    if (ca === wa || ca.includes(wa) || wa.includes(ca)) {
      score += 40;
    } else {
      const aWords = wa.split(' ').filter((w) => w.length > 1);
      const caHits = aWords.filter((w) => ca.includes(w)).length;
      if (aWords.length > 0 && caHits > 0) {
        score += Math.round((caHits / aWords.length) * 28);
      } else if (ct.includes(wa)) {
        // Reuploader put the artist in the track title under an unrelated uploader/label name
        score += 18;
      } else {
        // Completely wrong artist — reject candidate outright
        return 0;
      }
    }
  } else if (wa && !ca && titleScore >= 40) {
    // Missing/date/generic artist metadata, keep strong title matches eligible
    score += ct.includes(wa) ? 24 : 8;
  } else if (!wa && titleScore >= 40) {
    score += 12;
  }

  const cLow = `${cTitle} ${cArtist}`.toLowerCase();
  const wLow = `${wTitle} ${wArtist}`.toLowerCase();
  for (const tag of [
    'karaoke',
    'tribute',
    'cover',
    '8d audio',
    '3d audio',
    'slowed',
    'reverb',
    'sped up',
    'sped-up',
    'speed up',
    'nightcore',
    'instrumental',
    'ringtone',
    'remix',
    'mashup',
    'megamix',
    'bass boosted',
    'bassboost',
    'acapella',
    'a cappella',
    'remake',
    'bootleg',
    'rework',
    '1 hour',
    '10 hours',
    'type beat',
    'reaction',
    'parody',
    'end credit',
    'end credits',
    'credits',
    'pilot',
    'lofi',
    'lo-fi',
    '8-bit',
    '8bit',
    'piano version',
    'acoustic version',
    'unplugged',
    'orchestral',
    'chipmunk',
    'pitched',
    'ai cover',
    'fortnite',
    'by mr.',
    'mr. programmer',
  ]) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 180;
  }

  // Reject DJ/extended/remake edits unless requested
  if (
    !wLow.includes('edit') &&
    !wLow.includes('extended') &&
    (/\((?!\s*(?:radio|clean|album|single|explicit|original)\b)[^)]*\bedit\b[^)]*\)/i.test(cLow) ||
      /\b(?:club|extended|dj|vip|hype|bootleg)\s+edit\b/i.test(cLow) ||
      /\bextended\s+(?:mix|version)\b/i.test(cLow))
  ) {
    score -= 180;
  }

  for (const tag of ['official video', 'music video', 'lyric video', 'lyrics video', 'live at', 'concert', 'soundtrack']) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 28;
  }

  // Penalize extra unrequested words in candidate title (e.g., "Original Pilot", "Song Credits")
  const wtWords = new Set(wt.split(' ').filter((w) => w.length > 1));
  const waWords = new Set(wa.split(' ').filter((w) => w.length > 1));
  const extraTitleWords = ct
    .split(' ')
    .filter((w) => w.length > 2 && !wtWords.has(w) && !waWords.has(w));
  if (extraTitleWords.length > 0) {
    score -= Math.min(45, extraTitleWords.length * 10);
  }

  if ((cTitle.toLowerCase().includes('official audio') || cArtist.toLowerCase().endsWith('- topic')) && titleScore >= 34) {
    score += 18;
  }

  if (wDurSec && wDurSec > 15 && cDurSec > 15) {
    const diff = Math.abs(cDurSec - wDurSec);
    const ratio = diff / Math.max(15, wDurSec);
    if (diff <= 3 && ratio <= 0.1) score += 24;
    else if (diff <= 8 && ratio <= 0.16) score += 12;
    else if (ratio > 0.35 || diff > 105) score -= 90;
    else if (ratio > 0.2 || diff > 25) score -= 20;
    else score -= 10;
  }
  return score;
}

export async function verifyAudioStreamUrl(
  streamUrl: string,
  referer?: string
): Promise<boolean> {
  if (!streamUrl || !/^https?:\/\//i.test(streamUrl)) return false;
  try {
    const headers: Record<string, string> = {
      Range: 'bytes=0-63',
      'User-Agent': UA,
      Accept: '*/*',
    };
    if (referer) headers['Referer'] = referer;
    const res = await fetch(streamUrl, {
      method: 'GET',
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(2800),
    });
    if (res.status !== 200 && res.status !== 206) {
      try {
        await res.body?.cancel();
      } catch {}
      return false;
    }
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    try {
      await res.body?.cancel();
    } catch {}
    if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('text/plain')) {
      return false;
    }
    return (
      ct.startsWith('audio/') ||
      ct.startsWith('video/') ||
      ct.includes('mpegurl') ||
      ct === 'application/octet-stream' ||
      ct === ''
    );
  } catch {
    return false;
  }
}

let cachedScClientId: { id: string; expiresAt: number } | null = null;

export async function getSoundCloudClientId(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && cachedScClientId && cachedScClientId.expiresAt > Date.now()) {
    return cachedScClientId.id;
  }
  if (forceRefresh) {
    cachedScClientId = null;
  }

  for (const pageUrl of ['https://soundcloud.com/discover', 'https://soundcloud.com/']) {
    try {
      const pageRes = await fetch(pageUrl, {
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(4500),
      });
      if (!pageRes.ok) continue;
      const html = await pageRes.text();
      const inlineMatch = html.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{20,40})["']/);
      if (inlineMatch?.[1]) {
        cachedScClientId = { id: inlineMatch[1], expiresAt: Date.now() + 60 * 60_000 };
        return inlineMatch[1];
      }
      const assetUrls = Array.from(
        html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"'\s>]+\.js/g),
        (m) => m[0]
      ).slice(-8);

      for (const jsUrl of assetUrls.reverse()) {
        try {
          const jsRes = await fetch(jsUrl, {
            headers: { 'User-Agent': UA },
            signal: AbortSignal.timeout(3500),
          });
          if (!jsRes.ok) continue;
          const js = await jsRes.text();
          const match = js.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{20,40})["']/);
          if (match?.[1]) {
            cachedScClientId = { id: match[1], expiresAt: Date.now() + 60 * 60_000 };
            return match[1];
          }
        } catch {}
      }
    } catch {}
  }
  return null;
}

async function resolveTranscodings(
  tr: any,
  clientId: string
): Promise<{ url: string; contentType: string; isHls: boolean; matchedDuration?: number } | null> {
  const transcodings: any[] = Array.isArray(tr?.media?.transcodings) ? tr.media.transcodings : [];
  if (transcodings.length === 0 || tr?.policy === 'BLOCK') return null;

  const tDur = Number(tr.full_duration || tr.duration || 0) / 1000;
  const matchedDuration = tDur > 0 ? Math.round(tDur) : undefined;

  // 1. Progressive MP3 works natively on iOS Safari, Android Chrome, iPad, and every desktop browser
  const nonSnippedProg = transcodings.filter(
    (t) => t?.format?.protocol === 'progressive' && t?.url && !t?.snipped
  );
  // 2. AAC / MP3 HLS before Opus HLS (Opus HLS fails natively on iOS Safari)
  const nonSnippedHls = transcodings
    .filter(
      (t) =>
        t?.format?.protocol === 'hls' &&
        t?.url &&
        !t?.snipped &&
        !String(t?.preset || '').includes('cbc') &&
        !String(t?.url || '').includes('cbc-encrypted') &&
        !String(t?.format?.protocol || '').includes('ctr-encrypted') &&
        !String(t?.url || '').includes('ctr-encrypted')
    )
    .sort((a, b) => {
      const aOpus = /opus/i.test(`${a?.preset || ''} ${a?.format?.mime_type || ''} ${a?.url || ''}`) ? 1 : 0;
      const bOpus = /opus/i.test(`${b?.preset || ''} ${b?.format?.mime_type || ''} ${b?.url || ''}`) ? 1 : 0;
      return aOpus - bOpus;
    });

  const ordered = [...nonSnippedProg, ...nonSnippedHls];
  for (const tc of ordered) {
    try {
      const resolveUrl = `${tc.url}${tc.url.includes('?') ? '&' : '?'}client_id=${encodeURIComponent(clientId)}`;
      const resolveRes = await fetch(resolveUrl, {
        headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://soundcloud.com/' },
        signal: AbortSignal.timeout(3500),
      });
      if (!resolveRes.ok) continue;
      const resolved = (await resolveRes.json()) as { url?: string };
      if (!resolved?.url || !resolved.url.startsWith('http')) continue;

      if (tc.format?.protocol === 'progressive') {
        const verified = await verifyAudioStreamUrl(resolved.url, 'https://soundcloud.com/');
        if (!verified) continue;
        return { url: resolved.url, contentType: 'audio/mpeg', isHls: false, matchedDuration };
      }

      const m3u8Res = await fetch(resolved.url, {
        headers: { 'User-Agent': UA, Referer: 'https://soundcloud.com/' },
        signal: AbortSignal.timeout(3500),
      });
      if (!m3u8Res.ok) continue;
      const body = await m3u8Res.text();
      if (!body.includes('#EXTM3U') || body.includes('SAMPLE-AES') || body.includes('skd://')) continue;
      return { url: resolved.url, contentType: 'application/vnd.apple.mpegurl', isHls: true, matchedDuration };
    } catch {}
  }
  return null;
}

export async function searchSoundCloudTracks(query: string, limit = 16): Promise<SoundCloudSearchTrack[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];

  for (let attempt = 0; attempt < 2; attempt++) {
    const clientId = await getSoundCloudClientId(attempt > 0);
    if (!clientId) return [];
    try {
      const res = await fetch(
        `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(cleanQ)}&client_id=${encodeURIComponent(clientId)}&limit=${Math.min(50, Math.max(25, limit * 3))}`,
        {
          headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://soundcloud.com/' },
          signal: AbortSignal.timeout(4500),
        }
      );
      if (res.status === 401 || res.status === 403) {
        if (attempt === 0) continue;
        return [];
      }
      if (!res.ok) return [];
      const data = (await res.json()) as { collection?: any[] };
      const items = Array.isArray(data?.collection) ? data.collection : [];

      const mapped: SoundCloudSearchTrack[] = [];
      for (const tr of items) {
        if (!tr?.id || tr?.policy === 'BLOCK') continue;
        const transcodings: any[] = Array.isArray(tr?.media?.transcodings) ? tr.media.transcodings : [];
        const hasPlayableNonSnipped = transcodings.some(
          (t) =>
            t?.url &&
            !t?.snipped &&
            (t?.format?.protocol === 'progressive' ||
              (t?.format?.protocol === 'hls' &&
                !String(t?.preset || '').includes('cbc') &&
                !String(t?.url || '').includes('cbc-encrypted') &&
                !String(t?.format?.protocol || '').includes('ctr-encrypted') &&
                !String(t?.url || '').includes('ctr-encrypted')))
        );
        if (!hasPlayableNonSnipped) continue;

        const durSec = Math.round(Number(tr.full_duration || tr.duration || 0) / 1000);
        if (durSec > 0 && durSec < 22) continue;

        const rawArt = typeof tr.artwork_url === 'string'
          ? tr.artwork_url
          : typeof tr.user?.avatar_url === 'string'
            ? tr.user.avatar_url
            : null;
        const cover = rawArt ? rawArt.replace('-large.', '-t500x500.') : null;
        const artist = String(
          tr.publisher_metadata?.artist || tr.user?.username || 'SoundCloud Artist'
        ).trim();

        mapped.push({
          scId: String(tr.id),
          id: `sc:${tr.id}`,
          title: String(tr.title || 'Untitled').trim(),
          artist,
          uploader: tr.user?.username ? String(tr.user.username) : undefined,
          duration: durSec,
          cover,
          permalinkUrl: typeof tr.permalink_url === 'string' ? tr.permalink_url : undefined,
          playbackCount: Number(tr.playback_count || 0),
        });
        if (mapped.length >= limit) break;
      }
      return mapped;
    } catch {
      return [];
    }
  }
  return [];
}

export async function resolveSoundCloudTrackById(
  scId: string | number
): Promise<{ url: string; contentType: string; isHls: boolean; matchedDuration?: number } | null> {
  const cleanId = String(scId || '').replace(/^sc:/, '').trim();
  if (!/^\d+$/.test(cleanId)) return null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const clientId = await getSoundCloudClientId(attempt > 0);
    if (!clientId) return null;
    try {
      const res = await fetch(
        `https://api-v2.soundcloud.com/tracks/${cleanId}?client_id=${encodeURIComponent(clientId)}`,
        {
          headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://soundcloud.com/' },
          signal: AbortSignal.timeout(4500),
        }
      );
      if (res.status === 401 || res.status === 403) {
        if (attempt === 0) continue;
        return null;
      }
      if (!res.ok) return null;
      const tr = (await res.json()) as any;
      return await resolveTranscodings(tr, clientId);
    } catch {
      return null;
    }
  }
  return null;
}

function cleanQueryTitle(rawTitle: string): string {
  return String(rawTitle || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/\s*\((?:feat\.?|ft\.?|featuring|with)\s+[^)]+\)/gi, '')
    .replace(/\s*\[(?:explicit|clean|remastered|deluxe|bonus track)\]/gi, '')
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function lookupYoutubeOEmbedMetadata(
  videoId: string
): Promise<{ title: string; artist: string } | null> {
  if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(2200),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { title?: string; author_name?: string };
      const rawTitle = String(data?.title || '').trim();
      const rawAuthor = String(data?.author_name || '')
        .replace(/\s*-\s*Topic$/i, '')
        .replace(/VEVO$/i, '')
        .trim();
      if (rawTitle) {
        const dashMatch = rawTitle.match(/^([^-–—]{2,45})\s*[-–—]\s+(.+)$/);
        if (dashMatch && (!rawAuthor || rawTitle.toLowerCase().startsWith(rawAuthor.toLowerCase().slice(0, 4)))) {
          return {
            artist: dashMatch[1].trim(),
            title: cleanQueryTitle(dashMatch[2].trim()) || dashMatch[2].trim(),
          };
        }
        return {
          title: cleanQueryTitle(rawTitle) || rawTitle,
          artist: rawAuthor,
        };
      }
    }
  } catch {}

  // Fallback for age-restricted YouTube videos where /oembed returns 401/403
  try {
    const htmlRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
      signal: AbortSignal.timeout(2800),
    });
    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const titleMatch = html.match(/<meta\s+name="title"\s+content="([^"]+)"/i) ||
        html.match(/<title>([^<]+)<\/title>/i);
      const raw = titleMatch?.[1]
        ?.replace(/\s*-\s*YouTube$/i, '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .trim();
      if (raw && raw.toLowerCase() !== 'youtube') {
        const dashMatch = raw.match(/^([^-–—]{2,45})\s*[-–—]\s+(.+)$/);
        if (dashMatch) {
          return {
            artist: dashMatch[1].trim(),
            title: cleanQueryTitle(dashMatch[2].trim()) || dashMatch[2].trim(),
          };
        }
        return { title: cleanQueryTitle(raw) || raw, artist: '' };
      }
    }
  } catch {}

  return null;
}

export async function searchSaavnTracks(query: string, limit = 15): Promise<CatalogFallbackTrack[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  const endpoints = [
    `https://jiosavan-api-with-playlist.vercel.app/api/search/songs?query=${encodeURIComponent(cleanQ)}&limit=${Math.min(25, Math.max(8, limit))}`,
    `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(cleanQ)}&limit=${Math.min(25, Math.max(8, limit))}`,
  ];
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(4200),
      });
      if (!res.ok) continue;
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('json')) continue;
      const data = (await res.json()) as { data?: { results?: any[] } };
      const results = Array.isArray(data?.data?.results) ? data.data.results : [];
      if (!results.length) continue;
      const out: CatalogFallbackTrack[] = [];
      for (const item of results) {
        const title = String(item?.name || item?.title || '')
          .replace(/&amp;/g, '&')
          .replace(/&quot;/g, '"')
          .replace(/&#039;|&apos;/g, "'")
          .trim();
        const artist = String(
          item?.primaryArtists || item?.artists?.primary?.map((a: any) => a?.name).join(', ') || ''
        )
          .replace(/&amp;/g, '&')
          .trim();
        if (!title) continue;
        const images = Array.isArray(item?.image) ? item.image : [];
        const rawArt = String(images[images.length - 1]?.link || images[images.length - 1]?.url || '').replace(/^http:\/\//i, 'https://');
        const albumTitle = String(item?.album?.name || '').replace(/&amp;/g, '&').trim();
        out.push({
          id: `saavn:${item.id || `${artist}:${title}`.slice(0, 40)}`,
          title,
          artist: artist || 'Music Artist',
          artists: [{ name: artist || 'Music Artist' }],
          album: albumTitle ? { title: albumTitle, cover: rawArt || null } : undefined,
          duration: Number(item?.duration || 0),
          explicit: item?.explicitContent === 1 || item?.explicitContent === '1' || item?.explicitContent === true,
          cover: rawArt || null,
          source: 'ytm',
        });
        if (out.length >= limit) break;
      }
      if (out.length > 0) return out;
    } catch {}
  }
  return [];
}

export async function searchItunesTracks(query: string, limit = 15): Promise<CatalogFallbackTrack[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQ)}&media=music&entity=song&limit=${Math.min(25, Math.max(8, limit))}&explicit=Yes`,
      {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(3400),
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: any[] };
    const results = Array.isArray(data?.results) ? data.results : [];
    const out: CatalogFallbackTrack[] = [];
    for (const item of results) {
      const title = String(item?.trackName || '').trim();
      const artist = String(item?.artistName || '').trim();
      if (!title || !artist) continue;
      const rawArt = String(item?.artworkUrl100 || item?.artworkUrl60 || '')
        .replace(/100x100bb/i, '512x512bb')
        .replace(/60x60bb/i, '512x512bb');
      out.push({
        id: `itm:${item.trackId || `${artist}:${title}`.slice(0, 40)}`,
        title,
        artist,
        artists: [{ name: artist }],
        album: item?.collectionName ? { title: String(item.collectionName), cover: rawArt || null } : undefined,
        duration: item?.trackTimeMillis ? Math.round(Number(item.trackTimeMillis) / 1000) : 0,
        explicit: item?.trackExplicitness === 'explicit',
        cover: rawArt || null,
        source: 'ytm',
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}

export async function resolvePipedAudioStream(videoId: string): Promise<{
  url: string;
  contentType: string;
} | null> {
  if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
  const instances = [
    'https://pipedapi.kavin.rocks',
    'https://api.piped.private.coffee',
    'https://pipedapi.tokhmi.xyz',
    'https://pipedapi.adminforge.de',
    'https://pipedapi.darkness.services',
  ];
  const tryOne = async (base: string) => {
    const res = await fetch(`${base}/streams/${encodeURIComponent(videoId)}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(3200),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { audioStreams?: any[]; error?: string };
    if (data?.error) throw new Error(data.error);
    const audioStreams = Array.isArray(data?.audioStreams) ? data.audioStreams : [];
    const ordered = [
      ...audioStreams.filter((a) => a?.url && /m4a|mp4/i.test(String(a?.format || a?.mimeType || ''))),
      ...audioStreams.filter((a) => a?.url),
    ];
    for (const s of ordered.slice(0, 3)) {
      const ok = await verifyAudioStreamUrl(String(s.url));
      if (ok) {
        return {
          url: String(s.url),
          contentType: String(s.mimeType || 'audio/mp4').split(';')[0].trim(),
        };
      }
    }
    throw new Error('No playable Piped audio stream');
  };
  try {
    return await Promise.any(instances.map(tryOne));
  } catch {
    return null;
  }
}

export async function resolveSaavnAudio(
  title: string,
  artist: string,
  durationSec?: number
): Promise<{
  url: string;
  contentType: string;
  isHls: false;
  matchedDuration?: number;
  bitrate: string;
  score: number;
} | null> {
  const cleanT = cleanQueryTitle(title) || title.trim();
  const cleanArtist = isBogusArtistName(artist) ? '' : artist;
  const firstArtist = cleanArtist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();
  const q = firstArtist ? `${cleanT} ${firstArtist}` : cleanT;
  if (!q.trim()) return null;

  const endpoints = [
    `https://jiosavan-api-with-playlist.vercel.app/api/search/songs?query=${encodeURIComponent(q)}&limit=12`,
    `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(q)}&limit=12`,
  ];

  const wantsClean = /\b(?:clean|radio edit|edited)\b/i.test(title);

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(4200),
      });
      if (!res.ok) continue;
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('json')) continue;
      const data = (await res.json()) as { data?: { results?: any[] } };
      const results = Array.isArray(data?.data?.results) ? data.data.results : [];
      if (results.length === 0) continue;

      const scoredAll = results
        .map((item) => {
          const itemTitle = String(item?.name || item?.title || '')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#039;|&apos;/g, "'");
          const itemArtist = String(item?.primaryArtists || item?.artists?.primary?.map((a: any) => a?.name).join(', ') || '');
          const itemDur = Number(item?.duration || 0);
          let sc = scoreAudioCandidate(itemTitle, itemArtist, itemDur, cleanT, firstArtist, durationSec);
          const isExplicit = item?.explicitContent === 1 || item?.explicitContent === '1' || item?.explicitContent === true;
          if (!wantsClean) {
            if (isExplicit) sc += 14;
          } else if (!isExplicit) {
            sc += 10;
          }
          const dlList = Array.isArray(item?.downloadUrl) ? item.downloadUrl : [];
          const best =
            dlList.find((d: any) => d?.quality === '320kbps' && (d?.link || d?.url)) ||
            dlList.find((d: any) => d?.quality === '160kbps' && (d?.link || d?.url)) ||
            dlList[dlList.length - 1];
          const alt =
            dlList.find((d: any) => d?.quality === '160kbps' && (d?.link || d?.url)) ||
            dlList.find((d: any) => d?.quality === '96kbps' && (d?.link || d?.url));
          const rawUrl = String(best?.link || best?.url || '').replace(/^http:\/\//i, 'https://');
          const altUrl = String(alt?.link || alt?.url || '').replace(/^http:\/\//i, 'https://');
          const qualityLabel = String(best?.quality || '320kbps');
          return { itemDur, sc, rawUrl, altUrl, qualityLabel };
        })
        .filter((x) => x.rawUrl && x.rawUrl.startsWith('http') && !(x.itemDur > 0 && x.itemDur < 15))
        .sort((a, b) => b.sc - a.sc);

      const strictRanked = scoredAll.filter((x) => {
        if (durationSec && durationSec > 15 && x.itemDur > 0) {
          const diff = Math.abs(x.itemDur - durationSec);
          if (diff > Math.max(15, durationSec * 0.16)) return false;
        }
        return x.sc >= 66;
      });

      const relaxedRanked =
        strictRanked.length > 0
          ? strictRanked
          : scoredAll.filter((x) => {
              if (durationSec && durationSec > 20 && x.itemDur > 25) {
                const diff = Math.abs(x.itemDur - durationSec);
                if (diff > Math.max(105, durationSec * 0.38)) return false;
              }
              return x.sc >= 64;
            });

      // Verify top candidates actually return 200/206 real audio bytes (never return dead 404 CDN links)
      for (const candidate of relaxedRanked.slice(0, 5)) {
        if (await verifyAudioStreamUrl(candidate.rawUrl)) {
          return {
            url: candidate.rawUrl,
            contentType: 'audio/mp4',
            isHls: false,
            matchedDuration: candidate.itemDur > 0 ? Math.round(candidate.itemDur) : undefined,
            bitrate: `${candidate.qualityLabel} AAC`,
            score: candidate.sc,
          };
        }
        if (candidate.altUrl && candidate.altUrl !== candidate.rawUrl && (await verifyAudioStreamUrl(candidate.altUrl))) {
          return {
            url: candidate.altUrl,
            contentType: 'audio/mp4',
            isHls: false,
            matchedDuration: candidate.itemDur > 0 ? Math.round(candidate.itemDur) : undefined,
            bitrate: '160kbps AAC',
            score: candidate.sc,
          };
        }
      }
    } catch {}
  }

  return null;
}

export async function resolveSoundCloudAudio(
  title: string,
  artist: string,
  durationSec?: number
): Promise<{ url: string; contentType: string; isHls: boolean; matchedDuration?: number; score?: number } | null> {
  const cleanT = cleanQueryTitle(title) || title.trim();
  const cleanArtist = isBogusArtistName(artist) ? '' : artist;
  const firstArtist = cleanArtist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();
  const q1 = firstArtist ? `${firstArtist} ${cleanT}` : cleanT;
  const q2 = firstArtist ? `${cleanT} ${firstArtist}` : '';
  if (!q1.trim()) return null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const clientId = await getSoundCloudClientId(attempt > 0);
    if (!clientId) return null;

    try {
      const queries = q2 && q2 !== q1 ? [q1, q2] : [q1];
      const responses = await Promise.all(
        queries.map((q) =>
          fetch(
            `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&client_id=${encodeURIComponent(clientId)}&limit=35`,
            {
              headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://soundcloud.com/' },
              signal: AbortSignal.timeout(3800),
            }
          ).catch(() => null)
        )
      );

      if (responses.some((r) => r && (r.status === 401 || r.status === 403))) {
        if (attempt === 0) continue;
        return null;
      }

      const items: any[] = [];
      const seenTrackIds = new Set<string | number>();
      for (const res of responses) {
        if (!res || !res.ok) continue;
        const data = (await res.json().catch(() => null)) as { collection?: any[] } | null;
        for (const tr of Array.isArray(data?.collection) ? data.collection : []) {
          if (tr?.id && !seenTrackIds.has(tr.id)) {
            seenTrackIds.add(tr.id);
            items.push(tr);
          }
        }
      }
      if (items.length === 0) return null;

      const scoredAll = items
        .filter((tr) => {
          if (!tr?.media?.transcodings?.length || tr?.policy === 'BLOCK') return false;
          return (tr.media.transcodings as any[]).some(
            (t) =>
              t?.url &&
              !t?.snipped &&
              (t?.format?.protocol === 'progressive' ||
                (t?.format?.protocol === 'hls' &&
                  !String(t?.preset || '').includes('cbc') &&
                  !String(t?.url || '').includes('cbc-encrypted') &&
                  !String(t?.format?.protocol || '').includes('ctr-encrypted') &&
                  !String(t?.url || '').includes('ctr-encrypted')))
          );
        })
        .map((tr) => {
          const tDur = Number(tr.full_duration || tr.duration || 0) / 1000;
          const trArtist = String(tr?.publisher_metadata?.artist || tr?.user?.username || '');
          const sc = scoreAudioCandidate(String(tr?.title || ''), trArtist, tDur, cleanT, firstArtist, durationSec);
          const plays = Number(tr?.playback_count || 0);
          const hasProg = (tr.media.transcodings as any[]).some(
            (t) => t?.format?.protocol === 'progressive' && t?.url && !t?.snipped
          );
          const rankScore = sc + (plays > 0 ? Math.min(12, Math.log10(plays + 1) * 1.8) : 0) + (hasProg ? 4 : 0);
          return { tr, sc, rankScore, tDur };
        })
        .filter((x) => !(x.tDur > 0 && x.tDur < 22))
        .sort((a, b) => b.rankScore - a.rankScore);

      const strictRanked = scoredAll.filter((x) => {
        if (durationSec && durationSec > 15 && x.tDur > 0) {
          const diff = Math.abs(x.tDur - durationSec);
          if (diff > Math.max(15, durationSec * 0.16)) return false;
        }
        return x.sc >= 68;
      });

      const relaxedRanked =
        strictRanked.length > 0
          ? strictRanked
          : scoredAll.filter((x) => {
              if (durationSec && durationSec > 20 && x.tDur > 25) {
                const diff = Math.abs(x.tDur - durationSec);
                if (diff > Math.max(105, durationSec * 0.38)) return false;
              }
              return x.sc >= 60;
            });

      for (const { tr, sc } of relaxedRanked.slice(0, 4)) {
        const resolved = await resolveTranscodings(tr, clientId);
        if (resolved) return { ...resolved, score: sc };
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function resolveDirectAudioCandidates(params: {
  scId?: string;
  title: string;
  artist: string;
  duration?: number;
}): Promise<DirectAudioCandidate[]> {
  const candidates: DirectAudioCandidate[] = [];

  if (params.scId) {
    const exactSc = await resolveSoundCloudTrackById(params.scId).catch(() => null);
    if (exactSc?.url) {
      candidates.push({
        url: exactSc.url,
        contentType: exactSc.contentType,
        source: 'soundcloud',
        isHls: exactSc.isHls,
        bitrate: exactSc.isHls ? 'SoundCloud HLS' : 'SoundCloud MP3',
        matchedDuration: exactSc.matchedDuration,
        score: 200,
      });
    }
  }

  if (params.title) {
    const [saavnRes, scRes] = await Promise.all([
      resolveSaavnAudio(params.title, params.artist || '', params.duration).catch(() => null),
      resolveSoundCloudAudio(params.title, params.artist || '', params.duration).catch(() => null),
    ]);

    const list: DirectAudioCandidate[] = [];
    if (saavnRes?.url) {
      list.push({
        url: saavnRes.url,
        contentType: saavnRes.contentType,
        source: 'direct',
        isHls: false,
        bitrate: saavnRes.bitrate,
        matchedDuration: saavnRes.matchedDuration,
        score: saavnRes.score,
      });
    }
    if (scRes?.url) {
      // Progressive MP3 is universal across iOS/Android/Desktop; slightly bonus over HLS
      const progBonus = scRes.isHls ? 0 : 8;
      list.push({
        url: scRes.url,
        contentType: scRes.contentType,
        source: 'soundcloud',
        isHls: scRes.isHls,
        bitrate: scRes.isHls ? 'SoundCloud HLS' : 'SoundCloud MP3',
        matchedDuration: scRes.matchedDuration,
        score: (scRes.score || 80) + progBonus,
      });
    }

    list.sort((a, b) => {
      // Prefer progressive (non-HLS) first unless score gap is huge
      if (a.isHls !== b.isHls && Math.abs(a.score - b.score) <= 20) {
        return a.isHls ? 1 : -1;
      }
      return b.score - a.score;
    });

    for (const item of list) {
      if (!candidates.some((c) => c.url === item.url)) {
        candidates.push(item);
      }
    }
  }

  return candidates;
}

export async function resolveDirectAudioStream(params: {
  scId?: string;
  title: string;
  artist: string;
  duration?: number;
}): Promise<{
  url: string;
  contentType: string;
  source: 'soundcloud' | 'direct';
  isHls: boolean;
  bitrate: string;
  matchedDuration?: number;
} | null> {
  const candidates = await resolveDirectAudioCandidates(params);
  const top = candidates[0];
  if (!top) return null;
  return {
    url: top.url,
    contentType: top.contentType,
    source: top.source,
    isHls: top.isHls,
    bitrate: top.bitrate,
    matchedDuration: top.matchedDuration,
  };
}

export async function resolveNonYoutubeFallbackAudio(params: {
  scId?: string;
  title: string;
  artist: string;
  duration?: number;
}): Promise<{
  streamUrl: string;
  source: 'soundcloud' | 'direct';
  isHls: boolean;
  bitrate: string;
  matchedDuration?: number;
  contentType?: string;
  fallbackStreams?: Array<{ url: string; isHls?: boolean; source: string; matchedDuration?: number }>;
} | null> {
  const candidates = await resolveDirectAudioCandidates(params);
  if (candidates.length === 0) return null;
  const primary = candidates[0];
  const fallbackStreams = candidates.slice(1).map((c) => ({
    url: `/api/music/stream?u=${encodeURIComponent(c.url)}&ct=${encodeURIComponent(c.contentType || 'audio/mp4')}`,
    isHls: c.isHls,
    source: c.source,
    matchedDuration: c.matchedDuration,
  }));
  return {
    streamUrl: `/api/music/stream?u=${encodeURIComponent(primary.url)}&ct=${encodeURIComponent(primary.contentType || 'audio/mp4')}`,
    source: primary.source,
    isHls: primary.isHls,
    bitrate: primary.bitrate,
    matchedDuration: primary.matchedDuration,
    contentType: primary.contentType,
    fallbackStreams,
  };
}

export function rewriteAudioHlsPlaylist(m3u8Text: string, baseUrl: string): string {
  const resolveAbs = (raw: string): string => {
    try {
      return new URL(raw, baseUrl).href;
    } catch {
      return raw;
    }
  };
  return m3u8Text
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/gi, (_m, uri) => {
          const abs = resolveAbs(uri);
          return `URI="/api/music/stream?u=${encodeURIComponent(abs)}"`;
        });
      }
      const abs = resolveAbs(trimmed);
      return `/api/music/stream?u=${encodeURIComponent(abs)}`;
    })
    .join('\n');
}

export interface CobaltEnv {
  COBALT_API_URL?: string;
  COBALT_API_KEY?: string;
  COBALT_ONLY?: string;
}

export function isCobaltTunnelUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return /\/tunnel\/?$/i.test(u.pathname) || /\/tunnel\//i.test(u.pathname);
  } catch {
    return /\/tunnel(?:\?|$)/i.test(String(rawUrl || ''));
  }
}

function getPrivateCobaltInstances(env?: CobaltEnv): string[] {
  const rawUrl = env?.COBALT_API_URL || (typeof process !== 'undefined' ? process.env?.COBALT_API_URL : undefined);
  if (!rawUrl) return [];
  return rawUrl
    .split(',')
    .map((s) => s.trim().replace(/\/+(?:api\/json)?\/?$/i, ''))
    .filter((s) => /^https?:\/\//i.test(s));
}

export function hasPrivateCobaltConfigured(env?: CobaltEnv): boolean {
  return getPrivateCobaltInstances(env).length > 0;
}

export function isCobaltOnly(env?: CobaltEnv): boolean {
  const raw = env?.COBALT_ONLY || (typeof process !== 'undefined' ? process.env?.COBALT_ONLY : undefined);
  return /^(1|true|yes)$/i.test(String(raw || '').trim());
}

async function verifyCobaltMediaUrl(streamUrl: string): Promise<boolean> {
  try {
    const res = await fetch(streamUrl, {
      method: 'GET',
      headers: { Range: 'bytes=0-63', 'User-Agent': UA, Accept: '*/*' },
      redirect: 'follow',
      signal: AbortSignal.timeout(4000),
    });
    if (res.status !== 200 && res.status !== 206) return false;
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    try {
      await res.body?.cancel();
    } catch {}
    if (ct.includes('text/html') || ct.includes('application/json')) return false;
    return ct.startsWith('audio/') || ct.startsWith('video/') || ct === 'application/octet-stream' || ct === '';
  } catch {
    return false;
  }
}

function buildCobaltAuthHeader(rawKey?: string): string | undefined {
  const key = (rawKey || '').trim();
  if (!key) return undefined;
  if (/^(?:Api-Key|Bearer)\s+/i.test(key)) return key;
  return `Api-Key ${key}`;
}

function extractCobaltStreamUrl(data: any): { url: string; contentType?: string } | null {
  if (!data || typeof data !== 'object') return null;
  if (data.status === 'error') return null;

  if (data.status === 'local-processing') {
    const tunnelList = Array.isArray(data.tunnel) ? data.tunnel : [];
    const usable =
      (data.type === 'audio' || data.type === 'proxy' || data.type === 'remux' || tunnelList.length === 1) &&
      typeof tunnelList[0] === 'string' &&
      /^https?:\/\//i.test(tunnelList[0])
        ? tunnelList[0]
        : null;
    if (!usable) return null;
    const mime = typeof data?.output?.type === 'string' && data.output.type ? data.output.type : undefined;
    return { url: usable, contentType: mime };
  }

  const streamUrl = data?.url || data?.picker?.[0]?.url;
  if (streamUrl && typeof streamUrl === 'string' && /^https?:\/\//i.test(streamUrl)) {
    return { url: streamUrl };
  }
  return null;
}

async function requestPrivateCobalt(
  _targetUrl: string,
  v10Bodies: Array<Record<string, any>>,
  legacyBody: Record<string, any>,
  defaultContentType: string,
  env?: CobaltEnv
): Promise<{ url: string; contentType: string; filename?: string } | null> {
  const instances = getPrivateCobaltInstances(env);
  if (instances.length === 0) return null;

  const authHeader = buildCobaltAuthHeader(
    env?.COBALT_API_KEY || (typeof process !== 'undefined' ? process.env?.COBALT_API_KEY : undefined)
  );

  const tryInstance = async (
    base: string
  ): Promise<{ url: string; contentType: string; filename?: string }> => {
    const cleanBase = base.replace(/\/+$/, '');
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': UA,
      ...(authHeader ? { Authorization: authHeader } : {}),
    };

    const attempts: Array<[string, Record<string, any>]> = [
      ...v10Bodies.map((body): [string, Record<string, any>] => [`${cleanBase}/`, body]),
      [`${cleanBase}/api/json`, legacyBody],
    ];

    for (const [endpoint, body] of attempts) {
      try {
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(5000),
        });
        const data = (await resp.json().catch(() => null)) as any;
        if (resp.status === 401 || resp.status === 403) {
          break;
        }
        const errCode = String(data?.error?.code || '');
        if (errCode.includes('turnstile') || errCode.includes('youtube.login') || errCode.includes('auth')) {
          break;
        }
        if (!resp.ok || data?.status === 'error') continue;

        const extracted = extractCobaltStreamUrl(data);
        if (extracted?.url) {
          const isTunnel = data?.status === 'tunnel' || data?.status === 'local-processing' || isCobaltTunnelUrl(extracted.url);
          if (!isTunnel) {
            const playable = await verifyCobaltMediaUrl(extracted.url);
            if (!playable) continue;
          }
          return {
            url: extracted.url,
            contentType: extracted.contentType || defaultContentType,
            filename: typeof data?.filename === 'string' ? data.filename : undefined,
          };
        }
      } catch {}
    }
    throw new Error('Private Cobalt extraction failed');
  };

  try {
    return await Promise.any(instances.map(tryInstance));
  } catch {
    return null;
  }
}

export async function resolveCobaltAudio(
  videoIdOrUrl: string,
  env?: CobaltEnv
): Promise<{ url: string; contentType: string } | null> {
  const targetUrl = videoIdOrUrl.startsWith('http')
    ? videoIdOrUrl
    : `https://www.youtube.com/watch?v=${videoIdOrUrl}`;

  const res = await requestPrivateCobalt(
    targetUrl,
    [
      { url: targetUrl, downloadMode: 'audio', audioFormat: 'mp3', audioBitrate: '320', alwaysProxy: true },
      { url: targetUrl, downloadMode: 'audio', audioFormat: 'best', alwaysProxy: true },
      { url: targetUrl, downloadMode: 'audio', audioFormat: 'mp3', audioBitrate: '128' },
    ],
    { url: targetUrl, isAudioOnly: true, audioFormat: 'mp3', downloadMode: 'auto', alwaysProxy: true },
    'audio/mpeg',
    env
  );
  return res ? { url: res.url, contentType: res.contentType } : null;
}

export async function resolveCobaltVideo(
  videoIdOrUrl: string,
  quality = '720',
  env?: CobaltEnv
): Promise<{ url: string; contentType: string; filename?: string } | null> {
  const targetUrl = videoIdOrUrl.startsWith('http')
    ? videoIdOrUrl
    : `https://www.youtube.com/watch?v=${videoIdOrUrl}`;
  const cleanQuality = ['144', '240', '360', '480', '720', '1080', '1440', '2160'].includes(quality)
    ? quality
    : '720';

  return requestPrivateCobalt(
    targetUrl,
    [
      {
        url: targetUrl,
        downloadMode: 'auto',
        videoQuality: cleanQuality,
        youtubeVideoCodec: 'h264',
        filenameStyle: 'basic',
        alwaysProxy: true,
      },
      {
        url: targetUrl,
        downloadMode: 'auto',
        videoQuality: cleanQuality,
        youtubeVideoCodec: 'h264',
        filenameStyle: 'basic',
      },
    ],
    {
      url: targetUrl,
      vQuality: cleanQuality,
      vCodec: 'h264',
      isAudioOnly: false,
      downloadMode: 'auto',
      alwaysProxy: true,
    },
    'video/mp4',
    env
  );
}
