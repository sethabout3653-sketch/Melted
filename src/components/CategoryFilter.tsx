import React from 'react';
import { LayoutGroup, motion } from 'motion/react';
import { ArrowUpDown, Shuffle } from 'lucide-react';
import { GameCategory } from '../types/game';
import { snappySpring } from '../utils/animations';

interface CategoryFilterProps {
  selectedCategory: GameCategory;
  onSelectCategory: (category: GameCategory) => void;
  sortBy: 'popular' | 'alpha-asc' | 'alpha-desc' | 'random';
  onSortChange: (sort: 'popular' | 'alpha-asc' | 'alpha-desc' | 'random') => void;
  onReshuffle?: () => void;
  categoryCounts: Record<GameCategory, number>;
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
}) => {
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY !== 0) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 py-2 border-b border-slate-200/70 dark:border-white/[0.07]">
      {/* Category Tabs with smooth spring highlight */}
      <LayoutGroup id="game-category-tabs">
        <div
          onWheel={handleWheel}
          className="flex overflow-x-auto pb-1 sm:pb-0 scrollbar-none touch-pan-x sm:flex-wrap items-center gap-1 flex-1 min-w-0"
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
                className={`press relative flex items-center gap-1.5 cursor-pointer min-h-[36px] py-1.5 px-3 rounded-xl text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isSelected
                    ? 'text-slate-950 dark:text-white font-semibold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="game-category-active"
                    transition={snappySpring}
                    className="pointer-events-none absolute inset-0 rounded-xl bg-slate-900/[0.075] dark:bg-white/[0.1]"
                  />
                )}
                <span className="relative z-10">{cat.label}</span>
                <span
                  className={`relative z-10 text-xs tabular-nums ${
                    isSelected
                      ? 'text-[var(--brand-blue)] font-semibold'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Sort Selector */}
      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
        <span className="text-xs font-medium text-slate-400 dark:text-slate-500">Sort</span>
        <div className="flex items-center gap-1.5">
          <div className="relative">
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as any)}
              aria-label="Sort games"
              className="appearance-none bg-slate-100/90 hover:bg-slate-200/60 dark:bg-white/[0.05] dark:hover:bg-white/[0.08] text-slate-800 dark:text-slate-100 font-medium pl-3.5 pr-8 py-1.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] focus:border-[var(--brand-blue)]/70 focus:outline-none cursor-pointer text-[13px] transition-colors duration-150 min-h-[36px]"
            >
              <option value="random" className="bg-white dark:bg-[#171a22] text-slate-900 dark:text-white">Random</option>
              <option value="popular" className="bg-white dark:bg-[#171a22] text-slate-900 dark:text-white">Popular</option>
              <option value="alpha-asc" className="bg-white dark:bg-[#171a22] text-slate-900 dark:text-white">A – Z</option>
              <option value="alpha-desc" className="bg-white dark:bg-[#171a22] text-slate-900 dark:text-white">Z – A</option>
            </select>
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          {sortBy === 'random' && onReshuffle && (
            <button
              type="button"
              onClick={onReshuffle}
              title="Shuffle games"
              aria-label="Shuffle game order"
              className="press flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-100/90 hover:bg-slate-200/60 dark:bg-white/[0.05] dark:hover:bg-white/[0.08] text-slate-600 hover:text-[var(--brand-blue)] dark:text-slate-300 dark:hover:text-[var(--brand-accent-tint)] cursor-pointer transition-colors"
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
