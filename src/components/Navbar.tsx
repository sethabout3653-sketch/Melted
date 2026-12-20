import React, { useState, useEffect, useRef } from 'react';
import { Film, Gamepad2, Lock, Menu, MessageCircle, MessageSquare, Music, Search, Shield, Tv, UserCog, X } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { FrostHubLogo } from './FrostHubLogo';
import { AppTab } from './AppSidebar';
import { LibrarySelector } from './LibrarySelector';
import { GameLibrarySelection } from '../types/game';
import { snappySpring, smoothEase } from '../utils/animations';

interface NavbarProps {
  currentTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedLibrary: GameLibrarySelection;
  onSelectLibrary: (lib: GameLibrarySelection) => void;
  onGoHome: () => void;
  onOpenMenu: () => void;
  isModerator?: boolean;
  isAdmin?: boolean;
  isHeadAdmin?: boolean;
  disabledTabs?: AppTab[];
  lockedTabs?: AppTab[];
}

const MOBILE_QUICK_TABS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }>; modOnly?: boolean; adminOnly?: boolean }[] = [
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'movies', label: 'Movies', icon: Film },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'tv', label: 'TV', icon: Tv },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'assistant', label: 'Assistant', icon: MessageCircle },
  { id: 'mod', label: 'Mod', icon: Shield, modOnly: true },
  { id: 'ranks', label: 'Ranks', icon: UserCog, adminOnly: true },
];

interface NavSearchInputProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const NavSearchInput: React.FC<NavSearchInputProps> = React.memo(({
  searchQuery,
  onSearchChange,
}) => {
  const [localVal, setLocalVal] = useState(searchQuery);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focused || searchQuery === '') {
      setLocalVal(searchQuery);
    }
  }, [searchQuery, focused]);

  // Press "/" anywhere outside an input to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (document.activeElement as HTMLElement)?.isContentEditable) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setLocalVal(val);
    onSearchChange(val);
  };

  const handleClear = () => {
    setLocalVal('');
    onSearchChange('');
    inputRef.current?.focus();
  };

  return (
    <div className="relative group">
      <Search
        className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors duration-150 ${
          focused ? 'text-[var(--brand-blue)]' : 'text-slate-400 dark:text-slate-500'
        }`}
      />
      <input
        ref={inputRef}
        type="text"
        value={localVal}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={handleChange}
        placeholder="Search games..."
        aria-label="Search games"
        className="w-full h-10 bg-white/60 dark:bg-white/[0.06] backdrop-blur-sm hover:bg-white/80 dark:hover:bg-white/[0.09] focus:bg-white/90 dark:focus:bg-white/[0.12] text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400/60 dark:placeholder:text-slate-400/50 rounded-xl pl-10 pr-10 border border-white/60 dark:border-white/[0.1] focus:border-[var(--brand-blue)]/80 focus:ring-2 focus:ring-[var(--brand-blue)]/30 shadow-sm transition-all duration-250 focus:outline-none decoration-0"
      />
      <AnimatePresence mode="wait" initial={false}>
        {localVal ? (
          <motion.button
            key="clear-btn"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.14, ease: smoothEase }}
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </motion.button>
        ) : !focused ? (
          <motion.kbd
            key="slash-hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            aria-hidden="true"
            className="hidden sm:inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-md text-[11px] font-mono text-slate-400 dark:text-slate-500 border border-slate-200/90 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] pointer-events-none select-none"
          >
            /
          </motion.kbd>
        ) : null}
      </AnimatePresence>
    </div>
  );
});

export const Navbar: React.FC<NavbarProps> = React.memo(({
  currentTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  selectedLibrary,
  onSelectLibrary,
  onGoHome,
  onOpenMenu,
  isModerator = false,
  isAdmin = false,
  isHeadAdmin = false,
  disabledTabs = [],
  lockedTabs = [],
}) => {
  const isGames = currentTab === 'games';
  const visibleMobileTabs = MOBILE_QUICK_TABS.filter((t) => {
    if (t.adminOnly) return isAdmin || isHeadAdmin;
    if (t.modOnly) return isModerator || isAdmin || isHeadAdmin;
    return !disabledTabs.includes(t.id);
  });

  return (
    <header
      className={`sticky top-0 z-50 w-full shrink-0 text-slate-900 dark:text-white lg:transition-[max-height,opacity,transform] lg:duration-200 lg:ease-[cubic-bezier(0.25, 0.46, 0.45, 0.94)] ${
        isGames
          ? 'lg:max-h-[65px] lg:opacity-100 lg:translate-y-0'
          : 'lg:max-h-0 lg:opacity-0 lg:-translate-y-1 lg:pointer-events-none lg:overflow-hidden'
      }`}
    >
      <div className="bg-gradient-to-b from-white/90 to-white/70 dark:from-[#0b0d11]/90 dark:to-[#0a0c10]/80 backdrop-blur-2xl border-b border-white/40 dark:border-white/[0.08] shadow-lg shadow-black/5 dark:shadow-black/10 transition-all duration-300">
        <div className="h-14 lg:h-[4rem] px-3 sm:px-6 lg:px-8 flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open menu"
            className="press lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.07] cursor-pointer shrink-0 touch-manipulation"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onGoHome}
            aria-label="Go to Frosted home"
            className="press lg:hidden shrink-0 cursor-pointer rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]"
          >
            <FrostHubLogo size="sm" />
          </button>

          <AnimatePresence mode="wait" initial={false}>
            {isGames ? (
              <motion.div
                key="navbar-search-zone"
                initial={{ opacity: 0, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 3 }}
                transition={{ duration: 0.16, ease: smoothEase }}
                className="flex-1 min-w-0 max-w-3xl flex items-center gap-2 sm:gap-2.5"
              >
                <div className="flex-1 min-w-0">
                  <NavSearchInput searchQuery={searchQuery} onSearchChange={onSearchChange} />
                </div>
                <LibrarySelector
                  selectedLibrary={selectedLibrary}
                  onSelectLibrary={onSelectLibrary}
                />
              </motion.div>
            ) : (
              <motion.nav
                key="navbar-tabs-zone"
                aria-label="Quick tabs"
                initial={{ opacity: 0, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 3 }}
                transition={{ duration: 0.16, ease: smoothEase }}
                className="lg:hidden flex-1 min-w-0 flex items-center justify-end gap-1 overflow-x-auto scrollbar-none"
              >
                <LayoutGroup id="navbar-mobile-tabs">
                  {visibleMobileTabs.map(({ id, label, icon: Icon }) => {
                    const active = currentTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onTabChange(id)}
                        aria-label={label}
                        aria-current={active ? 'page' : undefined}
                        className={`press relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer touch-manipulation ${
                          active
                            ? 'text-slate-950 dark:text-white'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="navbar-active-pill"
                            transition={snappySpring}
                            className="absolute inset-0 rounded-xl bg-slate-900/[0.08] dark:bg-white/[0.11]"
                          />
                        )}
                        <Icon className={`relative z-10 w-4 h-4 shrink-0 ${active ? 'text-[var(--brand-blue)]' : ''}`} />
                        <span className="relative z-10 hidden xs:inline sm:inline">{label}</span>
                        {lockedTabs.includes(id) && (isModerator || isAdmin || isHeadAdmin) && (
                          <Lock className="relative z-10 w-3 h-3 text-amber-500/80 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </LayoutGroup>
              </motion.nav>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
});
