import React from 'react';
import { cn } from '../../lib/utils';

export interface InfiniteMovingCardItem {
  title: string;
  subtitle?: string;
  meta?: string;
  icon?: React.ReactNode;
}

export interface InfiniteMovingCardsProps {
  items: InfiniteMovingCardItem[];
  direction?: 'left' | 'right';
  speed?: 'slow' | 'normal' | 'fast';
  pauseOnHover?: boolean;
  className?: string;
  onItemClick?: (item: InfiniteMovingCardItem, index: number) => void;
}

const SPEED_DURATION: Record<'slow' | 'normal' | 'fast', string> = {
  fast: '22s',
  normal: '38s',
  slow: '60s',
};

/**
 * Aceternity UI InfiniteMovingCards — smooth CSS marquee strip with edge fade
 * masks and pause-on-hover friendliness.
 */
export const InfiniteMovingCards: React.FC<InfiniteMovingCardsProps> = ({
  items,
  direction = 'left',
  speed = 'normal',
  pauseOnHover = true,
  className,
  onItemClick,
}) => {
  if (!items.length) return null;

  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  const duration = SPEED_DURATION[speed];
  const animationName = direction === 'left' ? 'frost-marquee-left' : 'frost-marquee-right';

  return (
    <div
      className={cn(
        'relative overflow-hidden w-full group/marquee',
        '[mask-image:linear-gradient(to_right,transparent,white_8%,white_92%,transparent)]',
        className
      )}
    >
      <div
        className={cn(
          'flex w-max gap-3 py-1',
          !isPerfLite && pauseOnHover && 'group-hover/marquee:[animation-play-state:paused]'
        )}
        style={
          isPerfLite
            ? undefined
            : {
                animation: `${animationName} ${duration} linear infinite`,
              }
        }
      >
        {[...items, ...items].map((item, idx) => {
          const originalIndex = idx % items.length;
          return (
            <button
              key={`${item.title}-${idx}`}
              type="button"
              onClick={() => onItemClick?.(item, originalIndex)}
              className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]/80 hover:border-[var(--brand-blue)]/35 px-3.5 py-2.5 text-left transition-colors duration-150 shrink-0 cursor-pointer"
            >
              {item.icon && (
                <span className="w-8 h-8 rounded-lg bg-[var(--accent)] text-[var(--brand-blue)] flex items-center justify-center shrink-0">
                  {item.icon}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[var(--foreground)] leading-tight whitespace-nowrap">
                  {item.title}
                </p>
                {(item.subtitle || item.meta) && (
                  <p className="text-[11px] text-[var(--muted-foreground)] leading-tight mt-0.5 whitespace-nowrap">
                    {item.subtitle}
                    {item.subtitle && item.meta ? ' · ' : ''}
                    {item.meta}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

InfiniteMovingCards.displayName = 'InfiniteMovingCards';
