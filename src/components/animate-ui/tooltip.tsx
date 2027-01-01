import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface TooltipProps {
  content: React.ReactNode;
  shortcut?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
  bubbleClassName?: string;
  children: React.ReactNode;
}

const SIDE_POSITION: Record<NonNullable<TooltipProps['side']>, string> = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

const SIDE_MOTION: Record<NonNullable<TooltipProps['side']>, { initial: { x?: number; y?: number }; exit: { x?: number; y?: number } }> = {
  top: { initial: { y: 5 }, exit: { y: 3 } },
  bottom: { initial: { y: -5 }, exit: { y: -3 } },
  left: { initial: { x: 5 }, exit: { x: 3 } },
  right: { initial: { x: -5 }, exit: { x: -3 } },
};

/**
 * Animate UI Tooltip — spring-physics tooltip with 4-side placement and optional
 * keyboard shortcut hint.
 */
export const Tooltip: React.FC<TooltipProps> = ({
  content,
  shortcut,
  side = 'top',
  className,
  bubbleClassName,
  children,
}) => {
  const [open, setOpen] = useState(false);
  const motionProps = SIDE_MOTION[side];

  return (
    <span
      className={cn('relative inline-flex items-center justify-center', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      {children}
      <AnimatePresence>
        {open && (
          <motion.span
            role="tooltip"
            initial={{ opacity: 0, scale: 0.92, ...motionProps.initial }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, ...motionProps.exit }}
            transition={{ type: 'spring', stiffness: 460, damping: 28, mass: 0.45 }}
            className={cn(
              'pointer-events-none absolute z-[700] flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-black/10 dark:border-white/12 bg-white/95 dark:bg-[#1e2028]/95 px-2.5 py-1.5 text-[11px] font-medium text-zinc-900 dark:text-zinc-100 shadow-xl backdrop-blur-md',
              SIDE_POSITION[side],
              bubbleClassName
            )}
          >
            <span>{content}</span>
            {shortcut && (
              <kbd className="rounded bg-black/[0.06] dark:bg-white/[0.1] px-1 py-0.5 font-mono text-[9.5px] text-zinc-500 dark:text-zinc-400">
                {shortcut}
              </kbd>
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};

export default Tooltip;
