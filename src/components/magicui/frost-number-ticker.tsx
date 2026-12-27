import React, { useEffect, useRef } from 'react';
import { useMotionValue, useSpring, useTransform } from 'motion/react';
import { cn } from '../../lib/utils';

interface FrostNumberTickerProps {
  value: number;
  className?: string;
  decimalPlaces?: number;
  prefix?: string;
  suffix?: string;
}

/**
 * Magic UI × Frosted NumberTicker — counts up with a weighted glass-spring feel.
 *
 * Motion design: the spring is tuned heavier (more mass, lower stiffness) so numbers
 * land like ice settling rather than zipping — the digits glide, overshoot a hair,
 * and settle. Written straight to the DOM text node, zero React re-renders per frame.
 */
export const FrostNumberTicker: React.FC<FrostNumberTickerProps> = ({
  value,
  className,
  decimalPlaces = 0,
  prefix = '',
  suffix = '',
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const motionValue = useMotionValue(value);
  const springValue = useSpring(motionValue, {
    damping: 30,
    stiffness: 160,
    mass: 1.1,
  });

  useEffect(() => {
    motionValue.set(value);
  }, [motionValue, value]);

  useEffect(() => {
    return springValue.on('change', (latest) => {
      if (ref.current) {
        ref.current.textContent = `${prefix}${Intl.NumberFormat('en-US', {
          minimumFractionDigits: decimalPlaces,
          maximumFractionDigits: decimalPlaces,
        }).format(Number(latest.toFixed(decimalPlaces)))}${suffix}`;
      }
    });
  }, [springValue, decimalPlaces, prefix, suffix]);

  return (
    <span ref={ref} className={cn('inline-block tabular-nums tracking-tight', className)}>
      {prefix}
      {Intl.NumberFormat('en-US', {
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces,
      }).format(value)}
      {suffix}
    </span>
  );
};

FrostNumberTicker.displayName = 'FrostNumberTicker';
