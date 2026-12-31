import type { WatchmodeMedia } from './watchmodeService';

export const PREROLL_MAX_RESOLUTION = {
  width: 3840,
  height: 2160,
  label: '4K',
} as const;

export interface PrerollConfig {
  id: string;
  name: string;
  videoSrc: string;
  badgeColor: string;
  maxWidth?: number;
  maxHeight?: number;
}

export const PREROLL_CONFIGS: Record<string, PrerollConfig> = {
  cartoon_network: {
    id: 'cartoon_network',
    name: 'Cartoon Network',
    videoSrc: '/assets/aistudio/videoplayback_56ed2bfc.mp4',
    badgeColor: '#ffffff',
  },
  paramount_plus: {
    id: 'paramount_plus',
    name: 'Paramount+',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_Rbd34fwMT88_Paramount-MTV-Entertainment-Studios-2021_002_1440p__online-video-cutter.com__09f55eed.mp4',
    badgeColor: '#0064ff',
  },
  crunchyroll: {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_Ws3LB9k3NrM_Crunchyroll-Intro-4K-30-FPS_001_1080p_bfeb34a0.mp4',
    badgeColor: '#ff5e00',
  },
  peacock: {
    id: 'peacock',
    name: 'Peacock',
    videoSrc: '/assets/aistudio/Peacock_Logo__2023__b00a098c.mp4',
    badgeColor: '#ffdc23',
  },
  prime_video: {
    id: 'prime_video',
    name: 'Prime Video',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_eyoqG9mVrig_Amazon-Prime-Video-Sonic-Brand_001_1080p_414e0753.mp4',
    badgeColor: '#00a8e1',
  },
  hbo_max: {
    id: 'hbo_max',
    name: 'HBO Max',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_kiszWmBhzPQ_HBO-Max_001_1080p_022ed371.mp4',
    badgeColor: '#a855f7',
  },
  apple_tv: {
    id: 'apple_tv',
    name: 'Apple TV',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_6sX_BfDnyrg_This-is-just-the-beginning_001_1080p_b680a3ef.mp4',
    badgeColor: '#e2e8f0',
  },
  hulu: {
    id: 'hulu',
    name: 'Hulu',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_wgcvJG9K4r0_Hulu-Logo-Animation-2021-2025_001_1080p_314dcce0.mp4',
    badgeColor: '#1ce783',
  },
  disney_plus: {
    id: 'disney_plus',
    name: 'Disney+',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_-4tWuy4Rr2Y_New-Disney-Hulu-Intro_001_1080p_50ba353b.mp4',
    badgeColor: '#1cc8ff',
  },
  tubi: {
    id: 'tubi',
    name: 'Tubi Original',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_ZTTBxf20X6Q_Tubi-Original-BBC-2024-2_001_2160p-trimmed__2__a0991c38.mp4',
    badgeColor: '#faff00',
  },
};

export const ALL_PREROLLS: PrerollConfig[] = Object.values(PREROLL_CONFIGS);

export function getPrerollById(id: string): PrerollConfig | null {
  return PREROLL_CONFIGS[id] || null;
}

// Lightweight LRU blob cache so preroll videos start instantaneously with zero network stall
const PREROLL_BLOB_CACHE = new Map<string, string>();
const PREROLL_INFLIGHT = new Map<string, Promise<string>>();
const MAX_PREROLL_CACHE = 4;

export function getPreloadedPrerollUrl(config: PrerollConfig | null | undefined): string {
  if (!config) return '';
  return PREROLL_BLOB_CACHE.get(config.videoSrc) || config.videoSrc;
}

export function preloadPreroll(config: PrerollConfig | null | undefined): void {
  if (!config || typeof window === 'undefined') return;
  const url = config.videoSrc;
  if (PREROLL_BLOB_CACHE.has(url) || PREROLL_INFLIGHT.has(url)) return;

  const task = fetch(url, { cache: 'force-cache' })
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => {
      if (!blob || blob.size === 0) return url;
      const objUrl = URL.createObjectURL(blob);
      if (PREROLL_BLOB_CACHE.size >= MAX_PREROLL_CACHE) {
        const oldestKey = PREROLL_BLOB_CACHE.keys().next().value;
        if (oldestKey) {
          const oldestBlob = PREROLL_BLOB_CACHE.get(oldestKey);
          PREROLL_BLOB_CACHE.delete(oldestKey);
          if (oldestBlob && oldestBlob.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(oldestBlob);
            } catch {}
          }
        }
      }
      PREROLL_BLOB_CACHE.set(url, objUrl);
      return objUrl;
    })
    .catch(() => url)
    .finally(() => {
      PREROLL_INFLIGHT.delete(url);
    });

  PREROLL_INFLIGHT.set(url, task);
}

