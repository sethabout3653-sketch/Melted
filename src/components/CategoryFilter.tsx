import React, { useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { ArrowUpDown, Grid3x3, LayoutGrid, Shuffle } from 'lucide-react';
import { GameCategory } from '../types/game';
import { frostIconSwap, snappySpring } from '../utils/animations';

export type GridDensity = 'comfortable' | 'compact';

interface CategoryFilterProps {
  selectedCategory: GameCategory;
  onSelectCategory: (category: GameCategory) => void;
  sortBy: 'popular' | 'alpha-asc' | 'alpha-desc' | 'random';
  onSortChange: (sort: 'popular' | 'alpha-asc' | 'alpha-desc' | 'random') => void;
  onReshuffle?: () => void;
  categoryCounts: Record<GameCategory, number>;
  density?: GridDensity;
  onDensityChange?: (d: GridDensity) => void;
}

const CATEGORIES: { id: GameCategory; label: string }[] = [
  { id: 'All', label: 'All' },
  { id: 'Featured', label: 'Featured' },
  { id: 'Action & Shooters', label: 'Action' },
  { id: 'Driving & Racing', label: 'Driving' },
  { id: 'Skill & Platformer', label: 'Skill' },
  { id: 'Horror & Mystery', label: 'Horror' },
  { id: 'Retro & Arcade', label: 'Retro' },
  { id: 'Sports & Physics', label: 'Sports' },
  { id: 'Puzzle & Casual', label: 'Puzzle' },
  { id: 'Emulators & Ports', label: 'Emulators' },
  { id: 'Favorites', label: 'Saved' },
];

export const CategoryFilter: React.FC<CategoryFilterProps> = React.memo(({
  selectedCategory,
  onSelectCategory,
  sortBy,
  onSortChange,
  onReshuffle,
  categoryCounts,
  density = 'comfortable',
  onDensityChange,
}) => {
  const [shuffleKey, setShuffleKey] = useState(0);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY !== 0) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  const handleReshuffleClick = () => {
    setShuffleKey((k) => k + 1);
    onReshuffle?.();
  };

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
      {/* Segmented frosted pill dock with calm, high-contrast sliding capsule */}
      <LayoutGroup id="game-category-tabs">
        <div
          onWheel={handleWheel}
          className="frost-popover flex overflow-x-auto scrollbar-none touch-pan-x items-center gap-0.5 p-1 rounded-2xl flex-1 min-w-0"
        >
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const count = categoryCounts[cat.id] || 0;

            if (count === 0 && cat.id !== 'Favorites') return null;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`relative flex items-center gap-1.5 cursor-pointer px-3.5 py-1.5 rounded-xl text-[13px] whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isSelected
                    ? 'text-white dark:text-zinc-950 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white font-medium'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="game-category-pill"
                    transition={snappySpring}
                    className="pointer-events-none absolute inset-0 rounded-xl bg-zinc-900 dark:bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">{cat.label}</span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Sort, Shuffle & Grid Density controls */}
      <div className="flex items-center justify-end gap-1.5 shrink-0">
        <div className="relative">
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as any)}
            aria-label="Sort games"
            className="frost-popover appearance-none text-[var(--foreground)] font-medium pl-3.5 pr-8 py-2 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue)]/30 cursor-pointer text-[13px] min-h-[38px]"
          >
            <option value="random" className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white">Shuffled</option>
            <option value="popular" className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white">Popular</option>
            <option value="alpha-asc" className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white">A to Z</option>
            <option value="alpha-desc" className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white">Z to A</option>
          </select>
          <ArrowUpDown className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        {sortBy === 'random' && onReshuffle && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            whileHover={{ y: -1 }}
            transition={snappySpring}
            onClick={handleReshuffleClick}
            title="Shuffle again"
            aria-label="Shuffle game order"
            className="frost-popover flex items-center justify-center w-[38px] h-[38px] rounded-2xl text-zinc-700 hover:text-[var(--foreground)] dark:text-zinc-300 cursor-pointer transition-colors"
          >
            <Shuffle key={shuffleKey} className={`w-3.5 h-3.5 ${shuffleKey > 0 ? 'frost-spin-once' : ''}`} />
          </motion.button>
        )}
        {onDensityChange && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            whileHover={{ y: -1 }}
            transition={snappySpring}
            onClick={() => onDensityChange(density === 'compact' ? 'comfortable' : 'compact')}
            title={density === 'compact' ? 'Switch to comfortable grid' : 'Switch to compact grid'}
            aria-label="Toggle grid density"
            className="frost-popover hidden sm:flex items-center justify-center w-[38px] h-[38px] rounded-2xl text-zinc-700 hover:text-[var(--foreground)] dark:text-zinc-300 cursor-pointer transition-colors"
          >
            <AnimatePresence mode="wait" initial={false}>
              {density === 'compact' ? (
                <motion.span
                  key="grid-comfortable"
                  variants={frostIconSwap}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="flex items-center justify-center"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </motion.span>
              ) : (
                <motion.span
                  key="grid-compact"
                  variants={frostIconSwap}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="flex items-center justify-center"
                >
                  <Grid3x3 className="w-3.5 h-3.5" />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        )}
      </div>
    </div>
  );
});
