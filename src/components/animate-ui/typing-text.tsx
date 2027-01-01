import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface TypingTextProps {
  text: string;
  speedMs?: number;
  className?: string;
  showCursor?: boolean;
}

/**
 * Animate UI — TypingText
 * Crisp character-by-character typing reveal with subtle blinking cursor.
 */
export const TypingText: React.FC<TypingTextProps> = ({
  text,
  speedMs = 28,
  className,
  showCursor = true,
}) => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    setCount(0);
    if (!text) return;
    let i = 0;
    const timer = window.setInterval(() => {
      i += 1;
      setCount(i);
      if (i >= text.length) {
        window.clearInterval(timer);
      }
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [text, speedMs]);

  return (
    <span className={cn('inline-flex items-baseline', className)}>
      <span>{text.slice(0, count)}</span>
      {showCursor && (
        <motion.span
          aria-hidden="true"
          className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[0.12em] rounded-full bg-current"
          animate={{ opacity: [1, 0, 1] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
    </span>
  );
};
