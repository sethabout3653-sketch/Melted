import React from 'react';
import { cn } from '../../lib/utils';

interface AnimatedShinyTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  shimmerWidth?: number;
}

/**
 * Tasteful metallic-accent text that shimmers cleanly via GPU-friendly hover sheen.
 */
export const AnimatedShinyText: React.FC<AnimatedShinyTextProps> = ({
  children,
  className,
  ...props
}) => {
  return (
    <span
      {...props}
      className={cn(
        'inline-block bg-gradient-to-r from-[var(--foreground)] via-[var(--brand-blue)] to-[var(--foreground)] bg-[length:200%_100%] bg-clip-text text-transparent transition-[background-position] duration-500 hover:bg-right',
        className
      )}
    >
      {children}
    </span>
  );
};
