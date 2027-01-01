// 50 additional direct-stream servers sourced from VidNest (Promox) and
// Videasy / Videasy-style players. Every task resolves real HLS/MP4 URLs and
// subtitle tracks on the server; none of them ever returns an embed iframe URL.
import { isValidMediaUrl, type MovieCaption, type MovieStream, type ProviderTask } from './providers';
import { fetchPromoxEndpoint, parseGenericPayload } from './vidnestExtractors';
import { resolveVideasyEmbedChain } from './vidsrcScraper';

function promoxPath(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string): string {
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  return type === 'tv' ? `/tv/${tmdbId}/${s}/${e}` : `/movie/${tmdbId}`;
}

function chainSubsToCaptions(subUrls: string[], providerId: string, providerName: string): MovieCaption[] {
  return subUrls.slice(0, 12).map((url, i) => ({
    id: `${providerId}-cap-${i}`,
    url,
    label: subUrls.length > 1 ? `English ${i + 1} · OpenSubtitles` : 'English · OpenSubtitles',
    lang: 'en',
    source: 'opensubtitles',
    release: providerName,
  }));
}

async function extractVideasy(embedUrl: string, type: 'movie' | 'tv', tmdbId: string, season: number | string | undefined, episode: number | string | undefined, providerId: string, providerName: string): Promise<MovieStream[]> {
  const res = await resolveVideasyEmbedChain(embedUrl, type, tmdbId, season, episode);
  if (!res.urls.length) return [];
  const captions = chainSubsToCaptions(res.subtitles, providerId, providerName);
  const originHeader = res.origin ? { Referer: `${res.origin}/`, Origin: res.origin } : undefined;
  return res.urls
    .filter(isValidMediaUrl)
    .map((url, i) => ({
      url,
      type: /\.mp4(\?|$)/i.test(url) ? ('file' as const) : ('hls' as const),
      ...(res.quality ? { quality: `${res.quality}p` } : {}),
      provider: providerId,
      providerName,
      englishVerified: true,
      ...(originHeader ? { headers: originHeader } : {}),
      ...(captions.length ? { captions: [...captions] } : {}),
    }))
    .slice(0, 6);
}

// ---------- 25 Videasy / Videasy-player servers ----------
const VIDEASY_SERVER_HINTS = ['lamda', 'primesrc', 'sigma', 'alfa', 'beta', 'gama', 'catflix', 'hexa', 'delta'] as const;

function videasyEmbedUrl(type: 'movie' | 'tv', tmdbId: string, season?: number | string, episode?: number | string, server?: string, extra?: string): string {
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  const base = type === 'tv'
    ? `https://player.videasy.ws/embed/tv/${tmdbId}/${s}/${e}`
    : `https://player.videasy.ws/embed/movie/${tmdbId}`;
  const qs: string[] = [];
  if (server) qs.push(`server=${server}`);
  if (extra) qs.push(extra);
  return qs.length ? `${base}?${qs.join('&')}` : base;
}

const VIDEASY_TASKS: ProviderTask[] = [
  ...VIDEASY_SERVER_HINTS.map((srv, i) => {
    const label = srv.charAt(0).toUpperCase() + srv.slice(1);
    return {
      id: `videasy-${srv}`,
      name: `Videasy ${label}`,
      timeout: 15000,
      extract: (type, tmdbId, season, episode) =>
        extractVideasy(
          videasyEmbedUrl(type, tmdbId, season, episode, srv),
          type, tmdbId, season, episode,
          `videasy-${srv}`,
          `Videasy ${label}`
        ),
    } as ProviderTask;
  }),
  ...VIDEASY_SERVER_HINTS.map((srv, i) => {
    const label = srv.charAt(0).toUpperCase() + srv.slice(1);
    const id = `videasy-${srv}-hd`;
    return {
      id,
      name: `Videasy ${label} HD`,
      timeout: 15000,
      extract: (type, tmdbId, season, episode) =>
        extractVideasy(
          videasyEmbedUrl(type, tmdbId, season, episode, srv, 'autoplay=1'),
          type, tmdbId, season, episode,
          id,
          `Videasy ${label} HD`
        ),
    } as ProviderTask;
  }),
  ...(['lamda', 'primesrc', 'sigma', 'alfa', 'beta', 'gama', 'catflix'] as const).map((srv) => {
    const label = srv.charAt(0).toUpperCase() + srv.slice(1);
    const id = `videasy-player-${srv}`;
    return {
      id,
      name: `Videasy Player ${label}`,
      timeout: 15000,
      extract: (type, tmdbId, season, episode) =>
        extractVideasy(
          videasyEmbedUrl(type, tmdbId, season, episode, srv, 'autoplay=1&next=1'),
          type, tmdbId, season, episode,
          id,
          `Videasy Player ${label}`
        ),
    } as ProviderTask;
  }),
];

