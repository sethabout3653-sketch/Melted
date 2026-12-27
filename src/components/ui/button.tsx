import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';
import { AnimateButton } from '../animate-ui';

const buttonVariants = cva(
  'group/btn relative inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap shrink-0 text-sm font-medium transition-[background-color,color,border-color,box-shadow,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--background)] cursor-pointer select-none',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs hover:bg-[var(--primary)]/90',
        accent:
          'bg-[var(--brand-blue)] text-white shadow-xs hover:bg-[var(--brand-blue-hover)]',
        secondary:
          'bg-[var(--secondary)] text-[var(--secondary-foreground)] border border-[var(--border)] hover:bg-black/[0.07] dark:hover:bg-white/[0.1]',
        glass:
          'border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:bg-[var(--secondary)]',
        outline:
          'border border-[var(--border)] bg-transparent text-[var(--foreground)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]',
        ghost:
          'bg-transparent text-[var(--muted-foreground)] hover:bg-black/[0.045] hover:text-[var(--foreground)] dark:hover:bg-white/[0.065]',
        destructive:
          'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/18',
      },
      size: {
        default: 'h-9 px-4 py-2 rounded-lg',
        sm: 'h-8 px-3 text-xs rounded-lg',
        lg: 'h-11 px-6 text-sm font-semibold rounded-xl',
        pill: 'h-9 px-4 rounded-full',
        'pill-sm': 'h-8 px-3 text-xs rounded-full',
        icon: 'h-9 w-9 rounded-lg',
        'icon-sm': 'h-8 w-8 rounded-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, children, ...props }, ref) => {
    return (
      <AnimateButton
        ref={ref}
        asChild={asChild}
        hoverScale={props.disabled ? 1 : 1.025}
        tapScale={props.disabled ? 1 : 0.96}
        transition={{ type: 'spring', stiffness: 520, damping: 30, mass: 0.5 }}
        className={cn(buttonVariants({ variant, size, className }))}
        {...(props as any)}
      >
        {asChild ? (
          children
        ) : (
          <>
            {/* Magic UI style shimmer sweep */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -translate-x-[150%] skew-x-[-20deg] bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover/btn:translate-x-[350%]"
            />
            <span className="relative z-10 inline-flex items-center justify-center gap-2">
              {children}
            </span>
          </>
        )}
      </AnimateButton>
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
