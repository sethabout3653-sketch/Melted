import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface LiquidButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  fillClassName?: string;
}

/**
 * Animate UI LiquidButton — rising smooth fill wave on hover
 * with tactile press spring, compositor-only (transform: translateY / scale).
 */
export const LiquidButton: React.FC<LiquidButtonProps> = ({
  children,
  className,
  fillClassName = 'bg-[var(--brand-blue)]',
  disabled,
  ...props
}) => {
  return (
    <motion.button
      whileTap={disabled ? undefined : { scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
      disabled={disabled}
      className={cn(
        'group/liquid relative inline-flex items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.12] px-4 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-100 transition-colors hover:text-white hover:border-transparent cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        className
      )}
      {...(props as any)}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-[-10%] bottom-0 h-[145%] translate-y-[102%] rounded-[45%] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/liquid:translate-y-[8%] group-hover/liquid:rounded-none',
          fillClassName
        )}
      />
      <span className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap">
        {children}
      </span>
    </motion.button>
  );
};

LiquidButton.displayName = 'LiquidButton';
