import React, { useRef } from 'react';
import { motion, useMotionValue, useSpring, type HTMLMotionProps } from 'motion/react';
import { cn } from '../../lib/utils';

interface MagneticButtonProps extends Omit<HTMLMotionProps<'button'>, 'style'> {
  strength?: number;
  maxOffset?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

const MAGNETIC_SPRING = { stiffness: 380, damping: 24, mass: 0.45 };

/**
 * 60 FPS Aceternity Magnetic Button.
 * Uses MotionValues + springs directly on GPU transform (zero React re-renders per frame).
 */
export const MagneticButton: React.FC<MagneticButtonProps> = ({
  strength = 0.28,
  maxOffset = 8,
  className,
  children,
  onPointerMove,
  onPointerLeave,
  ...rest
}) => {
  const { style, ...buttonRest } = rest;
  const ref = useRef<HTMLButtonElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, MAGNETIC_SPRING);
  const y = useSpring(rawY, MAGNETIC_SPRING);

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(e);
    if (document.documentElement.classList.contains('perf-lite')) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    rawX.set(Math.max(-maxOffset, Math.min(maxOffset, dx)));
    rawY.set(Math.max(-maxOffset, Math.min(maxOffset, dy)));
  };

  const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerLeave?.(e);
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type={buttonRest.type || 'button'}
      style={{ x, y, willChange: 'transform', ...(style as any) }}
      whileTap={{ scale: 0.96 }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={cn('cursor-pointer', className)}
      {...(buttonRest as any)}
    >
      {children}
    </motion.button>
  );
};
