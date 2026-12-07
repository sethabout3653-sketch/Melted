// Runtime-agnostic (Node 20+ & Cloudflare Workers) audio fallback resolver & M3U8 rewriter.
// Resolves playable direct/HLS audio streams without YouTube embeds (HiFi mirrors, SoundCloud, Audius).

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const HIFI_MIRROR_BASES = [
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

function normText(s: string): string {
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
  const ca = normText(cArtist);
  const wa = normText(wArtist);
  if (!ct || !wt) return 0;

  let score = 0;
  if (ct === wt) score += 60;
  else if (ct.includes(wt) || wt.includes(ct)) score += 36;
  else {
    const wWords = wt.split(' ').filter((w) => w.length > 1);
    const hits = wWords.filter((w) => ct.includes(w)).length;
    if (wWords.length) score += Math.round((hits / wWords.length) * 30);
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
  for (const tag of [
    'karaoke',
    'tribute',
    'cover',
    '8d audio',
    'slowed',
    'reverb',
    'sped up',
    'nightcore',
    'instrumental',
    'ringtone',
    'remix',
    'mashup',
  ]) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 40;
  }

  for (const tag of ['official video', 'music video', 'lyric video', 'lyrics video', 'live at', 'concert']) {
    if (cLow.includes(tag) && !wLow.includes(tag)) score -= 24;
  }
  if ((cLow.includes('official audio') || cArtist.toLowerCase().endsWith('- topic')) && score > 20) {
    score += 14;
  }

  if (wDurSec && wDurSec > 20 && cDurSec > 20) {
    const diff = Math.abs(cDurSec - wDurSec);
    if (diff <= 4) score += 20;
    else if (diff <= 10) score += 10;
    else if (diff > 60) score -= 30;
  }
  return score;
}

export async function resolveHifiMirrorStream(
  tidalId: number,
  customBases?: string[]
): Promise<string | null> {
  if (!Number.isFinite(tidalId) || tidalId <= 0) return null;
  const bases = customBases && customBases.length > 0 ? customBases : HIFI_MIRROR_BASES;
  const attempts = bases.slice(0, 6).map(async (base) => {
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
      const rawJson = atob(d.manifest);
      const m = JSON.parse(rawJson);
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

let cachedScClientId: { id: string; expiresAt: number } | null = null;

async function getSoundCloudClientId(): Promise<string | null> {
  if (cachedScClientId && cachedScClientId.expiresAt > Date.now()) {
    return cachedScClientId.id;
  }
  try {
    const pageRes = await fetch('https://soundcloud.com/discover', {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(4000),
    });
    if (!pageRes.ok) return null;
    const html = await pageRes.text();
    const assetUrls = Array.from(
      html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"'\s>]+\.js/g),
      (m) => m[0]
    ).slice(-6);

    for (const jsUrl of assetUrls.reverse()) {
      try {
        const jsRes = await fetch(jsUrl, {
          headers: { 'User-Agent': UA },
          signal: AbortSignal.timeout(3500),
        });
        if (!jsRes.ok) continue;
        const js = await jsRes.text();
        const match = js.match(/client_id\s*:\s*["']([a-zA-Z0-9]{20,40})["']/);
        if (match?.[1]) {
          cachedScClientId = { id: match[1], expiresAt: Date.now() + 60 * 60_000 };
          return match[1];
        }
      } catch {}
    }
  } catch {}
  return null;
}

export async function resolveSoundCloudAudio(
  title: string,
  artist: string,
  durationSec?: number
): Promise<{ url: string; contentType: string; isHls: boolean; matchedDuration?: number } | null> {
  // Try to get SoundCloud client ID, with retry logic
  let clientId = await getSoundCloudClientId();
  
  // If no client ID from discover page, try a known public client ID as fallback
  if (!clientId) {
    // Try common SoundCloud client IDs that might work
    const fallbackClientIds = [
      '38f543e4',      // Common SC client ID
      'c1395 Z',       // Another common variant
    ];
    for (const id of fallbackClientIds) {
      try {
        const testRes = await fetch(
          `https://api-v2.soundcloud.com/tracks?q=${encodeURIComponent(title)}&client_id=${id}&limit=5`,
          { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(3000) }
        );
        if (testRes.ok) {
          clientId = id;
          break;
        }
      } catch {}
    }
    if (!clientId) return null;
  }

  const firstArtist = artist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();
  const q = firstArtist ? `${title} ${firstArtist}` : title;
  try {
    const res = await fetch(
      `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&client_id=${encodeURIComponent(clientId)}&limit=10`,
      { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { collection?: any[] };
    const items = Array.isArray(data?.collection) ? data.collection : [];

    if (items.length === 0) return null;

    const ranked = items
      .filter((tr) => tr?.media?.transcodings?.length && tr?.policy !== 'BLOCK' && !tr?.snipped)
      .map((tr) => {
        const tDur = Number(tr.full_duration || tr.duration || 0) / 1000;
        const trArtist = String(tr?.user?.username || tr?.publisher_metadata?.artist || '');
        const sc = scoreAudioCandidate(String(tr?.title || ''), trArtist, tDur, title, firstArtist, durationSec);
        return { tr, sc, tDur };
      })
      .filter((x) => {
        if (durationSec && durationSec > 60 && x.tDur > 0 && x.tDur < durationSec * 0.45) return false;
        return x.sc >= 28;
      })
      .sort((a, b) => b.sc - a.sc);

    for (const { tr, tDur } of ranked.slice(0, 4)) {
      const transcodings: any[] = tr.media.transcodings;
      // Prefer progressive MP3 first, then plain non-encrypted HLS
      const ordered = [
        ...transcodings.filter((t) => t?.format?.protocol === 'progressive' && t?.url && !t?.snipped),
        ...transcodings.filter(
          (t) =>
            t?.format?.protocol === 'hls' &&
            t?.url &&
            !t?.snipped &&
            !String(t?.preset || '').includes('cbc') &&
            !String(t?.url || '').includes('cbc-encrypted')
        ),
      ];

      for (const tc of ordered) {
        try {
          const resolveUrl = `${tc.url}${tc.url.includes('?') ? '&' : '?'}client_id=${encodeURIComponent(clientId)}`;
          const resolveRes = await fetch(resolveUrl, {
            headers: { 'User-Agent': UA, Accept: 'application/json' },
            signal: AbortSignal.timeout(3000),
          });
          if (!resolveRes.ok) continue;
          const resolved = (await resolveRes.json()) as { url?: string };
          if (!resolved?.url || !resolved.url.startsWith('http')) continue;

          const matchedDuration = tDur > 0 ? Math.round(tDur) : undefined;
          if (tc.format?.protocol === 'progressive') {
            return { url: resolved.url, contentType: 'audio/mpeg', isHls: false, matchedDuration };
          }

          // Verify HLS playlist is NOT SAMPLE-AES / skd:// DRM encrypted
          const m3u8Res = await fetch(resolved.url, {
            headers: { 'User-Agent': UA },
            signal: AbortSignal.timeout(3000),
          });
          if (!m3u8Res.ok) continue;
          const body = await m3u8Res.text();
          if (body.includes('SAMPLE-AES') || body.includes('skd://')) continue;
          return { url: resolved.url, contentType: 'application/vnd.apple.mpegurl', isHls: true, matchedDuration };
        } catch {}
      }
    }
  } catch {}
  return null;
}

export async function resolveAudiusAudio(
  title: string,
  artist: string,
  durationSec?: number
): Promise<{ url: string; contentType: string; matchedDuration?: number } | null> {
  const firstArtist = artist.split(/[,&]|feat\.|ft\.| x /i)[0].trim();
  const q = firstArtist ? `${title} ${firstArtist}` : title;
  
  // Try primary Audius endpoint
  let result: { url: string; contentType: string; matchedDuration?: number } | null = null;
  
  try {
    const res = await fetch(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=FrostHub`,
      { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(3500) }
    );
    if (res.ok) {
      const data = (await res.json()) as { data?: any[] };
      const items = Array.isArray(data?.data) ? data.data : [];
      const ranked = items
        .filter((tr) => tr?.id && tr?.is_streamable !== false)
        .map((tr) => ({
          tr,
          sc: scoreAudioCandidate(
            String(tr.title || ''),
            String(tr.user?.name || tr.user?.handle || ''),
            Number(tr.duration || 0),
            title,
            firstArtist,
            durationSec
          ),
        }))
        .filter((x) => x.sc >= 42)
        .sort((a, b) => b.sc - a.sc);

      if (ranked[0]?.tr?.id) {
        const dur = Number(ranked[0].tr.duration || 0);
        result = {
          url: `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(String(ranked[0].tr.id))}/stream?app_name=FrostHub`,
          contentType: 'audio/mpeg',
          matchedDuration: dur > 0 ? Math.round(dur) : undefined,
        };
      }
    }
  } catch {}

  // If primary endpoint failed, try alternative Audius endpoints
  if (!result) {
    const alternativeEndpoints = [
      `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=FrostHub`,
      `https://discovery.provider.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=FrostHub`,
    ];

    for (const endpoint of alternativeEndpoints) {
      try {
        const res = await fetch(endpoint, {
          headers: { 'User-Agent': UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          const data = (await res.json()) as { data?: any[] };
          const items = Array.isArray(data?.data) ? data.data : [];
          const ranked = items
            .filter((tr) => tr?.id && tr?.is_streamable !== false)
            .map((tr) => ({
              tr,
              sc: scoreAudioCandidate(
                String(tr.title || ''),
                String(tr.user?.name || tr.user?.handle || ''),
                Number(tr.duration || 0),
                title,
                firstArtist,
                durationSec
              ),
            }))
            .filter((x) => x.sc >= 30) // slightly lower threshold for alt endpoints
            .sort((a, b) => b.sc - a.sc);

          if (ranked[0]?.tr?.id) {
            const dur = Number(ranked[0].tr.duration || 0);
            result = {
              url: `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(String(ranked[0].tr.id))}/stream?app_name=FrostHub`,
              contentType: 'audio/mpeg',
              matchedDuration: dur > 0 ? Math.round(dur) : undefined,
            };
            break;
          }
        }
      } catch {}
    }
  }

  return result;
}

export async function resolveNonYoutubeFallbackAudio(params: {
  tidalId?: number;
  title: string;
  artist: string;
  duration?: number;
  hifiBases?: string[];
}): Promise<{
  streamUrl: string;
  source: 'tidal' | 'soundcloud' | 'audius';
  isHls: boolean;
  bitrate: string;
  matchedDuration?: number;
} | null> {
  // Step 1: Try Tidal HiFi mirror first (if tidalId provided)
  if (params.tidalId) {
    const hifiUrl = await resolveHifiMirrorStream(params.tidalId, params.hifiBases);
    if (hifiUrl) {
      return {
        streamUrl: `/api/music/stream?u=${encodeURIComponent(hifiUrl)}`,
        source: 'tidal',
        isHls: false,
        bitrate: 'HiFi',
        matchedDuration: params.duration && params.duration > 0 ? Math.round(params.duration) : undefined,
      };
    }
    // If HiFi mirror failed, continue to fallback sources below
    // (don't return null yet - try SoundCloud/Audius)
  }

  // Step 2: Try SoundCloud and Audius fallbacks concurrently
  if (params.title && params.artist) {
    const [scResult, audiusResult] = await Promise.allSettled([
      resolveSoundCloudAudio(params.title, params.artist, params.duration),
      resolveAudiusAudio(params.title, params.artist, params.duration),
    ]);

    // Try SoundCloud result if available
    if (scResult.status === 'fulfilled' && scResult.value?.url) {
      return {
        streamUrl: `/api/music/stream?u=${encodeURIComponent(scResult.value.url)}`,
        source: 'soundcloud',
        isHls: scResult.value.isHls,
        bitrate: scResult.value.isHls ? 'HLS Audio' : 'MP3',
        matchedDuration: scResult.value.matchedDuration,
      };
    }

    // Try Audius result if available
    if (audiusResult.status === 'fulfilled' && audiusResult.value?.url) {
      return {
        streamUrl: `/api/music/stream?u=${encodeURIComponent(audiusResult.value.url)}`,
        source: 'audius',
        isHls: false,
        bitrate: 'MP3',
        matchedDuration: audiusResult.value.matchedDuration,
      };
    }
  }

  // Step 3: If we had a tidalId but no HiFi mirror, and no fallback audio found,
  // still try YouTube Music as last resort via the caller
  // (return null to let the caller decide on YTM fallback)
  return null;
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
