import { isValidMediaUrl, isEnglishLanguageTag, isSuspectHscowCamUrl, type MovieStream, type ProviderTask } from './providers';
import { vidrockExtractRaw, vidzeeExtractRaw } from './x8rrExtractors';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const VIDROCK_25_SPECS: Array<{ id: string; name: string; keyword: string; qualityHint?: string }> = [
  { id: 'vr50-astra', name: 'VidRock Astra Ultra', keyword: 'astra' },
  { id: 'vr50-nova', name: 'VidRock Nova Stream', keyword: 'nova' },
  { id: 'vr50-atlas', name: 'VidRock Atlas Turbo', keyword: 'atlas' },
  { id: 'vr50-titan', name: 'VidRock Titan 4K', keyword: 'titan' },
  { id: 'vr50-orion', name: 'VidRock Orion Direct', keyword: 'orion' },
  { id: 'vr50-vortex', name: 'VidRock Vortex', keyword: 'vortex' },
  { id: 'vr50-nebula', name: 'VidRock Nebula', keyword: 'nebula' },
  { id: 'vr50-aurora', name: 'VidRock Aurora', keyword: 'aurora' },
  { id: 'vr50-zenith', name: 'VidRock Zenith', keyword: 'zenith' },
  { id: 'vr50-helix', name: 'VidRock Helix', keyword: 'helix' },
  { id: 'vr50-omega', name: 'VidRock Omega', keyword: 'omega' },
  { id: 'vr50-eclipse', name: 'VidRock Eclipse', keyword: 'eclipse' },
  { id: 'vr50-hyperion', name: 'VidRock Hyperion 4K', keyword: 'hyperion' },
  { id: 'vr50-solaris', name: 'VidRock Solaris', keyword: 'solaris' },
  { id: 'vr50-vega', name: 'VidRock Vega', keyword: 'vega' },
  { id: 'vr50-polaris', name: 'VidRock Polaris', keyword: 'polaris' },
  { id: 'vr50-krypton', name: 'VidRock Krypton', keyword: 'krypton' },
  { id: 'vr50-quantum', name: 'VidRock Quantum', keyword: 'quantum' },
  { id: 'vr50-draco', name: 'VidRock Draco', keyword: 'draco' },
  { id: 'vr50-lyra', name: 'VidRock Lyra', keyword: 'lyra' },
  { id: 'vr50-sirius', name: 'VidRock Sirius', keyword: 'sirius' },
  { id: 'vr50-altair', name: 'VidRock Altair', keyword: 'altair' },
  { id: 'vr50-rigel', name: 'VidRock Rigel', keyword: 'rigel' },
  { id: 'vr50-1080p', name: 'VidRock 1080p Pro', keyword: '1080', qualityHint: '1080' },
  { id: 'vr50-4k', name: 'VidRock 4K UHD', keyword: '4k', qualityHint: '4k' },
];

const VIDZEE_25_SPECS: Array<{ id: string; name: string; serverParam: string; qualityHint?: string }> = [
  { id: 'vz50-core-1', name: 'VidZee Core 1', serverParam: '1' },
  { id: 'vz50-core-2', name: 'VidZee Core 2', serverParam: '2' },
  { id: 'vz50-core-3', name: 'VidZee Core 3', serverParam: '3' },
  { id: 'vz50-core-4', name: 'VidZee Core 4', serverParam: '4' },
  { id: 'vz50-core-5', name: 'VidZee Core 5', serverParam: '5' },
  { id: 'vz50-core-6', name: 'VidZee Core 6', serverParam: '6' },
  { id: 'vz50-core-7', name: 'VidZee Core 7', serverParam: '7' },
  { id: 'vz50-core-8', name: 'VidZee Core 8', serverParam: '8' },
  { id: 'vz50-core-9', name: 'VidZee Core 9', serverParam: '9' },
  { id: 'vz50-core-10', name: 'VidZee Core 10', serverParam: '10' },
  { id: 'vz50-v6-en', name: 'VidZee V6 English', serverParam: 'v6:English' },
  { id: 'vz50-v4-en', name: 'VidZee V4 Acme', serverParam: 'v4:English' },
  { id: 'vz50-v6-hd', name: 'VidZee V6 1080p', serverParam: 'v6:English', qualityHint: '1080' },
  { id: 'vz50-v6-4k', name: 'VidZee V6 4K', serverParam: 'v6:English', qualityHint: '4k' },
  { id: 'vz50-acme-pro', name: 'VidZee Acme Pro', serverParam: 'v4:English' },
  { id: 'vz50-acme-fast', name: 'VidZee Acme Fast', serverParam: 'v4:English' },
  { id: 'vz50-player-en', name: 'VidZee Player EN', serverParam: 'v6:English' },
  { id: 'vz50-player-hd', name: 'VidZee Player HD', serverParam: '1', qualityHint: '1080' },
  { id: 'vz50-mirror-to', name: 'VidZee.to Node', serverParam: '2' },
  { id: 'vz50-mirror-cc', name: 'VidZee.cc Node', serverParam: '3' },
  { id: 'vz50-mirror-su', name: 'VidZee.su Node', serverParam: '4' },
  { id: 'vz50-mirror-pro', name: 'VidZee.pro Node', serverParam: '5' },
  { id: 'vz50-ultra', name: 'VidZee Ultra', serverParam: 'v6:English' },
  { id: 'vz50-turbo', name: 'VidZee Turbo', serverParam: '1' },
  { id: 'vz50-backup', name: 'VidZee Backup EN', serverParam: 'v4:English' },
];

