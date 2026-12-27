import React, { useId, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface HoverEffectItem {
  id: string;
  title: string;
  description?: string;
  icon: React.ReactNode;
  badge?: number;
  active?: boolean;
  onClick: () => void;
}

/**
 * Aceternity Card Hover Effect: smooth shared-layoutId highlight background gliding between items.
 */
export const HoverEffect: React.FC<{
  items: HoverEffectItem[];
  className?: string;
  itemClassName?: string;
  layoutId?: string;
  compact?: boolean;
}> = ({ items, className, itemClassName, layoutId, compact = false }) => {
  const autoId = useId();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <LayoutGroup id={layoutId || `hover-grid-${autoId}`}>
      <div
        className={cn(
          compact
            ? 'grid grid-cols-2 sm:grid-cols-3 gap-1.5'
            : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2',
          className
        )}
      >
        {items.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className={cn(
              'relative group flex flex-col items-start text-left rounded-xl cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]',
              compact ? 'p-2.5 gap-1.5' : 'p-3 gap-2',
              itemClassName
            )}
          >
            <AnimatePresence>
              {hoveredIdx === idx && (
                <motion.span
                  layoutId="hover-effect-bg"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.14 } }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-xl bg-black/[0.06] dark:bg-white/[0.09] border border-black/[0.06] dark:border-white/[0.09]"
                />
              )}
            </AnimatePresence>

            <div className="relative z-10 w-full flex items-center justify-between gap-2">
              <span
                className={cn(
                  'rounded-lg flex items-center justify-center shrink-0 transition-colors',
                  compact ? 'w-8 h-8' : 'w-9 h-9',
                  item.active
                    ? 'bg-[var(--brand-blue)] text-white shadow-sm'
                    : 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-800 dark:text-zinc-100'
                )}
              >
                <span className="[&>svg]:w-4 [&>svg]:h-4">{item.icon}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] text-[10px] font-semibold tabular-nums">
                  {item.badge}
                </span>
              )}
            </div>

            <div className="relative z-10 min-w-0 w-full">
              <div className="text-[12.5px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {item.title}
              </div>
              {item.description && (
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                  {item.description}
                </div>
              )}
            </div>
          </button>
        ))}
      </div>
    </LayoutGroup>
  );
};
