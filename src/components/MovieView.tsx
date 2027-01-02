/* Cinema-style browse UI refresh. Existing data, navigation, playback, watchlist, and modal logic are preserved. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Search,
  Play,
  X,
  Info,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  Home,
  Film,
  MonitorPlay,
  Sparkles,
  BookOpen,
  Tv,
  Bookmark,
  Loader2,
  Star,
  FolderPlus,
  FolderCheck,
  RefreshCw,
  Maximize2,
  RotateCcw,
  Pin,
  Copy,
} from 'lucide-react';
import { WindowsContextMenu, type WindowsContextMenuState } from './WindowsContextMenu';
import {
  watchmodeService,
  WatchmodeMedia,
  WatchmodeNotConfiguredError,
  StreamingArtworkOverride,
  getPosterUrl,
  getBackdropUrl,
  getTextlessArtworkUrl,
  getTitleLogoUrl,
  preloadImages,
  handleWatchmodeImgError,
  scorePartialTitleMatch,
  parseClientSearchQuery,
} from '../services/watchmodeService';
import { watchHistoryService, WatchProgressItem } from '../services/watchHistoryService';
import { smoothEase } from '../utils/animations';
import { MovieTitleLogo } from './MovieTitleLogo';
import { GooeyInput } from './ui/gooey-input';
import { CustomMoviePlayer } from './CustomMoviePlayer';
import { MediaDetailModal } from './MediaDetailModal';
import { LiveTVView } from './LiveTVView';
import { MangaReaderView } from './MangaReaderView';
import { BlurFade } from './magicui';
import { useGenieViewAnimation } from '../hooks/useGenieViewAnimation';
import { MotionHighlight, RippleButton, ShimmeringText } from './animate-ui';
import { PointerHighlight } from './aceternity';

const IS_MOVIE_PERF_LITE =
  typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
const MAX_AUTO_SCROLL_ITEMS = IS_MOVIE_PERF_LITE ? 36 : 240;

interface MovieViewProps {
  onActiveMediaChange?: (info: { title: string; mediaType: 'movie' | 'tv'; season?: number; episode?: number } | null) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  prerollsEnabled?: boolean;
  initialSection?: 'browse' | 'livetv';
}

type CatalogTab = 'all' | 'movies' | 'tv' | 'anime' | 'top_rated';
type TopTenFilter = 'all' | 'movies' | 'tv' | 'anime';

const GENRES = [
  { id: 11, name: 'Horror' },
  { id: 1, name: 'Action' },
  { id: 15, name: 'Sci-Fi' },
  { id: 17, name: 'Thriller' },
  { id: 4, name: 'Comedy' },
  { id: 7, name: 'Drama' },
  { id: 3, name: 'Animation' },
  { id: 2, name: 'Adventure' },
];

const CURATED_GENRE_ROWS: { id: number; name: string }[] = [
  { id: 11, name: 'Horror' },
  { id: 1, name: 'Action' },
  { id: 15, name: 'Sci-Fi' },
  { id: 17, name: 'Thriller' },
  { id: 4, name: 'Comedy' },
];

interface StreamingProviderSpec {
  id: string;
  name: string;
  subtitle: string;
  darkLogo: string;
  invertOnDark?: boolean;
  logoClass: string;
  accentColor: string;
}

// Ordered with flagship services leading the Streaming Providers row
const STREAMING_PROVIDERS: StreamingProviderSpec[] = [
  {
    id: '203',
    name: 'Netflix',
    subtitle: '',
    darkLogo: '/providers/netflix.svg',
    logoClass: 'h-9 sm:h-11 lg:h-12 w-auto max-w-[78%]',
    accentColor: '#e50914',
  },
  {
    id: '26',
    name: 'Prime Video',
    subtitle: '',
    darkLogo: '/providers/prime-video-dark.svg',
    logoClass: 'h-12 sm:h-14 lg:h-16 w-auto max-w-[82%]',
    accentColor: '#00a8e1',
  },
  {
    id: '372',
    name: 'Disney+',
    subtitle: '',
    darkLogo: '/providers/disney-plus-dark.svg',
    logoClass: 'h-12 sm:h-16 lg:h-[72px] w-auto max-w-[80%]',
    accentColor: '#1cc8ff',
  },
  {
    id: '387',
    name: 'Max',
    subtitle: '',
    darkLogo: '/providers/max-dark.svg',
    logoClass: 'h-9 sm:h-11 lg:h-12 w-auto max-w-[76%]',
    accentColor: '#3b82f6',
  },
  {
    id: '157',
    name: 'Hulu',
    subtitle: '',
    darkLogo: '/providers/hulu.svg',
    logoClass: 'h-9 sm:h-11 lg:h-12 w-auto max-w-[76%]',
    accentColor: '#1ce783',
  },
  {
    id: '371',
    name: 'Apple TV+',
    subtitle: '',
    darkLogo: '/providers/apple-tv.svg?v=2',
    logoClass: 'h-9 sm:h-11 lg:h-12 w-auto max-w-[76%]',
    accentColor: '#e4e4e7',
  },
  {
    id: '444,455',
    name: 'Paramount+',
    subtitle: '',
    darkLogo: '/providers/paramount-plus.svg',
    logoClass: 'h-12 sm:h-16 lg:h-[72px] w-auto max-w-[82%]',
    accentColor: '#0064ff',
  },
  {
    id: '388,389',
    name: 'Peacock',
    subtitle: '',
    darkLogo: '/providers/peacock.svg?v=2',
    logoClass: 'h-9 sm:h-11 lg:h-12 w-auto max-w-[82%]',
    accentColor: '#ffdc23',
  },
  {
    id: '79,80',
    name: 'Crunchyroll',
    subtitle: '',
    darkLogo: '/providers/crunchyroll.svg',
    logoClass: 'h-9 sm:h-11 lg:h-12 w-auto max-w-[82%]',
    accentColor: '#ff5e00',
  },
  {
    id: '148',
    name: 'Tubi',
    subtitle: '',
    darkLogo: '/providers/tubi.svg',
    logoClass: 'h-10 sm:h-12 lg:h-14 w-auto max-w-[74%]',
    accentColor: '#faff00',
  },
  {
    id: '232',
    name: 'Starz',
    subtitle: '',
    darkLogo: '/providers/starz.svg',
    logoClass: 'h-7 sm:h-9 lg:h-10 w-auto max-w-[76%]',
    accentColor: '#ffffff',
  },
  {
    id: '492',
    name: 'AMC+',
    subtitle: '',
    darkLogo: '/providers/amc-plus.png',
    logoClass: 'h-10 sm:h-12 lg:h-14 w-auto max-w-[78%]',
    accentColor: '#00d4c8',
  },
  {
    id: '248',
    name: 'MGM+',
    subtitle: '',
    darkLogo: '/providers/mgm-plus.svg',
    logoClass: 'h-9 sm:h-11 lg:h-12 w-auto max-w-[76%]',
    accentColor: '#f5c451',
  },
  {
    id: '390',
    name: 'Pluto TV',
    subtitle: '',
    darkLogo: '/providers/pluto-tv.svg',
    logoClass: 'h-10 sm:h-12 lg:h-14 w-auto max-w-[80%]',
    accentColor: '#fff200',
  },
  {
    id: '453',
    name: 'The Roku Channel',
    subtitle: '',
    darkLogo: '/providers/roku-channel.svg',
    logoClass: 'h-9 sm:h-11 lg:h-12 w-auto max-w-[82%]',
    accentColor: '#a855f7',
  },
  {
    id: '181',
    name: 'MUBI',
    subtitle: '',
    darkLogo: '/providers/mubi.svg',
    logoClass: 'h-8 sm:h-10 lg:h-11 w-auto max-w-[78%]',
    accentColor: '#ffffff',
  },
];

function getItemYear(item: WatchmodeMedia): string | null {
  const raw = item.release_date || item.first_air_date || item.digital_release_date || item.theatrical_release_date || '';
  const match = String(raw).match(/^(\d{4})/);
  return match ? match[1] : null;
}

function parseItemReleaseMs(item: WatchmodeMedia): number | null {
  const raw = item.digital_release_date || item.release_date || item.first_air_date || '';
  const match = String(raw).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const ts = Date.UTC(year, month, day);
  return Number.isNaN(ts) ? null : ts;
}

/**
 * Strictly true ONLY when TMDB reports a real release date that is
 * already out (<= today) and within the last 90 days — never random or future titles.
 */
function isItemRecentlyAdded(item: WatchmodeMedia): boolean {
  const ts = parseItemReleaseMs(item);
  if (ts === null) return false;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = (todayUtc - ts) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= 90;
}

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(list: T[], seedStr: string): T[] {
  if (list.length <= 1) return list;
  const out = [...list];
  let s = hashSeed(seedStr) || 1;
  const nextRand = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1000000) / 1000000;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function formatRemainingTime(currentTime: number, duration: number): string {
  if (!duration || duration <= 0) return '';
  const rem = Math.max(0, duration - currentTime);
  const mins = Math.floor(rem / 60);
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) {
    const leftMins = mins % 60;
    return `${hrs}h ${leftMins}m left`;
  }
  return `${mins}m left`;
}

function formatDurationTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function renderHighlightedTitle(text: string, tokens: string[]): React.ReactNode {
  const usable = tokens.filter((t) => t.length >= 2);
  if (!usable.length) return text;
  const escaped = usable.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return text;
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    usable.some((tok) => part.toLowerCase() === tok) ? (
      <span key={idx} className="text-red-400 font-semibold">
        {part}
      </span>
    ) : (
      part
    )
  );
}

/**
 * Full-bleed edge-to-edge dark cinema Hero Spotlight banner
 */
