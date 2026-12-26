import React from 'react';
import { cn } from '../../lib/utils';

interface ShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
}

/**
 * Magic UI-style button with a crisp sweeping specular sheen on hover
 * and subtle frosted edge highlight.
 */
export const ShimmerButton = React.forwardRef<HTMLButtonElement, ShimmerButtonProps>(
  ({ className, shimmerColor = 'rgba(255,255,255,0.45)', children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        style={{ '--shimmer-color': shimmerColor } as React.CSSProperties}
        className={cn(
          'frost-shine-btn group relative inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer select-none overflow-hidden rounded-full px-5 h-10 text-sm font-semibold transition-[transform,background-color,box-shadow,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.955] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]',
          className
        )}
        {...props}
      >
        {children}
      </button>
    );
  }
);
ShimmerButton.displayName = 'ShimmerButton';
