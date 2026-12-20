import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Play, X, Info, Trash2, ChevronLeft, ChevronRight, ArrowUp } from 'lucide-react';
import { tmdbService, TMDBMedia, WatchmodeNotConfiguredError, getPosterUrl, getBackdropUrl, preloadImages } from '../services/tmdbService';
import { watchHistoryService, WatchProgressItem } from '../services/watchHistoryService';
import { CustomMoviePlayer } from './CustomMoviePlayer';
import { MediaDetailModal } from './MediaDetailModal';

interface MovieViewProps {
  onActiveMediaChange?: (info: { title: string; mediaType: 'movie' | 'tv'; season?: number; episode?: number } | null) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  prerollsEnabled?: boolean;
}

type CatalogTab = 'all' | 'movies' | 'tv' | 'top_rated';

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

// Watchmode Source IDs (https://api.watchmode.com/v1/sources/?regions=US)
const STREAMING_PROVIDERS: StreamingProviderSpec[] = [
  {
    id: '372',
    name: 'Disney+',
    lightLogo: '/providers/disney-plus.svg',
    darkLogo: '/providers/disney-plus-dark.svg',
    logoClass: 'h-14 sm:h-16 w-auto max-w-[88%]',
    accentColor: '#1cc8ff',
  },
  {
    id: '157',
    name: 'Hulu',
    lightLogo: '/providers/hulu.svg',
    darkLogo: '/providers/hulu.svg',
    logoClass: 'h-12 sm:h-14 w-auto max-w-[88%]',
    accentColor: '#1ce783',
  },
  {
    id: '388,389',
    name: 'Peacock',
    lightLogo: '/assets/aistudio/image_838f3588.png',
    darkLogo: '/assets/aistudio/image_838f3588.png',
    darkSurfaceOnly: true,
    logoClass: 'h-20 sm:h-24 w-auto max-w-[90%] scale-[1.35]',
    accentColor: '#ffdc23',
  },
  {
    id: '79,80',
    name: 'Crunchyroll',
    lightLogo: '/providers/crunchyroll.svg',
    darkLogo: '/providers/crunchyroll.svg',
    logoClass: 'h-12 sm:h-14 w-auto max-w-[90%]',
    accentColor: '#ff5e00',
  },
  {
    id: '203',
    name: 'Netflix',
    lightLogo: '/providers/netflix.svg',
    darkLogo: '/providers/netflix.svg',
    logoClass: 'h-12 sm:h-14 w-auto max-w-[90%]',
    accentColor: '#e50914',
  },
  {
    id: '26',
    name: 'Prime Video',
    lightLogo: '/providers/prime-video.svg',
    darkLogo: '/providers/prime-video-dark.svg',
    logoClass: 'h-14 sm:h-16 w-auto max-w-[92%]',
    accentColor: '#00a8e1',
  },
  {
    id: '387',
    name: 'Max',
    lightLogo: '/providers/max.svg',
    darkLogo: '/providers/max-dark.svg',
    logoClass: 'h-12 sm:h-14 w-auto max-w-[88%]',
    accentColor: '#3b82f6',
  },
  {
    id: '522',
    name: 'Apple TV+',
    lightLogo: '/providers/apple-tv.svg',
    darkLogo: '/providers/apple-tv.svg',
    invertOnDark: true,
    logoClass: 'h-12 sm:h-14 w-auto max-w-[88%]',
    accentColor: '#a1a1aa',
  },
  {
    id: '444,455',
    name: 'Paramount+',
    lightLogo: '/providers/paramount-plus.svg',
    darkLogo: '/providers/paramount-plus.svg',
    logoClass: 'h-16 sm:h-20 w-auto max-w-[90%]',
    accentColor: '#0064ff',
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

const HeroSection = React.memo(function HeroSection({
  featuredItem,
  spotlightCandidates,
  onSelectSpotlight,
  onWatchNow,
  onOpenDetails,
}: {
  featuredItem: TMDBMedia | null;
  spotlightCandidates: TMDBMedia[];
  onSelectSpotlight: (media: TMDBMedia) => void;
  onWatchNow: (media: TMDBMedia) => void;
  onOpenDetails: (media: TMDBMedia) => void;
}) {
  if (!featuredItem) return null;

  const isTV = featuredItem.media_type === 'tv' || !!featuredItem.first_air_date;
  const title = featuredItem.title || featuredItem.name || 'Untitled';
  const backdropUrl =
    featuredItem.backdrop_path || featuredItem.poster_path
      ? getBackdropUrl(featuredItem.backdrop_path || featuredItem.poster_path || '', 'w1280')
      : null;
  const date = isTV ? featuredItem.first_air_date : featuredItem.release_date;

  return (
    <section
      className="relative w-full min-h-[340px] sm:min-h-[430px] lg:min-h-[480px] rounded-3xl overflow-hidden bg-slate-950 cursor-pointer group ring-1 ring-black/10 dark:ring-white/10"
      onClick={() => onOpenDetails(featuredItem)}
      onMouseEnter={() => tmdbService.prefetchDetails(featuredItem.id, isTV ? 'tv' : 'movie')}
      onFocus={() => tmdbService.prefetchDetails(featuredItem.id, isTV ? 'tv' : 'movie')}
    >
      {backdropUrl && (
        <img
          src={backdropUrl}
          alt={title}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-poster.svg'; }}
        />
      )}

      {/* Measured cinematic scrims for crisp readability */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/35 to-transparent" />

      <div className="relative z-10 h-full min-h-[340px] sm:min-h-[430px] lg:min-h-[480px] flex flex-col justify-end p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-xl space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px] font-medium text-white/75 tabular-nums">
              <span className="font-semibold text-white">Spotlight</span>
              {date ? (
                <>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span>{date.slice(0, 4)}</span>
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

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white [text-wrap:balance] leading-[1.1]">
              {title}
            </h1>

            {featuredItem.overview && (
              <p className="text-sm sm:text-[15px] text-white/75 leading-relaxed line-clamp-3">
                {featuredItem.overview}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onWatchNow(featuredItem);
                }}
                className="press inline-flex items-center gap-2 bg-white hover:bg-white/90 px-6 py-2.5 rounded-xl text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Watch now</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenDetails(featuredItem);
                }}
                className="press inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 rounded-xl px-5 py-2.5 text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Info className="w-4 h-4" />
                <span>Details</span>
              </button>
            </div>
          </div>

          {spotlightCandidates.length > 1 && (
            <div
              className="hidden lg:flex items-center gap-3.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {spotlightCandidates.slice(0, 4).map((candidate) => {
                const isActive = String(candidate.id) === String(featuredItem.id);
                const cTitle = candidate.title || candidate.name || 'Untitled';
                const thumb = candidate.backdrop_path || candidate.poster_path
                  ? getBackdropUrl(candidate.backdrop_path || candidate.poster_path || '', 'w780')
                  : null;
                return (
                  <button
                    key={`spot-${candidate.id}`}
                    type="button"
                    title={cTitle}
                    aria-label={`Show ${cTitle}`}
                    onClick={() => onSelectSpotlight(candidate)}
                    className={`relative w-28 h-16 rounded-xl overflow-hidden transition-all duration-200 cursor-pointer border ${
                      isActive ? 'border-white scale-105 shadow-xl ring-2 ring-white/30' : 'border-white/20 opacity-65 hover:opacity-100 hover:scale-[1.03]'
                    }`}
                  >
                    {thumb ? (
                      <img src={thumb} alt={cTitle} loading="eager" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-slate-800" />
                    )}
                    <div className="absolute inset-0 bg-black/20" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
});

const MovieCard = React.memo(function MovieCard({
  item,
  index = 0,
  rank,
  onSelect,
}: {
  item: TMDBMedia;
  index?: number;
  rank?: number;
  onSelect: (media: TMDBMedia) => void;
}) {
  const isTV = item.media_type === 'tv' || (!item.title && !!item.first_air_date);
  const posterUrl = item.poster_path ? getPosterUrl(item.poster_path, 'w342') : null;
  const date = isTV ? item.first_air_date : item.release_date;
  const name = isTV ? (item.name || item.title || 'Untitled') : (item.title || item.name || 'Untitled');

  return (
    <article
      className="group cursor-pointer flex flex-col"
      onClick={() => onSelect(item)}
      onMouseEnter={() => tmdbService.prefetchDetails(item.id, isTV ? 'tv' : 'movie')}
    >
      <div
        className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-slate-200 dark:bg-[#141720] ring-1 ring-black/[0.06] dark:ring-white/[0.07] group-hover:ring-slate-300 dark:group-hover:ring-white/20 group-hover:shadow-lg group-hover:shadow-black/15 transition-all duration-200"
      >
        {posterUrl ? (
          <img
            src={posterUrl}
            alt={name}
            loading="eager"
            decoding={index < 15 ? 'sync' : 'async'}
            fetchPriority={index < 15 ? 'high' : 'auto'}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-poster.svg'; }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-medium px-2 text-center">
            {name}
          </div>
        )}

        <div
          className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center"
        >
          <div
            className="w-11 h-11 rounded-full bg-white text-slate-950 flex items-center justify-center shadow-lg transition-transform duration-200 scale-90 group-hover:scale-100"
          >
            <Play className="w-4 h-4 fill-current translate-x-0.5" />
          </div>
        </div>

        {typeof rank === 'number' && (
          <span
            className="absolute bottom-2 left-2.5 text-lg sm:text-xl font-bold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] tabular-nums select-none"
          >
            {rank}
          </span>
        )}
      </div>

      <div className="pt-2.5 px-0.5 space-y-0.5">
        <h4 className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 line-clamp-1 group-hover:text-[var(--brand-blue)] transition-colors leading-snug">
          {name}
        </h4>
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
          {date ? <span>{date.slice(0, 4)}</span> : null}
          {date && item.vote_average ? <span aria-hidden="true">·</span> : null}
          {item.vote_average ? (
            <span className="text-amber-600 dark:text-amber-400 font-medium">★ {item.vote_average.toFixed(1)}</span>
          ) : null}
          {(date || item.vote_average) ? <span aria-hidden="true">·</span> : null}
          <span>{isTV ? 'Series' : 'Movie'}</span>
        </div>
      </div>
    </article>
  );
});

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

  const initialSnap = tmdbService.getInstantFeedSnapshot('all', null, '');
  const pickFeatured = (list: TMDBMedia[] | null | undefined) =>
    list?.find((x) => x.backdrop_path && x.backdrop_path !== x.poster_path) || list?.[0] || null;
  const [items, setItems] = useState<TMDBMedia[]>(() => initialSnap || []);
  const [featuredItem, setFeaturedItem] = useState<TMDBMedia | null>(() => pickFeatured(initialSnap));
  const [isLoading, setIsLoading] = useState(() => !initialSnap);
  const [isMoreLoading, setIsMoreLoading] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState<TMDBMedia | null>(null);
  const [playingInfo, setPlayingInfo] = useState<{ media: TMDBMedia; season?: number; episode?: number } | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const filterKey = `${activeTab}|${selectedGenreId ?? 'all'}|${selectedProviderId ?? 'all'}|${query.trim()}`;
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [continueWatchingList, setContinueWatchingList] = useState<WatchProgressItem[]>(() => watchHistoryService.getAll());

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const providerScrollRef = useRef<HTMLDivElement>(null);
  const spotlightScrollRef = useRef<HTMLDivElement>(null);
  const providerDragRef = useRef({ active: false, startX: 0, startScrollLeft: 0, dragged: false });
  const [providerScrollBounds, setProviderScrollBounds] = useState({ left: false, right: false });
  const prevTabRef = useRef<CatalogTab>(activeTab);
  const prevQueryRef = useRef<string>(query.trim());
  const requestSeqRef = useRef(0);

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

  const fetchCatalogForPage = async (targetPage: number, reset: boolean, hasInstantSnap = false) => {
    const seq = ++requestSeqRef.current;
    if (reset) {
      setCatalogError(null);
      if (!hasInstantSnap) setIsLoading(true);
    } else {
      setIsMoreLoading(true);
    }

    try {
      const trimmedQuery = query.trim();
      let results: TMDBMedia[] = [];
      let moreAvailable = true;

      if (trimmedQuery) {
        const searchTab = activeTab === 'movies' ? 'movies' : activeTab === 'tv' ? 'tv' : 'all';
        const resp = await tmdbService.searchMultiPaginated(trimmedQuery, targetPage, searchTab);
        results = resp.results;
        moreAvailable = resp.hasMore;
      } else if (selectedProviderId !== null) {
        if (activeTab === 'all') {
          results = await tmdbService.discoverByProviderAll(selectedProviderId, targetPage, selectedGenreId);
        } else {
          results = await tmdbService.discoverByProvider(
            selectedProviderId,
            activeTab === 'tv' ? 'tv' : 'movie',
            targetPage,
            selectedGenreId
          );
        }
      } else if (selectedGenreId !== null) {
        results = await tmdbService.discoverByGenre(
          selectedGenreId,
          activeTab === 'tv' ? 'tv' : 'movie',
          targetPage
        );
      } else if (activeTab === 'all') {
        results = await tmdbService.getTrending('all', 'week', targetPage);
      } else if (activeTab === 'movies') {
        results = await tmdbService.getPopularMovies(targetPage);
      } else if (activeTab === 'tv') {
        results = await tmdbService.getPopularTV(targetPage);
      } else if (activeTab === 'top_rated') {
        results = await tmdbService.getTopRatedMovies(targetPage);
      }

      if (seq !== requestSeqRef.current) return;

      results = results.filter((item) => item.poster_path && (item.title || item.name));

      if (reset) {
        preloadImages(results, 20);
        setItems(results);
        setFeaturedItem(trimmedQuery ? null : pickFeatured(results));
        setCurrentPage(1);
        tmdbService.warmTabsInBackground();
      } else {
        preloadImages(results, 15);
        setItems((previous) => {
          const existingIds = new Set(
            previous.map((item) => `${item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie')}-${item.id}`)
          );
          const uniqueNew = results.filter((item) => {
            const key = `${item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie')}-${item.id}`;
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
      if (reset && !hasInstantSnap) {
        setItems([]);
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
    const trimmed = query.trim();
    const snap = tmdbService.getInstantFeedSnapshot(activeTab, selectedGenreId, query, selectedProviderId);
    if (snap && snap.length > 0) {
      preloadImages(snap, 20);
      setItems(snap);
      setFeaturedItem(trimmed ? null : pickFeatured(snap));
      setCurrentPage(1);
      setIsLoading(false);
    }
    const delay = trimmed ? 250 : 0;
    const timer = window.setTimeout(() => {
      void fetchCatalogForPage(1, true, Boolean(snap && snap.length > 0));
    }, delay);
    const tabChanged = prevTabRef.current !== activeTab;
    const queryStarted = !prevQueryRef.current && Boolean(trimmed);
    prevTabRef.current = activeTab;
    prevQueryRef.current = trimmed;
    if ((tabChanged || queryStarted) && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    return () => window.clearTimeout(timer);
  }, [filterKey]);

  const handleLoadMore = () => {
    if (isMoreLoading || isLoading || !hasMore) return;
    void fetchCatalogForPage(currentPage + 1, false);
  };

  const handleLoadMoreRef = useRef(handleLoadMore);
  handleLoadMoreRef.current = handleLoadMore;

  useEffect(() => {
    const root = scrollContainerRef.current;
    const sentinel = loadMoreSentinelRef.current;
    if (!hasMore || isLoading || isMoreLoading || items.length === 0 || !sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          handleLoadMoreRef.current();
        }
      },
      { root: root || null, rootMargin: '800px 0px', threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isLoading, isMoreLoading, items.length, currentPage, filterKey]);

  const activeProvider = STREAMING_PROVIDERS.find((p) => p.id === selectedProviderId) || null;
  const activeGenre = GENRES.find((g) => g.id === selectedGenreId) || null;
  const isDefaultUnfilteredView = !query.trim() && selectedProviderId === null && selectedGenreId === null && items.length >= 12;
  const spotlightShelfItems = isDefaultUnfilteredView ? items.slice(0, 10) : [];
  const gridItems = isDefaultUnfilteredView ? items.slice(10) : items;

  const spotlightCandidates = items
    .filter((x) => x.backdrop_path && x.backdrop_path !== x.poster_path)
    .slice(0, 4);

  const sectionHeading = query.trim()
    ? `Results for "${query.trim()}"`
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
                ? 'Find something to watch'
                : null,
      ]
        .filter(Boolean)
        .join(' · ');

  return (
    <div
      ref={scrollContainerRef}
      onScroll={() => {
        const el = scrollContainerRef.current;
        if (!el) return;
        setShowScrollTop(el.scrollTop > 400);
        if (el.scrollHeight - el.scrollTop - el.clientHeight < 900) {
          handleLoadMoreRef.current();
        }
      }}
      className="flex-1 min-h-0 w-full overflow-y-auto [overflow-anchor:none] bg-[#f7f8fc] dark:bg-[#08090d] text-slate-900 dark:text-white font-sans pb-20 relative selection:bg-[var(--brand-blue)]/20"
    >
      {/* Calm, familiar navigation */}
      <header className="sticky top-0 z-30 bg-[#f7f8fc]/90 dark:bg-[#08090d]/90 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/[0.07] px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5 sm:py-0 sm:h-16">
          <nav aria-label="Movie categories" className="flex items-center gap-6 overflow-x-auto scrollbar-none h-full">
            {[
              { id: 'all', label: 'For you' },
              { id: 'movies', label: 'Movies' },
              { id: 'tv', label: 'TV shows' },
              { id: 'top_rated', label: 'Top rated' },
            ].map(({ id, label }) => {
              const active = activeTab === (id as CatalogTab);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id as CatalogTab);
                    setQuery('');
                    setSelectedGenreId(null);
                    setSelectedProviderId(null);
                  }}
                  className={`relative h-full py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-slate-950 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-white/55 dark:hover:text-white'
                  }`}
                >
                  {label}
                  {active && (
                    <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[var(--brand-blue)] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 dark:text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search movies and shows..."
              aria-label="Search movies and shows"
              className="w-full bg-white dark:bg-white/[0.055] border border-slate-200/90 dark:border-white/10 rounded-xl pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/40 focus:outline-none focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-[var(--brand-blue)]/10 transition-all shadow-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-900 dark:text-white/55 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 space-y-9">
        {featuredItem && !query && (
          <HeroSection
            featuredItem={featuredItem}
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

        {/* Streaming providers */}
        {!query && (
          <section aria-label="Streaming providers" className="relative w-full min-w-0">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Your streaming services</h2>
                <p className="text-[11px] text-slate-500 dark:text-white/45 mt-0.5">Browse what's available on each one</p>
              </div>
              {selectedProviderId && (
                <button
                  type="button"
                  onClick={() => setSelectedProviderId(null)}
                  className="text-[11px] font-semibold text-[var(--brand-blue)] hover:underline cursor-pointer"
                >
                  Clear service
                </button>
              )}
            </div>
            {providerScrollBounds.left && (
              <button
                type="button"
                aria-label="Scroll providers left"
                onClick={() => providerScrollRef.current?.scrollBy({ left: -340, behavior: 'smooth' })}
                className="hidden sm:flex items-center justify-center absolute left-2 top-[62%] -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/95 dark:bg-[#11141c]/95 text-slate-900 dark:text-white border border-slate-200 dark:border-white/20 shadow-lg hover:scale-105 transition-transform cursor-pointer"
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
                window.setTimeout(() => { providerDragRef.current.dragged = false; }, 0);
              }}
              onMouseLeave={() => {
                providerDragRef.current.active = false;
                providerDragRef.current.dragged = false;
              }}
              className={`flex items-stretch gap-3 sm:gap-3.5 overflow-x-auto pb-2 select-none scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent ${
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
                    onMouseEnter={() => tmdbService.prefetchProvider(prov.id, activeTab, selectedGenreId)}
                    onClick={(e) => {
                      if (providerDragRef.current.dragged) {
                        e.preventDefault();
                        return;
                      }
                      setSelectedProviderId((prev) => (prev === prov.id ? null : prov.id));
                    }}
                    style={isSelected ? { borderColor: prov.accentColor, boxShadow: `0 10px 26px -6px ${prov.accentColor}55` } : undefined}
                    className={`group relative shrink-0 w-[220px] sm:w-[260px] lg:w-[290px] aspect-video flex items-center justify-center px-4 rounded-2xl overflow-hidden transition-all duration-200 cursor-pointer border hover:-translate-y-0.5 ${
                      isSelected
                        ? prov.darkSurfaceOnly
                          ? 'bg-[#1a1f2c] text-white'
                          : 'bg-slate-100 dark:bg-[#1a1f2c]'
                        : prov.darkSurfaceOnly
                          ? 'bg-[#11141c] text-white border-slate-800 dark:border-white/10 hover:border-slate-600 dark:hover:border-white/25'
                          : 'bg-white dark:bg-[#11141c] text-slate-700 dark:text-white/80 border-slate-200/90 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                    }`}
                  >
                    <img
                      src={prov.lightLogo}
                      alt={prov.name}
                      draggable={false}
                      loading="eager"
                      decoding="sync"
                      className={`${prov.logoClass} object-contain select-none pointer-events-none dark:hidden`}
                    />
                    <img
                      src={prov.darkLogo}
                      alt={prov.name}
                      draggable={false}
                      loading="eager"
                      decoding="sync"
                      className={`${prov.logoClass} object-contain select-none pointer-events-none hidden dark:block ${prov.invertOnDark ? 'invert' : ''}`}
                    />
                    {isSelected && <span className="absolute inset-x-5 bottom-0 h-0.5 rounded-full" style={{ backgroundColor: prov.accentColor }} />}
                  </button>
                );
              })}
            </div>
            {providerScrollBounds.right && (
              <button
                type="button"
                aria-label="Scroll providers right"
                onClick={() => providerScrollRef.current?.scrollBy({ left: 340, behavior: 'smooth' })}
                className="hidden sm:flex items-center justify-center absolute right-2 top-[62%] -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/95 dark:bg-[#11141c]/95 text-slate-900 dark:text-white border border-slate-200 dark:border-white/20 shadow-lg hover:scale-105 transition-transform cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </section>
        )}

        {/* Genre filters */}
        {!query && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
            <button
              type="button"
              onClick={() => setSelectedGenreId(null)}
              className={`press px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedGenreId === null
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-semibold'
                  : 'bg-slate-200/60 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.09] text-slate-600 dark:text-slate-300'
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
                  className={`press px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--brand-blue)] text-white font-semibold'
                      : 'bg-slate-200/60 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.09] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {g.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Continue watching */}
        {continueWatchingList.length > 0 && !query && (
          <section aria-label="Continue watching" className="space-y-3">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">Pick up where you left off</h2>
                <p className="text-[11px] text-slate-500 dark:text-white/45 mt-0.5">Your recent watches are right here</p>
              </div>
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
              {continueWatchingList.slice(0, 12).map((item) => {
                const catalogMatch = items.find((m) => String(m.id).toLowerCase() === String(item.tmdbId).toLowerCase());
                const effectivePoster =
                  catalogMatch?.poster_path && catalogMatch.poster_path.startsWith('/')
                    ? catalogMatch.poster_path
                    : item.posterPath;
                const effectiveBackdrop =
                  catalogMatch?.backdrop_path && catalogMatch.backdrop_path.startsWith('/')
                    ? catalogMatch.backdrop_path
                    : item.backdropPath;
                const mediaObj: TMDBMedia = {
                  id: String(item.tmdbId),
                  media_type: item.mediaType,
                  title: item.mediaType === 'movie' ? item.title : undefined,
                  name: item.mediaType === 'tv' ? item.title : undefined,
                  poster_path: effectivePoster,
                  backdrop_path: effectiveBackdrop,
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
                    className="group shrink-0 w-[235px] sm:w-[275px] cursor-pointer"
                  >
                    <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-slate-900 shadow-sm ring-1 ring-black/5 dark:ring-white/[0.06] group-hover:shadow-xl transition-all duration-300">
                      {landscapeUrl ? (
                        <img
                          src={landscapeUrl}
                          alt={item.title}
                          loading="eager"
                          decoding="async"
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                          onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-poster.svg'; }}
                        />
                      ) : (
                        <div className="w-full h-full bg-slate-800 flex items-center justify-center text-slate-400 text-xs">{item.title}</div>
                      )}

                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 opacity-80 group-hover:opacity-100 transition-opacity" />

                      <div className="absolute top-2 right-2 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity z-10">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMedia(mediaObj);
                          }}
                          aria-label={`Details for ${item.title}`}
                          title="Details and episodes"
                          className="w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center backdrop-blur-sm cursor-pointer"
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
                          className="w-8 h-8 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-11 h-11 rounded-full bg-white/90 text-slate-950 flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition-all scale-90 group-hover:scale-100">
                          <Play className="w-4 h-4 fill-current translate-x-0.5" />
                        </div>
                      </div>

                      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
                        <div className="h-full bg-[var(--brand-blue)] transition-all" style={{ width: `${pct}%` }} />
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

        {/* Trending */}
        {isDefaultUnfilteredView && spotlightShelfItems.length > 0 && (
          <section aria-label="Trending now" className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">Popular right now</h2>
                <p className="text-[11px] text-slate-500 dark:text-white/45 mt-0.5">A few things everyone's watching</p>
              </div>
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Scroll trending left"
                  onClick={() => spotlightScrollRef.current?.scrollBy({ left: -520, behavior: 'smooth' })}
                  className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-white/55 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Scroll trending right"
                  onClick={() => spotlightScrollRef.current?.scrollBy({ left: 520, behavior: 'smooth' })}
                  className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-white/55 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              ref={spotlightScrollRef}
              className="flex items-start gap-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent"
            >
              {spotlightShelfItems.map((item, idx) => {
                const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
                return (
                  <div key={`trend-${mType}-${item.id}`} className="shrink-0 w-[148px] sm:w-[172px]">
                    <MovieCard item={item} index={idx} rank={idx + 1} onSelect={(media) => setSelectedMedia(media)} />
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Main catalog */}
        <section aria-label={sectionHeading} className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">{sectionHeading}</h2>
              {activeProvider && !query && (
                <p className="text-[11px] text-slate-500 dark:text-white/45 mt-0.5">Showing titles available through {activeProvider.name}</p>
              )}
            </div>
            {(selectedProviderId !== null || selectedGenreId !== null) && !query.trim() && (
              <button
                type="button"
                onClick={() => {
                  setSelectedProviderId(null);
                  setSelectedGenreId(null);
                }}
                className="text-xs font-semibold text-[var(--brand-blue)] hover:underline cursor-pointer whitespace-nowrap"
              >
                Clear filters
              </button>
            )}
          </div>

          {isLoading && items.length === 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6 sm:gap-8">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="space-y-2.5 animate-pulse">
                  <div className="aspect-[2/3] w-full rounded-2xl bg-slate-200 dark:bg-white/10" />
                  <div className="h-3.5 w-3/4 rounded-full bg-slate-200 dark:bg-white/10" />
                  <div className="h-2.5 w-1/3 rounded-full bg-slate-200/70 dark:bg-white/5" />
                </div>
              ))}
            </div>
          ) : gridItems.length === 0 ? (
            <div className="py-16 px-6 text-center rounded-3xl border border-dashed border-slate-300 dark:border-white/10 bg-white/50 dark:bg-white/[0.02]">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center">
                <Search className="w-5 h-5 text-slate-400 dark:text-white/40" />
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-white/85">
                {catalogError ? 'Unable to load titles right now' : 'Nothing matched that'}
              </p>
              <p className="text-xs text-slate-500 dark:text-white/50 mt-1 max-w-md mx-auto">
                {catalogError || 'Try a different title, genre, or streaming service.'}
              </p>
              {(selectedProviderId !== null || selectedGenreId !== null || query || catalogError) && (
                <button
                  type="button"
                  onClick={() => {
                    if (catalogError) {
                      void fetchCatalogForPage(1, true, false);
                    } else {
                      setQuery('');
                      setSelectedProviderId(null);
                      setSelectedGenreId(null);
                    }
                  }}
                  className="mt-4 px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                >
                  {catalogError ? 'Try again' : 'Reset filters'}
                </button>
              )}
            </div>
          ) : (
            <div className={`grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-4 sm:gap-6 transition-opacity duration-150 ${isLoading ? 'opacity-65' : 'opacity-100'}`}>
              {gridItems.map((item, index) => {
                const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
                return (
                  <MovieCard
                    key={`${mType}-${item.id}`}
                    item={item}
                    index={isDefaultUnfilteredView ? index + 10 : index}
                    onSelect={(media) => setSelectedMedia(media)}
                  />
                );
              })}
            </div>
          )}

          {hasMore && items.length > 0 && (
            <div ref={loadMoreSentinelRef} className="h-4 w-full" aria-hidden="true" />
          )}
          {isMoreLoading && (
            <div className="pt-4 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-white/55 font-medium">
              <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
              <span>Loading more...</span>
            </div>
          )}
        </section>
      </main>

      {selectedMedia && (
        <MediaDetailModal
          media={selectedMedia}
          onClose={() => setSelectedMedia(null)}
          onPlay={(s, e, enriched) => {
            setPlayingInfo({ media: enriched || selectedMedia, season: s, episode: e });
            setSelectedMedia(null);
          }}
          onSelectMedia={(media) => setSelectedMedia(media)}
        />
      )}

      {playingInfo && createPortal(
        <div className="fixed inset-0 z-[99999] bg-black w-screen h-screen overflow-hidden">
          <CustomMoviePlayer
            media={playingInfo.media}
            providerHint={STREAMING_PROVIDERS.find((p) => p.id === selectedProviderId)?.name || selectedProviderId || undefined}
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
        </div>,
        document.body
      )}

      {showScrollTop && (
        <button
          type="button"
          onClick={() => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 right-6 z-40 bg-slate-900/95 dark:bg-white text-white dark:text-slate-950 px-4 py-3 rounded-full shadow-xl hover:scale-105 transition-transform flex items-center gap-2 cursor-pointer text-xs font-semibold backdrop-blur-sm"
          aria-label="Back to top"
        >
          <ArrowUp className="w-3.5 h-3.5" />
          Back to top
        </button>
      )}
    </div>
  );
};
