import React from 'react';
import { motion } from 'motion/react';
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
 * Ultra-lightweight 60 FPS hairline light beam running along the top edge via GPU transform only.
 * Replaces massive rotating conic-gradients with ~0.1% GPU cost.
 */
export const BorderBeam: React.FC<BorderBeamProps> = ({
  className,
  size = 140,
  duration = 9,
  delay = 0,
  colorFrom = 'var(--brand-blue)',
  colorTo = 'rgba(255, 255, 255, 0.85)',
  borderWidth = 1.5,
  reverse = false,
}) => (
  <div
    aria-hidden="true"
    className={cn(
      'pointer-events-none absolute inset-x-0 top-0 overflow-hidden rounded-t-[inherit] z-20',
      className
    )}
    style={{ height: Math.max(1, borderWidth) }}
  >
    <motion.div
      initial={{ x: reverse ? '110%' : '-110%' }}
      animate={{ x: reverse ? '-110%' : '110%' }}
      transition={{
        duration: Math.max(4, duration),
        delay,
        ease: 'linear',
        repeat: Infinity,
        repeatDelay: 2.2,
      }}
      className="h-full w-full will-change-transform"
    >
      <div
        className="h-full rounded-full"
        style={{
          width: Math.min(size * 1.4, 260),
          background: `linear-gradient(90deg, transparent, ${colorFrom}, ${colorTo}, transparent)`,
        }}
      />
    </motion.div>
  </div>
);
