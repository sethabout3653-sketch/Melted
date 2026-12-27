import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

interface BlurFadeProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  delay?: number;
  direction?: 'up' | 'down' | 'left' | 'right';
  distance?: number;
  inView?: boolean;
}

/**
 * Blur and fade animation effect for elements.
 */
export const BlurFade: React.FC<BlurFadeProps> = ({
  children,
  className,
  duration = 0.8,
  delay = 0,
  direction = 'up',
  distance = 20,
  inView = true,
}) => {
  const getInitialPosition = () => {
    switch (direction) {
      case 'up':
        return { y: distance, opacity: 0 };
      case 'down':
        return { y: -distance, opacity: 0 };
      case 'left':
        return { x: distance, opacity: 0 };
      case 'right':
        return { x: -distance, opacity: 0 };
      default:
        return { y: distance, opacity: 0 };
    }
  };

  const animate = inView
    ? { opacity: 1, x: 0, y: 0 }
    : getInitialPosition();

  return (
    <motion.div
      className={cn('will-change-transform', className)}
      initial={getInitialPosition()}
      animate={animate}
      transition={{
        duration,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  );
};