const CARTOON_NETWORK_REGEX =
  /\b(adventure time|regular show|steven universe|ben 10|powerpuff|dexter's lab|courage the cowardly|teen titans|samurai jack|ed,? edd|johnny bravo|foster's home|gumball|billy.*mandy|grim adventures|chowder|we bare bears|over the garden wall|flapjack|kids next door|codename|generator rex|sym-bionic|infinity train|craig of the creek|ok k\.?o|total drama|camp lazlo|grim & evil|space ghost|johnny test|uncle grandpa|primal|scooby-doo|looney tunes|tom and jerry|cartoon network|clarence|mighty magiswords|apple & onion|victor and valentino|mao mao)\b/i;

const PARAMOUNT_REGEX =
  /\b(star trek|halo|yellowstone|1883|1923|mayor of kingstown|tulsa king|spongebob|sponge bob|south park|criminal minds|twin peaks|frasier|ncis|survivor|beavis and butt-head|daria|paw patrol|paramount|sonic the hedgehog|mission:? impossible|top gun|transformers|quiet place)\b/i;

const CRUNCHYROLL_REGEX =
  /\b(jujutsu kaisen|demon slayer|attack on titan|my hero academia|naruto|one piece|chainsaw man|spy x family|solo leveling|bleach|death note|hunter x hunter|dragon ball|tokyo ghoul|fullmetal alchemist|crunchyroll|funimation|frieren|dandadan|kaiju no\.? 8|blue lock|haikyuu|mob psycho|vinland saga|black clover|boruto|dr\.? stone)\b/i;

const PEACOCK_REGEX =
  /\b(the office|parks and recreation|parks & recreation|brooklyn nine-nine|brooklyn 99|poker face|bel-air|monk|psych|columbo|battlestar galactica|law & order|law and order|peacock|twisted metal|ted\b)\b/i;

const PRIME_REGEX =
  /\b(the boys|reacher|invincible|fallout|rings of power|wheel of time|fleabag|the expanse|marvelous mrs|mrs\. maisel|good omens|jack ryan|bosch|prime video|amazon original|gen v|hazbin hotel|vox machina)\b/i;

const HBO_MAX_REGEX =
  /\b(game of thrones|house of the dragon|succession|the last of us|euphoria|the sopranos|the wire|white lotus|barry|chernobyl|true detective|westworld|peacemaker|hacks|station eleven|veep|silicon valley|curb your enthusiasm|the penguin|hbo max|hbo)\b/i;

const APPLE_TV_REGEX =
  /\b(ted lasso|severance|for all mankind|the morning show|morning show|foundation|silo|slow horses|shrinking|black bird|bad sisters|pachinko|monarch|presumed innocent|dark matter|masters of the air|apple tv)\b/i;

