import type { TMDBMedia } from './tmdbService';

export interface PrerollConfig {
  id: string;
  name: string;
  videoSrc: string;
  badgeColor: string;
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
    videoSrc: '/assets/aistudio/videoplayback__2__b97f41f2.mp4',
    badgeColor: '#ff5e00',
  },
  peacock: {
    id: 'peacock',
    name: 'Peacock',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_S83gCNu4HKM_Peacock-Opening-Logo_001_720p_c3ef3cc3.mp4',
    badgeColor: '#ffdc23',
  },
  prime_video: {
    id: 'prime_video',
    name: 'Prime Video',
    videoSrc: '/assets/aistudio/YTSave.to_YouTube_Media_QJNynN61wHA_Prime-Video-2023-Logo-Intro-1080p-60fps-IMPROVED_001_720p_84fd383a.mp4',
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
};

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

function matchProviderHint(hintRaw?: string): PrerollConfig | null {
  const hint = (hintRaw || '').trim().toLowerCase();
  if (!hint) return null;
  const parts = hint.split('|').map((s) => s.trim());

  if (hint.includes('cartoon network') || hint.includes('cartoon-network')) {
    return PREROLL_CONFIGS.cartoon_network;
  }
  if (hint.includes('paramount') || parts.some((p) => p === '582' || p === '2303' || p === '2616' || p === '531')) {
    return PREROLL_CONFIGS.paramount_plus;
  }
  if (hint.includes('crunchyroll') || parts.includes('283')) {
    return PREROLL_CONFIGS.crunchyroll;
  }
  if (hint.includes('peacock') || parts.some((p) => p === '386' || p === '387')) {
    return PREROLL_CONFIGS.peacock;
  }
  if (hint.includes('prime') || hint.includes('amazon') || parts.some((p) => p === '9' || p === '119')) {
    return PREROLL_CONFIGS.prime_video;
  }
  if (hint.includes('hbo') || hint === 'max' || parts.some((p) => p === '1899' || p === '384')) {
    return PREROLL_CONFIGS.hbo_max;
  }
  if (hint.includes('apple') || parts.some((p) => p === '350' || p === '2')) {
    return PREROLL_CONFIGS.apple_tv;
  }
  if (hint.includes('hulu') || parts.includes('15')) {
    return PREROLL_CONFIGS.hulu;
  }
  if (hint.includes('disney') || parts.includes('337')) {
    return PREROLL_CONFIGS.disney_plus;
  }
  return null;
}

export function detectPreroll(media: TMDBMedia, providerHint?: string): PrerollConfig | null {
  const title = (media.title || media.name || media.original_title || media.original_name || '').toLowerCase();

  const networks = ((media as any).networks || []) as Array<{ id?: number | string; name?: string }>;
  const companies = ((media as any).production_companies || []) as Array<{ id?: number | string; name?: string }>;
  const watchProviders = (
    ((media as any)['watch/providers']?.results?.US?.flatrate || []) as Array<{
      provider_id?: number;
      provider_name?: string;
    }>
  );

  const hasNetwork = (regex: RegExp) => networks.some((n) => regex.test(n.name || ''));
  const hasCompany = (regex: RegExp) => companies.some((c) => regex.test(c.name || ''));
  const hasProvider = (regex: RegExp) => watchProviders.some((p) => regex.test(p.provider_name || ''));
  const hasProviderId = (ids: number[]) => watchProviders.some((p) => p.provider_id && ids.includes(p.provider_id));

  const hintMatch = matchProviderHint(providerHint);

  // 1. Cartoon Network originals always take top priority
  if (
    hasNetwork(/cartoon network|\bcn\b/i) ||
    hasCompany(/cartoon network|cn studios|hanna-barbera/i) ||
    hasProvider(/cartoon network/i) ||
    CARTOON_NETWORK_REGEX.test(title)
  ) {
    return PREROLL_CONFIGS.cartoon_network;
  }

  // 2. Match based on the title's own original network, studio, or title
  //    (do not blindly force the currently filtered provider in MovieView).
  const originRules: Array<{
    config: PrerollConfig;
    network: RegExp;
    company: RegExp;
    provider: RegExp;
    providerIds: number[];
    titleRegex: RegExp;
  }> = [
    {
      config: PREROLL_CONFIGS.paramount_plus,
      network: /paramount|cbs|showtime|nickelodeon|comedy central/i,
      company: /paramount/i,
      provider: /paramount/i,
      providerIds: [531, 582, 2303, 2616],
      titleRegex: PARAMOUNT_REGEX,
    },
    {
      config: PREROLL_CONFIGS.crunchyroll,
      network: /crunchyroll|funimation|tokyo mx|tv tokyo|aniplex|mbs|fuji tv/i,
      company: /crunchyroll|funimation|toei animation|mappa|bones|ufotable|madhouse|wit studio|cloverworks|pierrot/i,
      provider: /crunchyroll/i,
      providerIds: [283],
      titleRegex: CRUNCHYROLL_REGEX,
    },
    {
      config: PREROLL_CONFIGS.peacock,
      network: /peacock|\bnbc\b|bravo|syfy/i,
      company: /peacock|universal television/i,
      provider: /peacock/i,
      providerIds: [386, 387],
      titleRegex: PEACOCK_REGEX,
    },
    {
      config: PREROLL_CONFIGS.prime_video,
      network: /amazon|prime video/i,
      company: /amazon studios|amazon mgm|amazon/i,
      provider: /amazon prime|prime video/i,
      providerIds: [9, 119],
      titleRegex: PRIME_REGEX,
    },
    {
      config: PREROLL_CONFIGS.hbo_max,
      network: /\bhbo\b|\bmax\b/i,
      company: /home box office|\bhbo\b/i,
      provider: /\bmax\b|hbo/i,
      providerIds: [1899, 384],
      titleRegex: HBO_MAX_REGEX,
    },
    {
      config: PREROLL_CONFIGS.apple_tv,
      network: /apple tv/i,
      company: /apple studios|apple original/i,
      provider: /apple tv/i,
      providerIds: [350],
      titleRegex: APPLE_TV_REGEX,
    },
    {
      config: PREROLL_CONFIGS.hulu,
      network: /\bhulu\b|\bfx\b/i,
      company: /\bhulu\b|searchlight/i,
      provider: /\bhulu\b/i,
      providerIds: [15],
      titleRegex: HULU_REGEX,
    },
    {
      config: PREROLL_CONFIGS.disney_plus,
      network: /disney/i,
      company: /walt disney|pixar|marvel studios|lucasfilm/i,
      provider: /disney/i,
      providerIds: [337],
      titleRegex: DISNEY_PLUS_REGEX,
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

  // 2b. Next best match: where the title actually streams (US flatrate providers)
  const watchMatches = originRules.filter(
    (r) => hasProvider(r.provider) || hasProviderId(r.providerIds)
  );
  if (watchMatches.length > 0) {
    if (hintMatch) {
      const hintInWatch = watchMatches.find((r) => r.config.id === hintMatch.id);
      if (hintInWatch) return hintInWatch.config;
    }
    return watchMatches[0].config;
  }

  // 3. Fallback: only use the filtered provider hint when the title has no own match
  if (hintMatch) {
    return hintMatch;
  }

  return null;
}
