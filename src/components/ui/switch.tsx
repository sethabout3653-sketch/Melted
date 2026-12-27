import * as React from 'react';
import * as SwitchPrimitives from '@radix-ui/react-switch';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(
  (
    {
      className,
      checked: controlledChecked,
      defaultChecked,
      onCheckedChange,
      ...props
    },
    ref
  ) => {
    const isControlled = controlledChecked !== undefined;
    const [internalChecked, setInternalChecked] = React.useState(Boolean(defaultChecked));
    const isChecked = isControlled ? Boolean(controlledChecked) : internalChecked;

    return (
      <SwitchPrimitives.Root
        className={cn(
          'peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/40 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--background)] disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[var(--brand-blue)] data-[state=unchecked]:bg-black/[0.15] dark:data-[state=unchecked]:bg-white/[0.18]',
          className
        )}
        {...props}
        checked={controlledChecked}
        defaultChecked={defaultChecked}
        onCheckedChange={(value) => {
          if (!isControlled) setInternalChecked(value);
          onCheckedChange?.(value);
        }}
        ref={ref}
      >
        <SwitchPrimitives.Thumb asChild>
          <motion.span
            animate={{
              x: isChecked ? 16 : 2,
              scale: isChecked ? 1 : 0.92,
              rotate: isChecked ? 0 : -8,
            }}
            whileTap={{ scale: 0.82 }}
            transition={{ type: 'spring', stiffness: 560, damping: 28, mass: 0.45 }}
            className="block h-4 w-4 rounded-full bg-white shadow-sm ring-0 will-change-transform"
          />
        </SwitchPrimitives.Thumb>
      </SwitchPrimitives.Root>
    );
  }
);
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
