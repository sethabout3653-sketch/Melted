import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface SlidingNumberProps {
  number: number;
  padStart?: number;
  className?: string;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const SlidingDigit: React.FC<{ digit: number }> = ({ digit }) => {
  return (
    <span className="relative inline-flex h-[1em] w-[0.62em] overflow-hidden align-baseline">
      <motion.span
        animate={{ y: `${-digit * 10}%` }}
        transition={{ type: 'spring', stiffness: 280, damping: 28, mass: 0.7 }}
        className="flex flex-col will-change-transform"
      >
        {DIGITS.map((d) => (
          <span key={d} className="inline-flex h-[1em] items-center justify-center leading-none">
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
};

/**
 * Animate UI SlidingNumber — smooth spring-driven digit reel counter.
 */
export const SlidingNumber: React.FC<SlidingNumberProps> = ({
  number,
  padStart = 0,
  className,
}) => {
  const safe = Math.max(0, Math.round(Number.isFinite(number) ? number : 0));
  const text = padStart > 0 ? String(safe).padStart(padStart, '0') : String(safe);

  return (
    <span
      className={cn('inline-flex items-center tabular-nums leading-none', className)}
      aria-label={text}
    >
      {text.split('').map((ch, i) => (
        <SlidingDigit key={`${text.length - i}`} digit={Number(ch)} />
      ))}
    </span>
  );
};

SlidingNumber.displayName = 'SlidingNumber';
