import React, { useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Film, Gamepad2, Heart, LogOut, LucideIcon, MessageSquare, Moon, Music, Palette, Shuffle, Sliders, Sun, Tv, X } from 'lucide-react';
import { FrostHubLogo } from './FrostHubLogo';
import type { FrostedAccountSession } from '../services/frostedAuthService';

export type AppTab = 'games' | 'chat' | 'movies' | 'tv' | 'music';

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
  frostedAccount?: FrostedAccountSession | null;
  onOpenAuthModal?: (mode?: 'login' | 'signup') => void;
  onFrostedSignOut?: () => void;
}

const ALL_NAV_ITEMS: { id: AppTab; label: string; icon: LucideIcon }[] = [
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'movies', label: 'Movies', icon: Film },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'tv', label: 'Live TV', icon: Tv },
  { id: 'chat', label: 'Community', icon: MessageSquare },
];

interface NavLinksProps extends NavigationProps {
  onNavigate?: () => void;
  layoutGroupId: string;
}

const NavLinks: React.FC<NavLinksProps> = ({ currentTab, onTabChange, onlineCount, onNavigate, layoutGroupId, disabledTabs = [] }) => {
  const [hoveredId, setHoveredId] = useState<AppTab | null>(null);
  const activeNavItems = ALL_NAV_ITEMS.filter((item) => !disabledTabs.includes(item.id));

  return (
    <LayoutGroup id={layoutGroupId}>
      <nav
        aria-label="Main navigation"
        onMouseLeave={() => setHoveredId(null)}
        className="flex flex-col gap-1"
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
              className={`group relative flex items-center gap-3 w-full px-4 py-[0.7rem] rounded-[1.15rem] text-[15px] font-medium transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1 active:scale-[0.98] cursor-pointer ${
                isActive
                  ? 'text-[var(--brand-blue)]'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <AnimatePresence>
                {isHovered && (
                  <motion.span
                    layoutId="sidebar-hover-pill"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 36, mass: 0.7 }}
                    className="pointer-events-none absolute inset-0 rounded-[1.15rem] bg-slate-100/90 dark:bg-white/[0.07]"
                  />
                )}
              </AnimatePresence>
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 35, mass: 0.8 }}
                  className="pointer-events-none absolute inset-0 rounded-[1.15rem] bg-[var(--brand-blue)]/12 ring-1 ring-inset ring-[var(--brand-blue)]/25"
                />
              )}
              <Icon
                className={`relative z-10 w-5 h-5 shrink-0 transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 ${
                  isActive ? 'scale-105' : ''
                }`}
              />
              <span className="relative z-10 flex-1 text-left">{label}</span>
              {id === 'chat' && onlineCount > 0 && (
                <span className="relative z-10 bg-[var(--brand-blue)] text-slate-950 text-[11px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105">
                  {onlineCount}
                </span>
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
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="mb-2.5 relative">
      {frostedAccount ? (
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-100/80 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/10">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            <div
              className="w-8 h-8 rounded-lg text-white flex items-center justify-center text-xs font-bold shrink-0"
              style={{ backgroundColor: frostedAccount.avatarColor || 'var(--brand-blue)' }}
            >
              {frostedAccount.username.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {frostedAccount.username}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                Frosted Account
              </div>
            </div>
          </button>
          {menuOpen && (
            <div
              role="menu"
              className="absolute bottom-full left-0 right-0 mb-2 p-1.5 rounded-xl bg-white dark:bg-[#15151f] border border-slate-200/80 dark:border-white/10 shadow-xl z-20"
            >
              <div className="px-2.5 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {frostedAccount.username}
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => { setMenuOpen(false); onOpenAuthModal?.('login'); onNavigate?.(); }}
                className="w-full text-left px-2.5 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
              >
                Switch account
              </button>
              {onFrostedSignOut && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); onFrostedSignOut(); onNavigate?.(); }}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-sm text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  Sign out
                </button>
              )}
            </div>
          )}
          {onFrostedSignOut && (
            <button
              type="button"
              onClick={() => { setMenuOpen(false); onFrostedSignOut(); }}
              title="Log out"
              aria-label="Log out of Frosted account"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            onOpenAuthModal?.('login');
            onNavigate?.();
          }}
          className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white text-xs font-semibold shadow-sm transition duration-150 active:scale-[0.98] cursor-pointer"
        >
          <span>Get started</span>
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
    className={`group flex items-center gap-3 w-full px-4 py-2.5 rounded-[1.15rem] text-[15px] font-medium transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1 active:scale-[0.98] cursor-pointer ${
      active
        ? 'bg-rose-500/15 text-rose-500 dark:text-rose-400'
        : 'text-slate-500 hover:bg-slate-100/90 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.07] dark:hover:text-white'
    }`}
  >
    <Icon className="w-4 h-4 shrink-0 transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110" />
    <span>{label}</span>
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
  <div className="flex flex-col gap-1">
    <UtilityButton
      icon={Shuffle}
      label="Surprise me"
      onClick={() => {
        onRandomGame();
        onNavigate?.();
      }}
    />
    <UtilityButton icon={Heart} label="Saved games" active={showFavoritesOnly} onClick={onToggleFavoritesOnly} />
    <UtilityButton
      icon={theme === 'dark' ? Sun : Moon}
      label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
      onClick={onToggleTheme}
    />
    <UtilityButton
      icon={Palette}
      label="Customize theme"
      onClick={() => {
        onOpenThemeSelector();
        onNavigate?.();
      }}
    />
    <UtilityButton
      icon={Sliders}
      label="Startup & tabs"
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
    className="hidden lg:flex flex-col w-60 shrink-0 h-full border-r border-slate-200/70 dark:border-white/10 bg-white/85 dark:bg-[#090d16]/85 backdrop-blur-xl transition-colors duration-[250ms]"
  >
    <div className="h-[4.25rem] flex items-center px-5 shrink-0">
      <button
        type="button"
        onClick={props.onGoHome}
        aria-label="Go to Frosted home"
        className="cursor-pointer rounded-xl transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.03] active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]"
      >
        <FrostHubLogo size="md" />
      </button>
    </div>
    <div className="flex-1 overflow-y-auto px-3 py-2">
      <NavLinks {...props} layoutGroupId="desktop-sidebar-nav" />
    </div>
    <div className="px-3 py-3 border-t border-slate-200/70 dark:border-white/10">
      <AccountSection {...props} />
      <UtilityActions {...props} />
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
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      >
        <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/50" />
        <motion.aside
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          initial={{ x: '-100%' }}
          animate={{ x: 0 }}
          exit={{ x: '-100%' }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-white dark:bg-[#0d0d12] shadow-2xl"
        >
          <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200 dark:border-white/10 shrink-0">
            <FrostHubLogo size="sm" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5 transition duration-150 active:scale-90 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-3">
            <NavLinks {...nav} onNavigate={onClose} layoutGroupId="mobile-drawer-nav" />
          </div>
          <div className="px-3 py-3 border-t border-slate-200 dark:border-white/10 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <AccountSection {...nav} onNavigate={onClose} />
            <UtilityActions {...nav} onNavigate={onClose} />
          </div>
        </motion.aside>
      </motion.div>
    )}
  </AnimatePresence>
);
