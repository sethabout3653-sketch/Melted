// Tidal artist image resolver (client-credentials OAuth against TIDAL Web API v1).
// Works in both Node (Express server) and Cloudflare Workers.
//
// Required env for Tidal lookups:
//   TIDAL_CLIENT_ID, TIDAL_CLIENT_SECRET  (optional: TIDAL_COUNTRY, defaults to US)
// Optional: TIDAL_ACCESS_TOKEN can be supplied directly to skip the token exchange.

export interface TidalEnv {
  TIDAL_CLIENT_ID?: string;
  TIDAL_CLIENT_SECRET?: string;
  TIDAL_COUNTRY?: string;
  TIDAL_ACCESS_TOKEN?: string;
}

function readTidalEnv(env: TidalEnv | undefined, key: keyof TidalEnv): string {
  const fromEnv = env?.[key];
  if (fromEnv !== undefined && fromEnv !== null && String(fromEnv).trim() !== '') {
    return String(fromEnv).trim();
  }
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return String(process.env[key]).trim();
  }
  return '';
}

let tokenCache: { token: string; expiresAt: number } | null = null;
let tokenPending: Promise<string | null> | null = null;

async function getTidalAccessToken(env?: TidalEnv): Promise<string | null> {
  const direct = readTidalEnv(env, 'TIDAL_ACCESS_TOKEN');
  if (direct) return direct;

  const clientId = readTidalEnv(env, 'TIDAL_CLIENT_ID');
  const clientSecret = readTidalEnv(env, 'TIDAL_CLIENT_SECRET');
  if (!clientId || !clientSecret) return null;

  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;
  if (tokenPending) return tokenPending;

  tokenPending = (async () => {
    try {
      const pair = `${clientId}:${clientSecret}`;
      const basic =
        typeof Buffer !== 'undefined'
          ? Buffer.from(pair, 'utf8').toString('base64')
          : btoa(pair);
      const res = await fetch('https://auth.tidal.com/v1/oauth2/token', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: 'grant_type=client_credentials',
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { access_token?: string; expires_in?: number };
      if (!data?.access_token) return null;
      const ttlSec = Math.max(300, Number(data.expires_in) || 3600);
      tokenCache = { token: data.access_token, expiresAt: Date.now() + ttlSec * 1000 };
      return data.access_token;
    } catch {
      return null;
    } finally {
      tokenPending = null;
    }
  })();
  return tokenPending;
}

const pictureCache = new Map<string, string | null>();
const MISS_TTL_MS = 10 * 60_000;
const missUntil = new Map<string, number>();
const MAX_CACHE_ENTRIES = 800;

function cachePicture(key: string, value: string | null): void {
  if (pictureCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = pictureCache.keys().next().value;
    if (oldest !== undefined) pictureCache.delete(oldest);
  }
  if (value) {
    missUntil.delete(key);
    pictureCache.set(key, value);
  } else {
    missUntil.set(key, Date.now() + MISS_TTL_MS);
  }
}

function normName(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractArtistItems(data: any): any[] {
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.artists?.items)) return data.artists.items;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

async function searchTidalArtists(name: string, token: string, country: string): Promise<any[]> {
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  const endpoints = [
    `https://api.tidal.com/v1/search/artists?query=${encodeURIComponent(name)}&limit=5&countryCode=${encodeURIComponent(country)}`,
    `https://api.tidal.com/v1/search?query=${encodeURIComponent(name)}&limit=5&types=ARTISTS&countryCode=${encodeURIComponent(country)}`,
  ];
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, { headers, signal: AbortSignal.timeout(6000) });
      if (!res.ok) continue;
      const items = extractArtistItems(await res.json());
      if (items.length > 0) return items;
    } catch {
      // try next endpoint shape
    }
  }
  return [];
}

/**
 * Look up an artist's picture on Tidal and return the 750x750 image URL, or null if unavailable.
 */
export async function getTidalArtistPicture(artistName: string, env?: TidalEnv): Promise<string | null> {
  const name = String(artistName || '').trim().slice(0, 160);
  if (!name) return null;
  const key = name.toLowerCase();

  if (pictureCache.has(key)) return pictureCache.get(key) ?? null;
  const until = missUntil.get(key);
  if (until && until > Date.now()) return null;

  const token = await getTidalAccessToken(env);
  if (!token) return null;

  const country = readTidalEnv(env, 'TIDAL_COUNTRY') || 'US';
  try {
    const items = await searchTidalArtists(name, token, country);
    if (items.length === 0) {
      // Token may have expired or been revoked; drop it so the next call refreshes.
      if (tokenCache?.token === token) tokenCache = null;
      return null;
    }
    const target = normName(name);
    const best =
      items.find((it) => normName(String(it?.name || '')) === target) ||
      items.find((it) => {
        const n = normName(String(it?.name || ''));
        return n && target && (n.includes(target) || target.includes(n));
      });
    const picture = best?.picture ? String(best.picture).trim() : '';
    if (!picture) {
      cachePicture(key, null);
      return null;
    }
    const url = `https://resources.tidal.com/images/${picture.replace(/-/g, '/')}/750x750.jpg`;
    cachePicture(key, url);
    return url;
  } catch {
    return null;
  }
}

/**
 * Resolve Tidal artist pictures for several names with bounded concurrency.
 * Returns a map of original name -> image URL.
 */
export async function getTidalArtistPictures(
  artistNames: string[],
  env?: TidalEnv,
  concurrency = 6
): Promise<Record<string, string>> {
  const unique = Array.from(new Set((artistNames || []).map((n) => String(n || '').trim()).filter(Boolean)));
  const out: Record<string, string> = {};
  if (unique.length === 0) return out;

  let cursor = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, concurrency), unique.length) }, async () => {
    while (cursor < unique.length) {
      const idx = cursor++;
      const name = unique[idx];
      const url = await getTidalArtistPicture(name, env).catch(() => null);
      if (url) out[name] = url;
    }
  });
  await Promise.all(workers);
  return out;
}
