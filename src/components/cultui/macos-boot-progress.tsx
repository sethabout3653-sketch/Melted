import React, { useMemo } from 'react';
import { cn } from '../../lib/utils';

export interface MacOSBootProgressProps {
  /** Normalized progress from 0 to 100. */
  value: number;
  /** Optional width/style overrides for the outer track. */
  className?: string;
  /** Optional fill color override (defaults to crisp pure white for dark boot screens). */
  fillClassName?: string;
  /** Accessibility label for screen readers. */
  ariaLabel?: string;
  /** Render a slightly thicker track for light/desktop contexts. */
  size?: 'boot' | 'sm' | 'md';
}

/**
 * Cult UI × macOS Boot Progress Bar.
 * Minimal, pure-white hairline pill bar driven exclusively by GPU `scaleX`.
 * Zero gradient neon, zero text clutter, zero layout thrashing.
 */
export const MacOSBootProgress: React.FC<MacOSBootProgressProps> = ({
  value,
  className,
  fillClassName,
  ariaLabel = 'Loading progress',
  size = 'boot',
}) => {
  const clamped = useMemo(() => Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0)), [value]);
  const scale = clamped / 100;

  const sizeClass =
    size === 'boot'
      ? 'h-[5px] w-44 sm:w-56'
      : size === 'sm'
      ? 'h-[4px] w-36'
      : 'h-[6px] w-full';

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn(
        'relative overflow-hidden rounded-full bg-white/20 ring-1 ring-inset ring-white/[0.08]',
        sizeClass,
        className
      )}
    >
      <div
        className={cn(
          'h-full w-full origin-left rounded-full bg-white will-change-transform',
          fillClassName
        )}
        style={{ transform: `scaleX(${scale})` }}
      />
    </div>
  );
};

MacOSBootProgress.displayName = 'MacOSBootProgress';
