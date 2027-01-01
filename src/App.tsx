import React, { useState, useEffect, useLayoutEffect, useMemo, useDeferredValue, useCallback, useRef } from 'react';
import { GamesToolbar } from './components/Navbar';
import { type AppTab } from './components/AppSidebar';
import {
  MacMenuBar,
  MacWindow,
  MacAppDock,
  MacDesktopCanvas,
  MacMissionControl,
  getVisibleEntries,
  type OSWindow,
  type OSWindowTab,
  type AppLaunchRequest,
} from './components/MacShell';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { CategoryFilter, type GridDensity } from './components/CategoryFilter';
import { GameCard } from './components/GameCard';
import { HeroSpotlight } from './components/HeroSpotlight';
import { CommandPalette } from './components/CommandPalette';
import { MobileShell } from './components/MobileShell';
import { MobileModePrompt } from './components/MobileModePrompt';
import { getFirstVisibleTab, isAlwaysEnabledTab, sanitizeDisabledTabs } from './utils/tabVisibility';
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
import { useDesktopFriendNotifications } from './hooks/useDesktopNotificationSync';
import { pushDesktopNotification } from './services/desktopNotifications';
import { VoiceAudioEngine } from './components/VoiceAudioEngine';
import { getAllGames, getUGSGames, getCKVGames, mergeUgsGames, deduplicateAcrossLibraries } from './services/gameService';
import { initEsrbRatingsCache, getCachedGameRating, subscribeToGameRatings } from './services/gameRatingService';
import { getTabDirection, globalMotionTransition } from './utils/animations';
import { Button } from './components/ui/button';
import { AnimateUIProvider, ScrollToTopPill } from './components/animate-ui';
import { EmptyStatePanel } from './components/cultui';
import { useCloak } from './hooks/useCloak';
import { useGenieViewAnimation } from './hooks/useGenieViewAnimation';
import { GenieTab } from './components/GenieTab';
import { useSeasonalBrand } from './utils/seasonalBrand';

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

import { useModerationSystem } from './services/moderationClient';
import { CustomCursor } from './components/CustomCursor';

import { GamePlayer } from './components/GamePlayer';
import { ChatView } from './components/ChatView';
import { MovieView } from './components/MovieView';
import { MusicView } from './components/MusicView';
import { AssistantView } from './components/AssistantView';
import { ModPanelView } from './components/ModPanelView';
import { RankStudioView } from './components/RankStudioView';
import { ModerationOverlay } from './components/ModerationOverlay';
import { SystemSettingsModal, type SettingsSectionId } from './components/SystemSettingsModal';
import { PersistentVoiceDock } from './components/PersistentVoiceDock';
import { CastReceiverView } from './components/CastReceiverView';
import { FileExplorerView } from './components/FileExplorerView';
import { NotepadView } from './components/NotepadView';
import {
  formatBytes,
  installGlobalDownloadInterceptor,
  subscribeDownloads,
} from './services/osFileSystem';
import {
  Copy as CopyIcon,
  FileText as FileTextIcon,
  FolderOpen as FolderOpenIcon,
  Heart as HeartIcon,
  Image as ImageIcon,
  LayoutGrid as LayoutGridIcon,
  Maximize2 as Maximize2Icon,
  MessageCircle as MessageCircleIcon,
  Minimize2 as Minimize2Icon,
  Moon as MoonIcon,
  PanelLeft as PanelLeftIcon,
  PanelRight as PanelRightIcon,
  Play as PlayIcon,
  RefreshCw as RefreshCwIcon,
  Sliders as SlidersIcon,
  Sun as SunIcon,
  X as XIcon,
} from 'lucide-react';
import { WindowsContextMenu, type WindowsContextMenuState } from './components/WindowsContextMenu';

const IS_PERF_LITE =
  typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
const PAGE_SIZE = IS_PERF_LITE ? 16 : 24;
const AUTO_SCROLL_STEP = IS_PERF_LITE ? 16 : 40;
const AUTO_SCROLL_CAP = IS_PERF_LITE ? 32 : 200;

interface DesktopWindowSlotProps {
  win: OSWindow;
  focused: boolean;
  isAdmin: boolean;
  isHeadAdmin: boolean;
  onFocusById: (id: string) => void;
  onCloseById: (id: string) => void;
  onMinimizeById: (id: string) => void;
  onToggleMaximizeById: (id: string) => void;
  onSnapLeftById: (id: string) => void;
  onSnapRightById: (id: string) => void;
  onMoveCommitById: (id: string, pos: { x: number; y: number }) => void;
  onResizeCommitById: (id: string, size: { w: number; h: number }) => void;
  onTitlebarContextMenuByWin: (win: OSWindow, e: React.MouseEvent) => void;
  onFallbackOpenGames: () => void;
  renderContent: (app: AppTab, tabVisibleOnScreen: boolean) => React.ReactNode;
}

const DesktopWindowSlot: React.FC<DesktopWindowSlotProps> = React.memo(({
  win,
  focused,
  isAdmin,
  isHeadAdmin,
  onFocusById,
  onCloseById,
  onMinimizeById,
  onToggleMaximizeById,
  onSnapLeftById,
  onSnapRightById,
  onMoveCommitById,
  onResizeCommitById,
  onTitlebarContextMenuByWin,
  onFallbackOpenGames,
  renderContent,
}) => {
  const onFocus = useCallback(() => onFocusById(win.id), [onFocusById, win.id]);
  const onClose = useCallback(() => onCloseById(win.id), [onCloseById, win.id]);
  const onMinimize = useCallback(() => onMinimizeById(win.id), [onMinimizeById, win.id]);
  const onToggleMaximize = useCallback(() => onToggleMaximizeById(win.id), [onToggleMaximizeById, win.id]);
  const onSnapLeft = useCallback(() => onSnapLeftById(win.id), [onSnapLeftById, win.id]);
  const onSnapRight = useCallback(() => onSnapRightById(win.id), [onSnapRightById, win.id]);
  const onMoveCommit = useCallback((pos: { x: number; y: number }) => onMoveCommitById(win.id, pos), [onMoveCommitById, win.id]);
  const onResizeCommit = useCallback((size: { w: number; h: number }) => onResizeCommitById(win.id, size), [onResizeCommitById, win.id]);
  const onTitlebarContextMenu = useCallback((e: React.MouseEvent) => onTitlebarContextMenuByWin(win, e), [onTitlebarContextMenuByWin, win]);

  return (
    <MacWindow
      win={win}
      focused={focused}
      isAdmin={isAdmin}
      isHeadAdmin={isHeadAdmin}
      onFocus={onFocus}
      onClose={onClose}
      onMinimize={onMinimize}
      onToggleMaximize={onToggleMaximize}
      onSnapLeft={onSnapLeft}
      onSnapRight={onSnapRight}
      onTitlebarContextMenu={onTitlebarContextMenu}
      onMoveCommit={onMoveCommit}
      onResizeCommit={onResizeCommit}
    >
      {win.tabs.map((tab) => {
        const isTabShown = tab.id === win.activeTabId;
        const tabVisibleOnScreen = isTabShown && !win.minimized;
        return (
          <div
            key={tab.id}
            aria-hidden={!isTabShown}
            className={`absolute inset-0 ${isTabShown ? 'block' : 'hidden'}`}
          >
            <ErrorBoundary
              resetKey={tab.app}
              fallback={() => (
                <div className="flex-1 h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
                  <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
                    This view ran into an issue
                  </h2>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm">
                    Try closing this window or opening another app.
                  </p>
                  <button
                    type="button"
                    onClick={onFallbackOpenGames}
                    className="press px-5 h-10 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold cursor-pointer"
                  >
                    Open Games
                  </button>
                </div>
              )}
            >
              {/* Minimized windows release their view tree so videos/iframes/timers/animation
                  loops don't pile up in the background and lag the app. They remount on restore. */}
              {win.minimized ? null : (
                <GenieTab key={tab.id} appId={tab.app}>
                  {renderContent(tab.app, tabVisibleOnScreen)}
                </GenieTab>
              )}
            </ErrorBoundary>
          </div>
        );
      })}
    </MacWindow>
  );
});

export default function App() {
  const castRoomParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('cast_room')
      : null;

  if (castRoomParam && castRoomParam.trim()) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.25 }}
        className="fixed inset-0 bg-[#05070c]"
      >
        <CastReceiverView initialRoomParam={castRoomParam} />
      </motion.div>
    );
  }

  return <MainPortalApp />;
}

