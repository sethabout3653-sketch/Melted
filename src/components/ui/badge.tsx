import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight transition-colors select-none',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-white text-black shadow-xs',
        secondary: 'border-white/15 bg-white/10 text-white/90',
        accent: 'border-sky-400/30 bg-sky-500/20 text-sky-200',
        success: 'border-emerald-400/30 bg-emerald-500/20 text-emerald-200',
        outline: 'border-white/20 bg-transparent text-white/80',
        destructive: 'border-rose-400/30 bg-rose-500/20 text-rose-200',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, ...props }, ref) => (
    <span ref={ref} className={cn(badgeVariants({ variant }), className)} {...props} />
  )
);
Badge.displayName = 'Badge';

export { Badge, badgeVariants };
