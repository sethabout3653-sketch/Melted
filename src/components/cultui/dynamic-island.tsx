import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';

export type DynamicIslandSize = 'compact' | 'pill' | 'expanded';

export interface DynamicIslandProps {
  expanded?: boolean;
  onToggle?: () => void;
  compactContent: React.ReactNode;
  expandedContent: React.ReactNode;
  className?: string;
}

/**
 * Cult UI DynamicIsland — macOS/iOS-inspired morphing capsule container.
 */
export const DynamicIsland: React.FC<DynamicIslandProps> = ({
  expanded = false,
  onToggle,
  compactContent,
  expandedContent,
  className,
}) => {
  return (
    <motion.div
      layout
      onClick={onToggle}
      transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
      className={cn(
        'relative inline-flex flex-col overflow-hidden bg-black text-white shadow-xl ring-1 ring-white/10',
        expanded ? 'rounded-[28px] p-4 min-w-[280px] max-w-sm' : 'rounded-full px-3.5 py-2 cursor-pointer',
        className
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        {expanded ? (
          <motion.div
            key="expanded"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {expandedContent}
          </motion.div>
        ) : (
          <motion.div
            key="compact"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-2.5 whitespace-nowrap"
          >
            {compactContent}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

DynamicIsland.displayName = 'DynamicIsland';
