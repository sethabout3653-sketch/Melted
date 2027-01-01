import React from 'react';
import { cn } from '../../lib/utils';

export interface HoverBorderGradientProps
  extends Omit<React.HTMLAttributes<HTMLElement>, 'children'> {
  children: React.ReactNode;
  containerClassName?: string;
  /** Outer radius token, e.g. "rounded-full" or "rounded-2xl". */
  radiusClassName?: string;
  /** Keep the border lit without requiring hover. */
  alwaysActive?: boolean;
  as?: 'button' | 'div' | 'a';
  type?: 'button' | 'submit';
  disabled?: boolean;
}

/**
 * Aceternity HoverBorderGradient — a slowly orbiting conic gradient ring that
 * lights up on hover/focus and frames any button or panel.
 */
export const HoverBorderGradient = React.forwardRef<HTMLElement, HoverBorderGradientProps>(
  (
    {
      children,
      className,
      containerClassName,
      radiusClassName = 'rounded-full',
      alwaysActive = false,
      as: Tag = 'button',
      type = 'button',
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <Tag
        ref={ref as any}
        type={Tag === 'button' ? type : undefined}
        disabled={Tag === 'button' ? disabled : undefined}
        className={cn(
          'group/hbg relative inline-flex overflow-hidden p-[1.25px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]',
          radiusClassName,
          containerClassName
        )}
        {...props}
      >
        {/* Rotating conic ring */}
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-[-120%] opacity-0 transition-opacity duration-300 group-hover/hbg:opacity-100 group-focus-visible/hbg:opacity-100',
            alwaysActive && 'opacity-100'
          )}
          style={{
            background:
              'conic-gradient(from 0deg, transparent 0deg, var(--brand-blue, #0a84ff) 70deg, #a855f7 130deg, #22d3ee 190deg, transparent 260deg, var(--brand-blue, #0a84ff) 320deg, transparent 360deg)',
            animation: 'ac-border-orbit 4s linear infinite',
          }}
        />
        {/* Base mask so only the ring edge glows */}
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-[1.25px] bg-[var(--background)] transition-colors duration-200 group-hover/hbg:bg-[var(--card)]',
            radiusClassName
          )}
        />
        <span
          className={cn(
            'relative z-10 inline-flex w-full items-center justify-center gap-2',
            radiusClassName,
            className
          )}
        >
          {children}
        </span>
      </Tag>
    );
  }
);

HoverBorderGradient.displayName = 'HoverBorderGradient';

export default HoverBorderGradient;