// ---------- Videasy named Valorant-agent server aliases (real backend endpoints) ----------
// Mapping follows public indexer configs (FMHY-Indexers / multistream):
// each alias targets a different upstream provider behind api.videasy.net / api.videasy.to.
interface VideasyNamedDef {
  alias: string;
  path: string;
  language?: string;
  desc: string;
}

const VIDEASY_NAMED_SERVERS: VideasyNamedDef[] = [
  { alias: 'Neon', path: 'myflixerzupcloud', desc: 'Best server for both movies and series' },
  { alias: 'Yoru', path: 'cdn', desc: 'Movie-focused node, occasionally 4K' },
  { alias: 'Sage', path: '1movies', desc: 'English movies and shows' },
  { alias: 'Cypher', path: 'moviebox', desc: 'English movies and shows' },
  { alias: 'Reyna', path: 'primewire', desc: 'English movies and shows' },
  { alias: 'Omen', path: 'onionplay', desc: 'English movies and shows' },
  { alias: 'Breach', path: 'm4uhd', desc: 'English movies and shows' },
  { alias: 'Vyse', path: 'hdmovie', desc: 'English movies and shows' },
];

const VIDEASY_API_BASES = ['https://api.videasy.to', 'https://api.videasy.net'];

async function extractVideasyNamed(
  def: VideasyNamedDef,
  type: 'movie' | 'tv',
  tmdbId: string,
  season: number | string | undefined,
  episode: number | string | undefined,
  providerId: string,
  providerName: string
): Promise<MovieStream[]> {
  const cleanId = String(tmdbId || '').trim();
  if (!/^\d+$/.test(cleanId)) return [];
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);

  let encData: any = null;
  for (const base of VIDEASY_API_BASES) {
    try {
      const qs = new URLSearchParams({ mediaType: type === 'tv' ? 'tv' : 'movie', tmdbId: cleanId });
      if (type === 'tv') {
        qs.set('seasonId', String(s));
        qs.set('episodeId', String(e));
      }
      if (def.language) qs.set('language', def.language);
      const r = await fetch(`${base}/${def.path}/sources-with-title?${qs.toString()}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json, text/plain, */*',
          Referer: 'https://player.videasy.to/',
          Origin: 'https://player.videasy.to',
        },
        signal: AbortSignal.timeout(9000),
      });
      if (!r.ok) continue;
      const txt = await r.text();
      if (!txt.trim()) continue;
      try {
        encData = JSON.parse(txt);
      } catch {
        encData = txt;
      }
      if (encData) break;
    } catch {}
  }
  if (!encData) return [];

  let result: any = null;
  try {
    const dec = await fetch('https://enc-dec.app/api/dec-videasy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ text: encData, id: cleanId }),
      signal: AbortSignal.timeout(12000),
    });
    if (dec.ok) {
      const dj: any = await dec.json().catch(() => null);
      result = dj?.result ?? dj?.data ?? null;
      if (typeof result === 'string') {
        try {
          result = JSON.parse(result);
        } catch {}
      }
    }
  } catch {}
  if (!result || typeof result !== 'object') return [];

  const rawSubs: any[] = Array.isArray(result.subtitles) ? result.subtitles : [];
  const captions: MovieCaption[] = [];
  for (let i = 0; i < rawSubs.length && captions.length < 12; i++) {
    const sub = rawSubs[i];
    const url = String(sub?.url || sub?.file || '').trim();
    if (!/^https?:\/\//i.test(url)) continue;
    const rawLang = String(sub?.lang || sub?.language || sub?.label || 'en').toLowerCase();
    const isEn = /^(en|eng|english)$/.test(rawLang) || /\benglish\b/.test(rawLang);
    captions.push({
      id: `${providerId}-sub-${i}`,
      url,
      label: `${isEn ? 'English' : rawLang.toUpperCase()} · OpenSubtitles`,
      lang: isEn ? 'en' : rawLang.slice(0, 3),
      source: 'opensubtitles',
      release: providerName,
    });
  }

  const sources: any[] = Array.isArray(result.sources) ? result.sources : [];
  const out: MovieStream[] = [];
  for (const src of sources) {
    const url = String(src?.url || src?.file || '').trim();
    if (!/^https?:\/\//i.test(url) || !isValidMediaUrl(url)) continue;
    const rawQ = String(src?.quality || '').toLowerCase();
    const quality = /4k|2160/.test(rawQ) ? '4K (2160p)' : /1080/.test(rawQ) ? '1080p' : /720/.test(rawQ) ? '720p' : rawQ ? rawQ : undefined;
    const isFile = /\.mp4(\?|$)/i.test(url);
    out.push({
      url,
      type: isFile ? 'file' : 'hls',
      ...(quality ? { quality } : {}),
      provider: providerId,
      providerName,
      englishVerified: true,
      ...(captions.length ? { captions: [...captions] } : {}),
    });
    if (out.length >= 8) break;
  }
  return out;
}

const VIDEASY_NAMED_TASKS: ProviderTask[] = VIDEASY_NAMED_SERVERS.map((def) => {
  const id = `videasy-${def.alias.toLowerCase()}`;
  const name = `Videasy ${def.alias}`;
  return {
    id,
    name,
    timeout: 20000,
    extract: (type, tmdbId, season, episode) => extractVideasyNamed(def, type, tmdbId, season, episode, id, name),
  } as ProviderTask;
});

// ---------- 25 VidNest (Promox) servers ----------
async function extractVidNest(
  route: '/primesrc' | '/flixhq',
  type: 'movie' | 'tv',
  tmdbId: string,
  season: number | string | undefined,
  episode: number | string | undefined,
  providerId: string,
  providerName: string,
  options?: { qualityFilter?: string; embedHost?: string }
): Promise<MovieStream[]> {
  const base = `${route}${promoxPath(type, tmdbId, season, episode)}`;
  const data = await fetchPromoxEndpoint(base);
  if (!data || typeof data !== 'object') return [];

  let payload: any = data;
  let streams: MovieStream[] = [];
  if (options?.embedHost) {
    const host = options.embedHost;
    const embeds = Array.isArray(data.embeds) ? data.embeds : [];
    const hasHost = embeds.some((e: any) => String(e?.host || '').toLowerCase() === host);
    if (hasHost) {
      const sub = await fetchPromoxEndpoint(`${base}?embed=${encodeURIComponent(host)}`);
      if (sub) {
        payload = sub;
        streams = parseGenericPayload(sub, providerId, providerName);
      }
    }
    if (!streams.length) streams = parseGenericPayload(data, providerId, providerName);
  } else {
    streams = parseGenericPayload(data, providerId, providerName);
  }

  if (options?.qualityFilter) {
    const q = options.qualityFilter.toLowerCase();
    const filtered = streams.filter((s) => (s.quality || '').toLowerCase().includes(q));
    if (filtered.length) streams = filtered;
    else if (streams.length && q !== 'auto') return [];
  }
  return streams.map((s) => ({ ...s, provider: providerId, providerName }));
}

const VIDNEST_QUALITY_TASKS: Array<{ suffix: string; label: string; q?: string }> = [
  { suffix: '', label: 'Multi', q: undefined },
  { suffix: '-4k', label: '4K', q: '4k' },
  { suffix: '-1080p', label: '1080p', q: '1080p' },
  { suffix: '-720p', label: '720p', q: '720p' },
  { suffix: '-480p', label: '480p', q: '480p' },
  { suffix: '-auto', label: 'Auto', q: 'auto' },
];

const VIDNEST_HOSTS = [
  'voe', 'luluvdoo', 'vidara', 'doodstream', 'streamtape', 'filemoon', 'streamwish',
  'vidhide', 'vupload', 'mp4upload', 'dailymotion', 'okru', 'vidsrc', 'vidsrc2',
  'embedmaster', 'smashystream', 'vidsrcme', 'vixsrc', 'vidlink',
];

const VIDNEST_TASKS: ProviderTask[] = [
  ...VIDNEST_QUALITY_TASKS.map(({ suffix, label, q }) => {
    const id = `vidnest-primesrc${suffix}`;
    return {
      id,
      name: `VidNest PrimeSrc ${label}`,
      timeout: 14000,
      extract: (type, tmdbId, season, episode) =>
        extractVidNest('/primesrc', type, tmdbId, season, episode, id, `VidNest PrimeSrc ${label}`, { qualityFilter: q }),
    } as ProviderTask;
  }),
  ...VIDNEST_HOSTS.map((host) => {
    const label = host.charAt(0).toUpperCase() + host.slice(1);
    const id = `vidnest-${host}`;
    return {
      id,
      name: `VidNest ${label}`,
      timeout: 14000,
      extract: (type, tmdbId, season, episode) =>
        extractVidNest('/primesrc', type, tmdbId, season, episode, id, `VidNest ${label}`, { embedHost: host }),
    } as ProviderTask;
  }),
];

export const VIDEOASY_VIDNEST_PROVIDERS: ProviderTask[] = [...VIDEASY_NAMED_TASKS, ...VIDEASY_TASKS, ...VIDNEST_TASKS];
export const VIDEOASY_VidNest_SERVERS = VIDEOASY_VIDNEST_PROVIDERS;
