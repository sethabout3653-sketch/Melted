import React, { useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Check, Copy, ExternalLink, Film, Gamepad2, Heart, LogOut, LucideIcon, MessageSquare, Moon, Music, Palette, Shuffle, Sparkles, Sun, Tv, X, Youtube } from 'lucide-react';
import { FrostHubLogo } from './FrostHubLogo';
import { FIREBASE_AUTHORIZED_DOMAINS_URL, type FrostHubGoogleProfile } from '../services/firebase';

export type AppTab = 'games' | 'chat' | 'ai' | 'movies' | 'videos' | 'tv' | 'music';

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
  googleUser?: FrostHubGoogleProfile | null;
  isGoogleSignedIn?: boolean;
  isSigningInWithGoogle?: boolean;
  googleAuthError?: string | null;
  googleAuthUnauthorizedDomain?: string | null;
  onGoogleSignIn?: (options?: { forceBridge?: boolean }) => void;
  onGoogleSignOut?: () => void;
  onClearGoogleAuthError?: () => void;
}

const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6.01-2.19-6.99-5.14H1.01v3.14C3.05 21.22 7.21 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.01 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01A11.96 11.96 0 0 0 0 11.67c0 1.94.46 3.77 1.01 5.5l4-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.78 1.01 6.84l4 3.14C5.99 7.03 8.75 4.75 12 4.75Z"
    />
  </svg>
);

const NAV_ITEMS: { id: AppTab; label: string; icon: LucideIcon }[] = [
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'movies', label: 'Movies', icon: Film },
  { id: 'videos', label: 'Videos', icon: Youtube },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'tv', label: 'Live TV', icon: Tv },
  { id: 'ai', label: 'AI Assistant', icon: Sparkles },
  { id: 'chat', label: 'Community', icon: MessageSquare },
];

interface NavLinksProps extends NavigationProps {
  onNavigate?: () => void;
  layoutGroupId: string;
}

const NavLinks: React.FC<NavLinksProps> = ({ currentTab, onTabChange, onlineCount, onNavigate, layoutGroupId }) => {
  const [hoveredId, setHoveredId] = useState<AppTab | null>(null);

  return (
    <LayoutGroup id={layoutGroupId}>
      <nav
        aria-label="Main navigation"
        onMouseLeave={() => setHoveredId(null)}
        className="flex flex-col gap-1"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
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
              className={`group relative flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1 active:scale-[0.98] cursor-pointer ${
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
                    className="pointer-events-none absolute inset-0 rounded-xl bg-slate-100/90 dark:bg-white/[0.07]"
                  />
                )}
              </AnimatePresence>
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 35, mass: 0.8 }}
                  className="pointer-events-none absolute inset-0 rounded-xl bg-[var(--brand-blue)]/12 ring-1 ring-inset ring-[var(--brand-blue)]/25"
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

const GoogleAccountSection: React.FC<NavigationProps> = ({
  googleUser,
  isGoogleSignedIn,
  isSigningInWithGoogle,
  googleAuthError,
  googleAuthUnauthorizedDomain,
  onGoogleSignIn,
  onGoogleSignOut,
  onClearGoogleAuthError,
}) => {
  const [copiedDomain, setCopiedDomain] = useState(false);

  if (!onGoogleSignIn) return null;

  const domainToCopy =
    googleAuthUnauthorizedDomain || (typeof window !== 'undefined' ? window.location.hostname : '');

  const handleCopyDomain = () => {
    if (!domainToCopy) return;
    navigator.clipboard?.writeText(domainToCopy).catch(() => {});
    setCopiedDomain(true);
    window.setTimeout(() => setCopiedDomain(false), 1800);
  };

  return (
    <div className="mb-2.5">
      {isGoogleSignedIn && googleUser ? (
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-100/80 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/10">
          {googleUser.photoURL ? (
            <img
              src={googleUser.photoURL}
              alt={googleUser.displayName}
              className="w-8 h-8 rounded-lg object-cover shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-[var(--brand-blue)]/20 text-[var(--brand-blue)] flex items-center justify-center text-xs font-bold shrink-0">
              {(googleUser.displayName || 'F').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {googleUser.displayName}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {googleUser.email || 'Google connected'}
            </div>
          </div>
          {onGoogleSignOut && (
            <button
              type="button"
              onClick={() => onGoogleSignOut()}
              title="Sign out"
              aria-label="Sign out of Google account"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={isSigningInWithGoogle}
          onClick={() => onGoogleSignIn()}
          className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.11] border border-slate-200/90 dark:border-white/10 text-slate-800 dark:text-slate-100 text-xs font-semibold shadow-sm transition duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
        >
          <GoogleGIcon className="w-4 h-4 shrink-0" />
          <span>{isSigningInWithGoogle ? 'Connecting...' : 'Sign in with Google'}</span>
        </button>
      )}

      {googleAuthError && (
        <div className="mt-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-600 dark:text-rose-300 space-y-2">
          <div className="flex items-start justify-between gap-1.5">
            <span className="leading-snug">{googleAuthError}</span>
            {onClearGoogleAuthError && (
              <button
                type="button"
                onClick={onClearGoogleAuthError}
                className="p-0.5 hover:opacity-75 cursor-pointer shrink-0"
                aria-label="Dismiss sign-in error"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {domainToCopy && (googleAuthUnauthorizedDomain || googleAuthError.includes('Authorized Domains')) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onGoogleSignIn({ forceBridge: true })}
                className="px-2 py-1 rounded-lg bg-[var(--brand-blue)] text-white text-[10px] font-semibold hover:opacity-90 cursor-pointer"
              >
                Retry Bridge
              </button>
              <button
                type="button"
                onClick={handleCopyDomain}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[10px] font-semibold hover:opacity-90 cursor-pointer"
              >
                {copiedDomain ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                <span>{copiedDomain ? 'Copied' : 'Copy Domain'}</span>
              </button>
              <a
                href={FIREBASE_AUTHORIZED_DOMAINS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[10px] font-semibold hover:opacity-90"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Firebase</span>
              </a>
            </div>
          )}
        </div>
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
    className={`group flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1 active:scale-[0.98] cursor-pointer ${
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
  </div>
);

export const AppSidebar: React.FC<NavigationProps> = (props) => (
  <aside
    aria-label="Sidebar"
    className="hidden lg:flex flex-col w-60 shrink-0 h-full border-r border-slate-200/70 dark:border-white/10 bg-white/95 dark:bg-[#090d16]/95 transition-colors duration-[250ms]"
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
      <GoogleAccountSection {...props} />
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
            <GoogleAccountSection {...nav} />
            <UtilityActions {...nav} onNavigate={onClose} />
          </div>
        </motion.aside>
      </motion.div>
    )}
  </AnimatePresence>
);
