import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface BubbleBackgroundProps {
  className?: string;
  colors?: [string, string, string];
  children?: React.ReactNode;
}

/**
 * Animate UI — BubbleBackground
 * Soft GPU-composited drifting ambient color bubbles behind glass surfaces.
 */
export const BubbleBackground: React.FC<BubbleBackgroundProps> = ({
  className,
  colors = [
    'color-mix(in srgb, var(--brand-blue) 24%, transparent)',
    'color-mix(in srgb, var(--brand-accent-tint) 18%, transparent)',
    'color-mix(in srgb, var(--brand-blue-hover) 16%, transparent)',
  ],
  children,
}) => {
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <motion.div
          className="absolute -top-24 -left-24 h-72 w-72 rounded-full blur-3xl will-change-transform"
          style={{ background: colors[0] }}
          animate={{ x: [0, 42, -16, 0], y: [0, 26, 40, 0], scale: [1, 1.12, 0.96, 1] }}
          transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute -bottom-24 right-0 h-80 w-80 rounded-full blur-3xl will-change-transform"
          style={{ background: colors[1] }}
          animate={{ x: [0, -38, 18, 0], y: [0, -28, 14, 0], scale: [1, 1.08, 0.94, 1] }}
          transition={{ duration: 19, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute top-1/3 left-1/3 h-64 w-64 rounded-full blur-3xl will-change-transform"
          style={{ background: colors[2] }}
          animate={{ x: [0, 28, -28, 0], y: [0, -24, 24, 0], scale: [1, 1.05, 0.95, 1] }}
          transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>
      {children}
    </div>
  );
};
