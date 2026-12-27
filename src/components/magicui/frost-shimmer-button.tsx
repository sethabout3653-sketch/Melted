import React from 'react';
import { cn } from '../../lib/utils';

interface FrostShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Shimmer light color. */
  shimmerColor?: string;
  /** Show a soft frosted-glass surface (vs. solid). */
  frosted?: boolean;
}

/**
 * Magic UI × FrostShimmerButton — a frosted glass CTA with a light sweep on hover
 * and a tactile spring press.
 *
 * Motion design: the sheen only fires on hover (zero idle cost), the press dips with a
 * springy release (scale 0.965 → spring back), and the glow warms slightly — the button
 * feels like touching real frosted glass. Transform/opacity only.
 */
export const FrostShimmerButton = React.forwardRef<HTMLButtonElement, FrostShimmerButtonProps>(
  ({ className, children, shimmerColor = 'rgba(255,255,255,0.35)', frosted = true, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          'group/fs relative inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl px-4 h-9 text-sm font-medium',
          'transition-transform duration-150 ease-out active:scale-[0.965]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/50',
          'disabled:pointer-events-none disabled:opacity-50',
          frosted ? 'frost-control text-zinc-800 dark:text-zinc-100' : 'bg-[var(--brand-blue)] text-white',
          className
        )}
        {...props}
      >
        {/* Hover sheen — light sweeping across frost */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -translate-x-[160%] skew-x-[-20deg] transition-transform duration-700 ease-out group-hover/fs:translate-x-[380%] will-change-transform"
          style={{
            background: `linear-gradient(90deg, transparent, ${shimmerColor}, transparent)`,
          }}
        />
        {/* Hover glow bloom */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-500 group-hover/fs:opacity-100"
          style={{
            background:
              'radial-gradient(120% 120% at 50% 120%, var(--brand-blue-glow), transparent 65%)',
          }}
        />
        <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      </button>
    );
  }
);

FrostShimmerButton.displayName = 'FrostShimmerButton';
