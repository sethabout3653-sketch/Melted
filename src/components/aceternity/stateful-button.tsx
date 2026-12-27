import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ButtonActionState = 'idle' | 'loading' | 'success';

interface StatefulButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  state?: ButtonActionState;
  loadingLabel?: string;
  successLabel?: string;
  children: React.ReactNode;
}

/**
 * 60 FPS Aceternity Stateful Button.
 * Smooth spring transition between idle, loading spinner, and success checkmark states.
 */
export const StatefulButton: React.FC<StatefulButtonProps> = ({
  state = 'idle',
  loadingLabel,
  successLabel,
  className,
  children,
  disabled,
  ...rest
}) => {
  const isBusy = state === 'loading';
  const isDone = state === 'success';

  return (
    <motion.button
      type={rest.type || 'button'}
      disabled={disabled || isBusy}
      whileTap={{ scale: 0.96 }}
      layout
      transition={{ type: 'spring', stiffness: 480, damping: 32, mass: 0.5 }}
      className={cn(
        'relative inline-flex items-center justify-center gap-1.5 overflow-hidden cursor-pointer transition-colors',
        isDone && '!bg-emerald-500 !text-white !border-emerald-500',
        className
      )}
      {...(rest as any)}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isBusy ? (
          <motion.span
            key="loading"
            initial={{ opacity: 0, y: 6, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.92 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            {loadingLabel && <span>{loadingLabel}</span>}
          </motion.span>
        ) : isDone ? (
          <motion.span
            key="success"
            initial={{ opacity: 0, y: 6, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 520, damping: 28 }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
            {successLabel && <span>{successLabel}</span>}
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {children}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};
