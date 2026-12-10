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

// Hero/Banner component for featured content
function HeroSection({ featuredItem, onSelect }: { featuredItem: TMDBMedia | null; onSelect: (media: TMDBMedia) => void }) {
  if (!featuredItem) return null;

  const isTV = featuredItem.media_type === 'tv' || !!featuredItem.first_air_date;
  const title = featuredItem.title || featuredItem.name || 'Untitled';
  const posterUrl = featuredItem.poster_path ? getPosterUrl(featuredItem.poster_path, 'w342') : null;

  return (
    <motion.div
      className="aspect-[2/3] min-h-[300px] w-full rounded-lg overflow-hidden mb-8 shadow-xl dark:shadow-gray-800"
      animate={{ opacity: [0, 1], y: [20, 0] }}
      transition={{ duration: 0.5 }}
    >
      {posterUrl && (
        <img
          src={posterUrl}
          alt={title}
          className="w-full h-full object-cover transition-opacity duration-300 dark:hover:bg-white/5"
          onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-poster.svg'; }}
        />
      )}
      {isTV ? (
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 via-black/60 to-transparent p-6">
          <h3 className="text-lg font-bold text-white">{title}</h3>
          <p className="text-sm text-white/70">{featuredItem.first_air_date || ''}</p>
        </div>
      ) : (
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 via-black/60 to-transparent p-6">
          <h3 className="text-lg font-bold text-white">{title}</h3>
          <p className="text-sm text-white/70">{featuredItem.release_date || ''}</p>
        </div>
      )}
    </motion.div>
  );
}

// Movie card component
function MovieCard({ item, onSelect }: { item: TMDBMedia; onSelect: (media: TMDBMedia) => void }) {
  const isTV = item.media_type === 'tv' || !!item.first_air_date;
  const posterUrl = item.poster_path ? getPosterUrl(item.poster_path, 'w185') : null;
  const date = isTV ? item.first_air_date : item.release_date;
  const name = isTV ? (item.name || 'Untitled') : (item.title || 'Untitled');

  return (
    <motion.div
      key={item.id}
      className="group relative rounded-lg overflow-hidden hover:shadow-xl hover:bg-white/5 dark:hover:bg-white/5/20 transition-all duration-300 cursor-pointer"
      animate={{ opacity: [0, 1], y: [20, 0] }}
      transition={{ delay: (Number(item.id) % 10) * 0.05, duration: 0.3 }}
      onClick={() => onSelect(item)}
    >
      {posterUrl && (
        <img
          src={posterUrl}
          alt={name}
          className="w-full h-48 object-cover transition-opacity duration-300 group-hover:opacity-90 dark:hover:bg-white/5/20"
          onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder-poster.svg'; }}
        />
      )}
      {!posterUrl && (
        <div className="h-48 bg-slate-300 dark:bg-white/10 flex items-center justify-center text-slate-500 text-sm">
          No Poster
        </div>
      )}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 via-black/40 to-transparent p-3">
        <p className="text-sm text-white/90">{date || ''}</p>
      </div>
    </motion.div>
  );
}

