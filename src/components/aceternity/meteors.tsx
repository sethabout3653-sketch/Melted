import React, { useMemo } from 'react';
import { cn } from '../../lib/utils';

export interface MeteorsProps {
  number?: number;
  className?: string;
}

/**
 * Aceternity UI — Meteors
 * Diagonal animated meteor beams for dark atmospheric hero banners and cards.
 */
export const Meteors: React.FC<MeteorsProps> = ({ number = 14, className }) => {
  const meteors = useMemo(
    () =>
      Array.from({ length: number }, (_, idx) => {
        const seed = (idx * 73 + 19) % 100;
        const duration = 2.6 + ((idx * 37) % 45) / 10;
        const delay = ((idx * 53) % 50) / 10;
        return {
          id: idx,
          left: `${Math.round((seed / 100) * 100)}%`,
          delay: `${delay.toFixed(2)}s`,
          duration: `${duration.toFixed(2)}s`,
        };
      }),
    [number]
  );

  return (
    <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden="true">
      {meteors.map((m) => (
        <span
          key={m.id}
          className="absolute top-0 h-[1.5px] w-[72px] rounded-full opacity-0 motion-safe:animate-[aceternityMeteor_4s_linear_infinite]"
          style={{
            left: m.left,
            background: 'linear-gradient(90deg, var(--brand-accent-tint, #e0f2fe), color-mix(in srgb, var(--brand-blue) 55%, transparent), transparent)',
            boxShadow: '0 0 8px var(--brand-blue-glow, rgba(125,211,252,0.45))',
            animationDelay: m.delay,
            animationDuration: m.duration,
            transform: 'rotate(215deg)',
          }}
        />
      ))}
    </div>
  );
};
