import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion, useMotionValue, animate } from 'motion/react';
import {
  Crown,
  Film,
  Gamepad2,
  LogOut,
  LucideIcon,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  Minus,
  Moon,
  Music,
  Search,
  Settings,
  Shield,
  Sliders,
  Sun,
  Tv,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { FrostHubLogo } from './FrostHubLogo';
import { DeviceStatusWidget } from './DeviceStatusWidget';
import { FloatingDock, type FloatingDockItem } from './ui/floating-dock';
import { Separator } from './ui/separator';
import { popoverVariants } from '../utils/animations';
import type { AppTab, NavigationProps } from './AppSidebar';

interface NavEntry {
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  modOnly?: boolean;
  adminOnly?: boolean;
}

const APP_ENTRIES: NavEntry[] = [
  { id: 'games', label: 'Games', shortLabel: 'Games', icon: Gamepad2 },
  { id: 'movies', label: 'Movies & Shows', shortLabel: 'Movies', icon: Film },
  { id: 'music', label: 'Music', shortLabel: 'Music', icon: Music },
  { id: 'tv', label: 'Live TV', shortLabel: 'TV', icon: Tv },
  { id: 'chat', label: 'Community', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'assistant', label: 'Assistant', shortLabel: 'Assistant', icon: MessageCircle },
  { id: 'mod', label: 'Moderation', shortLabel: 'Mod', icon: Shield, modOnly: true },
  { id: 'ranks', label: 'Ranks', shortLabel: 'Ranks', icon: UserCog, adminOnly: true },
];

export function getTabTitle(tab: AppTab, isAdmin?: boolean, isHeadAdmin?: boolean): string {
  if (tab === 'mod' && (isAdmin || isHeadAdmin)) return 'Admin';
  return APP_ENTRIES.find((e) => e.id === tab)?.label || 'Frosted';
}

function getVisibleEntries(
  disabledTabs: AppTab[] = [],
  isModerator = false,
  isAdmin = false,
  isHeadAdmin = false
): NavEntry[] {
  return APP_ENTRIES.filter((item) => {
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

interface MacMenuBarProps extends NavigationProps {
  windowOpen: boolean;
  windowMinimized: boolean;
  onRestoreWindow: () => void;
  onCloseWindow: () => void;
}

/**
 * Authentic slim macOS top menu bar (28px).
 */
export const MacMenuBar: React.FC<MacMenuBarProps> = React.memo((props) => {
  const {
    currentTab,
    onGoHome,
    showFavoritesOnly,
    onToggleFavoritesOnly,
    theme,
    onToggleTheme,
    onOpenThemeSelector,
    onOpenStartupConfig,
    onOpenCommandPalette,
    frostedAccount,
    onOpenAuthModal,
    onFrostedSignOut,
    isAdmin,
    isHeadAdmin,
    userRank,
    windowOpen,
    windowMinimized,
    onRestoreWindow,
    onCloseWindow,
  } = props;

  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accountOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  const activeTitle =
    !windowOpen || windowMinimized
      ? 'Frosted'
      : getTabTitle(currentTab, isAdmin, isHeadAdmin);
  const rankLabel = getRankLabel(userRank);

  return (
    <header
      aria-label="macOS menu bar"
      className="relative z-[300] h-7 shrink-0 px-3 flex items-center justify-between gap-3 border-b border-black/[0.08] dark:border-white/[0.07] bg-white/80 dark:bg-[#111216]/80 text-zinc-900 dark:text-zinc-100 select-none text-[12px]"
    >
      {/* Left: Brand + Active App + Concise Menus */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => {
            if (windowMinimized) onRestoreWindow();
            else if (windowOpen) onCloseWindow();
            else onGoHome();
          }}
          title={windowOpen && !windowMinimized ? 'Show desktop' : 'Frosted'}
          aria-label="Frosted home"
          className="cursor-pointer flex items-center shrink-0 opacity-90 hover:opacity-100 transition-opacity"
        >
          <FrostHubLogo size="sm" />
        </button>

        <button
          type="button"
          onClick={windowMinimized ? onRestoreWindow : undefined}
          className="font-semibold tracking-tight text-zinc-950 dark:text-white truncate cursor-pointer text-[12px]"
        >
          {activeTitle}
        </button>

        <nav aria-label="Menu bar" className="hidden md:flex items-center gap-0.5 ml-0.5">
          <button
            type="button"
            onClick={onOpenStartupConfig}
            className="px-2 py-0.5 rounded text-[12px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
          >
            Settings
          </button>
        </nav>
      </div>

      {/* Right: Spotlight + Theme + Status + Account */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Spotlight (⌘K)"
            aria-label="Spotlight"
            className="h-5.5 px-1.5 rounded flex items-center gap-1 text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          aria-label="Toggle theme"
          className="w-5.5 h-5.5 rounded flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onOpenStartupConfig}
          title="Settings"
          aria-label="Settings"
          className="md:hidden w-5.5 h-5.5 rounded flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        <div className="hidden sm:flex items-center">
          <DeviceStatusWidget placement="bottom-right" />
        </div>

        <div ref={accountRef} className="relative">
          {frostedAccount ? (
            <button
              type="button"
              onClick={() => setAccountOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              className="h-5.5 px-1.5 rounded flex items-center gap-1.5 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              {frostedAccount.avatarUrl ? (
                <img
                  src={frostedAccount.avatarUrl}
                  alt={frostedAccount.displayName || frostedAccount.username}
                  className="w-4 h-4 rounded-full object-cover"
                />
              ) : (
                <span
                  className="w-4 h-4 rounded-full text-white text-[9.5px] font-semibold flex items-center justify-center"
                  style={{ backgroundColor: frostedAccount.avatarColor || 'var(--brand-blue)' }}
                >
                  {(frostedAccount.displayName || frostedAccount.username).charAt(0).toUpperCase()}
                </span>
              )}
              <span className="hidden sm:inline text-[11.5px] font-medium max-w-[96px] truncate">
                {frostedAccount.displayName || frostedAccount.username}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuthModal?.('login')}
              className="h-5 px-2 rounded text-[11.5px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              Sign in
            </button>
          )}

          <AnimatePresence>
            {accountOpen && frostedAccount && (
              <motion.div
                role="menu"
                variants={popoverVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="absolute right-0 top-full mt-1.5 w-48 p-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] shadow-2xl z-[400]"
              >
                <div className="px-2 py-1.5 mb-0.5">
                  <p className="text-[12.5px] font-semibold text-[var(--foreground)] truncate">
                    {frostedAccount.displayName || frostedAccount.username}
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                    @{frostedAccount.username}
                    {rankLabel ? ` · ${rankLabel}` : ''}
                  </p>
                </div>
                <Separator className="my-1" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountOpen(false);
                    onOpenAuthModal?.('login');
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] transition-colors cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
                  <span>Switch account</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountOpen(false);
                    onOpenStartupConfig();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12px] font-medium text-[var(--foreground)] hover:bg-[var(--secondary)] transition-colors cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
                  <span>Preferences</span>
                </button>
                {onFrostedSignOut && (
                  <>
                    <Separator className="my-1" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        onFrostedSignOut();
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12px] font-medium text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign out</span>
                    </button>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
});

interface MacWindowProps {
  title: string;
  subtitle?: string;
  maximized: boolean;
  onClose: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  children: React.ReactNode;
}

/**
 * Crisp draggable macOS application window with traffic-light controls (close, minimize, maximize).
 */
export const MacWindow: React.FC<MacWindowProps> = ({
  title,
  subtitle,
  maximized,
  onClose,
  onMinimize,
  onToggleMaximize,
  children,
}) => {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  // Smoothly return window to (0, 0) whenever maximized so it fills edge-to-edge cleanly
  useEffect(() => {
    if (maximized) {
      animate(x, 0, { type: 'spring', stiffness: 420, damping: 36 });
      animate(y, 0, { type: 'spring', stiffness: 420, damping: 36 });
    }
  }, [maximized, x, y]);

  const handleTitlebarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (maximized) return;
    if (e.button !== 0) return;
    // Don't start drag when clicking traffic-light controls
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: x.get(),
      originY: y.get(),
    };
    setDragging(true);

    const onMove = (ev: PointerEvent) => {
      const state = dragRef.current;
      if (!state) return;
      const dx = ev.clientX - state.startX;
      const dy = ev.clientY - state.startY;
      // Keep window titlebar comfortably reachable on screen
      const maxX = Math.max(120, window.innerWidth * 0.45);
      const maxY = Math.max(100, window.innerHeight * 0.42);
      const clampedX = Math.max(-maxX, Math.min(maxX, state.originX + dx));
      const clampedY = Math.max(-maxY, Math.min(maxY, state.originY + dy));
      x.set(clampedX);
      y.set(clampedY);
    };

    const onUp = () => {
      dragRef.current = null;
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <motion.div
      style={{ x, y }}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.65 }}
      className={`relative flex flex-col overflow-hidden bg-[var(--background)] shadow-[0_26px_80px_-18px_rgba(0,0,0,0.68)] transition-[border-radius,width,height] duration-200 ${
        maximized
          ? 'w-full h-full rounded-none border-0'
          : 'w-[min(1260px,100%)] h-[min(780px,100%)] rounded-xl sm:rounded-2xl border border-black/15 dark:border-white/[0.11]'
      }`}
    >
      {/* Clean macOS Window Titlebar (draggable when floating; no right-side expand button) */}
      <div
        onPointerDown={handleTitlebarPointerDown}
        onDoubleClick={onToggleMaximize}
        className={`group/titlebar relative h-10 shrink-0 px-3.5 flex items-center justify-between border-b border-black/[0.07] dark:border-white/[0.07] bg-zinc-100/95 dark:bg-[#14151a] select-none touch-none ${
          maximized ? 'cursor-default' : dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Classic traffic-light window controls */}
        <div className="flex items-center gap-2 z-10">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close window"
            title="Close window"
            className="w-3 h-3 rounded-full bg-[#ff5f57] border border-black/15 flex items-center justify-center cursor-pointer transition-transform active:scale-90"
          >
            <X className="w-2 h-2 text-[#4c0002] opacity-0 group-hover/titlebar:opacity-100 transition-opacity" strokeWidth={3} />
          </button>
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize window"
            title="Minimize"
            className="w-3 h-3 rounded-full bg-[#febc2e] border border-black/15 flex items-center justify-center cursor-pointer transition-transform active:scale-90"
          >
            <Minus className="w-2 h-2 text-[#5a3b00] opacity-0 group-hover/titlebar:opacity-100 transition-opacity" strokeWidth={3} />
          </button>
          <button
            type="button"
            onClick={onToggleMaximize}
            aria-label={maximized ? 'Restore window' : 'Maximize window'}
            title={maximized ? 'Exit full screen' : 'Full screen'}
            className="w-3 h-3 rounded-full bg-[#28c840] border border-black/15 flex items-center justify-center cursor-pointer transition-transform active:scale-90"
          >
            {maximized ? (
              <Minimize2 className="w-[7px] h-[7px] text-[#004400] opacity-0 group-hover/titlebar:opacity-100 transition-opacity" strokeWidth={3} />
            ) : (
              <Maximize2 className="w-[7px] h-[7px] text-[#004400] opacity-0 group-hover/titlebar:opacity-100 transition-opacity" strokeWidth={3} />
            )}
          </button>
        </div>

        {/* Centered window title */}
        <div className="pointer-events-none absolute inset-x-0 flex items-center justify-center gap-2 px-20">
          <span className="text-[12.5px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
            {title}
          </span>
          {subtitle && (
            <span className="hidden sm:inline text-[11px] font-normal text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
              {subtitle}
            </span>
          )}
        </div>

        {/* Clean empty right side matching real macOS */}
        <div className="w-12" aria-hidden="true" />
      </div>

      {/* Window Content Surface */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        {children}
      </div>
    </motion.div>
  );
};

interface MacAppDockProps extends NavigationProps {
  windowOpen: boolean;
  windowMinimized: boolean;
  hidden?: boolean;
  onDockAppClick: (tab: AppTab) => void;
}

/**
 * Clean centered macOS Dock matching Aceternity FloatingDock aesthetic:
 * crisp circular icons inside a calm matte rounded container.
 * Auto-hides while a window is maximized (hover bottom edge to peek, or minimize/restore to show).
 */
export const MacAppDock: React.FC<MacAppDockProps> = React.memo((props) => {
  const {
    currentTab,
    onDockAppClick,
    onlineCount,
    onOpenStartupConfig,
    onOpenCommandPalette,
    disabledTabs = [],
    isModerator = false,
    isAdmin = false,
    isHeadAdmin = false,
    windowOpen,
    windowMinimized,
    hidden = false,
  } = props;

  const [peeking, setPeeking] = useState(false);

  useEffect(() => {
    if (!hidden) setPeeking(false);
  }, [hidden]);

  const isDockVisible = !hidden || peeking;

  const entries = getVisibleEntries(disabledTabs, isModerator, isAdmin, isHeadAdmin);

  const items: FloatingDockItem[] = entries.map(({ id, label, icon: Icon }) => {
    const isRunning = windowOpen && currentTab === id;
    const isFocused = isRunning && !windowMinimized;
    const displayLabel = id === 'mod' && (isAdmin || isHeadAdmin) ? 'Admin' : label;
    return {
      id,
      title: isFocused ? displayLabel : isRunning ? `${displayLabel} (Minimized)` : displayLabel,
      icon: isHeadAdmin && (id === 'mod' || id === 'ranks') ? <Crown /> : <Icon />,
      active: isRunning,
      badge: id === 'chat' && onlineCount > 0 ? onlineCount : undefined,
      onClick: () => {
        setPeeking(false);
        onDockAppClick(id);
      },
    };
  });

  if (onOpenCommandPalette) {
    items.push({
      id: 'spotlight',
      title: 'Search',
      icon: <Search />,
      separatorBefore: true,
      onClick: () => {
        setPeeking(false);
        onOpenCommandPalette();
      },
    });
  }

  items.push({
    id: 'settings',
    title: 'Settings',
    icon: <Settings />,
    separatorBefore: !onOpenCommandPalette,
    onClick: () => {
      setPeeking(false);
      onOpenStartupConfig();
    },
  });

  return (
    <>
      {/* Subtle bottom-edge hover zone to peek Dock while in full-screen maximized mode */}
      {hidden && (
        <div
          aria-hidden="true"
          onMouseEnter={() => setPeeking(true)}
          className="fixed inset-x-0 bottom-0 h-3 z-[419]"
        />
      )}

      <motion.div
        initial={false}
        animate={{
          y: isDockVisible ? 0 : 108,
          opacity: isDockVisible ? 1 : 0,
        }}
        transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.65 }}
        onMouseLeave={() => {
          if (hidden) setPeeking(false);
        }}
        className="fixed inset-x-0 bottom-[max(0.85rem,env(safe-area-inset-bottom))] z-[420] flex justify-center px-2 pointer-events-none"
      >
        <div className={isDockVisible ? 'pointer-events-auto' : 'pointer-events-none'}>
          <FloatingDock items={items} />
        </div>
      </motion.div>
    </>
  );
});

/**
 * Empty macOS desktop canvas on startup (no lock-screen clock or clutter).
 */
export const MacDesktopClock: React.FC<{ onQuickOpen?: (tab: AppTab) => void }> = () => null;
