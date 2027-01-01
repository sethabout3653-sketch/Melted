import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Crown,
  FileText,
  Film,
  FolderOpen,
  Gamepad2,
  Heart,
  Lock,
  LogOut,
  LucideIcon,
  Menu,
  MessageCircle,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Music,
  Search,
  Settings,
  Shield,
  Sun,
  Tv,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { FrostHubLogo } from './FrostHubLogo';
import { getSeasonalBrandName } from '../utils/seasonalBrand';
import { DeviceStatusWidget } from './DeviceStatusWidget';
import type { FrostedAccountSession } from '../services/frostedAuthService';
import type { UserRank } from '../services/moderationClient';
import {
  popoverVariants,
  frostSheetVariants,
  modalBackdropVariants,
  frostIconSwap,
  popSpring,
} from '../utils/animations';
import { Separator } from './ui/separator';
import { Button } from './ui/button';
import { GlowingEffect, HoverBorderGradient } from './aceternity';

export type AppTab = 'games' | 'chat' | 'movies' | 'tv' | 'music' | 'files' | 'notepad' | 'assistant' | 'mod' | 'ranks';

export interface NavigationProps {
  currentTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onGoHome: () => void;
  onlineCount: number;
  showFavoritesOnly: boolean;
  onToggleFavoritesOnly: () => void;
  onRandomGame: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenThemeSelector: () => void;
  onOpenStartupConfig: () => void;
  onOpenProfileSettings?: () => void;
  onOpenCommandPalette?: () => void;
  disabledTabs?: AppTab[];
  lockedTabs?: AppTab[];
  frostedAccount?: FrostedAccountSession | null;
  onOpenAuthModal?: (mode?: 'login' | 'signup') => void;
  onFrostedSignOut?: () => void;
  isModerator?: boolean;
  isAdmin?: boolean;
  isHeadAdmin?: boolean;
  userRank?: UserRank;
}

interface NavItemConfig {
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  modOnly?: boolean;
  adminOnly?: boolean;
}

const ALL_NAV_ITEMS: NavItemConfig[] = [
  { id: 'games', label: 'Games', shortLabel: 'Games', icon: Gamepad2 },
  { id: 'movies', label: 'Movies & TV', shortLabel: 'Movies', icon: Film },
  { id: 'music', label: 'Music', shortLabel: 'Music', icon: Music },
  { id: 'files', label: 'Files', shortLabel: 'Files', icon: FolderOpen },
  { id: 'notepad', label: 'Notepad', shortLabel: 'Notepad', icon: FileText },
  { id: 'chat', label: 'Community', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'assistant', label: 'Assistant', shortLabel: 'Assistant', icon: MessageCircle },
  { id: 'mod', label: 'Moderation', shortLabel: 'Mod', icon: Shield, modOnly: true },
];

const MOBILE_PRIMARY_IDS: AppTab[] = ['games', 'movies', 'music', 'chat'];

function getVisibleNavItems(
  disabledTabs: AppTab[] = [],
  isModerator = false,
  isAdmin = false,
  isHeadAdmin = false
): NavItemConfig[] {
  return ALL_NAV_ITEMS.filter((item) => {
    if (item.id === 'files' || item.id === 'notepad') return true;
    if (item.adminOnly) return isAdmin || isHeadAdmin;
    if (item.modOnly) return isModerator || isAdmin || isHeadAdmin;
    return !disabledTabs.includes(item.id);
  });
}

function getRankLabel(userRank?: UserRank): string | null {
  if (userRank === 'head_admin') return 'Head admin';
  if (userRank === 'admin') return 'Admin';
  if (userRank === 'moderator') return 'Mod';
  if (userRank === 'peasant') return 'Member';
  return null;
}

/**
 * Clean, high-FPS Desktop Left Navigation Rail (228px fixed, solid surface, zero scroll blur).
 */
