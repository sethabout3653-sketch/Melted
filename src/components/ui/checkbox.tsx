import * as React from 'react';
import { Checkbox as CheckboxPrimitive } from '@animate-ui/react/primitives/base-ui/checkbox';
import { Check, Minus } from 'lucide-react';
import { cn } from '../../lib/utils';

type CheckboxProps = Omit<CheckboxPrimitive.Root.Props, 'className'> & {
  className?: string;
  indicatorClassName?: string;
  animation?: CheckboxPrimitive.Indicator.Props['animation'];
  transition?: CheckboxPrimitive.Indicator.Props['transition'];
  exitTransition?: CheckboxPrimitive.Indicator.Props['exitTransition'];
  keepMounted?: CheckboxPrimitive.Indicator.Props['keepMounted'];
};

function Checkbox({
  className,
  indicatorClassName,
  animation = 'draw',
  transition,
  exitTransition,
  keepMounted,
  ...props
}: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer relative inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input bg-transparent shadow-xs outline-none transition-colors cursor-pointer',
        'before:pointer-events-none before:absolute before:-inset-px before:rounded-[inherit] before:bg-[var(--brand-blue)] before:opacity-0 before:scale-[0.7] before:[transition:scale_300ms_ease,opacity_120ms_ease-out]',
        'data-[checked]:border-[var(--brand-blue)] data-[checked]:text-white data-[checked]:before:opacity-100 data-[checked]:before:scale-100',
        'data-[indeterminate]:border-[var(--brand-blue)] data-[indeterminate]:text-white data-[indeterminate]:before:opacity-100 data-[indeterminate]:before:scale-100',
        'motion-reduce:before:scale-100 motion-reduce:before:transition-opacity',
        'focus-visible:ring-[3px] focus-visible:ring-[var(--brand-blue)]/35 focus-visible:border-[var(--brand-blue)]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        animation={animation}
        transition={transition}
        exitTransition={exitTransition}
        keepMounted={keepMounted}
        className={cn(
          'relative z-10 flex items-center justify-center text-current pointer-events-none',
          indicatorClassName
        )}
      >
        {props.indeterminate ? (
          <Minus className="size-3 stroke-[3]" />
        ) : (
          <Check className="size-3 stroke-[3]" />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox, CheckboxPrimitive };
export type { CheckboxProps };