const HULU_REGEX =
  /\b(the bear|only murders in the building|the handmaid's tale|handmaid's tale|shogun|fargo|what we do in the shadows|american horror story|dopesick|nine perfect strangers|normal people|futurama|family guy|bob's burgers|solar opposites|hulu)\b/i;

const DISNEY_PLUS_REGEX =
  /\b(mandalorian|loki|wandavision|andor|ahsoka|obi-wan|falcon and the winter soldier|hawkeye|moon knight|she-hulk|ms\. marvel|secret invasion|echo|star wars|marvel|pixar|disney|bluey|percy jackson|high school musical|amphibia|owl house|gravity falls|phineas and ferb|frozen|moana|encanto|inside out|toy story|avengers)\b/i;

// Known Tubi Originals only — regular licensed movies streaming on Tubi must NEVER trigger this preroll
const TUBI_ORIGINAL_REGEX =
  /\b(tubi original|the freak brothers|freak brothers|the nanny's secret|terror train|slay\b|big moody|dead hot|wynonna earp:? vengeance|hot take:? the depp|sidelined:? the qb|lowlifes|please don't feed the children|z suite|the thicket|murder city|trap city|corrective measures|bone face|house of heat|a desert|black friday|dognapped|meet, marry, murder|gone before her time|scamanda|killer relationship|the mary j\. blige|queen of christmas|my neighbor is a killer|my bloody galentine|the holiday stock-up|the killer inside|stalked by my|secret lives of)\b/i;

function matchProviderHint(hintRaw?: string): PrerollConfig | null {
  const hint = (hintRaw || '').trim().toLowerCase();
  if (!hint) return null;
  const parts = hint.split(/[|,]/).map((s) => s.trim());

  if (hint.includes('cartoon network') || hint.includes('cartoon-network')) {
    return PREROLL_CONFIGS.cartoon_network;
  }
  if (
    hint.includes('paramount') ||
    parts.some((p) => p === '444' || p === '455' || p === '582' || p === '2303' || p === '2616' || p === '531')
  ) {
    return PREROLL_CONFIGS.paramount_plus;
  }
  if (hint.includes('crunchyroll') || parts.some((p) => p === '79' || p === '80' || p === '283')) {
    return PREROLL_CONFIGS.crunchyroll;
  }
  if (hint.includes('peacock') || parts.some((p) => p === '388' || p === '389' || p === '386' || p === '387')) {
    // Disambiguate Watchmode 387 (Max) from TMDB 387 (Peacock)
    if (parts.includes('387') && !hint.includes('peacock') && !parts.includes('388') && !parts.includes('389')) {
      return PREROLL_CONFIGS.hbo_max;
    }
    return PREROLL_CONFIGS.peacock;
  }
  if (hint.includes('prime') || hint.includes('amazon') || parts.some((p) => p === '26' || p === '9' || p === '119')) {
    return PREROLL_CONFIGS.prime_video;
  }
  if (hint.includes('hbo') || hint === 'max' || parts.some((p) => p === '387' || p === '1899' || p === '384')) {
    return PREROLL_CONFIGS.hbo_max;
  }
  if (hint.includes('apple') || parts.some((p) => p === '522' || p === '371' || p === '350' || p === '2')) {
    return PREROLL_CONFIGS.apple_tv;
  }
  if (hint.includes('hulu') || parts.some((p) => p === '157' || p === '15')) {
    return PREROLL_CONFIGS.hulu;
  }
  if (hint.includes('disney') || parts.some((p) => p === '372' || p === '337')) {
    return PREROLL_CONFIGS.disney_plus;
  }
  return null;
}

export function detectPreroll(media: WatchmodeMedia, providerHint?: string): PrerollConfig | null {
  const title = (media.title || media.name || media.original_title || media.original_name || '').toLowerCase();

  // Watchmode returns networks as string[], while legacy TMDB returns Array<{ name?: string }>
  const rawNetworks = ((media as any).networks || []) as Array<string | { id?: number | string; name?: string }>;
  const networkNames = rawNetworks
    .map((n) => (typeof n === 'string' ? n : n?.name || ''))
    .filter(Boolean);

  const rawCompanies = ((media as any).production_companies || []) as Array<string | { id?: number | string; name?: string }>;
  const companyNames = rawCompanies
    .map((c) => (typeof c === 'string' ? c : c?.name || ''))
    .filter(Boolean);

  // Watchmode returns sources as Array<{ source_id, name, type: 'sub'|'free'|'tve'|'rent'|'buy', region }>
  const watchmodeSources = (Array.isArray((media as any).sources) ? (media as any).sources : []) as Array<{
    source_id?: number;
    name?: string;
    type?: string;
    region?: string;
  }>;
  const subFreeWmSources = watchmodeSources.filter(
    (s) => !s.type || s.type === 'sub' || s.type === 'free' || s.type === 'tve'
  );
  const tmdbWatchProviders = (
    ((media as any)['watch/providers']?.results?.US?.flatrate || []) as Array<{
      provider_id?: number;
      provider_name?: string;
    }>
  );

  const hasNetwork = (regex: RegExp) => networkNames.some((n) => regex.test(n));
  const hasCompany = (regex: RegExp) => companyNames.some((c) => regex.test(c));
  const hasSubProvider = (regex: RegExp, wmIds: number[], tmdbIds: number[]) =>
    subFreeWmSources.some(
      (s) => (s.source_id && wmIds.includes(s.source_id)) || regex.test(s.name || '')
    ) ||
    tmdbWatchProviders.some(
      (p) => (p.provider_id && tmdbIds.includes(p.provider_id)) || regex.test(p.provider_name || '')
    );

  const hintMatch = matchProviderHint(providerHint);
  const metaText = `${(media as any).overview || ''} ${(media as any).tagline || ''}`;

  // 0. Strict Tubi Originals check (NEVER triggers for non-original movies simply streaming on Tubi)
  if (
    hasNetwork(/\btubi\b/i) ||
    hasCompany(/\btubi(\s+(tv|originals?|films?|studios?|entertainment))?\b/i) ||
    /\btubi\s+original\b/i.test(metaText) ||
    TUBI_ORIGINAL_REGEX.test(title)
  ) {
    return PREROLL_CONFIGS.tubi;
  }

  // 1. Cartoon Network originals always take top priority
  if (
    hasNetwork(/cartoon network|\bcn\b|adult swim/i) ||
    hasCompany(/cartoon network|cn studios|hanna-barbera/i) ||
    hasSubProvider(/cartoon network/i, [], []) ||
    CARTOON_NETWORK_REGEX.test(title)
  ) {
    return PREROLL_CONFIGS.cartoon_network;
  }

  // 2. Match based on original network, production studio, title, or Watchmode subscription/free source
  const originRules: Array<{
    config: PrerollConfig;
    network: RegExp;
    company: RegExp;
    provider: RegExp;
    wmSourceIds: number[];
    tmdbProviderIds: number[];
    titleRegex: RegExp;
  }> = [
    {
      config: PREROLL_CONFIGS.hbo_max,
      network: /\bhbo\b|\bmax\b/i,
      company: /home box office|\bhbo\b/i,
      provider: /\bmax\b|hbo/i,
      wmSourceIds: [387, 490, 733, 385],
      tmdbProviderIds: [1899, 384],
      titleRegex: HBO_MAX_REGEX,
    },
    {
      config: PREROLL_CONFIGS.disney_plus,
      network: /disney/i,
      company: /walt disney|pixar|marvel studios|lucasfilm/i,
      provider: /disney/i,
      wmSourceIds: [372, 634],
      tmdbProviderIds: [337],
      titleRegex: DISNEY_PLUS_REGEX,
    },
    {
      config: PREROLL_CONFIGS.hulu,
      network: /\bhulu\b|\bfx\b|fxx/i,
      company: /\bhulu\b|searchlight/i,
      provider: /\bhulu\b/i,
      wmSourceIds: [157],
      tmdbProviderIds: [15],
      titleRegex: HULU_REGEX,
    },
    {
      config: PREROLL_CONFIGS.crunchyroll,
      network: /crunchyroll|funimation|tokyo mx|tv tokyo|aniplex|mbs|fuji tv/i,
      company: /crunchyroll|funimation|toei animation|mappa|bones|ufotable|madhouse|wit studio|cloverworks|pierrot/i,
      provider: /crunchyroll/i,
      wmSourceIds: [79, 80, 491, 683],
      tmdbProviderIds: [283],
      titleRegex: CRUNCHYROLL_REGEX,
    },
    {
      config: PREROLL_CONFIGS.apple_tv,
      network: /apple tv/i,
      company: /apple studios|apple original/i,
      provider: /apple tv/i,
      wmSourceIds: [371, 522, 612],
      tmdbProviderIds: [350],
      titleRegex: APPLE_TV_REGEX,
    },
    {
      config: PREROLL_CONFIGS.paramount_plus,
      network: /paramount|cbs|showtime|nickelodeon|comedy central|mtv/i,
      company: /paramount/i,
      provider: /paramount/i,
      wmSourceIds: [444, 455, 489, 501, 732, 221],
      tmdbProviderIds: [531, 582, 2303, 2616],
      titleRegex: PARAMOUNT_REGEX,
    },
    {
      config: PREROLL_CONFIGS.peacock,
      network: /peacock|\bnbc\b|bravo|syfy/i,
      company: /peacock|universal television/i,
      provider: /peacock/i,
      wmSourceIds: [388, 389, 565],
      tmdbProviderIds: [386],
      titleRegex: PEACOCK_REGEX,
    },
    {
      config: PREROLL_CONFIGS.prime_video,
      network: /amazon|prime video/i,
      company: /amazon studios|amazon mgm|amazon/i,
      provider: /amazon prime|prime video/i,
      wmSourceIds: [26, 25, 365],
      tmdbProviderIds: [9, 119],
      titleRegex: PRIME_REGEX,
    },
  ];

  // 2a. Strongest match: original network / production company / title
  const originMatches = originRules.filter(
    (r) => hasNetwork(r.network) || hasCompany(r.company) || r.titleRegex.test(title)
  );
  if (originMatches.length > 0) {
    if (hintMatch) {
      const hintInOrigin = originMatches.find((r) => r.config.id === hintMatch.id);
      if (hintInOrigin) return hintInOrigin.config;
    }
    return originMatches[0].config;
  }

  // 2b. Next best match: where the title actually streams on subscription/free services (Watchmode or TMDB)
  const watchMatches = originRules.filter((r) =>
    hasSubProvider(r.provider, r.wmSourceIds, r.tmdbProviderIds)
  );
  if (watchMatches.length > 0) {
    if (hintMatch) {
      const hintInWatch = watchMatches.find((r) => r.config.id === hintMatch.id);
      if (hintInWatch) return hintInWatch.config;
    }
    return watchMatches[0].config;
  }

  // 3. Fallback: use the filtered provider hint when the title has no own match
  if (hintMatch) {
    return hintMatch;
  }

  return null;
}
