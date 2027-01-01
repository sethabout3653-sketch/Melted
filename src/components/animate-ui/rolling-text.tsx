import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface RollingTextProps {
  text: string;
  className?: string;
  stagger?: number;
}

/**
 * Animate UI — RollingText
 * Flip-board style character roll animation on mount/hover.
 */
export const RollingText: React.FC<RollingTextProps> = ({
  text,
  className,
  stagger = 0.024,
}) => {
  const chars = Array.from(text);

  return (
    <span className={cn('inline-flex flex-wrap items-baseline', className)} aria-label={text}>
      {chars.map((char, idx) => (
        <span key={`${idx}-${char}`} className="relative inline-block overflow-hidden" aria-hidden="true">
          <motion.span
            className="inline-block will-change-transform"
            initial={{ y: '100%', opacity: 0, rotateX: -75 }}
            animate={{ y: '0%', opacity: 1, rotateX: 0 }}
            transition={{
              duration: 0.38,
              delay: idx * stagger,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            {char === ' ' ? '\u00A0' : char}
          </motion.span>
        </span>
      ))}
    </span>
  );
};
