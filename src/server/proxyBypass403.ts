const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const OKHTTP_UA = 'okhttp/4.12.0';

type BypassVariant =
  | 'primary-fetch'
  | 'primary-impit'
  | 'media-origin-impit'
  | 'bare-impit'
  | 'bare-okhttp'
  | 'vidstuck-impit'
  | 'zxcstream-impit'
  | 'cinesrc-impit'
  | 'vidrock-impit'
  | 'relay-corsproxy'
  | 'relay-codetabs'
  | 'relay-allorigins';

interface LearnedHostStrategy {
  at: number;
  variant: BypassVariant;
}

const HOST_STRATEGY_TTL = 25 * 60 * 1000;
const HOST_STRATEGY_MAX = 600;
const hostStrategyCache = new Map<string, LearnedHostStrategy>();

function getHostKey(targetUrl: string): string {
  try {
    return new URL(targetUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function getLearnedVariant(host: string): BypassVariant | null {
  if (!host) return null;
  const hit = hostStrategyCache.get(host);
  if (!hit) return null;
  if (Date.now() - hit.at > HOST_STRATEGY_TTL) {
    hostStrategyCache.delete(host);
    return null;
  }
  return hit.variant;
}

function rememberHostVariant(host: string, variant: BypassVariant): void {
  if (!host) return;
  hostStrategyCache.delete(host);
  hostStrategyCache.set(host, { at: Date.now(), variant });
  if (hostStrategyCache.size > HOST_STRATEGY_MAX) {
    const oldest = hostStrategyCache.keys().next().value;
    if (oldest) hostStrategyCache.delete(oldest);
  }
}

let impitSingletonPromise: Promise<any | null> | null = null;
function getImpitClient(): Promise<any | null> {
  if (typeof process === 'undefined') return Promise.resolve(null);
  if (!impitSingletonPromise) {
    impitSingletonPromise = import('impit')
      .then(({ Impit }) => new Impit({ browser: 'chrome', ignoreTlsErrors: true, timeout: 10000 }))
      .catch(() => null);
  }
  return impitSingletonPromise;
}

function stripRefOrigin(hdrs: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(hdrs)) {
    const low = k.toLowerCase();
    if (low === 'referer' || low === 'origin' || low === 'sec-fetch-site' || low === 'sec-fetch-mode' || low === 'sec-fetch-dest') {
      continue;
    }
    out[k] = v;
  }
  return out;
}

function buildChromeHeaders(base: Record<string, string>, referer?: string, origin?: string): Record<string, string> {
  const out: Record<string, string> = {
    'User-Agent': CHROME_UA,
    Accept: '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Ch-Ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'cross-site',
    ...base,
  };
  if (referer) out['Referer'] = referer;
  if (origin) out['Origin'] = origin;
  return out;
}

async function runSingleVariant(
  variant: BypassVariant,
  targetUrl: string,
  baseHeaders: Record<string, string>,
  signal: AbortSignal,
  impit: any | null
): Promise<{ variant: BypassVariant; response: Response; headersUsed: Record<string, string> } | null> {
  let mediaOrigin = '';
  try {
    mediaOrigin = new URL(targetUrl).origin;
  } catch {}
  const baseNoRef = stripRefOrigin(baseHeaders);
  const rangeHdr = baseHeaders.Range || baseHeaders.range;

  const execFetch = async (
    useImpit: boolean,
    url: string,
    hdrs: Record<string, string>,
    timeoutMs = 7500
  ): Promise<Response | null> => {
    const localCtrl = new AbortController();
    const onAbort = () => localCtrl.abort();
    if (signal.aborted) return null;
    signal.addEventListener('abort', onAbort, { once: true });
    const t = setTimeout(() => localCtrl.abort(), timeoutMs);
    try {
      const client = useImpit && impit ? impit : { fetch };
      const r = (await client.fetch(url, {
        headers: hdrs,
        redirect: 'follow',
        signal: localCtrl.signal,
      })) as Response;
      return r;
    } catch {
      return null;
    } finally {
      clearTimeout(t);
      signal.removeEventListener('abort', onAbort);
    }
  };

  let hdrs = baseHeaders;
  let res: Response | null = null;

  switch (variant) {
    case 'primary-fetch':
      hdrs = baseHeaders;
      res = await execFetch(false, targetUrl, hdrs);
      break;
    case 'primary-impit':
      if (!impit) return null;
      hdrs = buildChromeHeaders(baseHeaders);
      res = await execFetch(true, targetUrl, hdrs);
      break;
    case 'media-origin-impit':
      if (!mediaOrigin) return null;
      hdrs = buildChromeHeaders(baseNoRef, mediaOrigin + '/', mediaOrigin);
      res = await execFetch(Boolean(impit), targetUrl, hdrs);
      break;
    case 'bare-impit':
      hdrs = { 'User-Agent': CHROME_UA, Accept: '*/*', ...(rangeHdr ? { Range: rangeHdr } : {}) };
      res = await execFetch(Boolean(impit), targetUrl, hdrs);
      break;
    case 'bare-okhttp':
      hdrs = { 'User-Agent': OKHTTP_UA, Accept: '*/*', ...(rangeHdr ? { Range: rangeHdr } : {}) };
      res = await execFetch(false, targetUrl, hdrs);
      break;
    case 'vidstuck-impit':
      hdrs = buildChromeHeaders(baseNoRef, 'https://vidstuck.cc/', 'https://vidstuck.cc');
      res = await execFetch(Boolean(impit), targetUrl, hdrs, 5500);
      break;
    case 'zxcstream-impit':
      hdrs = buildChromeHeaders(baseNoRef, 'https://zxcstream.cc/', 'https://zxcstream.cc');
      res = await execFetch(Boolean(impit), targetUrl, hdrs, 5500);
      break;
    case 'cinesrc-impit':
      hdrs = buildChromeHeaders(baseNoRef, 'https://cinesrc.st/', 'https://cinesrc.st');
      res = await execFetch(Boolean(impit), targetUrl, hdrs, 5500);
      break;
    case 'vidrock-impit':
      hdrs = buildChromeHeaders(baseNoRef, 'https://vidrock.net/', 'https://vidrock.net');
      res = await execFetch(Boolean(impit), targetUrl, hdrs, 5500);
      break;
    case 'relay-corsproxy':
      hdrs = { 'User-Agent': CHROME_UA, Accept: '*/*' };
      res = await execFetch(false, `https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`, hdrs, 5000);
      break;
    case 'relay-codetabs':
      hdrs = { 'User-Agent': CHROME_UA, Accept: '*/*' };
      res = await execFetch(false, `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`, hdrs, 5000);
      break;
    case 'relay-allorigins':
      hdrs = { 'User-Agent': CHROME_UA, Accept: '*/*' };
      res = await execFetch(false, `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`, hdrs, 5000);
      break;
  }

  if (!res) return null;
  if (res.ok) {
    return { variant, response: res, headersUsed: hdrs };
  }
  res.body?.cancel?.().catch(() => {});
  return null;
}

async function raceVariants(
  variants: BypassVariant[],
  targetUrl: string,
  baseHeaders: Record<string, string>,
  parentSignal: AbortSignal,
  impit: any | null
): Promise<{ variant: BypassVariant; response: Response; headersUsed: Record<string, string> } | null> {
  if (!variants.length || parentSignal.aborted) return null;
  const raceCtrl = new AbortController();
  const onParentAbort = () => raceCtrl.abort();
  parentSignal.addEventListener('abort', onParentAbort, { once: true });

  return new Promise((resolve) => {
    let remaining = variants.length;
    let won = false;
    for (const v of variants) {
      runSingleVariant(v, targetUrl, baseHeaders, raceCtrl.signal, impit)
        .then((hit) => {
          if (hit && !won) {
            won = true;
            raceCtrl.abort();
            parentSignal.removeEventListener('abort', onParentAbort);
            resolve(hit);
            return;
          }
          hit?.response?.body?.cancel?.().catch(() => {});
          remaining -= 1;
          if (!won && remaining === 0) {
            parentSignal.removeEventListener('abort', onParentAbort);
            resolve(null);
          }
        })
        .catch(() => {
          remaining -= 1;
          if (!won && remaining === 0) {
            parentSignal.removeEventListener('abort', onParentAbort);
            resolve(null);
          }
        });
    }
  });
}

export async function fetchWithFast403Bypass(
  targetUrl: string,
  baseHeaders: Record<string, string>,
  signal: AbortSignal
): Promise<{ response: Response | null; headersUsed: Record<string, string>; bypassedVia?: BypassVariant }> {
  const host = getHostKey(targetUrl);
  const impit = await getImpitClient();
  const learned = getLearnedVariant(host);

  // Fast Path: use learned winning bypass for this CDN host first
  const firstVariant: BypassVariant = learned || 'primary-fetch';
  let directAttempt = await runSingleVariant(firstVariant, targetUrl, baseHeaders, signal, impit);
  if (directAttempt) {
    return {
      response: directAttempt.response,
      headersUsed: directAttempt.headersUsed,
      bypassedVia: firstVariant,
    };
  }
  if (signal.aborted) return { response: null, headersUsed: baseHeaders };

  if (learned && learned !== 'primary-fetch') {
    hostStrategyCache.delete(host);
    directAttempt = await runSingleVariant('primary-fetch', targetUrl, baseHeaders, signal, impit);
    if (directAttempt) {
      return { response: directAttempt.response, headersUsed: directAttempt.headersUsed };
    }
  }
  if (signal.aborted) return { response: null, headersUsed: baseHeaders };

  // Wave A: Simultaneous TLS-impersonation + header rotation race
  const waveAVariants: BypassVariant[] = [
    'primary-impit',
    'media-origin-impit',
    'bare-impit',
    'bare-okhttp',
    'vidstuck-impit',
    'zxcstream-impit',
    'cinesrc-impit',
    'vidrock-impit',
  ].filter((v): v is BypassVariant => v !== firstVariant);

  const waveAHit = await raceVariants(waveAVariants, targetUrl, baseHeaders, signal, impit);
  if (waveAHit) {
    rememberHostVariant(host, waveAHit.variant);
    return {
      response: waveAHit.response,
      headersUsed: waveAHit.headersUsed,
      bypassedVia: waveAHit.variant,
    };
  }
  if (signal.aborted) return { response: null, headersUsed: baseHeaders };

  // Wave B: Fast parallel external CORS relay bypass when CDN blocks datacenter IPs (403)
  const relayVariants: BypassVariant[] = ['relay-corsproxy', 'relay-codetabs', 'relay-allorigins'];
  const relayHit = await raceVariants(relayVariants, targetUrl, baseHeaders, signal, impit);
  if (relayHit) {
    rememberHostVariant(host, relayHit.variant);
    return {
      response: relayHit.response,
      headersUsed: relayHit.headersUsed,
      bypassedVia: relayHit.variant,
    };
  }

  return { response: null, headersUsed: baseHeaders };
}
