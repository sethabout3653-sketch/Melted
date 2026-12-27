import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

interface AnimatedListProps {
  items: React.ReactNode[];
  className?: string;
  staggerDelay?: number;
  initialDelay?: number;
  duration?: number;
  direction?: 'up' | 'down' | 'left' | 'right';
  distance?: number;
}

/**
 * Animated list with staggered item appearance.
 */
export const AnimatedList: React.FC<AnimatedListProps> = ({
  items,
  className,
  staggerDelay = 0.1,
  initialDelay = 0,
  duration = 0.5,
  direction = 'up',
  distance = 20,
}) => {
  const getInitialPosition = (index: number) => {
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

  return (
    <div className={cn('space-y-4', className)}>
      {items.map((item, index) => (
        <motion.div
          key={index}
          initial={getInitialPosition(index)}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{
            duration,
            delay: initialDelay + index * staggerDelay,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="will-change-transform"
        >
          {item}
        </motion.div>
      ))}
    </div>
  );
};