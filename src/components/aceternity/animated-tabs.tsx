import React, { useId } from 'react';
import { motion, LayoutGroup } from 'motion/react';
import { cn } from '../../lib/utils';

export interface AnimatedTabOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface AnimatedTabsProps<T extends string> {
  tabs: AnimatedTabOption<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  layoutId?: string;
  className?: string;
  tabClassName?: string;
  variant?: 'pill' | 'underline';
}

const SLIDE_SPRING = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 38,
  mass: 0.55,
};

/**
 * Silky 60 FPS sliding-indicator tabs scoped via LayoutGroup to eliminate cross-tree projection overhead.
 */
export function AnimatedTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  layoutId,
  className,
  tabClassName,
  variant = 'pill',
}: AnimatedTabsProps<T>) {
  const autoId = useId();
  const groupId = layoutId || `tabs-${autoId}`;

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY !== 0) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  return (
    <LayoutGroup id={groupId}>
      <div
        onWheel={handleWheel}
        role="tablist"
        className={cn(
          'flex items-center overflow-x-auto scrollbar-none touch-pan-x',
          variant === 'pill'
            ? 'gap-1 rounded-lg bg-[var(--secondary)]/65 border border-[var(--border)] p-1'
            : 'gap-5 border-b border-[var(--border)]',
          className
        )}
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onChange(tab.id)}
              className={cn(
                'relative flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40 active:scale-[0.97]',
                variant === 'pill'
                  ? 'px-3 py-1.5 rounded-md'
                  : 'py-2.5 text-xs',
                isSelected
                  ? 'text-[var(--foreground)] font-semibold'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]',
                tabClassName
              )}
            >
              {isSelected && variant === 'pill' && (
                <motion.span
                  layoutId="pill-indicator"
                  transition={SLIDE_SPRING}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-md bg-[var(--background)] shadow-xs border border-[var(--border)]/60"
                />
              )}
              {isSelected && variant === 'underline' && (
                <motion.span
                  layoutId="underline-indicator"
                  transition={SLIDE_SPRING}
                  aria-hidden="true"
                  className="absolute bottom-[-1px] inset-x-0 h-[2px] rounded-full bg-[var(--brand-blue)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                {Icon && (
                  <Icon
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 transition-colors duration-150',
                      isSelected ? 'text-[var(--brand-blue)]' : ''
                    )}
                  />
                )}
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="ml-0.5 text-[11px] tabular-nums text-[var(--muted-foreground)]">
                    {tab.badge}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