export const DesktopSidebar: React.FC<NavigationProps> = React.memo((props) => {
  const {
    currentTab,
    onTabChange,
    onGoHome,
    onlineCount,
    showFavoritesOnly,
    onToggleFavoritesOnly,
    onRandomGame,
    theme,
    onToggleTheme,
    onOpenThemeSelector,
    onOpenStartupConfig,
    onOpenProfileSettings,
    onOpenCommandPalette,
    disabledTabs = [],
    lockedTabs = [],
    frostedAccount,
    onOpenAuthModal,
    onFrostedSignOut,
    isModerator = false,
    isAdmin = false,
    isHeadAdmin = false,
    userRank,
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

  const navItems = getVisibleNavItems(disabledTabs, isModerator, isAdmin, isHeadAdmin);
  const rankLabel = getRankLabel(userRank);

  return (
    <aside
      aria-label="Primary sidebar"
      className="hidden lg:flex w-[228px] shrink-0 h-full flex-col border-r border-[var(--border)] bg-[var(--background)] select-none"
    >
      {/* Brand */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--border)] shrink-0">
        <button
          type="button"
          onClick={onGoHome}
          aria-label={`Go to ${getSeasonalBrandName()} home`}
          className="cursor-pointer flex items-center rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40"
        >
          <FrostHubLogo size="sm" />
        </button>
      </div>

      {/* Quick jump trigger */}
      {onOpenCommandPalette && (
        <div className="px-3 pt-3 pb-1 shrink-0">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="relative w-full h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/55 hover:bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] flex items-center justify-between gap-2 text-[13px] transition-colors duration-100 cursor-pointer"
          >
            <GlowingEffect spread={36} proximity={48} borderWidth={1} />
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Find anything…</span>
            </span>
            <kbd className="px-1.5 h-5 inline-flex items-center rounded border border-[var(--border)] bg-[var(--background)] text-[10px] font-mono text-[var(--muted-foreground)] shrink-0">
              ⌘K
            </kbd>
          </button>
        </div>
      )}

      {/* Primary navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5 min-h-0">
        <LayoutGroup id="desktop-sidebar-nav">
          <nav aria-label="Main navigation" className="space-y-0.5">
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--muted-foreground)]">
              Explore
            </div>
            {navItems.map(({ id, label, icon: Icon }) => {
              const isActive = currentTab === id && !(id === 'games' && showFavoritesOnly);
              const isLocked = lockedTabs.includes(id) && (isModerator || isAdmin || isHeadAdmin);
              return (
                <motion.button
                  key={id}
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.98 }}
                  transition={popSpring}
                  onClick={() => onTabChange(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-[13px] transition-colors duration-150 cursor-pointer text-left ${
                    isActive
                      ? 'text-[var(--foreground)] font-semibold'
                      : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)]/60 font-medium'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.55 }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-[var(--accent)] border border-[var(--brand-blue)]/20"
                    />
                  )}
                  <motion.span
                    animate={{ scale: isActive ? 1.08 : 1 }}
                    transition={popSpring}
                    className="relative z-10 flex shrink-0 items-center justify-center"
                  >
                    <Icon
                      className={`w-4 h-4 transition-colors duration-150 ${
                        isActive ? 'text-[var(--brand-blue)]' : 'text-[var(--muted-foreground)]'
                      }`}
                    />
                  </motion.span>
                  <span className="relative z-10 truncate flex-1">
                    {id === 'mod' && (isHeadAdmin || isAdmin) ? 'Admin' : label}
                  </span>
                  {id === 'chat' && onlineCount > 0 && (
                    <span className="relative z-10 inline-flex items-center gap-1.5 text-[11px] tabular-nums font-medium text-[var(--muted-foreground)]">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 frost-pulse-soft" aria-hidden="true" />
                      {onlineCount}
                    </span>
                  )}
                  {isLocked && (
                    <Lock className="relative z-10 w-3 h-3 text-amber-500 shrink-0" aria-label="Locked for non-staff" />
                  )}
                  {(id === 'mod' || id === 'ranks') && isHeadAdmin && (
                    <Crown className="relative z-10 w-3 h-3 text-amber-500 shrink-0" />
                  )}
                </motion.button>
              );
            })}
          </nav>
        </LayoutGroup>

        {/* Settings shortcuts */}
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--muted-foreground)]">
            Yours
          </div>
          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            transition={popSpring}
            onClick={onToggleTheme}
            className="w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-[13px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)]/70 transition-colors duration-100 cursor-pointer text-left"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                variants={frostIconSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="inline-flex shrink-0"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 shrink-0" />
                )}
              </motion.span>
            </AnimatePresence>
            <span className="truncate">{theme === 'dark' ? 'Switch to light' : 'Switch to dark'}</span>
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            transition={popSpring}
            onClick={onOpenStartupConfig}
            className="group w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-[13px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)]/70 transition-colors duration-100 cursor-pointer text-left"
          >
            <Settings className="w-4 h-4 shrink-0 transition-transform duration-300 ease-out group-hover:rotate-45" />
            <span className="truncate">Preferences</span>
          </motion.button>
        </div>
      </div>

      {/* Bottom clock & account footer */}
      <div className="p-3 border-t border-[var(--border)] space-y-2 shrink-0">
        <div className="flex items-center justify-between px-0.5">
          <DeviceStatusWidget placement="top-left" />
        </div>

        <div ref={accountRef} className="relative">
          {frostedAccount ? (
            <button
              type="button"
              onClick={() => setAccountOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              className="relative w-full p-2 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]/70 flex items-center gap-2.5 text-left transition-colors duration-100 cursor-pointer"
            >
              <GlowingEffect spread={36} proximity={44} borderWidth={1} />
              {frostedAccount.avatarUrl ? (
                <img
                  src={frostedAccount.avatarUrl}
                  alt={frostedAccount.displayName || frostedAccount.username}
                  className="w-7 h-7 rounded-md object-cover shrink-0"
                />
              ) : (
                <div
                  className="w-7 h-7 rounded-md text-white flex items-center justify-center text-xs font-semibold shrink-0"
                  style={{ backgroundColor: frostedAccount.avatarColor || 'var(--brand-blue)' }}
                >
                  {(frostedAccount.displayName || frostedAccount.username).charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-[var(--foreground)] truncate leading-tight">
                  {frostedAccount.displayName || frostedAccount.username}
                </p>
                <p className="text-[11px] text-[var(--muted-foreground)] truncate leading-tight mt-0.5">
                  @{frostedAccount.username}
                  {rankLabel ? ` · ${rankLabel}` : ''}
                </p>
              </div>
            </button>
          ) : (
            <HoverBorderGradient
              type="button"
              onClick={() => onOpenAuthModal?.('login')}
              containerClassName="w-full h-9 rounded-lg"
              className="text-[13px] font-medium py-0"
            >
              Sign in
            </HoverBorderGradient>
          )}

          <AnimatePresence>
            {accountOpen && frostedAccount && (
              <motion.div
                role="menu"
                variants={popoverVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="absolute bottom-full left-0 right-0 mb-2 p-1.5 rounded-xl border border-[var(--border)] bg-[var(--popover)] shadow-xl z-[70]"
              >
                {onOpenProfileSettings && (
                  <MenuRow
                    icon={UserCog}
                    label="Customize profile"
                    onClick={() => {
                      setAccountOpen(false);
                      onOpenProfileSettings();
                    }}
                  />
                )}
                <MenuRow
                  icon={User}
                  label="Switch account"
                  onClick={() => {
                    setAccountOpen(false);
                    onOpenAuthModal?.('login');
                  }}
                />
                {onFrostedSignOut && (
                  <>
                    <Separator className="my-1" />
                    <MenuRow
                      icon={LogOut}
                      label="Sign out"
                      danger
                      onClick={() => {
                        setAccountOpen(false);
                        onFrostedSignOut();
                      }}
                    />
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </aside>
  );
});

/**
 * Compatibility export for any caller referencing DesktopTopBar.
 */
export const DesktopTopBar: React.FC<NavigationProps> = (props) => <DesktopSidebar {...props} />;

interface MenuRowProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
}

const MenuRow: React.FC<MenuRowProps> = ({ icon: Icon, label, onClick, active, danger }) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors duration-100 cursor-pointer whitespace-nowrap ${
      danger
        ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
        : active
          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
          : 'text-[var(--foreground)] hover:bg-[var(--secondary)]'
    }`}
  >
    <Icon className={`w-4 h-4 shrink-0 ${active ? 'fill-current text-rose-500' : danger ? 'text-rose-500' : 'text-[var(--muted-foreground)]'}`} />
    <span className="truncate">{label}</span>
  </button>
);

/**
 * Slim Mobile Top Bar (56px, solid surface — zero scroll blur overhead).
 */
export const MobileTopBar: React.FC<NavigationProps & { onOpenMenu: () => void }> = ({
  onGoHome,
  frostedAccount,
  onOpenMenu,
}) => (
  <header className="lg:hidden h-14 shrink-0 sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--background)] px-4 flex items-center justify-between gap-3">
    <button
      type="button"
      onClick={onGoHome}
      aria-label={`Go to ${getSeasonalBrandName()} home`}
      className="shrink-0 cursor-pointer rounded-md py-1"
    >
      <FrostHubLogo size="sm" />
    </button>

    <div className="flex items-center gap-1.5 shrink-0">
      <DeviceStatusWidget />
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open menu"
        className="min-w-[40px] min-h-[40px] -mr-1.5 flex items-center justify-center rounded-lg text-[var(--foreground)] hover:bg-[var(--secondary)] cursor-pointer touch-manipulation shrink-0 transition-colors"
      >
        {frostedAccount ? (
          frostedAccount.avatarUrl ? (
            <img
              src={frostedAccount.avatarUrl}
              alt={frostedAccount.displayName || frostedAccount.username}
              className="w-7 h-7 rounded-md object-cover"
            />
          ) : (
            <div
              className="w-7 h-7 rounded-md text-white flex items-center justify-center text-xs font-semibold"
              style={{ backgroundColor: frostedAccount.avatarColor || 'var(--brand-blue)' }}
            >
              {(frostedAccount.displayName || frostedAccount.username).charAt(0).toUpperCase()}
            </div>
          )
        ) : (
          <Menu className="w-5 h-5" />
        )}
      </button>
    </div>
  </header>
);

/**
 * Persistent Mobile Bottom Tab Bar (56px + safe-area, solid surface for 60fps).
 */
export const MobileBottomNav: React.FC<NavigationProps & { onOpenMenu: () => void }> = ({
  currentTab,
  onTabChange,
  onOpenMenu,
  disabledTabs = [],
  isModerator = false,
  isAdmin = false,
  isHeadAdmin = false,
}) => {
  const allVisible = getVisibleNavItems(disabledTabs, isModerator, isAdmin, isHeadAdmin);
  const primaryItems = allVisible
    .filter((item) => MOBILE_PRIMARY_IDS.includes(item.id))
    .slice(0, 4);
  const remainingItems = allVisible.filter((item) => !primaryItems.some((p) => p.id === item.id));
  const useMoreSlot = remainingItems.length > 1;
  const displayedItems = useMoreSlot ? primaryItems : [...primaryItems, ...remainingItems].slice(0, 5);
  const isMoreActive = useMoreSlot && remainingItems.some((item) => item.id === currentTab);

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-[400] border-t border-[var(--border)] bg-[var(--background)] pb-[env(safe-area-inset-bottom)]"
    >
      <LayoutGroup id="mobile-bottom-nav">
        <div
          className="grid h-[56px] items-stretch"
          style={{ gridTemplateColumns: `repeat(${displayedItems.length + (useMoreSlot ? 1 : 0)}, minmax(0, 1fr))` }}
        >
          {displayedItems.map(({ id, shortLabel, icon: Icon }) => {
            const active = currentTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer touch-manipulation transition-colors active:scale-95 ${
                  active
                    ? 'text-[var(--brand-blue)]'
                    : 'text-[var(--muted-foreground)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-tab-bar-pill"
                    transition={{ type: 'spring', stiffness: 500, damping: 38, mass: 0.5 }}
                    className="absolute top-0 w-7 h-[2px] rounded-full bg-[var(--brand-blue)]"
                  />
                )}
                <Icon className="w-[19px] h-[19px] shrink-0" />
                <span className={`text-[10.5px] leading-tight truncate max-w-full px-1 ${active ? 'font-semibold' : 'font-medium'}`}>
                  {shortLabel}
                </span>
              </button>
            );
          })}

          {useMoreSlot && (
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label="More tabs and settings"
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer touch-manipulation transition-colors active:scale-95 ${
                isMoreActive ? 'text-[var(--brand-blue)]' : 'text-[var(--muted-foreground)]'
              }`}
            >
              {isMoreActive && (
                <motion.span
                  layoutId="mobile-tab-bar-pill"
                  transition={{ type: 'spring', stiffness: 500, damping: 38, mass: 0.5 }}
                  className="absolute top-0 w-7 h-[2px] rounded-full bg-[var(--brand-blue)]"
                />
              )}
              <MoreHorizontal className="w-[19px] h-[19px] shrink-0" />
              <span className={`text-[10.5px] leading-tight ${isMoreActive ? 'font-semibold' : 'font-medium'}`}>
                More
              </span>
            </button>
          )}
        </div>
      </LayoutGroup>
    </nav>
  );
};

