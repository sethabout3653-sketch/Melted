import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpDown,
  Car,
  Cpu,
  Crosshair,
  Gamepad2,
  Ghost,
  Grid3x3,
  Heart,
  Joystick,
  LayoutGrid,
  Puzzle,
  Shuffle,
  Star,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { GameCategory } from '../types/game';
import { frostIconSwap, snappySpring } from '../utils/animations';
import { GooeyTabs } from './animata';
import { AnimatedTooltip } from './aceternity';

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

const CATEGORIES: { id: GameCategory; label: string; icon: LucideIcon }[] = [
  { id: 'All', label: 'All', icon: LayoutGrid },
  { id: 'Featured', label: 'Featured', icon: Star },
  { id: 'Action & Shooters', label: 'Action', icon: Crosshair },
  { id: 'Driving & Racing', label: 'Driving', icon: Car },
  { id: 'Skill & Platformer', label: 'Skill', icon: Gamepad2 },
  { id: 'Horror & Mystery', label: 'Horror', icon: Ghost },
  { id: 'Retro & Arcade', label: 'Retro', icon: Joystick },
  { id: 'Sports & Physics', label: 'Sports', icon: Trophy },
  { id: 'Puzzle & Casual', label: 'Puzzle', icon: Puzzle },
  { id: 'Emulators & Ports', label: 'Emulators', icon: Cpu },
  { id: 'Favorites', label: 'Saved', icon: Heart },
];

const CATEGORY_TAB_COLORS = [
  'bg-blue-600',
  'bg-purple-600',
  'bg-pink-600',
  'bg-sky-600',
  'bg-emerald-600',
  'bg-amber-600',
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

  const visibleTabs = useMemo(
    () =>
      CATEGORIES.filter((cat) => (categoryCounts[cat.id] || 0) > 0 || cat.id === 'Favorites').map(
        (cat) => ({
          id: cat.id,
          label: cat.label,
          icon: cat.icon,
        })
      ),
    [categoryCounts]
  );

  const handleReshuffleClick = () => {
    setShuffleKey((k) => k + 1);
    onReshuffle?.();
  };

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
      <GooeyTabs
        activeIndex={visibleTabs.findIndex((tab) => tab.id === selectedCategory)}
        onActiveIndexChange={(idx) => {
          const tab = visibleTabs[idx];
          if (tab) {
            onSelectCategory(tab.id);
          }
        }}
        className="flex-1 min-w-0 overflow-x-auto pb-1"
      >
        <GooeyTabs.List aria-label="Game categories">
          {visibleTabs.map(({ id, label, icon: Icon }, idx) => (
            <GooeyTabs.Tab key={id} color={CATEGORY_TAB_COLORS[idx % CATEGORY_TAB_COLORS.length]}>
              <GooeyTabs.Icon>
                <Icon />
              </GooeyTabs.Icon>
              <GooeyTabs.Label>{label}</GooeyTabs.Label>
            </GooeyTabs.Tab>
          ))}
        </GooeyTabs.List>
      </GooeyTabs>

      {/* Sort, Shuffle & Grid Density controls */}
      <div className="flex items-center justify-end gap-1.5 shrink-0">
        <div className="relative">
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as any)}
            aria-label="Sort games"
            className="appearance-none h-9 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)]/60 text-[var(--foreground)] font-medium pl-3 pr-8 focus:outline-none focus:ring-2 focus:ring-[var(--ring)]/30 cursor-pointer text-[13px] transition-colors"
          >
            <option value="random" className="bg-[var(--background)] text-[var(--foreground)]">Shuffled</option>
            <option value="popular" className="bg-[var(--background)] text-[var(--foreground)]">Popular</option>
            <option value="alpha-asc" className="bg-[var(--background)] text-[var(--foreground)]">A to Z</option>
            <option value="alpha-desc" className="bg-[var(--background)] text-[var(--foreground)]">Z to A</option>
          </select>
          <ArrowUpDown className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        {sortBy === 'random' && onReshuffle && (
          <AnimatedTooltip label="Shuffle again">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={snappySpring}
              onClick={handleReshuffleClick}
              aria-label="Shuffle game order"
              className="flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer transition-colors"
            >
              <Shuffle key={shuffleKey} className={`w-3.5 h-3.5 ${shuffleKey > 0 ? 'frost-spin-once' : ''}`} />
            </motion.button>
          </AnimatedTooltip>
        )}
        {onDensityChange && (
          <AnimatedTooltip
            label={density === 'compact' ? 'Switch to comfortable grid' : 'Switch to compact grid'}
          >
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={snappySpring}
            onClick={() => onDensityChange(density === 'compact' ? 'comfortable' : 'compact')}
            aria-label="Toggle grid density"
            className="hidden sm:flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer transition-colors"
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
          </AnimatedTooltip>
        )}
      </div>
    </div>
  );
});
