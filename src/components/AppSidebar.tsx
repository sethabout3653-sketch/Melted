import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Crown,
  Film,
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
  Palette,
  Search,
  Shield,
  Shuffle,
  Sliders,
  Sun,
  Tv,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { FrostHubLogo } from './FrostHubLogo';
import { DeviceStatusWidget } from './DeviceStatusWidget';
import type { FrostedAccountSession } from '../services/frostedAuthService';
import type { UserRank } from '../services/moderationClient';
import {
  snappySpring,
  popoverVariants,
  frostSheetVariants,
  modalBackdropVariants,
  frostIconSwap,
} from '../utils/animations';
import { Separator } from './ui/separator';

export type AppTab = 'games' | 'chat' | 'movies' | 'tv' | 'music' | 'assistant' | 'mod' | 'ranks';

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
  { id: 'movies', label: 'Movies', shortLabel: 'Movies', icon: Film },
  { id: 'music', label: 'Music', shortLabel: 'Music', icon: Music },
  { id: 'tv', label: 'Live TV', shortLabel: 'TV', icon: Tv },
  { id: 'chat', label: 'Community', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'assistant', label: 'Assistant', shortLabel: 'Assistant', icon: MessageCircle },
  { id: 'mod', label: 'Mod', shortLabel: 'Mod', icon: Shield, modOnly: true },
  { id: 'ranks', label: 'Ranks', shortLabel: 'Ranks', icon: UserCog, adminOnly: true },
];

const MOBILE_PRIMARY_IDS: AppTab[] = ['games', 'movies', 'music', 'tv', 'chat'];

