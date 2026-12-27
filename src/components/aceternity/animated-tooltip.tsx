import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';

/**
 * Aceternity AnimatedTooltip: spring-physics floating label for OS controls and icons.
 */
export const AnimatedTooltip: React.FC<{
  label: string;
  shortcut?: string;
  placement?: 'top' | 'bottom';
  className?: string;
  children: React.ReactNode;
}> = ({ label, shortcut, placement = 'top', className, children }) => {
  const [open, setOpen] = useState(false);

  return (
    <div
      className={cn('relative inline-flex items-center justify-center', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: placement === 'top' ? 6 : -6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: placement === 'top' ? 4 : -4, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 420, damping: 26, mass: 0.5 }}
            className={cn(
              'pointer-events-none absolute left-1/2 -translate-x-1/2 z-[600] px-2.5 py-1 rounded-lg border border-black/10 dark:border-white/12 bg-white/95 dark:bg-[#1e2028]/95 text-zinc-900 dark:text-zinc-100 text-[11px] font-medium whitespace-nowrap shadow-xl flex items-center gap-1.5',
              placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
            )}
          >
            <span>{label}</span>
            {shortcut && (
              <kbd className="px-1 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.1] text-[9.5px] font-mono text-zinc-500 dark:text-zinc-400">
                {shortcut}
              </kbd>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
