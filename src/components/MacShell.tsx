"use client";

import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { cn } from '../lib/utils';
import { FrostedSnowflake } from './FrostHubLogo';
import { getSeasonalBrand } from '../utils/seasonalBrand';
import { AnimatePresence, motion, useMotionValue, animate } from 'motion/react';
import {
  GENIE_MINIMIZE_EASE,
  GENIE_RESTORE_EASE,
  computeGenieFrame,
  computeGenieMetrics,
  getVisibleDockIconRect,
} from '../utils/genieAnimation';
import {
  Check,
  Compass,
  Crown,
  Download,
  FileArchive,
  File as FileIcon,
  FileAudio,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  Gamepad2,
  Grid2x2,
  Heart,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Library,
  LucideIcon,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  Moon,
  Music,
  PanelLeft,
  PanelRight,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Sliders,
  SlidersHorizontal,
  Star,
  Sun,
  Trash2,
  Tv,
  Upload,
  User,
  UserCog,
  X,
} from 'lucide-react';
import {
  SYSTEM_FOLDER_IDS,
  cleanupLegacyDesktopWelcomeSeeds,
  createFolder,
  createTextFile,
  deleteEntries,
  exportEntryToDevice,
  listAllEntries,
  renameEntry,
  subscribeFileSystem,
  uploadFilesToExplorer,
  type OSFileEntry,
} from '../services/osFileSystem';
import { FrostHubLogo } from './FrostHubLogo';
import { DeviceStatusWidget } from './DeviceStatusWidget';
import { MorphingDockWidget } from './MorphingDockWidget';
import { FloatingDock, type FloatingDockItem } from './ui/floating-dock';
import { WindowsContextMenu, type WindowsContextMenuState } from './WindowsContextMenu';
import { Separator } from './ui/separator';
import DrapeBackground from './ui/drape-background';
import ProfileDropdown, {
  type Account as DropdownAccount,
  type ProfileMenuItem,
} from './ui/profile-dropdown';
import {
  AnimatedTooltip,
  BackgroundGradient,
  FocusCards,
  HoverEffect,
  MagneticButton,
  type FocusCardItem,
  type HoverEffectItem,
} from './aceternity';
import { popoverVariants } from '../utils/animations';
import { isAlwaysEnabledTab } from '../utils/tabVisibility';
import type { AppTab, NavigationProps } from './AppSidebar';
import type { GameItem } from '../types/game';

export interface OSWindowTab {
  id: string;
  app: AppTab;
  section?: string;
}

export interface OSWindow {
  id: string;
  tabs: OSWindowTab[];
  activeTabId: string;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  pos: { x: number; y: number };
  size: { w: number; h: number };
  layoutNonce: number;
}

export interface AppLaunchRequest {
  app: AppTab;
  musicSection?: 'discover' | 'library';
  /** When opening the Files app, jump straight to this folder/entry. */
  filesFolderId?: string;
  filesHighlightId?: string;
  /** When opening Notepad, immediately load this file entry. */
  notepadEntryId?: string;
  /** Auto-open the highlighted file in the Files preview / viewer. */
  filesAutoOpen?: boolean;
}

interface NavEntry {
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  accent: string;
  description: string;
  modOnly?: boolean;
  adminOnly?: boolean;
}

export const APP_ENTRIES: NavEntry[] = [
  { id: 'games', label: 'Games', shortLabel: 'Games', icon: Gamepad2, accent: '#3b82f6', description: 'Arcade & web games' },
  { id: 'movies', label: 'Movies & TV', shortLabel: 'Movies', icon: Film, accent: '#8b5cf6', description: 'Movies, shows & Live TV' },
  { id: 'music', label: 'Music', shortLabel: 'Music', icon: Music, accent: '#ec4899', description: 'Discover, library & lyrics' },
  { id: 'files', label: 'Files', shortLabel: 'Files', icon: FolderOpen, accent: '#0284c7', description: 'Uploads & downloaded files' },
  { id: 'notepad', label: 'Notepad', shortLabel: 'Notepad', icon: FileText, accent: '#3b82f6', description: 'Text editor & notes' },
  { id: 'chat', label: 'Community', shortLabel: 'Chat', icon: MessageSquare, accent: '#10b981', description: 'Chat & voice rooms' },
  { id: 'assistant', label: 'Assistant', shortLabel: 'Assistant', icon: MessageCircle, accent: '#f59e0b', description: 'Quick answers & help' },
  { id: 'mod', label: 'Moderation', shortLabel: 'Mod', icon: Shield, accent: '#ef4444', description: 'Moderation tools', modOnly: true },
];

export function getAppMeta(tab: AppTab, isAdmin?: boolean, isHeadAdmin?: boolean): NavEntry {
  if (tab === 'ranks') {
    return { id: 'ranks', label: 'Ranks', shortLabel: 'Ranks', icon: UserCog, accent: '#eab308', description: 'Roles & permissions', adminOnly: true };
  }
  const base = APP_ENTRIES.find((e) => e.id === tab) || APP_ENTRIES[0];
  if (tab === 'mod' && (isAdmin || isHeadAdmin)) {
    return { ...base, label: 'Admin', shortLabel: 'Admin' };
  }
  return base;
}

export function getTabTitle(tab: AppTab, isAdmin?: boolean, isHeadAdmin?: boolean): string {
  return getAppMeta(tab, isAdmin, isHeadAdmin).label;
}

export function getWindowTabDisplayTitle(
  tab: OSWindowTab,
  isAdmin?: boolean,
  isHeadAdmin?: boolean
): string {
  const base = getAppMeta(tab.app, isAdmin, isHeadAdmin).shortLabel;
  if (tab.app === 'music' && tab.section) {
    return `${base} · ${tab.section}`;
  }
  return base;
}

export function getVisibleEntries(
  disabledTabs: AppTab[] = [],
  isModerator = false,
  isAdmin = false,
  isHeadAdmin = false
): NavEntry[] {
  return APP_ENTRIES.filter((item) => {
    if (isAlwaysEnabledTab(item.id)) return true;
    if (item.adminOnly) return isAdmin || isHeadAdmin;
    if (item.modOnly) return isModerator || isAdmin || isHeadAdmin;
    return !disabledTabs.includes(item.id);
  });
}

function getRankLabel(userRank?: NavigationProps['userRank']): string | null {
  if (userRank === 'head_admin') return 'Head admin';
  if (userRank === 'admin') return 'Admin';
  if (userRank === 'moderator') return 'Mod';
  if (userRank === 'peasant') return 'Member';
  return null;
}

// Platform-accurate modifier label for menu shortcuts and tooltips.
const IS_APPLE_PLATFORM =
  typeof navigator !== 'undefined' &&
  (/Mac|iPhone|iPad|iPod/i.test(navigator.platform || '') ||
    /Mac OS X|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
const MOD_KEY = IS_APPLE_PLATFORM ? '⌘' : 'Ctrl+';

function useLiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let intervalId: number | undefined;
    const tick = () => setNow(new Date());
    // Align the first update to the exact minute boundary, then tick every minute,
    // and resync immediately when the tab becomes visible again.
    const msToNextMinute = 60_000 - (Date.now() % 60_000);
    const timeoutId = window.setTimeout(() => {
      tick();
      intervalId = window.setInterval(tick, 60_000);
    }, msToNextMinute + 40);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId) window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  const timeStr = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const shortDateStr = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const fullDateStr = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  return { timeStr, shortDateStr, fullDateStr };
}

interface MacMenuBarProps extends NavigationProps {
  windows: OSWindow[];
  focusedWindowId: string | null;
  activeMusicTrack: { title: string; artist: string; cover?: string | null } | null;
  onFocusWindow: (windowId: string) => void;
  onOpenApp: (req: AppLaunchRequest) => void;
  onMinimizeWindow: (windowId: string) => void;
  onCloseWindow: (windowId: string) => void;
  onCloseAllWindows: () => void;
  onShowDesktop: () => void;
  onTileWindows: () => void;
  onCascadeWindows: () => void;
  onSnapWindowLeft?: (windowId: string) => void;
  onSnapWindowRight?: (windowId: string) => void;
  onToggleMissionControl: () => void;
  onToggleMaximizeFocused: () => void;
}

type OpenMenuId = 'frosted' | 'file' | 'view' | 'window' | 'control' | null;

/**
 * Authentic top menu bar (28px) with interactive menus, live clock, and Control Center popover.
 */
