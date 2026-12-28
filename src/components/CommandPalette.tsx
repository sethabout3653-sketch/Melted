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
  { id: 'movies', label: 'Movies & Shows', subtitle: 'Watchlist, genres & cinema', icon: Film },
  { id: 'music', label: 'Music', subtitle: 'Discover, library & lyrics', icon: Music },
  { id: 'files', label: 'Files', subtitle: 'Upload, browse & downloaded files', icon: FolderOpen },
  { id: 'notepad', label: 'Notepad', subtitle: 'Write & edit text notes', icon: FileText },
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
            className="w-full max-w-[560px]"
          >
            <MovingBorderFrame
              duration={11}
              borderWidth={1}
              className="rounded-2xl shadow-2xl"
              innerClassName="rounded-[15px] bg-[var(--background)] text-[var(--foreground)]"
            >
              {/* Input row */}
              <div className="flex items-center gap-3 px-4 h-12 border-b border-[var(--border)]">
                <Search className="w-4 h-4 text-[var(--muted-foreground)] shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Jump to a game, tab, or action..."
                  className="flex-1 bg-transparent text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear"
                    className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-flex items-center px-1.5 h-5 rounded border border-[var(--border)] bg-[var(--secondary)] text-[10px] font-mono font-medium text-[var(--muted-foreground)]">
                    Esc
                  </kbd>
                )}
              </div>

              {/* Results list */}
              <div ref={listRef} className="max-h-[56vh] overflow-y-auto p-2 space-y-2.5">
                {grouped.length === 0 ? (
                  <motion.div
                    key="cmd-empty"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                    className="py-12 text-center text-sm text-[var(--muted-foreground)]"
                  >
                    Nothing matched &ldquo;{query}&rdquo;
                  </motion.div>
                ) : (
                  grouped.map(([group, entries]) => (
                    <div key={group} className="space-y-0.5">
                      <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--muted-foreground)]">
                        {group}
                      </div>
                      {entries.map(({ item, flatIndex }) => {
                        const isActive = flatIndex === activeIndex;
                        const Icon = item.icon;
                        return (
                          <motion.button
                            key={item.id}
                            type="button"
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.14,
                              delay: Math.min(flatIndex, 6) * 0.014,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={item.onSelect}
                            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition-colors duration-100 cursor-pointer ${
                              isActive
                                ? 'bg-[var(--accent)] text-[var(--foreground)]'
                                : 'text-[var(--foreground)]/85 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                            }`}
                          >
                            {item.thumb ? (
                              <img
                                src={item.thumb}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="w-8 h-8 rounded-lg object-cover shrink-0 bg-[var(--secondary)] border border-[var(--border)]"
                              />
                            ) : (
                              <span
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                  isActive
                                    ? 'bg-[var(--brand-blue)]/15 text-[var(--brand-blue)]'
                                    : 'bg-[var(--secondary)] text-[var(--muted-foreground)]'
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </span>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-[13.5px] font-medium truncate">{item.title}</p>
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
                          </motion.button>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>

              {/* Quiet footer hints with Origin UI keycaps */}
              <div className="hidden sm:flex items-center justify-between px-4 py-2.5 border-t border-[var(--border)] bg-[var(--secondary)]/35 text-[11px] text-[var(--muted-foreground)]">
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
