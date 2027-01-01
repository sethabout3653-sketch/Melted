import React, { useMemo } from 'react';
import { cn } from '../../lib/utils';

export interface MeteorsProps {
  number?: number;
  className?: string;
  /** Meteor trail color (CSS color). */
  color?: string;
  /** Minimum animation duration in seconds; each meteor is randomized around it. */
  duration?: number;
}

/**
 * Aceternity Meteors — diagonal shooting-star streaks for empty states & headers.
 */
export const Meteors: React.FC<MeteorsProps> = ({
  number = 14,
  className,
  color = 'var(--brand-blue, #0a84ff)',
  duration = 5,
}) => {
  const meteors = useMemo(
    () =>
      Array.from({ length: Math.max(3, Math.min(number, 40)) }, (_, i) => ({
        id: i,
        left: Math.round(Math.random() * 100),
        top: Math.round(Math.random() * 20),
        delay: +(Math.random() * duration).toFixed(2),
        length: 60 + Math.floor(Math.random() * 160),
        time: +(duration * (0.65 + Math.random() * 0.7)).toFixed(2),
        size: Math.random() > 0.7 ? 2 : 1,
      })),
    [number, duration]
  );

  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
    >
      {meteors.map((m) => (
        <span
          key={m.id}
          className="ac-meteor absolute rotate-[215deg]"
          style={{
            top: `${m.top}%`,
            left: `${m.left}%`,
            width: `${m.length}px`,
            height: `${m.size}px`,
            backgroundColor: color,
            animationDelay: `${m.delay}s`,
            animationDuration: `${m.time}s`,
            ['--meteor-tail' as any]: color,
          }}
        >
          <span
            className="absolute top-1/2 -left-[1px] h-[1px] w-12 -translate-y-1/2"
            style={{
              background: `linear-gradient(to left, ${color}, transparent)`,
            }}
          />
        </span>
      ))}
    </div>
  );
};

export default Meteors;
