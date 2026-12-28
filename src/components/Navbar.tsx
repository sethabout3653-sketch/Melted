import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Heart } from 'lucide-react';
import { LibrarySelector } from './LibrarySelector';
import { GameLibrarySelection } from '../types/game';
import { GooeyInput } from './ui/gooey-input';
import { AnimatedTooltip } from './aceternity';
import { ToolbarDivider } from './originui';

interface GamesToolbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedLibrary: GameLibrarySelection;
  onSelectLibrary: (lib: GameLibrarySelection) => void;
  showFavoritesOnly?: boolean;
  onToggleFavoritesOnly?: () => void;
  savedCount?: number;
}

/**
 * Inline search, Saved Games filter, and library selector rendered inside the Games workspace bar,
 * powered by Aceternity's liquid metaball GooeyInput with `/` shortcut support.
 */
export const GamesToolbar: React.FC<GamesToolbarProps> = React.memo(({
  searchQuery,
  onSearchChange,
  selectedLibrary,
  onSelectLibrary,
  showFavoritesOnly = false,
  onToggleFavoritesOnly,
  savedCount = 0,
}) => {
  const [open, setOpen] = useState(Boolean(searchQuery));

  // Keep expanded whenever an active search query exists
  useEffect(() => {
    if (searchQuery && !open) {
      setOpen(true);
    }
  }, [searchQuery, open]);

  // Press `/` anywhere on the Games screen to expand & focus GooeyInput
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (document.activeElement as HTMLElement)?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 30, mass: 0.6 }}
      className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto"
    >
      <GooeyInput
        placeholder="Search..."
        value={searchQuery}
        open={open}
        onValueChange={onSearchChange}
        onOpenChange={setOpen}
        collapsedWidth={122}
        expandedWidth={224}
        expandedOffset={46}
        gooeyBlur={5}
        classNames={{
          buttonRow: 'h-9',
          filterWrap: 'h-9',
          trigger: 'h-9 text-[13px] px-3.5',
          bubble: 'size-9',
          bubbleSurface: 'size-9',
        }}
      />
      {onToggleFavoritesOnly && (
        <AnimatedTooltip
          label={showFavoritesOnly ? 'Show all games' : 'Show saved games'}
          placement="bottom"
        >
        <motion.button
          type="button"
          onClick={onToggleFavoritesOnly}
          aria-pressed={showFavoritesOnly}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 520, damping: 26, mass: 0.45 }}
          className={`relative h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-medium border transition-colors cursor-pointer shrink-0 ${
            showFavoritesOnly
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400'
              : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)]'
          }`}
        >
          <motion.span
            className="inline-flex shrink-0"
            animate={
              showFavoritesOnly
                ? { scale: [1, 1.32, 0.94, 1], rotate: [0, -12, 8, 0] }
                : { scale: 1, rotate: 0 }
            }
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <Heart
              className={`w-3.5 h-3.5 shrink-0 ${showFavoritesOnly ? 'fill-current' : ''}`}
            />
          </motion.span>
          <span>Saved</span>
          <AnimatePresence initial={false} mode="popLayout">
            {savedCount > 0 && (
              <motion.span
                key={savedCount}
                initial={{ scale: 0.4, opacity: 0, y: 4 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 560, damping: 26, mass: 0.4 }}
                className={`text-[10.5px] tabular-nums px-1.5 py-0.2 rounded-full ${
                  showFavoritesOnly
                    ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
                    : 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--muted-foreground)]'
                }`}
              >
                {savedCount}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
        </AnimatedTooltip>
      )}
      <ToolbarDivider className="hidden sm:block" />
      <LibrarySelector selectedLibrary={selectedLibrary} onSelectLibrary={onSelectLibrary} />
    </motion.div>
  );
});
