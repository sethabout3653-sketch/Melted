import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Render a circle instead of a rounded rectangle. */
  circle?: boolean;
}

/**
 * Animate UI Skeleton — shimmering loading placeholder.
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  className,
  circle = false,
  ...props
}) => (
  <div
    aria-hidden="true"
    className={cn(
      'relative overflow-hidden bg-black/[0.06] dark:bg-white/[0.08]',
      circle ? 'rounded-full' : 'rounded-lg',
      className
    )}
    {...props}
  >
    <motion.div
      className="absolute inset-0"
      style={{
        background:
          'linear-gradient(100deg, transparent 20%, rgba(255,255,255,0.55) 50%, transparent 80%)',
      }}
      initial={{ x: '-100%' }}
      animate={{ x: '100%' }}
      transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.25 }}
    />
  </div>
);

export default Skeleton;
