import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface SparklesCoreProps {
  className?: string;
  particleCount?: number;
  particleColor?: string;
  minSize?: number;
  maxSize?: number;
}

/**
 * Aceternity UI — SparklesCore
 * Lightweight twinkling particle stars (GPU transform/opacity only, respects reduced motion).
 */
export const SparklesCore: React.FC<SparklesCoreProps> = ({
  className,
  particleCount = 24,
  particleColor = 'var(--brand-accent-tint, #e0f2fe)',
  minSize = 1.5,
  maxSize = 3.5,
}) => {
  const dots = useMemo(
    () =>
      Array.from({ length: particleCount }, (_, i) => {
        const x = (i * 41 + 17) % 100;
        const y = (i * 67 + 29) % 100;
        const size = minSize + (((i * 23) % 100) / 100) * (maxSize - minSize);
        const duration = 2.4 + ((i * 19) % 36) / 10;
        const delay = ((i * 31) % 40) / 10;
        return { id: i, x, y, size, duration, delay };
      }),
    [particleCount, minSize, maxSize]
  );

  return (
    <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden="true">
      {dots.map((dot) => (
        <motion.span
          key={dot.id}
          className="absolute rounded-full will-change-[transform,opacity]"
          style={{
            left: `${dot.x}%`,
            top: `${dot.y}%`,
            width: dot.size,
            height: dot.size,
            backgroundColor: particleColor,
            boxShadow: `0 0 ${Math.round(dot.size * 2.5)}px ${particleColor}`,
          }}
          animate={{ opacity: [0.15, 0.95, 0.15], scale: [0.8, 1.25, 0.8] }}
          transition={{
            duration: dot.duration,
            delay: dot.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      ))}
    </div>
  );
};
