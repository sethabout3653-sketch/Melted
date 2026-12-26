import React, { useState, useRef, useEffect } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { GameLibrarySelection } from '../types/game';
import { popSpring, popoverVariants } from '../utils/animations';
import { BorderBeam } from './magicui/border-beam';

interface LibrarySelectorProps {
  selectedLibrary: GameLibrarySelection;
  onSelectLibrary: (library: GameLibrarySelection) => void;
}

const LIBRARIES: { id: GameLibrarySelection; label: string }[] = [
  { id: 'all', label: 'All libraries' },
  { id: 'gn-math', label: 'GN Math' },
  { id: 'ugs', label: 'UGS' },
  { id: 'ckv', label: 'CKV' },
];

export const LibrarySelector: React.FC<LibrarySelectorProps> = React.memo(({
  selectedLibrary,
  onSelectLibrary,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeLabel = LIBRARIES.find((l) => l.id === selectedLibrary)?.label || 'All libraries';

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Select game library (current: ${activeLabel})`}
        className={`frost-control press flex items-center gap-2 h-10 px-4 rounded-full text-sm font-medium cursor-pointer whitespace-nowrap ${
          isOpen || selectedLibrary !== 'all'
            ? 'border-[var(--brand-blue)]/45 text-[var(--foreground)]'
            : 'text-zinc-700 dark:text-zinc-200'
        }`}
      >
        <span>{activeLabel}</span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--muted-foreground)] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isOpen ? 'rotate-180 text-[var(--brand-blue)]' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="listbox"
            aria-label="Game libraries"
            variants={popoverVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="frost-popover absolute right-0 top-full mt-2 w-44 rounded-2xl p-1.5 z-[120] origin-top-right overflow-hidden"
          >
            <BorderBeam size={80} duration={10} borderWidth={1} />
            {LIBRARIES.map((lib) => {
              const isSelected = selectedLibrary === lib.id;
              return (
                <button
                  key={lib.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelectLibrary(lib.id);
                    setIsOpen(false);
                  }}
                  className={`press w-full text-left px-3 py-2 rounded-xl text-[13.5px] font-medium transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-[var(--accent)] text-[var(--foreground)] font-semibold'
                      : 'text-zinc-600 hover:bg-black/[0.045] hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-white/[0.07] dark:hover:text-white'
                  }`}
                >
                  <span>{lib.label}</span>
                  {isSelected && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={popSpring}>
                      <Check className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />
                    </motion.span>
                  )}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
