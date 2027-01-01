import React, { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface ContainerTextFlipProps {
  /** Words to cycle through with smooth container width animation. */
  words: string[];
  /** Milliseconds between transitions. Defaults to 2800. */
  interval?: number;
  /** Transition duration in milliseconds. Defaults to 620. */
  animationDuration?: number;
  className?: string;
  textClassName?: string;
}

/**
 * Aceternity UI ContainerTextFlip (inspired by ui.aceternity.com/components/container-text-flip).
 * Flips smoothly between phrases while animating the pill width on a soft curve.
 */
export const ContainerTextFlip: React.FC<ContainerTextFlipProps> = ({
  words,
  interval = 2800,
  animationDuration = 620,
  className,
  textClassName,
}) => {
  const id = useId();
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [width, setWidth] = useState<number | 'auto'>('auto');
  const textRef = useRef<HTMLDivElement | null>(null);

  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  const safeWords = words.length ? words : [''];
  const currentWord = safeWords[currentWordIndex % safeWords.length];

  useEffect(() => {
    if (textRef.current) {
      setWidth(textRef.current.scrollWidth + 20);
    }
  }, [currentWordIndex, currentWord]);

  useEffect(() => {
    if (safeWords.length <= 1 || isPerfLite) return;
    const timer = window.setInterval(() => {
      setCurrentWordIndex((prev) => (prev + 1) % safeWords.length);
    }, interval);
    return () => window.clearInterval(timer);
  }, [safeWords.length, interval, isPerfLite]);

  return (
    <motion.span
      layout
      layoutId={`words-here-${id}`}
      animate={{ width }}
      transition={{ duration: animationDuration / 1000, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'relative inline-flex items-center justify-center rounded-lg px-2.5 py-0.5 text-center font-medium border border-[var(--border)] bg-[var(--secondary)]/80 text-[var(--foreground)] overflow-hidden align-middle',
        className
      )}
    >
      <motion.span
        ref={textRef}
        key={currentWord}
        initial={isPerfLite ? undefined : { opacity: 0, y: 6, filter: 'blur(3px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ duration: animationDuration / 1500, ease: [0.22, 1, 0.36, 1] }}
        className={cn('inline-block whitespace-nowrap', textClassName)}
      >
        {currentWord}
      </motion.span>
    </motion.span>
  );
};

ContainerTextFlip.displayName = 'ContainerTextFlip';
