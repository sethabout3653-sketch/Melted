import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Search,
  Play,
  X,
  Info,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  Compass,
  Film,
  Tv,
  Flame,
  Bookmark,
  Shuffle,
  Clock,
  Loader2,
  Star,
  Calendar,
} from 'lucide-react';
import {
  watchmodeService,
  WatchmodeMedia,
  WatchmodeNotConfiguredError,
  StreamingArtworkOverride,
  getPosterUrl,
  getBackdropUrl,
  getTitleLogoUrl,
  preloadImages,
  handleWatchmodeImgError,
  scorePartialTitleMatch,
  parseClientSearchQuery,
} from '../services/watchmodeService';
import { watchHistoryService, WatchProgressItem } from '../services/watchHistoryService';
import { snappySpring, smoothEase } from '../utils/animations';
import { MovieTitleLogo } from './MovieTitleLogo';
import { BorderBeam } from './magicui/border-beam';
import { ShimmerButton } from './magicui/shimmer-button';
import { AnimatedShinyText } from './magicui/animated-shiny-text';
import { GooeyInput } from './ui/gooey-input';
import { GooeyTabs } from './animata';

import { CustomMoviePlayer } from './CustomMoviePlayer';
import { MediaDetailModal } from './MediaDetailModal';

const IS_MOVIE_PERF_LITE =
  typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
const MAX_AUTO_SCROLL_ITEMS = IS_MOVIE_PERF_LITE ? 36 : 240;

function formatRealReleaseDate(raw?: string | null, short = false): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (!Number.isFinite(ms)) return value;
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: short ? 'short' : 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(ms));
  } catch {
    return value;
  }
}

interface MovieViewProps {
  onActiveMediaChange?: (info: { title: string; mediaType: 'movie' | 'tv'; season?: number; episode?: number } | null) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  prerollsEnabled?: boolean;
}

type CatalogTab = 'all' | 'movies' | 'tv' | 'top_rated';

const CATALOG_VIEWS: { id: CatalogTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'all', label: 'For you', icon: Compass },
  { id: 'movies', label: 'Movies', icon: Film },
  { id: 'tv', label: 'TV shows', icon: Tv },
  { id: 'top_rated', label: 'Top rated', icon: Flame },
];

// Watchmode Genre IDs (https://api.watchmode.com/v1/genres/)
const GENRES = [
  { id: 1, name: 'Action' },
  { id: 4, name: 'Comedy' },
  { id: 7, name: 'Drama' },
  { id: 15, name: 'Sci-Fi' },
  { id: 11, name: 'Horror' },
  { id: 3, name: 'Animation' },
  { id: 17, name: 'Thriller' },
  { id: 2, name: 'Adventure' },
];

interface StreamingProviderSpec {
  id: string;
  name: string;
  lightLogo: string;
  darkLogo: string;
  invertOnDark?: boolean;
  darkSurfaceOnly?: boolean;
  logoClass: string;
  accentColor: string;
}

// Watchmode Source IDs — flagship 5 ordered first for the 5-across studio showcase strip
const STREAMING_PROVIDERS: StreamingProviderSpec[] = [
  {
    id: '372',
    name: 'Disney+',
    lightLogo: '/providers/disney-plus.svg',
    darkLogo: '/providers/disney-plus-dark.svg',
    logoClass: 'h-9 sm:h-10 w-auto max-w-[78%]',
    accentColor: '#1cc8ff',
  },
  {
    id: '157',
    name: 'Hulu',
    lightLogo: '/providers/hulu.svg',
    darkLogo: '/providers/hulu.svg',
    logoClass: 'h-6 sm:h-7 w-auto max-w-[74%]',
    accentColor: '#1ce783',
  },
  {
    id: '387',
    name: 'Max',
    lightLogo: '/providers/max.svg',
    darkLogo: '/providers/max-dark.svg',
    logoClass: 'h-6 sm:h-7 w-auto max-w-[72%]',
    accentColor: '#3b82f6',
  },
  {
    id: '203',
    name: 'Netflix',
    lightLogo: '/providers/netflix.svg',
    darkLogo: '/providers/netflix.svg',
    logoClass: 'h-6 sm:h-7 w-auto max-w-[76%]',
    accentColor: '#e50914',
  },
  {
    id: '26',
    name: 'Prime Video',
    lightLogo: '/providers/prime-video.svg',
    darkLogo: '/providers/prime-video-dark.svg',
    logoClass: 'h-8 sm:h-9 w-auto max-w-[82%]',
    accentColor: '#00a8e1',
  },
  {
    id: '371',
    name: 'Apple TV+',
    lightLogo: '/providers/apple-tv.svg',
    darkLogo: '/providers/apple-tv.svg',
    invertOnDark: true,
    logoClass: 'h-6 sm:h-7 w-auto max-w-[74%]',
    accentColor: '#cbd5e1',
  },
  {
    id: '444,455',
    name: 'Paramount+',
    lightLogo: '/providers/paramount-plus.svg',
    darkLogo: '/providers/paramount-plus.svg',
    logoClass: 'h-9 sm:h-10 w-auto max-w-[80%]',
    accentColor: '#0064ff',
  },
  {
    id: '388,389',
    name: 'Peacock',
    lightLogo: '/assets/aistudio/image_838f3588.png',
    darkLogo: '/assets/aistudio/image_838f3588.png',
    darkSurfaceOnly: true,
    logoClass: 'h-12 sm:h-14 w-auto max-w-[84%] scale-[1.15]',
    accentColor: '#ffdc23',
  },
  {
    id: '79,80',
    name: 'Crunchyroll',
    lightLogo: '/providers/crunchyroll.svg',
    darkLogo: '/providers/crunchyroll.svg',
    logoClass: 'h-7 sm:h-8 w-auto max-w-[80%]',
    accentColor: '#ff5e00',
  },
];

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

