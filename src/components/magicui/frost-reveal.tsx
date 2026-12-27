import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { frostSpring } from '../../utils/animations';
import { cn } from '../../lib/utils';

interface FrostRevealProps {
  children: React.ReactNode;
  className?: string;
  /** Entrance delay in seconds. */
  delay?: number;
  /** Distance traveled on the way in (px). */
  distance?: number;
  /** Render element type. */
  as?: 'div' | 'section' | 'article' | 'li';
}

/**
 * Magic UI × FrostReveal — content materializes like frost forming on glass.
 *
 * Motion design: a soft rise with a whisper of scale overshoot (frostSpring) — the
 * element "settles" into place rather than snapping. GPU transform/opacity only,
 * and it fully respects prefers-reduced-motion.
 */
export const FrostReveal: React.FC<FrostRevealProps> = ({
  children,
  className,
  delay = 0,
  distance = 14,
  as: Tag = 'div',
}) => {
  const reduced = useReducedMotion();
  const MotionTag = motion[Tag];

  if (reduced) {
    return <Tag className={className}>{children}</Tag>;
  }

  return (
    <MotionTag
      initial={{ opacity: 0, y: distance, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ ...frostSpring, delay: Math.min(delay, 0.4) }}
      className={cn('will-change-transform', className)}
    >
      {children}
    </MotionTag>
  );
};

FrostReveal.displayName = 'FrostReveal';
