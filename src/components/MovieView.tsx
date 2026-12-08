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

  useEffect(() => {
    if (!selectedMedia) {
      onActiveMediaChange?.(null);
      return;
    }
    const isTV = selectedMedia.media_type === 'tv' || !!selectedMedia.first_air_date;
    onActiveMediaChange?.({
      title: selectedMedia.title || selectedMedia.name || 'Untitled',
      mediaType: isTV ? 'tv' : 'movie',
      season: isTV ? season : undefined,
      episode: isTV ? episode : undefined,
    });
  }, [selectedMedia, season, episode, onActiveMediaChange]);

  useEffect(() => {
    if (!isPlayerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedMedia(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPlayerOpen]);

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

    const timer = window.setTimeout(async () => {
      try {
        let results: TMDBMedia[] = [];
        let foundAiInfo: { summary: string; functionName?: string; args?: Record<string, any> } | null = null;
        let moreAvailable = false;

        if (page === 1) {
          try {
            const aiResp = await fetch('/api/ai-search', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt: query.trim(), tab: activeTab }),
            });
            if (aiResp.ok) {
              const aiData = await aiResp.json();
              if (Array.isArray(aiData.results) && aiData.results.length > 0) {
                results = aiData.results.map((item: any) => ({
                  ...item,
                  id: String(item.id),
                  media_type: item.media_type || (item.title ? 'movie' : 'tv'),
                }));
                foundAiInfo = {
                  summary: aiData.text || '',
                  functionName: aiData.functionCall?.name,
                  args: aiData.functionCall?.args,
                };
              }
            }
          } catch {}
        }

        if (results.length === 0) {
          const res = await tmdbService.searchMultiPaginated(
            query,
            page,
            activeTab === 'movies' ? 'movies' : activeTab === 'tv' ? 'tv' : 'all'
          );
          results = res.results;
          moreAvailable = res.hasMore;
        }

        const filtered = results.filter((item) => item.poster_path && (item.title || item.name));
        if (!cancelled) {
          if (page === 1) {
            setItems(filtered);
            setAiSearchInfo(foundAiInfo);
          } else {
            setItems((previous) => {
              const seen = new Set(previous.map((item) => `${item.id}-${item.media_type || (item.title ? 'movie' : 'tv')}`));
              return [...previous, ...filtered].filter((item) => {
                const key = `${item.id}-${item.media_type || (item.title ? 'movie' : 'tv')}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
              });
            });
          }
          setHasMore(moreAvailable);
        }
      } catch (error) {
        console.error('Search failed:', error);
        if (!cancelled) setHasMore(false);
      } finally {
        if (!cancelled) {
          setSearchLoading(false);
          setIsMoreLoading(false);
        }
      }
    }, page === 1 ? 350 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, page, activeTab]);

  // Calm bottom pagination observer: only triggers after user intentionally scrolls down
  useEffect(() => {
    const sentinel = observerTarget.current;
    const rootEl = scrollContainerRef.current;
    if (!sentinel || items.length === 0 || !hasMore || isLoading || isMoreLoading || searchLoading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (rootEl) {
          const hasScrollableOverflow = rootEl.scrollHeight > rootEl.clientHeight + 100;
          const userHasScrolledDown = rootEl.scrollTop > 120;
          if (!hasScrollableOverflow || !userHasScrolledDown) return;
        }
        setPagination((prev) =>
          prev.key === filterKey ? { key: filterKey, page: prev.page + 1 } : { key: filterKey, page: 2 }
        );
      },
      { root: rootEl, rootMargin: '0px', threshold: 0.75 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filterKey, items.length, hasMore, isLoading, isMoreLoading, searchLoading]);

  const isMediaTV = (item: TMDBMedia | null | undefined) =>
    Boolean(item && (item.media_type === 'tv' || (item.media_type !== 'movie' && (!!item.first_air_date || (!item.title && !!item.name)))));

  const selectMedia = async (media: TMDBMedia, targetSeason = 1, targetEpisode = 1) => {
    const mediaIsTV = isMediaTV(media);
    setSeason(targetSeason);
    setEpisode(targetEpisode);
    setSelectedMedia({ ...media, media_type: mediaIsTV ? 'tv' : 'movie' });
    setTvDetails(null);
    try {
      if (mediaIsTV) {
        const details = await tmdbService.getTVDetails(media.id);
        if (details) {
          setTvDetails(details);
          setSelectedMedia(details);
          const validSeasonsList = (details.seasons || []).filter((s) => s.season_number > 0);
          if (validSeasonsList.length > 0 && !validSeasonsList.some((s) => s.season_number === targetSeason)) {
            setSeason(validSeasonsList[0].season_number);
            setEpisode(1);
          }
        }
      } else {
        const details = await tmdbService.getMovieDetails(media.id);
        if (details) {
          setSelectedMedia(details);
        }
      }
    } catch (error) {
      console.warn('Failed to load full media details:', error);
    }
  };

  const resumeContinueWatching = async (item: WatchProgressItem) => {
    const media: TMDBMedia = {
      id: String(item.tmdbId),
      media_type: item.mediaType,
      title: item.title,
      name: item.title,
      poster_path: item.posterPath,
      backdrop_path: item.backdropPath,
      overview: '',
      vote_average: 0,
      vote_count: 0,
    };
    await selectMedia(media, item.season || 1, item.episode || 1);
  };

  const validSeasons = (tvDetails?.seasons || selectedMedia?.seasons || [])
    .filter((s) => s.season_number > 0)
    .sort((a, b) => a.season_number - b.season_number);
  const totalSeasons =
    validSeasons.length > 0
      ? validSeasons[validSeasons.length - 1].season_number
      : (tvDetails?.number_of_seasons || selectedMedia?.number_of_seasons || 1);
  const currentSeasonMeta = validSeasons.find((item) => item.season_number === season);
  const episodeCount = currentSeasonMeta?.episode_count || (isMediaTV(selectedMedia) ? 1 : 0);
  const featuredHeroMovie = !query && activeTab === 'all' ? featuredItem : null;
  const isTV = isMediaTV(selectedMedia);

  const tabs: { id: CatalogTab; label: string; Icon: typeof Film }[] = [
    { id: 'all', label: 'Trending', Icon: Sparkles },
    { id: 'movies', label: 'Movies', Icon: Film },
    { id: 'tv', label: 'TV Shows', Icon: Tv },
    { id: 'top_rated', label: 'Top Rated', Icon: Award },
  ];

  const handleNextEpisode = () => {
    if (episode < episodeCount) {
      setEpisode((e) => e + 1);
    } else if (validSeasons.length > 0) {
      const idx = validSeasons.findIndex((s) => s.season_number === season);
      if (idx >= 0 && idx + 1 < validSeasons.length) {
        setSeason(validSeasons[idx + 1].season_number);
        setEpisode(1);
      }
    } else if (season < totalSeasons) {
      setSeason((s) => s + 1);
      setEpisode(1);
    }
  };

  const handlePrevEpisode = () => {
    if (episode > 1) {
      setEpisode((e) => e - 1);
    } else if (validSeasons.length > 0) {
      const idx = validSeasons.findIndex((s) => s.season_number === season);
      if (idx > 0) {
        const prevSeasonMeta = validSeasons[idx - 1];
        setSeason(prevSeasonMeta.season_number);
        setEpisode(Math.max(1, prevSeasonMeta.episode_count || 1));
      }
    } else if (season > 1) {
      const prevSeason = season - 1;
      const prevCount = tvDetails?.seasons?.find((item) => item.season_number === prevSeason)?.episode_count || 1;
      setSeason(prevSeason);
      setEpisode(Math.max(1, prevCount));
    }
  };

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 min-h-0 w-full overflow-y-auto [overflow-anchor:none] bg-slate-50 dark:bg-[#08090b] text-slate-900 dark:text-white font-sans pb-16"
    >
      {!isPlayerOpen && (
        <>
          {/* Header Navigation & Search */}
          <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#08090b]/95 backdrop-blur-md border-b border-slate-200 dark:border-white/10 px-3 sm:px-8 py-3 sm:py-4 shadow-sm">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
              <nav aria-label="Movie categories" className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full w-full sm:w-auto scrollbar-none">
                {tabs.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setActiveTab(id); setQuery(''); setSelectedGenreId(null); }}
                    className={`px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                      activeTab === id
                        ? 'bg-[var(--brand-blue)] text-white shadow-md'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-white/75 dark:hover:text-white dark:hover:bg-white/10'
                    }`}
                  >
                    <Icon className="inline w-4 h-4 mr-1.5 sm:mr-2" />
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

            {/* Genre Filter Chips */}
            {!query && (
              <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto pt-3 pb-1 scrollbar-none">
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
          </header>

          <main className="w-full [overflow-anchor:none]">
            {/* Featured Hero Banner (with reserved height while loading to prevent downward scroll jumps) */}
            {!query && activeTab === 'all' && selectedGenreId === null && isLoading && (
              <div className="relative w-full h-[340px] sm:h-[480px] md:h-[560px] bg-slate-200/70 dark:bg-[#0d0f14] flex items-center justify-center">
                <div className="flex items-center gap-2.5 text-sm text-slate-500 dark:text-white/50">
                  <div className="w-4 h-4 border-2 border-[var(--brand-blue)] border-t-transparent rounded-full animate-spin" />
                  <span>Loading featured title...</span>
                </div>
              </div>
            )}
            {!query && featuredHeroMovie && !isLoading && selectedGenreId === null && (
              <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className="relative w-full h-[340px] sm:h-[480px] md:h-[560px] overflow-hidden">
                <img src={getBackdropUrl(featuredHeroMovie.backdrop_path)} alt={featuredHeroMovie.title || featuredHeroMovie.name || 'Featured'} className="absolute inset-0 w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#08090b] via-black/75 to-black/25" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#08090b] via-transparent to-black/25" />
                <div className="relative z-10 flex h-full items-end max-w-7xl mx-auto px-4 sm:px-10 pb-6 sm:pb-14">
                  <div className="max-w-3xl">
                    <h1 className="text-2xl sm:text-5xl lg:text-6xl font-extrabold tracking-[-0.03em] leading-[1.02] max-w-2xl text-white">
                      {featuredHeroMovie.title || featuredHeroMovie.name}
                    </h1>
                    <div className="mt-2.5 sm:mt-4 flex flex-wrap items-center gap-3 text-xs sm:text-sm text-white/80">
                      {featuredHeroMovie.vote_average !== undefined && featuredHeroMovie.vote_average > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-400 tabular-nums font-semibold">
                          <Star className="w-4 h-4 fill-current" />
                          {featuredHeroMovie.vote_average.toFixed(1)}
                        </span>
                      )}
                      {featuredHeroMovie.content_rating && (
                        <span className="bg-white/15 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-0.5 rounded border border-white/30">
                          {featuredHeroMovie.content_rating}
                        </span>
                      )}
                      {(featuredHeroMovie.release_date || featuredHeroMovie.first_air_date) && (
                        <span className="tabular-nums">
                          {(featuredHeroMovie.release_date || featuredHeroMovie.first_air_date || '').slice(0, 4)}
                        </span>
                      )}
                      <span className="text-white/40">•</span>
                      <span>{featuredHeroMovie.media_type === 'tv' || featuredHeroMovie.first_air_date ? 'TV Series' : 'Movie'}</span>
                    </div>
                    {featuredHeroMovie.overview && (
                      <p className="mt-2.5 sm:mt-4 max-w-xl text-xs sm:text-base text-white/75 leading-relaxed line-clamp-2 sm:line-clamp-3">
                        {featuredHeroMovie.overview}
                      </p>
                    )}
                    <div className="mt-4 sm:mt-6 flex flex-wrap gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => void selectMedia(featuredHeroMovie)}
                        className="press inline-flex items-center gap-2 rounded-xl bg-[var(--brand-blue)] px-5 sm:px-7 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--brand-blue-hover)] cursor-pointer shadow-lg"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        Play now
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMedia(featuredHeroMovie)}
                        className="press inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 cursor-pointer backdrop-blur-sm"
                      >
                        <Info className="w-4 h-4" />
                        More info
                      </button>
                    </div>
                  </div>
                </div>
              </motion.section>
            )}

            {/* Continue Watching Shelf */}
            {!query && continueWatchingList.length > 0 && selectedGenreId === null && (
              <section className="max-w-7xl mx-auto px-3 sm:px-8 pt-6 sm:pt-8">
                <div className="flex items-center justify-between mb-3.5">
                  <h2 className="text-base sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Clock className="w-5 h-5 text-[var(--brand-blue)]" />
                    Continue Watching
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-white/50 tabular-nums">
                    {continueWatchingList.length} in progress
                  </span>
                </div>

                <div className="flex items-stretch gap-3 sm:gap-4 overflow-x-auto pb-3 scrollbar-thin">
                  {continueWatchingList.map((item) => (
                    <div
                      key={item.id}
                      className="group relative flex-none w-56 sm:w-72 bg-white dark:bg-[#141519] rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/40 transition-all duration-200 shadow-sm"
                    >
                      <button
                        type="button"
                        onClick={() => void resumeContinueWatching(item)}
                        className="w-full text-left cursor-pointer focus:outline-none"
                      >
                        <div className="relative aspect-video bg-slate-200 dark:bg-slate-900 overflow-hidden">
                          <img
                            src={getBackdropUrl(item.backdropPath || item.posterPath)}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                          <div className="absolute top-2 left-2 flex items-center gap-1.5">
                            <span className="bg-black/80 text-white text-[9px] font-bold px-2 py-0.5 rounded">
                              {item.mediaType === 'tv' ? 'TV' : 'MOVIE'}
                            </span>
                            {item.mediaType === 'tv' && item.season && item.episode && (
                              <span className="bg-[var(--brand-blue)] text-white text-[9px] font-bold px-2 py-0.5 rounded">
                                S{item.season} E{item.episode}
                              </span>
                            )}
                          </div>

                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <div className="w-11 h-11 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center shadow-lg">
                              <Play className="w-5 h-5 fill-current translate-x-0.5" />
                            </div>
                          </div>

                          <div className="absolute bottom-2 right-2 bg-black/85 text-white/90 text-[10px] font-mono px-2 py-0.5 rounded backdrop-blur-sm tabular-nums">
                            {formatRemainingTime(item.currentTime, item.duration)}
                          </div>

                          <div className="absolute bottom-0 inset-x-0 h-1.5 bg-black/50">
                            <div
                              className="h-full bg-[var(--brand-blue)] transition-all duration-300"
                              style={{ width: `${Math.min(100, Math.max(0, item.progress))}%` }}
                            />
                          </div>
                        </div>

                        <div className="p-2.5 sm:p-3">
                          <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </h3>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-white/50 mt-1 font-mono tabular-nums">
                            <span>{formatDurationTime(item.currentTime)}</span>
                            <span>{formatDurationTime(item.duration)}</span>
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          watchHistoryService.remove(item.id);
                        }}
                        aria-label="Remove from continue watching"
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer opacity-0 group-hover:opacity-100 shadow"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Catalog Grid */}
            <section className="max-w-7xl mx-auto px-3 sm:px-8 space-y-4 py-5 sm:py-8">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Flame className="w-5 h-5 text-[var(--brand-blue)]" />
                  {query
                    ? `Search Results for “${query}”`
                    : selectedGenreId !== null
                    ? `${GENRES.find((g) => g.id === selectedGenreId)?.name || 'Genre'} Titles`
                    : activeTab === 'all'
                    ? 'Trending Now'
                    : activeTab === 'movies'
                    ? 'Popular Movies'
                    : activeTab === 'tv'
                    ? 'Popular TV Shows'
                    : 'Top Rated Classics'}
                </h2>
                <span className="text-xs text-slate-500 dark:text-white/50 tabular-nums">{items.length} titles</span>
              </div>

              {query && aiSearchInfo && !searchLoading && (
                <div className="rounded-xl border border-[var(--brand-blue)]/25 bg-[var(--brand-blue)]/10 px-4 py-3 text-xs sm:text-sm text-slate-800 dark:text-white/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start sm:items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-[var(--brand-blue)] shrink-0 mt-0.5 sm:mt-0" />
                    <span>{aiSearchInfo.summary}</span>
                  </div>
                  {aiSearchInfo.functionName && (
                    <span className="text-[11px] font-mono bg-black/10 dark:bg-white/10 px-2.5 py-1 rounded-md shrink-0 text-slate-700 dark:text-white/80">
                      {aiSearchInfo.functionName}({Object.entries(aiSearchInfo.args || {}).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ')})
                    </span>
                  )}
                </div>
              )}

              {items.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-5">
                  {items.map((item) => (
                    <button
                      key={`${item.id}-${item.media_type || (item.title ? 'movie' : 'tv')}`}
                      type="button"
                      onClick={() => setPreviewMedia(item)}
                      className="press group text-left bg-white dark:bg-[#141519] rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/40 hover:-translate-y-0.5 transition-[transform,border-color] duration-200 cursor-pointer shadow-sm"
                    >
                      <div className="relative aspect-[2/3] bg-slate-200 dark:bg-slate-900">
                        <img
                          src={getPosterUrl(item.poster_path)}
                          alt={item.title || item.name || 'Title poster'}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute top-2 left-2 flex items-center gap-1">
                          <span className="bg-black/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                            {item.media_type === 'tv' || item.first_air_date ? 'TV' : 'MOVIE'}
                          </span>
                          {item.content_rating && (
                            <span className="bg-black/80 backdrop-blur-sm text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded border border-white/30">
                              {item.content_rating}
                            </span>
                          )}
                        </div>
                        {item.vote_average !== undefined && item.vote_average > 0 && (
                          <span className="absolute top-2 right-2 bg-black/80 text-amber-400 text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 tabular-nums">
                            <Star className="w-3 h-3 fill-current" />
                            {item.vote_average.toFixed(1)}
                          </span>
                        )}
                        <span className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Info className="w-8 h-8 text-white" />
                        </span>
                      </div>
                      <div className="p-2.5 sm:p-3">
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.title || item.name}</h3>
                        <p className="text-[10px] text-slate-500 dark:text-white/50 mt-0.5 tabular-nums">
                          {item.release_date?.slice(0, 4) || item.first_air_date?.slice(0, 4) || ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {(isLoading || searchLoading) && items.length === 0 && (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-white/60">
                  <div className="w-6 h-6 border-2 border-[var(--brand-blue)] border-t-transparent rounded-full animate-spin" />
                  <span>{query ? `Searching for “${query}”...` : 'Loading titles...'}</span>
                </div>
              )}

              {items.length === 0 && !isLoading && !searchLoading && (
                <div className="text-center py-16 text-sm text-slate-500 dark:text-white/50">
                  Nothing found. Try a different title or browse another tab.
                </div>
              )}

              <div ref={observerTarget} className="pt-4 pb-8 w-full flex items-center justify-center">
                {isMoreLoading ? (
                  <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-white/60">
                    <div className="w-4 h-4 border-2 border-[var(--brand-blue)] border-t-transparent rounded-full animate-spin" />
                    <span>Loading more...</span>
                  </div>
                ) : hasMore && items.length > 0 && !isLoading && !searchLoading ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPagination((prev) =>
                        prev.key === filterKey ? { key: filterKey, page: prev.page + 1 } : { key: filterKey, page: 2 }
                      )
                    }
                    className="px-5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-white/80 transition-colors cursor-pointer"
                  >
                    Load more titles
                  </button>
                ) : null}
              </div>
            </section>
          </main>
        </>
      )}

      {/* Hulu / Disney+ Style Media Detail Preview Modal */}
      {previewMedia && (
        <MediaDetailModal
          media={previewMedia}
          onClose={() => setPreviewMedia(null)}
          onSelectMedia={(rec) => setPreviewMedia(rec)}
          onPlay={(s, e) => {
            const m = previewMedia;
            setPreviewMedia(null);
            void selectMedia(m, s, e);
          }}
        />
      )}

      {/* Custom Cinema Media Player Fullscreen Modal Portal */}
      {isPlayerOpen && selectedMedia && createPortal(
        <div className="fixed inset-0 z-[999999] bg-black h-[100dvh] w-[100dvw] overflow-hidden">
          <CustomMoviePlayer
            key={`${selectedMedia.id}-${isTV ? `s${season}e${episode}` : 'movie'}`}
            media={selectedMedia}
            isTV={isTV}
            season={season}
            episode={episode}
            totalSeasons={totalSeasons}
            episodeCount={episodeCount}
            seasons={validSeasons}
            onClose={() => setSelectedMedia(null)}
            onNextEpisode={handleNextEpisode}
            onPrevEpisode={handlePrevEpisode}
            onSelectSeasonEpisode={(s, e) => {
              setSeason(s);
              setEpisode(e);
            }}
          />
        </div>,
        document.body
      )}
    </div>
  );
};
