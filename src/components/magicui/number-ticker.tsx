import React, { useEffect, useRef } from 'react';
import { useMotionValue, useSpring } from 'motion/react';
import { cn } from '../../lib/utils';

interface NumberTickerProps {
  value: number;
  className?: string;
  decimalPlaces?: number;
}

/**
 * Magic UI-style animated spring counter using tabular numerals.
 */
export const NumberTicker: React.FC<NumberTickerProps> = ({
  value,
  className,
  decimalPlaces = 0,
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const motionValue = useMotionValue(value);
  const springValue = useSpring(motionValue, {
    damping: 42,
    stiffness: 180,
    mass: 0.7,
  });

  useEffect(() => {
    motionValue.set(value);
  }, [motionValue, value]);

  useEffect(() => {
    return springValue.on('change', (latest) => {
      if (ref.current) {
        ref.current.textContent = Intl.NumberFormat('en-US', {
          minimumFractionDigits: decimalPlaces,
          maximumFractionDigits: decimalPlaces,
        }).format(Number(latest.toFixed(decimalPlaces)));
      }
    });
  }, [springValue, decimalPlaces]);

  return (
    <span ref={ref} className={cn('inline-block tabular-nums tracking-tight', className)}>
      {Intl.NumberFormat('en-US', {
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces,
      }).format(value)}
    </span>
  );
};
