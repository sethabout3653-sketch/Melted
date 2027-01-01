import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface MorphingTextProps {
  texts: string[];
  intervalMs?: number;
  className?: string;
}

/**
 * Animate UI — MorphingText
 * Smooth blur-and-scale morph transition cycling through phrases.
 */
export const MorphingText: React.FC<MorphingTextProps> = ({
  texts,
  intervalMs = 3200,
  className,
}) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (texts.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % texts.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [texts.length, intervalMs]);

  const current = texts[index % Math.max(1, texts.length)] || '';

  return (
    <span className={cn('relative inline-flex items-center overflow-hidden align-bottom', className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={`${index}-${current}`}
          initial={{ opacity: 0, filter: 'blur(6px)', y: 6 }}
          animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
          exit={{ opacity: 0, filter: 'blur(6px)', y: -6 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block"
        >
          {current}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};
