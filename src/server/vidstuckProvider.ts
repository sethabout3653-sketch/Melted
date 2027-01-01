import crypto from 'node:crypto';
import {
  fastFetch,
  isSuspectHscowCamUrl,
  isValidMediaUrl,
  resolveNumericTmdbId,
  SCRAPER_UA,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './providers';

const VIDSTUCK_ORIGINS = ['https://vidstuck.cc', 'https://vidstuck.st', 'https://zxcstream.cc'];

const TERRORBLADE_KEY = '7f4c9e2a81d63b05c4f7a9e8126d3b50e1a8c7f23d9465ab0c6e9f1d4a7b832c';
const LINK_AES_KEY = '33f073c55f6d79123165c2153a4cd578';

const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';

function getTmdbKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY || TMDB_DEFAULT_KEY;
    }
  } catch {}
  return TMDB_DEFAULT_KEY;
}

interface VidstuckMeta {
  tmdbId: string;
  mediaType: 'movie' | 'tv';
  title: string;
  year: string;
  date: string;
  latestDate?: string;
  imdbId?: string;
}

const metaCache = new Map<string, { at: number; meta: VidstuckMeta }>();

async function resolveVidstuckMeta(
  type: 'movie' | 'tv',
  rawId: string,
  season?: number | string,
  episode?: number | string
): Promise<VidstuckMeta | null> {
  const tmdbId = await resolveNumericTmdbId(type, rawId);
  if (!tmdbId) return null;

  const s = type === 'tv' ? Math.max(1, Number(season) || 1) : 1;
  const e = type === 'tv' ? Math.max(1, Number(episode) || 1) : 1;
  const cacheKey = `${type}:${tmdbId}:${type === 'tv' ? `${s}:${e}` : ''}`;
  const hit = metaCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 3600_000) return hit.meta;

  const apiKey = getTmdbKey();
  try {
    if (type === 'movie') {
      const r = await fetch(
        `https://api.themoviedb.org/3/movie/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
        { headers: { 'User-Agent': SCRAPER_UA }, signal: AbortSignal.timeout(5500) }
      );
      if (r.ok) {
        const d: any = await r.json().catch(() => null);
        const date = String(d?.release_date || '2024-01-01');
        const meta: VidstuckMeta = {
          tmdbId,
          mediaType: 'movie',
          title: String(d?.title || d?.original_title || `Movie ${tmdbId}`),
          year: date.slice(0, 4) || '2024',
          date,
          ...(d?.external_ids?.imdb_id || d?.imdb_id
            ? { imdbId: String(d?.external_ids?.imdb_id || d?.imdb_id) }
            : {}),
        };
        metaCache.set(cacheKey, { at: Date.now(), meta });
        return meta;
      }
    } else {
      const [showRes, epRes] = await Promise.all([
        fetch(
          `https://api.themoviedb.org/3/tv/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&append_to_response=external_ids`,
          { headers: { 'User-Agent': SCRAPER_UA }, signal: AbortSignal.timeout(5500) }
        ),
        fetch(
          `https://api.themoviedb.org/3/tv/${encodeURIComponent(tmdbId)}/season/${s}/episode/${e}?api_key=${encodeURIComponent(apiKey)}`,
          { headers: { 'User-Agent': SCRAPER_UA }, signal: AbortSignal.timeout(5500) }
        ).catch(() => null),
      ]);
      if (showRes.ok) {
        const d: any = await showRes.json().catch(() => null);
        const ep: any = epRes && epRes.ok ? await epRes.json().catch(() => null) : null;
        const firstAir = String(d?.first_air_date || '2024-01-01');
        const epAir = String(ep?.air_date || d?.last_air_date || firstAir);
        const meta: VidstuckMeta = {
          tmdbId,
          mediaType: 'tv',
          title: String(d?.name || d?.original_name || `Show ${tmdbId}`),
          year: firstAir.slice(0, 4) || '2024',
          date: firstAir,
          latestDate: epAir,
          ...(d?.external_ids?.imdb_id ? { imdbId: String(d.external_ids.imdb_id) } : {}),
        };
        metaCache.set(cacheKey, { at: Date.now(), meta });
        return meta;
      }
    }
  } catch {}

  return {
    tmdbId,
    mediaType: type,
    title: `${type === 'tv' ? 'Show' : 'Movie'} ${tmdbId}`,
    year: '2024',
    date: '2024-01-01',
    ...(type === 'tv' ? { latestDate: '2024-01-01' } : {}),
  };
}

