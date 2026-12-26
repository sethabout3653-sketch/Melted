import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';
import { glacialEase } from '../../utils/animations';

interface BlurFadeProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  delay?: number;
  yOffset?: number;
  blur?: string;
}

/**
 * Magic UI / Animate UI inspired smooth blur-to-crisp entrance reveal.
 * Only animates transform, opacity, and filter for smooth 60fps settling.
 */
export const BlurFade: React.FC<BlurFadeProps> = ({
  children,
  className,
  duration = 0.36,
  delay = 0,
  yOffset = 10,
  blur = '6px',
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset, filter: `blur(${blur})` }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, y: -yOffset * 0.5, filter: `blur(${blur})` }}
      transition={{ duration, delay, ease: glacialEase }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
};
