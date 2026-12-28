import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface NumberStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  unit?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Origin UI NumberStepper — tactile accessible numeric stepper with tabular numerals.
 */
export const NumberStepper: React.FC<NumberStepperProps> = ({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label = 'Adjust value',
  unit,
  disabled = false,
  className,
}) => {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const atMin = value <= min || disabled;
  const atMax = value >= max || disabled;

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex items-center rounded-xl border border-black/[0.1] bg-white dark:border-white/[0.12] dark:bg-zinc-900 overflow-hidden',
        disabled && 'opacity-50',
        className
      )}
    >
      <button
        type="button"
        disabled={atMin}
        onClick={() => onChange(clamp(Number((value - step).toFixed(4))))}
        aria-label="Decrease"
        className="flex h-9 w-9 items-center justify-center text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 disabled:opacity-35 disabled:cursor-not-allowed dark:text-neutral-300 dark:hover:bg-zinc-800 dark:hover:text-white cursor-pointer"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <div className="flex h-9 min-w-[56px] items-center justify-center border-x border-black/[0.08] px-3 text-sm font-medium tabular-nums text-neutral-900 dark:border-white/[0.08] dark:text-neutral-100">
        <span>{value}</span>
        {unit && <span className="ml-0.5 text-xs text-neutral-500 dark:text-neutral-400">{unit}</span>}
      </div>
      <button
        type="button"
        disabled={atMax}
        onClick={() => onChange(clamp(Number((value + step).toFixed(4))))}
        aria-label="Increase"
        className="flex h-9 w-9 items-center justify-center text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 disabled:opacity-35 disabled:cursor-not-allowed dark:text-neutral-300 dark:hover:bg-zinc-800 dark:hover:text-white cursor-pointer"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

NumberStepper.displayName = 'NumberStepper';
