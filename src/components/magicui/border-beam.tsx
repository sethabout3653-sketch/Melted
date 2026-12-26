import React from 'react';
import { cn } from '../../lib/utils';

interface BorderBeamProps {
  className?: string;
  size?: number;
  duration?: number;
  delay?: number;
  colorFrom?: string;
  colorTo?: string;
  borderWidth?: number;
  reverse?: boolean;
}

/**
 * Zero-CPU, GPU-composited perimeter border beam using pure CSS transform rotation.
 * Automatically disabled in html.perf-lite and prefers-reduced-motion.
 */
export const BorderBeam: React.FC<BorderBeamProps> = ({
  className,
  duration = 10,
  delay = 0,
  colorFrom = 'var(--brand-blue)',
  colorTo = 'rgba(255, 255, 255, 0.72)',
  borderWidth = 1.5,
  reverse = false,
}) => {
  return (
    <div
      style={{ '--border-beam-width': `${borderWidth}px` } as React.CSSProperties}
      className={cn(
        'frost-border-beam pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] border-[length:var(--border-beam-width)] border-transparent',
        '[mask-clip:padding-box,border-box] [mask-composite:intersect] [mask-image:linear-gradient(transparent,transparent),linear-gradient(#000,#000)]',
        className
      )}
    >
      <div
        className="frost-border-beam-spinner absolute left-1/2 top-1/2 aspect-square w-[160%] -translate-x-1/2 -translate-y-1/2"
        style={{
          background: `conic-gradient(from 0deg, transparent 0deg 285deg, ${colorFrom} 325deg, ${colorTo} 348deg, transparent 360deg)`,
          animationDuration: `${duration}s`,
          animationDelay: `${-delay}s`,
          animationDirection: reverse ? 'reverse' : 'normal',
        }}
      />
    </div>
  );
};
