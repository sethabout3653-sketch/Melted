import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Film, Tv, Search, Star, Play, Sparkles, X, Info, Clock, Trash2, Flame, Award } from 'lucide-react';
import { tmdbService, TMDBMedia, getPosterUrl, getBackdropUrl } from '../services/tmdbService';
import { watchHistoryService, WatchProgressItem } from '../services/watchHistoryService';
import { CustomMoviePlayer } from './CustomMoviePlayer';
import { MediaDetailModal } from './MediaDetailModal';

interface MovieViewProps {
  onActiveMediaChange?: (info: { title: string; mediaType: 'movie' | 'tv'; season?: number; episode?: number } | null) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
}

type CatalogTab = 'all' | 'movies' | 'tv' | 'top_rated';

const GENRES = [
  { id: 28, name: 'Action' },
  { id: 35, name: 'Comedy' },
  { id: 18, name: 'Drama' },
  { id: 878, name: 'Sci-Fi' },
  { id: 27, name: 'Horror' },
  { id: 16, name: 'Animation' },
  { id: 53, name: 'Thriller' },
  { id: 12, name: 'Adventure' },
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
  onSelect,
}: {
  featuredItem: TMDBMedia | null;
  onSelect: (media: TMDBMedia) => void;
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
    <div
      className="relative aspect-[16/9] sm:aspect-[21/9] min-h-[240px] sm:min-h-[380px] w-full rounded-2xl overflow-hidden mb-6 sm:mb-8 shadow-xl dark:shadow-gray-900 cursor-pointer group"
      onClick={() => onSelect(featuredItem)}
      onMouseEnter={() => tmdbService.prefetchDetails(featuredItem.id)}
    >
      {backdropUrl && (
        <img
          src={backdropUrl}
          alt={title}
          decoding="async"
          fetchPriority="high"
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-poster.svg'; }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-transparent flex flex-col justify-end p-4 sm:p-8">
        <div className="flex items-center gap-2 mb-2">
          <span className="px-2.5 py-0.5 rounded text-[10px] sm:text-xs font-bold uppercase tracking-wider bg-[var(--brand-blue)] text-white">
            Featured {isTV ? 'TV Series' : 'Movie'}
          </span>
          <span className="text-xs text-white/80 font-medium">{date ? date.slice(0, 4) : ''}</span>
          {featuredItem.vote_average ? (
            <span className="flex items-center gap-1 text-xs text-amber-400 font-semibold bg-black/50 px-2 py-0.5 rounded">
              ★ {featuredItem.vote_average.toFixed(1)}
            </span>
          ) : null}
        </div>
        <h2 className="text-xl sm:text-3xl lg:text-4xl font-extrabold text-white mb-1.5 line-clamp-1">{title}</h2>
        <p className="text-xs sm:text-sm text-white/80 line-clamp-2 max-w-2xl mb-4">{featuredItem.overview}</p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onSelect(featuredItem); }}
            className="flex items-center gap-2 bg-white text-slate-900 hover:bg-slate-100 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold shadow-lg transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" /> Watch Now
          </button>
        </div>
      </div>
    </div>
  );
});

