import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

interface BlurFadeProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  delay?: number;
  yOffset?: number;
  /** Ignored intentionally to preserve locked 60fps (no blur filter animation). */
  blur?: string;
}

/**
 * Crisp 60 FPS entrance animation using pure GPU transform + opacity (zero blur filter overhead).
 */
export const BlurFade: React.FC<BlurFadeProps> = ({
  children,
  className,
  duration = 0.28,
  delay = 0,
  yOffset = 10,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration,
        delay: Math.min(delay, 0.25),
        ease: [0.22, 1, 0.36, 1],
      }}
      className={cn('will-change-transform', className)}
    >
      {children}
    </motion.div>
  );
};
