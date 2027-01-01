import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface PointerHighlightProps {
  children: React.ReactNode;
  rectangleClassName?: string;
  containerClassName?: string;
}

/**
 * Aceternity UI PointerHighlight (inspired by ui.aceternity.com/components/pointer-highlight).
 * Draws a sleek animated accent outline around key text when displayed.
 */
export const PointerHighlight: React.FC<PointerHighlightProps> = ({
  children,
  rectangleClassName,
  containerClassName,
}) => {
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  return (
    <span className={cn('relative inline-block px-1.5 py-0.5', containerClassName)}>
      <span className="relative z-10">{children}</span>
      <motion.span
        aria-hidden="true"
        initial={isPerfLite ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          'pointer-events-none absolute inset-0 rounded-md border border-[var(--brand-blue)]/45 bg-[var(--brand-blue)]/8',
          rectangleClassName
        )}
      />
    </span>
  );
};

PointerHighlight.displayName = 'PointerHighlight';
