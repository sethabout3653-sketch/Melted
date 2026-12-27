import * as React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
  ({ className, type, ...props }, ref) => {
    return (
      <motion.input
        ref={ref}
        type={type}
        whileHover={{ scale: 1.004 }}
        whileFocus={{ scale: 1.01 }}
        transition={{ type: 'spring', stiffness: 480, damping: 30, mass: 0.4 }}
        className={cn(
          'flex h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] transition-[background-color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:border-[var(--brand-blue)] focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/20 disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        {...(props as any)}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };
