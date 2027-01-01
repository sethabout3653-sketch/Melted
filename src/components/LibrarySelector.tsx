import React, { useState, useRef, useEffect } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { GameLibrarySelection } from '../types/game';
import { popSpring, popoverVariants } from '../utils/animations';
import { SpotlightCard } from './aceternity';

interface LibrarySelectorProps {
  selectedLibrary: GameLibrarySelection;
  onSelectLibrary: (library: GameLibrarySelection) => void;
}

const LIBRARIES: { id: GameLibrarySelection; label: string; description: string }[] = [
  { id: 'all', label: 'All libraries', description: 'Everything in one place' },
  { id: 'gn-math', label: 'GN Math', description: 'Classic favorites & hits' },
  { id: 'ugs', label: 'UGS', description: 'Fast community arcade' },
  { id: 'ckv', label: 'CKV', description: 'Curated retro & indie' },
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
      <motion.button
        type="button"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.96 }}
        transition={popSpring}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Select game library (current: ${activeLabel})`}
        className={`flex items-center justify-between gap-2 h-9 px-3 rounded-lg border text-[13px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40 ${
          isOpen || selectedLibrary !== 'all'
            ? 'border-[var(--brand-blue)]/50 bg-[var(--accent)]/60 text-[var(--foreground)]'
            : 'border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:bg-[var(--secondary)]'
        }`}
      >
        <span>{activeLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--muted-foreground)] transition-transform duration-200 ease-out ${
            isOpen ? 'rotate-180 text-[var(--foreground)]' : ''
          }`}
        />
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="listbox"
            aria-label="Game libraries"
            variants={popoverVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute right-0 top-full mt-1.5 w-56 rounded-xl border border-[var(--border)] bg-[var(--background)] shadow-lg z-[120] origin-top-right overflow-hidden"
          >
            <SpotlightCard className="p-1.5 rounded-xl border-0 shadow-none bg-transparent">
            {LIBRARIES.map((lib, idx) => {
              const isSelected = selectedLibrary === lib.id;
              return (
                <motion.button
                  key={lib.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.16, delay: idx * 0.03, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => {
                    onSelectLibrary(lib.id);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-[13px] transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-[var(--accent)] text-[var(--foreground)] font-medium'
                      : 'text-[var(--muted-foreground)] hover:bg-black/[0.04] hover:text-[var(--foreground)] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="leading-snug truncate">{lib.label}</div>
                    <div className="text-[11px] font-normal text-[var(--muted-foreground)] truncate">
                      {lib.description}
                    </div>
                  </div>
                  {isSelected && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={popSpring}>
                      <Check className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />
                    </motion.span>
                  )}
                </motion.button>
              );
            })}
            </SpotlightCard>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
