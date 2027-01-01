import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface SmoothSectionProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  /** Lift distance in px on entrance. Defaults to 8. */
  offsetY?: number;
}

/**
 * Animate UI SmoothSection — compositor-only fade-rise wrapper for sleek,
 * consistent section entrances across every app tab.
 */
export const SmoothSection: React.FC<SmoothSectionProps> = ({
  children,
  className,
  delay = 0,
  offsetY = 8,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: offsetY }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.28,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={cn('will-change-[transform,opacity]', className)}
    >
      {children}
    </motion.div>
  );
};

SmoothSection.displayName = 'SmoothSection';
