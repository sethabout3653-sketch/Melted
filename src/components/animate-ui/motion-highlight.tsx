import React, { useId, useState } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface MotionHighlightItem {
  id: string;
  label: React.ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
}

export interface MotionHighlightProps {
  items: MotionHighlightItem[];
  activeId?: string;
  onActiveChange?: (id: string) => void;
  className?: string;
  itemClassName?: string;
  highlightClassName?: string;
  orientation?: 'horizontal' | 'vertical';
}

/**
 * Animate UI MotionHighlight — shared-element sliding hover/active highlight pill for lists & toolbars.
 */
export const MotionHighlight: React.FC<MotionHighlightProps> = ({
  items,
  activeId,
  onActiveChange,
  className,
  itemClassName,
  highlightClassName,
  orientation = 'horizontal',
}) => {
  const groupId = useId();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const currentId = hoveredId ?? activeId ?? null;

  return (
    <div
      onMouseLeave={() => setHoveredId(null)}
      className={cn(
        'relative inline-flex gap-1',
        orientation === 'vertical' ? 'flex-col' : 'flex-row items-center',
        className
      )}
    >
      {items.map((item) => {
        const isCurrent = item.id === currentId;
        const isSelected = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            disabled={item.disabled}
            onMouseEnter={() => setHoveredId(item.id)}
            onFocus={() => setHoveredId(item.id)}
            onClick={() => {
              onActiveChange?.(item.id);
              item.onSelect?.();
            }}
            className={cn(
              'relative rounded-xl px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer disabled:opacity-40',
              isSelected
                ? 'text-neutral-950 dark:text-white'
                : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white',
              itemClassName
            )}
          >
            {isCurrent && (
              <motion.span
                layoutId={`motion-highlight-${groupId}`}
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className={cn(
                  'pointer-events-none absolute inset-0 rounded-xl bg-black/[0.06] dark:bg-white/[0.1]',
                  highlightClassName
                )}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};

MotionHighlight.displayName = 'MotionHighlight';
