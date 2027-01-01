import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

type Direction = 'TOP' | 'LEFT' | 'BOTTOM' | 'RIGHT';

export interface HoverBorderGradientProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  containerClassName?: string;
  className?: string;
  duration?: number;
  clockwise?: boolean;
}

const MOVING_MAP: Record<Direction, string> = {
  TOP: 'radial-gradient(24% 55% at 50% 0%, var(--brand-blue) 0%, rgba(56,189,248,0) 100%)',
  LEFT: 'radial-gradient(20% 50% at 0% 50%, var(--brand-blue) 0%, rgba(56,189,248,0) 100%)',
  BOTTOM: 'radial-gradient(24% 55% at 50% 100%, var(--brand-blue) 0%, rgba(56,189,248,0) 100%)',
  RIGHT: 'radial-gradient(20% 50% at 100% 50%, var(--brand-blue) 0%, rgba(56,189,248,0) 100%)',
};

const HIGHLIGHT =
  'radial-gradient(75% 180% at 50% 50%, var(--brand-blue) 0%, rgba(56,189,248,0) 100%)';

const DIRECTIONS: Direction[] = ['TOP', 'LEFT', 'BOTTOM', 'RIGHT'];

/**
 * Aceternity UI HoverBorderGradient — tactile pill button with a gently rotating
 * accent border glow that blooms smoothly on hover. Respects `perf-lite`.
 */
export const HoverBorderGradient: React.FC<HoverBorderGradientProps> = ({
  children,
  containerClassName,
  className,
  duration = 1.6,
  clockwise = true,
  disabled,
  type = 'button',
  ...props
}) => {
  const [hovered, setHovered] = useState(false);
  const [direction, setDirection] = useState<Direction>('TOP');

  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  useEffect(() => {
    if (hovered || isPerfLite || disabled) return;
    const id = window.setInterval(() => {
      setDirection((prev) => {
        const idx = DIRECTIONS.indexOf(prev);
        const nextIdx = clockwise
          ? (idx - 1 + DIRECTIONS.length) % DIRECTIONS.length
          : (idx + 1) % DIRECTIONS.length;
        return DIRECTIONS[nextIdx];
      });
    }, duration * 1000);
    return () => window.clearInterval(id);
  }, [hovered, duration, clockwise, isPerfLite, disabled]);

  return (
    <button
      type={type}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        'relative inline-flex items-center justify-center rounded-xl p-[1px] overflow-hidden cursor-pointer transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40',
        containerClassName
      )}
      {...props}
    >
      {!isPerfLite && (
        <motion.span
          aria-hidden="true"
          className="absolute inset-0 rounded-[inherit] pointer-events-none"
          style={{ filter: 'blur(2px)' }}
          initial={{ background: MOVING_MAP[direction] }}
          animate={{
            background: hovered ? [MOVING_MAP[direction], HIGHLIGHT] : MOVING_MAP[direction],
          }}
          transition={{ ease: 'linear', duration }}
        />
      )}
      <span
        aria-hidden="true"
        className="absolute inset-[1px] rounded-[inherit] bg-[var(--background)] pointer-events-none"
      />
      <span
        className={cn(
          'relative z-10 inline-flex items-center justify-center gap-2 rounded-[inherit] px-4 py-2 text-sm font-medium text-[var(--foreground)] bg-[var(--card)] transition-colors duration-150 w-full h-full',
          className
        )}
      >
        {children}
      </span>
    </button>
  );
};

HoverBorderGradient.displayName = 'HoverBorderGradient';