// Movie card component (memoized + content-visibility for zero scroll lag)
const MovieCard = React.memo(function MovieCard({
  item,
  onSelect,
}: {
  item: TMDBMedia;
  onSelect: (media: TMDBMedia) => void;
}) {
  const isTV = item.media_type === 'tv' || (!item.title && !!item.first_air_date);
  const posterUrl = item.poster_path ? getPosterUrl(item.poster_path, 'w342') : null;
  const date = isTV ? item.first_air_date : item.release_date;
  const name = isTV ? (item.name || item.title || 'Untitled') : (item.title || item.name || 'Untitled');

  return (
    <div
      className="group relative rounded-xl overflow-hidden bg-white dark:bg-[#12141a] border border-slate-200 dark:border-white/10 hover:shadow-lg hover:border-slate-300 dark:hover:border-white/25 transition-colors duration-150 cursor-pointer flex flex-col [content-visibility:auto] [contain-intrinsic-size:180px_310px]"
      onClick={() => onSelect(item)}
      onMouseEnter={() => tmdbService.prefetchDetails(item.id)}
    >
      <div className="relative aspect-[2/3] w-full bg-slate-950 overflow-hidden flex items-center justify-center">
        {posterUrl ? (
          <img
            src={posterUrl}
            alt={name}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-poster.svg'; }}
          />
        ) : (
          <div className="w-full h-full bg-slate-200 dark:bg-white/10 flex items-center justify-center text-slate-500 text-xs sm:text-sm">
            No Poster
          </div>
        )}
        {item.vote_average ? (
          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-black/80 text-[10px] font-bold text-amber-400">
            ★ {item.vote_average.toFixed(1)}
          </span>
        ) : null}
      </div>
      <div className="p-2.5 sm:p-3 flex flex-col justify-between flex-1">
        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-1 group-hover:text-[var(--brand-blue)] transition-colors">{name}</h4>
        <div className="flex items-center justify-between mt-1">
          <p className="text-[11px] text-slate-500 dark:text-white/60">{date ? date.slice(0, 4) : ''}</p>
          <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-white/70">
            {isTV ? 'TV' : 'Movie'}
          </span>
        </div>
      </div>
    </div>
  );
});

