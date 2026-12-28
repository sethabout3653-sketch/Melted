import React, { useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface DirectionAwareTabItem {
  id: string;
  label: string;
  content: React.ReactNode;
}

export interface DirectionAwareTabsProps {
  tabs: DirectionAwareTabItem[];
  defaultTabId?: string;
  onTabChange?: (id: string) => void;
  className?: string;
  contentClassName?: string;
}

/**
 * Cult UI DirectionAwareTabs — spring tab bar whose panel slides left/right
 * according to the relative index of the next selected tab.
 */
export const DirectionAwareTabs: React.FC<DirectionAwareTabsProps> = ({
  tabs,
  defaultTabId,
  onTabChange,
  className,
  contentClassName,
}) => {
  const layoutId = useId();
  const [activeId, setActiveId] = useState(defaultTabId ?? tabs[0]?.id ?? '');
  const [direction, setDirection] = useState(0);

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeId)
  );
  const activeTab = tabs[activeIndex];

  const selectTab = (id: string) => {
    const nextIndex = tabs.findIndex((t) => t.id === id);
    if (nextIndex === -1 || id === activeId) return;
    setDirection(nextIndex > activeIndex ? 1 : -1);
    setActiveId(id);
    onTabChange?.(id);
  };

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div
        role="tablist"
        className="inline-flex w-fit items-center gap-1 rounded-full border border-black/[0.08] bg-neutral-100 p-1 dark:border-white/[0.1] dark:bg-zinc-900"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab?.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => selectTab(tab.id)}
              className={cn(
                'relative rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                isActive
                  ? 'text-neutral-950 dark:text-white'
                  : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
              )}
            >
              {isActive && (
                <motion.span
                  layoutId={`cult-dir-tab-${layoutId}`}
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-white shadow-sm ring-1 ring-black/[0.06] dark:bg-zinc-800 dark:ring-white/[0.12]"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className={cn('relative overflow-hidden', contentClassName)}>
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          {activeTab && (
            <motion.div
              key={activeTab.id}
              custom={direction}
              initial={{ opacity: 0, x: direction * 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -20 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab.content}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

DirectionAwareTabs.displayName = 'DirectionAwareTabs';
