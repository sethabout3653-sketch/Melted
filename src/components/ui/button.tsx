import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 text-sm font-medium transition-[transform,background-color,color,border-color,box-shadow,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)] cursor-pointer select-none',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-90',
        accent:
          'bg-[var(--brand-blue)] text-white shadow-[0_8px_24px_-8px_var(--brand-blue-glow)] hover:bg-[var(--brand-blue-hover)]',
        secondary:
          'bg-[var(--secondary)] text-[var(--secondary-foreground)] border border-[var(--border)] hover:bg-black/[0.08] dark:hover:bg-white/[0.11]',
        glass:
          'frost-control text-[var(--foreground)] hover:shadow-sm',
        outline:
          'border border-[var(--border)] bg-transparent text-[var(--foreground)] hover:bg-black/[0.045] dark:hover:bg-white/[0.07]',
        ghost:
          'bg-transparent text-[var(--muted-foreground)] hover:bg-black/[0.05] hover:text-[var(--foreground)] dark:hover:bg-white/[0.07]',
        destructive:
          'bg-rose-500/12 text-rose-600 dark:text-rose-300 border border-rose-500/20 hover:bg-rose-500/20',
      },
      size: {
        default: 'h-10 px-4 py-2 rounded-xl',
        sm: 'h-8 px-3 text-xs rounded-lg',
        lg: 'h-11 px-6 text-sm font-semibold rounded-xl',
        pill: 'h-10 px-5 rounded-full',
        'pill-sm': 'h-8 px-3.5 text-xs rounded-full',
        icon: 'h-9 w-9 rounded-full',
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
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