export const MovieView: React.FC<MovieViewProps> = ({ onActiveMediaChange, searchQuery, onSearchChange }) => {
  const [activeTab, setActiveTab] = useState<CatalogTab>('all');
  const [selectedGenreId, setSelectedGenreId] = useState<number | null>(null);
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
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState<TMDBMedia | null>(null);
  const [playingInfo, setPlayingInfo] = useState<{ media: TMDBMedia; season?: number; episode?: number } | null>(null);
  const [previewMedia, setPreviewMedia] = useState<TMDBMedia | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const filterKey = `${activeTab}|${selectedGenreId ?? 'all'}|${query.trim()}`;
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [tvDetails, setTvDetails] = useState<TMDBMedia | null>(null);
  const [aiSearchInfo, setAiSearchInfo] = useState<{ summary: string; functionName?: string; args?: Record<string, any> } | null>(null);

  // Continue Watching list
  const [continueWatchingList, setContinueWatchingList] = useState<WatchProgressItem[]>(() => watchHistoryService.getAll());

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const observerTarget = useRef<HTMLDivElement>(null);
  const requestSeqRef = useRef(0);
  const isPlayerOpen = selectedMedia !== null || playingInfo !== null;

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

  // Sync Continue Watching items across localStorage, Firestore, and backend API
  useEffect(() => {
    setContinueWatchingList(watchHistoryService.getAll());
    return watchHistoryService.subscribeWatchHistory((items) => {
      setContinueWatchingList(items);
    });
  }, []);

  const fetchCatalogForPage = async (targetPage: number, reset: boolean, hasInstantSnap = false) => {
    const seq = ++requestSeqRef.current;
    if (reset) {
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
        setItems(results);
        setFeaturedItem(trimmedQuery ? null : pickFeatured(results));
        setCurrentPage(1);
        tmdbService.warmTabsInBackground();
      } else {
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

      if (!moreAvailable || (results.length === 0 && targetPage > 1)) {
        setHasMore(false);
      } else {
        setHasMore(true);
      }
    } catch (error) {
      if (seq !== requestSeqRef.current) return;
      console.error('Failed to load catalog:', error);
      if (reset && !hasInstantSnap) {
        setItems([]);
        setFeaturedItem(null);
      }
      setHasMore(false);
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
        setSearchLoading(false);
        setIsMoreLoading(false);
      }
    }
  };

  useEffect(() => {
    setHasMore(true);
    setAiSearchInfo(null);
    const snap = tmdbService.getInstantFeedSnapshot(activeTab, selectedGenreId, query);
    if (snap && snap.length > 0) {
      setItems(snap);
      setFeaturedItem(query.trim() ? null : pickFeatured(snap));
      setCurrentPage(1);
      setIsLoading(false);
    }
    const delay = query.trim() ? 180 : 0;
    const timer = window.setTimeout(() => {
      void fetchCatalogForPage(1, true, Boolean(snap && snap.length > 0));
    }, delay);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    return () => window.clearTimeout(timer);
  }, [filterKey]);

  const handleLoadMore = () => {
    if (isMoreLoading || isLoading || !hasMore) return;
    void fetchCatalogForPage(currentPage + 1, false);
  };

  return (
    <div
      ref={scrollContainerRef}
      onScroll={() => {
        if (scrollContainerRef.current) {
          setShowScrollTop(scrollContainerRef.current.scrollTop > 400);
        }
      }}
      className="flex-1 min-h-0 w-full overflow-y-auto [overflow-anchor:none] bg-slate-50 dark:bg-[#08090b] text-slate-900 dark:text-white font-sans pb-16 relative"
    >
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#08090b]/95 backdrop-blur-md border-b border-slate-200 dark:border-white/10 px-3 sm:px-8 py-3 sm:py-4 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Tab Navigation */}
          <nav aria-label="Movie categories" className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full w-full sm:w-auto scrollbar-none bg-white/90 dark:bg-[#08090b]/90 rounded-full px-2 sm:px-3 shadow-sm">
            {['all', 'movies', 'tv', 'top_rated'].map((id) => ({
              label: id === 'all' ? 'All' : id === 'top_rated' ? 'Top Rated' : id[0].toUpperCase() + id.slice(1),
              id,
            })).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => { setActiveTab(id as CatalogTab); setQuery(''); setSelectedGenreId(null); }}
                className={`px-3 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  activeTab === (id as CatalogTab)
                    ? 'bg-[var(--brand-blue)] text-white shadow-md'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-white/75 dark:hover:text-white dark:hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="relative w-full sm:w-[22rem]">
            <Search className="w-4 h-4 text-slate-400 dark:text-white/60 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search movies, TV series, actors..."
              className="w-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-full pl-11 pr-10 py-2 sm:py-2.5 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/50 focus:outline-none focus:border-[var(--brand-blue)] dark:focus:border-white/40 transition-all"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-900 dark:text-white/60 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Genre Filter Chips */}
      {!query && (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center gap-2 overflow-x-auto pt-3 pb-2 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedGenreId(null)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
              selectedGenreId === null
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow'
                : 'bg-slate-200/70 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-white/80'
            }`}
          >
            All Genres
          </button>
          {GENRES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGenreId(g.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                selectedGenreId === g.id
                  ? 'bg-[var(--brand-blue)] text-white shadow-md'
                  : 'bg-slate-200/70 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-white/80'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}

      {/* Hero/Banner Section */}
      {featuredItem && (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-2">
          <HeroSection featuredItem={featuredItem} onSelect={(media) => setSelectedMedia(media)} />
        </div>
      )}

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto p-3 sm:p-6 pt-2">
        {/* Continue Watching Section */}
        {continueWatchingList.length > 0 && !query && (
          <div className="mb-6 sm:mb-8">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-white/60 uppercase tracking-wider flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                Continue Watching
              </h2>
              {continueWatchingList.length > 1 && (
                <button
                  type="button"
                  onClick={() => watchHistoryService.clear()}
                  className="text-xs font-semibold text-slate-500 hover:text-rose-500 dark:text-white/50 dark:hover:text-rose-400 transition-colors cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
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
                const posterUrl = effectivePoster ? getPosterUrl(effectivePoster, 'w342') : null;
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
                    className="group relative rounded-xl overflow-hidden bg-white dark:bg-[#12141a] border border-slate-200 dark:border-white/10 hover:shadow-xl hover:border-slate-300 dark:hover:border-white/25 transition-all duration-200 cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-[2/3] w-full bg-slate-950 overflow-hidden flex items-center justify-center">
                      {posterUrl ? (
                        <img
                          src={posterUrl}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                          onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-poster.svg'; }}
                        />
                      ) : (
                        <div className="w-full h-full bg-slate-200 dark:bg-white/10 flex items-center justify-center text-slate-500 text-xs">
                          No Poster
                        </div>
                      )}

                      {/* Top Action Buttons: Info & Delete */}
                      <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMedia(mediaObj);
                          }}
                          aria-label={`Details for ${item.title}`}
                          title="Details & Episodes"
                          className="w-7 h-7 rounded-full bg-black/75 hover:bg-black text-white/85 hover:text-white flex items-center justify-center backdrop-blur-sm border border-white/15 transition-colors cursor-pointer"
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
                          title="Remove from Continue Watching"
                          className="w-7 h-7 rounded-full bg-black/75 hover:bg-rose-600 text-white/85 hover:text-white flex items-center justify-center backdrop-blur-sm border border-white/15 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Episode or Resume Play Overlay Badge */}
                      {item.mediaType === 'tv' && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/80 backdrop-blur-sm text-[10px] font-bold text-white border border-white/10 tabular-nums">
                          S{item.season || 1} E{item.episode || 1}
                        </span>
                      )}

                      {/* Play hover indicator */}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                        <div className="w-11 h-11 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 fill-current translate-x-0.5" />
                        </div>
                      </div>

                      {/* Bottom Progress Bar */}
                      <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/25">
                        <div
                          className="h-full bg-[var(--brand-blue)] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="p-2.5 sm:p-3 flex flex-col justify-between flex-1">
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-1 group-hover:text-[var(--brand-blue)] transition-colors">
                        {item.title}
                      </h4>
                      <div className="flex items-center justify-between mt-1 gap-1">
                        <p className="text-[11px] text-slate-500 dark:text-white/60 truncate tabular-nums">
                          {remaining || formatDurationTime(item.currentTime)}
                        </p>
                        <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-white/70 shrink-0">
                          {item.mediaType === 'tv' ? 'TV' : 'Movie'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Catalog Items */}
        {isLoading && items.length === 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-5">
            {Array.from({ length: 15 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl overflow-hidden bg-slate-200/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 animate-pulse"
              >
                <div className="aspect-[2/3] w-full bg-slate-300/60 dark:bg-white/10" />
                <div className="p-3 space-y-2">
                  <div className="h-3.5 w-3/4 rounded bg-slate-300/60 dark:bg-white/10" />
                  <div className="h-2.5 w-1/3 rounded bg-slate-300/50 dark:bg-white/5" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-5">
            {items.map((item) => {
              const mType = item.media_type || (item.first_air_date && !item.title ? 'tv' : 'movie');
              return (
                <MovieCard
                  key={`${mType}-${item.id}`}
                  item={item}
                  onSelect={(media) => setSelectedMedia(media)}
                />
              );
            })}
          </div>
        )}

        {/* Load More Button */}
        {hasMore && !isMoreLoading && (
          <button
            type="button"
            onClick={handleLoadMore}
            className="mt-8 w-full py-3.5 px-6 rounded-xl text-sm font-bold bg-[var(--brand-blue)] text-white hover:opacity-95 shadow-xl transition-all cursor-pointer"
          >
            Load More Titles
          </button>
        )}
        {isMoreLoading && (
          <div className="mt-8 text-center py-4 text-sm text-slate-500 dark:text-white/60 font-semibold animate-pulse">
            Loading more titles...
          </div>
        )}
      </main>

      {selectedMedia && (
        <MediaDetailModal
          media={selectedMedia}
          onClose={() => setSelectedMedia(null)}
          onPlay={(s, e) => {
            setPlayingInfo({ media: selectedMedia, season: s, episode: e });
            setSelectedMedia(null);
          }}
          onSelectMedia={(media) => setSelectedMedia(media)}
        />
      )}

      {playingInfo && createPortal(
        <div className="fixed inset-0 z-[99999] bg-black w-screen h-screen overflow-hidden">
          <CustomMoviePlayer
            media={playingInfo.media}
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
          onClick={() => {
            scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="fixed bottom-6 right-6 z-40 bg-[var(--brand-blue)] text-white px-4 py-3 rounded-full shadow-2xl hover:scale-110 transition-all flex items-center gap-2 cursor-pointer text-xs font-bold"
          aria-label="Scroll to top"
        >
          ↑ Top
        </button>
      )}
    </div>
  );
};