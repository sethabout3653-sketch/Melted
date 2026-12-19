import React, { useState, useRef, useEffect } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { GameLibrarySelection } from '../types/game';
import { smoothEase } from '../utils/animations';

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
        className={`press flex items-center gap-2 h-10 px-3.5 rounded-xl border text-sm font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap ${
          isOpen || selectedLibrary !== 'all'
            ? 'bg-white dark:bg-white/[0.09] text-slate-900 dark:text-white border-[var(--brand-blue)]/60 ring-2 ring-[var(--brand-blue)]/15'
            : 'bg-slate-100/90 hover:bg-slate-200/60 dark:bg-white/[0.05] dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/[0.08]'
        }`}
      >
        <span>{activeLabel}</span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isOpen ? 'rotate-180 text-[var(--brand-blue)]' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="listbox"
            aria-label="Game libraries"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: smoothEase }}
            className="absolute right-0 top-full mt-1.5 w-44 rounded-xl bg-white dark:bg-[#171a22] border border-slate-200/80 dark:border-white/10 shadow-xl p-1.5 z-[120]"
          >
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
                  className={`w-full text-left px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-slate-900/[0.06] dark:bg-white/[0.09] text-slate-950 dark:text-white'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white'
                  }`}
                >
                  <span>{lib.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
