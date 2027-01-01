import React from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import { cn } from '../../lib/utils';

export interface TracingBeamProps {
  children: React.ReactNode;
  className?: string;
  accent?: string;
}

/**
 * Aceternity UI TracingBeam — slim vertical scroll-linked glowing progress rail
 * placed alongside scrollable document/editorial views.
 */
export const TracingBeam: React.FC<TracingBeamProps> = ({
  children,
  className,
  accent,
}) => {
  const { scrollYProgress } = useScroll();
  const scaleY = useSpring(scrollYProgress, {
    stiffness: 320,
    damping: 36,
    restDelta: 0.001,
  });

  return (
    <div className={cn('relative w-full', className)}>
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute left-1.5 top-2 bottom-2 w-[2px] rounded-full bg-black/[0.05] dark:bg-white/[0.06] overflow-hidden"
      >
        <motion.div
          style={{
            scaleY,
            transformOrigin: 'top center',
            ...(accent
              ? {}
              : {
                  backgroundImage:
                    'linear-gradient(to bottom, var(--brand-blue), var(--brand-accent-tint), var(--brand-blue-hover))',
                }),
          }}
          className={cn('w-full h-full', accent && `bg-gradient-to-b ${accent}`)}
        />
      </div>
      {children}
    </div>
  );
};

TracingBeam.displayName = 'TracingBeam';
