import React, { useState, useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LibrarySelector } from './LibrarySelector';
import { GameLibrarySelection } from '../types/game';
import { popSpring } from '../utils/animations';
import { Input } from './ui/input';

interface GamesToolbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedLibrary: GameLibrarySelection;
  onSelectLibrary: (lib: GameLibrarySelection) => void;
}

/**
 * Inline search and library selector rendered inside the Games page,
 * styled with subtle shadcn/ui borders and fluid Frosted micro-interactions.
 */
export const GamesToolbar: React.FC<GamesToolbarProps> = React.memo(({
  searchQuery,
  onSearchChange,
  selectedLibrary,
  onSelectLibrary,
}) => {
  const [localVal, setLocalVal] = useState(searchQuery);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focused || searchQuery === '') {
      setLocalVal(searchQuery);
    }
  }, [searchQuery, focused]);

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
    <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
      <div className="relative flex-1 sm:w-72 md:w-80 min-w-0 group">
        <Search
          className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-[color,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            focused
              ? 'text-[var(--brand-blue)] scale-105'
              : 'text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-600 dark:group-hover:text-zinc-300'
          }`}
        />
        <Input
          ref={inputRef}
          type="text"
          value={localVal}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={handleChange}
          placeholder="Search games..."
          aria-label="Search games"
          className="frost-control w-full h-10 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] rounded-full pl-10 pr-10 focus-visible:outline-none focus-visible:border-[var(--brand-blue)]/60 focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/20"
        />
        <AnimatePresence mode="wait" initial={false}>
          {localVal ? (
            <motion.button
              key="clear-btn"
              initial={{ opacity: 0, scale: 0.7, rotate: -45 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.7, rotate: 45 }}
              transition={popSpring}
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-zinc-400 hover:text-zinc-800 hover:bg-black/[0.06] dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </motion.button>
          ) : !focused ? (
            <motion.kbd
              key="shortcut-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="hidden sm:inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 min-w-[20px] h-5 px-1.5 rounded-md border border-[var(--border)] bg-black/[0.03] dark:bg-white/[0.05] text-[10px] font-medium text-[var(--muted-foreground)] pointer-events-none select-none"
            >
              /
            </motion.kbd>
          ) : null}
        </AnimatePresence>
      </div>
      <LibrarySelector selectedLibrary={selectedLibrary} onSelectLibrary={onSelectLibrary} />
    </div>
  );
});
