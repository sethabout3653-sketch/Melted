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
  MessageCircle,
  MessageSquare,
  Moon,
  Music,
  Palette,
  Shield,
  Shuffle,
  Sliders,
  Sun,
  Tv,
  UserCog,
  X,
  ChevronUp,
} from 'lucide-react';
import { FrostHubLogo } from './FrostHubLogo';
import type { FrostedAccountSession } from '../services/frostedAuthService';
import type { UserRank } from '../services/moderationClient';
import { snappySpring, smoothEase } from '../utils/animations';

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

const ALL_NAV_ITEMS: { id: AppTab; label: string; icon: LucideIcon; modOnly?: boolean; adminOnly?: boolean }[] = [
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'movies', label: 'Movies', icon: Film },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'tv', label: 'Live TV', icon: Tv },
  { id: 'chat', label: 'Community', icon: MessageSquare },
  { id: 'assistant', label: 'Assistant', icon: MessageCircle },
  { id: 'mod', label: 'Mod Panel', icon: Shield, modOnly: true },
  { id: 'ranks', label: 'Ranks & Roles', icon: UserCog, adminOnly: true },
];

interface NavLinksProps extends NavigationProps {
  onNavigate?: () => void;
  layoutGroupId: string;
}

const NavLinks: React.FC<NavLinksProps> = ({
  currentTab,
  onTabChange,
  onlineCount,
  onNavigate,
  layoutGroupId,
  disabledTabs = [],
  lockedTabs = [],
  isModerator = false,
  isAdmin = false,
  isHeadAdmin = false,
}) => {
  const [hoveredId, setHoveredId] = useState<AppTab | null>(null);
  const activeNavItems = ALL_NAV_ITEMS.filter((item) => {
    if (item.adminOnly) return isAdmin || isHeadAdmin;
    if (item.modOnly) return isModerator || isAdmin || isHeadAdmin;
    return !disabledTabs.includes(item.id);
  });

  return (
    <LayoutGroup id={layoutGroupId}>
      <nav
        aria-label="Main navigation"
        onMouseLeave={() => setHoveredId(null)}
        className="flex flex-col gap-0.5"
      >
        {activeNavItems.map(({ id, label, icon: Icon }) => {
          const isActive = currentTab === id;
          const isHovered = hoveredId === id && !isActive;

          return (
            <button
              key={id}
              type="button"
              onMouseEnter={() => setHoveredId(id)}
              onClick={() => {
                onTabChange(id);
                onNavigate?.();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-[14.5px] font-medium transition-colors duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'text-slate-950 dark:text-white font-semibold'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <AnimatePresence>
                {isHovered && (
                  <motion.span
                    layoutId="sidebar-hover-pill"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={snappySpring}
                    className="pointer-events-none absolute inset-0 rounded-xl bg-slate-900/[0.045] dark:bg-white/[0.05]"
                  />
                )}
              </AnimatePresence>
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={snappySpring}
                  className="pointer-events-none absolute inset-0 rounded-xl bg-slate-900/[0.065] dark:bg-white/[0.085]"
                />
              )}
              <Icon
                className={`relative z-10 w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--brand-blue)]'
                    : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                }`}
              />
              <span className="relative z-10 flex-1 text-left truncate">
                {id === 'mod' && (isHeadAdmin || isAdmin) ? 'Admin Mod' : label}
              </span>
              {lockedTabs.includes(id) && (isModerator || isAdmin || isHeadAdmin) && (
                <Lock
                  className="relative z-10 w-3.5 h-3.5 text-amber-500/80 shrink-0"
                  aria-label="Locked for non-staff"
                />
              )}
              {id === 'chat' && onlineCount > 0 && (
                <span className="relative z-10 text-xs font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                  {onlineCount}
                </span>
              )}
              {(id === 'mod' || id === 'ranks') && isHeadAdmin && (
                <Crown className="relative z-10 w-3.5 h-3.5 text-amber-500 shrink-0" />
              )}
            </button>
          );
        })}
      </nav>
    </LayoutGroup>
  );
};

const AccountSection: React.FC<NavigationProps & { onNavigate?: () => void }> = ({
  frostedAccount,
  onOpenAuthModal,
  onFrostedSignOut,
  onNavigate,
  userRank,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  return (
    <div ref={wrapRef} className="mb-2 relative">
      {frostedAccount ? (
        <div className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05] transition-colors">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            {frostedAccount.avatarUrl ? (
              <img
                src={frostedAccount.avatarUrl}
                alt={frostedAccount.displayName || frostedAccount.username}
                className="w-8 h-8 rounded-full object-cover shrink-0 border border-black/10 dark:border-white/10"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-full text-white flex items-center justify-center text-xs font-semibold shrink-0 shadow-xs"
                style={{ backgroundColor: frostedAccount.avatarColor || 'var(--brand-blue)' }}
              >
                {(frostedAccount.displayName || frostedAccount.username).charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
                  {frostedAccount.displayName || frostedAccount.username}
                </span>
                {userRank === 'head_admin' && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[9.5px] font-bold shrink-0">
                    HEAD ADMIN
                  </span>
                )}
                {userRank === 'admin' && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[9.5px] font-bold shrink-0">
                    ADMIN
                  </span>
                )}
                {userRank === 'moderator' && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300 text-[9.5px] font-bold shrink-0">
                    MOD
                  </span>
                )}
                {userRank === 'peasant' && (
                  <span className="px-1.5 py-0.5 rounded bg-stone-500/15 text-stone-500 dark:text-stone-400 text-[9.5px] font-bold shrink-0">
                    PEASANT
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
                @{frostedAccount.username}
              </div>
            </div>
            <ChevronUp
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                role="menu"
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.16, ease: smoothEase }}
                className="absolute bottom-full left-0 right-0 mb-2 p-1.5 rounded-xl bg-white dark:bg-[#171a22] border border-slate-200/80 dark:border-white/10 shadow-xl z-20"
              >
                <div className="px-2.5 py-1.5 text-[11px] text-slate-400 dark:text-slate-500 truncate">
                  {frostedAccount.displayName ? `${frostedAccount.displayName} (@${frostedAccount.username})` : `@${frostedAccount.username}`}
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAuthModal?.('login');
                    onNavigate?.();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  Switch account
                </button>
                {onFrostedSignOut && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onFrostedSignOut();
                      onNavigate?.();
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-[13px] font-medium text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out</span>
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            onOpenAuthModal?.('login');
            onNavigate?.();
          }}
          className="press flex items-center justify-center gap-2 w-full px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-[13px] font-semibold transition-colors cursor-pointer"
        >
          <span>Sign in</span>
        </button>
      )}
    </div>
  );
};

