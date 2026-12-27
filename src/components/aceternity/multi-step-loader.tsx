import React from 'react';
import { motion } from 'motion/react';
import { Check, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface MultiStepLoaderStep {
  text: string;
}

export interface MultiStepLoaderProps {
  steps: MultiStepLoaderStep[];
  currentStep: number;
  className?: string;
}

/**
 * Aceternity Multi-Step Loader: clear vertical checklist showing completed and active steps.
 */
export const MultiStepLoader: React.FC<MultiStepLoaderProps> = ({
  steps,
  currentStep,
  className,
}) => {
  return (
    <div className={cn('space-y-2.5', className)}>
      {steps.map((step, idx) => {
        const done = idx < currentStep;
        const active = idx === currentStep;
        return (
          <motion.div
            key={`${step.text}-${idx}`}
            initial={{ opacity: 0.5, y: 4 }}
            animate={{
              opacity: idx <= currentStep ? 1 : 0.45,
              y: 0,
            }}
            transition={{ duration: 0.18 }}
            className="flex items-center gap-2.5 text-xs"
          >
            <span
              className={cn(
                'w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors',
                done
                  ? 'bg-emerald-500 text-white'
                  : active
                    ? 'bg-[var(--brand-blue)] text-white'
                    : 'border border-black/[0.14] dark:border-white/[0.15] text-zinc-400'
              )}
            >
              {done ? (
                <Check className="w-3 h-3 stroke-[2.5]" />
              ) : active ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <span className="text-[10px] tabular-nums">{idx + 1}</span>
              )}
            </span>
            <span
              className={cn(
                'truncate',
                done
                  ? 'text-zinc-500 dark:text-zinc-400'
                  : active
                    ? 'font-semibold text-zinc-900 dark:text-white'
                    : 'text-zinc-400 dark:text-zinc-500'
              )}
            >
              {step.text}
            </span>
          </motion.div>
        );
      })}
    </div>
  );
};
