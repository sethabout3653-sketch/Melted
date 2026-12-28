import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface TooltipSliderProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  formatValue?: (value: number) => string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Origin UI TooltipSlider — range input with floating live value bubble while dragging or hovering.
 */
export const TooltipSlider: React.FC<TooltipSliderProps> = ({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  formatValue = (v) => String(v),
  ariaLabel = 'Slider',
  disabled = false,
  className,
}) => {
  const [active, setActive] = useState(false);
  const pct = max === min ? 0 : Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  return (
    <div
      className={cn('relative flex h-8 w-full items-center select-none', className)}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
    >
      <div className="relative h-1.5 w-full rounded-full bg-black/10 dark:bg-white/15">
        <div
          className="h-full origin-left rounded-full bg-[var(--brand-blue,#3b82f6)]"
          style={{ width: `${pct}%` }}
        />
        <div
          className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${pct}%` }}
        >
          <AnimatePresence>
            {active && (
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 2, scale: 0.92 }}
                transition={{ duration: 0.14 }}
                className="mb-5 -translate-x-0 rounded-md bg-neutral-900 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white shadow-md dark:bg-white dark:text-neutral-950"
              >
                {formatValue(value)}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="h-4 w-4 rounded-full border border-black/15 bg-white shadow-sm ring-2 ring-transparent transition-shadow dark:border-white/20" />
        </div>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
        onPointerDown={() => setActive(true)}
        onPointerUp={() => setActive(false)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
    </div>
  );
};

TooltipSlider.displayName = 'TooltipSlider';
