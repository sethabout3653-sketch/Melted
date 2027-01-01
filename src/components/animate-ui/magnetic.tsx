import React, { useCallback, useRef } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import { cn } from '../../lib/utils';

export interface MagneticProps {
  children: React.ReactNode;
  className?: string;
  strength?: number;
  range?: number;
}

/**
 * Animate UI Magnetic effect — gently pulls interactive controls toward the pointer
 * inspired by animate-ui.com/docs/primitives/effects/magnetic.
 */
export const Magnetic: React.FC<MagneticProps> = ({
  children,
  className,
  strength = 0.24,
  range = 64,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 320, damping: 24, mass: 0.45 });
  const y = useSpring(rawY, { stiffness: 320, damping: 24, mass: 0.45 });

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      if (dist < range) {
        rawX.set(dx * strength);
        rawY.set(dy * strength);
      }
    },
    [rawX, rawY, range, strength]
  );

  const handleMouseLeave = useCallback(() => {
    rawX.set(0);
    rawY.set(0);
  }, [rawX, rawY]);

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ x, y }}
      className={cn('inline-flex items-center justify-center will-change-transform', className)}
    >
      {children}
    </motion.div>
  );
};

Magnetic.displayName = 'Magnetic';