function getVisibleNavItems(
  disabledTabs: AppTab[] = [],
  isModerator = false,
  isAdmin = false,
  isHeadAdmin = false
): NavItemConfig[] {
  return ALL_NAV_ITEMS.filter((item) => {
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
 * Unified Desktop Top Navigation Bar (64px sticky single row, 3 clean zones).
 * Replaces the bulky left sidebar so every tab shares identical chrome.
 */
export const DesktopTopBar: React.FC<NavigationProps> = (props) => {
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

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const navItems = getVisibleNavItems(disabledTabs, isModerator, isAdmin, isHeadAdmin);
  const rankLabel = getRankLabel(userRank);

  return (
    <header className="hidden lg:flex h-[74px] shrink-0 sticky top-0 z-50 px-6 xl:px-10 items-center pointer-events-none">
      <div className="max-w-[1440px] mx-auto w-full flex items-center justify-between gap-4">
        {/* Left: Frosted Brand Chip */}
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Go to Frosted home"
          className="frost-popover press pointer-events-auto cursor-pointer shrink-0 whitespace-nowrap h-11 px-4 rounded-full flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]"
        >
          <FrostHubLogo size="sm" />
        </button>

        {/* Center: Floating Glass Pill Navigation Dock (Lucide + sliding active pill) */}
        <LayoutGroup id="desktop-topbar-nav">
          <nav
            aria-label="Main navigation"
            className="frost-popover pointer-events-auto flex items-center gap-1 p-1.5 rounded-full overflow-x-auto scrollbar-none"
          >
            {navItems.map(({ id, label, icon: Icon }) => {
              const isActive = currentTab === id;
              const isLocked = lockedTabs.includes(id) && (isModerator || isAdmin || isHeadAdmin);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative h-9 px-3.5 rounded-full flex items-center gap-2 text-[13px] whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer ${
                    isActive
                      ? 'text-white dark:text-zinc-950 font-semibold'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white font-medium'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="desktop-topbar-pill"
                      transition={snappySpring}
                      className="absolute inset-0 rounded-full bg-zinc-900 dark:bg-white shadow-sm"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  <span className="relative z-10">{id === 'mod' && (isHeadAdmin || isAdmin) ? 'Admin' : label}</span>
                  {id === 'chat' && onlineCount > 0 && (
                    <span
                      className={`relative z-10 text-[11px] font-medium tabular-nums ${
                        isActive ? 'text-white/75 dark:text-zinc-600' : 'text-[var(--muted-foreground)]'
                      }`}
                    >
                      {onlineCount}
                    </span>
                  )}
                  {isLocked && (
                    <Lock className="relative z-10 w-3 h-3 text-amber-500 shrink-0" aria-label="Locked for non-staff" />
                  )}
                  {(id === 'mod' || id === 'ranks') && isHeadAdmin && (
                    <Crown className="relative z-10 w-3 h-3 text-amber-500 shrink-0" />
                  )}
                </button>
              );
            })}
          </nav>
        </LayoutGroup>

        {/* Right: Floating Frosted Utility & Account Cluster */}
        <div
          ref={menuRef}
          className="frost-popover pointer-events-auto relative flex items-center gap-1 h-11 p-1.5 rounded-full shrink-0"
        >
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Quick jump (Ctrl/⌘ K)"
              aria-label="Open quick switcher"
              className="press flex items-center gap-1.5 h-8 px-2.5 rounded-full text-zinc-600 hover:text-zinc-950 hover:bg-black/[0.06] dark:text-zinc-300 dark:hover:text-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden xl:inline text-[11px] font-medium text-zinc-400 dark:text-zinc-500">⌘K</span>
            </button>
          )}
          <DeviceStatusWidget />
          {!frostedAccount && (
            <button
              type="button"
              onClick={() => onOpenAuthModal?.('login')}
              className="frost-shine-btn press h-8 px-4 rounded-full bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-950 text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </button>
          )}
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Open account and settings menu"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="press flex items-center justify-center h-8 w-8 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition-colors cursor-pointer shrink-0"
          >
            {frostedAccount ? (
              frostedAccount.avatarUrl ? (
                <img
                  src={frostedAccount.avatarUrl}
                  alt={frostedAccount.displayName || frostedAccount.username}
                  className="w-8 h-8 rounded-full object-cover shrink-0 ring-2 ring-[var(--brand-blue)]/40"
                />
              ) : (
                <div
                  className="w-8 h-8 rounded-full text-white flex items-center justify-center text-xs font-semibold shrink-0 ring-2 ring-white/25"
                  style={{ backgroundColor: frostedAccount.avatarColor || 'var(--brand-blue)' }}
                >
                  {(frostedAccount.displayName || frostedAccount.username).charAt(0).toUpperCase()}
                </div>
              )
            ) : (
              <div className="w-8 h-8 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                <Menu className="w-4 h-4" />
              </div>
            )}
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                role="menu"
                variants={popoverVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="frost-popover absolute top-full right-0 mt-2.5 w-60 p-2 rounded-2xl z-[60] origin-top-right"
              >
                {frostedAccount && (
                  <div className="px-3 py-2.5 mb-1 border-b border-black/[0.06] dark:border-white/[0.06]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[13px] font-semibold text-zinc-950 dark:text-white truncate">
                        {frostedAccount.displayName || frostedAccount.username}
                      </span>
                      {rankLabel && (
                        <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 shrink-0">
                          · {rankLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      @{frostedAccount.username}
                    </div>
                  </div>
                )}

                <MenuRow
                  icon={Heart}
                  label="Saved games"
                  active={showFavoritesOnly}
                  onClick={() => {
                    onToggleFavoritesOnly();
                    setMenuOpen(false);
                  }}
                />
                <MenuRow
                  icon={Shuffle}
                  label="Random game"
                  onClick={() => {
                    onRandomGame();
                    setMenuOpen(false);
                  }}
                />
                <Separator className="my-1.5" />
                <MenuRow
                  icon={theme === 'dark' ? Sun : Moon}
                  iconKey={theme}
                  label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                  onClick={onToggleTheme}
                />
                <MenuRow
                  icon={Palette}
                  label="Appearance"
                  onClick={() => {
                    onOpenThemeSelector();
                    setMenuOpen(false);
                  }}
                />
                <MenuRow
                  icon={Sliders}
                  label="Preferences"
                  onClick={() => {
                    onOpenStartupConfig();
                    setMenuOpen(false);
                  }}
                />

                {frostedAccount && (
                  <>
                    <Separator className="my-1.5" />
                    <MenuRow
                      icon={User}
                      label="Switch account"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAuthModal?.('login');
                      }}
                    />
                    {onFrostedSignOut && (
                      <MenuRow
                        icon={LogOut}
                        label="Sign out"
                        danger
                        onClick={() => {
                          setMenuOpen(false);
                          onFrostedSignOut();
                        }}
                      />
                    )}
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
};

interface MenuRowProps {
  icon: LucideIcon;
  iconKey?: string;
  label: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
}

const MenuRow: React.FC<MenuRowProps> = ({ icon: Icon, iconKey, label, onClick, active, danger }) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    className={`press group/row w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-[background-color,color,transform] duration-150 cursor-pointer whitespace-nowrap ${
      danger
        ? 'text-rose-500 hover:bg-rose-500/10'
        : active
          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
          : 'text-zinc-700 hover:bg-black/[0.05] hover:text-zinc-950 dark:text-zinc-200 dark:hover:bg-white/[0.08] dark:hover:text-white'
    }`}
  >
    <span className="w-4 h-4 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover/row:scale-110">
      {iconKey ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={iconKey}
            variants={frostIconSwap}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex items-center justify-center"
          >
            <Icon className={`w-4 h-4 ${active ? 'fill-current' : ''}`} />
          </motion.span>
        </AnimatePresence>
      ) : (
        <Icon className={`w-4 h-4 ${active ? 'fill-current' : ''}`} />
      )}
    </span>
    <span className="truncate">{label}</span>
  </button>
);

/**
 * Slim Mobile Top Bar (56px sticky). Keeps brand and menu trigger consistent across every tab.
 */
export const MobileTopBar: React.FC<NavigationProps & { onOpenMenu: () => void }> = ({
  onGoHome,
  frostedAccount,
  onOpenMenu,
}) => (
  <header className="frost-bar lg:hidden h-14 shrink-0 sticky top-0 z-50 px-4 flex items-center justify-between gap-3 transition-colors duration-200">
    <button
      type="button"
      onClick={onGoHome}
      aria-label="Go to Frosted home"
      className="press shrink-0 cursor-pointer rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]"
    >
      <FrostHubLogo size="sm" />
    </button>

    <div className="flex items-center gap-1 shrink-0">
      <DeviceStatusWidget />
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open menu"
        className="press min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-zinc-700 hover:bg-black/[0.05] dark:text-zinc-200 dark:hover:bg-white/[0.07] cursor-pointer touch-manipulation shrink-0"
      >
        {frostedAccount ? (
          frostedAccount.avatarUrl ? (
            <img
              src={frostedAccount.avatarUrl}
              alt={frostedAccount.displayName || frostedAccount.username}
              className="w-8 h-8 rounded-full object-cover"
            />
          ) : (
            <div
              className="w-8 h-8 rounded-full text-white flex items-center justify-center text-xs font-semibold"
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
 * Persistent Mobile Bottom Tab Bar (56px + safe-area).
 * Natural thumb-zone navigation matching modern mobile apps.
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
      className="frost-bottom-bar lg:hidden fixed bottom-0 inset-x-0 z-[400] pb-[env(safe-area-inset-bottom)] transition-colors duration-200"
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
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer touch-manipulation transition-colors ${
                  active
                    ? 'text-[var(--brand-blue)]'
                    : 'text-zinc-500 dark:text-zinc-400 active:text-zinc-900 dark:active:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-bottom-active"
                    transition={snappySpring}
                    className="absolute top-0 w-8 h-[2.5px] rounded-full bg-[var(--brand-blue)] shadow-[0_0_10px_var(--brand-blue-glow)]"
                  />
                )}
                <Icon className="w-[20px] h-[20px] shrink-0" />
                <span className={`text-[10.5px] leading-tight tracking-tight truncate max-w-full px-1 ${active ? 'font-semibold' : 'font-medium'}`}>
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
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer touch-manipulation transition-colors ${
                isMoreActive
                  ? 'text-[var(--brand-blue)]'
                  : 'text-zinc-500 dark:text-zinc-400 active:text-zinc-900 dark:active:text-white'
              }`}
            >
              {isMoreActive && (
                <motion.span
                  layoutId="mobile-bottom-active"
                  transition={snappySpring}
                  className="absolute top-0 w-7 h-[2px] rounded-full bg-[var(--brand-blue)]"
                />
              )}
              <MoreHorizontal className="w-[20px] h-[20px] shrink-0" />
              <span className={`text-[10.5px] leading-tight tracking-tight ${isMoreActive ? 'font-semibold' : 'font-medium'}`}>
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
 * Clean Mobile Bottom Sheet for secondary destinations, utilities, and account actions.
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
            className="frost-modal relative w-full max-h-[85dvh] flex flex-col rounded-t-3xl overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            {/* Grab handle */}
            <div className="pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
            </div>

            {/* Header */}
            <div className="px-5 py-2 flex items-center justify-between shrink-0">
              {frostedAccount ? (
                <div className="flex items-center gap-3 min-w-0">
                  {frostedAccount.avatarUrl ? (
                    <img
                      src={frostedAccount.avatarUrl}
                      alt={frostedAccount.displayName || frostedAccount.username}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-full text-white flex items-center justify-center text-sm font-semibold shrink-0"
                      style={{ backgroundColor: frostedAccount.avatarColor || 'var(--brand-blue)' }}
                    >
                      {(frostedAccount.displayName || frostedAccount.username).charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[15px] font-semibold text-zinc-950 dark:text-white truncate">
                        {frostedAccount.displayName || frostedAccount.username}
                      </span>
                      {rankLabel && (
                        <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500 shrink-0">
                          · {rankLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      @{frostedAccount.username}
                    </div>
                  </div>
                </div>
              ) : (
                <FrostHubLogo size="sm" />
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close menu"
                className="press min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-zinc-500 hover:bg-black/[0.05] dark:text-zinc-400 dark:hover:bg-white/[0.07] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable sheet body */}
            <div className="flex-1 overflow-y-auto px-4 py-2 space-y-5">
              {/* All destinations */}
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
                      className={`press flex items-center gap-2.5 min-h-[48px] px-3.5 rounded-2xl text-[14px] font-medium transition-colors cursor-pointer text-left ${
                        active
                          ? 'bg-[var(--brand-blue)]/12 text-[var(--brand-blue)] font-semibold'
                          : 'bg-black/[0.035] dark:bg-white/[0.045] text-zinc-800 dark:text-zinc-100'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      <span className="truncate flex-1">{id === 'mod' && (isHeadAdmin || isAdmin) ? 'Admin Mod' : label}</span>
                      {isLocked && <Lock className="w-3.5 h-3.5 text-amber-500/80 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Utilities */}
              <div className="space-y-1">
                <MenuRow
                  icon={Heart}
                  label="Saved games"
                  active={showFavoritesOnly}
                  onClick={() => {
                    onToggleFavoritesOnly();
                    onClose();
                  }}
                />
                <MenuRow
                  icon={Shuffle}
                  label="Random game"
                  onClick={() => {
                    onRandomGame();
                    onClose();
                  }}
                />
                <MenuRow
                  icon={theme === 'dark' ? Sun : Moon}
                  iconKey={theme}
                  label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                  onClick={onToggleTheme}
                />
                <MenuRow
                  icon={Palette}
                  label="Appearance"
                  onClick={() => {
                    onOpenThemeSelector();
                    onClose();
                  }}
                />
                <MenuRow
                  icon={Sliders}
                  label="Preferences"
                  onClick={() => {
                    onOpenStartupConfig();
                    onClose();
                  }}
                />
              </div>

              {/* Account actions */}
              <div className="pt-1">
                {frostedAccount ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAuthModal?.('login');
                      }}
                      className="press flex-1 min-h-[46px] rounded-full bg-black/[0.05] dark:bg-white/[0.07] text-zinc-900 dark:text-white text-[14px] font-medium cursor-pointer"
                    >
                      Switch account
                    </button>
                    {onFrostedSignOut && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onFrostedSignOut();
                        }}
                        className="press min-h-[46px] px-5 rounded-full bg-rose-500/10 text-rose-500 text-[14px] font-medium flex items-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign out</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuthModal?.('login');
                    }}
                    className="press w-full min-h-[48px] rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-[14px] font-semibold cursor-pointer"
                  >
                    Sign in
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
