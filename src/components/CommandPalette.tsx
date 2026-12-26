import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Compass,
  Film,
  Gamepad2,
  MessageCircle,
  MessageSquare,
  Moon,
  Music,
  Palette,
  Play,
  Search,
  Shuffle,
  Sliders,
  Sun,
  Tv,
  X,
} from 'lucide-react';
import { GameItem } from '../types/game';
import type { AppTab } from './AppSidebar';
import { modalBackdropVariants, snappySpring } from '../utils/animations';
import { BorderBeam } from './magicui/border-beam';
import { scorePartialTitleMatch } from '../services/watchmodeService';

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
  { id: 'movies', label: 'Movies & Shows', subtitle: 'Watchlist, genres & cinema', icon: Film },
  { id: 'music', label: 'Music', subtitle: 'Listen, albums & lyrics', icon: Music },
  { id: 'tv', label: 'Live TV', subtitle: 'Live channels & guide', icon: Tv },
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
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const out: PaletteItem[] = [];

    const navMatches = NAV_COMMANDS.filter(
      (n) =>
        !disabledTabs.includes(n.id) &&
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
        id: 'act-surprise',
        group: 'Actions',
        title: 'Surprise me',
        subtitle: 'Launch a random game right now',
        icon: Shuffle,
        onSelect: () => {
          onRandomGame();
          onClose();
        },
      },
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
        id: 'act-customize',
        group: 'Actions',
        title: 'Customize theme & font',
        subtitle: 'Colors, background, typography',
        icon: Palette,
        onSelect: () => {
          onOpenThemeSelector();
          onClose();
        },
      },
      {
        id: 'act-startup',
        group: 'Actions',
        title: 'Startup & tabs',
        subtitle: 'Choose default tab and visibility',
        icon: Sliders,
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

    if (!q && recentGames.length > 0) {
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

    if (q) {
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

    return out;
  }, [
    query,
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
  }, [query]);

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
          className="fixed inset-0 z-[12000] bg-black/55 backdrop-blur-sm flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-4"
        >
          <motion.div
            key="cmd-palette-panel"
            initial={{ opacity: 0, scale: 0.965, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: -6 }}
            transition={snappySpring}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Quick switcher"
            className="frost-modal relative w-full max-w-[560px] rounded-3xl overflow-hidden text-zinc-900 dark:text-zinc-100"
          >
            <BorderBeam size={160} duration={12} borderWidth={1.2} />
            {/* Input row */}
            <div className="flex items-center gap-3 px-4 sm:px-5 h-14 border-b border-black/[0.07] dark:border-white/[0.08]">
              <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a game, tab, or action..."
                className="flex-1 bg-transparent text-[15px] text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear"
                  className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center px-1.5 h-5 rounded-md border border-black/10 dark:border-white/15 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                  Esc
                </kbd>
              )}
            </div>

            {/* Results list */}
            <div ref={listRef} className="max-h-[58vh] overflow-y-auto p-2.5 space-y-3">
              {grouped.length === 0 ? (
                <div className="py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  Nothing matched &ldquo;{query}&rdquo;
                </div>
              ) : (
                grouped.map(([group, entries]) => (
                  <div key={group} className="space-y-0.5">
                    <div className="px-3 pb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      {group}
                    </div>
                    {entries.map(({ item, flatIndex }) => {
                      const isActive = flatIndex === activeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={item.onSelect}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left transition-colors duration-100 cursor-pointer ${
                            isActive
                              ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                              : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {item.thumb ? (
                            <img
                              src={item.thumb}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className="w-9 h-9 rounded-lg object-cover shrink-0 bg-zinc-200 dark:bg-zinc-800"
                            />
                          ) : (
                            <span
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-white/15 dark:bg-black/10'
                                  : 'bg-black/[0.05] dark:bg-white/[0.07]'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </span>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-[13.5px] font-medium truncate">{item.title}</p>
                            {item.subtitle && (
                              <p
                                className={`text-[11.5px] truncate ${
                                  isActive
                                    ? 'text-white/75 dark:text-zinc-600'
                                    : 'text-zinc-500 dark:text-zinc-400'
                                }`}
                              >
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                          <ArrowRight
                            className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
                              isActive ? 'opacity-85' : 'opacity-0'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Quiet footer hints */}
            <div className="hidden sm:flex items-center justify-between px-5 py-2.5 border-t border-black/[0.06] dark:border-white/[0.07] text-[11px] text-zinc-500 dark:text-zinc-400">
              <div className="flex items-center gap-3">
                <span>↑↓ Move</span>
                <span>↵ Open</span>
                <span>Esc Close</span>
              </div>
              <span className="tabular-nums">{games.length.toLocaleString()} games ready</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
