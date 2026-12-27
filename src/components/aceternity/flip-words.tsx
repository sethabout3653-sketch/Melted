import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface FlipWordsProps {
  words: string[];
  duration?: number;
  className?: string;
}

/**
 * Aceternity Flip Words: crisp, non-jarring kinetic word switcher.
 */
export const FlipWords: React.FC<FlipWordsProps> = ({
  words,
  duration = 3200,
  className,
}) => {
  const [index, setIndex] = useState(0);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (words.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % words.length);
    }, duration);
    return () => window.clearInterval(id);
  }, [words.length, duration]);

  const currentWord = words[index % Math.max(1, words.length)] || '';

  return (
    <span className={cn('inline-block relative align-baseline', className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={currentWord}
          initial={
            prefersReduced
              ? { opacity: 0 }
              : { opacity: 0, y: 8, filter: 'blur(4px)' }
          }
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={
            prefersReduced
              ? { opacity: 0 }
              : { opacity: 0, y: -8, filter: 'blur(4px)' }
          }
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block"
        >
          {currentWord}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};
