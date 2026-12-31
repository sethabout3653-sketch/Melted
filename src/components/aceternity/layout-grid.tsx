import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface LayoutGridCard {
  id: string | number;
  title: string;
  subtitle?: string;
  thumbnail: string;
  spanClassName?: string;
  content: React.ReactNode;
}

export interface LayoutGridProps {
  cards: LayoutGridCard[];
  className?: string;
}

/**
 * Aceternity UI LayoutGrid — shared-element expandable gallery grid.
 * Cards smoothly morph into a centered detail overlay on click using `layoutId`.
 */
export const LayoutGrid: React.FC<LayoutGridProps> = ({ cards, className }) => {
  const [selected, setSelected] = useState<LayoutGridCard | null>(null);

  return (
    <>
      <div
        className={cn(
          'grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3',
          className
        )}
      >
        {cards.map((card) => (
          <motion.button
            key={card.id}
            type="button"
            layoutId={`layout-grid-card-${card.id}`}
            onClick={() => setSelected(card)}
            className={cn(
              'group relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-black/[0.08] bg-neutral-100 text-left shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)] dark:border-white/[0.1] dark:bg-zinc-900',
              card.spanClassName
            )}
          >
            <img
              src={card.thumbnail}
              alt={card.title}
              loading="eager"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4">
              <p className="text-sm font-semibold text-white">{card.title}</p>
              {card.subtitle && (
                <p className="mt-0.5 text-xs text-white/75 line-clamp-1">{card.subtitle}</p>
              )}
            </div>
          </motion.button>
        ))}
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setSelected(null)}
            className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          >
            <motion.div
              layoutId={`layout-grid-card-${selected.id}`}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-white/15 bg-neutral-950 shadow-2xl"
            >
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setSelected(null)}
                className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/80 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="relative aspect-[16/9] w-full overflow-hidden">
                <img
                  src={selected.thumbnail}
                  alt={selected.title}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/30 to-transparent" />
              </div>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08, duration: 0.25 }}
                className="px-6 pb-6 -mt-8 relative z-10 text-white"
              >
                <h3 className="text-lg font-semibold">{selected.title}</h3>
                {selected.subtitle && (
                  <p className="mt-0.5 text-sm text-white/70">{selected.subtitle}</p>
                )}
                <div className="mt-4 text-sm text-white/85">{selected.content}</div>
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

LayoutGrid.displayName = 'LayoutGrid';
