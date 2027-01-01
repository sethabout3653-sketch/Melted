import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronRight,
  LayoutGrid,
  Monitor,
  Moon,
  Music,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { AppTab } from './AppSidebar';
import { APP_ENTRIES, getAppMeta } from './MacShell';
import { isTabVisible } from '../utils/tabVisibility';
import { snappySpring } from '../utils/animations';

type MobileNavEntry = (typeof APP_ENTRIES)[number];

interface ActiveMusicTrackSummary {
  title: string;
  artist?: string;
  cover?: string | null;
}

interface MobileShellProps {
  currentTab: AppTab;
  disabledTabs: AppTab[];
  theme: 'light' | 'dark';
  isModerator: boolean;
  isAdmin: boolean;
  isHeadAdmin: boolean;
  activeMusicTrack: ActiveMusicTrackSummary | null;
  onlineCount?: number;
  onSelectTab: (tab: AppTab) => void;
  onOpenSearch: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onSwitchToDesktop: () => void;
  renderContent: (tab: AppTab) => React.ReactNode;
}

const PREFERRED_BOTTOM_ORDER: AppTab[] = [
  'games',
  'movies',
  'music',
  'chat',
  'assistant',
  'files',
  'notepad',
];

export const MobileShell: React.FC<MobileShellProps> = ({
  currentTab,
  disabledTabs,
  theme,
  isModerator,
  isAdmin,
  isHeadAdmin,
  activeMusicTrack,
  onlineCount = 0,
  onSelectTab,
  onOpenSearch,
  onToggleTheme,
  onOpenSettings,
  onSwitchToDesktop,
  renderContent,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const visibleApps = useMemo<MobileNavEntry[]>(() => {
    const base = APP_ENTRIES.filter((entry) => {
      if (entry.adminOnly) return isAdmin || isHeadAdmin;
      if (entry.modOnly) return isModerator || isAdmin || isHeadAdmin;
      return isTabVisible(entry.id, disabledTabs);
    });
    if (isAdmin || isHeadAdmin) {
      base.push(getAppMeta('ranks', isAdmin, isHeadAdmin));
    }
    return base;
  }, [disabledTabs, isModerator, isAdmin, isHeadAdmin]);

  // Build up to 4 bottom dock slots + "Apps" drawer trigger when there are more
  const { primaryTabs, hasMoreDrawer } = useMemo(() => {
    const ordered = [...visibleApps].sort((a, b) => {
      const ia = PREFERRED_BOTTOM_ORDER.indexOf(a.id);
      const ib = PREFERRED_BOTTOM_ORDER.indexOf(b.id);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    const useDrawer = ordered.length > 4;
    return {
      primaryTabs: useDrawer ? ordered.slice(0, 4) : ordered,
      hasMoreDrawer: useDrawer,
    };
  }, [visibleApps]);

  const currentMeta = getAppMeta(currentTab, isAdmin, isHeadAdmin);
  const isCurrentInDrawer = hasMoreDrawer && !primaryTabs.some((t) => t.id === currentTab);
  const showMiniMusicBar = Boolean(activeMusicTrack && currentTab !== 'music' && isTabVisible('music', disabledTabs));

  const handleSelect = (tab: AppTab) => {
    setDrawerOpen(false);
    onSelectTab(tab);
  };

  return (
    <div className="relative flex flex-col h-full h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      {/* Slim Native Mobile Top Bar */}
      <header className="shrink-0 relative z-40 flex items-center justify-between gap-2 pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[max(0.35rem,env(safe-area-inset-top))] pb-1.5 min-h-[48px] border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur-xl select-none">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[var(--brand-blue)]/14 text-[var(--brand-blue)] flex items-center justify-center shrink-0">
            <currentMeta.icon className="w-3.5 h-3.5" />
          </span>
          <span className="text-[15px] font-bold tracking-tight truncate">
            {currentMeta.shortLabel}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search"
            className="w-10 h-10 flex items-center justify-center rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)] active:bg-black/[0.06] dark:active:bg-white/[0.08] transition-colors cursor-pointer touch-manipulation"
          >
            <Search className="w-[19px] h-[19px]" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-10 h-10 flex items-center justify-center rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)] active:bg-black/[0.06] dark:active:bg-white/[0.08] transition-colors cursor-pointer touch-manipulation"
          >
            {theme === 'dark' ? (
              <Sun className="w-[19px] h-[19px]" />
            ) : (
              <Moon className="w-[19px] h-[19px]" />
            )}
          </button>

          <motion.button
            type="button"
            whileTap={{ rotate: 40, scale: 0.9 }}
            transition={snappySpring}
            onClick={onOpenSettings}
            aria-label="Settings"
            className="w-10 h-10 flex items-center justify-center rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)] active:bg-black/[0.06] dark:active:bg-white/[0.08] transition-colors cursor-pointer touch-manipulation"
          >
            <Settings className="w-[19px] h-[19px]" />
          </motion.button>
        </div>
      </header>

      {/* Edge-to-Edge Fullscreen Mobile Content Area (isolated stacking so inner z-indexes never block nav chrome) */}
      <div className="relative isolate z-0 flex-1 min-h-0 w-full h-full overflow-hidden">
        <motion.div
          key={currentTab}
          initial={{ opacity: 0.72, y: 6, scale: 0.992 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          className="relative w-full h-full overflow-hidden"
        >
          {renderContent(currentTab)}
        </motion.div>
      </div>

      {/* Slim Floating Now-Playing Pill (when listening outside Music tab) */}
      <AnimatePresence>
        {showMiniMusicBar && activeMusicTrack && (
          <motion.button
            key="mobile-mini-music"
            type="button"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={snappySpring}
            onClick={() => handleSelect('music')}
            className="shrink-0 relative z-40 mx-3 mb-2 flex items-center gap-3 px-3 py-2 rounded-2xl border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-xl shadow-lg text-left cursor-pointer active:scale-[0.98] touch-manipulation select-none"
          >
            {activeMusicTrack.cover ? (
              <img
                src={activeMusicTrack.cover}
                alt=""
                className="w-9 h-9 rounded-full object-cover shrink-0 bg-zinc-200 dark:bg-zinc-800"
              />
            ) : (
              <span className="w-9 h-9 rounded-full bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] flex items-center justify-center shrink-0">
                <Music className="w-4 h-4" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold truncate">{activeMusicTrack.title}</p>
              <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                {activeMusicTrack.artist || 'Tap to open Music'}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--muted-foreground)] shrink-0 mr-0.5" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Native Floating Circular Mobile Bottom Dock */}
      <nav
        aria-label="Mobile app dock"
        className="shrink-0 relative z-50 ml-[max(0.75rem,env(safe-area-inset-left))] mr-[max(0.75rem,env(safe-area-inset-right))] mb-[max(0.5rem,env(safe-area-inset-bottom))] mt-0.5 rounded-[9999px] border border-black/[0.08] dark:border-white/[0.11] ring-1 ring-inset ring-white/55 dark:ring-white/[0.06] bg-neutral-100/95 dark:bg-[#171718]/95 backdrop-blur-2xl shadow-[0_14px_34px_-6px_rgba(0,0,0,0.34)] px-2 py-1 select-none pointer-events-auto"
      >
        <div
          className="grid items-center gap-1"
          style={{
            gridTemplateColumns: `repeat(${primaryTabs.length + (hasMoreDrawer ? 1 : 0)}, minmax(0, 1fr))`,
          }}
        >
          {primaryTabs.map((item) => {
            const Icon = item.icon;
            const active = currentTab === item.id && !drawerOpen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-full min-h-[48px] transition-colors cursor-pointer touch-manipulation active:scale-95 ${
                  active
                    ? 'text-[var(--brand-blue)]'
                    : 'text-[var(--muted-foreground)]'
                }`}
              >
                <span className="relative flex items-center justify-center w-9 h-9 rounded-full">
                  {active && (
                    <motion.span
                      layoutId="mobile-dock-active-indicator"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-[var(--brand-blue)]/16 shadow-sm"
                    />
                  )}
                  <motion.span
                    animate={{ scale: active ? 1.12 : 1, y: active ? -1 : 0 }}
                    transition={snappySpring}
                    className="relative z-10 inline-flex items-center justify-center"
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </motion.span>
                  {item.id === 'chat' && onlineCount > 0 && (
                    <motion.span
                      key="mobile-online-badge"
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={snappySpring}
                      className="absolute -top-0.5 -right-0.5 z-20 min-w-[16px] h-4 px-1 rounded-full bg-[var(--brand-blue)] text-white text-[9.5px] font-bold flex items-center justify-center tabular-nums"
                    >
                      {onlineCount > 99 ? '99+' : onlineCount}
                    </motion.span>
                  )}
                </span>
                <span className={`text-[10px] leading-tight truncate max-w-full px-1 ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          {hasMoreDrawer && (
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              aria-expanded={drawerOpen}
              aria-label="All apps and options"
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-full min-h-[48px] transition-colors cursor-pointer touch-manipulation active:scale-95 ${
                drawerOpen || isCurrentInDrawer
                  ? 'text-[var(--brand-blue)]'
                  : 'text-[var(--muted-foreground)]'
              }`}
            >
              <span
                className={`flex items-center justify-center w-9 h-9 rounded-full transition-colors ${
                  drawerOpen || isCurrentInDrawer ? 'bg-[var(--brand-blue)]/16 shadow-sm' : ''
                }`}
              >
                <LayoutGrid className="w-[18px] h-[18px]" />
              </span>
              <span className={`text-[10px] leading-tight ${drawerOpen || isCurrentInDrawer ? 'font-bold' : 'font-medium'}`}>
                Apps
              </span>
            </button>
          )}
        </div>
      </nav>

      {/* Slide-Up Mobile Apps Sheet */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              key="mobile-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 z-[440] bg-black/50 backdrop-blur-[2px] touch-manipulation"
            />
            <motion.div
              key="mobile-drawer-sheet"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.7 }}
              className="fixed inset-x-0 bottom-0 z-[450] rounded-t-3xl border-t border-[var(--border)] bg-[var(--background)] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl max-h-[82dvh] overflow-y-auto select-none pointer-events-auto"
            >
              {/* Drag Handle */}
              <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-white/20 mx-auto mb-3.5" />

              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[16px] font-bold tracking-tight">All apps</h2>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close apps menu"
                  className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--secondary)] text-[var(--foreground)] cursor-pointer touch-manipulation"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2 sm:gap-3 mb-5">
                {visibleApps.map((app) => {
                  const Icon = app.icon;
                  const active = currentTab === app.id;
                  return (
                    <button
                      key={`sheet-${app.id}`}
                      type="button"
                      onClick={() => handleSelect(app.id)}
                      className="flex flex-col items-center gap-1.5 py-2 px-1 rounded-2xl active:scale-95 transition-transform cursor-pointer touch-manipulation"
                    >
                      <span
                        className={`w-12 h-12 rounded-full flex items-center justify-center border shadow-sm transition-colors ${
                          active
                            ? 'bg-[var(--brand-blue)] text-white border-transparent'
                            : 'bg-[var(--card)] text-[var(--foreground)] border-[var(--border)]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className={`text-[11.5px] leading-tight text-center truncate w-full ${active ? 'font-bold text-[var(--brand-blue)]' : 'font-medium text-[var(--foreground)]'}`}>
                        {app.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenSettings();
                  }}
                  className="h-11 px-4 rounded-2xl bg-[var(--secondary)] text-[var(--foreground)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer touch-manipulation"
                >
                  <Settings className="w-4 h-4" />
                  <span>Settings</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onSwitchToDesktop();
                  }}
                  className="h-11 px-4 rounded-2xl bg-[var(--secondary)] text-[var(--foreground)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer touch-manipulation"
                >
                  <Monitor className="w-4 h-4" />
                  <span>Desktop mode</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
