import React, { Suspense, lazy, useState, useEffect, useMemo, useDeferredValue, useCallback, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { AppSidebar, MobileMenu, type AppTab } from './components/AppSidebar';
import { motion, AnimatePresence } from 'motion/react';
import { CategoryFilter } from './components/CategoryFilter';
import { GameCard } from './components/GameCard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FrostHubLogo } from './components/FrostHubLogo';
import { FrostHubLoadingScreen } from './components/FrostHubLoadingScreen';
import { FrostedWelcomeOverlay } from './components/FrostedWelcomeOverlay';
import {
  clearLocalAccountSession,
  getStoredFrostedAccount,
  hasCompletedOnboarding,
  type FrostedAccountSession,
} from './services/frostedAuthService';
import { InAppNotificationToast } from './components/InAppNotificationToast';
import { VoiceAudioEngine } from './components/VoiceAudioEngine';
import { getAllGames, getUGSGames, getCKVGames, mergeUgsGames, deduplicateAcrossLibraries } from './services/gameService';
import { initEsrbRatingsCache, getCachedGameRating, requestEsrbRating, subscribeToGameRatings } from './services/gameRatingService';
import { tabTransition } from './utils/animations';
import { useCloak } from './hooks/useCloak';

import { useGlobalChat } from './hooks/useGlobalChat';
import { useDeviceAdaptation } from './hooks/useDeviceAdaptation';
import { useThemeConfig } from './hooks/useThemeConfig';
import { useFontConfig } from './hooks/useFontConfig';
import { AppCanvasBackground } from './components/AppCanvasBackground';
import {
  getEffectiveUserId,
  getStoredGameFavorites,
  subscribeToFavorites,
  toggleGameFavorite,
} from './services/favoritesService';
import { GameItem, GameCategory, GameLibrarySelection } from './types/game';
import { Search, ArrowRight, Gamepad2 } from 'lucide-react';

const GamePlayer = lazy(() => import('./components/GamePlayer').then((m) => ({ default: m.GamePlayer })));
const ChatView = lazy(() => import('./components/ChatView').then((m) => ({ default: m.ChatView })));
const AIAssistantView = lazy(() => import('./components/AIAssistantView').then((m) => ({ default: m.AIAssistantView })));
const MovieView = lazy(() => import('./components/MovieView').then((m) => ({ default: m.MovieView })));
const MusicView = lazy(() => import('./components/MusicView').then((m) => ({ default: m.MusicView })));
const LiveTVView = lazy(() => import('./components/LiveTVView').then((m) => ({ default: m.LiveTVView })));
const ThemeSelectorModal = lazy(() => import('./components/ThemeSelectorModal').then((m) => ({ default: m.ThemeSelectorModal })));
const PersistentVoiceDock = lazy(() => import('./components/PersistentVoiceDock').then((m) => ({ default: m.PersistentVoiceDock })));

const TabLoadingFallback: React.FC = () => (
  <div className="flex-1 flex items-center justify-center min-h-[240px]">
    <div className="w-7 h-7 rounded-full border-2 border-slate-300 dark:border-slate-700 border-t-[var(--brand-blue)] animate-spin" />
  </div>
);

const PAGE_SIZE = 72;

export default function App() {
  const [currentTab, setCurrentTab] = useState<AppTab>('games');
  const [hasOpenedMusic, setHasOpenedMusic] = useState(false);
  const [activeMusicTrack, setActiveMusicTrack] = useState<{ title: string; artist: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredQuery = useDeferredValue(searchQuery);

  const [selectedLibrary, setSelectedLibrary] = useState<GameLibrarySelection>('all');
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>('All');
  const [sortBy, setSortBy] = useState<'popular' | 'alpha-asc' | 'alpha-desc' | 'random'>('random');
  const [shuffleSeed, setShuffleSeed] = useState<number>(() => Math.floor(Math.random() * 1_000_000_000));
  const [favorites, setFavorites] = useState<number[]>(() => getStoredGameFavorites());
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [targetChatChannel, setTargetChatChannel] = useState<string | null>(null);
  const gamesScrollRef = useRef<HTMLElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  // Theme state: dark by default
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('frosthub_theme');
      return (saved === 'dark' || saved === 'light') ? saved : 'dark';
    } catch {
      return 'dark';
    }
  });

  const { config: themeConfig, updateConfig: updateThemeConfig, resetTheme } = useThemeConfig();
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('frosthub_theme', theme);
    } catch {}
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // Activate custom font & typography engine across app
  useFontConfig();

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleOpenThemeSelector = useCallback(() => {
    setHasOpenedThemeModal(true);
    setIsThemeModalOpen(true);
  }, []);

  const handleCloseThemeModal = useCallback(() => {
    setIsThemeModalOpen(false);
  }, []);

  // Tab cloaking system
  const cloak = useCloak();

  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Master Games State - Pre-populated with initial catalogue so UI renders instantly
  const [allGames, setAllGames] = useState<GameItem[]>(() => {
    try {
      return getAllGames();
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let cancelled = false;
    const scheduleIdle = (fn: () => void, timeoutMs: number) => {
      const win = typeof window !== 'undefined' ? (window as any) : null;
      if (win && typeof win.requestIdleCallback === 'function') {
        const id = win.requestIdleCallback(() => {
          if (!cancelled) fn();
        }, { timeout: timeoutMs });
        return () => win.cancelIdleCallback?.(id);
      }
      const id = globalThis.setTimeout(() => {
        if (!cancelled) fn();
      }, timeoutMs);
      return () => globalThis.clearTimeout(id);
    };

    const cancelSw = scheduleIdle(() => {
      import('./services/ytBotguardService')
        .then(({ warmYouTubeBotguard }) => {
          warmYouTubeBotguard();
        })
        .catch(() => {});
      import('./services/scramjetProxyService')
        .then(({ registerScramjetServiceWorker, warmScramjet }) => {
          registerScramjetServiceWorker().catch(() => {});
          warmScramjet();
        })
        .catch((error) => {
          console.warn('[Scramjet] Background pre-warm failed:', error);
        });
    }, 600);

    const cancelCatalog = scheduleIdle(() => {
      Promise.allSettled([getUGSGames(), getCKVGames()])
        .then(([ugsResult, ckvResult]) => {
          if (cancelled) return;
          setAllGames((prev) => {
            let current = prev;
            if (ugsResult.status === 'fulfilled' && Array.isArray(ugsResult.value)) {
              current = mergeUgsGames(current, ugsResult.value, 'ugs');
            }
            if (ckvResult.status === 'fulfilled' && Array.isArray(ckvResult.value)) {
              current = mergeUgsGames(current, ckvResult.value, 'ckv');
            }
            return current;
          });
        })
        .catch((err) => {
          console.warn('Game dynamic update warning:', err);
        });
    }, 1500);

    return () => {
      cancelled = true;
      cancelSw();
      cancelCatalog();
    };
  }, []);

  // Load real ESRB ratings cache after initial render settles
  const [esrbVersion, setEsrbVersion] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void initEsrbRatingsCache();
    }, 350);
    const unsub = subscribeToGameRatings(() => {
      setEsrbVersion((v) => v + 1);
    });
    return () => {
      window.clearTimeout(timer);
      unsub();
    };
  }, []);

  // (ESRB backfill effect is below the libraryBuckets declaration.)


  // Deferred background prefetch for Live TV EPG so Home and Games render with top priority
  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch('/api/epg/now-next')
        .then((r) => r.json())
        .then((data) => {
          if (data?.programs && typeof data.programs === 'object' && Object.keys(data.programs).length > 0) {
            try {
              localStorage.setItem('frosthub_epg_cache', JSON.stringify(data.programs));
            } catch {}
          }
        })
        .catch(() => {});
    }, 4000);

    return () => window.clearTimeout(timer);
  }, []);

  const [hasOpenedThemeModal, setHasOpenedThemeModal] = useState(false);
  const [frostedAccount, setFrostedAccount] = useState<FrostedAccountSession | null>(() => getStoredFrostedAccount());
  const [showWelcomeOnboarding, setShowWelcomeOnboarding] = useState<boolean>(() => !hasCompletedOnboarding());


  useEffect(() => {
    const onAccountUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail && 'session' in detail) {
        setFrostedAccount(detail.session ?? null);
      } else {
        setFrostedAccount(getStoredFrostedAccount());
      }
    };
    window.addEventListener('frosthub:account_updated', onAccountUpdated);
    return () => window.removeEventListener('frosthub:account_updated', onAccountUpdated);
  }, []);

  // Login screen deleted — the sidebar button reopens the welcome overlay.
  const handleOpenAuthModal = useCallback((_mode: 'login' | 'signup' = 'login') => {
    setShowWelcomeOnboarding(true);
  }, []);

  const handleFrostedSignOut = useCallback(() => {
    clearLocalAccountSession();
    setFrostedAccount(null);
    // Straight back to the welcome/account screen after signing out.
    setShowWelcomeOnboarding(true);
  }, []);

  const [activeGame, setActiveGame] = useState<GameItem | null>(null);
  const [activeMedia, setActiveMedia] = useState<{ title: string; mediaType: 'movie' | 'tv'; season?: number; episode?: number } | null>(null);

  useEffect(() => {
    if (currentTab === 'music') setHasOpenedMusic(true);
  }, [currentTab]);

  // Global Chat and Notifications
  const globalChat = useGlobalChat({ 
    isChatTabActive: currentTab === 'chat'
  });

  useEffect(() => {
    if (currentTab === 'chat' && globalChat.activeNotification) {
      // Only dismiss if the user is actually looking at the channel the notification came from
      if (globalChat.activeChannel === globalChat.activeNotification.channel_id) {
        globalChat.dismissNotification();
      }
    }
  }, [currentTab, globalChat.activeChannel, globalChat.activeNotification, globalChat.dismissNotification]);

  // Multi-Device Adaptation System (Mobile, Tablet, Desktop)
  const deviceInfo = useDeviceAdaptation();

  // Sync game favorites reliably across LocalStorage, backend API, and Firestore
  useEffect(() => {
    const userId = getEffectiveUserId();
    const unsub = subscribeToFavorites(userId, ({ gameIds }) => {
      setFavorites(gameIds);
    });
    return () => unsub();
  }, [globalChat.currentUser?.id]);

  const handleToggleFavorite = useCallback((id: number) => {
    const updated = toggleGameFavorite(id);
    setFavorites(updated);
  }, []);

  const handlePlayGame = useCallback((game: GameItem) => {
    setActiveGame(game);
  }, []);

  const handleCloseGame = useCallback(() => {
    setActiveGame(null);
  }, []);

  // Keep user activity tracker synchronized with current tab, active game, active media, search, and voice state
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const inVoice = Boolean(globalChat.isInVideo || globalChat.activeChannel === 'video-general');
        const activeChName = globalChat.activeChannel || 'text-general';

        let activityLabel = 'Browsing Frosted';

        if (activeGame) {
          activityLabel = `Playing ${activeGame.name} (${activeGame.category || 'Game'})`;
        } else if (activeMedia) {
          const isTV = activeMedia.mediaType === 'tv';
          activityLabel = isTV && activeMedia.season && activeMedia.episode
            ? `Watching ${activeMedia.title} (Season ${activeMedia.season}, Episode ${activeMedia.episode})`
            : `Watching Movie: ${activeMedia.title}`;
        } else if (currentTab === 'chat') {
          activityLabel = inVoice ? 'In General Voice Channel' : `Chatting in #${activeChName}`;
        } else if (currentTab === 'ai') {
          activityLabel = 'Chatting with Frosted AI Assistant';
        } else if (currentTab === 'movies') {
          activityLabel = 'Browsing Movies & Shows Library';
        } else if (currentTab === 'music') {
          activityLabel = activeMusicTrack
            ? `Listening to ${activeMusicTrack.title} by ${activeMusicTrack.artist}`
            : 'Browsing Music Library';
        } else if (currentTab === 'tv') {
          activityLabel = 'Watching Live TV Channels';
        } else if (currentTab === 'games') {
          if (searchQuery.trim()) {
            activityLabel = `Searching games for "${searchQuery.trim()}"`;
          } else if (showFavoritesOnly) {
            activityLabel = 'Browsing Favorite Games';
          } else if (selectedCategory !== 'All') {
            activityLabel = `Browsing ${selectedCategory} Games`;
          } else {
            activityLabel = `Browsing all ${allGames.length} games`;
          }
        }

        globalChat.updateUser({
          activity: activityLabel,
          current_channel: inVoice ? 'video-general' : (activeChName === 'video-general' || activeChName === 'voice-general' ? activeChName : 'text-general'),
        });
      } catch {}
    }, 800);

    return () => window.clearTimeout(timer);
  }, [currentTab, activeGame, activeMedia, activeMusicTrack, searchQuery, selectedCategory, showFavoritesOnly, allGames.length, globalChat.isInVideo, globalChat.activeChannel]);

  const libraryBuckets = useMemo(() => {
    const gnMath = allGames.filter((g) => g.library === 'gn-math');
    const ugs = allGames.filter((g) => g.library === 'ugs');
    const ckv = allGames.filter((g) => g.library === 'ckv');
    const all = deduplicateAcrossLibraries(allGames);
    return { 'gn-math': gnMath, ugs, ckv, all };
  }, [allGames]);

  const libraryGames = libraryBuckets[selectedLibrary];

  // Backfill REAL ESRB ratings for every game that doesn't have one yet.
  // requestEsrbRating dedupes against cache/unrated/inflight; lookups run
  // in batches through /api/esrb/ratings and persist to the v3 cache.
  // Games ESRB has never rated stay badge-less (accurate, not invented).
  const esrbBackfillDoneRef = useRef(false);
  useEffect(() => {
    if (esrbBackfillDoneRef.current) return;
    const all = libraryBuckets.all;
    if (!all || all.length === 0) return;
    esrbBackfillDoneRef.current = true;
    void initEsrbRatingsCache().then(() => {
      for (const g of all) {
        if (g?.name && !getCachedGameRating(g.name)) requestEsrbRating(g.name);
      }
    });
  }, [libraryBuckets]);

  // Stable Fisher-Yates random order per session / reshuffle so games appear randomized without flickering on filter/favorite changes
  const randomRankMap = useMemo(() => {
    const ids = allGames.map((g) => g.id);
    // Mulberry32 PRNG seeded with shuffleSeed
    let seed = (shuffleSeed ^ ids.length) >>> 0 || 1;
    const nextRand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      const tmp = ids[i];
      ids[i] = ids[j];
      ids[j] = tmp;
    }
    const map = new Map<number, number>();
    for (let i = 0; i < ids.length; i++) {
      map.set(ids[i], i);
    }
    return map;
  }, [allGames, shuffleSeed]);

  const handleGoHome = useCallback(() => {
    setSelectedCategory('All');
    setSearchQuery('');
    setShowFavoritesOnly(false);
    setCurrentTab('games');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleRandomGame = useCallback(() => {
    const pool = libraryGames.length > 0 ? libraryGames : allGames;
    const game = pool[Math.floor(Math.random() * pool.length)];
    if (game) handlePlayGame(game);
  }, [libraryGames, allGames, handlePlayGame]);

  const handleSelectLibrary = useCallback((lib: GameLibrarySelection) => {
    setSelectedLibrary(lib);
    setSelectedCategory('All');
    setShowFavoritesOnly(false);
    setCurrentTab('games');
  }, []);

  const handleSelectCategory = useCallback((cat: GameCategory) => {
    setSelectedCategory(cat);
    setCurrentTab('games');
    if (cat === 'Favorites') {
      setShowFavoritesOnly(true);
    } else {
      setShowFavoritesOnly(false);
    }
  }, []);

  const handleSortChange = useCallback((sort: 'popular' | 'alpha-asc' | 'alpha-desc' | 'random') => {
    setSortBy(sort);
    if (sort === 'random') {
      setShuffleSeed((s) => (s + 1) | 0);
    }
  }, []);

  const handleReshuffle = useCallback(() => {
    setShuffleSeed((s) => (s + 1) | 0);
  }, []);

  const handleToggleFavoritesOnly = useCallback(() => {
    setShowFavoritesOnly((prev) => {
      const next = !prev;
      setCurrentTab('games');
      if (next) {
        setSelectedCategory('Favorites');
      } else {
        setSelectedCategory('All');
      }
      return next;
    });
  }, []);

  const filteredGames = useMemo(() => {
    const queryTokens = deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const compactQuery = deferredQuery.toLowerCase().replace(/[^a-z0-9]/g, '');

    const getSearchable = (game: GameItem) => {
      const realRating = game.rating || getCachedGameRating(game.name);
      return [
        game.name,
        game.category,
        game.author,
        realRating?.code,
        realRating?.label,
        realRating?.descriptors,
        ...(realRating?.specialTags || []),
        ...(game.special || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    };

    const applyQuery = (list: GameItem[], allowPartialFallback = false) => {
      if (queryTokens.length === 0) return list;
      const strict = list.filter((game) => {
        const searchableText = getSearchable(game);
        if (queryTokens.every((token) => searchableText.includes(token))) {
          return true;
        }
        if (compactQuery.length >= 2) {
          const compactSearchable = searchableText.replace(/[^a-z0-9]/g, '');
          if (compactSearchable.includes(compactQuery)) {
            return true;
          }
        }
        return false;
      });
      if (strict.length > 0 || !allowPartialFallback || queryTokens.length <= 1) {
        return strict;
      }
      // Partial token fallback ranked by matched token count
      const partialScored: Array<{ game: GameItem; hits: number }> = [];
      for (const game of list) {
        const searchableText = getSearchable(game);
        let hits = 0;
        for (const t of queryTokens) {
          if (t.length >= 2 && searchableText.includes(t)) hits++;
        }
        if (hits > 0) partialScored.push({ game, hits });
      }
      partialScored.sort((a, b) => b.hits - a.hits);
      return partialScored.map((item) => item.game);
    };

    let result = [...libraryGames];

    if (showFavoritesOnly) {
      result = result.filter((g) => favorites.includes(g.id));
    } else if (selectedCategory === 'Featured') {
      result = result.filter((g) => g.featured);
    } else if (selectedCategory !== 'All') {
      result = result.filter((g) => g.category === selectedCategory);
    }

    if (queryTokens.length > 0) {
      const categoryMatched = applyQuery(result);
      if (categoryMatched.length > 0) {
        result = categoryMatched;
      } else {
        const libMatched = applyQuery(libraryGames);
        if (libMatched.length > 0) {
          result = libMatched;
        } else {
          // Cross-library & partial-token fallback so searches aren't artificially restricted
          const allStrict = applyQuery(libraryBuckets.all, false);
          result = allStrict.length > 0 ? allStrict : applyQuery(libraryBuckets.all, true);
        }
      }
    }

    // Sorting
    if (sortBy === 'alpha-asc') {
      result.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'alpha-desc') {
      result.sort((a, b) => b.name.localeCompare(a.name));
    } else if (sortBy === 'random') {
      result.sort((a, b) => (randomRankMap.get(a.id) ?? 0) - (randomRankMap.get(b.id) ?? 0));
    }

    return result;
  }, [libraryGames, libraryBuckets.all, selectedCategory, deferredQuery, favorites, showFavoritesOnly, sortBy, esrbVersion, randomRankMap]);

  const categoryCounts = useMemo(() => {
    const libraryFavCount = libraryGames.filter((g) => favorites.includes(g.id)).length;
    const counts: Record<GameCategory, number> = {
      'All': libraryGames.length,
      'Featured': 0,
      'Action & Shooters': 0,
      'Driving & Racing': 0,
      'Skill & Platformer': 0,
      'Retro & Arcade': 0,
      'Horror & Mystery': 0,
      'Sports & Physics': 0,
      'Puzzle & Casual': 0,
      'Emulators & Ports': 0,
      'Favorites': libraryFavCount,
    };
    for (const g of libraryGames) {
      if (g.featured) counts['Featured']++;
      if (g.category && counts[g.category] !== undefined && g.category !== 'All' && g.category !== 'Featured' && g.category !== 'Favorites') {
        counts[g.category]++;
      }
    }
    return counts;
  }, [libraryGames, favorites]);

  const visibleGames = useMemo(() => filteredGames.slice(0, visibleCount), [filteredGames, visibleCount]);
  const hasMore = visibleCount < filteredGames.length;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredQuery, selectedLibrary, selectedCategory, showFavoritesOnly]);

  // Smooth infinite scroll: automatically load more games as the user scrolls
  useEffect(() => {
    if (currentTab !== 'games' || !hasMore) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(filteredGames.length, prev + 96));
        }
      },
      {
        root: gamesScrollRef.current,
        rootMargin: '500px 0px',
        threshold: 0.01,
      }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [currentTab, hasMore, filteredGames.length]);

  // Sync scrolling and overflow based on active tab or game
  useEffect(() => {
    if (currentTab === 'chat' || activeGame) {
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
  }, [currentTab, activeGame]);

  const navProps = {
    currentTab,
    onTabChange: setCurrentTab,
    onGoHome: handleGoHome,
    onlineCount: globalChat.users.length,
    showFavoritesOnly,
    onToggleFavoritesOnly: handleToggleFavoritesOnly,
    onRandomGame: handleRandomGame,
    theme,
    onToggleTheme: toggleTheme,
    onOpenThemeSelector: handleOpenThemeSelector,
    frostedAccount,
    onOpenAuthModal: handleOpenAuthModal,
    onFrostedSignOut: handleFrostedSignOut,
  };

  return (
    <>
      <FrostHubLoadingScreen />
      <FrostedWelcomeOverlay
        visible={showWelcomeOnboarding}
        onComplete={(session) => {
          if (session) setFrostedAccount(session);
          setShowWelcomeOnboarding(false);
        }}
      />
      <AppCanvasBackground themeConfig={themeConfig} isDark={theme === 'dark'} />
      <div 
        className={`relative z-10 text-slate-900 dark:text-slate-100 flex font-sans selection:bg-[var(--brand-blue)] selection:text-white dark:border-slate-900 transition-colors overflow-hidden ${
          themeConfig.bgMode !== 'solid' || (themeConfig.bgSolidColor !== '#090d16' && themeConfig.bgSolidColor !== '#0a1128')
            ? 'bg-white/90 dark:bg-transparent'
            : 'bg-[#f8fafc] dark:bg-slate-950'
        } h-[100dvh] max-h-[100dvh] pb-[env(safe-area-inset-bottom)]`}
        style={
          theme === 'dark' && themeConfig.bgMode === 'solid'
            ? {
                backgroundColor:
                  themeConfig.bgSolidColor === '#0a1128' || themeConfig.bgSolidColor === '#090d16'
                    ? 'var(--brand-navy-bg)'
                    : themeConfig.bgSolidColor,
              }
            : undefined
        }
      >
        
        <AppSidebar {...navProps} />

        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        <Navbar
          currentTab={currentTab}
          onTabChange={setCurrentTab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedLibrary={selectedLibrary}
          onSelectLibrary={handleSelectLibrary}
          onGoHome={handleGoHome}
          onOpenMenu={() => setIsMenuOpen(true)}
        />

      {/* Main Content Scrollable Area with Smooth Transitions */}
      <AnimatePresence mode="wait" initial={false}>
        {currentTab === 'chat' ? (
          <motion.div
            key="chat-tab-view"
            variants={tabTransition}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 flex flex-col min-h-0 h-full w-full"
          >
            <Suspense fallback={<TabLoadingFallback />}>
              <ChatView globalChat={globalChat} initialChannel={targetChatChannel} />
            </Suspense>
          </motion.div>
        ) : currentTab === 'ai' ? (
          <motion.div
            key="ai-tab-view"
            variants={tabTransition}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 flex flex-col min-h-0 h-full w-full overflow-hidden"
          >
            <Suspense fallback={<TabLoadingFallback />}>
              <AIAssistantView />
            </Suspense>
          </motion.div>
        ) : currentTab === 'movies' ? (
          <motion.div
            key="movies-tab-view"
            variants={tabTransition}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 flex flex-col min-h-0 w-full overflow-hidden"
          >
            <Suspense fallback={<TabLoadingFallback />}>
              <MovieView onActiveMediaChange={setActiveMedia} />
            </Suspense>
          </motion.div>
        ) : currentTab === 'tv' ? (
          <motion.div
            key="tv-tab-view"
            variants={tabTransition}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 flex flex-col min-h-0 h-full w-full"
          >
            <Suspense fallback={<TabLoadingFallback />}>
              <LiveTVView />
            </Suspense>
          </motion.div>

        ) : currentTab === 'music' ? (
          <motion.div
            key="music-tab-view"
            variants={tabTransition}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 flex flex-col min-h-0 h-full w-full overflow-hidden"
          >
            <Suspense fallback={<TabLoadingFallback />}>
              <MusicView
                isActive={currentTab === 'music'}
                onReturnToMusic={() => setCurrentTab('music')}
                onActiveTrackChange={setActiveMusicTrack}
              />
            </Suspense>
          </motion.div>
        ) : currentTab === 'games' ? (
          <motion.main
            key="games-tab-view"
            ref={gamesScrollRef as any}
            variants={tabTransition}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 w-full overflow-y-auto"
          >
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-24 lg:pb-16 sm:pt-6">
            {/* Categories & Sorting */}
            <div className="mb-4 sm:mb-6">
              <CategoryFilter
                selectedCategory={selectedCategory}
                onSelectCategory={handleSelectCategory}
                sortBy={sortBy}
                onSortChange={handleSortChange}
                onReshuffle={handleReshuffle}
                categoryCounts={categoryCounts}
              />
            </div>

            {/* Search status */}
            {searchQuery && (
              <div className="mb-4 sm:mb-8 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 px-4 sm:px-6 py-2.5 sm:py-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm">
                <div className="flex items-center gap-2.5 sm:gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium">
                  <Search className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--brand-blue)] dark:text-[var(--brand-accent-tint)] shrink-0" />
                  <span>
                    <strong className="text-slate-900 dark:text-white">{filteredGames.length}</strong> {filteredGames.length === 1 ? 'result' : 'results'} for &ldquo;{searchQuery}&rdquo;
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      const targetUrl = `https://duckduckgo.com/?q=${encodeURIComponent(searchQuery.trim())}&kp=-2`;
                      handlePlayGame({
                        id: 990001,
                        name: `DuckDuckGo: ${searchQuery.trim()}`,
                        cover: '/assets/duckduckgo.svg',
                        url: targetUrl,
                        author: 'DuckDuckGo',
                        special: ['search'],
                        source: 'scramjet',
                        library: 'gn-math',
                        category: 'Featured',
                        resolvedCover: '/assets/duckduckgo.svg',
                        fallbackCover: '/assets/duckduckgo.png',
                        localCover: '/assets/duckduckgo.svg',
                        resolvedUrl: targetUrl,
                      });
                    }}
                    className="text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    Search DuckDuckGo
                  </button>
                  <button
                    onClick={() => {
                      const targetUrl = `https://www.google.com/search?q=${encodeURIComponent(searchQuery.trim())}&safe=off`;
                      handlePlayGame({
                        id: 990002,
                        name: `Google: ${searchQuery.trim()}`,
                        cover: '/assets/google-logo.svg',
                        url: targetUrl,
                        author: 'Google',
                        special: ['search'],
                        source: 'scramjet',
                        library: 'gn-math',
                        category: 'Featured',
                        resolvedCover: '/assets/google-logo.svg',
                        fallbackCover: '/assets/google-logo.svg',
                        localCover: '/assets/google-logo.svg',
                        resolvedUrl: targetUrl,
                      });
                    }}
                    className="text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    Search Google
                  </button>
                  <button
                    onClick={() => setSearchQuery('')}
                    className="text-sm text-[var(--brand-blue)] dark:text-[var(--brand-accent-tint)] hover:opacity-80 font-semibold cursor-pointer px-3 py-1 rounded-full hover:bg-[var(--brand-blue)]/10 transition-colors shrink-0"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Empty State */}
            {filteredGames.length === 0 ? (
              <div className="py-24 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 p-12 max-w-lg mx-auto space-y-6 shadow-xl shadow-slate-200/20 dark:shadow-none">
                <div className="w-16 h-16 rounded-2xl bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] dark:text-[var(--brand-accent-tint)] flex items-center justify-center mx-auto">
                  <Gamepad2 className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                  {showFavoritesOnly ? 'Nothing saved yet' : 'No games found'}
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                  {showFavoritesOnly
                    ? 'Tap the heart on any game in this library to keep it here for quick access.'
                    : searchQuery ? `Nothing turned up for "${searchQuery}" in Frosted games. You can search the live web via Scramjet below or browse all games.` : 'Try another category or switch libraries.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {searchQuery && (
                    <>
                      <button
                        onClick={() => {
                          const targetUrl = `https://duckduckgo.com/?q=${encodeURIComponent(searchQuery.trim())}&kp=-2`;
                          handlePlayGame({
                            id: 990001,
                            name: `DuckDuckGo: ${searchQuery.trim()}`,
                            cover: '/assets/duckduckgo.svg',
                            url: targetUrl,
                            author: 'DuckDuckGo',
                            special: ['search'],
                            source: 'scramjet',
                            library: 'gn-math',
                            category: 'Featured',
                            resolvedCover: '/assets/duckduckgo.svg',
                            fallbackCover: '/assets/duckduckgo.png',
                            localCover: '/assets/duckduckgo.svg',
                            resolvedUrl: targetUrl,
                          });
                        }}
                        className="px-5 py-3 bg-[var(--brand-blue)] hover:opacity-90 active:scale-95 text-white text-sm font-semibold rounded-full shadow-md shadow-[var(--brand-blue-glow)] transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                      >
                        Search DuckDuckGo
                      </button>
                      <button
                        onClick={() => {
                          const targetUrl = `https://www.google.com/search?q=${encodeURIComponent(searchQuery.trim())}&safe=off`;
                          handlePlayGame({
                            id: 990002,
                            name: `Google: ${searchQuery.trim()}`,
                            cover: '/assets/google-logo.svg',
                            url: targetUrl,
                            author: 'Google',
                            special: ['search'],
                            source: 'scramjet',
                            library: 'gn-math',
                            category: 'Featured',
                            resolvedCover: '/assets/google-logo.svg',
                            fallbackCover: '/assets/google-logo.svg',
                            localCover: '/assets/google-logo.svg',
                            resolvedUrl: targetUrl,
                          });
                        }}
                        className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white text-sm font-semibold rounded-full transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                      >
                        Search Google
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setShowFavoritesOnly(false);
                    }}
                    className={`px-6 py-3 active:scale-95 text-sm font-semibold rounded-full transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                      searchQuery
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white'
                        : 'bg-[var(--brand-blue)] hover:opacity-90 text-white shadow-md shadow-[var(--brand-blue-glow)]'
                    }`}
                  >
                    Show all {libraryGames.length} games
                  </button>
                </div>
              </div>
            ) : (
              /* Game Grid - Animated Container */
              <div 
                className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 lg:gap-5"
              >
                {visibleGames.map((game, index) => (
                  <GameCard
                    key={game.id}
                    game={game}
                    index={index}
                    onPlay={handlePlayGame}
                    onToggleFavorite={handleToggleFavorite}
                    isFavorite={favorites.includes(game.id)}
                  />
                ))}
              </div>
            )}

            {/* Load More Pagination & Auto-Scroll Sentinel */}
            {hasMore && (
              <div ref={loadMoreSentinelRef} className="mt-12 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => Math.min(filteredGames.length, prev + 120))}
                  className="inline-flex items-center gap-3 px-6 py-3 bg-white hover:bg-slate-50 active:scale-95 text-slate-900 font-medium text-sm rounded-full border border-slate-200 hover:border-[var(--brand-blue)]/40 transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer shadow-sm dark:bg-[#181824] dark:hover:bg-[#202030] dark:text-white dark:border-[#2a2a3e]"
                >
                  <span>Show more</span>
                  <span className="text-xs bg-slate-100 dark:bg-[#090d16] px-2 py-0.5 rounded-full text-[var(--brand-blue)] font-semibold tabular-nums">
                    {visibleCount} / {filteredGames.length}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[var(--brand-blue)]" />
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleCount(filteredGames.length)}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--brand-blue)] hover:opacity-90 active:scale-95 text-white font-medium text-sm rounded-full transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer shadow-md shadow-[var(--brand-blue-glow)]"
                >
                  <span>Show all {filteredGames.length}</span>
                </button>
              </div>
            )}

            </div>

            {/* Footer */}
            <footer className="mt-16 border-t border-slate-200 bg-slate-50 dark:border-[#1f1f2e] dark:bg-[#0d0d12] py-8 transition-colors">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className="flex items-center gap-2 group cursor-pointer focus:outline-none"
                  >
                    <FrostHubLogo size="sm" />
                  </button>

                  <div className="text-slate-500 font-medium text-[11px]">
                    &copy; {new Date().getFullYear()} Frosted. All rights reserved.
                  </div>
                </div>
              </div>
            </footer>
          </motion.main>
        ) : null}
      </AnimatePresence>
        </div>

      {/* Game Player Modal */}
      {activeGame && (
        <ErrorBoundary key={activeGame.id} fallback={() => null} onError={handleCloseGame}>
          <Suspense fallback={<div className="fixed inset-0 z-[100] bg-[#05070c] flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-slate-700 border-t-[var(--brand-blue)] animate-spin" /></div>}>
            <GamePlayer
              game={activeGame}
              onClose={handleCloseGame}
              isFavorite={favorites.includes(activeGame.id)}
              onToggleFavorite={handleToggleFavorite}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* Global In-App Message Notification Toast - visible on every screen and over games */}
      <InAppNotificationToast
        notification={globalChat.activeNotification}
        onDismiss={globalChat.dismissNotification}
        onOpenChat={() => {
          if (globalChat.activeNotification?.channel_id) {
            setTargetChatChannel(globalChat.activeNotification.channel_id);
          }
          setCurrentTab('chat');
        }}
      />

      <MobileMenu isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} {...navProps} />

      {/* Global Voice Audio Engine - Stays mounted across all tabs */}
      <VoiceAudioEngine 
        remoteStreams={globalChat.remoteStreams}
        remoteScreenAudioStreams={globalChat.remoteScreenAudioStreams}
        isDeafened={globalChat.isDeafened}
      />

      {/* Persistent Voice Session Overlay - visible if in voice but NOT on chat tab */}
      {globalChat.isInVideo && currentTab !== 'chat' && (
        <Suspense fallback={null}>
          <PersistentVoiceDock
            globalChat={globalChat}
            onMaximizeToVoice={() => {
              setTargetChatChannel('video-general');
              setCurrentTab('chat');
            }}
          />
        </Suspense>
      )}

      {/* Theme & Style Selector Modal */}
      {(hasOpenedThemeModal || isThemeModalOpen) && (
        <Suspense fallback={null}>
          <ThemeSelectorModal
            isOpen={isThemeModalOpen}
            onClose={handleCloseThemeModal}
            config={themeConfig}
            onUpdateConfig={updateThemeConfig}
            onResetTheme={resetTheme}
            theme={theme}
            onToggleTheme={toggleTheme}
            cloak={cloak}
          />
        </Suspense>
      )}

      </div>
    </>
  );
}