async function queryVidzeeServerParam(
  type: 'movie' | 'tv',
  tmdbId: string,
  season: number | string | undefined,
  episode: number | string | undefined,
  serverParam: string,
  providerId: string,
  providerName: string
): Promise<MovieStream[]> {
  const PLAYER = 'https://player.vidzee.wtf';
  const CORE = 'https://core.vidzee.wtf';
  const path = type === 'tv' ? `tv/${tmdbId}/${Math.max(1, Number(season) || 1)}/${Math.max(1, Number(episode) || 1)}` : `movie/${tmdbId}`;
  try {
    const r = await fetch(`${CORE}/streams/${path}?s=${encodeURIComponent(serverParam)}&e=0`, {
      headers: {
        'User-Agent': UA,
        Accept: 'application/json',
        Referer: `${PLAYER}/`,
        Origin: PLAYER,
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!r.ok) return [];
    const data: any = await r.json().catch(() => null);
    if (!data?.url || data.c) return [];
    if (!isValidMediaUrl(data.url) || !isEnglishLanguageTag(data.language || data.lang)) return [];
    if (isSuspectHscowCamUrl(String(data.url))) return [];
    const headers = data.headers && Object.keys(data.headers).length ? data.headers : { Referer: `${PLAYER}/`, Origin: PLAYER };
    return [
      {
        url: String(data.url).trim(),
        type: /\.(mp4|mkv|webm)(\?|$)/i.test(data.url) ? 'file' : 'hls',
        provider: providerId,
        providerName,
        headers,
        englishVerified: true,
      },
    ];
  } catch {
    return [];
  }
}

function tagStreams(streams: MovieStream[], id: string, name: string, qualityHint?: string): MovieStream[] {
  if (!streams.length) return [];
  let list = streams;
  if (qualityHint) {
    const matched = streams.filter((s) => `${s.quality || ''} ${s.providerName || ''}`.toLowerCase().includes(qualityHint));
    if (matched.length) list = matched;
  }
  return list.slice(0, 6).map((s) => ({
    ...s,
    provider: id,
    providerName: name,
  }));
}

export const VIDROCK_VIDZEE_50_PROVIDERS: ProviderTask[] = [
  ...VIDROCK_25_SPECS.map((spec): ProviderTask => ({
    id: spec.id,
    name: spec.name,
    timeout: 12000,
    extract: async (type, tmdbId, season, episode) => {
      const res = await vidrockExtractRaw(type, tmdbId, season, episode);
      if (!res.length) return [];
      const kw = spec.keyword.toLowerCase();
      const filtered = res.filter(
        (s) => `${s.provider || ''} ${s.providerName || ''} ${s.quality || ''}`.toLowerCase().includes(kw)
      );
      return tagStreams(filtered.length ? filtered : res, spec.id, spec.name, spec.qualityHint);
    },
  })),
  ...VIDZEE_25_SPECS.map((spec): ProviderTask => ({
    id: spec.id,
    name: spec.name,
    timeout: 12000,
    extract: async (type, tmdbId, season, episode) => {
      const direct = await queryVidzeeServerParam(type, tmdbId, season, episode, spec.serverParam, spec.id, spec.name);
      if (direct.length) return tagStreams(direct, spec.id, spec.name, spec.qualityHint);
      const fallback = await vidzeeExtractRaw(type, tmdbId, season, episode);
      return tagStreams(fallback, spec.id, spec.name, spec.qualityHint);
    },
  })),
];
