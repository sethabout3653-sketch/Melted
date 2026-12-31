import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Compass,
  FileText,
  Film,
  FolderOpen,
  Gamepad2,
  MessageCircle,
  MessageSquare,
  Moon,
  Music,
  Play,
  Search,
  Settings,
  Sun,
  Tv,
  X,
} from 'lucide-react';
import { GameItem } from '../types/game';
import type { AppTab } from './AppSidebar';
import { modalBackdropVariants, snappySpring } from '../utils/animations';
import { MovingBorderFrame } from './aceternity';
import { GlowingInputWrapper } from './aceternity/glowing-input';
import { AnimatedShinyText, BlurFade, BorderBeam } from './magicui';
import { MotionHighlight, RippleButton } from './animate-ui';
import { KbdShortcut } from './originui';
import { scorePartialTitleMatch } from '../services/watchmodeService';
import { isTabVisible } from '../utils/tabVisibility';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  games: GameItem[];
  recentGames: GameItem[];
  onPlayGame: (game: GameItem) => void;
  onNavigateTab: (tab: AppTab) => void;
  onRandomGame: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenThemeSelector: () => void;
  onOpenStartupConfig: () => void;
  disabledTabs?: AppTab[];
}

interface PaletteItem {
  id: string;
  group: 'Jump to' | 'Actions' | 'Jump back in' | 'Games';
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  thumb?: string;
  onSelect: () => void;
}

