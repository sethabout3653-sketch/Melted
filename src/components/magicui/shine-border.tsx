import React from 'react';
import { cn } from '../../lib/utils';

export interface ShineBorderProps {
  borderWidth?: number;
  duration?: number;
  shineColor?: string | string[];
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Magic UI ShineBorder — animated hairline conic sheen sweeping along a rounded container.
 * Uses compositor-only background rotation and falls back cleanly in `perf-lite`.
 */
export const ShineBorder: React.FC<ShineBorderProps> = ({
  borderWidth = 1.5,
  duration = 12,
  shineColor = ['#38bdf8', '#818cf8', '#e0f2fe'],
  className,
  style,
}) => {
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  if (isPerfLite) return null;

  const stops = Array.isArray(shineColor) ? shineColor.join(', ') : shineColor;

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden',
        className
      )}
      style={{
        padding: `${borderWidth}px`,
        WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
        WebkitMaskComposite: 'xor',
        maskComposite: 'exclude',
        ...style,
      }}
    >
      <div
        className="absolute left-1/2 top-1/2 h-[220%] w-[220%] -translate-x-1/2 -translate-y-1/2 will-change-transform motion-safe:animate-[frostBorderSpin_12s_linear_infinite]"
        style={{
          animationDuration: `${duration}s`,
          background: `conic-gradient(from 0deg, transparent 0deg, transparent 220deg, ${stops} 300deg, transparent 360deg)`,
        }}
      />
    </div>
  );
};

ShineBorder.displayName = 'ShineBorder';
