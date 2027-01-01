import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import Hls from 'hls.js';
import { frostIconSwap, frostInlineReveal, gentleSpring, popoverVariants, snappySpring } from '../utils/animations';
import { NumberTicker } from './magicui/number-ticker';
import { AnimatedShinyText } from './magicui/animated-shiny-text';
import { GooeyInput } from './ui/gooey-input';
import { PointerHighlight } from './aceternity';
import { CountingNumber, AnimateTooltip, ShimmeringText } from './animate-ui';
import {
  Tv,
  Search,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  RotateCw,
  Star,
  AlertCircle,
  SlidersHorizontal,
  X,
  PanelRightClose,
  PanelRightOpen,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { TV_CHANNELS, TVChannel } from '../data/channels';
import { searchChannels } from '../utils/channelSearch';
import { classifyChannel, compareClassifiedChannels } from '../utils/channelOrganization';
import {
  getEffectiveUserId,
  getStoredChannelFavorites,
  subscribeToFavorites,
  toggleChannelFavorite,
} from '../services/favoritesService';
import { SubtitleAudioSyncEngine, type AudioSceneMode } from '../services/subtitleAudioSync';
import { useGenieViewAnimation } from '../hooks/useGenieViewAnimation';

const LIVE_MUSIC_CUE_RE = /[♪♫♬]|\b(?:music|singing|instrumental|song|score)\b/i;

const EXTRA_CATEGORIES = [
  'All',
  'Favorites',
  'Kids',
  'Comedy',
  'Entertainment',
  'Series',
  'Movies',
  'Sports',
  'News',
  'Crime',
  'Documentary',
  'Anime',
  'Sci-Fi & Horror',
  'Reality',
  'Game Show',
  'Lifestyle',
  'Music',
  'Gaming & Tech',
  'Ambiance',
];

const TV_FAVORITES_KEY = 'frosthub_tv_favorites';
const TV_LAST_CHANNEL_KEY = 'frosthub_tv_last_channel';

const getDisplayCategory = (channel: TVChannel) => classifyChannel(channel).category;

const resolvePlayableUrl = (rawUrl: string) => {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('/api/proxy-stream') || rawUrl.startsWith('/stream')) {
    return rawUrl;
  }
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return `/api/proxy-stream?url=${encodeURIComponent(rawUrl)}`;
  }
  return rawUrl;
};

const NON_ENGLISH_CODES = new Set([
  'es', 'spa', 'fr', 'fra', 'fre', 'de', 'deu', 'ger', 'it', 'ita',
  'pt', 'por', 'ru', 'rus', 'ar', 'ara', 'zh', 'zho', 'chi', 'hi', 'hin',
  'ja', 'jpn', 'ko', 'kor', 'nl', 'nld', 'dut', 'pl', 'pol', 'tr', 'tur',
  'vi', 'vie', 'sv', 'swe', 'no', 'nor', 'da', 'dan', 'fi', 'fin',
  'el', 'ell', 'gre', 'he', 'heb', 'th', 'tha', 'id', 'ind', 'uk', 'ukr',
]);

const NON_ENGLISH_NAME_REGEX =
  /\b(spanish|español|espanol|castellano|french|français|francais|german|deutsch|italian|italiano|portuguese|português|portugues|russian|arabic|chinese|mandarin|cantonese|hindi|japanese|korean|dutch|polish|turkish|vietnamese|ukrainian)\b/i;

const isForeignLangTag = (lang: string, label: string) => {
  const l = lang.toLowerCase().trim();
  const n = label.toLowerCase().trim();
  if (l) {
    const base = l.split(/[-_]/)[0];
    if (base === 'en' || base === 'eng') return false;
    if (NON_ENGLISH_CODES.has(l) || NON_ENGLISH_CODES.has(base)) return true;
  }
  return Boolean(n && NON_ENGLISH_NAME_REGEX.test(n));
};

interface QualityLevel {
  index: number;
  height: number;
  bitrate: number;
  label: string;
}

const ChannelLogo: React.FC<{ logo?: string; name: string; forceDark?: boolean }> = React.memo(({ logo, name, forceDark }) => {
  const [imgSrc, setImgSrc] = useState<string | undefined>(logo);
  const [triedProxy, setTriedProxy] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setImgSrc(logo);
    setTriedProxy(false);
    setHasError(false);
  }, [logo]);

  const handleError = () => {
    if (logo && logo.startsWith('http') && !triedProxy) {
      setTriedProxy(true);
      setImgSrc(`/api/proxy-image?url=${encodeURIComponent(logo)}`);
    } else {
      setHasError(true);
    }
  };

  if (!imgSrc || hasError) {
    const initials = name
      .split(' ')
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 3)
      .join('')
      .toUpperCase();
    return (
      <div className={`w-full h-full flex flex-col items-center justify-center rounded-md text-[10px] font-bold tracking-wider select-none ${forceDark ? 'bg-slate-800/80 text-slate-400' : 'bg-slate-200 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400'}`}>
        {initials || <Tv className={`w-4 h-4 ${forceDark ? 'text-slate-500' : 'text-slate-400 dark:text-slate-500'}`} />}
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={name}
      className="w-full h-full object-contain filter brightness-95 group-hover:brightness-105"
      loading="eager"
      onError={handleError}
    />
  );
});

interface EpgProgramme {
  title: string;
  start: number;
  stop: number;
  desc?: string;
  rating?: string;
}

interface ChannelNowNext {
  now?: EpgProgramme;
  next?: EpgProgramme;
}

const formatEpgTime = (ms: number): string => {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
};

const CHANNEL_NUMBER_BASE = 101;

const liveEpgEntry = (entry: ChannelNowNext, nowMs: number): ChannelNowNext => {
  if (entry.now && entry.now.start <= nowMs && nowMs < entry.now.stop) {
    return {
      now: entry.now,
      next: entry.next && entry.next.start > nowMs ? entry.next : undefined,
    };
  }
  if (entry.next && entry.next.start <= nowMs && nowMs < entry.next.stop) {
    return { now: entry.next };
  }
  return {
    next: entry.next && entry.next.start > nowMs ? entry.next : undefined,
  };
};

const programmeProgress = (programme: EpgProgramme) => {
  const span = programme.stop - programme.start;
  if (span <= 0) return 0;
  return Math.min(1, Math.max(0, (Date.now() - programme.start) / span));
};

const formatProgrammeRange = (programme: EpgProgramme) =>
  `${formatEpgTime(programme.start)} - ${formatEpgTime(programme.stop)}`;