export const MacMenuBar: React.FC<MacMenuBarProps> = React.memo((props) => {
  const {
    theme,
    onToggleTheme,
    onOpenThemeSelector,
    onOpenStartupConfig,
    onOpenProfileSettings,
    onOpenCommandPalette,
    disabledTabs = [],
    frostedAccount,
    onOpenAuthModal,
    onFrostedSignOut,
    isModerator = false,
    isAdmin = false,
    isHeadAdmin = false,
    userRank,
    windows,
    focusedWindowId,
    activeMusicTrack,
    onFocusWindow,
    onOpenApp,
    onMinimizeWindow,
    onCloseWindow,
    onCloseAllWindows,
    onShowDesktop,
    onTileWindows,
    onCascadeWindows,
    onSnapWindowLeft,
    onSnapWindowRight,
    onToggleMissionControl,
    onToggleMaximizeFocused,
  } = props;

  const [openMenu, setOpenMenu] = useState<OpenMenuId>(null);
  const barRef = useRef<HTMLElement | null>(null);
  const { timeStr, shortDateStr } = useLiveClock();

  useEffect(() => {
    if (!openMenu) return;
    const onOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const focusedWindow = windows.find((w) => w.id === focusedWindowId && !w.minimized) || null;
  const focusedTab = focusedWindow?.tabs.find((t) => t.id === focusedWindow.activeTabId) || null;
  const activeTitle = focusedTab
    ? getWindowTabDisplayTitle(focusedTab, isAdmin, isHeadAdmin)
    : 'Desktop';
  const visibleApps = getVisibleEntries(disabledTabs, isModerator, isAdmin, isHeadAdmin);
  const openCount = windows.length;
  const rankLabel = getRankLabel(userRank);

  const toggleMenu = (id: OpenMenuId) => setOpenMenu((prev) => (prev === id ? null : id));
  const closeAndRun = (fn: () => void) => {
    setOpenMenu(null);
    fn();
  };

  // Real signed-in account fed into the KokonutUI account menu.
  const dropdownAccounts: DropdownAccount[] = frostedAccount
    ? [
        {
          id: frostedAccount.uid || `acct-${frostedAccount.username}`,
          name: frostedAccount.displayName || frostedAccount.username,
          email: `@${frostedAccount.username}${rankLabel ? ` · ${rankLabel}` : ''}`,
          avatarUrl: frostedAccount.avatarUrl || undefined,
          avatarColor: frostedAccount.avatarColor || undefined,
          plan: rankLabel ?? undefined,
        },
      ]
    : [];

  const accountMenuItems: ProfileMenuItem[] = [
    {
      label: 'Profile',
      icon: <User className="size-4" />,
      onSelect: () =>
        closeAndRun(() => (onOpenProfileSettings ? onOpenProfileSettings() : onOpenStartupConfig())),
    },
    {
      label: 'Wallpaper',
      icon: <ImageIcon className="size-4" />,
      onSelect: () => closeAndRun(onOpenThemeSelector),
    },
    {
      label: 'Settings',
      icon: <Settings className="size-4" />,
      value: `${MOD_KEY},`,
      onSelect: () => closeAndRun(onOpenStartupConfig),
    },
  ];

  const controlQuickApps: HoverEffectItem[] = visibleApps.slice(0, 6).map((entry) => {
    const Icon = entry.icon;
    const isRunning = windows.some((w) => w.tabs.some((t) => t.app === entry.id));
    return {
      id: `cc-${entry.id}`,
      title: entry.shortLabel,
      icon: <Icon />,
      active: isRunning,
      onClick: () => closeAndRun(() => onOpenApp({ app: entry.id })),
    };
  });

  const menuBtnClass = (active: boolean) =>
    `px-2 py-0.5 rounded text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-black/[0.1] dark:bg-white/[0.14] text-zinc-950 dark:text-white'
        : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-zinc-950 dark:hover:text-white'
    }`;

  const menuItemClass =
    'w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--brand-blue)] hover:text-white transition-colors cursor-pointer text-left group/mi';

  return (
    <header
      ref={barRef}
      aria-label="Desktop menu bar"
      className="relative z-[450] h-7 shrink-0 px-2.5 sm:px-3 flex items-center justify-between gap-2 border-b border-black/[0.08] dark:border-white/[0.08] bg-white/88 dark:bg-[#0f1117]/90 backdrop-blur-md text-zinc-900 dark:text-zinc-100 select-none text-[12px]"
    >
      {/* Left: Brand Menu + Active App + Classic Menus */}
      <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
        {/* Frosted Apple-style Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('frosted')}
            aria-haspopup="menu"
            aria-expanded={openMenu === 'frosted'}
            aria-label="Frosted menu"
            className={`px-1.5 py-0.5 rounded flex items-center shrink-0 cursor-pointer transition-colors ${
              openMenu === 'frosted'
                ? 'bg-black/[0.1] dark:bg-white/[0.14]'
                : 'hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
            }`}
          >
            <FrostHubLogo size="sm" />
          </button>

          <AnimatePresence>
            {openMenu === 'frosted' && (
              <motion.div
                role="menu"
                variants={popoverVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="absolute left-0 top-full mt-1 w-52 p-1.5 rounded-xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#171a23]/95 backdrop-blur-md shadow-xl z-[500]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => closeAndRun(onOpenStartupConfig)}
                  className={menuItemClass}
                >
                  <span>System Settings…</span>
                  <span className="text-[10.5px] opacity-60">{MOD_KEY},</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => closeAndRun(onOpenThemeSelector)}
                  className={menuItemClass}
                >
                  <span>Change Wallpaper…</span>
                </button>
                <Separator className="my-1" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => closeAndRun(onToggleMissionControl)}
                  className={menuItemClass}
                >
                  <span>Mission Control</span>
                  <span className="text-[10.5px] opacity-60">F3</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => closeAndRun(onShowDesktop)}
                  className={menuItemClass}
                >
                  <span>Show Desktop</span>
                </button>
                <Separator className="my-1" />
                <button
                  type="button"
                  role="menuitem"
                  disabled={openCount === 0}
                  onClick={() => closeAndRun(onCloseAllWindows)}
                  className={`${menuItemClass} disabled:opacity-40 disabled:pointer-events-none`}
                >
                  <span>Close All Windows</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Active App / Window Name */}
        <button
          type="button"
          onClick={() => (focusedWindow ? toggleMenu('window') : onToggleMissionControl())}
          className="px-1.5 py-0.5 font-semibold tracking-tight text-zinc-950 dark:text-white truncate cursor-pointer text-[12px] max-w-[140px] sm:max-w-[220px] whitespace-nowrap"
        >
          {activeTitle}
        </button>

        {/* Desktop Classic Menus */}
        <nav aria-label="Menu bar" className="hidden md:flex items-center gap-0.5 ml-0.5">
          {/* File Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('file')}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'file'}
              className={menuBtnClass(openMenu === 'file')}
            >
              File
            </button>
            <AnimatePresence>
              {openMenu === 'file' && (
                <motion.div
                  role="menu"
                  variants={popoverVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="absolute left-0 top-full mt-1 w-56 p-1.5 rounded-xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#171a23]/95 backdrop-blur-md shadow-xl z-[500]"
                >
                  <div className="px-2.5 py-1 text-[10.5px] font-semibold text-zinc-400 dark:text-zinc-500">
                    Open Window
                  </div>
                  {visibleApps.map((entry) => {
                    const Icon = entry.icon;
                    return (
                      <button
                        key={`file-open-${entry.id}`}
                        type="button"
                        role="menuitem"
                        onClick={() => closeAndRun(() => onOpenApp({ app: entry.id }))}
                        className={menuItemClass}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="w-3.5 h-3.5 opacity-75" />
                          <span>{entry.label}</span>
                        </span>
                      </button>
                    );
                  })}
                  <Separator className="my-1" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      closeAndRun(() => onOpenApp({ app: 'music', musicSection: 'discover' }))
                    }
                    className={menuItemClass}
                  >
                    <span className="flex items-center gap-2">
                      <Compass className="w-3.5 h-3.5 opacity-75" />
                      <span>Music — Discover</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      closeAndRun(() => onOpenApp({ app: 'music', musicSection: 'library' }))
                    }
                    className={menuItemClass}
                  >
                    <span className="flex items-center gap-2">
                      <Library className="w-3.5 h-3.5 opacity-75" />
                      <span>Music — Library</span>
                    </span>
                  </button>
                  {focusedWindow && (
                    <>
                      <Separator className="my-1" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => closeAndRun(() => onCloseWindow(focusedWindow.id))}
                        className={menuItemClass}
                      >
                        <span>Close Window</span>
                        <span className="text-[10.5px] opacity-60">{MOD_KEY}W</span>
                      </button>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* View Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('view')}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'view'}
              className={menuBtnClass(openMenu === 'view')}
            >
              View
            </button>
            <AnimatePresence>
              {openMenu === 'view' && (
                <motion.div
                  role="menu"
                  variants={popoverVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="absolute left-0 top-full mt-1 w-52 p-1.5 rounded-xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#171a23]/95 backdrop-blur-md shadow-xl z-[500]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => closeAndRun(onToggleTheme)}
                    className={menuItemClass}
                  >
                    <span>{theme === 'dark' ? 'Light Appearance' : 'Dark Appearance'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => closeAndRun(onToggleMissionControl)}
                    className={menuItemClass}
                  >
                    <span>Mission Control</span>
                    <span className="text-[10.5px] opacity-60">F3</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!focusedWindow}
                    onClick={() => closeAndRun(onToggleMaximizeFocused)}
                    className={`${menuItemClass} disabled:opacity-40 disabled:pointer-events-none`}
                  >
                    <span>{focusedWindow?.maximized ? 'Restore Window' : 'Maximize Window'}</span>
                  </button>
                  <Separator className="my-1" />
                  <button
                    type="button"
                    role="menuitem"
                    disabled={openCount < 2}
                    onClick={() => closeAndRun(onTileWindows)}
                    className={`${menuItemClass} disabled:opacity-40 disabled:pointer-events-none`}
                  >
                    <span>Tile Windows</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={openCount < 2}
                    onClick={() => closeAndRun(onCascadeWindows)}
                    className={`${menuItemClass} disabled:opacity-40 disabled:pointer-events-none`}
                  >
                    <span>Cascade Windows</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Window Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('window')}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'window'}
              className={menuBtnClass(openMenu === 'window')}
            >
              Window{openCount > 0 ? ` (${openCount})` : ''}
            </button>
            <AnimatePresence>
              {openMenu === 'window' && (
                <motion.div
                  role="menu"
                  variants={popoverVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="absolute left-0 top-full mt-1 w-60 p-1.5 rounded-xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#171a23]/95 backdrop-blur-md shadow-xl z-[500]"
                >
                  {focusedWindow && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => closeAndRun(() => onMinimizeWindow(focusedWindow.id))}
                        className={menuItemClass}
                      >
                        <span>Minimize</span>
                        <span className="text-[10.5px] opacity-60">{MOD_KEY}M</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => closeAndRun(onToggleMaximizeFocused)}
                        className={menuItemClass}
                      >
                        <span>{focusedWindow.maximized ? 'Restore Size' : 'Maximize'}</span>
                      </button>
                      {onSnapWindowLeft && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => closeAndRun(() => onSnapWindowLeft(focusedWindow.id))}
                          className={menuItemClass}
                        >
                          <span>Snap Window Left</span>
                        </button>
                      )}
                      {onSnapWindowRight && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => closeAndRun(() => onSnapWindowRight(focusedWindow.id))}
                          className={menuItemClass}
                        >
                          <span>Snap Window Right</span>
                        </button>
                      )}
                      <Separator className="my-1" />
                    </>
                  )}
                  <div className="px-2.5 py-1 text-[10.5px] font-semibold text-zinc-400 dark:text-zinc-500">
                    Open Windows
                  </div>
                  {windows.length === 0 ? (
                    <div className="px-2.5 py-2 text-[11.5px] text-zinc-500 dark:text-zinc-400">
                      No open windows
                    </div>
                  ) : (
                    windows.map((win) => {
                      const tab = win.tabs.find((t) => t.id === win.activeTabId) || win.tabs[0];
                      if (!tab) return null;
                      const label = getWindowTabDisplayTitle(tab, isAdmin, isHeadAdmin);
                      const isFocused = win.id === focusedWindowId && !win.minimized;
                      return (
                        <button
                          key={`win-menu-${win.id}`}
                          type="button"
                          role="menuitem"
                          onClick={() => closeAndRun(() => onFocusWindow(win.id))}
                          className={menuItemClass}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Check
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isFocused ? 'opacity-100' : 'opacity-0'
                              }`}
                            />
                            <span className="truncate">{label}</span>
                          </span>
                          {win.minimized && (
                            <span className="text-[10px] opacity-60 shrink-0">Min</span>
                          )}
                        </button>
                      );
                    })
                  )}
                  <Separator className="my-1" />
                  <div className="px-2.5 py-1 text-[10.5px] font-semibold text-zinc-400 dark:text-zinc-500">
                    Open App
                  </div>
                  <div className="grid grid-cols-2 gap-1 px-1">
                    {visibleApps.slice(0, 6).map((entry) => (
                      <button
                        key={`win-newwin-${entry.id}`}
                        type="button"
                        onClick={() => closeAndRun(() => onOpenApp({ app: entry.id }))}
                        className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-[var(--brand-blue)] hover:text-white transition-colors cursor-pointer truncate text-left"
                      >
                        {entry.shortLabel}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </nav>
      </div>

      {/* Right: Mission Control + Spotlight + Status + Control Center + Clock */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        <AnimatedTooltip label="Mission Control" shortcut="F3" placement="bottom">
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onToggleMissionControl();
            }}
            aria-label="Mission Control"
            className="h-5.5 px-1.5 rounded flex items-center gap-1 text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            {openCount > 0 && (
              <span className="text-[10.5px] font-semibold tabular-nums">{openCount}</span>
            )}
          </button>
        </AnimatedTooltip>

        {onOpenCommandPalette && (
          <AnimatedTooltip label="Spotlight" shortcut={`${MOD_KEY}K`} placement="bottom">
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onOpenCommandPalette();
              }}
              aria-label="Spotlight"
              className="h-5.5 px-1.5 rounded flex items-center text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </AnimatedTooltip>
        )}

        <div className="hidden sm:flex items-center">
          <DeviceStatusWidget placement="bottom-right" />
        </div>

        {/* Control Center & Account Trigger */}
        <div className="relative flex items-center">
          <button
            type="button"
            onClick={() => toggleMenu('control')}
            aria-haspopup="dialog"
            aria-expanded={openMenu === 'control'}
            aria-label="Control Center"
            className={`h-5.5 px-1.5 rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              openMenu === 'control'
                ? 'bg-black/[0.1] dark:bg-white/[0.14] text-zinc-950 dark:text-white'
                : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11.5px] font-medium tabular-nums">
              {shortDateStr}
            </span>
            <span className="text-[11.5px] font-semibold tabular-nums">{timeStr}</span>
          </button>

          <AnimatePresence>
            {openMenu === 'control' && (
              <motion.div
                role="dialog"
                aria-label="Control Center"
                variants={popoverVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="absolute right-0 top-full mt-1.5 w-[312px] z-[520]"
              >
                <BackgroundGradient containerClassName="overflow-visible" className="p-3.5 space-y-3 shadow-2xl">
                  {/* Account Menu (KokonutUI ProfileDropdown wired to the real Frosted account) */}
                  <div className="pb-2 border-b border-black/[0.07] dark:border-white/[0.08]">
                    {frostedAccount ? (
                      <ProfileDropdown
                        accounts={dropdownAccounts}
                        defaultAccountId={dropdownAccounts[0]?.id}
                        items={accountMenuItems}
                        theme={theme}
                        defaultTheme={theme}
                        onThemeChange={(next) => {
                          const resolved: 'light' | 'dark' =
                            next === 'system'
                              ? window.matchMedia('(prefers-color-scheme: dark)').matches
                                ? 'dark'
                                : 'light'
                              : next;
                          if (resolved !== theme) onToggleTheme();
                        }}
                        holdDuration={900}
                        onAddAccount={() => closeAndRun(() => onOpenAuthModal?.('login'))}
                        onSignOut={() => closeAndRun(() => onFrostedSignOut?.())}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => closeAndRun(() => onOpenAuthModal?.('login'))}
                        className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--brand-blue)] hover:underline cursor-pointer"
                      >
                        <User className="w-4 h-4" />
                        <span>Sign in to Frosted</span>
                      </button>
                    )}
                  </div>

                  {/* Quick System Toggles */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onToggleTheme}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.05] hover:border-[var(--brand-blue)]/50 transition-colors cursor-pointer text-left"
                    >
                      <span className="w-7 h-7 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center shrink-0">
                        {theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-zinc-900 dark:text-white truncate">
                          {theme === 'dark' ? 'Dark' : 'Light'}
                        </div>
                        <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400">Appearance</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => closeAndRun(onOpenThemeSelector)}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.05] hover:border-[var(--brand-blue)]/50 transition-colors cursor-pointer text-left"
                    >
                      <span className="w-7 h-7 rounded-full bg-indigo-500 text-white flex items-center justify-center shrink-0">
                        <ImageIcon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-zinc-900 dark:text-white truncate">
                          Wallpaper
                        </div>
                        <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400">Customize</div>
                      </div>
                    </button>
                  </div>

                  {/* Now Playing Mini Strip */}
                  {activeMusicTrack && (
                    <button
                      type="button"
                      onClick={() => closeAndRun(() => onOpenApp({ app: 'music' }))}
                      className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.08] hover:border-[var(--brand-blue)]/45 transition-colors cursor-pointer text-left"
                    >
                      {activeMusicTrack.cover ? (
                        <img
                          src={activeMusicTrack.cover}
                          alt=""
                          className="w-8 h-8 rounded-lg object-cover shrink-0 bg-zinc-200 dark:bg-zinc-800 shadow-sm"
                        />
                      ) : (
                        <span className="w-8 h-8 rounded-full bg-pink-500/18 text-pink-500 flex items-center justify-center shrink-0">
                          <Music className="w-4 h-4" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[12px] font-semibold text-zinc-900 dark:text-white truncate">
                          {activeMusicTrack.title}
                        </div>
                        <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400 truncate">
                          {activeMusicTrack.artist}
                        </div>
                      </div>
                    </button>
                  )}

                  {/* Quick App Launch Grid (Aceternity HoverEffect) */}
                  <div>
                    <div className="flex items-center justify-between mb-1 px-0.5">
                      <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                        Open Apps
                      </span>
                      <button
                        type="button"
                        onClick={() => closeAndRun(onToggleMissionControl)}
                        className="text-[11px] font-medium text-[var(--brand-blue)] hover:underline cursor-pointer"
                      >
                        Overview ({openCount})
                      </button>
                    </div>
                    <HoverEffect items={controlQuickApps} compact layoutId="cc-hover-apps" />
                  </div>

                  {/* Window Arrange + Settings */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/[0.07] dark:border-white/[0.08]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={openCount < 2}
                        onClick={() => closeAndRun(onTileWindows)}
                        className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer"
                      >
                        Tile
                      </button>
                      <button
                        type="button"
                        onClick={() => closeAndRun(onShowDesktop)}
                        className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        Desktop
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => closeAndRun(onOpenStartupConfig)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-black/[0.06] dark:bg-white/[0.1] hover:bg-black/[0.12] dark:hover:bg-white/[0.16] text-zinc-900 dark:text-white cursor-pointer"
                    >
                      <Sliders className="w-3 h-3" />
                      <span>Settings</span>
                    </button>
                  </div>
                </BackgroundGradient>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
});

interface MacWindowProps {
  win: OSWindow;
  focused: boolean;
  isAdmin?: boolean;
  isHeadAdmin?: boolean;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onSnapLeft?: () => void;
  onSnapRight?: () => void;
  onTitlebarContextMenu?: (e: React.MouseEvent) => void;
  onMoveCommit: (pos: { x: number; y: number }) => void;
  onResizeCommit: (size: { w: number; h: number }) => void;
  children: React.ReactNode;
}

/**
 * Draggable, resizable OS window with Windows 11 caption controls, edge-snap zones, and context menus.
 */
export const MacWindow: React.FC<MacWindowProps> = React.memo(({
  win,
  focused,
  isAdmin,
  isHeadAdmin,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onSnapLeft,
  onSnapRight,
  onTitlebarContextMenu,
  onMoveCommit,
  onResizeCommit,
  children,
}) => {
  const windowWrapRef = useRef<HTMLDivElement | null>(null);
  const x = useMotionValue(win.pos.x);
  const y = useMotionValue(win.pos.y);
  const [dragging, setDragging] = useState(false);
  const [snapPreview, setSnapPreview] = useState<'left' | 'right' | 'top' | null>(null);
  const snapPreviewRef = useRef<'left' | 'right' | 'top' | null>(null);
  const [localSize, setLocalSize] = useState(win.size);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null>(null);
  const [resizing, setResizing] = useState(false);

  const activeTab = win.tabs.find((t) => t.id === win.activeTabId) || win.tabs[0];
  const windowMeta = activeTab ? getAppMeta(activeTab.app, isAdmin, isHeadAdmin) : null;
  const WindowIcon = windowMeta?.icon;
  const windowTitle = activeTab
    ? getWindowTabDisplayTitle(activeTab, isAdmin, isHeadAdmin)
    : getSeasonalBrand().name;

  /**
   * Keeps a window's titlebar (its tab strip) on-screen for every layout mode —
   * default placement, Tile, Cascade, Snap and resizing from the north edge.
   * Horizontal/vertical limits match the titlebar drag bounds so committed drag
   * positions are never fought or snapped back.
   */
  const clampWindowPosition = useCallback(
    (posX: number, posY: number, width: number, height: number): { x: number; y: number } => {
      const parentEl = windowWrapRef.current?.parentElement;
      if (!parentEl || typeof window === 'undefined') return { x: posX, y: posY };
      const parentRect = parentEl.getBoundingClientRect();
      const renderedW = Math.min(width, window.innerWidth - 16);
      const renderedH = Math.min(height, window.innerHeight - 108);
      const maxOffsetX = Math.max(0, (parentRect.width + renderedW) / 2 - 80);
      const minY = (renderedH - parentRect.height) / 2;
      const maxY = Math.max(minY, (parentRect.height + renderedH) / 2 - 44);
      return {
        x: Math.max(-maxOffsetX, Math.min(maxOffsetX, posX)),
        y: Math.max(minY, Math.min(maxY, posY)),
      };
    },
    []
  );

  // Sync external layout changes (Tile, Cascade, Snap Left/Right, Maximize/Restore) smoothly
  useEffect(() => {
    const applyLayout = () => {
      if (win.maximized) {
        if (Math.abs(x.get()) > 0.5) animate(x, 0, { type: 'spring', stiffness: 420, damping: 36 });
        else x.set(0);
        if (Math.abs(y.get()) > 0.5) animate(y, 0, { type: 'spring', stiffness: 420, damping: 36 });
        else y.set(0);
        return;
      }
      const target = clampWindowPosition(win.pos.x, win.pos.y, win.size.w, win.size.h);
      if (Math.abs(x.get() - target.x) > 0.5) {
        animate(x, target.x, { type: 'spring', stiffness: 420, damping: 36 });
      } else {
        x.set(target.x);
      }
      if (Math.abs(y.get() - target.y) > 0.5) {
        animate(y, target.y, { type: 'spring', stiffness: 420, damping: 36 });
      } else {
        y.set(target.y);
      }
    };

    applyLayout();
    if (!win.maximized) setLocalSize(win.size);

    // Keep the titlebar on-screen if the browser viewport is resized while the window stays open.
    window.addEventListener('resize', applyLayout);
    return () => window.removeEventListener('resize', applyLayout);
  }, [
    win.maximized,
    win.layoutNonce,
    win.pos.x,
    win.pos.y,
    win.size.w,
    win.size.h,
    x,
    y,
    clampWindowPosition,
  ]);

  const handleTitlebarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    onFocus();
    if (win.maximized) return;
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const curX = x.get();
    const curY = y.get();
    const wrapEl = windowWrapRef.current;
    const parentEl = wrapEl?.parentElement;
    let minX = -Math.max(200, window.innerWidth * 0.48);
    let maxX = Math.max(200, window.innerWidth * 0.48);
    let minY = -Math.max(80, window.innerHeight * 0.25);
    let maxY = Math.max(120, window.innerHeight * 0.42);
    if (wrapEl && parentEl) {
      const wrapRect = wrapEl.getBoundingClientRect();
      const parentRect = parentEl.getBoundingClientRect();
      const restLeft = wrapRect.left - curX;
      const restTop = wrapRect.top - curY;
      minX = parentRect.left + 80 - wrapRect.width - restLeft;
      maxX = Math.max(minX, parentRect.right - 80 - restLeft);
      minY = parentRect.top - restTop;
      maxY = Math.max(minY, parentRect.bottom - 44 - restTop);
    }
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: curX,
      originY: curY,
      minX,
      maxX,
      minY,
      maxY,
    };
    setDragging(true);
    snapPreviewRef.current = null;
    setSnapPreview(null);

    const onMove = (ev: PointerEvent) => {
      const state = dragRef.current;
      if (!state) return;
      const clampedX = Math.max(state.minX, Math.min(state.maxX, state.originX + (ev.clientX - state.startX)));
      const clampedY = Math.max(state.minY, Math.min(state.maxY, state.originY + (ev.clientY - state.startY)));
      x.set(clampedX);
      y.set(clampedY);

      let nextSnap: 'left' | 'right' | 'top' | null = null;
      if (window.innerWidth >= 640 && Math.abs(ev.clientX - state.startX) + Math.abs(ev.clientY - state.startY) > 18) {
        if (ev.clientX <= 16 && onSnapLeft) nextSnap = 'left';
        else if (ev.clientX >= window.innerWidth - 16 && onSnapRight) nextSnap = 'right';
        else if (ev.clientY <= 34) nextSnap = 'top';
      }
      if (nextSnap !== snapPreviewRef.current) {
        snapPreviewRef.current = nextSnap;
        setSnapPreview(nextSnap);
      }
    };

    const onUp = () => {
      const finalX = x.get();
      const finalY = y.get();
      const pendingSnap = snapPreviewRef.current;
      snapPreviewRef.current = null;
      setSnapPreview(null);
      dragRef.current = null;
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      if (pendingSnap === 'left' && onSnapLeft) {
        onSnapLeft();
      } else if (pendingSnap === 'right' && onSnapRight) {
        onSnapRight();
      } else if (pendingSnap === 'top') {
        onToggleMaximize();
      } else {
        onMoveCommit({ x: finalX, y: finalY });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    edge: 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
  ) => {
    if (win.maximized) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus();

    const cursorKind =
      edge === 'e' || edge === 'w'
        ? 'ew'
        : edge === 'n' || edge === 's'
          ? 'ns'
          : edge === 'nw' || edge === 'se'
            ? 'nwse'
            : 'nesw';

    const startX = e.clientX;
    const startY = e.clientY;
    const originX = x.get();
    const originY = y.get();
    const originW = localSize.w;
    const originH = localSize.h;
    const minW = 420;
    const minH = 300;
    const maxW = Math.max(minW, window.innerWidth - 16);
    const maxH = Math.max(minH, window.innerHeight - 108);
    let latest = { x: originX, y: originY, w: originW, h: originH };

    // Keep the title bar visible: never allow north/west resizing to push it outside the desktop area.
    const wrapEl = windowWrapRef.current;
    const parentRect = wrapEl?.parentElement?.getBoundingClientRect();
    const wrapRect = wrapEl?.getBoundingClientRect();
    const restLeft = wrapRect ? wrapRect.left - originX : 0;
    const restTop = wrapRect ? wrapRect.top - originY : 0;
    const minXBound = parentRect ? parentRect.left - restLeft : originX;
    const minYBound = parentRect ? parentRect.top - restTop : originY;

    setResizing(true);
    document.documentElement.dataset.frostResizing = cursorKind;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let nextW = originW;
      let nextH = originH;
      let nextX = originX;
      let nextY = originY;

      if (edge.includes('e')) {
        nextW = Math.min(maxW, Math.max(minW, originW + dx));
      }
      if (edge.includes('w')) {
        nextW = Math.min(maxW, Math.max(minW, originW - dx));
        nextX = originX + (originW - nextW);
        if (nextX < minXBound) {
          nextX = minXBound;
          nextW = Math.max(minW, Math.min(maxW, originW - (nextX - originX)));
        }
      }
      if (edge.includes('s')) {
        nextH = Math.min(maxH, Math.max(minH, originH + dy));
      }
      if (edge.includes('n')) {
        nextH = Math.min(maxH, Math.max(minH, originH - dy));
        nextY = originY + (originH - nextH);
        if (nextY < minYBound) {
          nextY = minYBound;
          nextH = Math.max(minH, Math.min(maxH, originH - (nextY - originY)));
        }
      }

      latest = { x: nextX, y: nextY, w: nextW, h: nextH };
      if (nextX !== originX || nextY !== originY) {
        x.set(nextX);
        y.set(nextY);
      }
      setLocalSize({ w: nextW, h: nextH });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.style.userSelect = prevUserSelect;
      delete document.documentElement.dataset.frostResizing;
      setResizing(false);
      if (latest.x !== originX || latest.y !== originY) {
        onMoveCommit({ x: latest.x, y: latest.y });
      }
      onResizeCommit({ w: latest.w, h: latest.h });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const innerWindowRef = useRef<HTMLDivElement | null>(null);
  const contentSurfaceRef = useRef<HTMLDivElement | null>(null);
  const genieRafRef = useRef<number | null>(null);
  const prevMinimizedRef = useRef<boolean>(win.minimized);
  const hasPlayedInitialGenieRef = useRef(false);

  const silenceWindowMedia = useCallback(() => {
    const root = windowWrapRef.current;
    if (!root) return;
    root.querySelectorAll<HTMLMediaElement>('audio, video').forEach((mediaEl) => {
      try {
        mediaEl.muted = true;
        mediaEl.pause();
        mediaEl.removeAttribute('src');
      } catch {}
    });
    root.querySelectorAll<HTMLIFrameElement>('iframe').forEach((frame) => {
      try {
        frame.src = 'about:blank';
      } catch {}
    });
  }, []);

  const cancelGenie = useCallback(() => {
    if (genieRafRef.current !== null) {
      window.cancelAnimationFrame(genieRafRef.current);
      genieRafRef.current = null;
    }
    if (innerWindowRef.current) {
      innerWindowRef.current.style.transition = '';
    }
    if (contentSurfaceRef.current) {
      contentSurfaceRef.current.style.opacity = '';
    }
  }, []);

  const runGenie = useCallback(
    (direction: 'minimize' | 'restore') => {
      const wrap = windowWrapRef.current;
      const inner = innerWindowRef.current;
      if (!wrap || !inner) return;
      cancelGenie();
      // Tell inner view hooks (MovieView / LiveTVView / GamesView) that the window
      // itself is handling the Genie animation so they don't double-animate.
      wrap.dataset.geniePending = 'true';

      // Measure un-transformed outer wrapper rect + live visible dock icon rect
      let winRect = wrap.getBoundingClientRect();
      if (winRect.width <= 0 || winRect.height <= 0) {
        winRect = new DOMRect(
          win.pos?.x ?? 0,
          win.pos?.y ?? 0,
          localSize.w || 800,
          localSize.h || 520
        );
      }
      const dockRect = getVisibleDockIconRect(activeTab?.app);
      const metrics = computeGenieMetrics(winRect, dockRect);

      const duration = direction === 'minimize' ? 300 : 420;
      const ease = direction === 'minimize' ? GENIE_MINIMIZE_EASE : GENIE_RESTORE_EASE;
      const startP = direction === 'minimize' ? 0 : 1;
      const endP = direction === 'minimize' ? 1 : 0;

      // Authentic macOS genie funnel on the WHOLE window (frame + titlebar + content):
      // curved sides pinched into the dock icon, exactly like the reference clip.
      const initStyle = computeGenieFrame(startP, metrics);
      inner.style.transition = 'none';
      inner.style.willChange = 'transform, opacity, clip-path';
      inner.style.transformOrigin = 'center bottom';
      inner.style.clipPath = initStyle.clipPath;
      inner.style.transform = initStyle.transform;
      // Restore: visible from the very first frame (no invisible waiting period).
      inner.style.opacity = direction === 'restore' ? '1' : initStyle.opacity;
      // Heavy tab content is kept out of the funnel's repaint until the window is mostly open:
      // the frame/titlebar/background warp the FULL genie smoothly with zero freeze, then the
      // content fades in during the final stretch while the funnel is nearly full-size.
      const contentEl = contentSurfaceRef.current;
      if (contentEl) contentEl.style.opacity = direction === 'restore' ? '0' : '1';

      // Clamped frame-time accumulation: a big paint stall (heavy view mounting) can only
      // advance the genie by ~50ms per frame, so the funnel always stays visible instead of
      // jumping straight to the end during a single long jank frame.
      let lastTick: number | null = null;
      let elapsed = 0;
      const tick = (now: number) => {
        if (lastTick === null) lastTick = now;
        elapsed += Math.min(Math.max(now - lastTick, 0), 50);
        lastTick = now;
        const rawT = Math.min(1, elapsed / duration);
        const eased = ease(rawT);
        const p = startP + (endP - startP) * eased;
        const frame = computeGenieFrame(p, metrics);
        inner.style.clipPath = frame.clipPath;
        inner.style.transform = frame.transform;
        inner.style.opacity =
          direction === 'restore' && p > 0.92 ? '1' : frame.opacity;
        if (contentEl) {
          // p: 1 = pinched in dock, 0 = fully open. Fade content in only for p < 0.42.
          const contentFade = 1 - Math.min(1, Math.max(0, (p - 0.14) / (0.42 - 0.14)));
          contentEl.style.opacity = contentFade.toFixed(3);
        }

        if (rawT < 1) {
          genieRafRef.current = window.requestAnimationFrame(tick);
        } else {
          genieRafRef.current = null;
          delete wrap.dataset.geniePending;
          inner.style.willChange = 'auto';
          inner.style.transition = '';
          if (contentEl) contentEl.style.opacity = '';
          if (direction === 'restore') {
            inner.style.clipPath = 'none';
            inner.style.transform = '';
            inner.style.opacity = '1';
          } else {
            inner.style.opacity = '0';
            inner.style.transform = 'scale(0.001)';
            inner.style.clipPath = 'none';
          }
        }
      };
      genieRafRef.current = window.requestAnimationFrame(tick);
    },
    [activeTab?.app, cancelGenie, localSize.h, localSize.w, win.pos?.x, win.pos?.y]
  );

  // On open, the WHOLE window (frame + titlebar + content) warps in from its dock icon
  // with the authentic genie funnel.
  useLayoutEffect(() => {
    if (hasPlayedInitialGenieRef.current) return;
    hasPlayedInitialGenieRef.current = true;
    if (!win.minimized) {
      const wrap = windowWrapRef.current;
      if (wrap) wrap.dataset.geniePending = 'true';
      runGenie('restore');
    } else if (innerWindowRef.current) {
      innerWindowRef.current.style.opacity = '0';
      innerWindowRef.current.style.transform = 'scale(0.001)';
      innerWindowRef.current.style.clipPath = 'none';
    }
  }, [runGenie, win.minimized]);


  // Trigger the whole-window genie funnel on minimize / restore toggle
  useLayoutEffect(() => {
    if (prevMinimizedRef.current === win.minimized) return;
    prevMinimizedRef.current = win.minimized;
    runGenie(win.minimized ? 'minimize' : 'restore');
  }, [win.minimized, runGenie]);

  // Replay the whole-window genie every time this window/tab is (re)opened or brought forward.
  const prevLayoutNonceRef = useRef<number | undefined>(win.layoutNonce);
  useLayoutEffect(() => {
    if (prevLayoutNonceRef.current === win.layoutNonce) return;
    prevLayoutNonceRef.current = win.layoutNonce;
    if (win.minimized) return;
    runGenie('restore');
  }, [win.layoutNonce, win.minimized, runGenie]);

  useEffect(() => {
    return () => {
      cancelGenie();
      silenceWindowMedia();
    };
  }, [cancelGenie, silenceWindowMedia]);

  const computeDockTarget = useCallback(() => {
    // Hook retained for minimize button triggers
  }, []);

  return (
    <>
      <AnimatePresence>
        {snapPreview && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            style={{
              position: 'fixed',
              top: 34,
              bottom: 76,
              left: snapPreview === 'right' ? 'calc(50% + 6px)' : 10,
              right: snapPreview === 'left' ? 'calc(50% + 6px)' : 10,
              zIndex: win.zIndex + 2,
            }}
            className="pointer-events-none rounded-xl border-2 border-[var(--brand-blue)]/75 bg-[var(--brand-blue)]/14 shadow-xl"
          />
        )}
      </AnimatePresence>

      <motion.div
        ref={windowWrapRef}
        data-mac-window="true"
        data-genie-pending="true"
        onPointerDown={onFocus}
        style={{
          x: win.maximized ? 0 : x,
          y: win.maximized ? 0 : y,
          zIndex: win.zIndex,
          width: win.maximized ? '100%' : `min(${localSize.w}px, calc(100vw - 16px))`,
          height: win.maximized ? '100%' : `min(${localSize.h}px, calc(100dvh - 108px))`,
        }}
        initial={false}
        exit={{ opacity: 0, scale: 0.94, y: 12, transition: { duration: 0.17, ease: [0.22, 1, 0.36, 1] } }}
        aria-hidden={win.minimized}
        inert={win.minimized}
        className={`absolute ${win.maximized ? 'inset-0' : ''} ${
          dragging || resizing ? '' : 'transition-[width,height] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
        } ${win.minimized ? 'pointer-events-none' : 'pointer-events-auto'} ${resizing ? 'select-none' : ''}`}
      >
        {/* GPU-composited window surface (no React style prop collision, zero layout thrashing, 60fps Genie funnel) */}
        <div
          ref={innerWindowRef}
          className={`relative flex flex-col w-full h-full overflow-hidden bg-[var(--background)] origin-center [transform-style:preserve-3d] [backface-visibility:hidden] transition-[border-radius,border-color] duration-150 ${
            win.maximized
              ? 'rounded-none border-0'
              : `rounded-xl border ${
                  focused
                    ? 'border-black/20 dark:border-white/[0.16] shadow-[0_18px_46px_-14px_rgba(0,0,0,0.42)] dark:shadow-[0_20px_52px_-14px_rgba(0,0,0,0.68)]'
                    : 'border-black/10 dark:border-white/[0.08] shadow-[0_10px_26px_-10px_rgba(0,0,0,0.24)] dark:shadow-[0_10px_28px_-10px_rgba(0,0,0,0.42)]'
                }`
          }`}
        >
        {/* Window Titlebar with Windows 11 Caption Buttons (z-30 strictly above app content and overlays) */}
        <div
          onPointerDown={handleTitlebarPointerDown}
          onDoubleClick={(e) => {
            if (!(e.target as HTMLElement).closest('button')) onToggleMaximize();
          }}
          onContextMenu={(e) => {
            if (onTitlebarContextMenu) {
              e.preventDefault();
              e.stopPropagation();
              onTitlebarContextMenu(e);
            }
          }}
          className={`group/titlebar relative z-30 h-9 min-h-9 shrink-0 pl-3 pr-0 flex items-center justify-between gap-2 border-b border-black/[0.07] dark:border-white/[0.07] select-none touch-none transition-colors ${
            focused
              ? 'bg-zinc-100/95 dark:bg-[#15171f]'
              : 'bg-zinc-100/75 dark:bg-[#111319]'
          } ${win.maximized ? 'cursor-default' : dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        >
        {/* Left Window Icon & Title */}
        <div
          className={`flex items-center gap-2 min-w-0 text-[12px] font-medium tracking-tight ${
            focused ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          {WindowIcon && <WindowIcon className="w-3.5 h-3.5 shrink-0 opacity-85" />}
          <span className="truncate">{windowTitle}</span>
        </div>

        {/* Right Windows 11 Caption Buttons: Minimize, Maximize/Restore, Close */}
        <div className="flex items-stretch h-full shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              computeDockTarget();
              onMinimize();
            }}
            aria-label="Minimize window"
            title="Minimize"
            className="w-11 h-full flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] active:bg-black/[0.1] dark:active:bg-white/[0.12] transition-colors cursor-pointer"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="M1 5.5H9" stroke="currentColor" strokeWidth="1" />
            </svg>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMaximize();
            }}
            aria-label={win.maximized ? 'Restore window' : 'Maximize window'}
            title={win.maximized ? 'Restore Down' : 'Maximize'}
            className="w-11 h-full flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] active:bg-black/[0.1] dark:active:bg-white/[0.12] transition-colors cursor-pointer"
          >
            {win.maximized ? (
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                <path d="M2.5 2.5V1.5H8.5V7.5H7.5" stroke="currentColor" strokeWidth="1" />
                <rect x="1.5" y="2.5" width="6" height="6" stroke="currentColor" strokeWidth="1" />
              </svg>
            ) : (
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                <rect x="1.5" y="1.5" width="7" height="7" stroke="currentColor" strokeWidth="1" />
              </svg>
            )}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              silenceWindowMedia();
              onClose();
            }}
            aria-label="Close window"
            title="Close"
            className="w-11 h-full flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-[#c42b1c] hover:text-white active:bg-[#b52719] active:text-white transition-colors cursor-pointer"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5" stroke="currentColor" strokeWidth="1.05" />
            </svg>
          </button>
        </div>
      </div>

      {/* Window Content Surface (translateZ(0) creates a containing block so fixed overlays like Music Lyrics stay inside below the titlebar) */}
      <div
        ref={contentSurfaceRef}
        style={{ transform: 'translateZ(0)', isolation: 'isolate' }}
        className="relative z-10 flex-1 min-h-0 w-full overflow-hidden"
      >
        {children}
      </div>

      {/* Full Edge + Corner Resize Handles (desktop floating windows only) */}
      {!win.maximized && (
        <>
          {/* Edges */}
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'n')}
            data-resize-cursor="ns"
            aria-hidden="true"
            className="hidden sm:block absolute top-0 left-2.5 right-2.5 h-1.5 cursor-ns-resize z-40"
          />
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 's')}
            data-resize-cursor="ns"
            aria-hidden="true"
            className="hidden sm:block absolute bottom-0 left-2.5 right-2.5 h-1.5 cursor-ns-resize z-40"
          />
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'w')}
            data-resize-cursor="ew"
            aria-hidden="true"
            className="hidden sm:block absolute left-0 top-2.5 bottom-2.5 w-1.5 cursor-ew-resize z-40"
          />
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'e')}
            data-resize-cursor="ew"
            aria-hidden="true"
            className="hidden sm:block absolute right-0 top-2.5 bottom-2.5 w-1.5 cursor-ew-resize z-40"
          />
          {/* Corners */}
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'nw')}
            data-resize-cursor="nwse"
            aria-hidden="true"
            className="hidden sm:block absolute left-0 top-0 w-3.5 h-3.5 cursor-nwse-resize z-40"
          />
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'ne')}
            data-resize-cursor="nesw"
            aria-hidden="true"
            className="hidden sm:block absolute right-0 top-0 w-3.5 h-3.5 cursor-nesw-resize z-40"
          />
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'sw')}
            data-resize-cursor="nesw"
            aria-hidden="true"
            className="hidden sm:block absolute left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize z-40"
          />
          {/* Bottom-Right Resize Grip */}
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'se')}
            data-resize-cursor="nwse"
            aria-hidden="true"
            title="Drag to resize"
            className="hidden sm:block absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize z-40"
          >
            <span className="absolute right-1 bottom-1 w-2 h-2 border-r-2 border-b-2 border-black/20 dark:border-white/25 rounded-br-[2px]" />
          </div>
        </>
      )}
        </div>
      </motion.div>
    </>
  );
});

interface MacAppDockProps extends NavigationProps {
  windows: OSWindow[];
  focusedWindowId: string | null;
  hidden?: boolean;
  allGames?: GameItem[];
  favoriteGameIds?: number[];
  dockOrder?: string[];
  hiddenDockIds?: string[];
  dockEditMode?: boolean;
  onSetDockEditMode?: (editing: boolean) => void;
  onUpdateDockOrder?: (nextOrder: string[]) => void;
  onRemoveDockItem?: (id: string) => void;
  onRestoreDockItems?: () => void;
  onResetDockOrder?: () => void;
  onPlayGame?: (game: GameItem) => void;
  onToggleFavoriteGame?: (id: number) => void;
  onDockAppClick: (tab: AppTab) => void;
  onOpenApp?: (req: AppLaunchRequest) => void;
  onToggleMissionControl: () => void;
  onOpenContextMenu?: (menu: WindowsContextMenuState) => void;
  onSnapWindowLeft?: (windowId: string) => void;
  onSnapWindowRight?: (windowId: string) => void;
  onMinimizeWindow?: (windowId: string) => void;
  onCloseWindow?: (windowId: string) => void;
  onShowDesktop?: () => void;
}

/**
 * Interactive OS Dock with drag-to-reorder, pinned favorite games, icon removal,
 * Windows 11-style Start Menu, Favorite Games picker, and right-click menus.
 */
export const MacAppDock: React.FC<MacAppDockProps> = React.memo((props) => {
  const {
    onDockAppClick,
    onOpenApp,
    onToggleMissionControl,
    onlineCount,
    onOpenStartupConfig,
    onOpenThemeSelector,
    onToggleTheme,
    theme,
    frostedAccount,
    onOpenCommandPalette,
    disabledTabs = [],
    isModerator = false,
    isAdmin = false,
    isHeadAdmin = false,
    windows,
    focusedWindowId,
    hidden = false,
    allGames = [],
    favoriteGameIds = [],
    dockOrder = [],
    hiddenDockIds = [],
    dockEditMode = false,
    onSetDockEditMode,
    onUpdateDockOrder,
    onRemoveDockItem,
    onRestoreDockItems,
    onResetDockOrder,
    onPlayGame,
    onToggleFavoriteGame,
    onOpenContextMenu,
    onSnapWindowLeft,
    onSnapWindowRight,
    onMinimizeWindow,
    onCloseWindow,
    onShowDesktop,
  } = props;

  const [peeking, setPeeking] = useState(false);
  const [dockDragging, setDockDragging] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [startQuery, setStartQuery] = useState('');
  const [favPickerOpen, setFavPickerOpen] = useState(false);
  const [favQuery, setFavQuery] = useState('');
  const [morphingDockOpen, setMorphingDockOpen] = useState(false);
  const dockPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!hidden) setPeeking(false);
  }, [hidden]);

  useEffect(() => {
    if (!startOpen && !favPickerOpen && !morphingDockOpen) return;
    const onDown = (e: PointerEvent) => {
      if (dockPopoverRef.current && dockPopoverRef.current.contains(e.target as Node)) return;
      if (
        (e.target as HTMLElement)?.closest(
          '[data-dock-id="start-menu"], [data-dock-id="favorite-games"], [data-dock-id="morphing-dock"]'
        )
      )
        return;
      setStartOpen(false);
      setFavPickerOpen(false);
      setMorphingDockOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStartOpen(false);
        setFavPickerOpen(false);
        setMorphingDockOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [startOpen, favPickerOpen, morphingDockOpen]);

  useEffect(() => {
    if (!dockEditMode || !onSetDockEditMode) return;
    const onOutside = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.closest('[data-dock-root="true"], [data-windows-ctx-menu="true"]')) {
        return;
      }
      onSetDockEditMode(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSetDockEditMode(false);
    };
    window.addEventListener('pointerdown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [dockEditMode, onSetDockEditMode]);

  const isDockVisible = !hidden || peeking || startOpen || favPickerOpen || morphingDockOpen || dockEditMode || dockDragging;
  const visibleEntries = useMemo(
    () => getVisibleEntries(disabledTabs, isModerator, isAdmin, isHeadAdmin),
    [disabledTabs, isModerator, isAdmin, isHeadAdmin]
  );

  const isGamesVisible = !disabledTabs.includes('games');

  const favoriteGames = useMemo(() => {
    if (!isGamesVisible || !favoriteGameIds.length || !allGames.length) return [];
    const byId = new Map<number, GameItem>();
    for (const g of allGames) byId.set(g.id, g);
    return favoriteGameIds.map((id) => byId.get(id)).filter((g): g is GameItem => Boolean(g));
  }, [isGamesVisible, favoriteGameIds, allGames]);

  const hiddenSet = useMemo(() => new Set(hiddenDockIds), [hiddenDockIds]);

  const reorderableBaseItems: FloatingDockItem[] = useMemo(() => {
    const appItems: FloatingDockItem[] = visibleEntries
      .filter((entry) => !hiddenSet.has(entry.id))
      .map(({ id, label, icon: Icon }) => {
        const hostWin = windows.find((w) => w.tabs.some((t) => t.app === id));
        const isRunning = Boolean(hostWin);
        const isMinimized = Boolean(hostWin?.minimized);
        const isFocused = Boolean(
          hostWin &&
            !hostWin.minimized &&
            hostWin.id === focusedWindowId &&
            hostWin.tabs.find((t) => t.id === hostWin.activeTabId)?.app === id
        );
        const displayLabel = id === 'mod' && (isAdmin || isHeadAdmin) ? 'Admin' : label;
        return {
          id,
          title: isFocused
            ? displayLabel
            : isMinimized
              ? `${displayLabel} (Minimized)`
              : isRunning
                ? `${displayLabel} (Open)`
                : displayLabel,
          icon: isHeadAdmin && id === 'mod' ? <Crown /> : <Icon />,
          active: isRunning,
          badge: id === 'chat' && onlineCount > 0 ? onlineCount : undefined,
          reorderable: true,
          removable: true,
          onClick: () => {
            setPeeking(false);
            setStartOpen(false);
            setFavPickerOpen(false);
            onDockAppClick(id);
          },
          onRemove: onRemoveDockItem ? () => onRemoveDockItem(id) : undefined,
          onContextMenu: onOpenContextMenu
            ? (e) => {
                onOpenContextMenu({
                  x: e.clientX,
                  y: e.clientY,
                  title: `${displayLabel} Tab`,
                  items: [
                    {
                      id: `ctx-open-${id}`,
                      label: hostWin ? (hostWin.minimized ? `Restore ${displayLabel}` : `Focus ${displayLabel}`) : `Open ${displayLabel}`,
                      icon: Icon,
                      onSelect: () => onDockAppClick(id),
                    },
                    {
                      id: `ctx-new-${id}`,
                      label: `New ${displayLabel} Window`,
                      icon: FolderPlus,
                      onSelect: () => onOpenApp?.({ app: id as any }),
                    },
                    {
                      id: `ctx-max-${id}`,
                      label: hostWin?.maximized ? 'Restore Window Size' : 'Maximize Window',
                      icon: Maximize2,
                      onSelect: () => onDockAppClick(id),
                    },
                    {
                      id: `ctx-min-${id}`,
                      label: 'Minimize to Dock',
                      icon: Minimize2,
                      disabled: !hostWin || hostWin.minimized,
                      onSelect: () => {
                        if (hostWin && onMinimizeWindow) onMinimizeWindow(hostWin.id);
                      },
                    },
                    {
                      id: `ctx-snap-l-${id}`,
                      label: 'Snap Left Half',
                      icon: PanelLeft,
                      disabled: !hostWin,
                      onSelect: () => {
                        if (hostWin && onSnapWindowLeft) onSnapWindowLeft(hostWin.id);
                      },
                    },
                    {
                      id: `ctx-snap-r-${id}`,
                      label: 'Snap Right Half',
                      icon: PanelRight,
                      disabled: !hostWin,
                      onSelect: () => {
                        if (hostWin && onSnapWindowRight) onSnapWindowRight(hostWin.id);
                      },
                    },
                    { id: `ctx-sep-1-${id}`, separator: true },
                    {
                      id: `ctx-taskview-${id}`,
                      label: `Task View & Switcher (${windows.length})`,
                      icon: LayoutGrid,
                      onSelect: onToggleMissionControl,
                    },
                    ...(onSetDockEditMode
                      ? [
                          {
                            id: `ctx-edit-${id}`,
                            label: dockEditMode ? 'Done Editing Dock' : 'Edit Dock Icons & Order',
                            icon: Pencil,
                            onSelect: () => onSetDockEditMode(!dockEditMode),
                          },
                        ]
                      : []),
                    {
                      id: `ctx-settings-${id}`,
                      label: 'App & Tab Settings…',
                      icon: Settings,
                      onSelect: () => onOpenStartupConfig?.(),
                    },
                    {
                      id: `ctx-close-${id}`,
                      label: `Close ${displayLabel}`,
                      icon: X,
                      disabled: !hostWin,
                      danger: true,
                      onSelect: () => {
                        if (hostWin && onCloseWindow) onCloseWindow(hostWin.id);
                      },
                    },
                    ...(onRemoveDockItem
                      ? [
                          {
                            id: `ctx-rem-${id}`,
                            label: `Remove ${displayLabel} from Dock`,
                            icon: Trash2,
                            danger: true,
                            onSelect: () => onRemoveDockItem(id),
                          },
                        ]
                      : []),
                    ...(hiddenDockIds.length > 0 && onRestoreDockItems
                      ? [
                          {
                            id: `ctx-restore-${id}`,
                            label: `Restore Removed Icons (${hiddenDockIds.length})`,
                            icon: RotateCcw,
                            onSelect: () => onRestoreDockItems(),
                          },
                        ]
                      : []),
                  ],
                });
              }
            : undefined,
        };
      });

    const gameItems: FloatingDockItem[] = favoriteGames.slice(0, 8).map((game) => {
      const dockId = `game-${game.id}`;
      const thumb = game.resolvedCover || game.fallbackCover || game.localCover || game.cover;
      return {
        id: dockId,
        title: `Play ${game.name}`,
        isGame: true,
        rawIcon: Boolean(thumb),
        icon: thumb ? (
          <img
            src={thumb}
            alt={game.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover rounded-full pointer-events-none"
          />
        ) : (
          <Gamepad2 />
        ),
        reorderable: true,
        removable: Boolean(onToggleFavoriteGame),
        onClick: () => {
          setPeeking(false);
          setStartOpen(false);
          setFavPickerOpen(false);
          onPlayGame?.(game);
        },
        onRemove: onToggleFavoriteGame ? () => onToggleFavoriteGame(game.id) : undefined,
        onContextMenu: onOpenContextMenu
          ? (e) => {
              onOpenContextMenu({
                x: e.clientX,
                y: e.clientY,
                title: game.name,
                items: [
                  {
                    id: `ctx-play-${game.id}`,
                    label: `Play ${game.name}`,
                    icon: Play,
                    onSelect: () => onPlayGame?.(game),
                  },
                  ...(onSetDockEditMode
                    ? [
                        {
                          id: `ctx-gedit-${game.id}`,
                          label: dockEditMode ? 'Done Editing Dock' : 'Edit Dock Icons',
                          icon: Pencil,
                          onSelect: () => onSetDockEditMode(!dockEditMode),
                        },
                      ]
                    : []),
                  ...(onToggleFavoriteGame
                    ? [
                        {
                          id: `ctx-gunfav-${game.id}`,
                          label: 'Remove from Dock Favorites',
                          icon: Trash2,
                          danger: true,
                          onSelect: () => onToggleFavoriteGame(game.id),
                        },
                      ]
                    : []),
                ],
              });
            }
          : undefined,
      };
    });

    const combined = [...appItems, ...gameItems];
    if (!dockOrder.length) return combined;

    const orderIdx = new Map<string, number>();
    dockOrder.forEach((id, idx) => orderIdx.set(id, idx));
    return [...combined].sort((a, b) => {
      const ia = a.id && orderIdx.has(a.id) ? orderIdx.get(a.id)! : 10_000;
      const ib = b.id && orderIdx.has(b.id) ? orderIdx.get(b.id)! : 10_000;
      if (ia !== ib) return ia - ib;
      return 0;
    });
  }, [
    visibleEntries,
    hiddenSet,
    hiddenDockIds.length,
    windows,
    focusedWindowId,
    isAdmin,
    isHeadAdmin,
    onlineCount,
    favoriteGames,
    dockOrder,
    dockEditMode,
    onDockAppClick,
    onRemoveDockItem,
    onOpenContextMenu,
    onMinimizeWindow,
    onSnapWindowLeft,
    onSnapWindowRight,
    onCloseWindow,
    onSetDockEditMode,
    onRestoreDockItems,
    onPlayGame,
    onToggleFavoriteGame,
  ]);

  const liveDockOrderRef = useRef<string[]>([]);
  useEffect(() => {
    liveDockOrderRef.current = reorderableBaseItems.map((it) => it.id).filter(Boolean) as string[];
  }, [reorderableBaseItems]);

  const handleReorderDock = useCallback(
    (draggedId: string, targetId: string) => {
      if (!onUpdateDockOrder || draggedId === targetId) return;
      const currentOrder = liveDockOrderRef.current.length
        ? liveDockOrderRef.current
        : (reorderableBaseItems.map((it) => it.id).filter(Boolean) as string[]);
      const fromIdx = currentOrder.indexOf(draggedId);
      const toIdx = currentOrder.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
      const next = [...currentOrder];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      liveDockOrderRef.current = next;
      onUpdateDockOrder(next);
    },
    [reorderableBaseItems, onUpdateDockOrder]
  );

  const items: FloatingDockItem[] = useMemo(() => {
    const startItem: FloatingDockItem = {
      id: 'start-menu',
      title: 'Start Menu',
      icon: <FrostedSnowflake className="w-4 h-4 text-slate-800 dark:text-slate-100" strokeWidthScale={1.2} />,
      active: startOpen,
      onClick: () => {
        setPeeking(false);
        setFavPickerOpen(false);
        setStartOpen((prev) => !prev);
      },
    };

    const arranged = reorderableBaseItems.map((item, idx) =>
      idx === 0 ? { ...item, separatorBefore: true } : item
    );

    const utilityItems: FloatingDockItem[] = [];

    if (onToggleFavoriteGame) {
      utilityItems.push({
        id: 'favorite-games',
        title: 'Favorite Games on Dock',
        icon: <Star className={favoriteGames.length > 0 ? 'fill-current' : ''} />,
        active: favPickerOpen,
        separatorBefore: true,
        badge: favoriteGames.length > 0 ? favoriteGames.length : undefined,
        onClick: () => {
          setPeeking(false);
          setStartOpen(false);
          setFavPickerOpen((prev) => !prev);
        },
      });
    }

    if (windows.length > 0) {
      utilityItems.push({
        id: 'mission-control',
        title: `Task View (${windows.length})`,
        icon: <Layers />,
        separatorBefore: utilityItems.length === 0,
        badge: windows.length,
        onClick: () => {
          setPeeking(false);
          setStartOpen(false);
          setFavPickerOpen(false);
          onToggleMissionControl();
        },
      });
    }

    if (onOpenCommandPalette) {
      utilityItems.push({
        id: 'spotlight',
        title: 'Search',
        icon: <Search />,
        separatorBefore: utilityItems.length === 0,
        onClick: () => {
          setPeeking(false);
          setStartOpen(false);
          setFavPickerOpen(false);
          onOpenCommandPalette();
        },
      });
    }

    utilityItems.push({
      id: 'morphing-dock',
      title: 'Tools & Widgets',
      icon: <Compass />,
      active: morphingDockOpen,
      separatorBefore: true,
      onClick: () => {
        setPeeking(false);
        setStartOpen(false);
        setFavPickerOpen(false);
        setMorphingDockOpen((prev) => !prev);
      },
    });

    utilityItems.push({
      id: 'settings',
      title: 'Settings',
      icon: <Settings />,
      separatorBefore: utilityItems.length === 0,
      onClick: () => {
        setPeeking(false);
        setStartOpen(false);
        setFavPickerOpen(false);
        onOpenStartupConfig();
      },
    });

    return [startItem, ...arranged, ...utilityItems];
  }, [
    startOpen,
    favPickerOpen,
    morphingDockOpen,
    reorderableBaseItems,
    favoriteGames.length,
    onToggleFavoriteGame,
    windows.length,
    onToggleMissionControl,
    onOpenCommandPalette,
    onOpenStartupConfig,
  ]);

  const filteredStartApps = useMemo(() => {
    const q = startQuery.trim().toLowerCase();
    if (!q) return visibleEntries;
    return visibleEntries.filter(
      (a) => a.label.toLowerCase().includes(q) || a.description.toLowerCase().includes(q)
    );
  }, [visibleEntries, startQuery]);

  const filteredStartGames = useMemo(() => {
    if (!isGamesVisible) return [];
    const q = startQuery.trim().toLowerCase();
    if (!q) return favoriteGames.slice(0, 6);
    return allGames.filter((g) => g.name.toLowerCase().includes(q)).slice(0, 8);
  }, [isGamesVisible, allGames, favoriteGames, startQuery]);

  const filteredPickerGames = useMemo(() => {
    if (!isGamesVisible) return [];
    const q = favQuery.trim().toLowerCase();
    if (!q) {
      const rest = allGames.filter((g) => !favoriteGameIds.includes(g.id)).slice(0, 24);
      return [...favoriteGames, ...rest];
    }
    return allGames.filter((g) => g.name.toLowerCase().includes(q)).slice(0, 32);
  }, [isGamesVisible, allGames, favoriteGameIds, favoriteGames, favQuery]);

  const handleDockContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (!onOpenContextMenu) return;
      onOpenContextMenu({
        x: e.clientX,
        y: e.clientY,
        title: 'Taskbar & Dock',
        items: [
          ...(onToggleFavoriteGame
            ? [
                {
                  id: 'dock-ctx-fav',
                  label: 'Pin Favorite Games to Dock…',
                  icon: Star,
                  onSelect: () => setFavPickerOpen(true),
                },
              ]
            : []),
          ...(onSetDockEditMode
            ? [
                {
                  id: 'dock-ctx-edit',
                  label: dockEditMode ? 'Done Editing Dock Icons' : 'Edit / Remove Dock Icons',
                  icon: Pencil,
                  onSelect: () => onSetDockEditMode(!dockEditMode),
                },
              ]
            : []),
          ...(hiddenDockIds.length > 0 && onRestoreDockItems
            ? [
                {
                  id: 'dock-ctx-restore',
                  label: `Restore Removed Icons (${hiddenDockIds.length})`,
                  icon: RotateCcw,
                  onSelect: onRestoreDockItems,
                },
              ]
            : []),
          ...(dockOrder.length > 0 && onResetDockOrder
            ? [
                {
                  id: 'dock-ctx-reset-order',
                  label: 'Reset Icon Order',
                  icon: RefreshCw,
                  onSelect: onResetDockOrder,
                },
              ]
            : []),
          ...(onShowDesktop
            ? [
                { id: 'dock-ctx-sep', separator: true },
                {
                  id: 'dock-ctx-desktop',
                  label: 'Show Desktop',
                  icon: LayoutGrid,
                  onSelect: onShowDesktop,
                },
              ]
            : []),
        ],
      });
    },
    [
      onOpenContextMenu,
      onToggleFavoriteGame,
      onSetDockEditMode,
      dockEditMode,
      hiddenDockIds.length,
      onRestoreDockItems,
      dockOrder.length,
      onResetDockOrder,
      onShowDesktop,
    ]
  );

  return (
    <>
      {hidden && (
        <div
          aria-hidden="true"
          onMouseEnter={() => setPeeking(true)}
          className="fixed inset-x-0 bottom-0 h-3 z-[419]"
        />
      )}

      {/* Windows 11-Style Start Menu & Favorite Games Dock Popovers */}
      <AnimatePresence>
        {(startOpen || favPickerOpen) && (
          <motion.div
            ref={dockPopoverRef}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="fixed left-1/2 -translate-x-1/2 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-[460] w-[420px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-black/10 dark:border-white/[0.12] bg-white/95 dark:bg-[#171922]/95 backdrop-blur-md shadow-[0_20px_50px_-14px_rgba(0,0,0,0.5)] overflow-hidden select-none"
          >
            {startOpen ? (
              <div className="p-4 space-y-4">
                <div className="flex items-center gap-2 px-3 h-10 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.08]">
                  <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                  <input
                    type="text"
                    value={startQuery}
                    onChange={(e) => setStartQuery(e.target.value)}
                    placeholder="Search apps, files, and games..."
                    autoFocus
                    className="w-full bg-transparent text-[13px] text-zinc-900 dark:text-white placeholder:text-zinc-400 outline-none"
                  />
                  {startQuery && (
                    <button
                      type="button"
                      onClick={() => setStartQuery('')}
                      className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between px-1 mb-2">
                    <span className="text-[11.5px] font-semibold text-zinc-700 dark:text-zinc-200">
                      Pinned Apps
                    </span>
                    <div className="flex items-center gap-1.5">
                      {hiddenDockIds.length > 0 && onRestoreDockItems && (
                        <button
                          type="button"
                          onClick={onRestoreDockItems}
                          className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-[var(--brand-blue)]/12 text-[var(--brand-blue)] hover:bg-[var(--brand-blue)]/20 cursor-pointer"
                        >
                          Restore Dock ({hiddenDockIds.length})
                        </button>
                      )}
                      {onSetDockEditMode && (
                        <button
                          type="button"
                          onClick={() => {
                            setStartOpen(false);
                            onSetDockEditMode(!dockEditMode);
                          }}
                          className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.1] cursor-pointer"
                        >
                          Edit Dock
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {filteredStartApps.map((entry) => {
                      const Icon = entry.icon;
                      return (
                        <button
                          key={`start-app-${entry.id}`}
                          type="button"
                          onClick={() => {
                            setStartOpen(false);
                            if (onOpenApp) onOpenApp({ app: entry.id });
                            else onDockAppClick(entry.id);
                          }}
                          className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                        >
                          <span className="w-10 h-10 rounded-full flex items-center justify-center bg-neutral-100 dark:bg-[#232326] text-neutral-900 dark:text-white border border-black/10 dark:border-white/14 shadow-sm">
                            <Icon className="w-4.5 h-4.5" />
                          </span>
                          <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-100 truncate max-w-full">
                            {entry.shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {filteredStartGames.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between px-1 mb-1.5">
                      <span className="text-[11.5px] font-semibold text-zinc-700 dark:text-zinc-200">
                        {startQuery.trim() ? 'Games' : 'Favorite Games'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setStartOpen(false);
                          setFavPickerOpen(true);
                        }}
                        className="text-[11px] font-medium text-[var(--brand-blue)] hover:underline cursor-pointer"
                      >
                        Manage Dock Favorites
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                      {filteredStartGames.map((g) => {
                        const thumb = g.resolvedCover || g.fallbackCover || g.localCover || g.cover;
                        const isFav = favoriteGameIds.includes(g.id);
                        return (
                          <div
                            key={`start-game-${g.id}`}
                            className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setStartOpen(false);
                                onPlayGame?.(g);
                              }}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                                {thumb ? (
                                  <img src={thumb} alt={g.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                ) : (
                                  <Gamepad2 className="w-4 h-4 text-zinc-400" />
                                )}
                              </div>
                              <span className="text-[11.5px] font-medium text-zinc-800 dark:text-zinc-100 truncate">
                                {g.name}
                              </span>
                            </button>
                            {onToggleFavoriteGame && (
                              <button
                                type="button"
                                onClick={() => onToggleFavoriteGame(g.id)}
                                title={isFav ? 'Remove from Dock' : 'Pin to Dock'}
                                className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                                  isFav ? 'text-amber-500' : 'text-zinc-400 hover:text-amber-500'
                                }`}
                              >
                                <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2.5 border-t border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[var(--brand-blue)] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                      {(frostedAccount?.displayName || frostedAccount?.username || 'F').charAt(0).toUpperCase()}
                    </span>
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                      {frostedAccount?.displayName || frostedAccount?.username || getSeasonalBrand().osName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onToggleTheme && (
                      <button
                        type="button"
                        onClick={onToggleTheme}
                        title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
                        className="p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                      </button>
                    )}
                    {onOpenThemeSelector && (
                      <button
                        type="button"
                        onClick={() => {
                          setStartOpen(false);
                          onOpenThemeSelector();
                        }}
                        title="Personalize Wallpaper"
                        className="p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <ImageIcon className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setStartOpen(false);
                        onOpenStartupConfig();
                      }}
                      title="Settings"
                      className="p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                      <span>Favorite Games on Dock</span>
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Star games to pin them to the dock, or drag dock icons to reorder.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFavPickerOpen(false)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2 px-3 h-9 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.08]">
                  <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <input
                    type="text"
                    value={favQuery}
                    onChange={(e) => setFavQuery(e.target.value)}
                    placeholder="Search games to pin or play..."
                    autoFocus
                    className="w-full bg-transparent text-[12.5px] text-zinc-900 dark:text-white placeholder:text-zinc-400 outline-none"
                  />
                </div>

                <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
                  {filteredPickerGames.map((game) => {
                    const isFav = favoriteGameIds.includes(game.id);
                    const thumb = game.resolvedCover || game.fallbackCover || game.localCover || game.cover;
                    return (
                      <div
                        key={`dock-pick-${game.id}`}
                        className="flex items-center justify-between gap-2.5 p-1.5 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setFavPickerOpen(false);
                            onPlayGame?.(game);
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                            {thumb ? (
                              <img src={thumb} alt={game.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            ) : (
                              <Gamepad2 className="w-4 h-4 text-zinc-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-medium text-zinc-900 dark:text-white truncate">
                              {game.name}
                            </div>
                            <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400 truncate">
                              {game.category || 'Game'}
                            </div>
                          </div>
                        </button>
                        {onToggleFavoriteGame && (
                          <button
                            type="button"
                            onClick={() => onToggleFavoriteGame(game.id)}
                            title={isFav ? 'Remove from Dock Favorites' : 'Favorite on Dock'}
                            className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                              isFav
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-rose-500/15 hover:text-rose-500'
                                : 'bg-black/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 hover:bg-[var(--brand-blue)] hover:text-white'
                            }`}
                          >
                            <Heart className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`} />
                            <span>{isFav ? 'Pinned' : 'Pin'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {morphingDockOpen && (
          <motion.div
            key="morphing-dock-popover"
            ref={dockPopoverRef}
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.6 }}
            className="fixed bottom-[calc(max(0.85rem,env(safe-area-inset-bottom))+68px)] z-[430] pointer-events-auto flex justify-center"
          >
            <MorphingDockWidget
              onOpenApp={(tab) => {
                onDockAppClick(tab);
                setMorphingDockOpen(false);
              }}
              theme={theme}
              onToggleTheme={onToggleTheme}
              windowsCount={windows.length}
              onlineCount={onlineCount}
              onClose={() => setMorphingDockOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        initial={false}
        animate={{
          y: isDockVisible ? 0 : 108,
          opacity: isDockVisible ? 1 : 0,
        }}
        transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.65 }}
        onMouseLeave={() => {
          if (hidden && !dockDragging) setPeeking(false);
        }}
        className="fixed inset-x-0 bottom-[max(0.85rem,env(safe-area-inset-bottom))] z-[420] flex justify-center px-2 pointer-events-none"
      >
        <div data-dock-root="true" className={isDockVisible ? 'pointer-events-auto' : 'pointer-events-none'}>
          <FloatingDock
            items={items}
            editMode={dockEditMode}
            onEnterEditMode={onSetDockEditMode ? () => onSetDockEditMode(true) : undefined}
            onDoneEditMode={onSetDockEditMode ? () => onSetDockEditMode(false) : undefined}
            onReorder={handleReorderDock}
            onDragActiveChange={setDockDragging}
            onDockContextMenu={handleDockContextMenu}
          />
        </div>
      </motion.div>
    </>
  );
});

interface MacDesktopCanvasProps {
  availableApps: NavEntry[];
  windows: OSWindow[];
  activeMusicTrack: { title: string; artist: string; cover?: string | null } | null;
  onOpenApp: (req: AppLaunchRequest) => void;
  onOpenSettings: () => void;
  onOpenWallpaper: () => void;
  onToggleTheme: () => void;
  theme: 'light' | 'dark';
  /** When the Drape wallpaper is active, render the live cloth behind the icons. */
  drapeBackground?: boolean;
  onTileWindows: () => void;
  onCascadeWindows: () => void;
  onShowDesktop: () => void;
  onToggleMissionControl: () => void;
  onRefreshDesktop?: () => void;
  hiddenDockIds?: string[];
  onRestoreDockItems?: () => void;
  favoriteGames?: GameItem[];
  onPlayGame?: (game: GameItem) => void;
  isAdmin?: boolean;
  isHeadAdmin?: boolean;
}

/**
 * Interactive Frosted desktop surface with live drape wallpaper and a clean right-click context menu.
 */
export interface CustomDesktopItem {
  id: string;
  name: string;
  type: 'folder' | 'file';
  content?: string;
  x: number;
  y: number;
}

type DesktopPos = { x: number; y: number };

const DESKTOP_POS_KEY = 'melted_desktop_positions_v2';
const LEGACY_DESKTOP_KEY = 'melted_desktop_items_v1';
const DESKTOP_MIGRATED_KEY = 'melted_desktop_migrated_v2';

function readDesktopPositions(): Record<string, DesktopPos> {
  try {
    const raw = localStorage.getItem(DESKTOP_POS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return {};
}

function readLegacyDesktopItems(): CustomDesktopItem[] {
  try {
    const raw = localStorage.getItem(LEGACY_DESKTOP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function desktopCategory(
  entry: OSFileEntry
): 'folder' | 'image' | 'video' | 'audio' | 'pdf' | 'html' | 'text' | 'code' | 'archive' | 'other' {
  if (entry.kind === 'folder') return 'folder';
  const mt = (entry.mimeType || '').toLowerCase();
  const ext = (entry.name.split('.').pop() || '').toLowerCase();
  if (mt.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext)) return 'image';
  if (mt.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'm4v', 'avi'].includes(ext)) return 'video';
  if (mt.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'opus'].includes(ext)) return 'audio';
  if (mt === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mt === 'text/html' || ['html', 'htm', 'xhtml'].includes(ext)) return 'html';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || mt.includes('zip') || mt.includes('compressed')) return 'archive';
  if (['js', 'ts', 'tsx', 'jsx', 'css', 'json', 'py', 'java', 'cpp', 'c', 'rs', 'go', 'sql', 'xml', 'yml', 'yaml'].includes(ext)) return 'code';
  if (mt.startsWith('text/') || ['txt', 'md', 'csv', 'log', 'ini'].includes(ext)) return 'text';
  return 'other';
}

const DESKTOP_COL_W = 104;
const DESKTOP_ROW_H = 122;
const DESKTOP_ROWS_PER_COL = 5;
const DESKTOP_GRID_X = 20;
const DESKTOP_GRID_Y = 20;
/** Approximate footprint of a desktop icon cell used for overlap detection. */
const DESKTOP_ITEM_W = 92;
const DESKTOP_ITEM_H = 112;

function desktopAutoSlot(index: number): DesktopPos {
  const col = Math.floor(index / DESKTOP_ROWS_PER_COL);
  const row = index % DESKTOP_ROWS_PER_COL;
  return {
    x: DESKTOP_GRID_X + col * DESKTOP_COL_W,
    y: DESKTOP_GRID_Y + row * DESKTOP_ROW_H,
  };
}

function desktopPositionsOverlap(a: DesktopPos, b: DesktopPos): boolean {
  return Math.abs(a.x - b.x) < DESKTOP_ITEM_W && Math.abs(a.y - b.y) < DESKTOP_ITEM_H;
}

/** Finds the first grid slot on the desktop that does not overlap any occupied position. */
function findFreeDesktopSlot(occupied: DesktopPos[], maxSlots = 400): DesktopPos {
  for (let i = 0; i < maxSlots; i += 1) {
    const slot = desktopAutoSlot(i);
    if (!occupied.some((pos) => desktopPositionsOverlap(slot, pos))) {
      return slot;
    }
  }
  // Fallback far to the right of everything
  const rightMost = occupied.reduce((max, p) => Math.max(max, p.x), 0);
  return { x: rightMost + DESKTOP_ITEM_W + 16, y: DESKTOP_GRID_Y };
}

const DesktopEntryThumb: React.FC<{ entry: OSFileEntry }> = ({ entry }) => {
  const cat = desktopCategory(entry);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (entry.kind !== 'file' || !entry.blob || (cat !== 'image' && cat !== 'video')) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(entry.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [entry.blob, entry.kind, cat]);

  if (cat === 'folder') {
    return (
      <div className="w-12 h-12 rounded-2xl bg-amber-500/90 dark:bg-amber-600/90 shadow-lg flex items-center justify-center text-white mb-1.5 group-hover:scale-105 transition-transform">
        <Folder className="w-6 h-6 fill-white/25" />
      </div>
    );
  }

  if (cat === 'image' && url) {
    return (
      <div className="w-12 h-12 rounded-xl overflow-hidden bg-black/25 shadow-lg ring-1 ring-white/25 mb-1.5 group-hover:scale-105 transition-transform">
        <img src={url} alt={entry.name} draggable={false} className="w-full h-full object-cover" />
      </div>
    );
  }

  if (cat === 'video' && url) {
    return (
      <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-black/45 shadow-lg ring-1 ring-white/25 mb-1.5 group-hover:scale-105 transition-transform">
        <video
          src={`${url}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          className="w-full h-full object-cover pointer-events-none"
        />
        <Play className="w-4 h-4 text-white absolute inset-0 m-auto drop-shadow" />
      </div>
    );
  }

  const meta =
    cat === 'audio'
      ? { Icon: FileAudio, cls: 'bg-pink-500/90 text-white' }
      : cat === 'pdf'
        ? { Icon: FileText, cls: 'bg-rose-500/90 text-white' }
        : cat === 'html'
          ? { Icon: FileCode2, cls: 'bg-orange-500/90 text-white' }
          : cat === 'text'
          ? { Icon: FileText, cls: 'bg-sky-500/90 text-white' }
          : cat === 'code'
            ? { Icon: FileCode2, cls: 'bg-amber-500/90 text-white' }
            : cat === 'archive'
              ? { Icon: FileArchive, cls: 'bg-orange-500/90 text-white' }
              : cat === 'image' || cat === 'video'
                ? { Icon: cat === 'image' ? FileImage : FileVideo, cls: 'bg-violet-500/90 text-white' }
                : { Icon: FileIcon, cls: 'bg-zinc-600/85 text-white' };

  return (
    <div
      className={`w-12 h-12 rounded-2xl ${meta.cls} shadow-lg flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform`}
    >
      <meta.Icon className="w-6 h-6" />
    </div>
  );
};

/**
 * Interactive Frosted desktop surface backed by the shared OS file system (Desktop folder),
 * with live drape wallpaper, custom desktop files/folders, thumbnails, and right-click menu.
 */
export const MacDesktopCanvas: React.FC<MacDesktopCanvasProps> = React.memo(({
  windows,
  onOpenApp,
  onOpenSettings,
  onOpenWallpaper,
  onToggleTheme,
  theme,
  drapeBackground = false,
  onTileWindows,
  onCascadeWindows,
  onShowDesktop,
  onToggleMissionControl,
  onRefreshDesktop,
  hiddenDockIds = [],
  onRestoreDockItems,
}) => {
  const [ctxMenu, setCtxMenu] = useState<WindowsContextMenuState | null>(null);
  const [entries, setEntries] = useState<OSFileEntry[]>([]);
  const [positions, setPositions] = useState<Record<string, DesktopPos>>(() => readDesktopPositions());
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadPosRef = useRef<DesktopPos | null>(null);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;

  useEffect(() => {
    try {
      localStorage.setItem(DESKTOP_POS_KEY, JSON.stringify(positions));
    } catch {}
  }, [positions]);

  const refresh = useCallback(async () => {
    const all = await listAllEntries();
    setEntries(all.filter((e) => e.parentId === SYSTEM_FOLDER_IDS.DESKTOP));
  }, []);

  // Load desktop entries, migrate legacy localStorage desktop items once, and stay in sync with the file system.
  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      try {
        // Purge old demo/welcome files that previous builds seeded onto the Desktop.
        await cleanupLegacyDesktopWelcomeSeeds();

        // Claim the migration atomically before any await so StrictMode/double
        // mounts can never replay the legacy items a second time.
        if (!localStorage.getItem(DESKTOP_MIGRATED_KEY)) {
          localStorage.setItem(DESKTOP_MIGRATED_KEY, '1');
          const legacy = readLegacyDesktopItems();
          localStorage.removeItem(LEGACY_DESKTOP_KEY);
          if (legacy.length) {
            const existing = await listAllEntries();
            const existingDesktopNames = new Set(
              existing
                .filter((e) => e.parentId === SYSTEM_FOLDER_IDS.DESKTOP)
                .map((e) => e.name.toLowerCase())
            );
            const welcomeRe =
              /^(welcome(\s+to\s+(melted|frosted))?|read\s?me|getting\s+started|start\s+here)(\s*\(\d+\))?\.(txt|md|html?)$/i;
            const migratedPos: Record<string, DesktopPos> = {};
            for (const item of legacy) {
              const rawName = String(item.name || '').trim();
              if (!rawName) continue;
              const name =
                item.type === 'folder'
                  ? rawName
                  : /\.[a-z0-9]+$/i.test(rawName)
                    ? rawName
                    : `${rawName}.txt`;
              if (item.type !== 'folder' && welcomeRe.test(name)) continue;
              if (existingDesktopNames.has(name.toLowerCase())) continue;
              const created =
                item.type === 'folder'
                  ? await createFolder(rawName, SYSTEM_FOLDER_IDS.DESKTOP)
                  : await createTextFile(name, item.content || '', SYSTEM_FOLDER_IDS.DESKTOP);
              existingDesktopNames.add(created.name.toLowerCase());
              migratedPos[created.id] = { x: item.x, y: item.y };
            }
            if (!cancelled && Object.keys(migratedPos).length) {
              setPositions((prev) => ({ ...prev, ...migratedPos }));
            }
          }
        }
      } catch {}
      if (!cancelled) await refresh();
    };
    void bootstrap();
    const unsub = subscribeFileSystem(() => {
      void refresh();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [refresh]);

  const perfLite = useMemo(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite'),
    []
  );
  const hasVisibleWindow = useMemo(
    () => windows.some((w) => !w.minimized),
    [windows]
  );

  const clampPos = useCallback((x: number, y: number): DesktopPos => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const maxX = rect ? Math.max(8, rect.width - 96) : 1200;
    const maxY = rect ? Math.max(8, rect.height - 124) : 800;
    return {
      x: Math.max(8, Math.min(maxX, x)),
      y: Math.max(8, Math.min(maxY, y)),
    };
  }, []);

  const canvasPoint = useCallback((clientX: number, clientY: number): DesktopPos => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return {
      x: clientX - (rect?.left || 0) - 36,
      y: clientY - (rect?.top || 0) - 24,
    };
  }, []);

  // Resolve a non-overlapping position for every desktop entry:
  // entries with saved positions keep them; the rest fill the first free grid slot.
  const resolvedPositions = useMemo(() => {
    const map: Record<string, DesktopPos> = {};
    const occupied: DesktopPos[] = [];
    for (const entry of entries) {
      const p = positions[entry.id];
      if (p) {
        map[entry.id] = p;
        occupied.push(p);
      }
    }
    for (const entry of entries) {
      if (!map[entry.id]) {
        const slot = findFreeDesktopSlot(occupied);
        map[entry.id] = slot;
        occupied.push(slot);
      }
    }
    return map;
  }, [entries, positions]);

  const occupiedPositions = useCallback((): DesktopPos[] => {
    return Object.values(resolvedPositions);
  }, [resolvedPositions]);

  const nextFreePosition = useCallback(
    (preferred?: DesktopPos): DesktopPos => {
      const occupied = occupiedPositions();
      if (preferred) {
        const clamped = clampPos(preferred.x, preferred.y);
        if (!occupied.some((p) => desktopPositionsOverlap(clamped, p))) return clamped;
      }
      return findFreeDesktopSlot(occupied);
    },
    [clampPos, occupiedPositions]
  );

  const handleCreateFolder = useCallback(
    async (pos: DesktopPos) => {
      const created = await createFolder('New Folder', SYSTEM_FOLDER_IDS.DESKTOP);
      const target = nextFreePosition(pos);
      setPositions((prev) => ({ ...prev, [created.id]: target }));
      setSelectedItemId(created.id);
      setEditingItemId(created.id);
      setEditingName(created.name);
    },
    [nextFreePosition]
  );

  const handleCreateFile = useCallback(
    async (pos: DesktopPos) => {
      const created = await createTextFile('Untitled Note.txt', '', SYSTEM_FOLDER_IDS.DESKTOP);
      const target = nextFreePosition(pos);
      setPositions((prev) => ({ ...prev, [created.id]: target }));
      setSelectedItemId(created.id);
      setEditingItemId(created.id);
      setEditingName(created.name);
    },
    [nextFreePosition]
  );

  const handleUploadFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (!list.length) return;
      pendingUploadPosRef.current = null;
      const occupiedBefore = occupiedPositions();
      const created = await uploadFilesToExplorer(list, SYSTEM_FOLDER_IDS.DESKTOP, false);
      setPositions((prev) => {
        const next = { ...prev };
        const occupied = [...occupiedBefore];
        created.forEach((entry) => {
          const slot = findFreeDesktopSlot(occupied);
          next[entry.id] = slot;
          occupied.push(slot);
        });
        return next;
      });
      if (created[0]) setSelectedItemId(created[0].id);
    },
    [occupiedPositions]
  );

  // Drag desktop icons to reposition them (persisted in localStorage via `positions`).
  const suppressClickRef = useRef(false);
  const handleItemPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, entry: OSFileEntry) => {
      if (editingItemId === entry.id) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if ((e.target as HTMLElement).closest('input')) return;
      const origin = resolvedPositions[entry.id] || { x: DESKTOP_GRID_X, y: DESKTOP_GRID_Y };
      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!moved) {
          if (Math.hypot(dx, dy) < 4) return;
          moved = true;
        }
        const target = clampPos(origin.x + dx, origin.y + dy);
        setPositions((prev) => ({ ...prev, [entry.id]: target }));
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (moved) {
          suppressClickRef.current = true;
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 0);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [clampPos, editingItemId, resolvedPositions]
  );

  const commitRename = useCallback(
    async (entry: OSFileEntry) => {
      const name = editingName.trim();
      setEditingItemId(null);
      if (name && name !== entry.name) {
        await renameEntry(entry.id, name);
      }
    },
    [editingName]
  );

  const openEntry = useCallback(
    (entry: OSFileEntry) => {
      if (entry.kind === 'folder') {
        onOpenApp({ app: 'files', filesFolderId: entry.id });
        return;
      }
      const cat = desktopCategory(entry);
      if (cat === 'text' || cat === 'code') {
        onOpenApp({ app: 'notepad', notepadEntryId: entry.id });
        return;
      }
      onOpenApp({
        app: 'files',
        filesFolderId: entry.system ? SYSTEM_FOLDER_IDS.DESKTOP : entry.parentId || SYSTEM_FOLDER_IDS.DESKTOP,
        filesHighlightId: entry.id,
        filesAutoOpen: true,
      });
    },
    [onOpenApp]
  );

  const handleDesktopContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      const pos = canvasPoint(e.clientX, e.clientY);
      const clickX = e.clientX;
      const clickY = e.clientY;
      setCtxMenu({
        x: clickX,
        y: clickY,
        title: 'Desktop',
        items: [
          {
            id: 'desk-new-folder',
            label: 'New Folder',
            icon: FolderPlus,
            onSelect: () => void handleCreateFolder(pos),
          },
          {
            id: 'desk-new-note',
            label: 'New Text Note',
            icon: FileText,
            onSelect: () => void handleCreateFile(pos),
          },
          {
            id: 'desk-upload',
            label: 'Upload Files to Desktop…',
            icon: Upload,
            onSelect: () => {
              pendingUploadPosRef.current = pos;
              fileInputRef.current?.click();
            },
          },
          { id: 'desk-sep-new', separator: true },
          {
            id: 'desk-refresh',
            label: 'Refresh Desktop & Icons',
            icon: RefreshCw,
            onSelect: () => {
              void refresh();
              onRefreshDesktop?.();
            },
          },
          {
            id: 'desk-wallpaper',
            label: 'Personalize Full Wallpaper…',
            icon: ImageIcon,
            onSelect: onOpenWallpaper,
          },
          { id: 'desk-sep-1', separator: true },
          {
            id: 'desk-taskview',
            label: `Task View & Switcher (${windows.length})`,
            icon: LayoutGrid,
            onSelect: onToggleMissionControl,
          },
          {
            id: 'desk-tile',
            label: 'Tile Windows Side-by-Side',
            icon: PanelLeft,
            disabled: windows.length < 2,
            onSelect: onTileWindows,
          },
          {
            id: 'desk-cascade',
            label: 'Cascade Windows',
            icon: Layers,
            disabled: windows.length < 2,
            onSelect: onCascadeWindows,
          },
          {
            id: 'desk-show',
            label: 'Show Desktop (Minimize All)',
            icon: Minimize2,
            onSelect: onShowDesktop,
          },
          { id: 'desk-sep-2', separator: true },
          {
            id: 'desk-theme',
            label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
            icon: theme === 'dark' ? Sun : Moon,
            onSelect: onToggleTheme,
          },
          {
            id: 'desk-settings',
            label: 'Display & System Settings…',
            icon: Settings,
            onSelect: onOpenSettings,
          },
          {
            id: 'desk-files',
            label: 'Open Files Explorer',
            icon: FolderOpen,
            onSelect: () => onOpenApp({ app: 'files' }),
          },
          {
            id: 'desk-games',
            label: 'Open Games Library',
            icon: Gamepad2,
            onSelect: () => onOpenApp({ app: 'games' }),
          },
          ...(hiddenDockIds.length > 0 && onRestoreDockItems
            ? [
                {
                  id: 'desk-restore-dock',
                  label: `Restore Dock Icons (${hiddenDockIds.length})`,
                  icon: RotateCcw,
                  onSelect: onRestoreDockItems,
                },
              ]
            : []),
        ],
      });
    },
    [
      canvasPoint,
      handleCreateFolder,
      handleCreateFile,
      refresh,
      windows.length,
      hiddenDockIds.length,
      theme,
      onRefreshDesktop,
      onOpenApp,
      onToggleMissionControl,
      onTileWindows,
      onCascadeWindows,
      onShowDesktop,
      onRestoreDockItems,
      onToggleTheme,
      onOpenWallpaper,
      onOpenSettings,
    ]
  );

  return (
    <div
      ref={canvasRef}
      onContextMenu={handleDesktopContextMenu}
      onClick={() => setSelectedItemId(null)}
      className="absolute inset-0 select-none overflow-hidden"
    >
      {/* Hidden uploader for adding files straight to the Desktop folder */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Drape wallpaper: a live curtain that can be pushed and grabbed; pauses GPU loop behind open windows */}
      {drapeBackground && (
        <DrapeBackground
          aria-hidden="true"
          className="absolute inset-0 z-0 h-full w-full !min-h-0"
          interactive={!perfLite && !hasVisibleWindow}
          paused={hasVisibleWindow}
          wind={perfLite ? 0 : 1}
          pleat={34}
        />
      )}

      {/* Render Desktop Files and Folders (shared with the File Explorer Desktop folder) */}
      {entries.map((entry, index) => {
        const pos = resolvedPositions[entry.id] || desktopAutoSlot(index);
        const isSelected = selectedItemId === entry.id;
        const isEditing = editingItemId === entry.id;
        const isFolder = entry.kind === 'folder';

        return (
          <div
            key={entry.id}
            onPointerDown={(e) => handleItemPointerDown(e, entry)}
            onClick={(e) => {
              e.stopPropagation();
              if (suppressClickRef.current) return;
              setSelectedItemId(entry.id);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              openEntry(entry);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setSelectedItemId(entry.id);
              setCtxMenu({
                x: e.clientX,
                y: e.clientY,
                title: entry.name,
                items: [
                  {
                    id: 'item-open',
                    label: isFolder ? 'Open Folder' : 'Open File',
                    icon: FolderOpen,
                    onSelect: () => openEntry(entry),
                  },
                  {
                    id: 'item-rename',
                    label: 'Rename',
                    icon: Pencil,
                    onSelect: () => {
                      setEditingItemId(entry.id);
                      setEditingName(entry.name);
                    },
                  },
                  ...(entry.kind === 'file'
                    ? [
                        {
                          id: 'item-download',
                          label: 'Download to device',
                          icon: Download,
                          onSelect: () => exportEntryToDevice(entry),
                        },
                      ]
                    : []),
                  { id: 'item-sep', separator: true },
                  {
                    id: 'item-delete',
                    label: 'Delete',
                    icon: Trash2,
                    danger: true,
                    onSelect: () => {
                      void deleteEntries([entry.id]).then(() => {
                        setPositions((prev) => {
                          if (!(entry.id in prev)) return prev;
                          const next = { ...prev };
                          delete next[entry.id];
                          return next;
                        });
                      });
                    },
                  },
                ],
              });
            }}
            style={{
              position: 'absolute',
              left: `${pos.x}px`,
              top: `${pos.y}px`,
            }}
            className={`group flex flex-col items-center w-20 p-2 rounded-xl cursor-grab active:cursor-grabbing touch-none transition-colors ${
              isSelected
                ? 'bg-white/20 dark:bg-white/15 ring-1 ring-white/30 backdrop-blur-md'
                : 'hover:bg-white/10'
            }`}
          >
            <DesktopEntryThumb entry={entry} />
            {isEditing ? (
              <input
                type="text"
                autoFocus
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onBlur={() => void commitRename(entry)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    void commitRename(entry);
                  } else if (e.key === 'Escape') {
                    setEditingItemId(null);
                  }
                }}
                className="w-full text-center text-xs font-medium bg-black/60 text-white rounded px-1 outline-none"
              />
            ) : (
              <span className="text-[11.5px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] text-center line-clamp-2 w-full select-none">
                {entry.name}
              </span>
            )}
          </div>
        );
      })}

      {/* Windows-Style Desktop Context Menu */}
      <WindowsContextMenu menu={ctxMenu} onClose={() => setCtxMenu(null)} />
    </div>
  );
});

interface MacMissionControlProps {
  open: boolean;
  windows: OSWindow[];
  availableApps: NavEntry[];
  isAdmin?: boolean;
  isHeadAdmin?: boolean;
  onClose: () => void;
  onSelectWindow: (windowId: string) => void;
  onCloseWindow: (windowId: string) => void;
  onOpenApp: (req: AppLaunchRequest) => void;
  onTileWindows: () => void;
  onCascadeWindows: () => void;
  onShowDesktop: () => void;
}

/**
 * macOS Mission Control / Exposé overlay powered by Aceternity FocusCards.
 */
export const MacMissionControl: React.FC<MacMissionControlProps> = ({
  open,
  windows,
  availableApps,
  isAdmin,
  isHeadAdmin,
  onClose,
  onSelectWindow,
  onCloseWindow,
  onOpenApp,
  onTileWindows,
  onCascadeWindows,
  onShowDesktop,
}) => {
  const cards: FocusCardItem[] = windows.map((win) => {
    const activeTab = win.tabs.find((t) => t.id === win.activeTabId) || win.tabs[0];
    const meta = getAppMeta(activeTab.app, isAdmin, isHeadAdmin);
    const Icon = meta.icon;
    return {
      id: win.id,
      title: getWindowTabDisplayTitle(activeTab, isAdmin, isHeadAdmin),
      subtitle: meta.description,
      badge: win.minimized ? 'Minimized' : win.maximized ? 'Full Screen' : undefined,
      accentColor: meta.accent,
      icon: <Icon className="w-5 h-5" />,
      onSelect: () => {
        onSelectWindow(win.id);
        onClose();
      },
      onClose: () => onCloseWindow(win.id),
    };
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Mission Control"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[540] bg-black/68 backdrop-blur-md flex flex-col justify-between p-5 sm:p-8 overflow-y-auto"
        >
          {/* Top Bar */}
          <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Mission Control
              </h2>
              <p className="text-xs sm:text-sm text-white/65">
                {windows.length === 0
                  ? 'No open windows — launch any app below'
                  : `${windows.length} open ${windows.length === 1 ? 'window' : 'windows'} · Click to focus`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {windows.length >= 2 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onTileWindows();
                      onClose();
                    }}
                    className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer transition-colors"
                  >
                    Tile side-by-side
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCascadeWindows();
                      onClose();
                    }}
                    className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer transition-colors"
                  >
                    Cascade
                  </button>
                </>
              )}
              {windows.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onShowDesktop();
                    onClose();
                  }}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer transition-colors"
                >
                  Desktop
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Mission Control"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Open Windows FocusCards Grid */}
          <div className="max-w-5xl w-full mx-auto my-8 flex-1 flex items-center">
            {cards.length > 0 ? (
              <FocusCards cards={cards} />
            ) : (
              <div className="w-full py-12 text-center text-white/60 text-sm">
                Pick an app below to open a new window.
              </div>
            )}
          </div>

          {/* Bottom Quick Launch Strip */}
          <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-center gap-2 pb-4">
            {availableApps.map((entry) => {
              const Icon = entry.icon;
              return (
                <MagneticButton
                  key={`mc-launch-${entry.id}`}
                  maxOffset={5}
                  onClick={() => {
                    onOpenApp({ app: entry.id });
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/22 border border-white/15 text-white text-xs font-semibold transition-colors"
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{entry.shortLabel}</span>
                </MagneticButton>
              );
            })}
            <MagneticButton
              maxOffset={5}
              onClick={() => {
                onOpenApp({ app: 'music', musicSection: 'library' });
                onClose();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/22 border border-white/15 text-white text-xs font-semibold transition-colors"
            >
              <Library className="w-3.5 h-3.5" />
              <span>Music · Library</span>
            </MagneticButton>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