const CinemaHero = React.memo(function CinemaHero({
  featuredItem,
  spotlightCandidates,
  isSaved,
  onToggleSave,
  onSelectSpotlight,
  onWatchNow,
  onOpenDetails,
}: {
  featuredItem: WatchmodeMedia | null;
  spotlightCandidates: WatchmodeMedia[];
  isSaved: boolean;
  onToggleSave: (media: WatchmodeMedia) => void;
  onSelectSpotlight: (media: WatchmodeMedia) => void;
  onWatchNow: (media: WatchmodeMedia) => void;
  onOpenDetails: (media: WatchmodeMedia) => void;
}) {
  const [isPaused, setIsPaused] = useState(false);

  const slides = spotlightCandidates.slice(0, 6);
  const activeIdx = featuredItem
    ? Math.max(0, slides.findIndex((c) => String(c.id) === String(featuredItem.id)))
    : 0;

  useEffect(() => {
    if (IS_MOVIE_PERF_LITE || isPaused || slides.length <= 1) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      const next = slides[(activeIdx + 1) % slides.length];
      if (next) onSelectSpotlight(next);
    }, 8500);
    return () => window.clearInterval(timer);
  }, [activeIdx, isPaused, slides, onSelectSpotlight]);

  if (!featuredItem) return null;

  const isTV = featuredItem.media_type === 'tv' || (!featuredItem.title && !!featuredItem.first_air_date);
  const title = isTV ? (featuredItem.name || featuredItem.title || 'Untitled') : (featuredItem.title || featuredItem.name || 'Untitled');
  const rawHeroArt = featuredItem.backdrop_path || featuredItem.poster_path;
  const backdropUrl = getTextlessArtworkUrl(featuredItem, 'backdrop', rawHeroArt) || (rawHeroArt ? getBackdropUrl(rawHeroArt, 'w1280') : null);
  const heroLogoUrl = getTitleLogoUrl(featuredItem);
  const year = getItemYear(featuredItem);
  const rating = Number(featuredItem.vote_average) > 0 ? Number(featuredItem.vote_average).toFixed(1) : null;
  const firstGenre = (() => {
    const g = (featuredItem as any).genres?.[0];
    if (typeof g === 'string') return g;
    if (g?.name) return String(g.name);
    return isTV ? 'Series' : 'Movie';
  })();

  const stepSlide = (delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (slides.length <= 1) return;
    const nextIdx = (activeIdx + delta + slides.length) % slides.length;
    onSelectSpotlight(slides[nextIdx]);
  };

  return (
    <section
      aria-label="Featured showcase"
      className="relative w-full min-h-[390px] sm:min-h-[560px] lg:min-h-[650px] xl:min-h-[720px] overflow-hidden bg-[#080809] cursor-pointer group"
      onClick={() => onOpenDetails(featuredItem)}
      onMouseEnter={() => {
        setIsPaused(true);
        watchmodeService.prefetchDetails(featuredItem.id, isTV ? 'tv' : 'movie');
      }}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Full-bleed background photography */}
      {IS_MOVIE_PERF_LITE ? (
        backdropUrl && (
          <img
            src={backdropUrl}
            alt={title}
            loading="eager"
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-[center_22%]"
            onError={(e) => handleWatchmodeImgError(e, rawHeroArt)}
          />
        )
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {backdropUrl && (
            <motion.img
              key={backdropUrl}
              src={backdropUrl}
              alt={title}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              initial={{ opacity: 0.25, scale: 1.02 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.42, ease: smoothEase }}
              className="absolute inset-0 w-full h-full object-cover object-[center_22%] transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              onError={(e) => handleWatchmodeImgError(e, rawHeroArt)}
            />
          )}
        </AnimatePresence>
      )}

      {/* Measured matte-obsidian contrast scrims merging straight into #0a0a0c */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0c] via-[#0a0a0c]/35 to-black/25 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0c]/92 via-[#0a0a0c]/55 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-24 sm:h-28 bg-gradient-to-t from-[#0a0a0c] to-transparent pointer-events-none" />

      {/* Outer prev/next chevrons */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous featured title"
            onClick={(e) => stepSlide(-1, e)}
            className="hidden sm:flex items-center justify-center absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full text-white/65 hover:text-white hover:bg-black/45 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            aria-label="Next featured title"
            onClick={(e) => stepSlide(1, e)}
            className="flex items-center justify-center absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full text-white/75 hover:text-white hover:bg-black/45 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer touch-manipulation"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </>
      )}

      {/* Foreground Focal Stack */}
      <div className="relative z-10 h-full min-h-[390px] sm:min-h-[560px] lg:min-h-[650px] xl:min-h-[720px] flex flex-col justify-end pl-5 pr-12 sm:px-10 lg:px-16 xl:px-20 pb-10 sm:pb-16 lg:pb-20 pt-12 sm:pt-16">
        <div className="max-w-md sm:max-w-xl space-y-3 sm:space-y-4">
          <MovieTitleLogo
            title={title}
            logoUrl={heroLogoUrl}
            imdbId={featuredItem.imdb_id}
            tmdbId={featuredItem.tmdb_id ?? featuredItem.id}
            mediaType={isTV ? 'tv' : 'movie'}
            size="hero"
          />

          {/* Unboxed typographic metadata strip matching clean cinema rhythm */}
          <div className="flex flex-wrap items-center gap-3.5 text-xs sm:text-sm text-zinc-300 tabular-nums">
            {rating && (
              <span className="inline-flex items-center gap-1">
                <span className="text-sm sm:text-[15px] font-bold text-white">{rating}</span>
                <span className="text-zinc-400 text-[11px]">/ 10</span>
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 ml-0.5" />
              </span>
            )}
            {rating && year && <span aria-hidden="true" className="text-white/20">|</span>}
            {year && <span className="text-zinc-300 font-medium">{year}</span>}
            {(rating || year) && <span aria-hidden="true" className="text-white/20">|</span>}
            <span className="text-zinc-300 font-medium">{firstGenre}</span>
          </div>

          {featuredItem.overview && (
            <p className="text-sm sm:text-[15px] text-zinc-300/85 leading-relaxed line-clamp-2 sm:line-clamp-3 max-w-xl">
              {featuredItem.overview}
            </p>
          )}

          {/* Sharp compact cinema actions */}
          <div className="pt-1.5 flex flex-wrap items-center gap-2 sm:gap-2.5">
            <RippleButton
              type="button"
              rippleColor="rgba(0, 0, 0, 0.16)"
              onClick={(e) => {
                e.stopPropagation();
                onWatchNow(featuredItem);
              }}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 sm:px-5 rounded-md bg-white hover:bg-zinc-200 text-zinc-950 text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap touch-manipulation"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Now</span>
            </RippleButton>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(featuredItem);
              }}
              className={`inline-flex items-center justify-center gap-2 h-10 px-3.5 sm:px-4 rounded-md border text-xs sm:text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98] touch-manipulation ${
                isSaved
                  ? 'bg-red-600/20 border-red-500/45 text-red-100 hover:bg-red-600/30'
                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.16] text-white backdrop-blur-sm'
              }`}
            >
              {isSaved ? <FolderCheck className="w-3.5 h-3.5 text-red-400" /> : <FolderPlus className="w-3.5 h-3.5" />}
              <span>{isSaved ? 'In List' : 'Add to List'}</span>
            </button>

            <button
              type="button"
              aria-label={`More info about ${title}`}
              title="Details & episodes"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetails(featuredItem);
              }}
              className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.12] text-zinc-200 hover:text-white transition-colors cursor-pointer touch-manipulation"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Subtle progress dashes */}
        {slides.length > 1 && (
          <div
            className="hidden sm:flex items-center gap-1.5 mt-6"
            onClick={(e) => e.stopPropagation()}
          >
            {slides.map((c, idx) => (
              <button
                key={`hero-dot-${c.id}`}
                type="button"
                aria-label={`Show ${c.title || c.name || 'featured title'}`}
                onClick={() => onSelectSpotlight(c)}
                className={`h-1 rounded-full transition-all duration-200 cursor-pointer ${
                  idx === activeIdx ? 'w-6 bg-white' : 'w-2 bg-white/30 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
});

/**
 * Vertical 2:3 Cinema Poster Card (used for TOP 10, Genre rows, My List, Search & Explore grid)
 */
const PosterCard = React.memo(function PosterCard({
  item,
  index = 0,
  rank,
  compact = false,
  isSaved = false,
  highlightTokens = [],
  showMeta = true,
  onToggleSave,
  onSelect,
}: {
  item: WatchmodeMedia;
  index?: number;
  rank?: number;
  compact?: boolean;
  isSaved?: boolean;
  highlightTokens?: string[];
  showMeta?: boolean;
  onToggleSave?: (media: WatchmodeMedia) => void;
  onSelect: (media: WatchmodeMedia) => void;
}) {
  const isTV = item.media_type === 'tv' || (!item.title && !!item.first_air_date);
  const rawPosterArt = item.poster_path || item.backdrop_path;
  const posterUrl = getTextlessArtworkUrl(item, 'poster', rawPosterArt) || (rawPosterArt ? getPosterUrl(rawPosterArt, 'w500') : null);
  const logoUrl = getTitleLogoUrl(item);
  const name = isTV ? (item.name || item.title || 'Untitled') : (item.title || item.name || 'Untitled');
  const year = getItemYear(item);
  const rating = Number(item.vote_average) > 0 ? Number(item.vote_average).toFixed(1) : null;
  const showRecentBadge = isItemRecentlyAdded(item);

  return (
    <article
      onClick={() => onSelect(item)}
      onMouseEnter={() => watchmodeService.prefetchDetails(item.id, isTV ? 'tv' : 'movie')}
      className={`group relative cursor-pointer select-none flex flex-col touch-pan-x touch-pan-y ${
        typeof rank === 'number' ? (rank >= 10 ? 'pl-9 sm:pl-11 lg:pl-12' : 'pl-7 sm:pl-9 lg:pl-10') : ''
      }`}
    >
      {/* Wrapper binds rank numeral bottom-0 strictly flush to the poster bottom edge */}
      <div className="relative w-full">
        {/* Oversized outlined rank numeral flush with poster bottom-left */}
        {typeof rank === 'number' && (
          <span
            aria-hidden="true"
            className={`absolute bottom-0 z-0 tabular-nums cinema-rank-stroke ${
              rank >= 10
                ? 'text-[48px] sm:text-[62px] lg:text-[74px] -left-9 sm:-left-11 lg:-left-12'
                : 'text-[64px] sm:text-[82px] lg:text-[96px] -left-7 sm:-left-9 lg:-left-10'
            }`}
          >
            {rank}
          </span>
        )}

        {/* Portrait 2:3 Poster Frame */}
        <div className="relative z-10 aspect-[2/3] w-full rounded-lg overflow-hidden bg-[#16161a] border border-white/[0.06] group-hover:border-white/25 transition-[border-color,transform] duration-200">
          {posterUrl ? (
            <img
              src={posterUrl}
              alt={name}
              loading={index < (IS_MOVIE_PERF_LITE ? 4 : 8) ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={index < 4 ? 'high' : 'auto'}
              referrerPolicy="no-referrer"
              onError={(e) => handleWatchmodeImgError(e, rawPosterArt)}
              className="w-full h-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 text-zinc-400 text-xs font-medium px-2 text-center">
              {name}
            </div>
          )}

          {/* Measured bottom scrim so title logo & Recently Added badge read crisply */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

          {/* Movie / TV title logo overlay — elevated cleanly above the Recently Added badge */}
          <div
            className={`pointer-events-none absolute inset-x-2 z-10 flex items-end justify-center ${
              showRecentBadge ? 'bottom-7 sm:bottom-8' : 'bottom-2.5'
            }`}
          >
            <MovieTitleLogo
              title={name}
              logoUrl={logoUrl}
              imdbId={item.imdb_id}
              tmdbId={item.tmdb_id ?? item.id}
              mediaType={isTV ? 'tv' : 'movie'}
              size="compact"
              loading={index < (IS_MOVIE_PERF_LITE ? 4 : 10) ? 'eager' : 'lazy'}
              fetchPriority={index < 4 ? 'high' : 'auto'}
            />
          </div>

          {/* Slim red Recently Added micro-strip (strictly real past-90-day releases only) */}
          {showRecentBadge && (
            <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-1.5 z-10 whitespace-nowrap bg-[#dc2626] text-white text-[8.5px] sm:text-[9px] font-semibold leading-none px-1.5 py-[3px] rounded-[3px] shadow-sm tracking-tight">
              Recently Added
            </span>
          )}

        {/* Quick watchlist toggle */}
        {onToggleSave && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(item);
            }}
            aria-label={isSaved ? `Remove ${name} from list` : `Add ${name} to list`}
            title={isSaved ? 'In your list' : 'Add to list'}
            className={`absolute top-1.5 right-1.5 z-20 w-8 h-8 sm:w-7 sm:h-7 rounded-md flex items-center justify-center transition-opacity duration-150 cursor-pointer touch-manipulation ${
              isSaved
                ? 'bg-red-600 text-white opacity-100'
                : 'bg-black/65 hover:bg-black/85 border border-white/15 text-white opacity-85 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        )}

        {/* Centered Play affordance on hover */}
        <div className="pointer-events-none absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center justify-center">
          <div className="w-9 h-9 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-lg scale-90 group-hover:scale-100 transition-transform duration-200">
            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
          </div>
        </div>
      </div>
      </div>

      {/* Clean unboxed title & metadata below poster */}
      <div className={`relative z-10 pt-2 space-y-0.5 ${compact ? 'px-0' : 'px-0.5'}`}>
        <h4 className="text-[12.5px] sm:text-[13px] font-medium text-zinc-100 group-hover:text-white truncate leading-snug">
          {highlightTokens.length > 0 ? renderHighlightedTitle(name, highlightTokens) : name}
        </h4>
        {showMeta && (
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 tabular-nums truncate">
            {rating && (
              <span className="inline-flex items-center gap-0.5 text-zinc-200 font-medium">
                <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
                {rating}
              </span>
            )}
            {rating && year && <span aria-hidden="true" className="text-zinc-600">·</span>}
            {year && <span>{year}</span>}
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span>{isTV ? 'TV' : 'Movie'}</span>
          </div>
        )}
      </div>
    </article>
  );
});

/**
 * Reusable horizontal poster shelf with clean header chevrons
 */
const GenrePosterRow = React.memo(function GenrePosterRow({
  title,
  items,
  watchlistIds,
  onToggleSave,
  onSelect,
  onSeeAll,
}: {
  title: string;
  items: WatchmodeMedia[];
  watchlistIds: Set<string>;
  onToggleSave: (media: WatchmodeMedia) => void;
  onSelect: (media: WatchmodeMedia) => void;
  onSeeAll?: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  if (!items.length) return null;

  return (
    <section aria-label={title} className="space-y-4 sm:space-y-5 perf-section-cv">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-base sm:text-lg font-semibold tracking-tight text-white">
            {title}
          </h2>
          {onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              className="text-[11.5px] font-medium text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
            >
              See all
            </button>
          )}
        </div>
        <div className="hidden sm:flex items-center gap-1">
          <button
            type="button"
            aria-label={`Scroll ${title} left`}
            onClick={() => scrollRef.current?.scrollBy({ left: -520, behavior: 'smooth' })}
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={`Scroll ${title} right`}
            onClick={() => scrollRef.current?.scrollBy({ left: 520, behavior: 'smooth' })}
            className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex items-start gap-3 sm:gap-4 overflow-x-auto pb-2 pr-2 cinema-rail-scroll"
      >
        {items.slice(0, 18).map((item, idx) => {
          const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
          return (
            <div key={`${title}-${mType}-${item.id}`} className="shrink-0 snap-start w-[148px] sm:w-[174px] lg:w-[198px] xl:w-[210px]">
              <PosterCard
                item={item}
                index={idx + 12}
                compact
                showMeta={false}
                isSaved={watchlistIds.has(String(item.id))}
                onToggleSave={onToggleSave}
                onSelect={onSelect}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
});

function getAdaptiveSearchDelayMs(raw: string): number {
  const clean = raw.trim();
  if (!clean) return 0;
  if (/^tt\d{4,12}$/i.test(clean)) return 1000;
  const words = clean.split(/\s+/).filter(Boolean);
  const hasYear = words.length >= 2 && words.some((w) => /^(19\d{2}|20[0-3]\d)$/.test(w));
  if (hasYear || words.length >= 3 || (words.length >= 2 && clean.length >= 12)) {
    return 900;
  }
  if (clean.length >= 6 || words.length >= 2) {
    return 1100;
  }
  return 1350;
}

export const MovieView: React.FC<MovieViewProps> = React.memo(({
  onActiveMediaChange,
  searchQuery,
  onSearchChange,
  prerollsEnabled = true,
  initialSection = 'browse',
}) => {
  const [activeTab, setActiveTab] = useState<CatalogTab>('all');
  const [topTenFilter, setTopTenFilter] = useState<TopTenFilter>('all');
  const [showMyListView, setShowMyListView] = useState(false);
  const [showLiveTVView, setShowLiveTVView] = useState<boolean>(initialSection === 'livetv');
  const [showMangaView, setShowMangaView] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [tabContextMenu, setTabContextMenu] = useState<WindowsContextMenuState | null>(null);
  const [viewportWidth, setViewportWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1024));
  const genieContainerRef = useGenieViewAnimation<HTMLDivElement>('movies');

  const handleTabContextMenu = (
    e: React.MouseEvent,
    tabKey: 'all' | 'movies' | 'tv' | 'anime' | 'manga' | 'livetv' | 'mylist',
    tabLabel: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setTabContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: `${tabLabel} Tab`,
      items: [
        {
          id: `tab-open-${tabKey}`,
          label: `Open ${tabLabel}`,
          icon: Play,
          onSelect: () => {
            if (tabKey === 'livetv') {
              setShowMyListView(false);
              setShowMangaView(false);
              setShowLiveTVView(true);
            } else if (tabKey === 'manga') {
              setShowLiveTVView(false);
              setShowMyListView(false);
              setShowMangaView(true);
            } else if (tabKey === 'mylist') {
              setShowLiveTVView(false);
              setShowMangaView(false);
              setShowMyListView(true);
            } else {
              setShowLiveTVView(false);
              setShowMangaView(false);
              setShowMyListView(false);
              setActiveTab(tabKey);
              setTopTenFilter(tabKey);
            }
          },
        },
        {
          id: `tab-refresh-${tabKey}`,
          label: `Refresh ${tabLabel} Feed`,
          icon: RefreshCw,
          onSelect: () => {
            setTabSeed((s) => s + 1);
            if (tabKey === 'manga') {
              sessionStorage.removeItem('frosted_mangapill_home_v1');
            }
          },
        },
        {
          id: `tab-top-${tabKey}`,
          label: 'Filter by Top Rated',
          icon: Star,
          onSelect: () => {
            setShowLiveTVView(false);
            setShowMangaView(false);
            setShowMyListView(false);
            if (tabKey === 'movies' || tabKey === 'tv' || tabKey === 'anime') {
              setActiveTab(tabKey);
              setTopTenFilter(tabKey);
            }
          },
        },
        {
          id: `tab-search-${tabKey}`,
          label: `Search in ${tabLabel}`,
          icon: Search,
          onSelect: () => {
            setShowSearchBar(true);
            stageSearchInputRef.current?.focus();
          },
        },
        {
          id: `tab-cinema-${tabKey}`,
          label: 'Cinema Focus Mode',
          icon: Maximize2,
          onSelect: () => {
            if (typeof document !== 'undefined') {
              if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen?.().catch(() => {});
              }
            }
          },
        },
        { id: `tab-sep-1-${tabKey}`, separator: true },
        {
          id: `tab-reset-${tabKey}`,
          label: 'Reset Filters & Sort',
          icon: RotateCcw,
          onSelect: () => {
            setSelectedGenreId(null);
            setSelectedProviderId(null);
            setQuery('');
            setCommittedQuery('');
          },
        },
        {
          id: `tab-pin-${tabKey}`,
          label: 'Pin as Default Startup View',
          icon: Pin,
          onSelect: () => {
            try {
              localStorage.setItem('frosthub_default_movie_tab', tabKey);
            } catch {}
          },
        },
        {
          id: `tab-bookmark-${tabKey}`,
          label: 'Bookmark Current Section',
          icon: Bookmark,
          onSelect: () => {
            setShowMyListView(true);
          },
        },
        {
          id: `tab-copy-${tabKey}`,
          label: `Copy Link to ${tabLabel}`,
          icon: Copy,
          onSelect: () => {
            if (typeof navigator !== 'undefined' && navigator.clipboard) {
              const url = new URL(window.location.href);
              url.searchParams.set('tab', tabKey);
              navigator.clipboard.writeText(url.toString()).catch(() => {});
            }
          },
        },
        {
          id: `tab-clear-${tabKey}`,
          label: 'Clear Section Cache',
          icon: Trash2,
          danger: true,
          onSelect: () => {
            setItems([]);
            setIsLoading(true);
            setTabSeed((s) => s + 1);
          },
        },
      ],
    });
  };

  useEffect(() => {
    if (initialSection === 'livetv') {
      setShowLiveTVView(true);
      setShowMangaView(false);
      setShowMyListView(false);
    }
  }, [initialSection]);

  const effectiveTopTenFilter: TopTenFilter =
    activeTab === 'movies'
      ? 'movies'
      : activeTab === 'tv'
        ? 'tv'
        : activeTab === 'anime'
          ? 'anime'
          : topTenFilter;

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isCompactMobile = viewportWidth < 640;
  const gooeyExpandedWidth = isCompactMobile
    ? Math.max(176, Math.min(244, viewportWidth - 116))
    : 272;
  const gooeyExpandedOffset = isCompactMobile ? 42 : 48;

  const [selectedGenreId, setSelectedGenreId] = useState<number | null>(null);
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [internalQuery, setInternalQuery] = useState('');
  const query = searchQuery ?? internalQuery;
  const setQuery = onSearchChange ?? setInternalQuery;
  const [committedQuery, setCommittedQuery] = useState(() => (searchQuery ?? '').trim());
  const [resultsQuery, setResultsQuery] = useState('');

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setCommittedQuery('');
      return;
    }
    if (trimmed === committedQuery) return;
    const delayMs = getAdaptiveSearchDelayMs(trimmed);
    const timer = window.setTimeout(() => {
      setCommittedQuery(trimmed);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [query, committedQuery]);

  const [tabSeed, setTabSeed] = useState<number>(() => Math.floor(Math.random() * 100000) + 1);
  const lastFeaturedIdRef = useRef<string | null>(null);

  const initialSnap = watchmodeService.getInstantFeedSnapshot('all', null, '');
  const pickFeatured = (list: WatchmodeMedia[] | null | undefined, seedKey = '') => {
    if (!list?.length) return null;
    const withBackdrop = list.filter((x) => x.backdrop_path && x.backdrop_path !== x.poster_path);
    const pool = withBackdrop.length > 0 ? withBackdrop : list;
    const candidates =
      pool.length > 1 && lastFeaturedIdRef.current
        ? pool.filter((x) => String(x.id) !== lastFeaturedIdRef.current)
        : pool;
    const ordered = seededShuffle(candidates.length > 0 ? candidates : pool, `hero-${seedKey || Date.now()}`);
    const picked = ordered[0] || pool[0] || null;
    if (picked) lastFeaturedIdRef.current = String(picked.id);
    return picked;
  };

  const [items, setItems] = useState<WatchmodeMedia[]>(() => initialSnap || []);
  const [featuredItem, setFeaturedItem] = useState<WatchmodeMedia | null>(() => pickFeatured(initialSnap, `init-${tabSeed}`));
  const [isLoading, setIsLoading] = useState(() => !initialSnap);
  const [isMoreLoading, setIsMoreLoading] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState<WatchmodeMedia | null>(null);
  const [playingInfo, setPlayingInfo] = useState<{ media: WatchmodeMedia; season?: number; episode?: number } | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Separate Top 10 cache state for instant All / Movies / TV / Anime switching
  const [topTenPool, setTopTenPool] = useState<{
    all: WatchmodeMedia[];
    movies: WatchmodeMedia[];
    tv: WatchmodeMedia[];
    anime: WatchmodeMedia[];
  }>({
    all: initialSnap?.slice(0, 10) || [],
    movies: [],
    tv: [],
    anime: [],
  });
  const [topTenLoading, setTopTenLoading] = useState(false);

  // Curated genre poster rows stored SEPARATELY per tab ('all' | 'movie' | 'tv' | 'anime') so tabs never mirror the same titles
  const [genreRowsByType, setGenreRowsByType] = useState<
    Record<'all' | 'movie' | 'tv' | 'anime', Record<number, WatchmodeMedia[]>>
  >({
    all: {},
    movie: {},
    tv: {},
    anime: {},
  });
  const activeGenreMediaType: 'all' | 'movie' | 'tv' | 'anime' =
    activeTab === 'tv' ? 'tv' : activeTab === 'movies' ? 'movie' : activeTab === 'anime' ? 'anime' : 'all';
  const genreRows = genreRowsByType[activeGenreMediaType];

  const [watchlist, setWatchlist] = useState<WatchmodeMedia[]>(() => {
    try {
      const raw = localStorage.getItem('frosthub_movie_watchlist');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const toggleWatchlist = (media: WatchmodeMedia) => {
    setWatchlist((prev) => {
      const exists = prev.some((x) => String(x.id) === String(media.id));
      const next = exists ? prev.filter((x) => String(x.id) !== String(media.id)) : [media, ...prev].slice(0, 60);
      try {
        localStorage.setItem('frosthub_movie_watchlist', JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const watchlistIds = useMemo(() => new Set(watchlist.map((x) => String(x.id))), [watchlist]);

  const filterKey = `${activeTab}|${selectedGenreId ?? 'all'}|${selectedProviderId ?? 'all'}|${committedQuery}`;
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [continueWatchingList, setContinueWatchingList] = useState<WatchProgressItem[]>(() => watchHistoryService.getAll());
  const [streamingArtOverrides, setStreamingArtOverrides] = useState<Record<string, StreamingArtworkOverride>>(() =>
    watchmodeService.getCachedStreamingArtworkMap()
  );

  const applyArtOverride = (item: WatchmodeMedia): WatchmodeMedia => {
    const ov =
      (item.watchmode_id ? streamingArtOverrides[String(item.watchmode_id)] : undefined) ||
      streamingArtOverrides[String(item.id)] ||
      (item.tmdb_id ? streamingArtOverrides[String(item.tmdb_id)] : undefined) ||
      (item.imdb_id ? streamingArtOverrides[String(item.imdb_id)] : undefined);
    if (!ov?.provider_artwork_url) return item;
    if (item.provider_artwork_url === ov.provider_artwork_url && item.backdrop_path === ov.backdrop_path) {
      return item;
    }
    return {
      ...item,
      backdrop_path: ov.backdrop_path || ov.provider_artwork_url,
      provider_artwork_url: ov.provider_artwork_url,
      provider_artwork_source: ov.provider_artwork_source || item.provider_artwork_source || null,
    };
  };

  const [searchSort, setSearchSort] = useState<'match' | 'newest' | 'rating'>('match');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => watchmodeService.getRecentSearches());
  const stageSearchInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const providerScrollRef = useRef<HTMLDivElement>(null);
  const trendingScrollRef = useRef<HTMLDivElement>(null);
  const providerSectionRef = useRef<HTMLElement>(null);
  const providerAnchorRef = useRef<number | null>(null);
  const prevTabRef = useRef<CatalogTab>(activeTab);
  const prevQueryRef = useRef<string>(committedQuery);
  const requestSeqRef = useRef(0);

  // Keep viewport locked on Streaming Providers row when toggling a provider filter so hiding Hero/Top 10 above never yanks scroll upward
  useLayoutEffect(() => {
    const anchor = providerAnchorRef.current;
    if (anchor === null) return;
    providerAnchorRef.current = null;
    const scroller = scrollContainerRef.current;
    const section = providerSectionRef.current;
    if (!scroller || !section) return;
    const current = section.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    const delta = current - anchor;
    if (Math.abs(delta) > 1) {
      scroller.scrollTop += delta;
    }
  }, [selectedProviderId]);

  // Press "/" to open and focus search bar without jumping scroll
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
      if (playingInfo || selectedMedia) return;
      e.preventDefault();
      setShowSearchBar(true);
      window.setTimeout(() => stageSearchInputRef.current?.focus({ preventScroll: true }), 40);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playingInfo, selectedMedia]);

  useEffect(() => {
    if (query.trim()) setShowSearchBar(true);
  }, [query]);

  useEffect(() => {
    if (!onActiveMediaChange) return;
    if (!playingInfo) {
      onActiveMediaChange(null);
      return;
    }
    const m = playingInfo.media;
    const isTV = m.media_type === 'tv' || !!m.first_air_date;
    onActiveMediaChange({
      title: m.title || m.name || 'Untitled',
      mediaType: isTV ? 'tv' : 'movie',
      ...(isTV ? { season: playingInfo.season ?? 1, episode: playingInfo.episode ?? 1 } : {}),
    });
  }, [playingInfo, onActiveMediaChange]);

  useEffect(() => {
    setContinueWatchingList(watchHistoryService.getAll());
    return watchHistoryService.subscribeWatchHistory((nextItems) => {
      setContinueWatchingList(nextItems);
    });
  }, []);

  // Load Top 10 slice lazily when user switches All / Movies / TV tabs or toggle
  useEffect(() => {
    if (effectiveTopTenFilter === 'all') {
      if (topTenPool.all.length === 0 && activeTab === 'all' && items.length > 0 && !committedQuery && !selectedGenreId && !selectedProviderId) {
        setTopTenPool((prev) => ({ ...prev, all: items.slice(0, 10) }));
      }
      return;
    }
    if (topTenPool[effectiveTopTenFilter].length > 0) return;
    let cancelled = false;
    setTopTenLoading(true);
    const promise =
      effectiveTopTenFilter === 'movies'
        ? watchmodeService.getPopularMovies(1)
        : effectiveTopTenFilter === 'anime'
          ? watchmodeService.getPopularAnime(1)
          : watchmodeService.getPopularTV(1);
    promise
      .then((res) => {
        if (cancelled || !Array.isArray(res)) return;
        setTopTenPool((prev) => ({
          ...prev,
          [effectiveTopTenFilter]: res.filter((x) => Boolean(x.title || x.name)).slice(0, 10),
        }));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setTopTenLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveTopTenFilter, topTenPool.movies.length, topTenPool.tv.length, topTenPool.anime.length, activeTab, items, committedQuery, selectedGenreId, selectedProviderId]);

  // Populate curated Genre rows per tab ('all' | 'movie' | 'tv' | 'anime') so Home, Movies, TV, and Anime each show different titles
  useEffect(() => {
    if (committedQuery.trim() || selectedGenreId !== null || selectedProviderId !== null || showMyListView || showMangaView || showLiveTVView) return;
    let cancelled = false;
    const mediaType: 'all' | 'movie' | 'tv' | 'anime' =
      activeTab === 'tv' ? 'tv' : activeTab === 'movies' ? 'movie' : activeTab === 'anime' ? 'anime' : 'all';
    const currentBucket = genreRowsByType[mediaType] || {};
    const missing = CURATED_GENRE_ROWS.filter((g) => !currentBucket[g.id]?.length);
    if (!missing.length) return;

    Promise.allSettled(
      missing.map(async (g) => {
        const data = await watchmodeService.discoverByGenre(g.id, mediaType, 1);
        return { id: g.id, data: data.filter((x) => Boolean(x.title || x.name)) };
      })
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<number, WatchmodeMedia[]> = {};
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value.data.length > 0) {
          updates[r.value.id] = r.value.data;
        }
      }
      if (Object.keys(updates).length > 0) {
        setGenreRowsByType((prev) => ({
          ...prev,
          [mediaType]: { ...prev[mediaType], ...updates },
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, committedQuery, selectedGenreId, selectedProviderId, showMyListView, showMangaView, showLiveTVView, genreRowsByType]);

  // Keep Top 10 "All" synced with default trending feed
  useEffect(() => {
    if (activeTab === 'all' && !committedQuery && selectedGenreId === null && selectedProviderId === null && items.length > 0) {
      setTopTenPool((prev) => (prev.all.length > 0 ? prev : { ...prev, all: items.slice(0, 10) }));
    }
  }, [items, activeTab, committedQuery, selectedGenreId, selectedProviderId]);

  const fetchCatalogForPage = async (targetPage: number, reset: boolean, hasInstantSnap = false) => {
    const seq = ++requestSeqRef.current;
    const trimmedQuery = committedQuery.trim();
    if (reset) {
      setCatalogError(null);
      if (!hasInstantSnap) setIsLoading(true);
    } else {
      setIsMoreLoading(true);
    }

    try {
      let results: WatchmodeMedia[] = [];
      let moreAvailable = true;

      if (trimmedQuery) {
        const searchTab =
          activeTab === 'movies' ? 'movies' : activeTab === 'tv' ? 'tv' : activeTab === 'anime' ? 'anime' : 'all';
        const resp = await watchmodeService.searchMultiPaginated(trimmedQuery, targetPage, searchTab);
        results = resp.results;
        moreAvailable = resp.hasMore;
      } else if (selectedProviderId !== null) {
        if (activeTab === 'all' || activeTab === 'top_rated') {
          results = await watchmodeService.discoverByProviderAll(
            selectedProviderId,
            targetPage,
            selectedGenreId,
            activeTab === 'top_rated' ? 'relevance_desc' : 'popularity_desc'
          );
        } else {
          results = await watchmodeService.discoverByProvider(
            selectedProviderId,
            activeTab === 'tv' ? 'tv' : activeTab === 'anime' ? 'anime' : 'movie',
            targetPage,
            selectedGenreId
          );
        }
      } else if (selectedGenreId !== null) {
        const genreMediaType =
          activeTab === 'tv' ? 'tv' : activeTab === 'movies' ? 'movie' : activeTab === 'anime' ? 'anime' : 'all';
        results = await watchmodeService.discoverByGenre(selectedGenreId, genreMediaType, targetPage);
        const meta = watchmodeService.getCatalogMeta(activeTab, selectedGenreId, null, targetPage);
        if (meta) moreAvailable = meta.hasMore;
      } else if (activeTab === 'all') {
        results = await watchmodeService.getTrending('all', 'week', targetPage);
        const meta = watchmodeService.getCatalogMeta('all', null, null, targetPage);
        if (meta) moreAvailable = meta.hasMore;
      } else if (activeTab === 'movies') {
        results = await watchmodeService.getPopularMovies(targetPage);
        const meta = watchmodeService.getCatalogMeta('movies', null, null, targetPage);
        if (meta) moreAvailable = meta.hasMore;
      } else if (activeTab === 'tv') {
        results = await watchmodeService.getPopularTV(targetPage);
        const meta = watchmodeService.getCatalogMeta('tv', null, null, targetPage);
        if (meta) moreAvailable = meta.hasMore;
      } else if (activeTab === 'anime') {
        results = await watchmodeService.getPopularAnime(targetPage);
        const meta = watchmodeService.getCatalogMeta('anime', null, null, targetPage);
        if (meta) moreAvailable = meta.hasMore;
      } else if (activeTab === 'top_rated') {
        results = await watchmodeService.getTopRatedMovies(targetPage);
        const meta = watchmodeService.getCatalogMeta('top_rated', null, null, targetPage);
        if (meta) moreAvailable = meta.hasMore;
      }

      if (!trimmedQuery && selectedProviderId !== null) {
        const meta = watchmodeService.getCatalogMeta(activeTab, selectedGenreId, selectedProviderId, targetPage);
        if (meta) moreAvailable = meta.hasMore;
      }

      if (seq !== requestSeqRef.current) return;

      results = results.filter((item) => Boolean(item.title || item.name));

      if (reset) {
        if (!IS_MOVIE_PERF_LITE) preloadImages(results, 8);
        setItems(results);
        setResultsQuery(trimmedQuery);
        setFeaturedItem(trimmedQuery ? null : pickFeatured(results, `${activeTab}-${tabSeed}-${results.length}`));
        setCurrentPage(1);
        if (!IS_MOVIE_PERF_LITE) watchmodeService.warmTabsInBackground();
      } else {
        if (!IS_MOVIE_PERF_LITE) preloadImages(results, 6);
        setItems((previous) => {
          const existingIds = new Set(
            previous.map((item) =>
              item.watchmode_id
                ? `wm-${item.watchmode_id}`
                : `${item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie')}-${item.id}`
            )
          );
          const uniqueNew = results.filter((item) => {
            const key = item.watchmode_id
              ? `wm-${item.watchmode_id}`
              : `${item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie')}-${item.id}`;
            if (existingIds.has(key)) return false;
            existingIds.add(key);
            return true;
          });
          return [...previous, ...uniqueNew];
        });
        setCurrentPage(targetPage);
      }

      setHasMore(Boolean(moreAvailable && results.length > 0));
      setCatalogError(null);
    } catch (error: any) {
      if (seq !== requestSeqRef.current) return;
      console.error('Failed to load catalog:', error);
      const message =
        error instanceof WatchmodeNotConfiguredError
          ? 'Catalog service is unavailable right now.'
          : error?.message || 'Unable to load titles right now.';
      setCatalogError(message);
      if (reset) {
        setItems([]);
        setResultsQuery(trimmedQuery);
        setFeaturedItem(null);
      }
      setHasMore(false);
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
        setIsMoreLoading(false);
      }
    }
  };

  useEffect(() => {
    setHasMore(true);
    const trimmed = committedQuery.trim();
    const snap = watchmodeService.getInstantFeedSnapshot(activeTab, selectedGenreId, trimmed, selectedProviderId);
    const hasSnap = Boolean(snap && snap.length > 0);
    if (hasSnap && snap) {
      if (!IS_MOVIE_PERF_LITE) preloadImages(snap, 6);
      setItems(snap);
      setFeaturedItem(trimmed ? null : pickFeatured(snap, `${activeTab}-${tabSeed}-snap`));
      setCurrentPage(1);
      setIsLoading(false);
    } else if (trimmed) {
      setItems((prev) => prev.filter((it) => scorePartialTitleMatch(it.title || it.name, trimmed) > 0));
      setFeaturedItem(null);
      setIsLoading(true);
    } else {
      setItems([]);
      setFeaturedItem(null);
      setIsLoading(true);
    }

    prevTabRef.current = activeTab;
    prevQueryRef.current = trimmed;

    void fetchCatalogForPage(1, true, hasSnap);
    return undefined;
  }, [filterKey]);

  // Quietly enrich active hero item if summary lacks synopsis or genres
  useEffect(() => {
    if (!featuredItem || featuredItem.overview) return;
    let cancelled = false;
    const isTV = featuredItem.media_type === 'tv' || (!featuredItem.title && !!featuredItem.first_air_date);
    const req = isTV ? watchmodeService.getTVDetails(featuredItem.id) : watchmodeService.getMovieDetails(featuredItem.id);
    req
      .then((det) => {
        if (cancelled || !det) return;
        setFeaturedItem((prev) =>
          prev && String(prev.id) === String(featuredItem.id)
            ? {
                ...prev,
                overview: det.overview || prev.overview,
                vote_average: det.vote_average || prev.vote_average,
                content_rating: det.content_rating ?? prev.content_rating,
                sources: det.sources ?? prev.sources,
                digital_release_date: det.digital_release_date ?? prev.digital_release_date,
                theatrical_release_date: det.theatrical_release_date ?? prev.theatrical_release_date,
              }
            : prev
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [featuredItem?.id]);

  const handleLoadMore = () => {
    if (isMoreLoading || isLoading || !hasMore) return;
    void fetchCatalogForPage(currentPage + 1, false);
  };

  const handleLoadMoreRef = useRef(handleLoadMore);
  handleLoadMoreRef.current = handleLoadMore;

  useEffect(() => {
    const root = scrollContainerRef.current;
    const sentinel = loadMoreSentinelRef.current;
    if (!hasMore || isLoading || isMoreLoading || items.length === 0 || items.length >= MAX_AUTO_SCROLL_ITEMS || !sentinel || showMyListView) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          handleLoadMoreRef.current();
        }
      },
      { root: root || null, rootMargin: IS_MOVIE_PERF_LITE ? '220px 0px' : '450px 0px', threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isLoading, isMoreLoading, items.length, currentPage, filterKey, showMyListView]);

  const activeProvider = STREAMING_PROVIDERS.find((p) => p.id === selectedProviderId) || null;
  const activeGenre = GENRES.find((g) => g.id === selectedGenreId) || null;
  const enhancedItems = items.map(applyArtOverride);
  const enhancedFeaturedItem = featuredItem ? applyArtOverride(featuredItem) : null;
  const liveQuery = query.trim();
  const trimmedQuery = committedQuery.trim();
  const isSearchActive = Boolean(liveQuery);
  const isSearching = Boolean(trimmedQuery);
  const isPendingSearchDelay = Boolean(liveQuery && liveQuery !== trimmedQuery);
  const isQueryResultsStale = Boolean(liveQuery && resultsQuery !== trimmedQuery);
  const isFindingSearchResults = Boolean(liveQuery && (isPendingSearchDelay || isQueryResultsStale || isLoading));
  const parsedQuery = isSearching ? parseClientSearchQuery(trimmedQuery) : null;
  const queryTokens = parsedQuery ? parsedQuery.qTokens.filter((t) => t.length >= 2) : [];

  const openTitleDetails = (media: WatchmodeMedia) => {
    if (isSearching && trimmedQuery.length >= 2) {
      setRecentSearches(watchmodeService.recordRecentSearch(trimmedQuery));
    }
    setSelectedMedia(media);
  };

  const resetToHome = () => {
    setShowLiveTVView(false);
    setShowMangaView(false);
    setShowMyListView(false);
    setActiveTab('all');
    setTopTenFilter('all');
    setTabSeed((s) => s + 1);
    setQuery('');
    setCommittedQuery('');
    setSelectedGenreId(null);
    setSelectedProviderId(null);
    setSearchSort('match');
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isDefaultUnfilteredView =
    !showLiveTVView && !showMangaView && !showMyListView && !isSearchActive && selectedProviderId === null && selectedGenreId === null && enhancedItems.length >= 10;

  // Diversify Top 10 order per tab so Home / Movies / TV strictly display titles matching that tab
  const displayedTopTen = useMemo(() => {
    const raw =
      effectiveTopTenFilter === 'all'
        ? topTenPool.all.length > 0
          ? topTenPool.all
          : enhancedItems.slice(0, 10)
        : topTenPool[effectiveTopTenFilter];
    const mapped = raw.slice(0, 10).map(applyArtOverride);
    return seededShuffle(mapped, `top10-${activeTab}-${effectiveTopTenFilter}-${tabSeed}`);
  }, [effectiveTopTenFilter, topTenPool, enhancedItems, streamingArtOverrides, activeTab, tabSeed]);

  // Distinct genre shelf order per tab + shuffled titles inside each shelf
  const orderedGenreRows = useMemo(() => {
    const ordered = seededShuffle(CURATED_GENRE_ROWS, `genre-order-${activeTab}-${tabSeed}`);
    return ordered.map((g) => ({
      ...g,
      items: seededShuffle((genreRows[g.id] || []).map(applyArtOverride), `genre-${activeTab}-${g.id}-${tabSeed}`),
    }));
  }, [activeTab, tabSeed, genreRows, streamingArtOverrides]);

  const sortedSearchItems =
    isSearchActive && !isFindingSearchResults && searchSort !== 'match'
      ? [...enhancedItems].sort((a, b) => {
          if (searchSort === 'newest') {
            const ya = parseInt(String(a.release_date || a.first_air_date || '0').slice(0, 4), 10) || 0;
            const yb = parseInt(String(b.release_date || b.first_air_date || '0').slice(0, 4), 10) || 0;
            return yb - ya;
          }
          return (Number(b.vote_average) || 0) - (Number(a.vote_average) || 0);
        })
      : enhancedItems;

  const gridItems = useMemo(() => {
    if (isSearchActive) return isFindingSearchResults ? [] : sortedSearchItems;
    const base = isDefaultUnfilteredView ? enhancedItems.slice(10) : enhancedItems;
    if (activeTab === 'top_rated') return base;
    return seededShuffle(base, `grid-${activeTab}-${selectedGenreId ?? 'all'}-${selectedProviderId ?? 'all'}-${tabSeed}`);
  }, [isSearchActive, isFindingSearchResults, sortedSearchItems, isDefaultUnfilteredView, enhancedItems, activeTab, selectedGenreId, selectedProviderId, tabSeed]);

  // Strictly real recently released titles (<= today and within 90 days), scoped to active tab & sorted newest-first
  const recentlyAddedItems = useMemo(() => {
    const sourceBucket =
      activeTab === 'movies'
        ? [...enhancedItems, ...topTenPool.movies, ...Object.values(genreRowsByType.movie).flat()]
        : activeTab === 'tv'
          ? [...enhancedItems, ...topTenPool.tv, ...Object.values(genreRowsByType.tv).flat()]
          : activeTab === 'anime'
            ? [...enhancedItems, ...topTenPool.anime, ...Object.values(genreRowsByType.anime).flat()]
            : [
                ...enhancedItems,
                ...topTenPool.all,
                ...topTenPool.movies,
                ...topTenPool.tv,
                ...Object.values(genreRowsByType.all).flat(),
                ...Object.values(genreRowsByType.movie).flat(),
                ...Object.values(genreRowsByType.tv).flat(),
              ];
    const seen = new Set<string>();
    return sourceBucket
      .map(applyArtOverride)
      .filter((it) => {
        if (!isItemRecentlyAdded(it)) return false;
        const mType = it.media_type || (it.first_air_date && !it.title ? 'tv' : 'movie');
        if (activeTab === 'movies' && mType !== 'movie') return false;
        if (activeTab === 'tv' && mType !== 'tv') return false;
        const key = `${mType}-${it.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => (parseItemReleaseMs(b) || 0) - (parseItemReleaseMs(a) || 0))
      .slice(0, 18);
  }, [activeTab, enhancedItems, topTenPool, genreRowsByType, streamingArtOverrides]);

  const spotlightCandidates = useMemo(() => {
    const withArt = enhancedItems.filter((x) => x.backdrop_path || x.poster_path);
    const shuffled = seededShuffle(withArt, `slides-${activeTab}-${tabSeed}`);
    if (enhancedFeaturedItem && !shuffled.slice(0, 6).some((x) => String(x.id) === String(enhancedFeaturedItem.id))) {
      return [enhancedFeaturedItem, ...shuffled.slice(0, 5)];
    }
    return shuffled.slice(0, 6);
  }, [enhancedItems, enhancedFeaturedItem, activeTab, tabSeed]);

  const sectionHeading = showMyListView
    ? 'My List'
    : isSearchActive
      ? isFindingSearchResults
        ? ''
        : enhancedItems.length > 0
          ? `Results for "${trimmedQuery}"`
          : `No matches for "${trimmedQuery}"`
      : [
          activeProvider?.name,
          activeGenre?.name,
          activeTab === 'movies'
            ? 'Movies'
            : activeTab === 'tv'
              ? 'TV Shows'
              : activeTab === 'anime'
                ? 'Anime'
                : activeTab === 'top_rated'
                  ? 'Top Rated'
                  : !activeProvider && !activeGenre
                    ? 'Explore More'
                    : null,
        ]
          .filter(Boolean)
          .join(' · ');

  const hasActiveFilters = Boolean(selectedProviderId !== null || selectedGenreId !== null || isSearchActive);

  return (
    <div
      ref={genieContainerRef}
      className="flex flex-col sm:flex-row h-full w-full min-h-0 bg-[#080809] text-zinc-100 font-sans overflow-hidden relative selection:bg-white/20 origin-bottom"
    >
      {/* Mobile Compact Horizontal Navigation & Search Bar (replaces left rail on phones) */}
      <nav
        aria-label="Movies navigation"
        className="sm:hidden shrink-0 z-30 bg-[#0b0b0e]/95 backdrop-blur-md border-b border-white/[0.07] px-3 py-2 flex items-center gap-2"
      >
        {showSearchBar || Boolean(query) ? (
          <div className="flex items-center gap-2 w-full">
            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={query}
                autoFocus
                onChange={(e) => {
                  const next = e.target.value;
                  if (next && (showLiveTVView || showMangaView)) {
                    setShowLiveTVView(false);
                    setShowMangaView(false);
                    setShowMyListView(false);
                  }
                  setQuery(next);
                  if (!next) setCommittedQuery('');
                }}
                placeholder="Search movies, shows, anime..."
                className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#16161c] border border-white/[0.16] text-[13px] text-white placeholder:text-zinc-400 outline-none focus:border-white/35"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCommittedQuery('');
                  }}
                  aria-label="Clear search"
                  className="absolute right-1.5 w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowSearchBar(false);
                if (!query.trim()) setCommittedQuery('');
              }}
              className="h-10 px-3 rounded-xl bg-white/[0.08] text-xs font-medium text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setShowLiveTVView(false);
                setShowMangaView(false);
                setShowSearchBar(true);
              }}
              aria-label="Search movies and shows"
              className="w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
            >
              <Search className="w-4 h-4" />
            </button>
            <div className="flex-1 flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
              {(
                [
                  { id: 'all', label: 'Home', icon: Home, active: !showLiveTVView && !showMangaView && !showMyListView && activeTab === 'all' && !isSearchActive && !selectedGenreId && !selectedProviderId },
                  { id: 'movies', label: 'Movies', icon: Film, active: !showLiveTVView && !showMangaView && !showMyListView && activeTab === 'movies' },
                  { id: 'tv', label: 'TV', icon: MonitorPlay, active: !showLiveTVView && !showMangaView && !showMyListView && activeTab === 'tv' },
                  { id: 'anime', label: 'Anime', icon: Sparkles, active: !showLiveTVView && !showMangaView && !showMyListView && activeTab === 'anime' },
                  { id: 'manga', label: 'Manga', icon: BookOpen, active: showMangaView },
                  { id: 'livetv', label: 'Live TV', icon: Tv, active: showLiveTVView },
                  { id: 'mylist', label: watchlist.length > 0 ? `List (${watchlist.length})` : 'List', icon: Bookmark, active: !showLiveTVView && !showMangaView && showMyListView },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={`mob-tab-${t.id}`}
                    type="button"
                    onClick={() => {
                      if (t.id === 'all') {
                        resetToHome();
                      } else if (t.id === 'manga') {
                        setShowLiveTVView(false);
                        setShowMyListView(false);
                        setShowMangaView(true);
                      } else if (t.id === 'livetv') {
                        setShowMyListView(false);
                        setShowMangaView(false);
                        setShowLiveTVView(true);
                      } else if (t.id === 'mylist') {
                        setShowLiveTVView(false);
                        setShowMangaView(false);
                        setShowMyListView((prev) => !prev);
                        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                      } else {
                        setShowLiveTVView(false);
                        setShowMangaView(false);
                        setShowMyListView(false);
                        setActiveTab(t.id);
                        setTopTenFilter(t.id);
                        setTabSeed((s) => s + 1);
                        setQuery('');
                        setCommittedQuery('');
                        setSelectedGenreId(null);
                        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    }}
                    className={`h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer touch-manipulation ${
                      t.active
                        ? 'bg-white text-zinc-950 font-semibold'
                        : 'bg-white/[0.06] text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${t.id === 'livetv' && t.active ? 'text-red-600' : ''}`} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </nav>

      {/* Desktop / Tablet Full-Height Icon-Only Left Navigation Rail */}
      <aside
        aria-label="Movies, Shows, Anime, Manga and Live TV navigation"
        className="hidden sm:flex shrink-0 w-[76px] lg:w-[82px] h-full flex-col items-center gap-3 pt-5 pb-5 border-r border-white/[0.07] bg-[#09090b] z-40"
      >
        {/* Inline GooeyInput pinned at the top of the rail */}
        <div className="relative w-10 h-10 mb-2 shrink-0 z-50 flex items-center justify-center">
          <div className="absolute left-0 top-0 h-10 flex items-center">
            <GooeyInput
              inputRef={stageSearchInputRef}
              placeholder="Search movies & shows..."
              value={query}
              open={showSearchBar || Boolean(query)}
              onOpenChange={(nextOpen) => {
                setShowSearchBar(nextOpen);
                if (nextOpen && (showLiveTVView || showMangaView)) {
                  setShowLiveTVView(false);
                  setShowMangaView(false);
                }
                if (!nextOpen && !query.trim()) {
                  setCommittedQuery('');
                }
              }}
              onValueChange={(next) => {
                if (next && (showLiveTVView || showMangaView)) {
                  setShowLiveTVView(false);
                  setShowMangaView(false);
                  setShowMyListView(false);
                }
                setQuery(next);
                if (!next) setCommittedQuery('');
              }}
              collapsedWidth={40}
              expandedWidth={gooeyExpandedWidth}
              expandedOffset={gooeyExpandedOffset}
              gooeyBlur={4}
              className="justify-start"
              classNames={{
                filterWrap: 'h-10',
                buttonRow: 'h-10',
                trigger:
                  'h-10 !bg-[#16161c] !text-white !border-white/[0.16] hover:!border-white/35 !shadow-[0_10px_28px_-6px_rgba(0,0,0,0.85)]',
                input: '!text-white placeholder:!text-zinc-400 caret-white text-[13px]',
                bubble: 'size-10',
                bubbleSurface:
                  'size-10 !bg-[#16161c] !text-white !border-white/[0.16] !shadow-[0_8px_22px_-6px_rgba(0,0,0,0.85)]',
              }}
            />
          </div>
        </div>

        {/* Home */}
        <button
          type="button"
          onClick={resetToHome}
          onContextMenu={(e) => handleTabContextMenu(e, 'all', 'Home')}
          aria-label="Home"
          title="Home"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer touch-manipulation ${
            !showLiveTVView && !showMangaView && !showMyListView && activeTab === 'all' && !isSearchActive && !selectedGenreId && !selectedProviderId
              ? 'bg-white/[0.15] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
          }`}
        >
          <Home className="w-[18px] h-[18px]" strokeWidth={1.8} />
        </button>

        {/* Movies */}
        <button
          type="button"
          onClick={() => {
            setShowLiveTVView(false);
            setShowMangaView(false);
            setShowMyListView(false);
            setActiveTab('movies');
            setTopTenFilter('movies');
            setTabSeed((s) => s + 1);
            setQuery('');
            setCommittedQuery('');
            setSelectedGenreId(null);
            scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onContextMenu={(e) => handleTabContextMenu(e, 'movies', 'Movies')}
          aria-label="Movies"
          title="Movies"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer touch-manipulation ${
            !showLiveTVView && !showMangaView && !showMyListView && activeTab === 'movies'
              ? 'bg-white/[0.15] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
          }`}
        >
          <Film className="w-[18px] h-[18px]" strokeWidth={1.8} />
        </button>

        {/* TV Shows */}
        <button
          type="button"
          onClick={() => {
            setShowLiveTVView(false);
            setShowMangaView(false);
            setShowMyListView(false);
            setActiveTab('tv');
            setTopTenFilter('tv');
            setTabSeed((s) => s + 1);
            setQuery('');
            setCommittedQuery('');
            setSelectedGenreId(null);
            scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onContextMenu={(e) => handleTabContextMenu(e, 'tv', 'TV Shows')}
          aria-label="TV Shows"
          title="TV Shows"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer touch-manipulation ${
            !showLiveTVView && !showMangaView && !showMyListView && activeTab === 'tv'
              ? 'bg-white/[0.15] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
          }`}
        >
          <MonitorPlay className="w-[18px] h-[18px]" strokeWidth={1.8} />
        </button>

        {/* Anime */}
        <button
          type="button"
          onClick={() => {
            setShowLiveTVView(false);
            setShowMangaView(false);
            setShowMyListView(false);
            setActiveTab('anime');
            setTopTenFilter('anime');
            setTabSeed((s) => s + 1);
            setQuery('');
            setCommittedQuery('');
            setSelectedGenreId(null);
            scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onContextMenu={(e) => handleTabContextMenu(e, 'anime', 'Anime')}
          aria-label="Anime"
          title="Anime"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer touch-manipulation ${
            !showLiveTVView && !showMangaView && !showMyListView && activeTab === 'anime'
              ? 'bg-white/[0.15] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
          }`}
        >
          <Sparkles className="w-[18px] h-[18px]" strokeWidth={1.8} />
        </button>

        {/* Manga */}
        <button
          type="button"
          onClick={() => {
            setShowLiveTVView(false);
            setShowMyListView(false);
            setShowMangaView(true);
            setShowSearchBar(false);
          }}
          onContextMenu={(e) => handleTabContextMenu(e, 'manga', 'Manga')}
          aria-label="Manga"
          title="Manga"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer touch-manipulation ${
            showMangaView
              ? 'bg-white/[0.15] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
          }`}
        >
          <BookOpen className="w-[18px] h-[18px]" strokeWidth={1.8} />
        </button>

        {/* Live TV */}
        <button
          type="button"
          onClick={() => {
            setShowMyListView(false);
            setShowMangaView(false);
            setShowLiveTVView(true);
            setShowSearchBar(false);
          }}
          onContextMenu={(e) => handleTabContextMenu(e, 'livetv', 'Live TV')}
          aria-label="Live TV"
          title="Live TV"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer touch-manipulation ${
            showLiveTVView
              ? 'bg-white/[0.15] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
          }`}
        >
          <Tv className={`w-[18px] h-[18px] ${showLiveTVView ? 'text-red-400' : ''}`} strokeWidth={1.8} />
        </button>

        {/* My List / Bookmarks */}
        <button
          type="button"
          onClick={() => {
            setShowLiveTVView(false);
            setShowMangaView(false);
            setShowMyListView((prev) => !prev);
            scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onContextMenu={(e) => handleTabContextMenu(e, 'mylist', 'My List')}
          aria-label="My List"
          title={`My List (${watchlist.length})`}
          className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer touch-manipulation ${
            !showLiveTVView && !showMangaView && showMyListView
              ? 'bg-white/[0.15] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
          }`}
        >
          <Bookmark className="w-[18px] h-[18px]" strokeWidth={1.8} />
          {watchlist.length > 0 && (
            <span className="absolute top-1 right-1 min-w-[14px] h-[14px] px-1 rounded-full bg-white text-black text-[9px] font-bold flex items-center justify-center tabular-nums">
              {watchlist.length > 99 ? '99+' : watchlist.length}
            </span>
          )}
        </button>
      </aside>

      {/* Main Content Stage: Integrated Live TV, Manga Reader, OR Scrollable Cinema Stage */}
      {showLiveTVView ? (
        <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden flex flex-col bg-[#0a0a0c]">
          <LiveTVView />
        </div>
      ) : showMangaView ? (
        <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden flex flex-col bg-[#0a0a0c]">
          <MangaReaderView />
        </div>
      ) : (
      <div
        ref={scrollContainerRef}
        onScroll={() => {
          const el = scrollContainerRef.current;
          if (!el) return;
          const nextTop = el.scrollTop > 420;
          setShowScrollTop((prev) => (prev === nextTop ? prev : nextTop));
        }}
        className="flex-1 min-w-0 min-h-0 h-full overflow-y-auto overflow-x-hidden [overflow-anchor:none] bg-[#080809] pb-8 sm:pb-16 relative"
      >
        {/* Full-Bleed Hero Spotlight (only on browse home/tabs, hidden in search or My List) */}
        {enhancedFeaturedItem && !isSearchActive && !showMyListView && !selectedProviderId && !selectedGenreId && (
          <CinemaHero
            featuredItem={enhancedFeaturedItem}
            spotlightCandidates={spotlightCandidates}
            isSaved={watchlistIds.has(String(enhancedFeaturedItem.id))}
            onToggleSave={toggleWatchlist}
            onSelectSpotlight={(media) => setFeaturedItem(media)}
            onWatchNow={(media) => {
              const isTV = media.media_type === 'tv' || (!media.title && !!media.first_air_date);
              setPlayingInfo({
                media,
                season: isTV ? 1 : undefined,
                episode: isTV ? 1 : undefined,
              });
            }}
            onOpenDetails={(media) => openTitleDetails(media)}
          />
        )}

        {/* Vertical Poster Shelves Column */}
        <div
          className={`px-4 sm:px-8 lg:px-12 xl:px-14 space-y-9 sm:space-y-12 ${
            enhancedFeaturedItem && !isSearchActive && !showMyListView && !selectedProviderId && !selectedGenreId
              ? 'pt-4 sm:pt-6'
              : showSearchBar && !isSearchActive
                ? 'pt-4 sm:pt-16'
                : 'pt-4 sm:pt-5'
          }`}
        >
          {/* Dedicated My List View */}
          {showMyListView && (
            <section aria-label="My List" className="space-y-5 perf-section-cv">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-2.5">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">My List</h1>
                  <span className="text-xs text-zinc-500 tabular-nums">{watchlist.length}</span>
                </div>
                {watchlist.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setWatchlist([]);
                      try {
                        localStorage.removeItem('frosthub_movie_watchlist');
                      } catch {}
                    }}
                    className="text-xs font-medium text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
                  >
                    Clear list
                  </button>
                )}
              </div>

              {watchlist.length === 0 ? (
                <div className="py-16 px-6 text-center rounded-lg border border-dashed border-white/[0.1] bg-[#121215]">
                  <p className="text-sm font-semibold text-zinc-200">Your list is empty</p>
                  <p className="text-xs text-zinc-500 mt-1">
                    Save any movie or show using Add to List to find it right here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowMyListView(false)}
                    className="mt-4 px-4 py-2 rounded-md bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200 transition-colors cursor-pointer"
                  >
                    Browse titles
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3.5 sm:gap-4">
                  {watchlist.map((item, idx) => (
                    <PosterCard
                      key={`wl-full-${item.id}`}
                      item={applyArtOverride(item)}
                      index={idx}
                      isSaved={true}
                      onToggleSave={toggleWatchlist}
                      onSelect={openTitleDetails}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TOP 10 Numbered Poster Shelf */}
          {!showMyListView && !isSearchActive && !selectedProviderId && !selectedGenreId && (displayedTopTen.length > 0 || topTenLoading) && (
            <section aria-label="Top 10" className="space-y-3.5 perf-section-cv">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <h2 className="text-[15px] sm:text-base font-extrabold tracking-tight text-white uppercase shrink-0">
                    <PointerHighlight rectangleClassName="border-amber-400/40 bg-amber-400/10 rounded-md">
                    <ShimmeringText
                      duration={3.1}
                      text={
                        activeTab === 'movies'
                          ? 'Top 10 Movies'
                          : activeTab === 'tv'
                            ? 'Top 10 TV Shows'
                            : activeTab === 'anime'
                              ? 'Top 10 Anime'
                              : 'Top 10'
                      }
                    />
                    </PointerHighlight>
                  </h2>
                  {activeTab === 'all' && (
                    <MotionHighlight
                      activeId={topTenFilter}
                      onActiveChange={(id) => setTopTenFilter(id as TopTenFilter)}
                      className="flex items-center gap-0.5 p-0.5 rounded-md bg-white/[0.05] border border-white/[0.06]"
                      itemClassName="px-2.5 py-1 sm:py-0.5 rounded-[4px] text-[11px] font-medium text-zinc-400 hover:text-white touch-manipulation whitespace-nowrap"
                      highlightClassName="rounded-[4px] bg-white/[0.16]"
                      items={[
                        { id: 'all', label: 'All' },
                        { id: 'movies', label: 'Movies' },
                        { id: 'tv', label: 'TV' },
                        { id: 'anime', label: 'Anime' },
                      ]}
                    />
                  )}
                </div>

                <div className="hidden sm:flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Scroll Top 10 left"
                    onClick={() => trendingScrollRef.current?.scrollBy({ left: -540, behavior: 'smooth' })}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll Top 10 right"
                    onClick={() => trendingScrollRef.current?.scrollBy({ left: 540, behavior: 'smooth' })}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {topTenLoading && displayedTopTen.length === 0 ? (
                <div className="flex gap-4 overflow-hidden pl-2 sm:pl-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="shrink-0 w-[148px] sm:w-[174px] space-y-2 animate-pulse">
                      <div className="aspect-[2/3] w-full rounded-md bg-white/[0.05]" />
                      <div className="h-3 w-3/4 rounded bg-white/[0.05]" />
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  ref={trendingScrollRef}
                  className="flex items-start gap-4 sm:gap-5 overflow-x-auto pb-3 pl-2 sm:pl-3 pr-3 cinema-rail-scroll"
                >
                  {displayedTopTen.map((item, idx) => {
                    const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
                    return (
                      <div
                        key={`top10-${topTenFilter}-${mType}-${item.id}`}
                        className="shrink-0 snap-start w-[166px] sm:w-[204px] lg:w-[226px] xl:w-[238px]"
                      >
                        <PosterCard
                          item={item}
                          index={idx}
                          rank={idx + 1}
                          isSaved={watchlistIds.has(String(item.id))}
                          onToggleSave={toggleWatchlist}
                          onSelect={openTitleDetails}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Streaming Providers Row — Logos & Outline ONLY (no heading/network/provider text) */}
          {!showMyListView && !isSearchActive && (
            <section
              ref={providerSectionRef}
              aria-label="Providers"
              className="space-y-2.5 perf-section-cv"
            >
              <div className="flex items-center justify-end gap-2">
                {selectedProviderId && (
                  <button
                    type="button"
                    onClick={() => {
                      const scroller = scrollContainerRef.current;
                      const section = providerSectionRef.current;
                      if (scroller && section) {
                        providerAnchorRef.current = section.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
                      }
                      setSelectedProviderId(null);
                    }}
                    className="text-xs font-medium text-red-400 hover:text-red-300 cursor-pointer touch-manipulation mr-auto"
                  >
                    Clear filter
                  </button>
                )}
                <div className="hidden sm:flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Scroll providers left"
                    onClick={() => providerScrollRef.current?.scrollBy({ left: -560, behavior: 'smooth' })}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll providers right"
                    onClick={() => providerScrollRef.current?.scrollBy({ left: 560, behavior: 'smooth' })}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={providerScrollRef}
                className="flex items-center gap-3 sm:gap-4 overflow-x-auto pb-1.5 pr-2 cinema-rail-scroll"
              >
                {STREAMING_PROVIDERS.map((prov) => {
                  const isSelected = selectedProviderId === prov.id;
                  return (
                    <button
                      key={prov.id}
                      type="button"
                      aria-label={prov.name}
                      title={prov.name}
                      onMouseEnter={() => watchmodeService.prefetchProvider(prov.id, activeTab, selectedGenreId)}
                      onClick={() => {
                        const scroller = scrollContainerRef.current;
                        const section = providerSectionRef.current;
                        if (scroller && section) {
                          providerAnchorRef.current = section.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
                        }
                        setSelectedProviderId((prev) => (prev === prov.id ? null : prov.id));
                      }}
                      className="group shrink-0 w-[180px] sm:w-[232px] lg:w-[264px] cursor-pointer focus-visible:outline-none touch-pan-x touch-pan-y"
                    >
                      <div
                        className={`relative h-[94px] sm:h-[120px] lg:h-[138px] w-full rounded-xl flex items-center justify-center px-6 overflow-hidden border transition-[transform,border-color,background-color] duration-150 ease-out group-hover:-translate-y-0.5 ${
                          isSelected
                            ? 'bg-[#1a1a22] border-white/80'
                            : 'bg-[#121216] border-white/[0.12] group-hover:bg-[#17171d] group-hover:border-white/35'
                        }`}
                      >
                        <img
                          src={prov.darkLogo}
                          alt={prov.name}
                          draggable={false}
                          loading="eager"
                          className={`${prov.logoClass} object-contain select-none pointer-events-none transition-transform duration-150 ease-out group-hover:scale-[1.04] ${
                            prov.invertOnDark ? 'invert' : ''
                          }`}
                        />
                        {isSelected && (
                          <span
                            className="absolute inset-x-0 bottom-0 h-[3px]"
                            style={{ backgroundColor: prov.accentColor }}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Continue Watching shelf */}
          <AnimatePresence initial={false}>
          {!showMyListView && continueWatchingList.length > 0 && !isSearchActive && !selectedProviderId && !selectedGenreId && (
            <motion.section
              key="movies-continue-watching-shelf"
              aria-label="Continue Watching"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8, scale: 0.985, transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] } }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-3 perf-section-cv overflow-hidden"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-white">
                  Continue Watching
                </h2>
                {continueWatchingList.length > 1 && (
                  <button
                    type="button"
                    onClick={() => watchHistoryService.clear()}
                    className="text-xs text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex items-start gap-3 overflow-x-auto pb-1 cinema-rail-scroll">
                <AnimatePresence mode="popLayout" initial={false}>
                {continueWatchingList.slice(0, IS_MOVIE_PERF_LITE ? 6 : 12).map((item) => {
                  const catalogMatch = enhancedItems.find(
                    (m) =>
                      String(m.id).toLowerCase() === String(item.tmdbId).toLowerCase() ||
                      (m.tmdb_id != null && String(m.tmdb_id) === String(item.tmdbId))
                  );
                  const effectiveBackdrop = catalogMatch?.backdrop_path || item.backdropPath || item.posterPath || null;
                  const effectivePoster = catalogMatch?.poster_path || item.posterPath || null;
                  const fallbackLandscape = effectiveBackdrop
                    ? getBackdropUrl(effectiveBackdrop, 'w780')
                    : effectivePoster
                      ? getPosterUrl(effectivePoster, 'w342')
                      : null;
                  const landscapeUrl =
                    getTextlessArtworkUrl(
                      {
                        id: item.tmdbId,
                        tmdb_id: catalogMatch?.tmdb_id || (typeof item.tmdbId === 'number' ? item.tmdbId : undefined),
                        media_type: item.mediaType,
                        title: item.mediaType === 'movie' ? item.title : undefined,
                      },
                      'backdrop',
                      effectiveBackdrop || effectivePoster
                    ) || fallbackLandscape;
                  const mediaObj: WatchmodeMedia = {
                    id: String(item.tmdbId),
                    media_type: item.mediaType,
                    title: item.mediaType === 'movie' ? item.title : undefined,
                    name: item.mediaType === 'tv' ? item.title : undefined,
                    poster_path: effectivePoster,
                    backdrop_path: effectiveBackdrop,
                    imdb_id: catalogMatch?.imdb_id || item.imdbId || undefined,
                    tmdb_id: catalogMatch?.tmdb_id || (typeof item.tmdbId === 'number' ? item.tmdbId : undefined),
                    overview: '',
                    vote_average: 0,
                    vote_count: 0,
                  };
                  const isUpNext = Boolean(item.mediaType === 'tv' && item.isUpNext);
                  const remaining = isUpNext ? 'Up next' : formatRemainingTime(item.currentTime, item.duration);
                  const pct = isUpNext ? 100 : Math.min(100, Math.max(2, item.progress || 2));

                  return (
                    <motion.div
                      key={`cw-${item.id}`}
                      layout="position"
                      initial={{ opacity: 0, scale: 0.94, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.84, y: -8, filter: 'blur(3px)' }}
                      transition={{
                        layout: { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 },
                        opacity: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
                        scale: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                        y: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                      }}
                      onClick={() =>
                        setPlayingInfo({
                          media: mediaObj,
                          season: item.mediaType === 'tv' ? item.season || 1 : undefined,
                          episode: item.mediaType === 'tv' ? item.episode || 1 : undefined,
                        })
                      }
                      className="group shrink-0 w-[216px] sm:w-[248px] cursor-pointer will-change-transform"
                    >
                      <div className="relative aspect-video w-full rounded-md overflow-hidden bg-[#16161a] border border-white/[0.06] group-hover:border-white/25 transition-colors">
                        {landscapeUrl ? (
                          <>
                            <img
                              src={landscapeUrl}
                              alt={item.title}
                              loading="eager"
                              referrerPolicy="no-referrer"
                              onError={(e) => handleWatchmodeImgError(e, effectiveBackdrop || effectivePoster)}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                            <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-end justify-center z-[1]">
                              <MovieTitleLogo
                                title={item.title}
                                logoUrl={getTitleLogoUrl({
                                  logo_path: catalogMatch?.logo_path || item.logoPath || null,
                                  imdb_id: catalogMatch?.imdb_id || item.imdbId || null,
                                  tmdb_id: catalogMatch?.tmdb_id || item.tmdbId,
                                  id: item.tmdbId,
                                  media_type: item.mediaType,
                                  title: item.title,
                                  poster_path: effectivePoster,
                                  backdrop_path: effectiveBackdrop,
                                })}
                                imdbId={catalogMatch?.imdb_id || item.imdbId || null}
                                tmdbId={catalogMatch?.tmdb_id || item.tmdbId}
                                mediaType={item.mediaType}
                                size="compact"
                              />
                            </div>
                          </>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-500 text-xs px-2 text-center">
                            {item.title}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none z-[2]">
                          <div className="w-9 h-9 rounded-full bg-white text-zinc-950 flex items-center justify-center">
                            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            watchHistoryService.remove(item.id);
                          }}
                          aria-label={`Remove ${item.title}`}
                          className="absolute top-1.5 right-1.5 w-7 h-7 sm:w-6 sm:h-6 rounded bg-black/75 hover:bg-red-600 active:scale-90 text-white flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-[opacity,background-color,transform] duration-150 cursor-pointer touch-manipulation"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
                          <div className={`h-full ${isUpNext ? 'bg-sky-400' : 'bg-red-600'}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <div className="pt-1.5 space-y-0.5 px-0.5">
                        <p className="text-[12.5px] font-medium text-zinc-100 truncate">{item.title}</p>
                        <p className={`text-[11px] tabular-nums truncate ${isUpNext ? 'text-sky-400 font-medium' : 'text-zinc-500'}`}>
                          {item.mediaType === 'tv' ? `S${item.season || 1} E${item.episode || 1} · ` : ''}
                          {remaining || formatDurationTime(item.currentTime)}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              </div>
            </motion.section>
          )}
          </AnimatePresence>

          {/* Real Recently Added Shelf (only titles actually released within the last 90 days) */}
          {!showMyListView && !isSearchActive && !selectedProviderId && !selectedGenreId && recentlyAddedItems.length > 0 && (
            <GenrePosterRow
              title="Recently Added"
              items={recentlyAddedItems}
              watchlistIds={watchlistIds}
              onToggleSave={toggleWatchlist}
              onSelect={openTitleDetails}
            />
          )}

          {/* Curated Genre Horizontal Poster Shelves (Horror, Action, Sci-Fi, Thriller, Comedy) */}
          {!showMyListView && !isSearchActive && !selectedProviderId && !selectedGenreId && (
            <div className="space-y-8 sm:space-y-10">
              {orderedGenreRows.map((g) => (
                <GenrePosterRow
                  key={`g-row-${activeTab}-${g.id}`}
                  title={g.name}
                  items={g.items}
                  watchlistIds={watchlistIds}
                  onToggleSave={toggleWatchlist}
                  onSelect={openTitleDetails}
                  onSeeAll={() => {
                    setSelectedGenreId(g.id);
                  }}
                />
              ))}
            </div>
          )}

          {/* Search Results / Filtered Catalog / Explore Grid */}
          {!showMyListView && (
            <section
              aria-label={sectionHeading || 'Catalog results'}
              className="space-y-4 perf-section-cv"
            >
              {/* Clean single-source scope bar offset past the expanded top GooeyInput on desktop */}
              {isSearchActive && (
                <div className="relative mt-0 sm:ml-[276px] min-h-[36px] rounded-xl bg-[#121216] border border-white/[0.08] px-2.5 py-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MotionHighlight
                      activeId={
                        activeTab === 'movies' || activeTab === 'tv' || activeTab === 'anime'
                          ? activeTab
                          : 'all'
                      }
                      onActiveChange={(id) => setActiveTab(id as CatalogTab)}
                      className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.06]"
                      itemClassName="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white touch-manipulation whitespace-nowrap"
                      highlightClassName="rounded-md bg-white/[0.16]"
                      items={[
                        { id: 'all', label: 'All' },
                        { id: 'movies', label: 'Movies' },
                        { id: 'tv', label: 'TV' },
                        { id: 'anime', label: 'Anime' },
                      ]}
                    />
                    {recentSearches.length > 0 && !trimmedQuery && (
                      <div className="hidden sm:flex items-center gap-1.5 pl-1 overflow-x-auto scrollbar-none">
                        {recentSearches.slice(0, 4).map((term) => (
                          <button
                            key={`rec-bar-${term}`}
                            type="button"
                            onClick={() => {
                              setQuery(term);
                              setCommittedQuery(term);
                            }}
                            className="px-2 py-1 rounded-md bg-white/[0.05] hover:bg-white/[0.12] text-[11px] text-zinc-300 whitespace-nowrap cursor-pointer touch-manipulation"
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setCommittedQuery('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white cursor-pointer touch-manipulation shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
              )}

              {sectionHeading && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-base sm:text-lg font-semibold tracking-tight text-white">
                      {sectionHeading}
                    </h2>
                    {isSearchActive && !isFindingSearchResults && enhancedItems.length > 0 && (
                      <span className="text-xs text-zinc-500 tabular-nums">{enhancedItems.length}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    {isSearchActive && !isFindingSearchResults && enhancedItems.length > 1 && (
                      <MotionHighlight
                        activeId={searchSort}
                        onActiveChange={(id) => setSearchSort(id as 'match' | 'newest' | 'rating')}
                        className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-white/[0.06] border border-white/[0.06]"
                        itemClassName="px-2.5 py-1 rounded text-[11px] font-medium text-zinc-400 hover:text-white touch-manipulation whitespace-nowrap"
                        highlightClassName="rounded bg-white/[0.16] border border-white/[0.1]"
                        items={[
                          { id: 'match', label: <span className={searchSort === 'match' ? 'text-white font-semibold' : ''}>Best match</span> },
                          { id: 'newest', label: <span className={searchSort === 'newest' ? 'text-white font-semibold' : ''}>Newest</span> },
                          { id: 'rating', label: <span className={searchSort === 'rating' ? 'text-white font-semibold' : ''}>Top rated</span> },
                        ]}
                      />
                    )}
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          setCommittedQuery('');
                          setSelectedProviderId(null);
                          setSelectedGenreId(null);
                          setSearchSort('match');
                        }}
                        className="text-xs font-medium text-red-400 hover:text-red-300 cursor-pointer touch-manipulation"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                </div>
              )}

              {isFindingSearchResults || (isLoading && items.length === 0) ? (
                <div className="space-y-3">
                  {isFindingSearchResults && (
                    <div className="flex items-center gap-2 text-xs text-zinc-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-300" />
                      <span>Searching...</span>
                    </div>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <div key={i} className="space-y-2 animate-pulse">
                        <div className="aspect-[2/3] w-full rounded-md bg-white/[0.05]" />
                        <div className="h-3 w-3/4 rounded bg-white/[0.05]" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : gridItems.length === 0 ? (
                <BlurFade yOffset={8} duration={0.2}>
                <div className="py-16 px-6 text-center rounded-lg border border-dashed border-white/[0.1] bg-[#121215]">
                  <p className="text-sm font-semibold text-zinc-200">
                    {catalogError
                      ? 'Unable to load titles right now'
                      : isSearching
                        ? `No matches found for "${trimmedQuery}"`
                        : 'Nothing matched that'}
                  </p>
                  <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto">
                    {catalogError || 'Try a title, partial words, actor name, or release year.'}
                  </p>
                  {(hasActiveFilters || catalogError) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (catalogError) {
                          void fetchCatalogForPage(1, true, false);
                        } else {
                          resetToHome();
                        }
                      }}
                      className="mt-4 px-4 py-2 rounded-md bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200 transition-colors cursor-pointer"
                    >
                      {catalogError ? 'Try again' : 'Reset filters'}
                    </button>
                  )}
                </div>
                </BlurFade>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                  {gridItems.map((item, idx) => {
                    const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
                    return (
                      <PosterCard
                        key={item.watchmode_id ? `wm-${item.watchmode_id}` : `${mType}-${item.id}`}
                        item={item}
                        index={isDefaultUnfilteredView ? idx + 18 : idx}
                        isSaved={watchlistIds.has(String(item.id))}
                        highlightTokens={queryTokens}
                        onToggleSave={toggleWatchlist}
                        onSelect={openTitleDetails}
                      />
                    );
                  })}
                </div>
              )}

              {!isFindingSearchResults && hasMore && items.length > 0 && items.length < MAX_AUTO_SCROLL_ITEMS && (
                <div ref={loadMoreSentinelRef} className="h-4 w-full" aria-hidden="true" />
              )}
              {!isFindingSearchResults && hasMore && items.length >= MAX_AUTO_SCROLL_ITEMS && !isMoreLoading && (
                <div className="pt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    className="px-5 py-2 rounded-md bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    Load more titles
                  </button>
                </div>
              )}
              {isMoreLoading && (
                <div className="pt-4 flex items-center justify-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading more...</span>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
      )}

      {/* Media Detail Modal */}
      <AnimatePresence>
        {selectedMedia && (
          <MediaDetailModal
            key={`media-detail-${selectedMedia.id}`}
            media={applyArtOverride(selectedMedia)}
            onClose={() => {
              setSelectedMedia(null);
              const latest = watchmodeService.getCachedStreamingArtworkMap();
              if (Object.keys(latest).length > 0) {
                setStreamingArtOverrides((prev) => ({ ...prev, ...latest }));
              }
            }}
            onPlay={(s, e, enriched) => {
              setPlayingInfo({ media: applyArtOverride(enriched || selectedMedia), season: s, episode: e });
              setSelectedMedia(null);
            }}
            onSelectMedia={(media) => setSelectedMedia(applyArtOverride(media))}
            isSaved={watchlistIds.has(String(selectedMedia.id))}
            onToggleSave={toggleWatchlist}
          />
        )}
      </AnimatePresence>

      {/* Fullscreen Custom Movie Player */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {playingInfo && (
              <motion.div
                key="custom-movie-player-portal"
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.985 }}
                transition={{ duration: 0.24, ease: smoothEase }}
                className="fixed inset-0 z-[99999] bg-black w-screen h-screen overflow-hidden"
              >
                <CustomMoviePlayer
                  media={playingInfo.media}
                  providerHint={
                    STREAMING_PROVIDERS.find((p) => p.id === selectedProviderId)?.name || selectedProviderId || undefined
                  }
                  prerollsEnabled={prerollsEnabled}
                  isTV={
                    playingInfo.media.media_type === 'tv' ||
                    (playingInfo.media.media_type !== 'movie' &&
                      (!!playingInfo.media.first_air_date || (!playingInfo.media.title && !!playingInfo.media.name)))
                  }
                  season={playingInfo.season ?? 1}
                  episode={playingInfo.episode ?? 1}
                  seasons={playingInfo.media.seasons}
                  onSelectSeasonEpisode={(nextSeason, nextEpisode) => {
                    setPlayingInfo((prev) =>
                      prev ? { ...prev, season: nextSeason, episode: nextEpisode } : prev
                    );
                  }}
                  onNextEpisode={() => {
                    setPlayingInfo((prev) =>
                      prev ? { ...prev, episode: (prev.episode ?? 1) + 1 } : prev
                    );
                  }}
                  onPrevEpisode={() => {
                    setPlayingInfo((prev) =>
                      prev ? { ...prev, episode: Math.max(1, (prev.episode ?? 1) - 1) } : prev
                    );
                  }}
                  onPlayMedia={(nextMedia) => {
                    setPlayingInfo({ media: nextMedia, season: 1, episode: 1 });
                  }}
                  onClose={() => setPlayingInfo(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Back to Top Button */}
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16, ease: smoothEase }}
            onClick={() => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] sm:bottom-6 right-4 sm:right-6 z-40 bg-zinc-900/95 hover:bg-zinc-800 backdrop-blur-md border border-white/[0.15] text-white px-3.5 py-2.5 sm:px-3 sm:py-2 rounded-md shadow-xl flex items-center gap-1.5 cursor-pointer text-xs font-medium touch-manipulation"
            aria-label="Back to top"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>Top</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Tab Context Menu (10 specific actions on tab right click) */}
      <WindowsContextMenu menu={tabContextMenu} onClose={() => setTabContextMenu(null)} />
    </div>
  );
});