interface UtilityButtonProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  active?: boolean;
}

const UtilityButton: React.FC<UtilityButtonProps> = ({ icon: Icon, label, onClick, active }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`press group flex items-center gap-3 w-full px-3.5 py-2 rounded-xl text-[13.5px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
        : 'text-slate-500 hover:bg-slate-900/[0.045] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-100'
    }`}
  >
    <Icon
      className={`w-4 h-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 ${
        active ? 'fill-current' : ''
      }`}
    />
    <span className="truncate">{label}</span>
  </button>
);

const UtilityActions: React.FC<NavigationProps & { onNavigate?: () => void }> = ({
  showFavoritesOnly,
  onToggleFavoritesOnly,
  onRandomGame,
  theme,
  onToggleTheme,
  onOpenThemeSelector,
  onOpenStartupConfig,
  onNavigate,
}) => (
  <div className="flex flex-col gap-0.5">
    <UtilityButton
      icon={Shuffle}
      label="Random game"
      onClick={() => {
        onRandomGame();
        onNavigate?.();
      }}
    />
    <UtilityButton icon={Heart} label="Saved" active={showFavoritesOnly} onClick={onToggleFavoritesOnly} />
    <UtilityButton
      icon={theme === 'dark' ? Sun : Moon}
      label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
      onClick={onToggleTheme}
    />
    <UtilityButton
      icon={Palette}
      label="Appearance"
      onClick={() => {
        onOpenThemeSelector();
        onNavigate?.();
      }}
    />
    <UtilityButton
      icon={Sliders}
      label="Preferences"
      onClick={() => {
        onOpenStartupConfig();
        onNavigate?.();
      }}
    />
  </div>
);

export const AppSidebar: React.FC<NavigationProps> = (props) => (
  <aside
    aria-label="Sidebar"
    className="hidden lg:flex flex-col w-[232px] shrink-0 h-full border-r border-slate-200/70 dark:border-white/[0.07] bg-white/80 dark:bg-[#0e1015]/85 backdrop-blur-xl transition-colors duration-200"
  >
    <div className="h-[4rem] flex items-center px-5 shrink-0">
      <button
        type="button"
        onClick={props.onGoHome}
        aria-label="Go to Frosted home"
        className="press cursor-pointer rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]"
      >
        <FrostHubLogo size="md" />
      </button>
    </div>
    <div className="flex-1 overflow-y-auto px-3 py-2">
      <NavLinks {...props} layoutGroupId="desktop-sidebar-nav" />
    </div>
    <div className="px-3 py-3 border-t border-slate-200/70 dark:border-white/[0.07] space-y-1">
      <UtilityActions {...props} />
      <div className="pt-2 mt-1 border-t border-slate-200/60 dark:border-white/[0.06]">
        <AccountSection {...props} />
      </div>
    </div>
  </aside>
);

interface MobileMenuProps extends NavigationProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MobileMenu: React.FC<MobileMenuProps> = ({ isOpen, onClose, ...nav }) => (
  <AnimatePresence>
    {isOpen && (
      <motion.div
        className="lg:hidden fixed inset-0 z-[500]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, ease: smoothEase }}
      >
        <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
        <motion.aside
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          initial={{ x: '-100%' }}
          animate={{ x: 0 }}
          exit={{ x: '-100%' }}
          transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.85 }}
          className="absolute inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-white dark:bg-[#111319] shadow-2xl border-r border-slate-200/70 dark:border-white/[0.08]"
        >
          <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200/70 dark:border-white/[0.07] shrink-0">
            <FrostHubLogo size="sm" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="press p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-3">
            <NavLinks {...nav} onNavigate={onClose} layoutGroupId="mobile-drawer-nav" />
          </div>
          <div className="px-3 py-3 border-t border-slate-200/70 dark:border-white/[0.07] pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-1">
            <UtilityActions {...nav} onNavigate={onClose} />
            <div className="pt-2 mt-1 border-t border-slate-200/60 dark:border-white/[0.06]">
              <AccountSection {...nav} onNavigate={onClose} />
            </div>
          </div>
        </motion.aside>
      </motion.div>
    )}
  </AnimatePresence>
);
