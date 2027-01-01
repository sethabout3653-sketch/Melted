import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface AnimateTooltipItemProps {
  label: string;
  shortcut?: string;
  side?: 'top' | 'bottom';
  className?: string;
  children: React.ReactNode;
}

/**
 * Animate UI-style Tooltip (calibrated spring stiffness: 400, damping: 31
 * from animate-ui.com/docs/primitives/animate-ui/tooltip).
 */
export const AnimateTooltip: React.FC<AnimateTooltipItemProps> = ({
  label,
  shortcut,
  side = 'top',
  className,
  children,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <span
      className={cn('relative inline-flex items-center justify-center', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      <AnimatePresence>
        {open && (
          <motion.span
            role="tooltip"
            initial={{ opacity: 0, scale: 0.72, y: side === 'top' ? 6 : -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.72, y: side === 'top' ? 4 : -4 }}
            transition={{ type: 'spring', stiffness: 400, damping: 31 }}
            style={{
              transformOrigin: side === 'top' ? 'bottom center' : 'top center',
            }}
            className={cn(
              'pointer-events-none absolute left-1/2 -translate-x-1/2 z-[600] px-2.5 py-1 rounded-md bg-[var(--foreground)] text-[var(--background)] text-[11px] font-medium whitespace-nowrap shadow-lg flex items-center gap-1.5',
              side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
            )}
          >
            <span>{label}</span>
            {shortcut && (
              <kbd className="px-1 py-0.5 rounded bg-[var(--background)]/15 text-[9.5px] font-mono">
                {shortcut}
              </kbd>
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};

AnimateTooltip.displayName = 'AnimateTooltip';