const ChannelListItem: React.FC<{
  channel: TVChannel;
  number: number;
  isSelected: boolean;
  isFavorite: boolean;
  epg?: ChannelNowNext;
  onSelect: (channel: TVChannel) => void;
  onToggleFavorite: (channelId: string) => void;
}> = React.memo(({ channel, number, isSelected, isFavorite, epg, onSelect, onToggleFavorite }) => {
  const nowProgramme = epg?.now;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={`group mx-2 mt-1 flex items-stretch min-h-[64px] rounded-xl border transition-colors duration-150 ${
        isSelected
          ? 'border-[var(--brand-blue)]/30 bg-[var(--brand-blue)]/[0.08] dark:bg-[var(--brand-blue)]/[0.12]'
          : 'border-transparent hover:bg-slate-100/80 dark:hover:bg-white/[0.04]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(channel)}
        className="flex-1 min-w-0 flex items-center text-left rounded-l-xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-blue)]"
      >
        <div
          className={`w-10 shrink-0 text-center text-xs font-medium tabular-nums ${
            isSelected ? 'text-[var(--brand-blue)] font-semibold' : 'text-slate-400 dark:text-slate-500'
          }`}
        >
          {number}
        </div>
        <div className="w-11 h-10 shrink-0 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/[0.07] flex items-center justify-center overflow-hidden p-1.5">
          <ChannelLogo logo={channel.logo} name={channel.name} />
        </div>
        <div className="min-w-0 flex-1 pl-3 pr-2 py-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={`text-[13.5px] font-semibold truncate ${isSelected ? 'text-[var(--brand-blue)]' : 'text-slate-900 dark:text-slate-100'}`}>
              {channel.name}
            </span>
          </div>
          {nowProgramme ? (
            <>
              <div className="flex items-center gap-1.5 min-w-0 mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">{nowProgramme.title}</span>
                {nowProgramme.rating && nowProgramme.rating.toLowerCase() !== 'none' && nowProgramme.rating.toLowerCase() !== 'n/a' && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="shrink-0 text-[11px]">{nowProgramme.rating}</span>
                  </>
                )}
              </div>
              <div className="mt-1.5 h-1 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--brand-blue)] transition-[width] duration-500"
                  style={{ width: `${programmeProgress(nowProgramme) * 100}%` }}
                />
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{classifyChannel(channel).category}</div>
          )}
        </div>
      </button>

      <motion.button
        type="button"
        whileTap={{ scale: 0.78 }}
        transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.4 }}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite(channel.id);
        }}
        aria-label={isFavorite ? `Remove ${channel.name} from favorites` : `Save ${channel.name} to favorites`}
        className={`w-10 shrink-0 rounded-r-xl flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400 ${
          isFavorite
            ? 'text-amber-500 dark:text-amber-400'
            : 'text-slate-400 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-amber-500 dark:text-slate-500 dark:hover:text-amber-400'
        }`}
        title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
      >
        <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
      </motion.button>
    </motion.div>
  );
}, (prev, next) =>
  prev.channel === next.channel &&
  prev.number === next.number &&
  prev.isSelected === next.isSelected &&
  prev.isFavorite === next.isFavorite &&
  prev.epg?.now === next.epg?.now &&
  prev.epg?.next === next.epg?.next &&
  prev.onSelect === next.onSelect &&
  prev.onToggleFavorite === next.onToggleFavorite
);

export interface LiveTVViewProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
}

export const LiveTVView: React.FC<LiveTVViewProps> = React.memo(({
  searchQuery: externalSearchQuery,
  onSearchChange: externalOnSearchChange,
}) => {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getStoredChannelFavorites());
  // Genie funnel entrance from the TV / Movies dock icon whenever Live TV is opened.
  const genieContainerRef = useGenieViewAnimation<HTMLDivElement>('tv');

  const [selectedChannel, setSelectedChannel] = useState<TVChannel | null>(null);

  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const searchQuery = externalSearchQuery !== undefined ? externalSearchQuery : internalSearchQuery;
  const setSearchQuery = externalOnSearchChange || setInternalSearchQuery;
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [activeCaptions, setActiveCaptions] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [visibleCount, setVisibleCount] = useState<number>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite') ? 36 : 80
  );
  const [isGuideVisible, setIsGuideVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [numberBuffer, setNumberBuffer] = useState('');
  const [clockNow, setClockNow] = useState(() => new Date());
  const cursorTimerRef = useRef<number | null>(null);
  const [cursorHidden, setCursorHidden] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const guideSearchInputRef = useRef<HTMLInputElement>(null);

const EPG_STORAGE_KEY = 'frosthub_epg_cache_v2';
let inMemoryEpgCache: Record<string, ChannelNowNext> | null = null;

  const [qualityLevels, setQualityLevels] = useState<QualityLevel[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1); // -1 = Auto ABR
  const [activeHeight, setActiveHeight] = useState<number | null>(null);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [epgMap, setEpgMap] = useState<Record<string, ChannelNowNext>>(() => {
    if (inMemoryEpgCache && Object.keys(inMemoryEpgCache).length > 0) {
      return inMemoryEpgCache;
    }
    try {
      localStorage.removeItem('frosthub_epg_cache');
      const raw = localStorage.getItem(EPG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
          inMemoryEpgCache = parsed;
          return parsed;
        }
      }
    } catch {}
    return {};
  });
  const [epgRefreshNonce, setEpgRefreshNonce] = useState(0);

  useEffect(() => {
    let active = true;
    let retryTimer: number | null = null;
    const loadEpg = async () => {
      try {
        const res = await fetch('/api/epg/now-next', { signal: AbortSignal.timeout(10000), cache: 'no-cache' });
        if (!res.ok) return;
        const data = await res.json();
        if (active && data && typeof data.programs === 'object' && Object.keys(data.programs).length > 0) {
          inMemoryEpgCache = data.programs;
          setEpgMap(data.programs);
          try {
            localStorage.setItem(EPG_STORAGE_KEY, JSON.stringify(data.programs));
          } catch {}
        }
      } catch {
        if (active) {
          retryTimer = window.setTimeout(loadEpg, 6000);
        }
      }
    };
    void loadEpg();
    const interval = window.setInterval(loadEpg, 60000);
    return () => {
      active = false;
      if (retryTimer !== null) clearTimeout(retryTimer);
      window.clearInterval(interval);
    };
  }, [epgRefreshNonce]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const qualityMenuRef = useRef<HTMLDivElement>(null);
  const captionsEnabledRef = useRef(captionsEnabled);
  captionsEnabledRef.current = captionsEnabled;
  const audioSyncEngineRef = useRef<SubtitleAudioSyncEngine | null>(null);
  const [liveAudioScene, setLiveAudioScene] = useState<AudioSceneMode>('idle');
  const liveAudioSceneRef = useRef<AudioSceneMode>('idle');
  liveAudioSceneRef.current = liveAudioScene;
  const lastCueKeyRef = useRef<string>('');
  const lastCueChangeAtRef = useRef<number>(0);
  const noSpeechSinceRef = useRef<number | null>(null);
  const speechWithoutCueSinceRef = useRef<number | null>(null);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  useEffect(() => {
    const userId = getEffectiveUserId();
    const unsub = subscribeToFavorites(userId, ({ channelIds }) => {
      setFavoriteIds(channelIds);
    });
    return () => unsub();
  }, []);

  const toggleFavorite = useCallback((channelId: string) => {
    const updated = toggleChannelFavorite(channelId);
    setFavoriteIds(updated);
  }, []);

  useEffect(() => {
    if (selectedChannel) {
      try {
        localStorage.setItem(TV_LAST_CHANNEL_KEY, selectedChannel.id);
      } catch {}
    }
  }, [selectedChannel]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!showQualityMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (qualityMenuRef.current && !qualityMenuRef.current.contains(e.target as Node)) {
        setShowQualityMenu(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showQualityMenu]);

  const decodeLiveCaptionEntities = (input: string): string =>
    input
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&quot;/gi, '"')
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
      })
      .replace(/&#(\d+);/g, (_m, dec) => {
        const code = parseInt(dec, 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
      });

  const pickBestCaptionIndex = <T,>(
    items: ArrayLike<T>,
    getLang: (item: T) => string,
    getLabel: (item: T) => string,
    hasCues?: (item: T) => boolean
  ): number => {
    if (!items || items.length === 0) return -1;
    let bestIdx = -1;
    let bestScore = -Infinity;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const lang = getLang(item).toLowerCase().trim();
      const label = getLabel(item).toLowerCase().trim();
      const baseLang = lang.split(/[-_]/)[0];
      let score = 0;

      if (baseLang === 'en' || baseLang === 'eng' || /\b(english|eng)\b/i.test(label)) {
        score += 120;
      } else if (isForeignLangTag(lang, label)) {
        score -= 240;
      }

      if (/\b(cc\s*1|service\s*1|main|default|primary)\b/i.test(label)) {
        score += 45;
      }
      if (/\b(cc\s*[234]|service\s*[234]|sap|alt(?:ernate)?)\b/i.test(label)) {
        score -= 60;
      }
      if (/\b(forced|foreign[\s_-]*only|commentary|description|descriptive|visually\s*impaired|dvs)\b/i.test(label)) {
        score -= 90;
      }
      if (hasCues && hasCues(item)) {
        score += 35;
      }

      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    return bestIdx >= 0 ? bestIdx : 0;
  };

  const extractCueLines = (track: TextTrack): string[] => {
    const cues = track.activeCues;
    if (!cues || cues.length === 0) return [];
    const rawLines: string[] = [];
    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i] as VTTCue;
      const raw = (cue.text || '').trim();
      if (!raw) continue;
      const cleaned = decodeLiveCaptionEntities(
        raw
          .replace(/\{[^}]*\}/g, '')
          .replace(/<[^>]+>/g, '')
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      );
      for (const part of cleaned.split(/\r?\n/)) {
        const line = part.replace(/\s+/g, ' ').trim();
        if (line) rawLines.push(line);
      }
    }
    // Deduplicate rolling CEA-608/708 caption updates (replace shorter prefix with extended live sentence)
    const deduped: string[] = [];
    for (const line of rawLines) {
      const last = deduped[deduped.length - 1];
      if (last) {
        if (last === line) continue;
        if (line.toLowerCase().startsWith(last.toLowerCase()) && line.length > last.length) {
          deduped[deduped.length - 1] = line;
          continue;
        }
        if (last.toLowerCase().includes(line.toLowerCase())) continue;
      }
      if (!deduped.includes(line)) {
        deduped.push(line);
      }
    }
    return deduped.slice(-3);
  };

  const syncCaptions = useCallback((hlsInstance: Hls | null, videoEl: HTMLVideoElement | null, enabled: boolean) => {
    if (hlsInstance) {
      hlsInstance.subtitleDisplay = false;
      if (hlsInstance.subtitleTracks && hlsInstance.subtitleTracks.length > 0) {
        const bestSubIdx = pickBestCaptionIndex(
          hlsInstance.subtitleTracks,
          (t) => t.lang || '',
          (t) => t.name || '',
          (t) => Boolean((t as any).default)
        );
        const targetTrack = enabled && bestSubIdx !== -1 ? bestSubIdx : -1;
        if (hlsInstance.subtitleTrack !== targetTrack) {
          hlsInstance.subtitleTrack = targetTrack;
        }
      }
    }

    if (!videoEl) {
      setActiveCaptions((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const tracks = videoEl.textTracks;
    if (!tracks || tracks.length === 0 || !enabled) {
      if (tracks) {
        for (let i = 0; i < tracks.length; i++) {
          if (tracks[i].mode !== 'disabled') {
            tracks[i].mode = 'disabled';
          }
        }
      }
      setActiveCaptions((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const hasAnyActiveCue = Array.from({ length: tracks.length }, (_, i) => (tracks[i].activeCues?.length || 0) > 0).some(Boolean);
    const audioScene = liveAudioSceneRef.current;
    const now = Date.now();
    // If real-time audio detects live speech while captions have been empty for >1.8s, force-probe all non-foreign tracks
    const speechStarved =
      audioScene === 'speech' &&
      speechWithoutCueSinceRef.current !== null &&
      now - speechWithoutCueSinceRef.current > 1800;

    const bestIdx = pickBestCaptionIndex(
      tracks,
      (t) => t.language || '',
      (t) => t.label || '',
      (t) => (t.activeCues?.length || 0) > 0 || (t.cues?.length || 0) > 0
    );

    let collectedLines: string[] = [];
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      const lang = (track.language || '').toLowerCase();
      const label = (track.label || '').toLowerCase();
      const shouldProbe = (!hasAnyActiveCue || speechStarved) && !isForeignLangTag(lang, label);
      if (i === bestIdx || shouldProbe) {
        if (track.mode !== 'hidden') {
          track.mode = 'hidden';
        }
        if ((i === bestIdx || collectedLines.length === 0) && collectedLines.length === 0) {
          const lines = extractCueLines(track);
          if (lines.length > 0) {
            collectedLines = lines;
          }
        }
      } else if (track.mode !== 'disabled') {
        track.mode = 'disabled';
      }
    }

    let nextLines = collectedLines.slice(-2);
    const nextKey = nextLines.join('\n');

    if (nextLines.length > 0) {
      speechWithoutCueSinceRef.current = null;
      if (nextKey !== lastCueKeyRef.current) {
        lastCueKeyRef.current = nextKey;
        lastCueChangeAtRef.current = now;
      } else {
        // Gracefully clear stale dialogue stuck on screen during sustained music or silence breaks
        const isMusicCue = LIVE_MUSIC_CUE_RE.test(nextKey);
        const quietLongEnough = noSpeechSinceRef.current !== null && now - noSpeechSinceRef.current > 3500;
        const staleLongEnough = now - lastCueChangeAtRef.current > 4000;
        if (!isMusicCue && (audioScene === 'music' || audioScene === 'silence') && quietLongEnough && staleLongEnough) {
          nextLines = [];
        }
      }
    } else if (audioScene === 'speech') {
      if (speechWithoutCueSinceRef.current === null) {
        speechWithoutCueSinceRef.current = now;
      }
    } else {
      speechWithoutCueSinceRef.current = null;
    }

    setActiveCaptions((prev) => {
      if (prev.length === nextLines.length && prev.every((v, idx) => v === nextLines[idx])) {
        return prev;
      }
      return nextLines;
    });
  }, []);

  const [randomizedChannels, setRandomizedChannels] = useState<TVChannel[]>(() => TV_CHANNELS);

  useEffect(() => {
    const shuffled = [...TV_CHANNELS];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setRandomizedChannels(shuffled);
  }, []);

  const channelIndex = useMemo(() => {
    const byId = new Map<string, number>();
    const byNumber = new Map<number, TVChannel>();
    TV_CHANNELS.forEach((channel, i) => {
      const number = CHANNEL_NUMBER_BASE + i;
      byId.set(channel.id, number);
      byNumber.set(number, channel);
    });
    return { byId, byNumber };
  }, []);

  const scheduleCursorHide = useCallback(() => {
    if (cursorTimerRef.current !== null) clearTimeout(cursorTimerRef.current);
    if (showQualityMenu) return;
    cursorTimerRef.current = window.setTimeout(() => setCursorHidden(true), 3000);
  }, [showQualityMenu]);

  const handlePlayerPointerMove = useCallback(() => {
    setCursorHidden(false);
    scheduleCursorHide();
  }, [scheduleCursorHide]);

  const handlePlayerPointerLeave = useCallback(() => {
    if (document.fullscreenElement) return;
    if (cursorTimerRef.current !== null) {
      clearTimeout(cursorTimerRef.current);
      cursorTimerRef.current = null;
    }
    setCursorHidden(false);
  }, []);

  useEffect(() => {
    const nowMs = Date.now();
    let boundary = Infinity;
    for (const entry of Object.values(epgMap)) {
      for (const programme of [entry.now, entry.next]) {
        if (!programme) continue;
        for (const t of [programme.start, programme.stop]) {
          if (t > nowMs && t < boundary) boundary = t;
        }
      }
    }
    if (boundary === Infinity) return;
    const timer = window.setTimeout(() => {
      setClockNow(new Date());
      setEpgRefreshNonce((n) => n + 1);
    }, boundary - nowMs + 500);
    return () => clearTimeout(timer);
  }, [epgMap]);

  useEffect(() => {
    const tick = window.setInterval(() => setClockNow(new Date()), 30000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    const shouldHideCustomCursor =
      Boolean(selectedChannel) &&
      cursorHidden &&
      !showQualityMenu &&
      !(isSearchFocused && !isFullscreen);
    document.documentElement.dataset.livetvCursorHidden = shouldHideCustomCursor ? 'true' : 'false';
  }, [selectedChannel, cursorHidden, showQualityMenu, isSearchFocused, isFullscreen]);

  useEffect(() => {
    if (showQualityMenu) {
      setCursorHidden(false);
      if (cursorTimerRef.current !== null) {
        clearTimeout(cursorTimerRef.current);
        cursorTimerRef.current = null;
      }
    }
  }, [showQualityMenu]);

  useEffect(() => {
    if (!cursorHidden) return;
    const handleWakeInteraction = (e: Event) => {
      setCursorHidden(false);
      if (cursorTimerRef.current !== null) {
        clearTimeout(cursorTimerRef.current);
        cursorTimerRef.current = null;
      }
      const playerEl = containerRef.current;
      if (playerEl && e.target instanceof Node && playerEl.contains(e.target) && !showQualityMenu) {
        cursorTimerRef.current = window.setTimeout(() => setCursorHidden(true), 3000);
      }
    };
    window.addEventListener('pointermove', handleWakeInteraction, { passive: true, capture: true });
    window.addEventListener('mousemove', handleWakeInteraction, { passive: true, capture: true });
    window.addEventListener('pointerdown', handleWakeInteraction, { passive: true, capture: true });
    window.addEventListener('mousedown', handleWakeInteraction, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointermove', handleWakeInteraction, { capture: true } as any);
      window.removeEventListener('mousemove', handleWakeInteraction, { capture: true } as any);
      window.removeEventListener('pointerdown', handleWakeInteraction, { capture: true } as any);
      window.removeEventListener('mousedown', handleWakeInteraction, { capture: true } as any);
    };
  }, [cursorHidden, showQualityMenu]);

  useEffect(() => {
    if (isFullscreen && selectedChannel) {
      setCursorHidden(false);
      scheduleCursorHide();
    } else if (!isFullscreen) {
      setCursorHidden(false);
    }
  }, [isFullscreen, selectedChannel, scheduleCursorHide]);

  useEffect(() => {
    return () => {
      if (cursorTimerRef.current !== null) clearTimeout(cursorTimerRef.current);
      delete document.documentElement.dataset.livetvCursorHidden;
    };
  }, []);

  useEffect(() => {
    if (!numberBuffer) return;
    const timer = window.setTimeout(() => {
      const target = channelIndex.byNumber.get(Number(numberBuffer));
      if (target) setSelectedChannel(target);
      setNumberBuffer('');
    }, 1500);
    return () => clearTimeout(timer);
  }, [numberBuffer, channelIndex]);

  const categories = useMemo(
    () => Array.from(new Set([...EXTRA_CATEGORIES, ...randomizedChannels.map((c) => getDisplayCategory(c))])),
    [randomizedChannels]
  );

  const handleCategoryWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY !== 0) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  const channelsByCategory = useMemo(() => {
    const map = new Map<string, TVChannel[]>();
    for (const ch of randomizedChannels) {
      const cat = getDisplayCategory(ch);
      let list = map.get(cat);
      if (!list) {
        list = [];
        map.set(cat, list);
      }
      list.push(ch);
    }
    return map;
  }, [randomizedChannels]);

  const filteredChannels = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    if (!q) {
      if (selectedCategory === 'All') return randomizedChannels;
      if (selectedCategory === 'Favorites') return randomizedChannels.filter((ch) => favoriteSet.has(ch.id));
      return channelsByCategory.get(selectedCategory) || [];
    }

    const pool =
      selectedCategory === 'Favorites'
        ? randomizedChannels.filter((channel) => favoriteSet.has(channel.id))
        : selectedCategory === 'All'
        ? randomizedChannels
        : channelsByCategory.get(selectedCategory) || randomizedChannels;

    const scopedResults = searchChannels(pool, q, {
      boostPredicate: (channel) =>
        selectedCategory !== 'All' &&
        selectedCategory !== 'Favorites' &&
        getDisplayCategory(channel) === selectedCategory,
    });
    if (scopedResults.length > 0 || pool === randomizedChannels) {
      return scopedResults;
    }
    return searchChannels(randomizedChannels, q);
  }, [deferredSearchQuery, selectedCategory, favoriteSet, channelsByCategory, randomizedChannels]);

  useEffect(() => {
    setVisibleCount(80);
  }, [selectedCategory, deferredSearchQuery]);

  const visibleChannels = useMemo(
    () => filteredChannels.slice(0, visibleCount),
    [filteredChannels, visibleCount]
  );

  const handleSelectChannel = useCallback((channel: TVChannel) => {
    setSelectedChannel(channel);
  }, []);

  const stepChannel = useCallback(
    (delta: number) => {
      const pool = filteredChannels.length > 0 ? filteredChannels : TV_CHANNELS;
      if (pool.length === 0) return;
      if (!selectedChannel) {
        setSelectedChannel(pool[0]);
        return;
      }
      const idx = pool.findIndex((c) => c.id === selectedChannel.id);
      const nextIdx = idx === -1 ? 0 : (idx + delta + pool.length) % pool.length;
      setSelectedChannel(pool[nextIdx]);
    },
    [filteredChannels, selectedChannel]
  );

  const handleRetryStream = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const handleSelectQuality = useCallback((levelIndex: number) => {
    setSelectedQuality(levelIndex);
    setShowQualityMenu(false);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
      hlsRef.current.loadLevel = levelIndex;
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;
    let stallTimer: number | null = null;
    let initTimer: number | null = null;

    if (selectedChannel && videoRef.current) {
      for (let i = 0; i < videoRef.current.textTracks.length; i++) {
        videoRef.current.textTracks[i].mode = 'disabled';
      }
      videoRef.current.querySelectorAll('track').forEach((el) => el.remove());
      setActiveCaptions([]);
      setPlaybackError(null);
      setQualityLevels([]);
      setSelectedQuality(-1);
      setActiveHeight(null);
      setShowQualityMenu(false);
      setIsLoading(true);

      const video = videoRef.current;
      const rawUrl = selectedChannel.url;
      const url = resolvePlayableUrl(rawUrl);
      let usedProxyFallback = url.startsWith('/api/proxy-stream');
      let networkRetryCount = 0;
      let mediaErrorCount = 0;
      let lastTime = -1;
      let stuckTicks = 0;
      let hasStartedPlaying = false;

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      const clearInitTimer = () => {
        if (initTimer !== null) {
          clearTimeout(initTimer);
          initTimer = null;
        }
      };

      initTimer = window.setTimeout(() => {
        if (isCancelled || hasStartedPlaying) return;
        setIsLoading(false);
        setIsPlaying(false);
        setPlaybackError('This channel is taking a little longer than usual. Try again or switch to another one.');
      }, 16000);

      const tryPlayVideo = () => {
        if (isCancelled) return;
        video
          .play()
          .then(() => {
            if (isCancelled) return;
            hasStartedPlaying = true;
            clearInitTimer();
            setIsPlaying(true);
            setIsLoading(false);
            setPlaybackError(null);
          })
          .catch((e) => {
            if (isCancelled) return;
            if (e.name === 'NotAllowedError') {
              video.muted = true;
              setIsMuted(true);
              video
                .play()
                .then(() => {
                  if (isCancelled) return;
                  hasStartedPlaying = true;
                  clearInitTimer();
                  setIsPlaying(true);
                  setIsLoading(false);
                  setPlaybackError(null);
                })
                .catch(() => {
                  clearInitTimer();
                  setIsPlaying(false);
                  setIsLoading(false);
                });
            } else if (e.name !== 'AbortError') {
              clearInitTimer();
              setIsPlaying(false);
              setIsLoading(false);
            }
          });
      };

      const onCanPlay = () => {
        if (isCancelled) return;
        hasStartedPlaying = true;
        clearInitTimer();
        setIsLoading(false);
        setPlaybackError(null);
      };
      const onWaiting = () => {
        if (!isCancelled) setIsLoading(true);
      };
      const onPlaying = () => {
        if (isCancelled) return;
        hasStartedPlaying = true;
        clearInitTimer();
        setIsLoading(false);
        setIsPlaying(true);
        setPlaybackError(null);
        stuckTicks = 0;
        audioSyncEngineRef.current?.resumeIfNeeded();
      };

      video.addEventListener('canplay', onCanPlay);
      video.addEventListener('waiting', onWaiting);
      video.addEventListener('playing', onPlaying);

      if (Hls.isSupported()) {
        const isLite = typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          liveSyncDurationCount: isLite ? 4 : 8,
          liveMaxLatencyDurationCount: isLite ? 10 : 20,
          maxLiveSyncPlaybackRate: 1.0,
          maxBufferLength: isLite ? 15 : 45,
          maxMaxBufferLength: isLite ? 30 : 90,
          backBufferLength: isLite ? 10 : 30,
          highBufferWatchdogPeriod: 2,
          nudgeMaxRetry: 6,
          fragLoadingMaxRetry: 3,
          fragLoadingRetryDelay: 750,
          manifestLoadingMaxRetry: 2,
          manifestLoadingTimeOut: 8000,
          levelLoadingMaxRetry: 2,
          autoStartLoad: true,
          capLevelToPlayerSize: false,
          startLevel: -1,
          abrEwmaDefaultEstimate: 5000000,
          enableCEA708Captions: true,
          enableWebVTT: true,
          enableIMSC1: true,
          renderTextTracksNatively: true,
          subtitleDisplay: false,
          xhrSetup: (xhr: any) => {
            xhr.withCredentials = false;
          },
        } as any);
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);

        const refreshQualityList = () => {
          if (!hls.levels || hls.levels.length === 0) return;
          const mapped: QualityLevel[] = hls.levels
            .map((lvl, index) => ({
              index,
              height: lvl.height || 0,
              bitrate: lvl.bitrate || 0,
              label: lvl.height ? `${lvl.height}p` : `${Math.round((lvl.bitrate || 0) / 1000)}k`,
            }))
            .sort((a, b) => (b.height || b.bitrate) - (a.height || a.bitrate));
          const seenLabels = new Set<string>();
          const unique = mapped.filter((m) => {
            if (seenLabels.has(m.label)) return false;
            seenLabels.add(m.label);
            return true;
          });
          setQualityLevels(unique);
        };

        const selectEnglishAudioTrack = () => {
          if (hls.audioTracks && hls.audioTracks.length > 0) {
            const tracks = hls.audioTracks;
            let bestTrackIndex = -1;
            for (let i = 0; i < tracks.length; i++) {
              const lang = (tracks[i].lang || '').toLowerCase();
              const name = (tracks[i].name || '').toLowerCase();
              if (lang.startsWith('en') || name.includes('english') || name.includes('eng')) {
                bestTrackIndex = i;
                break;
              }
            }
            if (bestTrackIndex === -1) {
              for (let i = 0; i < tracks.length; i++) {
                const lang = tracks[i].lang || '';
                const name = tracks[i].name || '';
                if (!isForeignLangTag(lang, name)) {
                  bestTrackIndex = i;
                  break;
                }
              }
            }
            if (bestTrackIndex !== -1 && hls.audioTrack !== bestTrackIndex) {
              hls.audioTrack = bestTrackIndex;
            }
          }
        };

        const selectEnglishSubtitleTrack = () => {
          syncCaptions(hls, video, captionsEnabledRef.current);
        };

        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, selectEnglishAudioTrack);
        hls.on(Hls.Events.AUDIO_TRACK_SWITCHING, selectEnglishAudioTrack);
        hls.on(Hls.Events.LEVEL_LOADED, () => {
          selectEnglishAudioTrack();
        });
        hls.on(Hls.Events.LEVELS_UPDATED, refreshQualityList);
        hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => {
          const lvl = hls.levels?.[data.level];
          if (lvl?.height) {
            setActiveHeight(lvl.height);
          }
        });
        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, selectEnglishSubtitleTrack);
        hls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, selectEnglishSubtitleTrack);
        hls.on(Hls.Events.CUES_PARSED, selectEnglishSubtitleTrack);
        hls.on(Hls.Events.FRAG_CHANGED, selectEnglishSubtitleTrack);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (isCancelled) return;
          refreshQualityList();
          selectEnglishAudioTrack();
          selectEnglishSubtitleTrack();
          tryPlayVideo();
        });

        hls.on(Hls.Events.ERROR, (_, data) => {
          if (isCancelled) return;
          if (data.fatal) {
            switch (data.type) {
              case Hls.ErrorTypes.NETWORK_ERROR:
                if (!usedProxyFallback && rawUrl.startsWith('http')) {
                  usedProxyFallback = true;
                  networkRetryCount = 0;
                  hls.loadSource(`/api/proxy-stream?url=${encodeURIComponent(rawUrl)}`);
                  break;
                }
                if (networkRetryCount < 2) {
                  networkRetryCount++;
                  setTimeout(() => {
                    if (!isCancelled && hlsRef.current === hls) hls.startLoad();
                  }, 500 * networkRetryCount);
                } else {
                  clearInitTimer();
                  setIsLoading(false);
                  setIsPlaying(false);
                  setPlaybackError("This channel isn't available right now. It may be taking a break.");
                }
                break;
              case Hls.ErrorTypes.MEDIA_ERROR:
                mediaErrorCount++;
                if (mediaErrorCount === 1) {
                  hls.recoverMediaError();
                } else if (mediaErrorCount === 2) {
                  hls.swapAudioCodec();
                  hls.recoverMediaError();
                } else {
                  clearInitTimer();
                  hls.destroy();
                  setIsLoading(false);
                  setIsPlaying(false);
                  setPlaybackError('Something went wrong while opening this channel. Try again in a moment.');
                }
                break;
              default:
                clearInitTimer();
                hls.destroy();
                setIsLoading(false);
                setIsPlaying(false);
                setPlaybackError("We couldn't get this channel to play. Try again in a moment.");
                break;
            }
          }
        });

        stallTimer = window.setInterval(() => {
          if (isCancelled || !video) return;
          if (video.paused && hasStartedPlaying) return;
          const nowTime = video.currentTime;
          if (nowTime === lastTime && video.readyState < 3) {
            stuckTicks++;
            if (stuckTicks === 3) {
              hls.startLoad();
            } else if (stuckTicks >= 6) {
              clearInitTimer();
              setIsLoading(false);
              setIsPlaying(false);
              setPlaybackError('This channel stopped responding while it was loading.');
              if (stallTimer) clearInterval(stallTimer);
            }
          } else {
            lastTime = nowTime;
            stuckTicks = 0;
          }
        }, 2500);

        return () => {
          isCancelled = true;
          clearInitTimer();
          if (stallTimer) clearInterval(stallTimer);
          video.removeEventListener('canplay', onCanPlay);
          video.removeEventListener('waiting', onWaiting);
          video.removeEventListener('playing', onPlaying);
          setActiveCaptions([]);
          for (let i = 0; i < video.textTracks.length; i++) {
            video.textTracks[i].mode = 'disabled';
          }
          video.querySelectorAll('track').forEach((el) => el.remove());
          hls.destroy();
          if (hlsRef.current === hls) hlsRef.current = null;
          try {
            video.muted = true;
            video.pause();
            video.removeAttribute('src');
            video.load();
          } catch {}
        };
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
        const enforceNativeEnglish = () => {
          const audioTracks = (video as any).audioTracks;
          if (audioTracks && audioTracks.length > 0) {
            let engIdx = -1;
            for (let i = 0; i < audioTracks.length; i++) {
              const lang = (audioTracks[i].language || '').toLowerCase();
              const label = (audioTracks[i].label || '').toLowerCase();
              if (lang.startsWith('en') || label.includes('english') || label.includes('eng')) {
                engIdx = i;
                break;
              }
            }
            if (engIdx !== -1) {
              for (let i = 0; i < audioTracks.length; i++) {
                audioTracks[i].enabled = i === engIdx;
              }
            }
          }
          syncCaptions(null, video, captionsEnabledRef.current);
        };

        const onLoaded = () => {
          if (isCancelled) return;
          hasStartedPlaying = true;
          clearInitTimer();
          enforceNativeEnglish();
          tryPlayVideo();
          setIsLoading(false);
        };
        const onNativeErr = () => {
          if (isCancelled) return;
          if (!usedProxyFallback && rawUrl.startsWith('http')) {
            usedProxyFallback = true;
            video.src = `/api/proxy-stream?url=${encodeURIComponent(rawUrl)}`;
          } else {
            clearInitTimer();
            setIsLoading(false);
            setPlaybackError('This channel is unavailable at the moment.');
          }
        };
        video.addEventListener('loadedmetadata', onLoaded);
        video.addEventListener('error', onNativeErr);
        if ((video as any).audioTracks) {
          (video as any).audioTracks.addEventListener('addtrack', enforceNativeEnglish);
          (video as any).audioTracks.addEventListener('change', enforceNativeEnglish);
        }
        return () => {
          isCancelled = true;
          clearInitTimer();
          video.removeEventListener('canplay', onCanPlay);
          video.removeEventListener('waiting', onWaiting);
          video.removeEventListener('playing', onPlaying);
          video.removeEventListener('loadedmetadata', onLoaded);
          video.removeEventListener('error', onNativeErr);
          if ((video as any).audioTracks) {
            (video as any).audioTracks.removeEventListener('addtrack', enforceNativeEnglish);
            (video as any).audioTracks.removeEventListener('change', enforceNativeEnglish);
          }
          try {
            video.muted = true;
            video.pause();
            video.removeAttribute('src');
            video.load();
          } catch {}
        };
      }
    }

    return () => {
      isCancelled = true;
      if (initTimer !== null) clearTimeout(initTimer);
      if (stallTimer) clearInterval(stallTimer);
      setActiveCaptions([]);
    };
  }, [selectedChannel, reloadNonce, syncCaptions]);

  // Guarantee Live TV stream stops immediately if the Live TV tab/window is closed
  useEffect(() => {
    return () => {
      if (hlsRef.current) {
        try {
          hlsRef.current.destroy();
        } catch {}
        hlsRef.current = null;
      }
      const video = videoRef.current;
      if (video) {
        try {
          video.muted = true;
          video.pause();
          video.removeAttribute('src');
          video.load();
        } catch {}
      }
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    syncCaptions(hlsRef.current, video, captionsEnabled);

    const onCueChange = () => {
      syncCaptions(hlsRef.current, video, captionsEnabledRef.current);
    };

    const tracks = video.textTracks;
    const attachTrackListeners = () => {
      if (!tracks) return;
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].removeEventListener('cuechange', onCueChange);
        tracks[i].addEventListener('cuechange', onCueChange);
      }
    };

    attachTrackListeners();
    if (tracks) {
      tracks.addEventListener('addtrack', attachTrackListeners);
      tracks.addEventListener('change', onCueChange);
    }

    let rafId: number | null = null;
    if (captionsEnabled) {
      const tick = () => {
        onCueChange();
        if (captionsEnabledRef.current) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          rafId = null;
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (tracks) {
        tracks.removeEventListener('addtrack', attachTrackListeners);
        tracks.removeEventListener('change', onCueChange);
        for (let i = 0; i < tracks.length; i++) {
          tracks[i].removeEventListener('cuechange', onCueChange);
        }
      }
    };
  }, [captionsEnabled, selectedChannel, syncCaptions]);

  // Behind-the-scenes real-time audio speech/music/silence detection for Live TV captions
  useEffect(() => {
    const engine = audioSyncEngineRef.current || new SubtitleAudioSyncEngine();
    audioSyncEngineRef.current = engine;
    return () => {
      engine.dispose();
      audioSyncEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const engine = audioSyncEngineRef.current;
    engine?.resetHistory();
    lastCueKeyRef.current = '';
    lastCueChangeAtRef.current = 0;
    noSpeechSinceRef.current = null;
    speechWithoutCueSinceRef.current = null;
    setLiveAudioScene('idle');

    if (!captionsEnabled || !selectedChannel) return;
    const video = videoRef.current;
    if (!engine || !video) return;

    const intervalMs =
      typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite')
        ? 140
        : 65;

    const timer = window.setInterval(() => {
      const stats = engine.sample(video);
      setLiveAudioScene((prev) => (prev === stats.mode ? prev : stats.mode));

      const now = Date.now();
      if (stats.mode === 'music' || stats.mode === 'silence') {
        if (noSpeechSinceRef.current === null) {
          noSpeechSinceRef.current = now;
        }
      } else {
        noSpeechSinceRef.current = null;
      }

      if (stats.mode === 'speech' && lastCueKeyRef.current === '') {
        if (speechWithoutCueSinceRef.current === null) {
          speechWithoutCueSinceRef.current = now;
        }
      } else if (stats.mode !== 'speech') {
        speechWithoutCueSinceRef.current = null;
      }
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [captionsEnabled, selectedChannel]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = isMuted;
    }
  }, [volume, isMuted]);

  const toggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const handleToggleCaptions = () => {
    setCaptionsEnabled((prev) => {
      const next = !prev;
      if (next) {
        audioSyncEngineRef.current?.resumeIfNeeded();
      }
      return next;
    });
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepChannel(-1);
      } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        stepChannel(1);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleToggleCaptions();
      } else if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        setNumberBuffer((prev) => (prev + e.key).slice(-4));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stepChannel]);

  const currentQualityLabel = useMemo(() => {
    if (selectedQuality === -1) {
      return activeHeight ? `Auto (${activeHeight}p)` : 'Auto';
    }
    const found = qualityLevels.find((q) => q.index === selectedQuality);
    return found ? found.label : 'Auto';
  }, [selectedQuality, activeHeight, qualityLevels]);

  const selectedChannelMeta = useMemo(
    () => (selectedChannel ? classifyChannel(selectedChannel) : null),
    [selectedChannel]
  );

  const liveEpgMap = useMemo(() => {
    const nowMs = clockNow.getTime();
    const out: Record<string, ChannelNowNext> = {};
    for (const [id, entry] of Object.entries(epgMap)) {
      const live = liveEpgEntry(entry, nowMs);
      if (live.now || live.next) out[id] = live;
    }
    return out;
  }, [epgMap, clockNow]);

  const selectedEpg = selectedChannel ? liveEpgMap[selectedChannel.id] : undefined;
  const selectedChannelNumber = selectedChannel ? channelIndex.byId.get(selectedChannel.id) ?? 0 : 0;
  const clockLabel = formatEpgTime(clockNow.getTime());

  return (
    <div
      ref={genieContainerRef}
      className="flex flex-col h-full min-h-0 flex-1 bg-transparent text-zinc-900 dark:text-white overflow-hidden transition-colors pb-[calc(56px+env(safe-area-inset-bottom))] lg:pb-0 origin-bottom"
    >
      {/* Frosted Guide Category Header */}
      <div className="flex items-stretch frost-bar shrink-0 transition-colors">
        {isGuideVisible ? (
          <LayoutGroup id="livetv-category-tabs">
            <div
              onWheel={handleCategoryWheel}
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0 px-4 py-2.5"
            >
              {categories.map((cat) => {
                const isSelected = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`relative px-3.5 py-1.5 rounded-full text-[13px] whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 ${
                      isSelected
                        ? 'text-white dark:text-zinc-950 font-semibold'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.07] font-medium'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="livetv-cat-active"
                        transition={snappySpring}
                        className="pointer-events-none absolute inset-0 rounded-full bg-zinc-900 dark:bg-white shadow-sm"
                      />
                    )}
                    <span className="relative z-10">
                      {cat}
                      {cat === 'Favorites' && favoriteIds.length > 0 && (
                        <span className={`ml-1.5 text-[11px] tabular-nums ${isSelected ? 'text-white/75 dark:text-zinc-600' : 'text-zinc-400 dark:text-zinc-500'}`}>
                          {favoriteIds.length}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        ) : (
          <div className="flex items-center gap-5 flex-1 min-w-0 px-4 overflow-hidden">
            {!selectedChannel ? (
              <span className="text-xs text-slate-500 truncate">Pick a channel to see what's playing</span>
            ) : selectedEpg?.now ? (
              <>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-900 dark:text-white font-semibold truncate">
                    <span className="text-sky-600 dark:text-sky-300 mr-1.5">Now</span>
                    {selectedEpg.now.title}
                  </p>
                  <p className="text-[10px] text-slate-500 tabular-nums">{formatProgrammeRange(selectedEpg.now)}</p>
                </div>
                {selectedEpg.next && (
                  <div className="min-w-0 flex-1 hidden sm:block">
                    <p className="text-xs text-slate-700 dark:text-slate-300 font-semibold truncate">
                      <span className="mr-1.5">Next</span>
                      {selectedEpg.next.title}
                    </p>
                    <p className="text-[10px] text-slate-500 tabular-nums">{formatProgrammeRange(selectedEpg.next)}</p>
                  </div>
                )}
              </>
            ) : (
              <span className="text-xs text-slate-500 truncate">Schedule details aren't available for {selectedChannel.name}</span>
            )}
          </div>
        )}

        <div className="hidden md:flex items-center px-4 text-xs font-medium tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
          {clockLabel}
        </div>

        <button
          type="button"
          onClick={() => setIsGuideVisible((prev) => !prev)}
          className="flex items-center gap-1.5 px-4 text-[12px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors cursor-pointer shrink-0"
          title={isGuideVisible ? 'Hide channel guide' : 'Show channel guide'}
        >
          <AnimatePresence mode="wait" initial={false}>
            {isGuideVisible ? (
              <motion.span
                key="guide-close-icon"
                variants={frostIconSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="flex items-center justify-center"
              >
                <PanelRightClose className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
              </motion.span>
            ) : (
              <motion.span
                key="guide-open-icon"
                variants={frostIconSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="flex items-center justify-center"
              >
                <PanelRightOpen className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
              </motion.span>
            )}
          </AnimatePresence>
          <span>{isGuideVisible ? 'Hide guide' : 'Show guide'}</span>
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Video Player Container (keeps video mounted while collapsing visually on mobile search focus so audio/stream never stops) */}
        <div
          ref={containerRef}
          onPointerMove={handlePlayerPointerMove}
          onPointerDown={handlePlayerPointerMove}
          onPointerLeave={handlePlayerPointerLeave}
          className={`relative w-full lg:aspect-auto lg:flex-1 bg-[#05070c] flex flex-col justify-between overflow-hidden select-none group/player ${
            isSearchFocused && !isFullscreen
              ? 'h-0 min-h-0 opacity-0 pointer-events-none lg:h-auto lg:opacity-100 lg:pointer-events-auto lg:shrink'
              : 'aspect-video shrink-0 lg:shrink opacity-100'
          } ${
            cursorHidden ? 'cursor-none [&_*]:!cursor-none' : ''
          }`}
        >
          <AnimatePresence>
            {numberBuffer && (
              <motion.div
                key="channel-number-buffer"
                variants={frostInlineReveal}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="absolute top-4 right-4 z-30 px-4 py-2 rounded-lg bg-black/85 border border-[var(--brand-blue)] text-2xl font-semibold tabular-nums tracking-wider text-white pointer-events-none"
              >
                {numberBuffer}
              </motion.div>
            )}
          </AnimatePresence>

          {selectedChannel ? (
            <>
              <video
                ref={videoRef}
                playsInline
                x-webkit-airplay="allow"
                className="w-full h-full object-contain bg-white dark:bg-black"
              />

              {/* Custom Captions Overlay */}
              <AnimatePresence>
                {captionsEnabled && activeCaptions.length > 0 && (
                  <motion.div
                    key="live-tv-captions"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.14 }}
                    className="pointer-events-none absolute bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 z-20 max-w-[85%] flex flex-col items-center gap-1 text-center"
                  >
                    {activeCaptions.map((line, i) => (
                      <span
                        key={i}
                        className="px-3 py-1 rounded-md bg-black/82 text-white text-sm sm:text-base font-medium leading-snug shadow-lg whitespace-pre-line"
                        style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
                      >
                        {line}
                      </span>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Loading Spinner Overlay */}
              {isLoading && !playbackError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/75 dark:bg-black/65 z-10 pointer-events-none">
                  <div className="w-10 h-10 border-2 border-[var(--brand-blue)] border-t-transparent rounded-full animate-spin mb-3" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 tracking-wide">
                    Getting {selectedChannel.name} ready...
                  </p>
                </div>
              )}

              {/* Playback Error Overlay */}
              <AnimatePresence>
                {playbackError && (
                  <motion.div
                    key="tv-playback-error"
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={gentleSpring}
                    className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b0e14]/95 z-20 p-6 text-center"
                  >
                    <AlertCircle className="w-10 h-10 text-amber-400 mb-3" />
                    <p className="text-sm font-bold text-white mb-1">{selectedChannel.name}</p>
                    <p className="text-xs text-slate-400 max-w-md mb-4">{playbackError}</p>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleRetryStream}
                        className="press px-4 py-2 rounded-lg bg-[var(--brand-blue)] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Try again</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stepChannel(1)}
                        className="press px-4 py-2 rounded-lg bg-[#1a1e2b] hover:bg-[#252b3b] border border-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                      >
                        Next channel
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Channel Info Bar (Desktop overlay — clean translucent cinema header) */}
              {!isFullscreen && (
                <div className="hidden lg:flex absolute top-0 inset-x-0 z-20 items-center gap-3.5 px-5 py-3 bg-gradient-to-b from-black/80 via-black/45 to-transparent">
                    <div className="w-11 h-9 shrink-0 rounded-xl bg-black/45 p-1.5 flex items-center justify-center overflow-hidden">
                      <ChannelLogo logo={selectedChannel.logo} name={selectedChannel.name} forceDark />
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col justify-center">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold tabular-nums text-white/65 shrink-0">
                          Ch. {selectedChannelNumber}
                        </span>
                        <span aria-hidden="true" className="text-white/30">·</span>
                        <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                          {selectedChannel.name}
                        </h2>
                        {selectedEpg?.now?.rating && selectedEpg.now.rating.toLowerCase() !== 'none' && selectedEpg.now.rating.toLowerCase() !== 'n/a' && (
                          <>
                            <span aria-hidden="true" className="text-white/30">·</span>
                            <span className="text-xs font-medium text-white/70 shrink-0">
                              {selectedEpg.now.rating}
                            </span>
                          </>
                        )}
                      </div>
                      {selectedEpg?.now ? (
                        <div className="mt-1 space-y-1 max-w-xl">
                          <p className="text-xs text-white/85 truncate">
                            <span className="font-medium text-white">{selectedEpg.now.title}</span>
                            <span className="text-white/55 ml-2 tabular-nums">{formatProgrammeRange(selectedEpg.now)}</span>
                            {selectedEpg.next && (
                              <span className="text-white/55 ml-2">
                                · Up next: {selectedEpg.next.title}
                              </span>
                            )}
                          </p>
                          <div className="h-1 w-full rounded-full bg-white/20 overflow-hidden">
                            <div
                              className="h-full bg-white rounded-full"
                              style={{ width: `${programmeProgress(selectedEpg.now) * 100}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        selectedChannelMeta && (
                          <p className="text-xs text-white/65 truncate mt-0.5">
                            {selectedChannelMeta.category} · {selectedChannelMeta.network}
                          </p>
                        )
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(selectedChannel.id)}
                      className={`p-2 rounded-xl bg-black/55 hover:bg-black/75 border border-white/10 transition-colors cursor-pointer shrink-0 ${
                        favoriteSet.has(selectedChannel.id) ? 'text-amber-400' : 'text-white/75 hover:text-amber-300'
                      }`}
                      title={favoriteSet.has(selectedChannel.id) ? 'Remove favorite' : 'Favorite channel'}
                    >
                      <Star className={`w-4 h-4 ${favoriteSet.has(selectedChannel.id) ? 'fill-current' : ''}`} />
                    </button>
                </div>
              )}

              {/* Bottom Controls Overlay */}
              <div className={`absolute bottom-0 inset-x-0 p-3 sm:p-5 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-center justify-between gap-2 sm:gap-3 z-20 transition-opacity duration-200 ${
                cursorHidden ? 'opacity-0 pointer-events-none' : 'opacity-100 lg:opacity-0 lg:group-hover/player:opacity-100'
              }`}>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {/* Volume Controls */}
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center p-2 rounded-xl bg-black/55 hover:bg-black/75 text-white border border-white/10 transition-colors cursor-pointer"
                    title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setVolume(val);
                      if (val > 0 && isMuted) setIsMuted(false);
                    }}
                    aria-label="Volume"
                    className="hidden sm:block w-24 accent-[var(--brand-blue)] cursor-pointer"
                  />

                  {/* Reload Stream */}
                  <button
                    type="button"
                    onClick={handleRetryStream}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center p-2 rounded-xl bg-black/55 hover:bg-black/75 text-white border border-white/10 transition-colors cursor-pointer"
                    title="Try this channel again"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {/* Captions Toggle */}
                  <button
                    type="button"
                    onClick={handleToggleCaptions}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                      captionsEnabled
                        ? 'bg-[var(--brand-blue)] border-[var(--brand-blue)] text-white'
                        : 'bg-black/55 hover:bg-black/75 border-white/10 text-white'
                    }`}
                    title={
                      !captionsEnabled
                        ? 'Captions (C)'
                        : liveAudioScene === 'music'
                          ? 'Captions on (C) · music'
                          : liveAudioScene === 'speech'
                            ? 'Captions on (C) · matching speech'
                            : 'Captions on (C)'
                    }
                  >
                    CC
                  </button>

                  {/* Quality Selector */}
                  {qualityLevels.length > 0 && (
                    <div ref={qualityMenuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setShowQualityMenu((prev) => !prev)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/55 hover:bg-black/75 border border-white/10 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                        title="Video quality"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{currentQualityLabel}</span>
                      </button>

                      <AnimatePresence>
                        {showQualityMenu && (
                          <motion.div
                            key="tv-quality-popover"
                            variants={popoverVariants}
                            initial="hidden"
                            animate="visible"
                            exit="exit"
                            className="frost-popover absolute bottom-full right-0 mb-2 w-40 rounded-xl py-1.5 z-30 overflow-hidden origin-bottom-right"
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectQuality(-1)}
                              className={`w-full px-3 py-1.5 text-left text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer ${
                                selectedQuality === -1 ? 'text-[var(--brand-blue)] font-bold' : 'text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              Auto {activeHeight ? `(${activeHeight}p)` : ''}
                            </button>
                            {qualityLevels.map((lvl) => (
                              <button
                                key={lvl.index}
                                type="button"
                                onClick={() => handleSelectQuality(lvl.index)}
                                className={`w-full px-3 py-1.5 text-left text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer ${
                                  selectedQuality === lvl.index ? 'text-[var(--brand-blue)] font-bold' : 'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {lvl.label}
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  {/* Fullscreen Toggle */}
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="min-w-[38px] min-h-[38px] p-2 rounded-xl bg-black/55 hover:bg-black/75 text-white border border-white/10 transition-colors cursor-pointer"
                    title={isFullscreen ? 'Exit full screen (F)' : 'Full screen (F)'}
                  >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={gentleSpring}
              className="w-full h-full flex flex-col items-center justify-center p-6 sm:p-10 text-center bg-slate-50 dark:bg-[#0b0d13]"
            >
              <div className="w-14 h-14 rounded-2xl bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center mb-4">
                <Tv className="w-6 h-6 text-slate-700 dark:text-slate-200" />
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white mb-1.5 [text-wrap:balance]">
                Pick a channel to start watching
              </h2>
              <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400 max-w-sm">
                Browse the guide on the right or jump straight into a live channel below.
              </p>
              {visibleChannels.length > 0 && (
                <div className="mt-6 grid grid-cols-2 gap-2.5 w-full max-w-md">
                  {visibleChannels.slice(0, 4).map((ch) => (
                    <motion.button
                      key={`quick-${ch.id}`}
                      type="button"
                      whileHover={{ y: -2, scale: 1.015 }}
                      whileTap={{ scale: 0.97 }}
                      transition={snappySpring}
                      onClick={() => handleSelectChannel(ch)}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.08] text-left transition-colors cursor-pointer"
                    >
                      <div className="w-9 h-8 shrink-0 rounded-lg bg-slate-100 dark:bg-white/[0.06] p-1 flex items-center justify-center overflow-hidden">
                        <ChannelLogo logo={ch.logo} name={ch.name} />
                      </div>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {ch.name}
                      </span>
                    </motion.button>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </div>

        {/* Mobile / Tablet Compact Channel Info & Quick Switcher Below Video */}
        {selectedChannel && !isFullscreen && !isSearchFocused && (
          <div className="lg:hidden bg-white dark:bg-[#0f1218] border-t border-slate-200/80 dark:border-white/[0.07] px-3.5 py-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center justify-center min-w-[2.5rem] h-8 px-2 rounded-lg bg-slate-100 dark:bg-white/[0.08] text-[var(--brand-blue)] text-xs font-semibold tabular-nums shrink-0">
                {selectedChannelNumber}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {selectedChannel.name}
                  </h2>
                  {selectedEpg?.now?.rating && selectedEpg.now.rating.toLowerCase() !== 'none' && selectedEpg.now.rating.toLowerCase() !== 'n/a' && (
                    <span className="text-[11px] text-slate-400 shrink-0">
                      · {selectedEpg.now.rating}
                    </span>
                  )}
                </div>
                {selectedEpg?.now ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {selectedEpg.now.title}
                    {selectedEpg.next ? ` · Next: ${selectedEpg.next.title}` : ''}
                  </p>
                ) : selectedChannelMeta ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {selectedChannelMeta.category} · {selectedChannelMeta.network}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => stepChannel(-1)}
                  aria-label="Previous channel"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepChannel(1)}
                  aria-label="Next channel"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleFavorite(selectedChannel.id)}
                  aria-label={favoriteSet.has(selectedChannel.id) ? 'Remove favorite' : 'Favorite channel'}
                  className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06] transition-colors cursor-pointer ${
                    favoriteSet.has(selectedChannel.id) ? 'text-amber-500 dark:text-amber-400' : 'text-slate-500 hover:text-amber-500 dark:text-slate-300 dark:hover:text-amber-400'
                  }`}
                >
                  <Star className={`w-4 h-4 ${favoriteSet.has(selectedChannel.id) ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>
            {selectedEpg?.now && (
              <div className="mt-2 h-1 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[var(--brand-blue)] rounded-full"
                  style={{ width: `${programmeProgress(selectedEpg.now) * 100}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Channel Guide Sidebar */}
        {isGuideVisible && (
          <div className="w-full lg:w-[380px] xl:w-[410px] flex-1 lg:flex-initial min-h-0 frost-glass border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-white/[0.08] flex flex-col overflow-hidden transition-colors">
            {/* Search Header */}
            <div className="px-4 pt-4 pb-3 border-b border-slate-200/70 dark:border-white/[0.08] shrink-0">
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                  <PointerHighlight rectangleClassName="border-[var(--brand-blue)]/35 bg-[var(--brand-blue)]/8 rounded-md">
                    <ShimmeringText text="Channel guide" duration={2.9} />
                  </PointerHighlight>
                  <AnimateTooltip label="Streaming live right now" side="bottom">
                    <AnimatedShinyText className="text-[11px] font-medium">Live</AnimatedShinyText>
                  </AnimateTooltip>
                </h3>
                <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                  <CountingNumber value={filteredChannels.length} /> channels
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex flex-1 min-w-0 items-center justify-center">
                  <GooeyInput
                    inputRef={guideSearchInputRef}
                    placeholder="Search channels..."
                    value={searchQuery}
                    onValueChange={setSearchQuery}
                    onFocus={() => setIsSearchFocused(true)}
                    onBlur={(e) => {
                      const next = e.relatedTarget as HTMLElement | null;
                      if (next && next.dataset?.keepSearchOpen === 'true') return;
                      window.setTimeout(() => {
                        if (document.activeElement !== guideSearchInputRef.current) {
                          setIsSearchFocused(false);
                        }
                      }, 120);
                    }}
                    collapsedWidth={154}
                    expandedWidth={256}
                    expandedOffset={46}
                    gooeyBlur={5}
                    classNames={{
                      buttonRow: 'h-9',
                      filterWrap: 'h-9',
                      trigger: 'h-9 text-sm px-3.5',
                      bubble: 'size-9',
                      bubbleSurface: 'size-9',
                    }}
                  />
                </div>
                {isSearchFocused && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setIsSearchFocused(false);
                      guideSearchInputRef.current?.blur();
                    }}
                    className="lg:hidden shrink-0 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.07] text-xs font-semibold text-[var(--brand-blue)] cursor-pointer"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>

            {/* Channel List */}
            <div className="flex-1 min-h-0 overflow-y-auto py-1">
              {visibleChannels.map((channel) => (
                <ChannelListItem
                  key={channel.id}
                  channel={channel}
                  number={channelIndex.byId.get(channel.id) ?? 0}
                  isSelected={selectedChannel?.id === channel.id}
                  isFavorite={favoriteSet.has(channel.id)}
                  epg={liveEpgMap[channel.id]}
                  onSelect={handleSelectChannel}
                  onToggleFavorite={toggleFavorite}
                />
              ))}

              {visibleChannels.length === 0 && (
                <div className="px-6 py-14 text-center">
                  <div className="w-11 h-11 mx-auto mb-3 rounded-2xl bg-slate-100 dark:bg-white/[0.05] flex items-center justify-center">
                    <Search className="w-4 h-4 text-slate-400" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No channels found</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Try another name or switch categories.</p>
                </div>
              )}

              {visibleCount < filteredChannels.length && (
                <div className="mx-3 my-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + 160)}
                    className="flex-1 py-3 px-3 rounded-xl bg-white hover:bg-slate-100 dark:bg-white/[0.05] dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    Show more channels ({filteredChannels.length - visibleCount} left)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(filteredChannels.length)}
                    className="py-2.5 px-3 rounded-xl bg-[var(--brand-blue)] hover:opacity-90 text-xs font-bold text-white transition-opacity cursor-pointer shrink-0"
                  >
                    Show all
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default LiveTVView;