function evpBytesToKey(password: Buffer, salt: Buffer): { key: Buffer; iv: Buffer } {
  let d = Buffer.alloc(0);
  let last = Buffer.alloc(0);
  while (d.length < 48) {
    last = crypto.createHash('md5').update(Buffer.concat([last, password, salt])).digest();
    d = Buffer.concat([d, last]);
  }
  return { key: d.subarray(0, 32), iv: d.subarray(32, 48) };
}

function cryptoJsEncrypt(plaintext: string, passphrase: string): string {
  const salt = crypto.randomBytes(8);
  const { key, iv } = evpBytesToKey(Buffer.from(passphrase, 'utf8'), salt);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from('Salted__'), salt, ct]).toString('base64');
}

function decryptVidstuckLink(enc: string): string {
  const s = String(enc || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s;
  try {
    if (s.startsWith('v3_')) {
      const raw = Buffer.from(s.slice(3), 'base64');
      if (raw.length < 17) return '';
      const iv = raw.subarray(0, 16);
      const ct = raw.subarray(16);
      const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(LINK_AES_KEY, 'utf8'), iv);
      return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
    }
    const raw = Buffer.from(s, 'base64');
    if (raw.subarray(0, 8).toString('utf8') === 'Salted__') {
      const salt = raw.subarray(8, 16);
      const ct = raw.subarray(16);
      const { key, iv } = evpBytesToKey(Buffer.from(LINK_AES_KEY, 'utf8'), salt);
      const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
      return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
    }
  } catch {}
  return '';
}

