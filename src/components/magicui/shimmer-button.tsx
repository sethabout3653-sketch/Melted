import React from 'react';
import { cn } from '../../lib/utils';

interface ShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
}

/**
 * Tactile button with a crisp hover-triggered GPU transform sheen and springy active press.
 * Zero idle animation overhead.
 */
export const ShimmerButton = React.forwardRef<HTMLButtonElement, ShimmerButtonProps>(
  ({ className, children, shimmerColor = 'rgba(255,255,255,0.28)', ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          'group/shimmer relative overflow-hidden inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer select-none rounded-lg px-4 h-9 text-sm font-medium transition-[background-color,transform,opacity] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/50',
          className
        )}
        {...props}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -translate-x-[150%] skew-x-[-20deg] transition-transform duration-500 ease-out group-hover/shimmer:translate-x-[350%]"
          style={{
            background: `linear-gradient(90deg, transparent, ${shimmerColor}, transparent)`,
          }}
        />
        <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      </button>
    );
  }
);
ShimmerButton.displayName = 'ShimmerButton';
