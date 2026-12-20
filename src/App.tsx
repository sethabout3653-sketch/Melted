import React, { useState, useEffect, useMemo, useDeferredValue, useCallback, useRef } from 'react';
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
  updateFrostedAccountPreferences,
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

import { GamePlayer } from './components/GamePlayer';
import { ChatView } from './components/ChatView';
import { MovieView } from './components/MovieView';
import { MusicView } from './components/MusicView';
import { LiveTVView } from './components/LiveTVView';
import { AssistantView } from './components/AssistantView';
import { ModPanelView } from './components/ModPanelView';
import { RankStudioView } from './components/RankStudioView';
import { ModerationOverlay } from './components/ModerationOverlay';
import { useModerationSystem } from './services/moderationClient';
import { ThemeSelectorModal } from './components/ThemeSelectorModal';
import { PersistentVoiceDock } from './components/PersistentVoiceDock';
import { StartupTabConfigModal } from './components/StartupTabConfigModal';
import { CustomCursor } from './components/CustomCursor';

const PAGE_SIZE = 72;

export default function App() {
  const [disabledTabs, setDisabledTabs] = useState<AppTab[]>(() => {
    try {
      const saved = localStorage.getItem('frosthub_disabled_tabs');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [currentTab, setCurrentTab] = useState<AppTab>(() => {
    try {
      const savedDefault = localStorage.getItem('frosthub_default_startup_tab') as AppTab;
      const savedDisabled = localStorage.getItem('frosthub_disabled_tabs');
      const disabled = savedDisabled ? JSON.parse(savedDisabled) : [];
      if (savedDefault && !disabled.includes(savedDefault)) {
        return savedDefault;
      }
    } catch {}
    return 'games';
  });

  const [isStartupConfigOpen, setIsStartupConfigOpen] = useState(() => {
    try {
      return !localStorage.getItem('frosthub_startup_configured');
    } catch {
      return true;
    }
  });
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
  const [bootComplete, setBootComplete] = useState(false);
  const [welcomeDelayFromBoot, setWelcomeDelayFromBoot] = useState<boolean>(() => !hasCompletedOnboarding());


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

  // Keep a signed-in account's theme preferences synced to Firestore (debounced) so other devices get them automatically
  const lastSyncedThemeKeyRef = useRef<string>('');
  useEffect(() => {
    if (showWelcomeOnboarding) {
      lastSyncedThemeKeyRef.current = JSON.stringify({ theme, themeConfig });
      return;
    }
    if (!frostedAccount || String(frostedAccount.uid || '').startsWith('guest_')) return;
    const nextKey = JSON.stringify({ theme, themeConfig });
    if (!lastSyncedThemeKeyRef.current) {
      lastSyncedThemeKeyRef.current = nextKey;
      return;
    }
    if (nextKey === lastSyncedThemeKeyRef.current) return;
    const timer = window.setTimeout(() => {
      lastSyncedThemeKeyRef.current = nextKey;
      void updateFrostedAccountPreferences({
        theme,
        themeConfig,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [theme, themeConfig, showWelcomeOnboarding, frostedAccount?.uid]);

  const handleOpenAuthModal = useCallback((_mode: 'login' | 'signup' = 'login') => {
    setWelcomeDelayFromBoot(false);
    setShowWelcomeOnboarding(true);
  }, []);

  const handleFrostedSignOut = useCallback(() => {
    clearLocalAccountSession();
    setFrostedAccount(null);
    // Straight back to the welcome/account screen after signing out.
    setWelcomeDelayFromBoot(false);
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

  // Live Admin & Moderator System (Announcements, Silent Notifications, Live Votes, Ranks, Kick/Ban/Mute)
  const moderation = useModerationSystem({
    frostedAccount,
    currentUserId: globalChat.currentUser.id,
    currentUsername: frostedAccount?.username || globalChat.currentUser.username,
    onForceRedirectTab: (tab) => {
      setActiveGame(null);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      setCurrentTab(tab);
    },
    onForceCloseMedia: () => {
      setActiveGame(null);
      setActiveMedia(null);
      if (globalChat.isInVideo) {
        globalChat.stopVoiceChannel();
      }
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    },
    onForceVoiceAction: (action) => {
      if (action === 'disconnect-voice') {
        if (globalChat.isInVideo) {
          globalChat.stopVoiceChannel();
        }
      } else if (action === 'force-mute') {
        globalChat.setIsMuted(true);
      }
    },
  });

  // Guard moderator/admin-only tabs so unauthorized users cannot stay on them
  useEffect(() => {
    if (currentTab === 'mod' && !moderation.isModerator && !moderation.isAdmin && !moderation.isHeadAdmin) {
      setCurrentTab('games');
    }
    if (currentTab === 'ranks' && !moderation.isAdmin && !moderation.isHeadAdmin) {
      setCurrentTab('games');
    }
  }, [currentTab, moderation.isModerator, moderation.isAdmin, moderation.isHeadAdmin]);

  const effectiveNavDisabledTabs = useMemo<AppTab[]>(
    () => Array.from(new Set<AppTab>([...disabledTabs, ...moderation.effectiveBlockedTabs])),
    [disabledTabs, moderation.effectiveBlockedTabs]
  );

  // If staff locks the tab a non-staff user is currently on, smoothly redirect them to the first open tab
  useEffect(() => {
    if (moderation.isModerator || moderation.isAdmin || moderation.isHeadAdmin) return;
    if (currentTab === 'mod' || currentTab === 'ranks') return;
    if (moderation.effectiveBlockedTabs.includes(currentTab)) {
      const candidates: Array<'games' | 'movies' | 'music' | 'tv' | 'chat' | 'assistant'> = [
        'games',
        'movies',
        'music',
        'tv',
        'chat',
        'assistant',
      ];
      const fallback =
        candidates.find((t) => !moderation.effectiveBlockedTabs.includes(t) && !disabledTabs.includes(t)) ||
        candidates.find((t) => !moderation.effectiveBlockedTabs.includes(t)) ||
        'games';
      setActiveGame(null);
      setActiveMedia(null);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      setCurrentTab(fallback);
      moderation.pushLocalNotice(
        'Tab temporarily filtered',
        moderation.modState.tabFilterNote ||
          `That tab is currently restricted${moderation.userRank === 'peasant' ? ' for your rank' : ' by staff'}.`,
        'warning'
      );
    }
  }, [
    currentTab,
    disabledTabs,
    moderation.effectiveBlockedTabs,
    moderation.isAdmin,
    moderation.isHeadAdmin,
    moderation.isModerator,
    moderation.modState.tabFilterNote,
    moderation.pushLocalNotice,
    moderation.userRank,
  ]);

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
          activityLabel = inVoice
            ? 'In General Voice'
            : activeChName.startsWith('dm-')
              ? 'In Private Chat'
              : 'In #general';
        } else if (currentTab === 'movies') {
          activityLabel = 'Browsing Movies & Shows Library';
        } else if (currentTab === 'music') {
          activityLabel = activeMusicTrack
            ? `Listening to ${activeMusicTrack.title} by ${activeMusicTrack.artist}`
            : 'Browsing Music Library';
        } else if (currentTab === 'tv') {
          activityLabel = 'Watching Live TV Channels';
        } else if (currentTab === 'assistant') {
          activityLabel = 'Using Frosted AI Assistant';
        } else if (currentTab === 'mod') {
          activityLabel = moderation.isHeadAdmin ? 'In Head Admin Mod Panel' : moderation.isAdmin ? 'In Admin Mod Panel' : 'In Mod Panel';
        } else if (currentTab === 'ranks') {
          activityLabel = 'Managing Ranks & Roles';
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
    if (currentTab === 'chat' || currentTab === 'assistant' || currentTab === 'mod' || currentTab === 'ranks' || activeGame) {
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
    onTabChange: (tab: AppTab) => {
      if (tab === 'mod' && !moderation.isModerator && !moderation.isAdmin && !moderation.isHeadAdmin) {
        return;
      }
      if (tab === 'ranks' && !moderation.isAdmin && !moderation.isHeadAdmin) {
        return;
      }
      if (moderation.effectiveBlockedTabs.includes(tab as any)) {
        moderation.pushLocalNotice(
          'Tab locked',
          moderation.modState.tabFilterNote || 'That tab is currently filtered by staff.',
          'warning'
        );
        return;
      }
      if (!disabledTabs.includes(tab)) {
        setCurrentTab(tab);
      }
    },
    onGoHome: handleGoHome,
    onlineCount: globalChat.users.length,
    showFavoritesOnly,
    onToggleFavoritesOnly: handleToggleFavoritesOnly,
    onRandomGame: handleRandomGame,
    theme,
    onToggleTheme: toggleTheme,
    onOpenThemeSelector: handleOpenThemeSelector,
    onOpenStartupConfig: () => setIsStartupConfigOpen(true),
    disabledTabs: effectiveNavDisabledTabs,
    lockedTabs: moderation.modState.lockedTabs || [],
    frostedAccount,
    onOpenAuthModal: handleOpenAuthModal,
    onFrostedSignOut: handleFrostedSignOut,
    isModerator: moderation.isModerator,
    isAdmin: moderation.isAdmin,
    isHeadAdmin: moderation.isHeadAdmin,
    userRank: moderation.userRank,
  };

  return (
    <>
      <StartupTabConfigModal
        isOpen={isStartupConfigOpen && !showWelcomeOnboarding}
        initialDefaultTab={currentTab}
        initialDisabledTabs={disabledTabs}
        onComplete={(newDefault, newDisabled) => {
          setDisabledTabs(newDisabled);
          try {
            localStorage.setItem('frosthub_startup_configured', 'true');
            localStorage.setItem('frosthub_default_startup_tab', newDefault);
            localStorage.setItem('frosthub_disabled_tabs', JSON.stringify(newDisabled));
          } catch {}
          if (newDisabled.includes(newDefault)) {
            newDefault = 'games';
          }
          setCurrentTab(newDefault);
          setIsStartupConfigOpen(false);
          if (frostedAccount && !String(frostedAccount.uid || '').startsWith('guest_')) {
            void updateFrostedAccountPreferences({
              defaultTab: newDefault,
              disabledTabs: newDisabled,
              setupCompleted: true,
            });
          }
        }}
      />
      <FrostHubLoadingScreen
        holdBlackOnComplete={showWelcomeOnboarding}
        onComplete={() => setBootComplete(true)}
      />
      <FrostedWelcomeOverlay
        visible={showWelcomeOnboarding}
        waitForBoot={!bootComplete && welcomeDelayFromBoot}
        delayBeforeWelcome={welcomeDelayFromBoot}
        theme={theme}
        onThemeChange={setTheme}
        themeConfig={themeConfig}
        onUpdateThemeConfig={updateThemeConfig}
        initialDefaultTab={currentTab}
        initialDisabledTabs={disabledTabs}
        onSaveTabs={(newDefault, newDisabled) => {
          setDisabledTabs(newDisabled);
          try {
            localStorage.setItem('frosthub_startup_configured', 'true');
            localStorage.setItem('frosthub_default_startup_tab', newDefault);
            localStorage.setItem('frosthub_disabled_tabs', JSON.stringify(newDisabled));
          } catch {}
          setCurrentTab(newDisabled.includes(newDefault) ? 'games' : newDefault);
          setIsStartupConfigOpen(false);
        }}
        onComplete={(session) => {
          if (session) setFrostedAccount(session);
          setShowWelcomeOnboarding(false);
        }}
      />
      <AppCanvasBackground themeConfig={themeConfig} isDark={theme === 'dark'} />
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className={`relative z-10 text-slate-900 dark:text-slate-100 flex font-sans selection:bg-[var(--brand-blue)] selection:text-white transition-colors overflow-hidden ${
          themeConfig.bgMode !== 'solid' || (themeConfig.bgSolidColor !== '#090d16' && themeConfig.bgSolidColor !== '#0a1128')
            ? 'bg-white/90 dark:bg-transparent'
            : 'bg-[#f8f9fa] dark:bg-[var(--brand-navy-bg)]'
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
          onTabChange={navProps.onTabChange}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedLibrary={selectedLibrary}
          onSelectLibrary={handleSelectLibrary}
          onGoHome={handleGoHome}
          onOpenMenu={() => setIsMenuOpen(true)}
          isModerator={moderation.isModerator}
          isAdmin={moderation.isAdmin}
          isHeadAdmin={moderation.isHeadAdmin}
          disabledTabs={effectiveNavDisabledTabs}
          lockedTabs={moderation.modState.lockedTabs || []}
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
            <ChatView globalChat={globalChat} initialChannel={targetChatChannel} />
          </motion.div>
        ) : currentTab === 'assistant' ? (
          <motion.div
            key="assistant-tab-view"
            variants={tabTransition}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 flex flex-col min-h-0 h-full w-full overflow-hidden"
          >
            <AssistantView onNavigateTab={(tab) => setCurrentTab(tab)} />
          </motion.div>
        ) : currentTab === 'mod' && (moderation.isModerator || moderation.isAdmin || moderation.isHeadAdmin) ? (
          <motion.div
            key="mod-tab-view"
            variants={tabTransition}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 flex flex-col min-h-0 h-full w-full overflow-hidden"
          >
            <ModPanelView
              isHeadAdmin={moderation.isHeadAdmin}
              isAdmin={moderation.isAdmin}
              currentUserId={globalChat.currentUser.id}
              currentUsername={frostedAccount?.username || globalChat.currentUser.username}
              userRank={moderation.userRank}
              privileges={moderation.privileges}
              modState={moderation.modState}
              onlineUsers={globalChat.users}
              onOpenRanksTab={() => setCurrentTab('ranks')}
              onRefresh={moderation.refreshModState}
              onSendAnnouncement={moderation.sendAnnouncement}
              onClearPinnedAnnouncement={moderation.clearPinnedAnnouncement}
              onStartVote={moderation.startVote}
              onEndVote={moderation.endVote}
              onKickUser={moderation.kickUser}
              onBanUser={moderation.banUser}
              onUnbanUser={moderation.unbanUser}
              onMuteUser={moderation.muteUser}
              onUnmuteUser={moderation.unmuteUser}
              onVoiceAction={moderation.voiceAction}
              onRedirectUsers={moderation.redirectUsers}
              onUpdateChatControls={moderation.updateChatControls}
              onUpdateTabFilters={moderation.updateTabFilters}
              onManageModerator={moderation.manageModerator}
              onUpdatePrivileges={moderation.updateModeratorPrivileges}
              onAdminAction={moderation.runAdminAction}
            />
          </motion.div>
        ) : currentTab === 'ranks' && (moderation.isAdmin || moderation.isHeadAdmin) ? (
          <motion.div
            key="ranks-tab-view"
            variants={tabTransition}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex-1 flex flex-col min-h-0 h-full w-full overflow-hidden"
          >
            <RankStudioView
              isHeadAdmin={moderation.isHeadAdmin}
              isAdmin={moderation.isAdmin}
              currentUserId={globalChat.currentUser.id}
              currentUsername={frostedAccount?.username || globalChat.currentUser.username}
              modState={moderation.modState}
              onlineUsers={globalChat.users}
              onRefresh={moderation.refreshModState}
              onSetUserRank={moderation.setUserRank}
            />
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
            <MovieView
              onActiveMediaChange={setActiveMedia}
              prerollsEnabled={moderation.modState.prerollsEnabled !== false}
            />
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
            <LiveTVView />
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
            <MusicView
              isActive={currentTab === 'music'}
              onReturnToMusic={() => setCurrentTab('music')}
              onActiveTrackChange={setActiveMusicTrack}
            />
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
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-24 lg:pb-16 pt-5 sm:pt-7">
            {/* Editorial Games Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Games
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {filteredGames.length.toLocaleString()} {filteredGames.length === 1 ? 'title' : 'titles'} ready to play right here
                </p>
              </div>
              {filteredGames.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const pick = filteredGames[Math.floor(Math.random() * filteredGames.length)];
                    if (pick) handlePlayGame(pick);
                  }}
                  className="press self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0"
                >
                  <Gamepad2 className="w-4 h-4" />
                  <span>Play something random</span>
                </button>
              )}
            </div>

            {/* Categories & Sorting */}
            <div className="mb-5 sm:mb-7">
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
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="mb-5 flex items-center justify-between gap-3 py-2 border-b border-slate-200/70 dark:border-white/[0.07]"
              >
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Search className="w-4 h-4 text-[var(--brand-blue)] shrink-0" />
                  <span>
                    <strong className="font-semibold text-slate-900 dark:text-white tabular-nums">{filteredGames.length}</strong>{' '}
                    {filteredGames.length === 1 ? 'game' : 'games'} matching &ldquo;{searchQuery}&rdquo;
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="press text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors shrink-0"
                >
                  Clear search
                </button>
              </motion.div>
            )}

            {/* Empty State */}
            {filteredGames.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="py-20 text-center max-w-md mx-auto space-y-4"
              >
                <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.06] text-slate-400 dark:text-slate-400 flex items-center justify-center mx-auto">
                  <Gamepad2 className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {showFavoritesOnly ? 'No saved games yet' : 'No matching games'}
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                    {showFavoritesOnly
                      ? 'Tap the heart on any game to keep it right here.'
                      : searchQuery
                        ? `Nothing matched "${searchQuery}". Try another title or browse the full catalog.`
                        : 'Try another category or switch libraries.'}
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setShowFavoritesOnly(false);
                    }}
                    className="press px-5 py-2.5 text-sm font-semibold rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 transition-colors cursor-pointer"
                  >
                    Browse all {libraryGames.length} games
                  </button>
                </div>
              </motion.div>
            ) : (
              /* Game Grid */
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-3.5 gap-y-5 sm:gap-x-4 sm:gap-y-6 lg:gap-x-5 lg:gap-y-7">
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
              <div ref={loadMoreSentinelRef} className="mt-12 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => Math.min(filteredGames.length, prev + 120))}
                  className="press inline-flex items-center gap-2.5 px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 font-medium text-sm rounded-xl border border-slate-200/90 hover:border-slate-300 transition-colors cursor-pointer dark:bg-white/[0.05] dark:hover:bg-white/[0.09] dark:text-slate-100 dark:border-white/10"
                >
                  <span>Load more</span>
                  <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                    {visibleCount} of {filteredGames.length}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[var(--brand-blue)]" />
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleCount(filteredGames.length)}
                  className="press inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-semibold text-sm rounded-xl transition-colors cursor-pointer"
                >
                  <span>Show all</span>
                </button>
              </div>
            )}

            </div>

            {/* Minimal Footer */}
            <footer className="mt-16 border-t border-slate-200/70 dark:border-white/[0.06] py-7 transition-colors">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400 dark:text-slate-500">
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className="flex items-center gap-2 cursor-pointer focus:outline-none"
                  >
                    <FrostHubLogo size="sm" />
                  </button>

                  <div className="text-[12px]">
                    &copy; {new Date().getFullYear()} Frosted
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
          <GamePlayer
            game={activeGame}
            onClose={handleCloseGame}
            isFavorite={favorites.includes(activeGame.id)}
            onToggleFavorite={handleToggleFavorite}
          />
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
        <PersistentVoiceDock
          globalChat={globalChat}
          onMaximizeToVoice={() => {
            setTargetChatChannel('video-general');
            setCurrentTab('chat');
          }}
        />
      )}

      {/* Theme & Style Selector Modal */}
      {(hasOpenedThemeModal || isThemeModalOpen) && (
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
      )}

      </motion.div>
      <ModerationOverlay
        isModerator={moderation.isModerator || moderation.isAdmin}
        announcements={moderation.activeAnnouncements}
        silentNotifications={moderation.silentNotifications}
        activeVote={moderation.activeVote}
        rawActiveVote={moderation.rawActiveVote}
        isVoteMinimized={moderation.isVoteMinimized}
        voteResultOverlay={moderation.voteResultOverlay}
        myVoteOptionId={moderation.myVoteOptionId}
        maintenance={moderation.maintenanceState}
        activeBan={moderation.activeBan}
        activeKick={moderation.activeKick}
        onDismissAnnouncement={moderation.dismissAnnouncement}
        onDismissSilent={moderation.dismissSilentNotification}
        onCastVote={moderation.castVote}
        onDismissVotePopup={moderation.dismissVotePopup}
        onReopenVotePopup={moderation.reopenVotePopup}
        onDismissVoteResult={moderation.dismissVoteResult}
        onDismissKick={moderation.dismissKick}
      />
      <CustomCursor />
    </>
  );
}