const NAV_COMMANDS: { id: AppTab; label: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'games', label: 'Games', subtitle: 'Browse library & spotlight', icon: Gamepad2 },
  { id: 'movies', label: 'Movies & TV', subtitle: 'Movies, shows, Live TV & watchlist', icon: Film },
  { id: 'music', label: 'Music', subtitle: 'Discover, library & lyrics', icon: Music },
  { id: 'files', label: 'Files', subtitle: 'Upload, browse & downloaded files', icon: FolderOpen },
  { id: 'notepad', label: 'Notepad', subtitle: 'Write & edit text notes', icon: FileText },
  { id: 'chat', label: 'Community', subtitle: 'Chat & voice channels', icon: MessageSquare },
  { id: 'assistant', label: 'Assistant', subtitle: 'Quick answers & help', icon: MessageCircle },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  games,
  recentGames,
  onPlayGame,
  onNavigateTab,
  onRandomGame,
  theme,
  onToggleTheme,
  onOpenThemeSelector,
  onOpenStartupConfig,
  disabledTabs = [],
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'apps' | 'games' | 'actions'>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setScope('all');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const out: PaletteItem[] = [];

    const gamesVisible = isTabVisible('games', disabledTabs);

    const navMatches = NAV_COMMANDS.filter(
      (n) =>
        isTabVisible(n.id, disabledTabs) &&
        (!q || scorePartialTitleMatch(`${n.label} ${n.subtitle}`, q) > 0)
    );
    for (const n of navMatches) {
      out.push({
        id: `nav-${n.id}`,
        group: 'Jump to',
        title: n.label,
        subtitle: n.subtitle,
        icon: n.icon,
        onSelect: () => {
          onNavigateTab(n.id);
          onClose();
        },
      });
    }

    const actions: PaletteItem[] = [
      {
        id: 'act-theme',
        group: 'Actions',
        title: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        subtitle: 'Toggle appearance instantly',
        icon: theme === 'dark' ? Sun : Moon,
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'act-settings',
        group: 'Actions',
        title: 'Settings',
        subtitle: 'General, appearance, wallpaper, typography & cloaking',
        icon: Settings,
        onSelect: () => {
          onOpenStartupConfig();
          onClose();
        },
      },
    ];
    for (const a of actions) {
      if (!q || scorePartialTitleMatch(`${a.title} ${a.subtitle || ''}`, q) > 0) {
        out.push(a);
      }
    }

    if (!q && gamesVisible && recentGames.length > 0) {
      for (const g of recentGames.slice(0, 4)) {
        out.push({
          id: `recent-${g.id}`,
          group: 'Jump back in',
          title: g.name,
          subtitle: g.category || 'Recently played',
          icon: Play,
          thumb: g.resolvedCover || g.cover || g.localCover,
          onSelect: () => {
            onPlayGame(g);
            onClose();
          },
        });
      }
    }

    if (q && gamesVisible) {
      const scoredGames: Array<{ game: GameItem; score: number }> = [];
      for (let i = 0; i < games.length; i++) {
        const g = games[i];
        const score = Math.max(
          scorePartialTitleMatch(g.name, q),
          scorePartialTitleMatch(`${g.category || ''} ${g.author || ''}`, q) * 0.65
        );
        if (score > 0) {
          scoredGames.push({ game: g, score });
        }
      }
      scoredGames.sort((a, b) => b.score - a.score);
      const matched = scoredGames.slice(0, 8).map((s) => s.game);
      for (const g of matched) {
        out.push({
          id: `game-${g.id}`,
          group: 'Games',
          title: g.name,
          subtitle: [g.category, g.author].filter(Boolean).join(' · '),
          icon: Compass,
          thumb: g.resolvedCover || g.cover || g.localCover,
          onSelect: () => {
            onPlayGame(g);
            onClose();
          },
        });
      }
    }

    const scoped =
      scope === 'all'
        ? out
        : out.filter((item) => {
            if (scope === 'apps') return item.group === 'Jump to';
            if (scope === 'actions') return item.group === 'Actions';
            if (scope === 'games') return item.group === 'Games' || item.group === 'Jump back in';
            return true;
          });

    return scoped;
  }, [
    query,
    scope,
    games,
    recentGames,
    disabledTabs,
    theme,
    onNavigateTab,
    onPlayGame,
    onRandomGame,
    onToggleTheme,
    onOpenThemeSelector,
    onOpenStartupConfig,
    onClose,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, scope]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, activeIndex, onClose]);

  const grouped = useMemo(() => {
    const map = new Map<string, { item: PaletteItem; flatIndex: number }[]>();
    items.forEach((item, flatIndex) => {
      const list = map.get(item.group) || [];
      list.push({ item, flatIndex });
      map.set(item.group, list);
    });
    return Array.from(map.entries());
  }, [items]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="cmd-palette-backdrop"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className="fixed inset-0 z-[12000] bg-black/60 backdrop-blur-sm flex items-end sm:items-start justify-center sm:pt-[11vh] px-2 sm:px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-6"
        >
          <motion.div
            key="cmd-palette-panel"
            initial={{ opacity: 0, scale: 0.965, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 14 }}
            transition={snappySpring}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Quick switcher"
            className="w-full max-w-[580px] max-h-[82dvh] flex flex-col"
          >
            <MovingBorderFrame
              duration={11}
              borderWidth={1}
              className="rounded-3xl sm:rounded-2xl shadow-2xl overflow-hidden"
              innerClassName="relative rounded-[23px] sm:rounded-[15px] bg-[var(--background)] text-[var(--foreground)] overflow-hidden flex flex-col max-h-[82dvh]"
            >
              <BorderBeam size={140} duration={10} borderWidth={1.2} />

              {/* Mobile grab handle */}
              <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
                <span className="w-9 h-1 rounded-full bg-zinc-400/40 dark:bg-white/20" />
              </div>

              {/* Input row with Aceternity GlowingInputWrapper */}
              <div className="px-3 pt-2 sm:pt-3 pb-2 shrink-0">
                <GlowingInputWrapper
                  radius={150}
                  className="rounded-xl bg-[var(--secondary)]/65 border border-[var(--border)]"
                >
                  <div className="flex items-center gap-2.5 px-3.5 h-11 sm:h-12 rounded-[11px] bg-[var(--background)]/95">
                    <Search className="w-4 h-4 text-[var(--brand-blue)] shrink-0" />
                    <input
                      ref={inputRef}
                      type="search"
                      enterKeyHint="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Jump to a game, tab, or action..."
                      className="flex-1 min-w-0 bg-transparent text-[15px] sm:text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                    />
                    {query ? (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label="Clear search"
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer transition-colors touch-manipulation shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={onClose}
                          aria-label="Close search"
                          className="sm:hidden w-8 h-8 flex items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer touch-manipulation shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                        <kbd className="hidden sm:inline-flex items-center px-1.5 h-5 rounded border border-[var(--border)] bg-[var(--secondary)] text-[10px] font-mono font-medium text-[var(--muted-foreground)] shrink-0">
                          Esc
                        </kbd>
                      </>
                    )}
                  </div>
                </GlowingInputWrapper>

                {/* Quick scope tabs with Animate UI MotionHighlight */}
                <div className="mt-2.5 flex items-center justify-between gap-2 overflow-x-auto scrollbar-none">
                  <MotionHighlight
                    activeId={scope}
                    onActiveChange={(id) => setScope(id as 'all' | 'apps' | 'games' | 'actions')}
                    className="flex items-center gap-1 p-0.5 rounded-xl bg-[var(--secondary)]/65 border border-[var(--border)]/70"
                    itemClassName="px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-medium whitespace-nowrap touch-manipulation"
                    highlightClassName="rounded-lg bg-[var(--background)] shadow-sm border border-[var(--border)]/80"
                    items={[
                      { id: 'all', label: 'All' },
                      { id: 'apps', label: 'Apps' },
                      ...(isTabVisible('games', disabledTabs) ? [{ id: 'games', label: 'Games' }] : []),
                      { id: 'actions', label: 'Actions' },
                    ]}
                  />
                  {query.trim() && (
                    <span className="text-[11px] font-medium shrink-0 pr-1 tabular-nums">
                      <AnimatedShinyText>{items.length} found</AnimatedShinyText>
                    </span>
                  )}
                </div>
              </div>

              {/* Results list */}
              <div ref={listRef} className="flex-1 min-h-0 max-h-[54dvh] sm:max-h-[50vh] overflow-y-auto overscroll-contain px-2 pb-2.5 space-y-2.5 border-t border-[var(--border)]/60 pt-2">
                {grouped.length === 0 ? (
                  <BlurFade yOffset={6} duration={0.18} className="py-12 text-center text-sm text-[var(--muted-foreground)]">
                    Nothing matched &ldquo;{query}&rdquo;
                  </BlurFade>
                ) : (
                  grouped.map(([group, entries]) => (
                    <div key={group} className="space-y-0.5">
                      <div className="px-2.5 pb-1 text-[11px] font-semibold text-[var(--muted-foreground)]">
                        {group}
                      </div>
                      {entries.map(({ item, flatIndex }) => {
                        const isActive = flatIndex === activeIndex;
                        const Icon = item.icon;
                        return (
                          <BlurFade
                            key={item.id}
                            delay={Math.min(flatIndex, 8) * 0.015}
                            yOffset={5}
                            duration={0.16}
                          >
                            <RippleButton
                              type="button"
                              bare
                              rippleColor="rgba(56, 189, 248, 0.16)"
                              contentClassName="w-full flex items-center gap-3 px-2.5 py-2.5 sm:py-2"
                              onMouseEnter={() => setActiveIndex(flatIndex)}
                              onClick={item.onSelect}
                              className={`w-full min-h-[48px] sm:min-h-[44px] rounded-xl text-left transition-colors duration-100 cursor-pointer touch-manipulation ${
                                isActive
                                  ? 'bg-[var(--accent)] text-[var(--foreground)]'
                                  : 'text-[var(--foreground)]/85 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                              }`}
                            >
                              {item.thumb ? (
                                <img
                                  src={item.thumb}
                                  alt=""
                                  loading="eager"
                                  decoding="async"
                                  className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg object-cover shrink-0 bg-[var(--secondary)] border border-[var(--border)]"
                                />
                              ) : (
                                <span
                                  className={`w-9 h-9 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                    isActive
                                      ? 'bg-[var(--brand-blue)]/15 text-[var(--brand-blue)]'
                                      : 'bg-[var(--secondary)] text-[var(--muted-foreground)]'
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                </span>
                              )}
                              <div className="flex-1 min-w-0">
                                <p className="text-[14px] sm:text-[13.5px] font-medium truncate">{item.title}</p>
                                {item.subtitle && (
                                  <p className="text-[11.5px] truncate text-[var(--muted-foreground)]">
                                    {item.subtitle}
                                  </p>
                                )}
                              </div>
                              <motion.span
                                aria-hidden="true"
                                animate={{ x: isActive ? 0 : -4, opacity: isActive ? 1 : 0 }}
                                transition={snappySpring}
                                className="shrink-0 text-[var(--brand-blue)]"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </motion.span>
                            </RippleButton>
                          </BlurFade>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>

              {/* Quiet footer hints with Origin UI keycaps */}
              <div className="hidden sm:flex items-center justify-between px-4 py-2.5 border-t border-[var(--border)] bg-[var(--secondary)]/35 text-[11px] text-[var(--muted-foreground)] shrink-0">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <KbdShortcut keys={['↑', '↓']} />
                    <span>Move</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <KbdShortcut keys={['↵']} />
                    <span>Open</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <KbdShortcut keys={['Esc']} />
                    <span>Close</span>
                  </span>
                </div>
                {isTabVisible('games', disabledTabs) && (
                  <span className="tabular-nums">{games.length.toLocaleString()} games ready</span>
                )}
              </div>
            </MovingBorderFrame>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
