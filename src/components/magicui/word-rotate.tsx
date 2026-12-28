import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface WordRotateProps {
  words: string[];
  duration?: number;
  className?: string;
}

/**
 * Magic UI WordRotate — calm vertical spring word switcher for titles and status lines.
 */
export const WordRotate: React.FC<WordRotateProps> = ({
  words,
  duration = 2800,
  className,
}) => {
  const prefersReduced = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (words.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % words.length);
    }, duration);
    return () => window.clearInterval(id);
  }, [words, duration]);

  const current = words[index % Math.max(1, words.length)] ?? '';

  return (
    <span className={cn('relative inline-flex overflow-hidden align-baseline', className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={current}
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -12 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block will-change-transform"
        >
          {current}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

WordRotate.displayName = 'WordRotate';
