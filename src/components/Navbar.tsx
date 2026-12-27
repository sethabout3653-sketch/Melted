import React, { useState, useEffect } from 'react';
import { Heart } from 'lucide-react';
import { LibrarySelector } from './LibrarySelector';
import { GameLibrarySelection } from '../types/game';
import { GooeyInput } from './ui/gooey-input';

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
    <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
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
        <button
          type="button"
          onClick={onToggleFavoritesOnly}
          aria-pressed={showFavoritesOnly}
          title={showFavoritesOnly ? 'Show all games' : 'Show saved games'}
          className={`h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-medium border transition-colors cursor-pointer shrink-0 ${
            showFavoritesOnly
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400'
              : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)]'
          }`}
        >
          <Heart
            className={`w-3.5 h-3.5 shrink-0 ${showFavoritesOnly ? 'fill-current' : ''}`}
          />
          <span>Saved</span>
          {savedCount > 0 && (
            <span
              className={`text-[10.5px] tabular-nums px-1.5 py-0.2 rounded-full ${
                showFavoritesOnly
                  ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
                  : 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--muted-foreground)]'
              }`}
            >
              {savedCount}
            </span>
          )}
        </button>
      )}
      <LibrarySelector selectedLibrary={selectedLibrary} onSelectLibrary={onSelectLibrary} />
    </div>
  );
});
