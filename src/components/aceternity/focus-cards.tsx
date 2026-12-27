import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface FocusCardItem {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ReactNode;
  accentColor?: string;
  preview?: React.ReactNode;
  onSelect: () => void;
  onClose?: () => void;
}

/**
 * Aceternity FocusCards: hovering a card sharply focuses it while gently dimming siblings.
 * Designed for Mission Control window overview and featured galleries.
 */
export const FocusCards: React.FC<{
  cards: FocusCardItem[];
  className?: string;
}> = ({ cards, className }) => {
  const [hovered, setHovered] = useState<number | null>(null);

  return (
    <div
      className={cn(
        'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 w-full',
        className
      )}
    >
      {cards.map((card, index) => {
        const isHovered = hovered === index;
        const isDimmed = hovered !== null && hovered !== index;
        return (
          <motion.div
            key={card.id}
            layout
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{
              opacity: isDimmed ? 0.55 : 1,
              scale: isHovered ? 1.02 : isDimmed ? 0.97 : 1,
              y: 0,
            }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.6 }}
            onMouseEnter={() => setHovered(index)}
            onMouseLeave={() => setHovered(null)}
            role="button"
            tabIndex={0}
            onClick={card.onSelect}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                card.onSelect();
              }
            }}
            className={cn(
              'group relative rounded-2xl overflow-hidden border bg-white/85 dark:bg-[#141720]/90 backdrop-blur-xl p-4 flex flex-col gap-3 cursor-pointer text-left shadow-[0_20px_50px_-18px_rgba(0,0,0,0.55)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]',
              isHovered
                ? 'border-[var(--brand-blue)]/70'
                : 'border-black/10 dark:border-white/[0.12]'
            )}
          >
            {card.onClose && (
              <button
                type="button"
                aria-label={`Close ${card.title}`}
                title="Close window"
                onClick={(e) => {
                  e.stopPropagation();
                  card.onClose?.();
                }}
                className="absolute top-3 right-3 z-20 w-6 h-6 rounded-full bg-black/55 hover:bg-rose-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-[opacity,background-color] duration-150 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <div
              className="relative h-28 sm:h-32 w-full rounded-xl overflow-hidden border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-center"
              style={{
                background: card.accentColor
                  ? `radial-gradient(circle at 30% 20%, color-mix(in srgb, ${card.accentColor} 32%, transparent), transparent 72%), rgba(15, 23, 42, 0.35)`
                  : 'linear-gradient(135deg, rgba(14,165,233,0.16), rgba(99,102,241,0.14))',
              }}
            >
              {card.preview || (
                <div className="w-12 h-12 rounded-2xl bg-white/90 dark:bg-white/10 border border-black/10 dark:border-white/15 flex items-center justify-center shadow-lg text-zinc-900 dark:text-white">
                  {card.icon}
                </div>
              )}
              {card.badge && (
                <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded-md bg-black/55 text-white text-[10.5px] font-medium backdrop-blur-sm">
                  {card.badge}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 min-w-0">
              {card.icon && (
                <span className="w-7 h-7 rounded-lg bg-black/[0.06] dark:bg-white/[0.08] flex items-center justify-center shrink-0 text-zinc-800 dark:text-zinc-100 [&>svg]:w-4 [&>svg]:h-4">
                  {card.icon}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-semibold text-zinc-900 dark:text-white truncate">
                  {card.title}
                </div>
                {card.subtitle && (
                  <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate">
                    {card.subtitle}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
};
