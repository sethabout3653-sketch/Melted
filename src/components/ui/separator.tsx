import * as React from 'react';
import * as SeparatorPrimitive from '@radix-ui/react-separator';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';

const Separator = React.forwardRef<
  React.ElementRef<typeof SeparatorPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>
>(({ className, orientation = 'horizontal', decorative = true, ...props }, ref) => {
  const isHorizontal = orientation === 'horizontal';
  const prefersReduced = useReducedMotion();
  const shouldAnimate =
    !prefersReduced &&
    (typeof document === 'undefined' || !document.documentElement.classList.contains('perf-lite'));

  return (
    <SeparatorPrimitive.Root
      ref={ref}
      decorative={decorative}
      orientation={orientation}
      className={cn(
        'relative shrink-0 overflow-hidden bg-[var(--border)]',
        isHorizontal ? 'h-px w-full' : 'h-full w-px',
        className
      )}
      {...props}
    >
      {shouldAnimate && (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 will-change-[background-position]"
          style={{
            backgroundImage: `linear-gradient(${isHorizontal ? '90deg' : '180deg'}, transparent, color-mix(in srgb, var(--brand-blue) 38%, transparent), transparent)`,
            backgroundSize: isHorizontal ? '200% 100%' : '100% 200%',
            backgroundRepeat: 'no-repeat',
          }}
          animate={{
            backgroundPosition: isHorizontal ? ['100% 0%', '-100% 0%'] : ['0% 100%', '0% -100%'],
          }}
          transition={{ duration: 9, ease: 'easeInOut', repeat: Infinity, repeatDelay: 1.5 }}
        />
      )}
    </SeparatorPrimitive.Root>
  );
});
Separator.displayName = SeparatorPrimitive.Root.displayName;

export { Separator };
