import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';

interface AnimatedShinyTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  shimmerWidth?: number;
}

/**
 * Magic UI shimmer text with a continuous GPU-friendly background-position sweep.
 * Consumers can pass their own `from-* via-* to-*` gradient colors; otherwise a
 * neutral foreground/brand sweep is used.
 */
export const AnimatedShinyText: React.FC<AnimatedShinyTextProps> = ({
  children,
  className,
  ...props
}) => {
  const prefersReduced = useReducedMotion();
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
  const animate = !prefersReduced && !isPerfLite;
  const hasCustomStops = /\b(from|via|to)-/.test(className || '');

  return (
    <motion.span
      {...(props as any)}
      className={cn(
        'inline-block select-none bg-gradient-to-r bg-[length:200%_100%] bg-clip-text text-transparent will-change-[background-position]',
        hasCustomStops
          ? undefined
          : 'from-[var(--foreground)] via-[var(--brand-blue)] to-[var(--foreground)]',
        className
      )}
      animate={animate ? { backgroundPosition: ['200% 0%', '-200% 0%'] } : undefined}
      transition={animate ? { duration: 3.2, ease: 'linear', repeat: Infinity } : undefined}
    >
      {children}
    </motion.span>
  );
};
