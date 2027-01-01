import React, { useId } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface ToggleGroupItem {
  value: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
}

export interface ToggleGroupProps {
  items: ToggleGroupItem[];
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  itemClassName?: string;
  size?: 'sm' | 'md';
  orientation?: 'horizontal' | 'vertical';
}

/**
 * Animate UI ToggleGroup — segmented control with a shared layoutId highlight
 * that springs between active items.
 */
export const ToggleGroup: React.FC<ToggleGroupProps> = ({
  items,
  value,
  onValueChange,
  className,
  itemClassName,
  size = 'md',
  orientation = 'horizontal',
}) => {
  const groupId = useId();
  return (
    <div
      role="radiogroup"
      aria-orientation={orientation}
      className={cn(
        'relative inline-flex rounded-xl border border-[var(--border)] bg-[var(--secondary)]/60 p-1 gap-1',
        orientation === 'vertical' ? 'flex-col' : 'flex-row items-center',
        className
      )}
    >
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={item.ariaLabel}
            disabled={item.disabled}
            onClick={() => !item.disabled && onValueChange(item.value)}
            className={cn(
              'relative flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/45 disabled:cursor-not-allowed disabled:opacity-45',
              size === 'sm' ? 'h-7 px-2.5 text-[11.5px]' : 'h-8 px-3.5 text-xs',
              selected
                ? 'text-[var(--foreground)]'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]',
              itemClassName
            )}
          >
            {selected && (
              <motion.span
                layoutId={`toggle-group-highlight-${groupId}`}
                transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
                className="absolute inset-0 rounded-lg bg-[var(--card)] border border-[var(--border)] shadow-sm"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {item.icon}
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default ToggleGroup;