interface MobileMenuProps extends NavigationProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Clean Mobile Bottom Sheet (solid popover surface, zero heavy backdrop blur).
 */
export const MobileMenu: React.FC<MobileMenuProps> = ({ isOpen, onClose, ...nav }) => {
  const {
    currentTab,
    onTabChange,
    showFavoritesOnly,
    onToggleFavoritesOnly,
    onRandomGame,
    theme,
    onToggleTheme,
    onOpenThemeSelector,
    onOpenStartupConfig,
    onOpenProfileSettings,
    disabledTabs = [],
    lockedTabs = [],
    frostedAccount,
    onOpenAuthModal,
    onFrostedSignOut,
    isModerator = false,
    isAdmin = false,
    isHeadAdmin = false,
    userRank,
  } = nav;

  const navItems = getVisibleNavItems(disabledTabs, isModerator, isAdmin, isHeadAdmin);
  const rankLabel = getRankLabel(userRank);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="lg:hidden fixed inset-0 z-[500] flex items-end"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
        >
          <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/55" />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            variants={frostSheetVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative w-full max-h-[85dvh] flex flex-col rounded-t-2xl border-t border-x border-[var(--border)] bg-[var(--popover)] shadow-2xl overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <div className="pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-[var(--border)]" />
            </div>

            <div className="px-5 py-2 flex items-center justify-between shrink-0">
              {frostedAccount ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    (onOpenProfileSettings || onOpenStartupConfig)();
                  }}
                  title="Customize profile"
                  className="flex items-center gap-3 min-w-0 text-left rounded-xl -m-1 p-1 hover:bg-[var(--secondary)]/60 transition-colors cursor-pointer"
                >
                  {frostedAccount.avatarUrl ? (
                    <img
                      src={frostedAccount.avatarUrl}
                      alt={frostedAccount.displayName || frostedAccount.username}
                      className="w-9 h-9 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-lg text-white flex items-center justify-center text-sm font-semibold shrink-0"
                      style={{ backgroundColor: frostedAccount.avatarColor || 'var(--brand-blue)' }}
                    >
                      {(frostedAccount.displayName || frostedAccount.username).charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[15px] font-semibold text-[var(--foreground)] truncate">
                        {frostedAccount.displayName || frostedAccount.username}
                      </span>
                      {rankLabel && (
                        <span className="text-xs font-medium text-[var(--muted-foreground)] shrink-0">
                          · {rankLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--muted-foreground)] truncate">
                      @{frostedAccount.username}
                    </div>
                  </div>
                </button>
              ) : (
                <FrostHubLogo size="sm" />
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close menu"
                className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--secondary)] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-2 space-y-5">
              <div className="grid grid-cols-2 gap-2">
                {navItems.map(({ id, label, icon: Icon }) => {
                  const active = currentTab === id;
                  const isLocked = lockedTabs.includes(id) && (isModerator || isAdmin || isHeadAdmin);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onTabChange(id);
                        onClose();
                      }}
                      className={`flex items-center gap-2.5 min-h-[46px] px-3.5 rounded-xl text-[14px] font-medium transition-colors cursor-pointer text-left border ${
                        active
                          ? 'bg-[var(--accent)] border-[var(--brand-blue)]/35 text-[var(--foreground)] font-semibold'
                          : 'bg-[var(--secondary)]/55 border-[var(--border)] text-[var(--foreground)]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--brand-blue)]' : 'text-[var(--muted-foreground)]'}`} />
                      <span className="truncate flex-1">{id === 'mod' && (isHeadAdmin || isAdmin) ? 'Admin' : label}</span>
                      {isLocked && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-0.5">
                <MenuRow
                  icon={theme === 'dark' ? Sun : Moon}
                  label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                  onClick={onToggleTheme}
                />
                <MenuRow
                  icon={Settings}
                  label="Settings"
                  onClick={() => {
                    onOpenStartupConfig();
                    onClose();
                  }}
                />
              </div>

              <div className="pt-1">
                {frostedAccount ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        onClose();
                        onOpenAuthModal?.('login');
                      }}
                      className="flex-1 h-11 rounded-xl text-sm"
                    >
                      Switch account
                    </Button>
                    {onFrostedSignOut && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          onClose();
                          onFrostedSignOut();
                        }}
                        className="h-11 px-4 rounded-xl text-sm text-rose-500 border-rose-500/25 hover:bg-rose-500/10"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign out</span>
                      </Button>
                    )}
                  </div>
                ) : (
                  <Button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuthModal?.('login');
                    }}
                    className="w-full h-11 rounded-xl text-sm font-medium"
                  >
                    Sign in
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
