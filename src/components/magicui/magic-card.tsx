import React, { useCallback, useRef } from 'react';
import { motion, useMotionTemplate, useMotionValue } from 'motion/react';
import { cn } from '../../lib/utils';

interface MagicCardProps extends React.HTMLAttributes<HTMLDivElement> {
  gradientSize?: number;
  gradientColor?: string;
  gradientOpacity?: number;
}

/**
 * Magic UI-style interactive glass card with a smooth cursor-following radial spotlight
 * and subtle border illumination. Zero React re-renders on pointer move.
 */
export const MagicCard: React.FC<MagicCardProps> = ({
  children,
  className,
  gradientSize = 220,
  gradientColor = 'var(--brand-blue)',
  gradientOpacity = 0.14,
  ...props
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(-gradientSize);
  const mouseY = useMotionValue(-gradientSize);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);
    },
    [mouseX, mouseY]
  );

  const handlePointerLeave = useCallback(() => {
    mouseX.set(-gradientSize);
    mouseY.set(-gradientSize);
  }, [mouseX, mouseY, gradientSize]);

  const background = useMotionTemplate`radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px, ${gradientColor}, transparent 78%)`;

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] transition-[border-color,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
        className
      )}
      {...props}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      >
        <motion.div
          className="h-full w-full rounded-[inherit]"
          style={{ background, opacity: gradientOpacity }}
        />
      </div>
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  );
};
