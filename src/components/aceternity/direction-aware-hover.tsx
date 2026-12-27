import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

type EdgeDirection = 'top' | 'right' | 'bottom' | 'left';

interface DirectionAwareHoverProps {
  children: React.ReactNode;
  overlay: React.ReactNode;
  className?: string;
  overlayClassName?: string;
}

const SLIDE_OFFSET: Record<EdgeDirection, { x: string; y: string }> = {
  top: { x: '0%', y: '-100%' },
  bottom: { x: '0%', y: '100%' },
  left: { x: '-100%', y: '0%' },
  right: { x: '100%', y: '0%' },
};

function getEntryDirection(e: React.PointerEvent<HTMLDivElement>, el: HTMLDivElement): EdgeDirection {
  const { width: w, height: h, left, top } = el.getBoundingClientRect();
  const x = e.clientX - left - (w / 2) * (w > h ? h / w : 1);
  const y = e.clientY - top - (h / 2) * (h > w ? w / h : 1);
  const d = Math.round(Math.atan2(y, x) / 1.57079633 + 5) % 4;
  return (['top', 'right', 'bottom', 'left'] as const)[d];
}

/**
 * 60 FPS Aceternity Direction Aware Hover card.
 * Detects which edge the cursor enters from and slides the overlay smoothly via GPU transform.
 */
export const DirectionAwareHover: React.FC<DirectionAwareHoverProps> = ({
  children,
  overlay,
  className,
  overlayClassName,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const [direction, setDirection] = useState<EdgeDirection>('bottom');

  const handleEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    setDirection(getEntryDirection(e, ref.current));
    setHovered(true);
  };

  const handleLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (ref.current) {
      setDirection(getEntryDirection(e, ref.current));
    }
    setHovered(false);
  };

  const offset = SLIDE_OFFSET[direction];

  return (
    <div
      ref={ref}
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      className={cn('relative overflow-hidden', className)}
    >
      {children}
      <motion.div
        initial={false}
        animate={hovered ? { x: '0%', y: '0%', opacity: 1 } : { x: offset.x, y: offset.y, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.55 }}
        style={{ willChange: 'transform, opacity' }}
        className={cn(
          'pointer-events-none absolute inset-0 flex flex-col justify-end p-2.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent text-white',
          overlayClassName
        )}
      >
        {overlay}
      </motion.div>
    </div>
  );
};