function MainPortalApp() {
  const [disabledTabs, setDisabledTabs] = useState<AppTab[]>(() => {
    try {
      const saved = localStorage.getItem('frosthub_disabled_tabs');
      return saved ? sanitizeDisabledTabs(JSON.parse(saved)) : [];
    } catch {
      return [];
    }
  });

  const [{ tab: currentTab, direction: tabDirection }, setTabState] = useState<{
    tab: AppTab;
    direction: number;
  }>(() => {
    try {
      const savedDefault = localStorage.getItem('frosthub_default_startup_tab') as AppTab;
      const savedDisabled = localStorage.getItem('frosthub_disabled_tabs');
      const disabled = savedDisabled ? sanitizeDisabledTabs(JSON.parse(savedDisabled)) : [];
      return { tab: getFirstVisibleTab(disabled, savedDefault || 'games'), direction: 1 };
    } catch {}
    return { tab: 'games', direction: 1 };
  });

  const setCurrentTab = useCallback((next: AppTab | ((prev: AppTab) => AppTab)) => {
    setTabState((prev) => {
      const resolved = typeof next === 'function' ? next(prev.tab) : next;
      if (resolved === prev.tab) return prev;
      return {
        tab: resolved,
        direction: getTabDirection(prev.tab, resolved),
      };
    });
  }, []);

  const [isStartupConfigOpen, setIsStartupConfigOpen] = useState(false);
  const [hasOpenedMusic, setHasOpenedMusic] = useState(false);
  const [activeMusicTrack, setActiveMusicTrack] = useState<{ title: string; artist: string; cover?: string | null } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredQuery = useDeferredValue(searchQuery);

  const [selectedLibrary, setSelectedLibrary] = useState<GameLibrarySelection>('all');
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>('All');
  const [sortBy, setSortBy] = useState<'popular' | 'alpha-asc' | 'alpha-desc' | 'random'>('random');
  const [shuffleSeed, setShuffleSeed] = useState<number>(() => Math.floor(Math.random() * 1_000_000_000));
  const [favorites, setFavorites] = useState<number[]>(() => getStoredGameFavorites());
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [gridDensity, setGridDensity] = useState<GridDensity>(() => {
    try {
      const saved = localStorage.getItem('frosthub_grid_density');
      return saved === 'compact' ? 'compact' : 'comfortable';
    } catch {
      return 'comfortable';
    }
  });
  const [recentGameIds, setRecentGameIds] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem('frosthub_recent_games');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number').slice(0, 12) : [];
    } catch {
      return [];
    }
  });
  const [targetChatChannel, setTargetChatChannel] = useState<string | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [windows, setWindows] = useState<OSWindow[]>([]);
  const windowsRef = useRef<OSWindow[]>([]);
  windowsRef.current = windows;
  const [focusedWindowId, setFocusedWindowId] = useState<string | null>(null);
  const [missionControlOpen, setMissionControlOpen] = useState(false);
  const [movieInitialSection, setMovieInitialSection] = useState<'browse' | 'livetv'>('browse');
  const [musicRequest, setMusicRequest] = useState<{ section: 'discover' | 'library'; nonce: number } | null>(null);
  const [filesRequest, setFilesRequest] = useState<{
    folderId: string;
    highlightId?: string;
    nonce: number;
    autoOpen?: boolean;
  } | null>(null);
  const [notepadRequest, setNotepadRequest] = useState<{ entryId: string; nonce: number } | null>(null);
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSectionId>('general');
  const [dockOrder, setDockOrder] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('frosthub_dock_order');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [hiddenDockIds, setHiddenDockIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('frosthub_hidden_dock_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [dockEditMode, setDockEditMode] = useState(false);
  const [globalCtxMenu, setGlobalCtxMenu] = useState<WindowsContextMenuState | null>(null);
  const nextZIndexRef = useRef(20);
  const nextIdRef = useRef(1);
  const gamesScrollRef = useRef<HTMLElement | null>(null);
  // Genie funnel entrance for the Games library view from its dock icon.
  const gamesGenieRef = useGenieViewAnimation<HTMLElement>('games');
  const categoryBarRef = useRef<HTMLDivElement | null>(null);
  const categoryAnchorRef = useRef<number | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  const allocId = useCallback((prefix: string) => {
    const n = nextIdRef.current++;
    return `${prefix}-${n}`;
  }, []);

  const nextZ = useCallback(() => {
    const z = nextZIndexRef.current;
    nextZIndexRef.current += 1;
    return z;
  }, []);

  const focusedWindow = useMemo(
    () => windows.find((w) => w.id === focusedWindowId && !w.minimized) || null,
    [windows, focusedWindowId]
  );

  // Compatibility helpers derived from multi-window state
  const windowOpen = windows.length > 0;
  const windowMinimized = windows.length === 0 || windows.every((w) => w.minimized);
  const windowMaximized = Boolean(focusedWindow?.maximized);

  useEffect(() => {
    try {
      localStorage.setItem('frosthub_grid_density', gridDensity);
    } catch {}
  }, [gridDensity]);

  useEffect(() => {
    try {
      localStorage.setItem('frosthub_dock_order', JSON.stringify(dockOrder));
    } catch {}
  }, [dockOrder]);

  useEffect(() => {
    try {
      localStorage.setItem('frosthub_hidden_dock_ids', JSON.stringify(hiddenDockIds));
    } catch {}
  }, [hiddenDockIds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      } else if (e.key === 'F3' || ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'm')) {
        e.preventDefault();
        setMissionControlOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setSettingsInitialSection('general');
        setIsStartupConfigOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Capture any in-OS downloads straight into the File Explorer Downloads folder and show bottom-right desktop notification
  useEffect(() => {
    const cleanupInterceptor = installGlobalDownloadInterceptor();
    const unsubDownloads = subscribeDownloads((notice) => {
      pushDesktopNotification({
        id: `dl-${notice.id}`,
        kind: 'download',
        tone: 'info',
        title: `Saved to ${notice.folderName}`,
        subtitle: formatBytes(notice.size),
        message: notice.filename,
        downloadInfo: {
          folderId: notice.folderId,
          entryId: notice.entryId,
        },
        durationMs: 6500,
      });
    });
    return () => {
      cleanupInterceptor();
      unsubDownloads();
    };
  }, []);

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
    setSettingsInitialSection('wallpaper');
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

    const cancelSw = IS_PERF_LITE
      ? () => {}
      : scheduleIdle(() => {
          import('./services/ytBotguardService')
            .then(({ warmYouTubeBotguard }) => {
              warmYouTubeBotguard();
            })
            .catch(() => {});
        }, 2500);

    const extraLibrariesLoadedRef = { current: false };
    const loadExtraLibraries = () => {
      if (extraLibrariesLoadedRef.current || cancelled) return;
      extraLibrariesLoadedRef.current = true;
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
    };

    const cancelCatalog = IS_PERF_LITE
      ? () => {}
      : scheduleIdle(loadExtraLibraries, 1500);

    return () => {
      cancelled = true;
      cancelSw();
      cancelCatalog();
    };
  }, []);

  // Load UGS/CKV libraries dynamically on perf-lite only when explicitly browsed or searched
  const extraCatalogTriggeredRef = useRef(!IS_PERF_LITE);
  useEffect(() => {
    if (extraCatalogTriggeredRef.current) return;
    if (selectedLibrary !== 'ugs' && selectedLibrary !== 'ckv' && !deferredQuery.trim()) return;
    extraCatalogTriggeredRef.current = true;
    let cancelled = false;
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
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedLibrary, deferredQuery]);

  // Load static ESRB ratings snapshot after initial render settles (skipped on perf-lite unless searching)
  const [esrbVersion, setEsrbVersion] = useState(0);
  const esrbTriggeredRef = useRef(false);
  useEffect(() => {
    if (IS_PERF_LITE && !deferredQuery.trim()) return;
    if (esrbTriggeredRef.current) return;
    esrbTriggeredRef.current = true;
    const timer = window.setTimeout(() => {
      void initEsrbRatingsCache();
    }, IS_PERF_LITE ? 200 : 350);
    const unsub = subscribeToGameRatings(() => {
      setEsrbVersion((v) => v + 1);
    });
    return () => {
      window.clearTimeout(timer);
      unsub();
    };
  }, [deferredQuery]);

  // Deferred background prefetch for Live TV EPG on capable devices only (Echo Show / low-RAM fetches when Live TV opens)
  useEffect(() => {
    if (IS_PERF_LITE) return;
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
    }, 5000);

    return () => window.clearTimeout(timer);
  }, []);

  const [hasOpenedThemeModal, setHasOpenedThemeModal] = useState(false);
  const seasonalBrand = useSeasonalBrand();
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

  // Multi-Device Adaptation System (Mobile, Tablet, Desktop)
  const deviceInfo = useDeviceAdaptation();

  const [layoutModePref, setLayoutModePref] = useState<'mobile' | 'desktop' | null>(() => {
    try {
      const saved = localStorage.getItem('frosthub_layout_mode');
      return saved === 'mobile' || saved === 'desktop' ? saved : null;
    } catch {
      return null;
    }
  });

  const isDesktopDevice = deviceInfo.isDesktop;

  const isMobileMode =
    !isDesktopDevice &&
    (layoutModePref === 'mobile' || (layoutModePref === null && deviceInfo.isMobile));

  useEffect(() => {
    if (isDesktopDevice && layoutModePref === 'mobile') {
      setLayoutModePref('desktop');
      try {
        localStorage.setItem('frosthub_layout_mode', 'desktop');
      } catch {}
    }
  }, [isDesktopDevice, layoutModePref]);

  const isChatWindowVisible = Boolean(
    (isMobileMode
      ? currentTab === 'chat'
      : focusedWindow &&
        !focusedWindow.minimized &&
        focusedWindow.tabs.some((t) => t.id === focusedWindow.activeTabId && t.app === 'chat')) &&
      !activeGame
  );

  // Global Chat and Notifications
  const globalChat = useGlobalChat({
    isChatTabActive: isChatWindowVisible,
  });

  // Global real-time listener for incoming friend requests & acceptances across all views
  useDesktopFriendNotifications(globalChat.currentUser.id);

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
      if (tab === 'tv') {
        setMovieInitialSection('livetv');
        setCurrentTab('movies');
      } else {
        setCurrentTab(tab);
      }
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
    () =>
      Array.from(new Set<AppTab>([...disabledTabs, ...moderation.effectiveBlockedTabs])).filter(
        (tab) => !isAlwaysEnabledTab(tab)
      ),
    [disabledTabs, moderation.effectiveBlockedTabs]
  );

  // If the user hides a tab in setup/settings, switch away if it was active
  useEffect(() => {
    if (effectiveNavDisabledTabs.includes(currentTab)) {
      const fallback = getFirstVisibleTab(effectiveNavDisabledTabs);
      setActiveGame(null);
      setActiveMedia(null);
      setCurrentTab(fallback);
    }
  }, [effectiveNavDisabledTabs, currentTab, setCurrentTab]);

  // If staff locks the tab a non-staff user is currently on, smoothly redirect them to the first open tab
  useEffect(() => {
    if (moderation.isModerator || moderation.isAdmin || moderation.isHeadAdmin) return;
    if (currentTab === 'mod' || currentTab === 'ranks' || currentTab === 'files' || currentTab === 'notepad') return;
    if (moderation.effectiveBlockedTabs.includes(currentTab)) {
      const candidates: Array<'games' | 'movies' | 'music' | 'chat' | 'assistant'> = [
        'games',
        'movies',
        'music',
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
    if (isChatWindowVisible && globalChat.activeNotification) {
      // Only dismiss if the user is actually looking at the channel the notification came from
      if (globalChat.activeChannel === globalChat.activeNotification.channel_id) {
        globalChat.dismissNotification();
      }
    }
  }, [isChatWindowVisible, globalChat.activeChannel, globalChat.activeNotification, globalChat.dismissNotification]);

  const showMobilePrompt =
    !isDesktopDevice &&
    layoutModePref === null &&
    deviceInfo.isTablet &&
    bootComplete &&
    !showWelcomeOnboarding;

  const setLayoutMode = useCallback((mode: 'mobile' | 'desktop') => {
    setLayoutModePref(mode);
    try {
      localStorage.setItem('frosthub_layout_mode', mode);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('mobile-mode', isMobileMode);
    return () => {
      document.documentElement.classList.remove('mobile-mode');
    };
  }, [isMobileMode]);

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
    setRecentGameIds((prev) => {
      const next = [game.id, ...prev.filter((id) => id !== game.id)].slice(0, 12);
      try {
        localStorage.setItem('frosthub_recent_games', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const handleClearRecentGames = useCallback(() => {
    setRecentGameIds([]);
    try {
      localStorage.removeItem('frosthub_recent_games');
    } catch {}
  }, []);

  const handleRemoveRecentGame = useCallback((id: number) => {
    setRecentGameIds((prev) => {
      const next = prev.filter((itemId) => itemId !== id);
      try {
        if (next.length > 0) {
          localStorage.setItem('frosthub_recent_games', JSON.stringify(next));
        } else {
          localStorage.removeItem('frosthub_recent_games');
        }
      } catch {}
      return next;
    });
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
        const isCurrentTabOpen = windows.some((w) => w.tabs.some((t) => t.app === currentTab));

        let activityLabel = 'Browsing Frosted';

        if (activeGame) {
          activityLabel = `Playing ${activeGame.name} (${activeGame.category || 'Game'})`;
        } else if (activeMedia) {
          const isTV = activeMedia.mediaType === 'tv';
          activityLabel = isTV && activeMedia.season && activeMedia.episode
            ? `Watching ${activeMedia.title} (Season ${activeMedia.season}, Episode ${activeMedia.episode})`
            : `Watching Movie: ${activeMedia.title}`;
        } else if (!isCurrentTabOpen) {
          activityLabel = 'On Frosted Desktop';
        } else if (currentTab === 'chat') {
          activityLabel = inVoice
            ? 'In General Voice'
            : activeChName.startsWith('dm-')
              ? 'In Private Chat'
              : 'In #general';
        } else if (currentTab === 'movies') {
          activityLabel = 'Browsing Movies, TV & Live Channels';
        } else if (currentTab === 'music') {
          activityLabel = activeMusicTrack
            ? `Listening to ${activeMusicTrack.title} by ${activeMusicTrack.artist}`
            : 'Browsing Music Library';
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
  }, [currentTab, windows, activeGame, activeMedia, activeMusicTrack, searchQuery, selectedCategory, showFavoritesOnly, allGames.length, globalChat.isInVideo, globalChat.activeChannel]);

  const libraryBuckets = useMemo(() => {
    const gnMath = allGames.filter((g) => g.library === 'gn-math');
    const ugs = allGames.filter((g) => g.library === 'ugs');
    const ckv = allGames.filter((g) => g.library === 'ckv');
    const all = deduplicateAcrossLibraries(allGames);
    return { 'gn-math': gnMath, ugs, ckv, all };
  }, [allGames]);

  const libraryGames = libraryBuckets[selectedLibrary];

  const recentGames = useMemo(() => {
    if (!recentGameIds.length) return [];
    const byId = new Map<number, GameItem>();
    for (const g of allGames) byId.set(g.id, g);
    return recentGameIds.map((id) => byId.get(id)).filter((g): g is GameItem => Boolean(g));
  }, [recentGameIds, allGames]);

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  const savedGames = useMemo(() => {
    if (!favorites.length) return [];
    return libraryGames.filter((g) => favoriteSet.has(g.id)).slice(0, 12);
  }, [favorites.length, libraryGames, favoriteSet]);

  const greetingLabel = useMemo(() => {
    const hour = new Date().getHours();
    const base = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const name = frostedAccount?.displayName || frostedAccount?.username;
    return name ? `${base}, ${name.split(' ')[0]}` : base;
  }, [frostedAccount?.displayName, frostedAccount?.username]);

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
    // Remember where the category bar sits inside the scroll container so we can
    // compensate for hero/shelf sections that mount or unmount above it.
    const main = gamesScrollRef.current;
    const bar = categoryBarRef.current;
    if (main && bar) {
      categoryAnchorRef.current = bar.getBoundingClientRect().top - main.getBoundingClientRect().top;
      window.setTimeout(() => {
        categoryAnchorRef.current = null;
      }, 180);
    }
    setSelectedCategory(cat);
    setCurrentTab('games');
    if (cat === 'Favorites') {
      setShowFavoritesOnly(true);
    } else {
      setShowFavoritesOnly(false);
    }
  }, []);

  useLayoutEffect(() => {
    const anchor = categoryAnchorRef.current;
    if (anchor == null) return;
    categoryAnchorRef.current = null;
    const main = gamesScrollRef.current;
    const bar = categoryBarRef.current;
    if (!main || !bar) return;
    const current = bar.getBoundingClientRect().top - main.getBoundingClientRect().top;
    const delta = current - anchor;
    if (Math.abs(delta) > 1) {
      main.scrollTop += delta;
    }
  }, [selectedCategory, showFavoritesOnly]);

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
      result = result.filter((g) => favoriteSet.has(g.id));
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
  }, [libraryGames, libraryBuckets.all, selectedCategory, deferredQuery, favoriteSet, showFavoritesOnly, sortBy, deferredQuery.trim() ? esrbVersion : 0, randomRankMap]);

  const categoryCounts = useMemo(() => {
    const libraryFavCount = libraryGames.filter((g) => favoriteSet.has(g.id)).length;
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
  // (soft-capped on Echo Show / low-memory Chromebooks to prevent OOM crashes)
  useEffect(() => {
    if (currentTab !== 'games' || !hasMore || visibleCount >= AUTO_SCROLL_CAP) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(filteredGames.length, AUTO_SCROLL_CAP, prev + AUTO_SCROLL_STEP)
          );
        }
      },
      {
        root: gamesScrollRef.current,
        rootMargin: IS_PERF_LITE ? '250px 0px' : '500px 0px',
        threshold: 0.01,
      }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [currentTab, hasMore, visibleCount, filteredGames.length]);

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

  const canOpenTab = useCallback(
    (tab: AppTab) => {
      if (tab === 'mod' && !moderation.isModerator && !moderation.isAdmin && !moderation.isHeadAdmin) {
        return false;
      }
      if (tab === 'ranks' && !moderation.isAdmin && !moderation.isHeadAdmin) {
        return false;
      }
      if (isAlwaysEnabledTab(tab)) return true;
      if (moderation.effectiveBlockedTabs.includes(tab as any)) {
        moderation.pushLocalNotice(
          'Tab locked',
          moderation.modState.tabFilterNote || 'That tab is currently filtered by staff.',
          'warning'
        );
        return false;
      }
      return !effectiveNavDisabledTabs.includes(tab);
    },
    [
      effectiveNavDisabledTabs,
      moderation.effectiveBlockedTabs,
      moderation.isAdmin,
      moderation.isHeadAdmin,
      moderation.isModerator,
      moderation.modState.tabFilterNote,
      moderation.pushLocalNotice,
    ]
  );

  const openAppWindow = useCallback(
    (req: AppLaunchRequest) => {
      const targetApp: AppTab = req.app === 'tv' ? 'movies' : req.app;
      if (req.app === 'tv') {
        setMovieInitialSection('livetv');
      }
      if (!canOpenTab(targetApp)) return;
      if (targetApp === 'music' && req.musicSection) {
        setMusicRequest({ section: req.musicSection, nonce: Date.now() + Math.random() });
      }
      if (targetApp === 'files' && (req.filesFolderId || req.filesHighlightId)) {
        setFilesRequest({
          folderId: req.filesFolderId || 'folder-desktop',
          highlightId: req.filesHighlightId,
          nonce: Date.now() + Math.random(),
          autoOpen: req.filesAutoOpen,
        });
      }
      if (targetApp === 'notepad' && req.notepadEntryId) {
        setNotepadRequest({
          entryId: req.notepadEntryId,
          nonce: Date.now() + Math.random(),
        });
      }
      setCurrentTab(targetApp);
      const existingWinNow = windowsRef.current.find((w) => w.tabs.some((t) => t.app === targetApp));
      if (existingWinNow) {
        const z = nextZ();
        const targetTab = existingWinNow.tabs.find((t) => t.app === targetApp)!;
        setFocusedWindowId(existingWinNow.id);
        setWindows((prev) =>
          prev.map((w) =>
            w.id === existingWinNow.id
              ? {
                  ...w,
                  activeTabId: targetTab.id,
                  minimized: false,
                  zIndex: z,
                  layoutNonce: Date.now(),
                }
              : w
          )
        );
        return;
      }

      // Open a brand-new floating window with slight cascade offset
      const prevWins = windowsRef.current;
      const idx = prevWins.length;
      const offset = ((idx % 5) - 1) * 28;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 820;
      const defaultW = Math.min(1080, Math.max(320, vw - (vw < 640 ? 28 : 140)));
      const defaultH = Math.min(680, Math.max(360, vh - (vw < 640 ? 150 : 180)));
      const newTab: OSWindowTab = {
        id: allocId('tab'),
        app: targetApp,
        section:
          targetApp === 'music'
            ? req.musicSection === 'library'
              ? 'Library'
              : 'Discover'
            : undefined,
      };
      const newWin: OSWindow = {
        id: allocId('win'),
        tabs: [newTab],
        activeTabId: newTab.id,
        zIndex: nextZ(),
        minimized: false,
        maximized: false,
        pos: { x: vw < 640 ? (idx % 3 - 1) * 10 : offset, y: Math.max(-24, Math.min(60, offset * 0.7)) },
        size: { w: defaultW, h: defaultH },
        layoutNonce: Date.now(),
      };
      setFocusedWindowId(newWin.id);
      setWindows((prev) => [...prev, newWin]);
    },
    [allocId, canOpenTab, nextZ, setCurrentTab]
  );

  const focusWindow = useCallback(
    (windowId: string) => {
      const target = windowsRef.current.find((w) => w.id === windowId);
      if (!target) return;
      const activeTab = target.tabs.find((t) => t.id === target.activeTabId) || target.tabs[0];
      if (activeTab) setCurrentTab(activeTab.app);
      setFocusedWindowId(windowId);
      const maxZ = windowsRef.current.reduce((m, w) => Math.max(m, w.zIndex), 0);
      if (!target.minimized && target.zIndex === maxZ) return;
      const z = nextZ();
      setWindows((prev) =>
        prev.map((w) => (w.id === windowId ? { ...w, minimized: false, zIndex: z } : w))
      );
    },
    [nextZ, setCurrentTab]
  );

  const minimizeWindow = useCallback((windowId: string) => {
    const next = windowsRef.current.map((w) =>
      w.id === windowId ? { ...w, minimized: true } : w
    );
    const topVisible = next
      .filter((w) => !w.minimized)
      .sort((a, b) => b.zIndex - a.zIndex)[0];
    setWindows(next);
    setFocusedWindowId(topVisible?.id || null);
    if (topVisible) {
      const t = topVisible.tabs.find((x) => x.id === topVisible.activeTabId);
      if (t) setCurrentTab(t.app);
    }
  }, [setCurrentTab]);

  const closeWindow = useCallback((windowId: string) => {
    const currentWins = windowsRef.current;
    const closedWin = currentWins.find((w) => w.id === windowId);
    const remaining = currentWins.filter((w) => w.id !== windowId);

    if (closedWin) {
      const remainingApps = new Set(remaining.flatMap((w) => w.tabs.map((t) => t.app)));
      for (const closedTab of closedWin.tabs) {
        if (remainingApps.has(closedTab.app)) continue;
        if (closedTab.app === 'music') {
          setActiveMusicTrack(null);
        } else if (closedTab.app === 'movies') {
          setActiveMedia(null);
        } else if (closedTab.app === 'games') {
          setActiveGame(null);
        } else if (closedTab.app === 'chat') {
          if (globalChat.isInVideo) {
            globalChat.stopVoiceChannel();
          }
          if (globalChat.activeChannel === 'video-general') {
            globalChat.setActiveChannel('text-general');
          }
        }
      }
    }

    const topVisible = remaining
      .filter((w) => !w.minimized)
      .sort((a, b) => b.zIndex - a.zIndex)[0];
    setWindows(remaining);
    setFocusedWindowId(topVisible?.id || null);
    if (topVisible) {
      const t = topVisible.tabs.find((x) => x.id === topVisible.activeTabId);
      if (t) setCurrentTab(t.app);
    }
  }, [setCurrentTab, globalChat]);

  const toggleMaximizeWindow = useCallback((windowId: string) => {
    setWindows((prev) =>
      prev.map((w) =>
        w.id === windowId
          ? { ...w, maximized: !w.maximized, minimized: false, zIndex: nextZ() }
          : w
      )
    );
    setFocusedWindowId(windowId);
  }, [nextZ]);

  const showDesktop = useCallback(() => {
    setWindows((prev) => prev.map((w) => ({ ...w, minimized: true })));
    setFocusedWindowId(null);
  }, []);

  const closeAllWindows = useCallback(() => {
    setWindows([]);
    setFocusedWindowId(null);
    setActiveMusicTrack(null);
    setActiveMedia(null);
    setActiveGame(null);
    if (globalChat.isInVideo) {
      globalChat.stopVoiceChannel();
    }
    if (globalChat.activeChannel === 'video-general') {
      globalChat.setActiveChannel('text-general');
    }
  }, [globalChat]);

  const tileWindows = useCallback(() => {
    setWindows((prev) => {
      if (prev.length === 0) return prev;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 820;
      const availW = Math.max(480, vw - 28);
      const availH = Math.max(360, vh - 122);
      const count = prev.length;
      const cols = count === 1 ? 1 : 2;
      const rows = Math.ceil(count / cols);
      const gap = 12;
      const cellW = Math.floor((availW - gap * (cols - 1)) / cols);
      const cellH = Math.floor((availH - gap * (rows - 1)) / rows);
      const nonce = Date.now();
      return prev.map((w, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = (col - (cols - 1) / 2) * (cellW + gap);
        const cy = (row - (rows - 1) / 2) * (cellH + gap);
        return {
          ...w,
          minimized: false,
          maximized: false,
          pos: { x: cx, y: cy },
          size: { w: Math.max(460, cellW), h: Math.max(340, cellH) },
          layoutNonce: nonce,
        };
      });
    });
  }, []);

  const cascadeWindows = useCallback(() => {
    setWindows((prev) => {
      if (prev.length === 0) return prev;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 820;
      const wSize = Math.min(1040, Math.max(520, vw - 180));
      const hSize = Math.min(680, Math.max(400, vh - 190));
      const nonce = Date.now();
      return prev.map((w, i) => {
        const step = (i - (prev.length - 1) / 2) * 32;
        return {
          ...w,
          minimized: false,
          maximized: false,
          pos: { x: step, y: step * 0.72 },
          size: { w: wSize, h: hSize },
          zIndex: nextZ(),
          layoutNonce: nonce,
        };
      });
    });
  }, [nextZ]);

  const snapWindowHalf = useCallback(
    (windowId: string, side: 'left' | 'right') => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 820;
      const halfW = Math.max(460, Math.floor((vw - 36) / 2));
      const fullH = Math.max(360, vh - 122);
      const offsetX = side === 'left' ? -(halfW / 2 + 6) : halfW / 2 + 6;
      const nonce = Date.now();
      setWindows((prev) =>
        prev.map((w) =>
          w.id === windowId
            ? {
                ...w,
                minimized: false,
                maximized: false,
                pos: { x: offsetX, y: 0 },
                size: { w: halfW, h: fullH },
                zIndex: nextZ(),
                layoutNonce: nonce,
              }
            : w
        )
      );
      setFocusedWindowId(windowId);
    },
    [nextZ]
  );

  const snapWindowLeft = useCallback((windowId: string) => snapWindowHalf(windowId, 'left'), [snapWindowHalf]);
  const snapWindowRight = useCallback((windowId: string) => snapWindowHalf(windowId, 'right'), [snapWindowHalf]);

  // Standard operating-system window shortcuts: Mod+W close, Mod+M minimize, Mod+` cycle windows.
  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'w') {
        if (!focusedWindowId) return;
        e.preventDefault();
        closeWindow(focusedWindowId);
      } else if (key === 'm') {
        if (!focusedWindowId) return;
        e.preventDefault();
        minimizeWindow(focusedWindowId);
      } else if (e.key === '`') {
        const visible = windows
          .filter((w) => !w.minimized)
          .sort((a, b) => b.zIndex - a.zIndex);
        if (visible.length < 2) return;
        e.preventDefault();
        const currentIdx = visible.findIndex((w) => w.id === focusedWindowId);
        const nextWin = visible[(currentIdx + 1) % visible.length];
        if (nextWin) focusWindow(nextWin.id);
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [windows, focusedWindowId, closeWindow, minimizeWindow, focusWindow]);

  const handleMusicSectionChange = useCallback(
    (_section: 'discover' | 'library' | 'album' | 'artist' | 'search', label?: string) => {
      if (!label) return;
      setWindows((prev) => {
        let changed = false;
        const next = prev.map((w) => {
          const hasMusic = w.tabs.some((t) => t.app === 'music');
          if (!hasMusic) return w;
          const nextTabs = w.tabs.map((t) => {
            if (t.app === 'music' && t.section !== label) {
              changed = true;
              return { ...t, section: label };
            }
            return t;
          });
          return changed ? { ...w, tabs: nextTabs } : w;
        });
        return changed ? next : prev;
      });
    },
    []
  );

  const handleTabChange = useCallback((tab: AppTab) => openAppWindow({ app: tab }), [openAppWindow]);
  const handleOpenSettingsGeneral = useCallback(() => {
    setSettingsInitialSection('general');
    setIsStartupConfigOpen(true);
  }, []);
  const handleOpenProfileSettings = useCallback(() => {
    setSettingsInitialSection('profile');
    setHasOpenedThemeModal(true);
    setIsStartupConfigOpen(true);
  }, []);
  const handleOpenCommandPalette = useCallback(() => setIsCommandOpen(true), []);
  const handleToggleMissionControl = useCallback(() => setMissionControlOpen((prev) => !prev), []);
  const handleCloseMissionControl = useCallback(() => setMissionControlOpen(false), []);
  const handleToggleMaximizeFocused = useCallback(() => {
    if (focusedWindowId) toggleMaximizeWindow(focusedWindowId);
  }, [focusedWindowId, toggleMaximizeWindow]);
  const handleRestoreDockItems = useCallback(() => setHiddenDockIds([]), []);
  const handleRemoveDockItem = useCallback((id: string) => {
    setHiddenDockIds((prev) => Array.from(new Set([...prev, id])));
  }, []);
  const handleResetDockOrder = useCallback(() => setDockOrder([]), []);
  const handlePlayGameFromDock = useCallback(
    (g: GameItem) => {
      openAppWindow({ app: 'games' });
      handlePlayGame(g);
    },
    [openAppWindow, handlePlayGame]
  );
  const handleMoveWindowCommit = useCallback((windowId: string, pos: { x: number; y: number }) => {
    setWindows((prev) => prev.map((w) => (w.id === windowId ? { ...w, pos } : w)));
  }, []);
  const handleResizeWindowCommit = useCallback((windowId: string, size: { w: number; h: number }) => {
    setWindows((prev) => prev.map((w) => (w.id === windowId ? { ...w, size } : w)));
  }, []);
  const handleTitlebarContextMenuByWin = useCallback(
    (win: OSWindow, e: React.MouseEvent) => {
      setGlobalCtxMenu({
        x: e.clientX,
        y: e.clientY,
        items: [
          {
            id: `wt-max-${win.id}`,
            label: win.maximized ? 'Restore' : 'Maximize',
            icon: Maximize2Icon,
            onSelect: () => toggleMaximizeWindow(win.id),
          },
          {
            id: `wt-min-${win.id}`,
            label: 'Minimize',
            icon: Minimize2Icon,
            onSelect: () => minimizeWindow(win.id),
          },
          { id: `wt-sep1-${win.id}`, separator: true },
          {
            id: `wt-sl-${win.id}`,
            label: 'Snap Left',
            icon: PanelLeftIcon,
            onSelect: () => snapWindowLeft(win.id),
          },
          {
            id: `wt-sr-${win.id}`,
            label: 'Snap Right',
            icon: PanelRightIcon,
            onSelect: () => snapWindowRight(win.id),
          },
          { id: `wt-sep2-${win.id}`, separator: true },
          {
            id: `wt-close-${win.id}`,
            label: 'Close',
            icon: XIcon,
            danger: true,
            onSelect: () => closeWindow(win.id),
          },
        ],
      });
    },
    [toggleMaximizeWindow, minimizeWindow, snapWindowLeft, snapWindowRight, closeWindow]
  );
  const handleOpenRanksTab = useCallback(() => openAppWindow({ app: 'ranks' }), [openAppWindow]);
  const handleReturnToMusic = useCallback(() => openAppWindow({ app: 'music' }), [openAppWindow]);
  const handleOpenInNotepadFromFiles = useCallback(
    (entryId: string) => {
      setNotepadRequest({ entryId, nonce: Date.now() + Math.random() });
      openAppWindow({ app: 'notepad' });
    },
    [openAppWindow]
  );
  const handleOpenGamesFallback = useCallback(() => openAppWindow({ app: 'games' }), [openAppWindow]);

  const navProps = useMemo(
    () => ({
      currentTab,
      onTabChange: handleTabChange,
      onGoHome: handleGoHome,
      onlineCount: globalChat.users.length,
      showFavoritesOnly,
      onToggleFavoritesOnly: handleToggleFavoritesOnly,
      onRandomGame: handleRandomGame,
      theme,
      onToggleTheme: toggleTheme,
      onOpenThemeSelector: handleOpenThemeSelector,
      onOpenStartupConfig: handleOpenSettingsGeneral,
      onOpenProfileSettings: handleOpenProfileSettings,
      onOpenCommandPalette: handleOpenCommandPalette,
      disabledTabs: effectiveNavDisabledTabs,
      lockedTabs: moderation.modState.lockedTabs || [],
      frostedAccount,
      onOpenAuthModal: handleOpenAuthModal,
      onFrostedSignOut: handleFrostedSignOut,
      isModerator: moderation.isModerator,
      isAdmin: moderation.isAdmin,
      isHeadAdmin: moderation.isHeadAdmin,
      userRank: moderation.userRank,
    }),
    [
      currentTab,
      handleTabChange,
      handleGoHome,
      globalChat.users.length,
      showFavoritesOnly,
      handleToggleFavoritesOnly,
      handleRandomGame,
      theme,
      toggleTheme,
      handleOpenThemeSelector,
      handleOpenSettingsGeneral,
      handleOpenProfileSettings,
      handleOpenCommandPalette,
      effectiveNavDisabledTabs,
      moderation.modState.lockedTabs,
      frostedAccount,
      handleOpenAuthModal,
      handleFrostedSignOut,
      moderation.isModerator,
      moderation.isAdmin,
      moderation.isHeadAdmin,
      moderation.userRank,
    ]
  );

  const handleDockAppClick = useCallback(
    (tab: AppTab) => {
      const hostWin = windowsRef.current.find((w) => w.tabs.some((t) => t.app === tab));
      if (hostWin) {
        const isCurrentActiveTab =
          hostWin.tabs.find((t) => t.id === hostWin.activeTabId)?.app === tab;
        const isFocusedAndActive =
          !hostWin.minimized && hostWin.id === focusedWindowId && isCurrentActiveTab;

        if (isFocusedAndActive) {
          minimizeWindow(hostWin.id);
        } else {
          const targetTab = hostWin.tabs.find((t) => t.app === tab) || hostWin.tabs[0];
          const z = nextZ();
          setFocusedWindowId(hostWin.id);
          setCurrentTab(targetTab.app);
          setWindows((prev) =>
            prev.map((w) =>
              w.id === hostWin.id
                ? {
                    ...w,
                    activeTabId: targetTab.id,
                    minimized: false,
                    zIndex: z,
                    layoutNonce: Date.now(),
                  }
                : w
            )
          );
        }
        return;
      }
      openAppWindow({ app: tab });
    },
    [focusedWindowId, minimizeWindow, nextZ, openAppWindow, setCurrentTab]
  );

  const visibleAppEntries = useMemo(
    () =>
      getVisibleEntries(
        effectiveNavDisabledTabs,
        moderation.isModerator,
        moderation.isAdmin,
        moderation.isHeadAdmin
      ),
    [effectiveNavDisabledTabs, moderation.isModerator, moderation.isAdmin, moderation.isHeadAdmin]
  );

  const handleGameCardContextMenu = useCallback(
    (e: React.MouseEvent, game: GameItem) => {
      e.preventDefault();
      e.stopPropagation();
      const isFav = favoriteSet.has(game.id);
      setGlobalCtxMenu({
        x: e.clientX,
        y: e.clientY,
        title: game.name,
        items: [
          {
            id: `game-play-${game.id}`,
            label: `Play ${game.name}`,
            icon: PlayIcon,
            onSelect: () => handlePlayGame(game),
          },
          {
            id: `game-fav-${game.id}`,
            label: isFav ? 'Remove from Dock Favorites' : 'Favorite on Dock',
            icon: HeartIcon,
            onSelect: () => handleToggleFavorite(game.id),
          },
          { id: `game-sep-${game.id}`, separator: true },
          {
            id: `game-saved-${game.id}`,
            label: 'Show Saved Games',
            icon: Gamepad2,
            onSelect: () => {
              setShowFavoritesOnly(true);
              setSelectedCategory('Favorites');
            },
          },
        ],
      });
    },
    [favoriteSet, handlePlayGame, handleToggleFavorite]
  );

  const handleGlobalContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('iframe, embed, object')) return;
      e.preventDefault();
      const selectedText =
        typeof window !== 'undefined' ? window.getSelection()?.toString().trim() || '' : '';
      const activeWin = focusedWindow;
      setGlobalCtxMenu({
        x: e.clientX,
        y: e.clientY,
        items: [
          ...(selectedText
            ? [
                {
                  id: 'glob-copy',
                  label: 'Copy',
                  icon: CopyIcon,
                  shortcut: 'Ctrl+C',
                  onSelect: () => {
                    try {
                      void navigator.clipboard.writeText(selectedText);
                    } catch {}
                  },
                },
                { id: 'glob-sep-copy', separator: true as const },
              ]
            : []),
          {
            id: 'glob-refresh',
            label: 'Refresh',
            icon: RefreshCwIcon,
            onSelect: () => handleReshuffle(),
          },
          ...(activeWin
            ? [
                { id: 'glob-sep-win', separator: true as const },
                {
                  id: 'glob-snap-l',
                  label: 'Snap Window Left',
                  icon: PanelLeftIcon,
                  onSelect: () => snapWindowLeft(activeWin.id),
                },
                {
                  id: 'glob-snap-r',
                  label: 'Snap Window Right',
                  icon: PanelRightIcon,
                  onSelect: () => snapWindowRight(activeWin.id),
                },
                {
                  id: 'glob-max',
                  label: activeWin.maximized ? 'Restore Window' : 'Maximize Window',
                  icon: Maximize2Icon,
                  onSelect: () => toggleMaximizeWindow(activeWin.id),
                },
                {
                  id: 'glob-min',
                  label: 'Minimize Window',
                  icon: Minimize2Icon,
                  onSelect: () => minimizeWindow(activeWin.id),
                },
              ]
            : []),
          { id: 'glob-sep-apps', separator: true },
          {
            id: 'glob-files',
            label: 'Open Files',
            icon: FolderOpenIcon,
            onSelect: () => openAppWindow({ app: 'files' }),
          },
          {
            id: 'glob-assistant',
            label: 'Open Assistant',
            icon: MessageCircleIcon,
            onSelect: () => openAppWindow({ app: 'assistant' }),
          },
          {
            id: 'glob-notepad',
            label: 'New Note in Notepad',
            icon: FileTextIcon,
            onSelect: () => openAppWindow({ app: 'notepad' }),
          },
          {
            id: 'glob-taskview',
            label: `Task View (${windows.length})`,
            icon: LayoutGridIcon,
            shortcut: 'F3',
            onSelect: () => setMissionControlOpen((prev) => !prev),
          },
          { id: 'glob-sep-sys', separator: true },
          {
            id: 'glob-theme',
            label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
            icon: theme === 'dark' ? SunIcon : MoonIcon,
            onSelect: toggleTheme,
          },
          {
            id: 'glob-wallpaper',
            label: 'Personalize Wallpaper…',
            icon: ImageIcon,
            onSelect: handleOpenThemeSelector,
          },
          {
            id: 'glob-settings',
            label: 'Display & Settings…',
            icon: SlidersIcon,
            shortcut: 'Ctrl+,',
            onSelect: () => {
              setSettingsInitialSection('general');
              setIsStartupConfigOpen(true);
            },
          },
        ],
      });
    },
    [
      focusedWindow,
      handleOpenThemeSelector,
      handleReshuffle,
      minimizeWindow,
      openAppWindow,
      snapWindowLeft,
      snapWindowRight,
      theme,
      toggleMaximizeWindow,
      toggleTheme,
      windows.length,
    ]
  );

  const moviesViewElement = useMemo(
    () => (
      <div className="absolute inset-0 flex flex-col min-h-0 h-full w-full overflow-hidden">
        <MovieView
          onActiveMediaChange={setActiveMedia}
          prerollsEnabled={moderation.modState.prerollsEnabled !== false}
          initialSection={movieInitialSection}
        />
      </div>
    ),
    [moderation.modState.prerollsEnabled, movieInitialSection]
  );

  const filesViewElement = useMemo(
    () => (
      <div className="absolute inset-0 flex flex-col min-h-0 h-full w-full overflow-hidden">
        <FileExplorerView
          requestedLocation={filesRequest}
          onOpenInNotepad={handleOpenInNotepadFromFiles}
        />
      </div>
    ),
    [filesRequest, handleOpenInNotepadFromFiles]
  );

  const notepadViewElement = useMemo(
    () => (
      <div className="absolute inset-0 flex flex-col min-h-0 h-full w-full overflow-hidden">
        <NotepadView requestedFile={notepadRequest} />
      </div>
    ),
    [notepadRequest]
  );

  const assistantViewElement = useMemo(
    () => (
      <div className="absolute inset-0 flex flex-col min-h-0 h-full w-full overflow-hidden">
        <AssistantView onNavigateTab={handleTabChange} />
      </div>
    ),
    [handleTabChange]
  );

  const gamesViewElement = useMemo(
    () => (
      <main
        ref={(node) => {
          gamesScrollRef.current = node;
          gamesGenieRef(node);
        }}
        onScroll={(e) => {
          const top = (e.currentTarget as HTMLElement).scrollTop;
          setShowBackToTop((prev) => (top > 480 ? true : top < 360 ? false : prev));
        }}
        className="absolute inset-0 w-full h-full overflow-y-auto"
      >
        {/* Clean sticky single-row workspace bar (solid surface = zero scroll blur lag) */}
        <div className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--background)] px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h1 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--foreground)] truncate">
              {showFavoritesOnly
                ? 'Saved games'
                : searchQuery
                  ? 'Search results'
                  : selectedCategory === 'All'
                    ? greetingLabel
                    : selectedCategory}
            </h1>
            <span className="hidden sm:inline text-xs text-[var(--muted-foreground)] tabular-nums shrink-0">
              {filteredGames.length.toLocaleString()} {filteredGames.length === 1 ? 'game' : 'games'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <GamesToolbar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                selectedLibrary={selectedLibrary}
                onSelectLibrary={handleSelectLibrary}
                showFavoritesOnly={showFavoritesOnly}
                onToggleFavoritesOnly={handleToggleFavoritesOnly}
                savedCount={savedGames.length}
              />
            </div>
          </div>
        </div>

        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-12 pt-5">
          {/* Mobile inline search, saved games & library toolbar */}
          <div className="sm:hidden mb-4">
            <GamesToolbar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedLibrary={selectedLibrary}
              onSelectLibrary={handleSelectLibrary}
              showFavoritesOnly={showFavoritesOnly}
              onToggleFavoritesOnly={handleToggleFavoritesOnly}
              savedCount={savedGames.length}
            />
          </div>

          {/* Clean single-banner Hero Spotlight */}
          {!showFavoritesOnly && !searchQuery && (selectedCategory === 'All' || selectedCategory === 'Featured') && filteredGames.length > 0 && (
            <HeroSpotlight
              featuredGames={filteredGames.slice(0, 5)}
              onPlay={handlePlayGame}
            />
          )}

          {/* Continue playing (Recently Played) shelf */}
          <AnimatePresence initial={false}>
          {!showFavoritesOnly && !searchQuery && selectedCategory === 'All' && recentGames.length > 0 && (
            <motion.section
              key="games-continue-playing-shelf"
              aria-label="Continue playing"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8, scale: 0.985, transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] } }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="mb-8 space-y-3 overflow-hidden"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-950 dark:text-white">
                  Continue playing
                </h2>
                <button
                  type="button"
                  onClick={handleClearRecentGames}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <div className="flex items-stretch gap-3 overflow-x-auto scrollbar-none pb-1 -mx-1 px-1">
                <AnimatePresence mode="popLayout" initial={false}>
                {recentGames.slice(0, 10).map((game) => {
                  const thumb = game.resolvedCover || game.fallbackCover || game.localCover || game.cover;
                  return (
                    <motion.div
                      key={`recent-${game.id}`}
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
                      className="group relative shrink-0 w-[210px] sm:w-[228px] rounded-lg bg-[var(--card)] hover:bg-[var(--secondary)] border border-[var(--border)] hover:border-[var(--brand-blue)]/40 hover:-translate-y-0.5 transition-[background-color,border-color,transform] duration-150 ease-out will-change-transform"
                    >
                      <button
                        type="button"
                        onClick={() => handlePlayGame(game)}
                        className="press w-full h-full flex items-center gap-3 p-2 pr-9 cursor-pointer text-left"
                      >
                        <div className="w-14 h-11 rounded-md overflow-hidden bg-zinc-200 dark:bg-zinc-900 shrink-0">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={game.name}
                              loading="eager"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transition-transform duration-150 group-hover:scale-[1.04]"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-zinc-400">
                              <Gamepad2 className="w-4 h-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium text-zinc-900 dark:text-white truncate group-hover:text-[var(--brand-blue)] transition-colors">
                            {game.name}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {game.category || 'Recent'}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveRecentGame(game.id);
                        }}
                        aria-label={`Remove ${game.name} from Continue playing`}
                        title="Remove from Continue playing"
                        className="press absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:bg-rose-500 hover:text-white active:scale-90 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-[opacity,background-color,transform] duration-150 cursor-pointer"
                      >
                        <XIcon className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              </div>
            </motion.section>
          )}
          </AnimatePresence>

          {/* Saved by you shelf */}
          {!searchQuery && selectedCategory === 'All' && savedGames.length > 0 && (
            <section aria-label="Saved games" className="mb-8 space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-950 dark:text-white">
                  Saved by you
                </h2>
                <button
                  type="button"
                  onClick={() => handleSelectCategory('Favorites')}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white transition-colors cursor-pointer"
                >
                  View all
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-5">
                {savedGames.slice(0, 6).map((game, i) => (
                  <GameCard
                    key={`saved-${game.id}`}
                    game={game}
                    index={i}
                    onPlay={handlePlayGame}
                    onToggleFavorite={handleToggleFavorite}
                    onContextMenu={handleGameCardContextMenu}
                    isFavorite={true}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Categories, Sorting & Grid Density */}
          <div ref={categoryBarRef} className="mb-7 sm:mb-8">
            <CategoryFilter
              selectedCategory={selectedCategory}
              onSelectCategory={handleSelectCategory}
              sortBy={sortBy}
              onSortChange={handleSortChange}
              onReshuffle={handleReshuffle}
              categoryCounts={categoryCounts}
              density={gridDensity}
              onDensityChange={setGridDensity}
            />
          </div>

          {/* Search status */}
          {searchQuery && (
            <div className="mb-5 flex items-center justify-between gap-3 py-2 border-b border-[var(--border)]">
              <div className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]">
                <Search className="w-4 h-4 text-[var(--brand-blue)] shrink-0" />
                <span>
                  <strong className="font-semibold text-[var(--foreground)] tabular-nums">
                    {filteredGames.length.toLocaleString()}
                  </strong>{' '}
                  {filteredGames.length === 1 ? 'game' : 'games'} matching &ldquo;{searchQuery}&rdquo;
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer px-2.5 py-1 rounded-lg hover:bg-[var(--secondary)] transition-colors shrink-0"
              >
                Clear search
              </button>
            </div>
          )}

          {/* Empty State */}
          {filteredGames.length === 0 ? (
            <div className="py-12 max-w-md mx-auto">
              <EmptyStatePanel
                icon={Gamepad2}
                title={showFavoritesOnly ? 'No saved games yet' : 'No matching games'}
                description={
                  showFavoritesOnly
                    ? 'Tap the heart on any game to keep it right here.'
                    : searchQuery
                      ? `Nothing matched "${searchQuery}". Try another title or browse the full catalog.`
                      : 'Try another category or switch libraries.'
                }
                actionLabel={`Browse all ${libraryGames.length} games`}
                onAction={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                  setShowFavoritesOnly(false);
                }}
              />
            </div>
          ) : (
            /* Game Grid — supports Comfortable & Compact densities */
            <div
              className={
                gridDensity === 'compact'
                  ? 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-x-3 gap-y-5'
                  : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-7 sm:gap-x-5 sm:gap-y-8'
              }
            >
              {visibleGames.map((game, index) => (
                <GameCard
                  key={game.id}
                  game={game}
                  index={index}
                  onPlay={handlePlayGame}
                  onToggleFavorite={handleToggleFavorite}
                  onContextMenu={handleGameCardContextMenu}
                  isFavorite={favoriteSet.has(game.id)}
                />
              ))}
            </div>
          )}

          {/* Load More Pagination & Auto-Scroll Sentinel */}
          {hasMore && (
            <div ref={loadMoreSentinelRef} className="mt-10 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setVisibleCount((prev) =>
                    Math.min(filteredGames.length, prev + (IS_PERF_LITE ? 32 : 72))
                  )
                }
                className="h-9 px-5 rounded-lg text-sm"
              >
                <span>Load more</span>
                <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
                  {visibleCount} / {filteredGames.length}
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--muted-foreground)]" />
              </Button>
              {!IS_PERF_LITE && (
                <Button
                  type="button"
                  onClick={() => setVisibleCount(filteredGames.length)}
                  className="h-9 px-5 rounded-lg text-sm"
                >
                  Show all
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Minimal Footer */}
        <footer className="mt-8 border-t border-[var(--border)] py-6 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-6">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--muted-foreground)]">
              <button
                type="button"
                onClick={handleGoHome}
                className="flex items-center gap-2 cursor-pointer opacity-80 hover:opacity-100 transition-opacity"
              >
                <FrostHubLogo size="sm" />
              </button>
              <div>&copy; {new Date().getFullYear()} {seasonalBrand.name}</div>
            </div>
          </div>
        </footer>
      </main>
    ),
    [
      showFavoritesOnly,
      searchQuery,
      selectedCategory,
      greetingLabel,
      filteredGames,
      selectedLibrary,
      handleSelectLibrary,
      handleToggleFavoritesOnly,
      savedGames,
      handlePlayGame,
      recentGames,
      handleClearRecentGames,
      handleRemoveRecentGame,
      handleSelectCategory,
      handleToggleFavorite,
      handleGameCardContextMenu,
      sortBy,
      handleSortChange,
      handleReshuffle,
      categoryCounts,
      gridDensity,
      libraryGames.length,
      visibleGames,
      hasMore,
      visibleCount,
      handleGoHome,
    ]
  );

  const renderAppViewContent = useCallback(
    (app: AppTab, tabVisibleOnScreen: boolean) => {
      if (app === 'chat') {
        return (
          <div className="absolute inset-0 flex flex-col min-h-0 h-full w-full overflow-hidden">
            <ChatView
              globalChat={globalChat}
              initialChannel={targetChatChannel}
              canModerate={moderation.isModerator || moderation.isAdmin || moderation.isHeadAdmin}
              modState={moderation.modState}
            />
          </div>
        );
      }
      if (app === 'assistant') {
        return assistantViewElement;
      }
      if (app === 'mod' && (moderation.isModerator || moderation.isAdmin || moderation.isHeadAdmin)) {
        return (
          <div className="absolute inset-0 flex flex-col min-h-0 h-full w-full overflow-hidden">
            <ModPanelView
              isHeadAdmin={moderation.isHeadAdmin}
              isAdmin={moderation.isAdmin}
              currentUserId={globalChat.currentUser.id}
              currentUsername={frostedAccount?.username || globalChat.currentUser.username}
              userRank={moderation.userRank}
              privileges={moderation.privileges}
              modState={moderation.modState}
              onlineUsers={globalChat.users}
              onOpenRanksTab={handleOpenRanksTab}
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
          </div>
        );
      }
      if (app === 'ranks' && (moderation.isAdmin || moderation.isHeadAdmin)) {
        return (
          <div className="absolute inset-0 flex flex-col min-h-0 h-full w-full overflow-hidden">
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
          </div>
        );
      }
      if (app === 'movies') {
        return moviesViewElement;
      }
      if (app === 'music') {
        return (
          <div className="absolute inset-0 flex flex-col min-h-0 h-full w-full overflow-hidden">
            <MusicView
              isActive={tabVisibleOnScreen}
              onReturnToMusic={handleReturnToMusic}
              onActiveTrackChange={setActiveMusicTrack}
              requestedSection={musicRequest}
              onSectionChange={handleMusicSectionChange}
            />
          </div>
        );
      }
      if (app === 'files') {
        return filesViewElement;
      }
      if (app === 'notepad') {
        return notepadViewElement;
      }
      if (app === 'games') {
        return gamesViewElement;
      }
      return null;
    },
    [
      globalChat,
      targetChatChannel,
      moderation,
      frostedAccount?.username,
      handleOpenRanksTab,
      assistantViewElement,
      moviesViewElement,
      handleReturnToMusic,
      musicRequest,
      handleMusicSectionChange,
      filesViewElement,
      notepadViewElement,
      gamesViewElement,
    ]
  );

  return (
      <AnimateUIProvider tempo={1}>
      <MotionConfig reducedMotion="never" transition={globalMotionTransition}>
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
          const cleanDisabled = sanitizeDisabledTabs(newDisabled);
          const safeDefault = getFirstVisibleTab(cleanDisabled, newDefault);
          setDisabledTabs(cleanDisabled);
          try {
            localStorage.setItem('frosthub_startup_configured', 'true');
            localStorage.setItem('frosthub_default_startup_tab', safeDefault);
            localStorage.setItem('frosthub_disabled_tabs', JSON.stringify(cleanDisabled));
          } catch {}
          setCurrentTab(safeDefault);
          setIsStartupConfigOpen(false);
        }}
        onComplete={(session) => {
          if (session) setFrostedAccount(session);
          try {
            localStorage.setItem('frosthub_startup_configured', 'true');
          } catch {}
          setShowWelcomeOnboarding(false);
        }}
      />
      <AppCanvasBackground themeConfig={themeConfig} isDark={theme === 'dark'} />
      {isMobileMode ? (
        <div className="relative z-10 h-full h-[100dvh] max-h-[100dvh] overflow-hidden font-sans selection:bg-[var(--brand-blue)] selection:text-white">
          <MobileShell
            currentTab={currentTab}
            disabledTabs={effectiveNavDisabledTabs}
            theme={theme}
            isModerator={moderation.isModerator}
            isAdmin={moderation.isAdmin}
            isHeadAdmin={moderation.isHeadAdmin}
            activeMusicTrack={activeMusicTrack}
            onlineCount={globalChat.users?.length || 0}
            onSelectTab={(tab) => {
              if (activeGame) setActiveGame(null);
              if (activeMedia) setActiveMedia(null);
              if (!canOpenTab(tab)) return;
              setCurrentTab(tab);
            }}
            onOpenSearch={() => setIsCommandOpen(true)}
            onToggleTheme={toggleTheme}
            onOpenSettings={() => {
              setSettingsInitialSection('general');
              setIsStartupConfigOpen(true);
            }}
            onSwitchToDesktop={() => {
              setLayoutMode('desktop');
              openAppWindow({ app: currentTab });
            }}
            renderContent={(app) => (
              <ErrorBoundary
                resetKey={app}
                fallback={() => (
                  <div className="flex-1 h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
                    <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
                      This view ran into an issue
                    </h2>
                    <button
                      type="button"
                      onClick={() => setCurrentTab(getFirstVisibleTab(effectiveNavDisabledTabs))}
                      className="press px-5 h-10 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold cursor-pointer"
                    >
                      Go back
                    </button>
                  </div>
                )}
              >
                <GenieTab key={app} appId={app}>
                  {renderAppViewContent(app, true)}
                </GenieTab>
              </ErrorBoundary>
            )}
          />
          <AnimatePresence>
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
          </AnimatePresence>
        </div>
      ) : (
      <div
        onContextMenu={handleGlobalContextMenu}
        className="relative z-10 text-[var(--foreground)] flex flex-col font-sans selection:bg-[var(--brand-blue)] selection:text-white overflow-hidden bg-transparent h-[100dvh] max-h-[100dvh]"
      >
        <MacMenuBar
          {...navProps}
          windows={windows}
          focusedWindowId={focusedWindowId}
          activeMusicTrack={activeMusicTrack}
          onFocusWindow={focusWindow}
          onOpenApp={openAppWindow}
          onMinimizeWindow={minimizeWindow}
          onCloseWindow={closeWindow}
          onCloseAllWindows={closeAllWindows}
          onShowDesktop={showDesktop}
          onTileWindows={tileWindows}
          onCascadeWindows={cascadeWindows}
          onSnapWindowLeft={snapWindowLeft}
          onSnapWindowRight={snapWindowRight}
          onToggleMissionControl={handleToggleMissionControl}
          onToggleMaximizeFocused={handleToggleMaximizeFocused}
        />

        <div className="relative flex-1 min-w-0 min-h-0 flex items-center justify-center overflow-hidden">
          {/* Clean Desktop Wallpaper Surface & Right-Click Context Menu */}
          <MacDesktopCanvas
            availableApps={visibleAppEntries}
            windows={windows}
            activeMusicTrack={activeMusicTrack}
            onOpenApp={openAppWindow}
            onOpenSettings={handleOpenSettingsGeneral}
            onOpenWallpaper={handleOpenThemeSelector}
            onToggleTheme={toggleTheme}
            theme={theme}
            drapeBackground={themeConfig.bgMode === 'drape'}
            onTileWindows={tileWindows}
            onCascadeWindows={cascadeWindows}
            onShowDesktop={showDesktop}
            onToggleMissionControl={handleToggleMissionControl}
            onRefreshDesktop={handleReshuffle}
            hiddenDockIds={hiddenDockIds}
            onRestoreDockItems={handleRestoreDockItems}
            favoriteGames={savedGames}
            onPlayGame={handlePlayGame}
            isAdmin={moderation.isAdmin}
            isHeadAdmin={moderation.isHeadAdmin}
          />

          {/* Multi-Window Layer: simultaneous standalone draggable & resizable OS windows */}
          <AnimatePresence>
            {windows.map((win) => (
              <DesktopWindowSlot
                key={win.id}
                win={win}
                focused={win.id === focusedWindowId}
                isAdmin={moderation.isAdmin}
                isHeadAdmin={moderation.isHeadAdmin}
                onFocusById={focusWindow}
                onCloseById={closeWindow}
                onMinimizeById={minimizeWindow}
                onToggleMaximizeById={toggleMaximizeWindow}
                onSnapLeftById={snapWindowLeft}
                onSnapRightById={snapWindowRight}
                onMoveCommitById={handleMoveWindowCommit}
                onResizeCommitById={handleResizeWindowCommit}
                onTitlebarContextMenuByWin={handleTitlebarContextMenuByWin}
                onFallbackOpenGames={handleOpenGamesFallback}
                renderContent={renderAppViewContent}
              />
            ))}
          </AnimatePresence>
        </div>

      {/* Floating Back to Top pill */}
      <ScrollToTopPill
        visible={Boolean(windowOpen && !windowMinimized && currentTab === 'games' && showBackToTop && !activeGame)}
        onClick={() => gamesScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6 right-4 sm:right-6 z-[400]"
      />

      {/* Game Player Modal */}
      <AnimatePresence>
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
      </AnimatePresence>

      <MacMissionControl
        open={missionControlOpen}
        windows={windows}
        availableApps={visibleAppEntries}
        isAdmin={moderation.isAdmin}
        isHeadAdmin={moderation.isHeadAdmin}
        onClose={handleCloseMissionControl}
        onSelectWindow={focusWindow}
        onCloseWindow={closeWindow}
        onOpenApp={openAppWindow}
        onTileWindows={tileWindows}
        onCascadeWindows={cascadeWindows}
        onShowDesktop={showDesktop}
      />

      <MacAppDock
        {...navProps}
        windows={windows}
        focusedWindowId={focusedWindowId}
        hidden={windowOpen && !windowMinimized && windowMaximized}
        allGames={allGames}
        favoriteGameIds={favorites}
        dockOrder={dockOrder}
        hiddenDockIds={hiddenDockIds}
        dockEditMode={dockEditMode}
        onSetDockEditMode={setDockEditMode}
        onUpdateDockOrder={setDockOrder}
        onRemoveDockItem={handleRemoveDockItem}
        onRestoreDockItems={handleRestoreDockItems}
        onResetDockOrder={handleResetDockOrder}
        onPlayGame={handlePlayGameFromDock}
        onToggleFavoriteGame={handleToggleFavorite}
        onDockAppClick={handleDockAppClick}
        onOpenApp={openAppWindow}
        onToggleMissionControl={handleToggleMissionControl}
        onOpenContextMenu={setGlobalCtxMenu}
        onSnapWindowLeft={snapWindowLeft}
        onSnapWindowRight={snapWindowRight}
        onMinimizeWindow={minimizeWindow}
        onCloseWindow={closeWindow}
        onShowDesktop={showDesktop}
      />

      </div>
      )}

      {/* Global Voice Audio Engine - Stays mounted across all tabs and modes */}
      <VoiceAudioEngine 
        remoteStreams={globalChat.remoteStreams}
        remoteScreenAudioStreams={globalChat.remoteScreenAudioStreams}
        isDeafened={globalChat.isDeafened}
      />

      {/* Persistent Voice Session Overlay - visible if in voice while Chat window is hidden or minimized */}
      <AnimatePresence>
        {globalChat.isInVideo && !isChatWindowVisible && (
          <PersistentVoiceDock
            key="persistent-voice-dock"
            globalChat={globalChat}
            onMaximizeToVoice={() => {
              setActiveGame(null);
              globalChat.setActiveChannel('video-general');
              setTargetChatChannel('video-general');
              if (isMobileMode) {
                if (canOpenTab('chat')) setCurrentTab('chat');
              } else {
                openAppWindow({ app: 'chat' });
              }
            }}
          />
        )}
      </AnimatePresence>

      {/* Unified System Settings Modal (General, Appearance, Wallpaper, Typography, Cloaking) */}
      {(hasOpenedThemeModal || isThemeModalOpen || (isStartupConfigOpen && !showWelcomeOnboarding)) && (
        <SystemSettingsModal
          isOpen={isThemeModalOpen || (isStartupConfigOpen && !showWelcomeOnboarding)}
          initialSection={settingsInitialSection}
          frostedAccount={frostedAccount}
          onProfileUpdated={({ username, avatarColor, avatarUrl }) => {
            globalChat.setCurrentUser((prev: any) => ({
              ...prev,
              username,
              avatar_color: avatarColor,
              avatar_url: avatarUrl,
            }));
            if (typeof globalChat.syncUserProfile === 'function') {
              void globalChat.syncUserProfile({
                username,
                avatar_color: avatarColor,
                avatar_url: avatarUrl,
              });
            } else {
              globalChat.updateUser({
                username,
                avatar_color: avatarColor,
                avatar_url: avatarUrl,
              });
            }
            globalChat.registerUser({
              ...globalChat.currentUser,
              username,
              avatar_color: avatarColor,
              avatar_url: avatarUrl,
            });
          }}
          onClose={() => {
            handleCloseThemeModal();
            setIsStartupConfigOpen(false);
          }}
          config={themeConfig}
          onUpdateConfig={updateThemeConfig}
          onResetTheme={resetTheme}
          theme={theme}
          onToggleTheme={toggleTheme}
          cloak={cloak}
          currentTab={currentTab}
          disabledTabs={disabledTabs}
          mobileMode={isMobileMode}
          onToggleMobileMode={
            isDesktopDevice
              ? undefined
              : (enabled) => {
                  setLayoutMode(enabled ? 'mobile' : 'desktop');
                  if (!enabled) {
                    openAppWindow({ app: currentTab });
                  }
                }
          }
          onSavePreferences={(newDefault, newDisabled) => {
            const cleanDisabled = sanitizeDisabledTabs(newDisabled);
            const safeDefault = getFirstVisibleTab(cleanDisabled, newDefault);
            setDisabledTabs(cleanDisabled);
            try {
              localStorage.setItem('frosthub_startup_configured', 'true');
              localStorage.setItem('frosthub_default_startup_tab', safeDefault);
              localStorage.setItem('frosthub_disabled_tabs', JSON.stringify(cleanDisabled));
            } catch {}
            setCurrentTab(safeDefault);
            if (frostedAccount && !String(frostedAccount.uid || '').startsWith('guest_')) {
              void updateFrostedAccountPreferences({
                defaultTab: safeDefault,
                disabledTabs: cleanDisabled,
                setupCompleted: true,
              });
            }
          }}
        />
      )}

      <MobileModePrompt
        open={showMobilePrompt}
        onSwitchToMobile={() => setLayoutMode('mobile')}
        onStayDesktop={() => setLayoutMode('desktop')}
      />
      <ModerationOverlay
        currentUserId={globalChat.currentUser.id}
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
        onOpenChatChannel={(ch) => {
          globalChat.setActiveChannel(ch);
          setTargetChatChannel(ch);
          if (isMobileMode) {
            if (canOpenTab('chat')) setCurrentTab('chat');
          } else {
            openAppWindow({ app: 'chat' });
          }
        }}
        onOpenFilesLocation={(folderId, entryId) => {
          setFilesRequest({
            folderId,
            highlightId: entryId,
            nonce: Date.now(),
          });
          if (isMobileMode) {
            if (canOpenTab('files')) setCurrentTab('files');
          } else {
            openAppWindow({ app: 'files' });
          }
        }}
      />
      {!isMobileMode && <CustomCursor />}
      <WindowsContextMenu menu={globalCtxMenu} onClose={() => setGlobalCtxMenu(null)} />
      <CommandPalette
        open={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        games={allGames}
        recentGames={recentGames}
        onPlayGame={(g) => {
          if (isMobileMode) {
            if (canOpenTab('games')) setCurrentTab('games');
          } else {
            openAppWindow({ app: 'games' });
          }
          handlePlayGame(g);
        }}
        onNavigateTab={(tab) => {
          if (isMobileMode) {
            if (canOpenTab(tab)) setCurrentTab(tab);
          } else {
            openAppWindow({ app: tab });
          }
        }}
        onRandomGame={() => {
          if (isMobileMode) {
            if (canOpenTab('games')) setCurrentTab('games');
          } else {
            openAppWindow({ app: 'games' });
          }
          handleRandomGame();
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenThemeSelector={handleOpenThemeSelector}
        onOpenStartupConfig={() => setIsStartupConfigOpen(true)}
        disabledTabs={effectiveNavDisabledTabs}
      />
    </MotionConfig>
    </AnimateUIProvider>
  );
}
