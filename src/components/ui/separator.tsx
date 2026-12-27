import * as React from 'react';
import * as SeparatorPrimitive from '@radix-ui/react-separator';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

const Separator = React.forwardRef<
  React.ElementRef<typeof SeparatorPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>
>(({ className, orientation = 'horizontal', decorative = true, ...props }, ref) => {
  const isHorizontal = orientation === 'horizontal';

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
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 will-change-[background-position]"
        style={{
          backgroundImage: `linear-gradient(${isHorizontal ? '90deg' : '180deg'}, transparent, color-mix(in srgb, var(--brand-blue) 45%, transparent), transparent)`,
          backgroundSize: isHorizontal ? '200% 100%' : '100% 200%',
          backgroundRepeat: 'no-repeat',
        }}
        animate={{
          backgroundPosition: isHorizontal ? ['200% 0%', '-200% 0%'] : ['0% 200%', '0% -200%'],
        }}
        transition={{ duration: 5, ease: 'linear', repeat: Infinity }}
      />
    </SeparatorPrimitive.Root>
  );
});
Separator.displayName = SeparatorPrimitive.Root.displayName;

export { Separator };
