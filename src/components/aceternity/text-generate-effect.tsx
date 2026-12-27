import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

interface TextGenerateEffectProps {
  words: string;
  className?: string;
  duration?: number;
  stagger?: number;
}

/**
 * Smooth 60 FPS staggered word-rise reveal using pure GPU transform + opacity (zero blur filter).
 */
export const TextGenerateEffect: React.FC<TextGenerateEffectProps> = ({
  words,
  className,
  duration = 0.28,
  stagger = 0.035,
}) => {
  const tokens = words.split(/\s+/).filter(Boolean);
  return (
    <span className={cn('inline', className)}>
      {tokens.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration,
            delay: Math.min(idx * stagger, 0.35),
            ease: [0.22, 1, 0.36, 1],
          }}
          className="inline-block mr-[0.26em] last:mr-0 will-change-transform"
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
};
