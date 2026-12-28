import React, { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface CountingNumberProps {
  value: number;
  from?: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

/**
 * Animate UI CountingNumber — smooth eased numeric interpolation with tabular numerals.
 */
export const CountingNumber: React.FC<CountingNumberProps> = ({
  value,
  from = 0,
  duration = 0.9,
  decimals = 0,
  prefix = '',
  suffix = '',
  className,
}) => {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(prefersReduced ? value : from);

  useEffect(() => {
    if (prefersReduced) {
      setDisplay(value);
      return;
    }
    const controls = animate(display, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration, prefersReduced]);

  const formatted = display.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={cn('tabular-nums', className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

CountingNumber.displayName = 'CountingNumber';