async function fetchVidstuckTechies(
  base: string,
  meta: VidstuckMeta,
  serverPath: string,
  season?: number | string,
  episode?: number | string
): Promise<{ token: string; ts: number | string; sessionId: string } | null> {
  const isTV = meta.mediaType === 'tv';
  const s = isTV ? Math.max(1, Number(season) || 1) : undefined;
  const e = isTV ? Math.max(1, Number(episode) || 1) : undefined;
  const referer = isTV
    ? `${base}/tv/${meta.tmdbId}/${s}/${e}`
    : `${base}/movie/${meta.tmdbId}`;

  const terrorbladePayload: Record<string, any> = {
    id: meta.tmdbId,
    media_type: meta.mediaType,
    path: serverPath,
    ...(isTV ? { season: s, episode: e } : {}),
  };

  const body: Record<string, any> = {
    a8f31c9e72d64b01252333b1: meta.tmdbId,
    '2e445e19d234a332337b54812c610': meta.mediaType,
    c8a35f7e23a3c6e73429223d531012: serverPath,
    terrorblade: cryptoJsEncrypt(JSON.stringify(terrorbladePayload), TERRORBLADE_KEY),
    ...(isTV
      ? {
          '3e8a51d3cf4ef722393c41210': s,
          f1c74b92815a7293b640d12: e,
        }
      : {}),
  };

  const resp = await fastFetch(`${base}/backend/techies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Referer: referer,
      Origin: base,
      'User-Agent': SCRAPER_UA,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4500),
  }).catch(() => null);

  if (!resp || !resp.ok) return null;
  const data: any = await resp.json().catch(() => null);
  if (!data?.token || !data?.sessionId) return null;
  return data;
}

const captionsCache = new Map<string, { at: number; promise: Promise<MovieCaption[]> }>();

function fetchVidstuckCaptions(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieCaption[]> {
  const key = `${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  const hit = captionsCache.get(key);
  if (hit && Date.now() - hit.at < 120_000) return hit.promise;
  const p = (async (): Promise<MovieCaption[]> => {
    try {
      const meta = await resolveVidstuckMeta(type, tmdbId, season, episode);
      if (!meta) return [];
      const base = VIDSTUCK_ORIGINS[0];
      const tech = await fetchVidstuckTechies(base, meta, 'subtitle', season, episode);
      if (!tech) return [];
      const isTV = meta.mediaType === 'tv';
      const s = Math.max(1, Number(season) || 1);
      const e = Math.max(1, Number(episode) || 1);
      const qs = new URLSearchParams({
        a8f31c9e72d64b01252333b1: meta.tmdbId,
        '2e445e19d234a332337b54812c610': meta.mediaType,
        c8a35f7e23a3c6e73429223d531012: 'subtitle',
        '7c4e91b2d8f53603ae1218f306': String(tech.ts),
        e2a76d4c91b384d212c523b8406: tech.token,
        '9f3b72d1c6e532923e4123c6583f20': meta.title,
        b6d28f41a94704962b31012: meta.year,
        a4d821e9f46c8154e7223012: meta.date,
      });
      if (isTV) {
        qs.set('3e8a51d3cf4ef722393c41210', String(s));
        qs.set('f1c74b92815a7293b640d12', String(e));
      }
      const r = await fastFetch(`${base}/backend/subtitle?${qs.toString()}`, {
        headers: { Referer: `${base}/`, Origin: base, 'User-Agent': SCRAPER_UA },
        signal: AbortSignal.timeout(5000),
      });
      if (!r.ok) return [];
      const j: any = await r.json().catch(() => null);
      const raw = Array.isArray(j?.captions) ? j.captions : [];
      return raw
        .filter((c: any) => isValidMediaUrl(c?.url || c?.file))
        .slice(0, 15)
        .map((c: any, idx: number) => ({
          id: String(c.id || `vidstuck-cap-${idx}`),
          url: String(c.url || c.file),
          label: String(c.label || c.language || c.lang || 'Subtitle'),
          lang: String(c.lang || c.srclang || c.language || 'en').toLowerCase().slice(0, 3),
          source: 'vidstuck',
        }));
    } catch {
      return [];
    }
  })();
  captionsCache.set(key, { at: Date.now(), promise: p });
  return p;
}

const serverResultCache = new Map<string, { at: number; promise: Promise<MovieStream[]> }>();

function raceFirstStreams(tasks: Array<() => Promise<MovieStream[]>>): Promise<MovieStream[]> {
  if (!tasks.length) return Promise.resolve([]);
  return new Promise<MovieStream[]>((resolve) => {
    let remaining = tasks.length;
    let settled = false;
    for (const run of tasks) {
      Promise.resolve()
        .then(run)
        .then((res) => {
          if (!settled && Array.isArray(res) && res.length > 0) {
            settled = true;
            resolve(res);
            return;
          }
          remaining -= 1;
          if (!settled && remaining === 0) resolve([]);
        })
        .catch(() => {
          remaining -= 1;
          if (!settled && remaining === 0) resolve([]);
        });
    }
  });
}

async function fetchVidstuckOrigin(
  base: string,
  meta: VidstuckMeta,
  serverPath: string,
  providerId: string,
  providerName: string,
  type: 'movie' | 'tv',
  s: number,
  e: number,
  captionsPromise: Promise<MovieCaption[]>
): Promise<MovieStream[]> {
  try {
    const tech = await fetchVidstuckTechies(base, meta, serverPath, s, e);
    if (!tech) return [];

    const qs = new URLSearchParams({
      a8f31c9e72d64b01252333b1: meta.tmdbId,
      c8a35f7e23a3c6e73429223d531012: serverPath,
      '2e445e19d234a332337b54812c610': meta.mediaType,
      '7c4e91b2d8f53603ae1218f306': String(tech.ts),
      e2a76d4c91b384d212c523b8406: tech.token,
      '9f3b72d1c6e532923e4123c6583f20': meta.title,
      b6d28f41a94704962b31012: meta.year,
      a4d821e9f46c8154e7223012: meta.date,
    });
    qs.set('sessionId', tech.sessionId);
    if (meta.mediaType === 'tv') {
      qs.set('3e8a51d3cf4ef722393c41210', String(s));
      qs.set('f1c74b92815a7293b640d12', String(e));
      if (meta.latestDate) qs.set('d04341a6e9d334233512c728f410', meta.latestDate);
    }
    if (meta.imdbId) {
      qs.set('6d2f9153a34d1f8223e3745c1210', meta.imdbId);
    }

    const referer =
      meta.mediaType === 'tv' ? `${base}/tv/${meta.tmdbId}/${s}/${e}` : `${base}/movie/${meta.tmdbId}`;

    const resp = await fastFetch(`${base}/backend/servers/${encodeURIComponent(serverPath)}?${qs.toString()}`, {
      headers: {
        'x-media-origin': 'streamgate\u00a0',
        'x-player-source': 'videngine\u00a0',
        Referer: referer,
        Origin: base,
        'User-Agent': SCRAPER_UA,
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!resp.ok) return [];

    const data: any = await resp.json().catch(() => null);
    const links = Array.isArray(data?.links) ? data.links : [];
    if (!links.length) return [];

    const captions = await captionsPromise;
    const out: MovieStream[] = [];
    const seen = new Set<string>();

    const decodedLinks = links
      .map((item: any) => {
        const rawDec = decryptVidstuckLink(item?.link || item?.url || '');
        if (!rawDec) return null;
        let resolved = rawDec.trim();
        if (resolved.startsWith('/')) resolved = base + resolved;
        return {
          url: resolved,
          rawType: String(item?.type || '').toLowerCase(),
          resolution: Number(item?.resolution) || 0,
        };
      })
      .filter((x: any): x is { url: string; rawType: string; resolution: number } =>
        Boolean(x && isValidMediaUrl(x.url) && !isSuspectHscowCamUrl(x.url))
      )
      .sort((a: any, b: any) => b.resolution - a.resolution);

    for (const item of decodedLinks) {
      if (seen.has(item.url)) continue;
      let resolvedUrl = item.url;
      let resolvedType = item.rawType;
      if (item.rawType === 'dash' || /\.mpd(\?|$)/i.test(item.url)) {
        const mpdText = await fastFetch(item.url, {
          headers: { Referer: referer, Origin: base, 'User-Agent': SCRAPER_UA },
          signal: AbortSignal.timeout(3500),
        })
          .then((mr) => (mr.ok ? mr.text() : ''))
          .catch(() => '');
        const baseMp4 = mpdText.match(/<BaseURL>\s*(https?:\/\/[^<]+\.(?:mp4|m3u8)[^<]*)\s*<\/BaseURL>/i)?.[1];
        if (!baseMp4) continue;
        resolvedUrl = baseMp4.trim();
        resolvedType = /\.m3u8/i.test(resolvedUrl) ? 'hls' : 'mp4';
      }
      seen.add(resolvedUrl);

      const isMp4 = resolvedType === 'mp4' || /\.(mp4|mkv|webm)(\?|$)/i.test(resolvedUrl);
      const quality =
        item.resolution >= 2160
          ? '4K (2160p)'
          : item.resolution >= 1080
            ? '1080p'
            : item.resolution >= 720
              ? '720p'
              : item.resolution > 0
                ? `${item.resolution}p`
                : serverPath === 'milkyway'
                  ? '1080p'
                  : undefined;

      let headers: Record<string, string | null> = { Referer: base + '/', Origin: base };
      try {
        if (/\.hakunaymatata\.com$/i.test(new URL(resolvedUrl).hostname)) {
          headers = { 'User-Agent': 'okhttp/4.12.0', Referer: null, Origin: null };
        }
      } catch {}

      out.push({
        url: resolvedUrl,
        type: isMp4 ? 'file' : 'hls',
        ...(quality ? { quality } : {}),
        provider: providerId,
        providerName,
        headers,
        englishVerified: true,
        ...(captions.length ? { captions } : {}),
      });
    }

    if (out.length) {
      console.info(`[vidstuck] ${providerId} (${serverPath}) resolved ${out.length} stream(s) via ${base}`);
    }
    return out;
  } catch {
    return [];
  }
}

async function scrapeVidstuckSingleServerRaw(
  serverPath: string,
  providerId: string,
  providerName: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const cacheKey = `${serverPath}:${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  const hit = serverResultCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 45_000) {
    return hit.promise.then((list) =>
      list.map((item) => ({ ...item, provider: providerId, providerName }))
    );
  }

  const work = (async (): Promise<MovieStream[]> => {
    const meta = await resolveVidstuckMeta(type, tmdbId, season, episode);
    if (!meta) return [];
    const s = Math.max(1, Number(season) || 1);
    const e = Math.max(1, Number(episode) || 1);
    const captionsPromise = fetchVidstuckCaptions(type, meta.tmdbId, s, e).catch(() => [] as MovieCaption[]);
    const res = await raceFirstStreams(
      VIDSTUCK_ORIGINS.map(
        (base) => () =>
          fetchVidstuckOrigin(base, meta, serverPath, providerId, providerName, type, s, e, captionsPromise)
      )
    );
    if (!res.length) {
      serverResultCache.delete(cacheKey);
    }
    return res;
  })().catch(() => {
    serverResultCache.delete(cacheKey);
    return [];
  });

  serverResultCache.set(cacheKey, { at: Date.now(), promise: work });
  if (serverResultCache.size > 200) {
    const oldest = serverResultCache.keys().next().value;
    if (oldest) serverResultCache.delete(oldest);
  }
  return work;
}

async function scrapeVidstuckSingleServer(
  serverPath: string,
  providerId: string,
  providerName: string,
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const direct = await scrapeVidstuckSingleServerRaw(
    serverPath, providerId, providerName, type, tmdbId, season, episode
  );
  if (direct.length) return direct;

  // Always fall back to the original working VidStuck Orion / Atlas / MilkyWay / Daedalus nodes
  const fallbackNodes = ['orion', 'atlas', 'milkyway', 'daedalus'].filter((n) => n !== serverPath);
  const rescued = await raceFirstStreams(
    fallbackNodes.map(
      (node) => () =>
        scrapeVidstuckSingleServerRaw(node, providerId, providerName, type, tmdbId, season, episode)
    )
  );
  return rescued.map((s) => ({ ...s, provider: providerId, providerName }));
}

async function scrapeVidstuckMain(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<MovieStream[]> {
  const internalServers: Array<[string, string, string]> = [
    ['orion', 'vidstuck-orion', 'VidStuck Orion (4K/1080p)'],
    ['atlas', 'vidstuck-atlas', 'VidStuck Atlas'],
    ['milkyway', 'vidstuck-milkyway', 'VidStuck Milky Way 4K'],
    ['ursa', 'vidstuck-ursa', 'VidStuck Ursa'],
    ['daedalus', 'vidstuck-daedalus', 'VidStuck Daedalus'],
    ['andromeda', 'vidstuck-andromeda', 'VidStuck Andromeda'],
    ['icarus', 'vidstuck-icarus', 'ZXCStream Icarus'],
    ['berkas', 'vidstuck-berkas', 'ZXCStream Berkas'],
    ['athena', 'vidstuck-athena', 'ZXCStream Athena'],
  ];

  const batches = await Promise.all(
    internalServers.map(([srv, id, label]) =>
      scrapeVidstuckSingleServer(srv, id, label, type, tmdbId, season, episode).catch(() => [])
    )
  );
  return batches.flat();
}

export const VIDSTUCK_PROVIDERS: ProviderTask[] = [
  {
    id: 'vidstuck',
    name: 'VidStuck (4K/1080p)',
    timeout: 12000,
    extract: scrapeVidstuckMain,
  },
  {
    id: 'vidstuck-orion',
    name: 'VidStuck Orion (4K/1080p)',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('orion', 'vidstuck-orion', 'VidStuck Orion', type, tmdbId, season, episode),
  },
  {
    id: 'vidstuck-daedalus',
    name: 'VidStuck Daedalus',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('daedalus', 'vidstuck-daedalus', 'VidStuck Daedalus', type, tmdbId, season, episode),
  },
  {
    id: 'vidstuck-atlas',
    name: 'VidStuck Atlas',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('atlas', 'vidstuck-atlas', 'VidStuck Atlas', type, tmdbId, season, episode),
  },
  {
    id: 'vidstuck-milkyway',
    name: 'VidStuck Milky Way 4K',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('milkyway', 'vidstuck-milkyway', 'VidStuck Milky Way 4K', type, tmdbId, season, episode),
  },
  {
    id: 'vidstuck-andromeda',
    name: 'VidStuck Andromeda',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('andromeda', 'vidstuck-andromeda', 'VidStuck Andromeda', type, tmdbId, season, episode),
  },
  {
    id: 'vidstuck-ursa',
    name: 'VidStuck Ursa',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('ursa', 'vidstuck-ursa', 'VidStuck Ursa', type, tmdbId, season, episode),
  },
  {
    id: 'vidstuck-aquarius',
    name: 'VidStuck Aquarius',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('aquarius', 'vidstuck-aquarius', 'VidStuck Aquarius', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream',
    name: 'ZXCStream (VidStuck 4K)',
    timeout: 12000,
    extract: scrapeVidstuckMain,
  },
  {
    id: 'zxcstream-orion',
    name: 'ZXCStream Orion 4K',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('orion', 'zxcstream-orion', 'ZXCStream Orion', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream-atlas',
    name: 'ZXCStream Atlas',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('atlas', 'zxcstream-atlas', 'ZXCStream Atlas', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream-daedalus',
    name: 'ZXCStream Daedalus',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('daedalus', 'zxcstream-daedalus', 'ZXCStream Daedalus', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream-icarus',
    name: 'ZXCStream Icarus',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('icarus', 'zxcstream-icarus', 'ZXCStream Icarus', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream-berkas',
    name: 'ZXCStream Berkas',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('berkas', 'zxcstream-berkas', 'ZXCStream Berkas', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream-athena',
    name: 'ZXCStream Athena',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('athena', 'zxcstream-athena', 'ZXCStream Athena', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream-milkyway',
    name: 'ZXCStream Milky Way 4K',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('milkyway', 'zxcstream-milkyway', 'ZXCStream Milky Way 4K', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream-ursa',
    name: 'ZXCStream Ursa',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('ursa', 'zxcstream-ursa', 'ZXCStream Ursa', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream-andromeda',
    name: 'ZXCStream Andromeda',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('andromeda', 'zxcstream-andromeda', 'ZXCStream Andromeda', type, tmdbId, season, episode),
  },
  {
    id: 'zxcstream-aquarius',
    name: 'ZXCStream Aquarius',
    timeout: 11000,
    extract: (type, tmdbId, season, episode) =>
      scrapeVidstuckSingleServer('aquarius', 'zxcstream-aquarius', 'ZXCStream Aquarius', type, tmdbId, season, episode),
  },
];