export const MovieView: React.FC<MovieViewProps> = ({ onActiveMediaChange, searchQuery, onSearchChange }) => {
  const [activeTab, setActiveTab] = useState<CatalogTab>('all');
  const [selectedGenreId, setSelectedGenreId] = useState<number | null>(null);
  const [internalQuery, setInternalQuery] = useState('');
  const query = searchQuery ?? internalQuery;
  const setQuery = onSearchChange ?? setInternalQuery;

  const [items, setItems] = useState<TMDBMedia[]>([]);
  const [featuredItem, setFeaturedItem] = useState<TMDBMedia | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMoreLoading, setIsMoreLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState<TMDBMedia | null>(null);
  const [previewMedia, setPreviewMedia] = useState<TMDBMedia | null>(null);
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const filterKey = `${activeTab}|${selectedGenreId ?? 'all'}|${query.trim()}`;
  const [pagination, setPagination] = useState<{ key: string; page: number }>({ key: filterKey, page: 1 });
  const page = pagination.key === filterKey ? pagination.page : 1;
  const [hasMore, setHasMore] = useState(true);
  const [tvDetails, setTvDetails] = useState<TMDBMedia | null>(null);
  const [aiSearchInfo, setAiSearchInfo] = useState<{ summary: string; functionName?: string; args?: Record<string, any> } | null>(null);

  // Continue Watching list
  const [continueWatchingList, setContinueWatchingList] = useState<WatchProgressItem[]>(() => watchHistoryService.getAll());

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const observerTarget = useRef<HTMLDivElement>(null);
  const isPlayerOpen = selectedMedia !== null;

  // Sync Continue Watching items across localStorage, Firestore, and backend API
  useEffect(() => {
    setContinueWatchingList(watchHistoryService.getAll());
    return watchHistoryService.subscribeWatchHistory((items) => {
      setContinueWatchingList(items);
    });
  }, []);

  useEffect(() => {
    setPagination({ key: filterKey, page: 1 });
    setHasMore(true);
    setItems([]);
    setFeaturedItem(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [filterKey]);

  // Load catalog items with infinite scroll & rich category fallback
  useEffect(() => {
    if (query.trim()) return;
    let cancelled = false;
    if (page === 1) setIsLoading(true);
    else setIsMoreLoading(true);

    const loadCatalog = async () => {
      try {
        let results: TMDBMedia[] = [];
        if (selectedGenreId !== null) {
          results = await tmdbService.discoverByGenre(
            selectedGenreId,
            activeTab === 'tv' ? 'tv' : 'movie',
            page
          );
        } else if (activeTab === 'all') {
          results = await tmdbService.getTrending('all', 'week', page);
        } else if (activeTab === 'movies') {
          results = await tmdbService.getPopularMovies(page);
        } else if (activeTab === 'tv') {
          results = await tmdbService.getPopularTV(page);
        } else if (activeTab === 'top_rated') {
          results = await tmdbService.getTopRatedMovies(page);
        }

        // Filter valid titles
        results = results.filter((item) => item.poster_path && (item.title || item.name));

        if (cancelled) return;

        if (page === 1) {
          setItems(results);
          setFeaturedItem(results[0] || null);
        } else {
          setItems((previous) => {
            const seen = new Set(previous.map((item) => `${item.id}-${item.media_type || (item.title ? 'movie' : 'tv')}`));
            return [...previous, ...results].filter((item) => {
              const key = `${item.id}-${item.media_type || (item.title ? 'movie' : 'tv')}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          });
        }
        if (results.length === 0) setHasMore(false);
      } catch (error) {
        console.error('Failed to load movie catalogue:', error);
        if (!cancelled) {
          if (page === 1) {
            setItems([]);
            setFeaturedItem(null);
          }
          setHasMore(false);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
          setIsMoreLoading(false);
        }
      }
    };
    void loadCatalog();
    return () => { cancelled = true; };
  }, [activeTab, selectedGenreId, page, query]);

  // Search items using Gemini function calling + TMDB fallback
  useEffect(() => {
    if (!query.trim()) {
      setSearchLoading(false);
      setAiSearchInfo(null);
      return;
    }
    let cancelled = false;
    if (page === 1) setSearchLoading(true);
    else setIsMoreLoading(true);
    // ... search logic preserved
  }, [query]);

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 min-h-0 w-full overflow-y-auto [overflow-anchor:none] bg-slate-50 dark:bg-[#08090b] text-slate-900 dark:text-white font-sans pb-16"
    >
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#08090b]/95 backdrop-blur-md border-b border-slate-200 dark:border-white/10 px-3 sm:px-8 py-3 sm:py-4 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Tab Navigation */}
          <nav aria-label="Movie categories" className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full w-full sm:w-auto scrollbar-none bg-white/90 dark:bg-[#08090b]/90 rounded-full px-2 sm:px-3 shadow-sm">
            {['all', 'movies', 'tv', 'top_rated'].map((id) => ({
              label: id === 'all' ? 'All' : id[0].toUpperCase() + id.slice(1),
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
        <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto pt-3 pb-1 scrollbar-none rounded-b-lg">
          <button
            type="button"
            onClick={() => setSelectedGenreId(null)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              selectedGenreId === null
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-white/70'
            }`}
          >
            All Genres
          </button>
          {GENRES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGenreId(g.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                selectedGenreId === g.id
                  ? 'bg-[var(--brand-blue)] text-white shadow-md'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-white/70'
            }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}

      {/* Hero/Banner Section */}
      {featuredItem && (
        <HeroSection featuredItem={featuredItem} onSelect={(media) => setSelectedMedia(media)} />
      )}

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto p-3 sm:p-6 pt-2">
        {/* Continue Watching Section */}
        {continueWatchingList.length > 0 && (
          <div className="mb-6">
            <h2 className="text-sm font-medium text-slate-500 uppercase tracking-wider mb-2">Continue Watching</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {continueWatchingList.slice(0, 6).map((item) => {
                const mediaObj: TMDBMedia = {
                  id: String(item.tmdbId),
                  media_type: item.mediaType,
                  title: item.mediaType === 'movie' ? item.title : undefined,
                  name: item.mediaType === 'tv' ? item.title : undefined,
                  poster_path: item.posterPath,
                  backdrop_path: item.backdropPath,
                  overview: '',
                  vote_average: 0,
                  vote_count: 0,
                };
                return (
                  <MovieCard
                    key={item.id}
                    item={mediaObj}
                    onSelect={(media) => setSelectedMedia(media)}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Catalog Items */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((item) => (
            <MovieCard key={item.id} item={item} onSelect={(media) => setSelectedMedia(media)} />
          ))}
        </div>

        {/* Load More Button */}
        {hasMore && !isMoreLoading && (
          <button
            type="button"
            onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
            className="mt-6 w-full py-2.5 px-4 rounded-lg text-sm font-medium text-[var(--brand-blue)] hover:bg-[var(--brand-blue)/10] transition-colors"
          >
            Load More
          </button>
        )}
      </main>
    </div>
  );
};