const HeroShowcase = React.memo(function HeroShowcase({
  featuredItem,
  spotlightCandidates,
  onSelectSpotlight,
  onWatchNow,
  onOpenDetails,
}: {
  featuredItem: WatchmodeMedia | null;
  spotlightCandidates: WatchmodeMedia[];
  onSelectSpotlight: (media: WatchmodeMedia) => void;
  onWatchNow: (media: WatchmodeMedia) => void;
  onOpenDetails: (media: WatchmodeMedia) => void;
}) {
  if (!featuredItem) return null;

  const isTV = featuredItem.media_type === 'tv' || !!featuredItem.first_air_date;
  const title = featuredItem.title || featuredItem.name || 'Untitled';
  const rawHeroArt = featuredItem.backdrop_path || featuredItem.poster_path;
  const backdropUrl = rawHeroArt ? getBackdropUrl(rawHeroArt, 'w1280') : null;
  const heroLogoUrl = getTitleLogoUrl(featuredItem);
  const [heroLogoFailed, setHeroLogoFailed] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    setHeroLogoFailed(false);
  }, [heroLogoUrl]);

  const slides = spotlightCandidates.slice(0, 5);
  const activeIdx = Math.max(
    0,
    slides.findIndex((c) => String(c.id) === String(featuredItem.id))
  );

  // Smooth hero carousel rotation unless hovering, reduced motion, or perf-lite
  useEffect(() => {
    if (IS_MOVIE_PERF_LITE || isPaused || slides.length <= 1) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      const next = slides[(activeIdx + 1) % slides.length];
      if (next) onSelectSpotlight(next);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [activeIdx, isPaused, slides, onSelectSpotlight]);

  const date = isTV ? featuredItem.first_air_date : featuredItem.release_date;

  const stepSlide = (delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (slides.length <= 1) return;
    const nextIdx = (activeIdx + delta + slides.length) % slides.length;
    onSelectSpotlight(slides[nextIdx]);
  };

  return (
    <section
      aria-label="Featured showcase"
      className="relative w-full min-h-[340px] sm:min-h-[410px] lg:min-h-[450px] xl:min-h-[490px] rounded-2xl overflow-hidden bg-[#060914] border border-black/10 dark:border-white/[0.12] shadow-2xl cursor-pointer group"
      onClick={() => onOpenDetails(featuredItem)}
      onMouseEnter={() => {
        setIsPaused(true);
        watchmodeService.prefetchDetails(featuredItem.id, isTV ? 'tv' : 'movie');
      }}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => watchmodeService.prefetchDetails(featuredItem.id, isTV ? 'tv' : 'movie')}
    >
      <BorderBeam size={220} duration={14} borderWidth={1.3} />
      {IS_MOVIE_PERF_LITE ? (
        backdropUrl && (
          <img
            src={backdropUrl}
            alt={title}
            loading="eager"
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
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
              initial={{ opacity: 0.35, scale: 1.015 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.38, ease: smoothEase }}
              className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.025]"
              onError={(e) => handleWatchmodeImgError(e, rawHeroArt)}
            />
          )}
        </AnimatePresence>
      )}

      {/* Midnight sapphire vignette scrims */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#040714] via-[#040714]/40 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#040714]/90 via-[#040714]/45 to-transparent" />

      {/* Prev/Next slide chevrons on hover */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous featured title"
            onClick={(e) => stepSlide(-1, e)}
            className="hidden sm:flex items-center justify-center absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Next featured title"
            onClick={(e) => stepSlide(1, e)}
            className="hidden sm:flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      <div className="relative z-10 h-full min-h-[340px] sm:min-h-[410px] lg:min-h-[450px] xl:min-h-[490px] flex flex-col justify-end p-6 sm:p-8 lg:p-11">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-xl space-y-3">
            <MovieTitleLogo
              title={title}
              logoUrl={heroLogoUrl}
              imdbId={featuredItem.imdb_id}
              tmdbId={featuredItem.tmdb_id}
              mediaType={isTV ? 'tv' : 'movie'}
              size="hero"
            />

            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px] font-medium text-white/80 tabular-nums">
              <AnimatedShinyText className="font-semibold tracking-tight from-sky-200/80 via-white to-sky-200/80 dark:from-sky-300/80 dark:via-white dark:to-sky-300/80">
                Featured
              </AnimatedShinyText>
              {date ? (
                <>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span>{formatRealReleaseDate(date)}</span>
                </>
              ) : null}
              {featuredItem.vote_average ? (
                <>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span className="text-amber-300 font-semibold">★ {featuredItem.vote_average.toFixed(1)}</span>
                </>
              ) : null}
              <span aria-hidden="true" className="text-white/40">·</span>
              <span>{isTV ? 'Series' : 'Movie'}</span>
            </div>

            {featuredItem.overview && (
              <p className="text-sm sm:text-[15px] text-white/80 leading-relaxed line-clamp-2 sm:line-clamp-3">
                {featuredItem.overview}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <ShimmerButton
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onWatchNow(featuredItem);
                }}
                className="inline-flex items-center gap-2.5 bg-white hover:bg-slate-100 px-6 py-3 rounded-full text-sm font-semibold text-slate-950 shadow-xl cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Watch now</span>
              </ShimmerButton>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenDetails(featuredItem);
                }}
                className="press inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 border border-white/20 rounded-lg px-5 py-3 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Info className="w-4 h-4" />
                <span>Details</span>
              </button>
            </div>
          </div>

          {slides.length > 1 && (
            <div
              className="flex items-center gap-2 shrink-0 self-start lg:self-end"
              onClick={(e) => e.stopPropagation()}
            >
              {slides.map((candidate, idx) => {
                const isActive = idx === activeIdx;
                const cTitle = candidate.title || candidate.name || 'Untitled';
                return (
                  <button
                    key={`hero-dot-${candidate.id}`}
                    type="button"
                    aria-label={`Show ${cTitle}`}
                    title={cTitle}
                    onClick={() => onSelectSpotlight(candidate)}
                    className={`h-1.5 rounded-full transition-[width,background-color] duration-200 cursor-pointer ${
                      isActive ? 'w-7 bg-white' : 'w-2 bg-white/35 hover:bg-white/70'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
});

function renderHighlightedTitle(text: string, tokens: string[]): React.ReactNode {
  const usable = tokens.filter((t) => t.length >= 2);
  if (!usable.length) return text;
  const escaped = usable.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return text;
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    usable.some((tok) => part.toLowerCase() === tok) ? (
      <span key={idx} className="text-[var(--brand-blue)] dark:text-sky-300 font-semibold">
        {part}
      </span>
    ) : (
      part
    )
  );
}

const MovieCard = React.memo(function MovieCard({
  item,
  index = 0,
  rank,
  isSaved = false,
  highlightTokens = [],
  onToggleSave,
  onSelect,
}: {
  item: WatchmodeMedia;
  index?: number;
  rank?: number;
  isSaved?: boolean;
  highlightTokens?: string[];
  onToggleSave?: (media: WatchmodeMedia) => void;
  onSelect: (media: WatchmodeMedia) => void;
}) {
  const isTV = item.media_type === 'tv' || (!item.title && !!item.first_air_date);
  const rawCardArt = item.backdrop_path || item.poster_path;
  const cardImageUrl = rawCardArt ? getBackdropUrl(rawCardArt, 'w780') : null;
  const logoUrl = getTitleLogoUrl(item);

  const date = isTV ? item.first_air_date : item.release_date;
  const name = isTV ? (item.name || item.title || 'Untitled') : (item.title || item.name || 'Untitled');

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.6 }}
      className="group cursor-pointer flex flex-col perf-card-cv"
      onClick={() => onSelect(item)}
      onMouseEnter={() => watchmodeService.prefetchDetails(item.id, isTV ? 'tv' : 'movie')}
    >
      <div className="frost-sheen relative aspect-video w-full rounded-xl overflow-hidden bg-slate-200 dark:bg-[#0c1222] border border-black/[0.08] dark:border-white/[0.1] group-hover:border-zinc-900/25 dark:group-hover:border-white/35 transition-[border-color] duration-150">
        {cardImageUrl ? (
          <img
            src={cardImageUrl}
            alt={name}
            loading={index < (IS_MOVIE_PERF_LITE ? 3 : 6) ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={index < (IS_MOVIE_PERF_LITE ? 3 : 6) ? 'high' : 'low'}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center transition-transform duration-400 ease-out group-hover:scale-[1.04]"
            onError={(e) => handleWatchmodeImgError(e, rawCardArt)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-medium px-2 text-center">
            {name}
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#040714]/85 via-[#040714]/30 to-transparent pointer-events-none" />
        <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-center pointer-events-none">
          <MovieTitleLogo
            title={name}
            logoUrl={logoUrl}
            imdbId={item.imdb_id}
            tmdbId={item.tmdb_id}
            mediaType={isTV ? 'tv' : 'movie'}
            size="card"
            loading={index < (IS_MOVIE_PERF_LITE ? 3 : 8) ? 'eager' : 'lazy'}
            fetchPriority={index < 4 ? 'high' : 'auto'}
          />
        </div>

        {onToggleSave && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.82 }}
            transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.4 }}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(item);
            }}
            aria-label={isSaved ? `Remove ${name} from watchlist` : `Add ${name} to watchlist`}
            title={isSaved ? 'Saved in Watchlist' : 'Save to Watchlist'}
            className={`absolute top-2 right-2 z-20 w-8 h-8 rounded-full flex items-center justify-center transition-[opacity,transform,background-color] duration-150 cursor-pointer ${
              isSaved
                ? 'bg-[var(--brand-blue)] text-white opacity-100'
                : 'bg-black/58 border border-white/15 text-white/90 hover:bg-black/80 opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
          </motion.button>
        )}

        <div className="absolute inset-0 bg-[#040714]/24 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center justify-center pointer-events-none">
          <div className="w-10 h-10 rounded-full bg-white text-slate-950 flex items-center justify-center shadow-md scale-90 group-hover:scale-100 transition-transform duration-200 ease-[cubic-bezier(0.22,1.3,0.36,1)]">
            <Play className="w-4 h-4 fill-current translate-x-0.5" />
          </div>
        </div>

        {typeof rank === 'number' && (
          <span
            className="absolute top-2 left-2.5 text-lg sm:text-xl font-bold tracking-tight text-white tabular-nums select-none"
            style={{ textShadow: '0 2px 8px rgba(0,0,0,0.9)' }}
          >
            {rank}
          </span>
        )}
      </div>

      <div className="pt-2 px-0.5 space-y-0.5">
        <h4 className="text-[13px] font-medium text-slate-900 dark:text-slate-100 line-clamp-1 group-hover:text-[var(--brand-blue)] dark:group-hover:text-sky-300 transition-colors leading-snug">
          {highlightTokens.length > 0 ? renderHighlightedTitle(name, highlightTokens) : name}
        </h4>
        <div className="flex items-center gap-1.5 text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
          {date ? <span>{formatRealReleaseDate(date, true)}</span> : null}
          {date && item.vote_average ? <span aria-hidden="true">·</span> : null}
          {item.vote_average ? (
            <span className="text-amber-600 dark:text-amber-400 font-medium">★ {item.vote_average.toFixed(1)}</span>
          ) : null}
          {date || item.vote_average ? <span aria-hidden="true">·</span> : null}
          <span>{isTV ? 'Series' : 'Movie'}</span>
        </div>
      </div>
    </motion.article>
  );
});

function getAdaptiveSearchDelayMs(raw: string): number {
  const clean = raw.trim();
  if (!clean) return 0;
  if (/^tt\d{4,12}$/i.test(clean)) return 1200;
  const words = clean.split(/\s+/).filter(Boolean);
  const hasYear = words.length >= 2 && words.some((w) => /^(19\d{2}|20[0-3]\d)$/.test(w));
  if (hasYear || words.length >= 3 || (words.length >= 2 && clean.length >= 12)) {
    return 1200;
  }
  if (clean.length >= 7 || words.length >= 2) {
    return 1500;
  }
  if (clean.length >= 4) {
    return 2000;
  }
  return 3000;
}

export const MovieView: React.FC<MovieViewProps> = ({
  onActiveMediaChange,
  searchQuery,
  onSearchChange,
  prerollsEnabled = true,
}) => {
  const [activeTab, setActiveTab] = useState<CatalogTab>('all');
  const [selectedGenreId, setSelectedGenreId] = useState<number | null>(null);
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [internalQuery, setInternalQuery] = useState('');
  const query = searchQuery ?? internalQuery;
  const setQuery = onSearchChange ?? setInternalQuery;
  const [committedQuery, setCommittedQuery] = useState(() => (searchQuery ?? '').trim());
  // The query that the items currently rendered in the catalog belong to. While this differs
  // from the committed query (between debounce commit and fetch resolution) we must never show
  // the previous query's titles, even for a single frame.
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

  const initialSnap = watchmodeService.getInstantFeedSnapshot('all', null, '');
  const pickFeatured = (list: WatchmodeMedia[] | null | undefined) =>
    list?.find((x) => x.backdrop_path && x.backdrop_path !== x.poster_path) || list?.[0] || null;
  const [items, setItems] = useState<WatchmodeMedia[]>(() => initialSnap || []);
  const [featuredItem, setFeaturedItem] = useState<WatchmodeMedia | null>(() => pickFeatured(initialSnap));
  const [isLoading, setIsLoading] = useState(() => !initialSnap);
  const [isMoreLoading, setIsMoreLoading] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState<WatchmodeMedia | null>(null);
  const [playingInfo, setPlayingInfo] = useState<{ media: WatchmodeMedia; season?: number; episode?: number } | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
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
      const next = exists ? prev.filter((x) => String(x.id) !== String(media.id)) : [media, ...prev].slice(0, 40);
      try {
        localStorage.setItem('frosthub_movie_watchlist', JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const watchlistIds = new Set(watchlist.map((x) => String(x.id)));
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

  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchSort, setSearchSort] = useState<'match' | 'newest' | 'rating'>('match');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => watchmodeService.getRecentSearches());
  const stageSearchInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const providerScrollRef = useRef<HTMLDivElement>(null);
  const trendingScrollRef = useRef<HTMLDivElement>(null);
  const freshScrollRef = useRef<HTMLDivElement>(null);
  const providerDragRef = useRef({ active: false, startX: 0, startScrollLeft: 0, dragged: false });
  const [providerScrollBounds, setProviderScrollBounds] = useState({ left: false, right: false });
  const prevTabRef = useRef<CatalogTab>(activeTab);
  const prevQueryRef = useRef<string>(committedQuery);
  const requestSeqRef = useRef(0);

  const handleClearAllRecentSearches = () => {
    recentSearches.forEach((q) => watchmodeService.removeRecentSearch(q));
    setRecentSearches([]);
  };

  const applyYearChip = (yearChip: string) => {
    const cleaned = query.replace(/\b(?:19|20)\d{2}s?\b/g, '').replace(/\s+/g, ' ').trim();
    const next = cleaned ? `${cleaned} ${yearChip}` : yearChip;
    setQuery(next);
    setCommittedQuery(next);
    setIsSearchFocused(false);
  };

  // Press "/" to jump straight to the Cinema Search bar (Netflix/YouTube speed)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
      if (playingInfo || selectedMedia) return;
      e.preventDefault();
      setIsSearchFocused(true);
      window.setTimeout(() => stageSearchInputRef.current?.focus(), 40);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playingInfo, selectedMedia]);

  const updateProviderScrollBounds = () => {
    const el = providerScrollRef.current;
    if (!el) return;
    setProviderScrollBounds({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  };

  useEffect(() => {
    const el = providerScrollRef.current;
    if (!el) return;
    updateProviderScrollBounds();
    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 2) return;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta === 0) return;
      const maxScrollLeft = el.scrollWidth - el.clientWidth;
      const canScrollRight = delta > 0 && el.scrollLeft < maxScrollLeft - 1;
      const canScrollLeft = delta < 0 && el.scrollLeft > 1;
      if (canScrollRight || canScrollLeft) {
        e.preventDefault();
        el.scrollLeft += delta;
        updateProviderScrollBounds();
      }
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateProviderScrollBounds) : null;
    ro?.observe(el);
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      ro?.disconnect();
      el.removeEventListener('wheel', handleWheel);
    };
  }, [committedQuery]);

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
        const searchTab = activeTab === 'movies' ? 'movies' : activeTab === 'tv' ? 'tv' : 'all';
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
            activeTab === 'tv' ? 'tv' : 'movie',
            targetPage,
            selectedGenreId
          );
        }
      } else if (selectedGenreId !== null) {
        const genreMediaType = activeTab === 'tv' ? 'tv' : activeTab === 'movies' ? 'movie' : 'all';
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
        setFeaturedItem(trimmedQuery ? null : pickFeatured(results));
        setCurrentPage(1);
        if (!IS_MOVIE_PERF_LITE) {
          watchmodeService.warmTabsInBackground();
        }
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

      if (!moreAvailable || results.length === 0) {
        setHasMore(false);
      } else {
        setHasMore(true);
      }
      setCatalogError(null);
    } catch (error: any) {
      if (seq !== requestSeqRef.current) return;
      console.error('Failed to load catalog:', error);
      const message =
        error instanceof WatchmodeNotConfiguredError
          ? 'Watchmode is not connected yet. Add WATCHMODE_API_KEY in Settings -> Secrets to load the catalog.'
          : error?.message || 'Unable to load titles from Watchmode right now.';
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
    const snap = watchmodeService.getInstantFeedSnapshot(
      activeTab,
      selectedGenreId,
      trimmed,
      selectedProviderId
    );
    const hasSnap = Boolean(snap && snap.length > 0);
    if (hasSnap && snap) {
      if (!IS_MOVIE_PERF_LITE) preloadImages(snap, 6);
      setItems(snap);
      setFeaturedItem(trimmed ? null : pickFeatured(snap));
      setCurrentPage(1);
      setIsLoading(false);
    } else if (trimmed) {
      setItems((prev) =>
        prev.filter((it) => scorePartialTitleMatch(it.title || it.name, trimmed) > 0)
      );
      setFeaturedItem(null);
      setIsLoading(true);
    } else {
      // Clear prior items immediately so unrelated titles never stay visible while switching provider/genre filters
      setItems([]);
      setFeaturedItem(null);
      setIsLoading(true);
    }

    const tabChanged = prevTabRef.current !== activeTab;
    const queryStarted = !prevQueryRef.current && Boolean(trimmed);
    prevTabRef.current = activeTab;
    prevQueryRef.current = trimmed;
    if ((tabChanged || queryStarted) && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    void fetchCatalogForPage(1, true, hasSnap);
    return undefined;
  }, [filterKey]);

  // Quietly enrich only the active Hero item if summary lacks synopsis/rating
  useEffect(() => {
    if (!featuredItem || featuredItem.overview) return;
    let cancelled = false;
    const isTV = featuredItem.media_type === 'tv' || (!featuredItem.title && !!featuredItem.first_air_date);
    const req = isTV
      ? watchmodeService.getTVDetails(featuredItem.id)
      : watchmodeService.getMovieDetails(featuredItem.id);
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
    if (!hasMore || isLoading || isMoreLoading || items.length === 0 || items.length >= MAX_AUTO_SCROLL_ITEMS || !sentinel) return;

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
  }, [hasMore, isLoading, isMoreLoading, items.length, currentPage, filterKey]);

  const activeProvider = STREAMING_PROVIDERS.find((p) => p.id === selectedProviderId) || null;
  const activeGenre = GENRES.find((g) => g.id === selectedGenreId) || null;
  const enhancedItems = items.map(applyArtOverride);
  const enhancedFeaturedItem = featuredItem ? applyArtOverride(featuredItem) : null;
  const liveQuery = query.trim();
  const trimmedQuery = committedQuery.trim();
  const isSearchActive = Boolean(liveQuery);
  const isSearching = Boolean(trimmedQuery);
  const isPendingSearchDelay = Boolean(liveQuery && liveQuery !== trimmedQuery);
  // Stay in the loading state until the fetched items actually belong to the committed query.
  const isQueryResultsStale = Boolean(liveQuery && resultsQuery !== trimmedQuery);
  const isFindingSearchResults = Boolean(
    liveQuery && (isPendingSearchDelay || isQueryResultsStale || isLoading)
  );
  const parsedQuery = isSearching ? parseClientSearchQuery(trimmedQuery) : null;
  const queryTokens = parsedQuery ? parsedQuery.qTokens.filter((t) => t.length >= 2) : [];

  const openTitleDetails = (media: WatchmodeMedia) => {
    if (isSearching && trimmedQuery.length >= 2) {
      setRecentSearches(watchmodeService.recordRecentSearch(trimmedQuery));
    }
    setSelectedMedia(media);
  };

  // Curated horizontal shelves + main catalog structure on unfiltered default browse
  const isDefaultUnfilteredView =
    !isSearchActive && selectedProviderId === null && selectedGenreId === null && enhancedItems.length >= 16;
  const trendingShelfItems = isDefaultUnfilteredView ? enhancedItems.slice(0, 10) : [];
  const freshShelfItems = isDefaultUnfilteredView ? enhancedItems.slice(10, 18) : [];
  const topSearchResult = null;
  const sortedSearchItems = isSearchActive && !isFindingSearchResults && searchSort !== 'match'
    ? [...enhancedItems].sort((a, b) => {
        if (searchSort === 'newest') {
          const ya = parseInt(String(a.release_date || a.first_air_date || '0').slice(0, 4), 10) || 0;
          const yb = parseInt(String(b.release_date || b.first_air_date || '0').slice(0, 4), 10) || 0;
          return yb - ya;
        }
        return (Number(b.vote_average) || 0) - (Number(a.vote_average) || 0);
      })
    : enhancedItems;

  const gridItems = isSearchActive
    ? isFindingSearchResults
      ? []
      : sortedSearchItems
    : isDefaultUnfilteredView
      ? enhancedItems.slice(18)
      : enhancedItems;

  const popularSearchSuggestions =
    !liveQuery && isSearchFocused
      ? watchmodeService.getPopularSearchCandidates(activeTab).slice(0, 6)
      : [];

  const spotlightCandidates = enhancedItems
    .filter((x) => x.backdrop_path || x.poster_path)
    .slice(0, 5);

  const sectionHeading = isSearchActive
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
            ? 'TV shows'
            : activeTab === 'top_rated'
              ? 'Top rated'
              : !activeProvider && !activeGenre
                ? 'Explore the catalog'
                : null,
      ]
        .filter(Boolean)
        .join(' · ');

  const hasActiveFilters = Boolean(selectedProviderId !== null || selectedGenreId !== null || isSearchActive);

  return (
    <div
      ref={scrollContainerRef}
      onScroll={() => {
        const el = scrollContainerRef.current;
        if (!el) return;
        const nextTop = el.scrollTop > 400;
        setShowScrollTop((prev) => (prev === nextTop ? prev : nextTop));
      }}
      className="flex-1 min-h-0 w-full overflow-y-auto [overflow-anchor:none] bg-transparent text-slate-900 dark:text-white font-sans pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-20 relative selection:bg-[var(--brand-blue)]/25"
    >
      {/* Mobile / Tablet Compact Frosted Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 frost-bar px-4 py-2.5 space-y-2 relative">
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 340, damping: 32, mass: 0.8 }}
          className="flex items-center justify-center gap-2.5"
        >
          <GooeyInput
            placeholder="Search movies, shows, years..."
            value={query}
            open={isSearchFocused || Boolean(query)}
            onOpenChange={(nextOpen) => {
              if (nextOpen) setIsSearchFocused(true);
              else if (!query.trim()) setIsSearchFocused(false);
            }}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setIsSearchFocused(false), 180)}
            onValueChange={(next) => {
              setQuery(next);
              if (!next) setCommittedQuery('');
            }}
            collapsedWidth={172}
            expandedWidth={276}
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
          <AnimatePresence initial={false}>
            {isFindingSearchResults && (
              <motion.span
                key="mobile-search-spinner"
                initial={{ opacity: 0, scale: 0.6, width: 0 }}
                animate={{ opacity: 1, scale: 1, width: 16 }}
                exit={{ opacity: 0, scale: 0.6, width: 0 }}
                transition={{ duration: 0.2, ease: smoothEase }}
                className="w-4 h-4 rounded-full border-2 border-[var(--brand-blue)] border-t-transparent animate-spin shrink-0 overflow-hidden"
              />
            )}
          </AnimatePresence>
        </motion.div>

        {/* Mobile Quick Search Suggestions Drawer */}
        {!query.trim() && isSearchFocused && (
          <div className="frost-popover rounded-2xl p-3 space-y-3 shadow-xl border border-black/[0.08] dark:border-white/[0.1]">
            <div className="flex flex-wrap items-center gap-1.5">
              {GENRES.slice(0, 6).map((g) => (
                <button
                  key={`mob-srch-genre-${g.id}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSelectedGenreId((prev) => (prev === g.id ? null : g.id));
                    setIsSearchFocused(false);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                    selectedGenreId === g.id
                      ? 'bg-[var(--brand-blue)] text-white'
                      : 'bg-black/[0.05] dark:bg-white/[0.08] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {g.name}
                </button>
              ))}
            </div>
            {recentSearches.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {recentSearches.slice(0, 5).map((recentQ) => (
                  <button
                    key={`mob-rec-${recentQ}`}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery(recentQ);
                      setCommittedQuery(recentQ.trim());
                      setIsSearchFocused(false);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-black/[0.04] dark:bg-white/[0.07] text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{recentQ}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none text-xs pb-0.5">
          <GooeyTabs
            activeIndex={Math.max(0, CATALOG_VIEWS.findIndex((view) => view.id === activeTab))}
            onActiveIndexChange={(idx) => {
              const view = CATALOG_VIEWS[idx];
              if (!view) return;
              setActiveTab(view.id);
              setQuery('');
              setSelectedGenreId(null);
              setSelectedProviderId(null);
            }}
            className="shrink-0"
          >
            <GooeyTabs.List aria-label="Catalog views">
              {CATALOG_VIEWS.map(({ id, label, icon: Icon }, idx) => (
                <GooeyTabs.Tab
                  key={`mob-tab-${id}`}
                  color={
                    [
                      'bg-blue-600',
                      'bg-purple-600',
                      'bg-pink-600',
                      'bg-sky-600',
                    ][idx % 4]
                  }
                >
                  <GooeyTabs.Icon>
                    <Icon />
                  </GooeyTabs.Icon>
                  <GooeyTabs.Label>{label}</GooeyTabs.Label>
                </GooeyTabs.Tab>
              ))}
            </GooeyTabs.List>
          </GooeyTabs>
          <span aria-hidden="true" className="text-slate-300 dark:text-white/20 px-0.5">|</span>
          {GENRES.map((g) => {
            const active = selectedGenreId === g.id;
            return (
              <button
                key={`mob-genre-${g.id}`}
                type="button"
                onClick={() => setSelectedGenreId((prev) => (prev === g.id ? null : g.id))}
                className={`px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {g.name}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Two-Column Cinema Architecture */}
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 lg:pt-6 flex items-start gap-8">
        {/* Desktop Floating Frosted Cinema Rail */}
        <aside
          aria-label="Catalog navigation"
          className="hidden lg:flex flex-col w-60 shrink-0 sticky top-6 self-start gap-5 frost-popover rounded-3xl p-4"
        >

          {/* Primary Views with sliding pill indicator */}
          <LayoutGroup id="movie-rail-tabs">
            <nav aria-label="Catalog views" className="space-y-1">
              {CATALOG_VIEWS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id && !query.trim();
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab(id);
                      setQuery('');
                      setSelectedGenreId(null);
                      setSelectedProviderId(null);
                    }}
                    className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'text-white dark:text-zinc-950 font-semibold'
                        : 'text-slate-600 hover:text-slate-950 hover:bg-black/[0.04] dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/[0.06] font-medium'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="movie-rail-pill"
                        transition={snappySpring}
                        className="pointer-events-none absolute inset-0 rounded-2xl bg-zinc-900 dark:bg-white shadow-sm"
                      />
                    )}
                    <Icon className="relative z-10 w-4 h-4 shrink-0" />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </nav>
          </LayoutGroup>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const pick = items[Math.floor(Math.random() * items.length)];
                if (pick) setSelectedMedia(pick);
              }}
              className="frost-control press w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl text-[13px] font-medium text-zinc-800 dark:text-white cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
              <span>Pick for me</span>
            </button>
          )}

          <div className="border-t border-black/[0.07] dark:border-white/[0.08]" />

          {/* Genre Vertical List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-3">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Genres</span>
              {selectedGenreId !== null && (
                <button
                  type="button"
                  onClick={() => setSelectedGenreId(null)}
                  className="text-xs font-medium text-[var(--brand-blue)] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => setSelectedGenreId(null)}
                className={`w-full text-left px-3 py-2 rounded-xl text-[13.5px] whitespace-nowrap transition-colors cursor-pointer ${
                  selectedGenreId === null
                    ? 'text-[var(--brand-blue)] font-semibold bg-[var(--brand-blue)]/10 dark:bg-[var(--brand-blue)]/15'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-black/[0.03] dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.05]'
                }`}
              >
                All genres
              </button>
              {GENRES.map((g) => {
                const active = selectedGenreId === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGenreId((prev) => (prev === g.id ? null : g.id))}
                    className={`w-full text-left px-3 py-2 rounded-xl text-[13.5px] whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'text-[var(--brand-blue)] font-semibold bg-[var(--brand-blue)]/10 dark:bg-[var(--brand-blue)]/15'
                        : 'text-slate-600 hover:text-slate-950 hover:bg-black/[0.03] dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedProviderId(null);
                setSelectedGenreId(null);
              }}
              className="frost-control w-full py-2 px-3 rounded-2xl text-xs font-semibold text-slate-700 dark:text-white/90 hover:border-[var(--brand-blue)]/45 transition-colors cursor-pointer"
            >
              Reset all filters
            </button>
          )}
        </aside>

        {/* Right Cinema Stage */}
        <main className="flex-1 min-w-0 space-y-7 sm:space-y-9">
          {/* Desktop Gooey Cinema Search Bar */}
          <div className="hidden lg:block relative z-30">
            <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
              <motion.div
                layout
                transition={{ type: 'spring', stiffness: 320, damping: 34, mass: 0.75 }}
                className="flex items-center gap-3 min-w-0"
              >
                <GooeyInput
                  inputRef={stageSearchInputRef}
                  placeholder="Search movies, shows, actors, or years..."
                  value={query}
                  open={isSearchFocused || Boolean(query)}
                  onOpenChange={(nextOpen) => {
                    if (nextOpen) setIsSearchFocused(true);
                    else if (!query.trim()) setIsSearchFocused(false);
                  }}
                  onFocus={() => setIsSearchFocused(true)}
                  onBlur={() => window.setTimeout(() => setIsSearchFocused(false), 200)}
                  onValueChange={(next) => {
                    setQuery(next);
                    if (!next) setCommittedQuery('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      if (query) {
                        setQuery('');
                        setCommittedQuery('');
                      } else {
                        setIsSearchFocused(false);
                        stageSearchInputRef.current?.blur();
                      }
                    }
                  }}
                  collapsedWidth={200}
                  expandedWidth={360}
                  expandedOffset={48}
                  gooeyBlur={6}
                  className="justify-start"
                  classNames={{
                    buttonRow: 'h-11',
                    filterWrap: 'h-11',
                    trigger: 'h-11 text-[14.5px] px-4',
                    bubble: 'size-11',
                    bubbleSurface: 'size-11',
                  }}
                />
                <AnimatePresence initial={false}>
                  {isFindingSearchResults && (
                    <motion.span
                      key="desktop-search-spinner"
                      initial={{ opacity: 0, scale: 0.6, width: 0 }}
                      animate={{ opacity: 1, scale: 1, width: 16 }}
                      exit={{ opacity: 0, scale: 0.6, width: 0 }}
                      transition={{ duration: 0.2, ease: smoothEase }}
                      className="inline-flex items-center justify-center shrink-0 overflow-hidden"
                    >
                      <Loader2 className="w-4 h-4 text-[var(--brand-blue)] animate-spin shrink-0" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.div>

              <motion.div
                layout
                transition={{ type: 'spring', stiffness: 320, damping: 34, mass: 0.75 }}
                className="flex items-center gap-2 shrink-0"
              >
                <div className="frost-popover rounded-full p-1 inline-flex items-center gap-0.5">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'movies', label: 'Movies' },
                    { id: 'tv', label: 'TV shows' },
                  ] as const).map((tabOpt) => {
                    const isTypeActive =
                      tabOpt.id === 'all'
                        ? activeTab === 'all' || activeTab === 'top_rated'
                        : activeTab === tabOpt.id;
                    return (
                      <button
                        key={`srch-scope-${tabOpt.id}`}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setActiveTab(tabOpt.id)}
                        className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          isTypeActive
                            ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        {tabOpt.label}
                      </button>
                    );
                  })}
                </div>

                {!query.trim() && items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const pick = items[Math.floor(Math.random() * items.length)];
                      if (pick) setSelectedMedia(pick);
                    }}
                    className="frost-control h-9 px-3.5 rounded-full text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--brand-blue)]/45 transition-colors"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                    <span>Surprise me</span>
                  </button>
                )}

                {!query.trim() && !isSearchFocused && (
                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 select-none pl-1">
                    Press / to search
                  </span>
                )}
              </motion.div>
            </div>

            {/* Anchored Floating Search Discovery Panel */}
            <AnimatePresence>
            {!query.trim() && isSearchFocused && (
              <motion.div
                key="desktop-search-discovery"
                initial={{ opacity: 0, y: -6, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.985 }}
                transition={{ duration: 0.2, ease: smoothEase }}
                className="absolute left-0 right-0 top-[calc(100%+10px)] z-40 frost-popover rounded-3xl p-5 shadow-2xl space-y-5 border border-black/[0.08] dark:border-white/[0.1]">
                {/* Quick Genre & Year Shortcuts */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Quick genres
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {GENRES.map((g) => {
                        const active = selectedGenreId === g.id;
                        return (
                          <button
                            key={`srch-genre-${g.id}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setSelectedGenreId((prev) => (prev === g.id ? null : g.id));
                              setIsSearchFocused(false);
                            }}
                            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--brand-blue)] text-white font-semibold'
                                : 'bg-black/[0.04] dark:bg-white/[0.07] text-slate-700 dark:text-slate-200 hover:bg-[var(--brand-blue)]/14 hover:text-[var(--brand-blue)]'
                            }`}
                          >
                            {g.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>By release year</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {['2025', '2024', '2023', '2020s', '2010s', '2000s', '1990s'].map((yr) => (
                        <button
                          key={`srch-yr-${yr}`}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => applyYearChip(yr)}
                          className="px-3 py-1 rounded-full text-xs font-medium bg-black/[0.04] dark:bg-white/[0.07] text-slate-700 dark:text-slate-200 hover:bg-[var(--brand-blue)]/14 hover:text-[var(--brand-blue)] transition-colors cursor-pointer"
                        >
                          {yr}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {recentSearches.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Recent searches
                      </span>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleClearAllRecentSearches();
                        }}
                        className="text-[11px] font-medium text-slate-400 hover:text-rose-500 cursor-pointer transition-colors"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {recentSearches.map((recentQ) => (
                        <div
                          key={`rec-q-${recentQ}`}
                          className="frost-control inline-flex items-center gap-1 rounded-full pl-3 pr-1.5 py-1 text-xs font-medium text-slate-800 dark:text-white/90"
                        >
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setQuery(recentQ);
                              setCommittedQuery(recentQ.trim());
                              setIsSearchFocused(false);
                            }}
                            className="inline-flex items-center gap-1.5 hover:text-[var(--brand-blue)] dark:hover:text-sky-300 cursor-pointer"
                          >
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span>{recentQ}</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${recentQ}`}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setRecentSearches(watchmodeService.removeRecentSearch(recentQ));
                            }}
                            className="p-0.5 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {popularSearchSuggestions.length > 0 && (
                  <div className="space-y-2.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                        <Flame className="w-3.5 h-3.5 text-amber-500" />
                        <span>Popular right now</span>
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        Try partial titles, years, or actor names
                      </span>
                    </div>
                    <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5">
                      {popularSearchSuggestions.map((popItem) => {
                        const pIsTV = popItem.media_type === 'tv' || (!popItem.title && !!popItem.first_air_date);
                        const pTitle = pIsTV ? popItem.name || popItem.title || 'Untitled' : popItem.title || popItem.name || 'Untitled';
                        const pYear = String(popItem.release_date || popItem.first_air_date || '').slice(0, 4);
                        const pRating = Number(popItem.vote_average) > 0 ? Number(popItem.vote_average).toFixed(1) : null;
                        const rawArt = popItem.backdrop_path || popItem.poster_path;
                        const thumb = rawArt ? getBackdropUrl(rawArt, 'w780') : null;
                        return (
                          <button
                            key={`pop-sug-${popItem.id}`}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setSelectedMedia(applyArtOverride(popItem));
                              setIsSearchFocused(false);
                            }}
                            className="group flex items-center gap-3 p-1.5 rounded-2xl text-left hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                          >
                            <div className="w-20 aspect-video rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 shrink-0 border border-black/[0.08] dark:border-white/10">
                              {thumb && (
                                <img
                                  src={thumb}
                                  alt={pTitle}
                                  referrerPolicy="no-referrer"
                                  onError={(e) => handleWatchmodeImgError(e, rawArt)}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate group-hover:text-[var(--brand-blue)] dark:group-hover:text-sky-300">
                                {pTitle}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                <span>{pIsTV ? 'TV' : 'Movie'}</span>
                                {pYear && <span>· {pYear}</span>}
                                {pRating && (
                                  <span className="inline-flex items-center gap-0.5 text-amber-500 font-medium">
                                    <Star className="w-2.5 h-2.5 fill-current" />
                                    {pRating}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
            </AnimatePresence>
          </div>

          {/* Finding Search Results Loading Stage */}
          {isFindingSearchResults && (
            <motion.div
              key="movie-search-loading"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: smoothEase }}
              className="space-y-6"
            >
              <div className="frost-popover rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Loader2 className="w-4 h-4 text-[var(--brand-blue)] animate-spin shrink-0" />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                    Finding search results for &ldquo;{liveQuery}&rdquo;...
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCommittedQuery('');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0"
                >
                  Cancel
                </button>
              </div>

              <div className="frost-popover rounded-2xl p-6 space-y-3.5 border border-black/[0.08] dark:border-white/[0.12] animate-pulse">
                <div className="h-3 w-28 rounded-md bg-slate-200/80 dark:bg-white/[0.07]" />
                <div className="h-7 w-3/4 rounded-md bg-slate-200/80 dark:bg-white/[0.08]" />
                <div className="space-y-2 pt-1">
                  <div className="h-3 w-full rounded-md bg-slate-200/70 dark:bg-white/[0.05]" />
                  <div className="h-3 w-5/6 rounded-md bg-slate-200/70 dark:bg-white/[0.05]" />
                </div>
                <div className="flex items-center gap-2.5 pt-2">
                  <div className="h-10 w-28 rounded-full bg-slate-200/80 dark:bg-white/[0.08]" />
                  <div className="h-10 w-24 rounded-full bg-slate-200/70 dark:bg-white/[0.06]" />
                </div>
              </div>
            </motion.div>
          )}



          {featuredItem && !isSearchActive && (
            <HeroShowcase
              featuredItem={enhancedFeaturedItem}
              spotlightCandidates={spotlightCandidates}
              onSelectSpotlight={(media) => setFeaturedItem(media)}
              onWatchNow={(media) => {
                const isTV = media.media_type === 'tv' || (!media.title && !!media.first_air_date);
                setPlayingInfo({
                  media,
                  season: isTV ? 1 : undefined,
                  episode: isTV ? 1 : undefined,
                });
              }}
              onOpenDetails={(media) => setSelectedMedia(media)}
            />
          )}

          {/* Brand & Studio Hub Row (Disney+-inspired metallic 16:9 brand tiles) */}
          {!isSearchActive && (
            <section aria-label="Studios and streaming services" className="relative w-full min-w-0">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white tracking-tight">
                  Studios & services
                </h2>
                {selectedProviderId && (
                  <button
                    type="button"
                    onClick={() => setSelectedProviderId(null)}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Clear selection
                  </button>
                )}
              </div>

              {providerScrollBounds.left && (
                <button
                  type="button"
                  aria-label="Scroll services left"
                  onClick={() => providerScrollRef.current?.scrollBy({ left: -360, behavior: 'smooth' })}
                  className="hidden sm:flex items-center justify-center absolute left-2 top-[58%] -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/95 dark:bg-[#0d1426]/95 text-slate-900 dark:text-white border border-slate-200 dark:border-white/25 shadow-lg hover:scale-105 transition-transform cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <div
                ref={providerScrollRef}
                onScroll={updateProviderScrollBounds}
                onMouseDown={(e) => {
                  if (e.button !== 0 || !providerScrollRef.current) return;
                  providerDragRef.current = {
                    active: true,
                    startX: e.clientX,
                    startScrollLeft: providerScrollRef.current.scrollLeft,
                    dragged: false,
                  };
                }}
                onMouseMove={(e) => {
                  const drag = providerDragRef.current;
                  if (!drag.active || !providerScrollRef.current) return;
                  const dx = e.clientX - drag.startX;
                  if (Math.abs(dx) > 6) drag.dragged = true;
                  if (drag.dragged) providerScrollRef.current.scrollLeft = drag.startScrollLeft - dx;
                }}
                onMouseUp={() => {
                  providerDragRef.current.active = false;
                  window.setTimeout(() => {
                    providerDragRef.current.dragged = false;
                  }, 0);
                }}
                onMouseLeave={() => {
                  providerDragRef.current.active = false;
                  providerDragRef.current.dragged = false;
                }}
                className={`flex items-stretch gap-3 sm:gap-4 overflow-x-auto pb-2 select-none scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent ${
                  providerScrollBounds.left || providerScrollBounds.right ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                {STREAMING_PROVIDERS.map((prov) => {
                  const isSelected = selectedProviderId === prov.id;
                  return (
                    <button
                      key={prov.id}
                      type="button"
                      aria-label={prov.name}
                      aria-pressed={isSelected}
                      title={prov.name}
                      onMouseEnter={() => watchmodeService.prefetchProvider(prov.id, activeTab, selectedGenreId)}
                      onClick={(e) => {
                        if (providerDragRef.current.dragged) {
                          e.preventDefault();
                          return;
                        }
                        setSelectedProviderId((prev) => (prev === prov.id ? null : prov.id));
                      }}
                      style={{
                        borderColor: isSelected ? prov.accentColor : undefined,
                        boxShadow: isSelected ? `0 8px 26px -10px ${prov.accentColor}` : undefined,
                      }}
                      className={`group relative shrink-0 w-[144px] sm:w-[172px] lg:w-[calc((100%-64px)/5)] aspect-[16/10] flex items-center justify-center px-5 py-3 rounded-xl overflow-hidden border transition-[transform,border-color,background-color] duration-180 cursor-pointer ${
                        isSelected
                          ? prov.darkSurfaceOnly
                            ? 'bg-gradient-to-b from-[#1e263a] to-[#111625] text-white scale-[1.02]'
                            : 'bg-white dark:bg-gradient-to-b dark:from-[#1f2944] dark:to-[#11182c] scale-[1.02]'
                          : prov.darkSurfaceOnly
                            ? 'bg-gradient-to-b from-[#171b27] to-[#0f131d] border-white/[0.12] hover:border-white/45 text-white hover:scale-[1.025]'
                            : 'bg-white hover:bg-slate-50 border-black/[0.08] hover:border-slate-300 dark:bg-gradient-to-b dark:from-[#1b233a] dark:to-[#0f1424] dark:border-white/[0.12] dark:hover:border-white/50 text-slate-700 dark:text-white/90 hover:scale-[1.025]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                        style={{
                          background: `radial-gradient(circle at 50% 60%, ${prov.accentColor}26 0%, transparent 72%)`,
                        }}
                      />
                      <img
                        src={prov.lightLogo}
                        alt={prov.name}
                        draggable={false}
                        loading="eager"
                        decoding="sync"
                        className={`relative z-10 ${prov.logoClass} object-contain select-none pointer-events-none dark:hidden transition-transform duration-200 group-hover:scale-105`}
                      />
                      <img
                        src={prov.darkLogo}
                        alt={prov.name}
                        draggable={false}
                        loading="eager"
                        decoding="sync"
                        className={`relative z-10 ${prov.logoClass} object-contain select-none pointer-events-none hidden dark:block transition-transform duration-200 group-hover:scale-105 ${prov.invertOnDark ? 'invert' : ''}`}
                      />
                      {isSelected && (
                        <span
                          className="absolute inset-x-4 bottom-0 h-[3px] rounded-t-full"
                          style={{ backgroundColor: prov.accentColor }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {providerScrollBounds.right && (
                <button
                  type="button"
                  aria-label="Scroll services right"
                  onClick={() => providerScrollRef.current?.scrollBy({ left: 360, behavior: 'smooth' })}
                  className="hidden sm:flex items-center justify-center absolute right-2 top-[58%] -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/95 dark:bg-[#0d1426]/95 text-slate-900 dark:text-white border border-slate-200 dark:border-white/25 shadow-lg hover:scale-105 transition-transform cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </section>
          )}

          {/* Continue watching shelf — hidden when searching or filtering by provider/genre */}
          {continueWatchingList.length > 0 && !isSearchActive && selectedProviderId === null && selectedGenreId === null && (
            <section aria-label="Continue watching" className="space-y-3">
              <div className="flex items-end justify-between gap-4">
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                  Continue watching
                </h2>
                {continueWatchingList.length > 1 && (
                  <button
                    type="button"
                    onClick={() => watchHistoryService.clear()}
                    className="text-xs font-medium text-slate-500 hover:text-rose-500 dark:text-white/55 dark:hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    Clear history
                  </button>
                )}
              </div>

              <div className="flex items-start gap-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent">
                {continueWatchingList.slice(0, IS_MOVIE_PERF_LITE ? 6 : 12).map((item) => {
                  const catalogMatch = enhancedItems.find(
                    (m) =>
                      String(m.id).toLowerCase() === String(item.tmdbId).toLowerCase() ||
                      (m.tmdb_id != null && String(m.tmdb_id) === String(item.tmdbId))
                  );
                  const cwOverride =
                    streamingArtOverrides[String(item.tmdbId)] ||
                    (catalogMatch?.watchmode_id ? streamingArtOverrides[String(catalogMatch.watchmode_id)] : undefined);
                  const isWatchmodeUrl = (u?: string | null) =>
                    Boolean(u && (/^https?:\/\//i.test(u) || u.startsWith('/api/watchmode/artwork') || u.startsWith('/assets/')));
                  const effectivePoster = isWatchmodeUrl(catalogMatch?.poster_path)
                    ? catalogMatch!.poster_path
                    : isWatchmodeUrl(item.posterPath)
                      ? item.posterPath
                      : null;
                  const effectiveBackdrop =
                    cwOverride?.provider_artwork_url ||
                    (isWatchmodeUrl(catalogMatch?.provider_artwork_url) ? catalogMatch!.provider_artwork_url : null) ||
                    (isWatchmodeUrl(catalogMatch?.backdrop_path)
                      ? catalogMatch!.backdrop_path
                      : isWatchmodeUrl(item.backdropPath)
                        ? item.backdropPath
                        : effectivePoster);
                  const extractedImdb =
                    catalogMatch?.imdb_id ||
                    item.imdbId ||
                    (`${effectiveBackdrop || ''} ${effectivePoster || ''}`.match(/\b(tt\d{5,12})\b/i) || [])[1]?.toLowerCase() ||
                    null;
                  const effectiveTmdbId = catalogMatch?.tmdb_id || item.tmdbId;
                  const effectiveLogoPath = catalogMatch?.logo_path || item.logoPath || null;
                  const cwLogoUrl = getTitleLogoUrl({
                    logo_path: effectiveLogoPath,
                    imdb_id: extractedImdb,
                    tmdb_id: effectiveTmdbId,
                    id: item.tmdbId,
                    media_type: item.mediaType,
                    title: item.title,
                    poster_path: effectivePoster,
                    backdrop_path: effectiveBackdrop,
                  });
                  const mediaObj: WatchmodeMedia = {
                    id: String(item.tmdbId),
                    media_type: item.mediaType,
                    title: item.mediaType === 'movie' ? item.title : undefined,
                    name: item.mediaType === 'tv' ? item.title : undefined,
                    poster_path: effectivePoster,
                    backdrop_path: effectiveBackdrop,
                    imdb_id: extractedImdb || undefined,
                    tmdb_id: typeof effectiveTmdbId === 'number' ? effectiveTmdbId : undefined,
                    logo_path: effectiveLogoPath || undefined,
                    overview: '',
                    vote_average: 0,
                    vote_count: 0,
                  };
                  const landscapeUrl = effectiveBackdrop
                    ? getBackdropUrl(effectiveBackdrop, 'w780')
                    : effectivePoster
                      ? getPosterUrl(effectivePoster, 'w342')
                      : null;
                  const remaining = formatRemainingTime(item.currentTime, item.duration);
                  const pct = Math.min(100, Math.max(2, item.progress || 2));

                  return (
                    <div
                      key={`cw-${item.id}`}
                      onClick={() =>
                        setPlayingInfo({
                          media: mediaObj,
                          season: item.mediaType === 'tv' ? item.season || 1 : undefined,
                          episode: item.mediaType === 'tv' ? item.episode || 1 : undefined,
                        })
                      }
                      className="group shrink-0 w-[235px] sm:w-[275px] cursor-pointer card-smooth-hover"
                    >
                      <div className="frost-sheen relative aspect-video w-full rounded-xl overflow-hidden bg-[#0c1222] border border-black/[0.08] dark:border-white/[0.1] group-hover:border-sky-500/70 dark:group-hover:border-white/55 transition-colors">
                        {landscapeUrl ? (
                          <>
                            <img
                              src={landscapeUrl}
                              alt={item.title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                              onError={(e) => handleWatchmodeImgError(e, effectiveBackdrop || effectivePoster)}
                            />
                            <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#040714]/85 via-[#040714]/30 to-transparent pointer-events-none" />
                            <div className="absolute inset-x-3 bottom-3 flex items-end justify-center pointer-events-none z-[1]">
                              <MovieTitleLogo
                                title={item.title}
                                logoUrl={cwLogoUrl}
                                imdbId={extractedImdb}
                                tmdbId={effectiveTmdbId}
                                mediaType={item.mediaType}
                                size="compact"
                              />
                            </div>
                          </>
                        ) : (
                          <div className="w-full h-full bg-slate-800 flex items-center justify-center text-slate-400 text-xs">
                            {item.title}
                          </div>
                        )}

                        <div className="absolute top-2 right-2 flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity z-10">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedMedia(mediaObj);
                            }}
                            aria-label={`Details for ${item.title}`}
                            title="Details and episodes"
                            className="press w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              watchHistoryService.remove(item.id);
                            }}
                            aria-label={`Remove ${item.title} from Continue Watching`}
                            title="Remove from this list"
                            className="press w-8 h-8 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="w-10 h-10 rounded-full bg-white/95 text-slate-950 flex items-center justify-center shadow-md opacity-0 group-hover:opacity-100 transition-[opacity,transform] duration-150 scale-95 group-hover:scale-100">
                            <Play className="w-4 h-4 fill-current translate-x-0.5" />
                          </div>
                        </div>

                        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25 overflow-hidden">
                          <div
                            className="h-full w-full bg-sky-400 origin-left transition-transform duration-200"
                            style={{ transform: `scaleX(${pct / 100})` }}
                          />
                        </div>
                      </div>

                      <div className="pt-2 px-0.5 space-y-0.5">
                        <h4 className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white line-clamp-1 group-hover:text-[var(--brand-blue)] transition-colors">
                          {item.title}
                        </h4>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-white/55 tabular-nums">
                          {item.mediaType === 'tv' && (
                            <>
                              <span>Season {item.season || 1}, episode {item.episode || 1}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>{remaining || formatDurationTime(item.currentTime)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* My Watchlist shelf */}
          {watchlist.length > 0 && !isSearchActive && selectedProviderId === null && selectedGenreId === null && (
            <section aria-label="Your watchlist" className="space-y-3">
              <div className="flex items-end justify-between gap-4">
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                  Your watchlist
                  <span className="ml-2 text-xs font-normal text-slate-400 dark:text-white/45 tabular-nums">
                    {watchlist.length}
                  </span>
                </h2>
                {watchlist.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setWatchlist([]);
                      try {
                        localStorage.removeItem('frosthub_movie_watchlist');
                      } catch {}
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-rose-500 dark:text-white/55 dark:hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    Clear list
                  </button>
                )}
              </div>
              <div className="flex items-start gap-4 overflow-x-auto pb-2 scrollbar-none">
                {watchlist.map((item, idx) => {
                  const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
                  return (
                    <div key={`wl-${mType}-${item.id}`} className="shrink-0 w-[235px] sm:w-[270px]">
                      <MovieCard
                        item={item}
                        index={idx}
                        isSaved={true}
                        onToggleSave={toggleWatchlist}
                        onSelect={(media) => setSelectedMedia(media)}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Row 1: Top 10 Trending Tonight */}
          {isDefaultUnfilteredView && trendingShelfItems.length > 0 && (
            <section aria-label="Popular right now" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                  Popular right now
                </h2>
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Scroll popular left"
                    onClick={() => trendingScrollRef.current?.scrollBy({ left: -540, behavior: 'smooth' })}
                    className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-white/60 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll popular right"
                    onClick={() => trendingScrollRef.current?.scrollBy({ left: 540, behavior: 'smooth' })}
                    className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-white/60 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={trendingScrollRef}
                className="flex items-start gap-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent"
              >
                {trendingShelfItems.map((item, idx) => {
                  const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
                  return (
                    <div key={`trend-${mType}-${item.id}`} className="shrink-0 w-[235px] sm:w-[270px]">
                      <MovieCard
                        item={item}
                        index={idx}
                        rank={idx + 1}
                        isSaved={watchlistIds.has(String(item.id))}
                        onToggleSave={toggleWatchlist}
                        onSelect={(media) => setSelectedMedia(media)}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Row 2: Worth Watching This Week */}
          {isDefaultUnfilteredView && freshShelfItems.length > 0 && (
            <section aria-label="New and noteworthy" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                  New & noteworthy
                </h2>
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Scroll noteworthy left"
                    onClick={() => freshScrollRef.current?.scrollBy({ left: -540, behavior: 'smooth' })}
                    className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-white/60 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll noteworthy right"
                    onClick={() => freshScrollRef.current?.scrollBy({ left: 540, behavior: 'smooth' })}
                    className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-white/60 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={freshScrollRef}
                className="flex items-start gap-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent"
              >
                {freshShelfItems.map((item, idx) => {
                  const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
                  return (
                    <div key={`fresh-${mType}-${item.id}`} className="shrink-0 w-[235px] sm:w-[270px]">
                      <MovieCard
                        item={item}
                        index={idx + 10}
                        isSaved={watchlistIds.has(String(item.id))}
                        onToggleSave={toggleWatchlist}
                        onSelect={(media) => setSelectedMedia(media)}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Structured 4-Column Catalog Grid */}
          {(sectionHeading || isFindingSearchResults || (isLoading && !isSearchActive) || gridItems.length > 0 || (!isFindingSearchResults && !topSearchResult)) && (
            <section aria-label={sectionHeading || 'Catalog results'} className="space-y-4">
              {sectionHeading && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white inline-flex items-center gap-2">
                      <span>{sectionHeading}</span>
                      {isSearchActive && !isFindingSearchResults && enhancedItems.length > 0 && (
                        <span className="text-xs font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                          {enhancedItems.length}
                        </span>
                      )}
                    </h2>
                    {activeProvider && !isSearchActive && (
                      <p className="text-xs text-slate-500 dark:text-white/50 mt-0.5">
                        Showing titles available through {activeProvider.name}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {isSearchActive && !isFindingSearchResults && enhancedItems.length > 1 && (
                      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-black/[0.04] dark:bg-white/[0.07]">
                        {([
                          { id: 'match', label: 'Best match' },
                          { id: 'newest', label: 'Newest' },
                          { id: 'rating', label: 'Top rated' },
                        ] as const).map((opt) => (
                          <button
                            key={`srch-sort-${opt.id}`}
                            type="button"
                            onClick={() => setSearchSort(opt.id)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                              searchSort === opt.id
                                ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-sm'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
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
                        className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                </div>
              )}

              {isFindingSearchResults || (isLoading && items.length === 0) ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="space-y-2.5 animate-pulse">
                      <div className="aspect-video w-full rounded-xl bg-slate-200/80 dark:bg-white/[0.06]" />
                      <div className="h-3.5 w-3/4 rounded-md bg-slate-200/80 dark:bg-white/[0.06]" />
                      <div className="h-2.5 w-1/3 rounded-md bg-slate-200/60 dark:bg-white/[0.04]" />
                    </div>
                  ))}
                </div>
              ) : gridItems.length === 0 && !topSearchResult ? (
                <div className="py-16 px-6 text-center rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white/60 dark:bg-[#0c1222]/70">
                  <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-slate-100 dark:bg-white/[0.07] flex items-center justify-center">
                    <Search className="w-5 h-5 text-slate-400 dark:text-white/45" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-white/85">
                    {catalogError
                      ? 'Unable to load titles right now'
                      : isSearching
                        ? `No matches found for "${trimmedQuery}"`
                        : 'Nothing matched that'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-white/50 mt-1 max-w-md mx-auto">
                    {catalogError ||
                      (isSearching && activeTab !== 'all'
                        ? 'Try searching across both Movies and TV shows, or check your spelling.'
                        : 'Try a title, partial words, actor name, or release year like Superman 2025.')}
                  </p>
                  {(hasActiveFilters || catalogError) && (
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                      {isSearching && activeTab !== 'all' && !catalogError && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('all')}
                          className="px-4 py-2 rounded-xl bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          Search All movies & shows
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (catalogError) {
                            void fetchCatalogForPage(1, true, false);
                          } else {
                            setQuery('');
                            setCommittedQuery('');
                            setSelectedProviderId(null);
                            setSelectedGenreId(null);
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                      >
                        {catalogError ? 'Try again' : isSearching ? 'Clear search' : 'Reset filters'}
                      </button>
                    </div>
                  )}
                </div>
              ) : gridItems.length > 0 ? (
                <div
                  className={`grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 transition-opacity duration-150 ${
                    isLoading ? 'opacity-75' : 'opacity-100'
                  }`}
                >
                  {gridItems.map((item, index) => {
                    const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
                    return (
                      <MovieCard
                        key={item.watchmode_id ? `wm-${item.watchmode_id}` : `${mType}-${item.id}`}
                        item={item}
                        index={isDefaultUnfilteredView ? index + 18 : index}
                        isSaved={watchlistIds.has(String(item.id))}
                        highlightTokens={queryTokens}
                        onToggleSave={toggleWatchlist}
                        onSelect={(media) => openTitleDetails(media)}
                      />
                    );
                  })}
                </div>
              ) : null}

            {!isFindingSearchResults && hasMore && items.length > 0 && items.length < MAX_AUTO_SCROLL_ITEMS && (
              <div ref={loadMoreSentinelRef} className="h-4 w-full" aria-hidden="true" />
            )}
            {!isFindingSearchResults && hasMore && items.length >= MAX_AUTO_SCROLL_ITEMS && !isMoreLoading && (
              <div className="pt-6 flex justify-center">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  className="press px-5 py-2.5 rounded-xl bg-black/[0.06] hover:bg-black/[0.1] dark:bg-white/[0.09] dark:hover:bg-white/[0.15] border border-black/[0.06] dark:border-white/[0.1] text-sm font-medium text-slate-900 dark:text-white transition-colors cursor-pointer"
                >
                  Load more titles
                </button>
              </div>
            )}
            {isMoreLoading && (
              <div className="pt-4 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-white/55 font-medium">
                <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                <span>Loading more...</span>
              </div>
            )}
              </section>
          )}
        </main>
      </div>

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
          />
        )}
      </AnimatePresence>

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
                  onClose={() => setPlayingInfo(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.94 }}
            transition={{ duration: 0.18, ease: smoothEase }}
            onClick={() => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            className="press fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 right-4 sm:right-6 z-40 bg-slate-900 dark:bg-white text-white dark:text-slate-950 px-4 py-2 rounded-full shadow-lg hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer text-xs font-semibold"
            aria-label="Back to top"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>Back to top</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
};
