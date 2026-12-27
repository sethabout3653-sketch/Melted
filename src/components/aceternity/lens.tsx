import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';

interface LensProps {
  children: React.ReactNode;
  zoomFactor?: number;
  lensSize?: number;
  className?: string;
}

/**
 * 60 FPS Aceternity Lens zoom magnifier.
 * Uses GPU maskImage / clipPath and scale transform for smooth image inspection.
 */
export const Lens: React.FC<LensProps> = ({
  children,
  zoomFactor = 1.9,
  lensSize = 150,
  className,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [hovering, setHovering] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({
      x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
    });
  };

  return (
    <div
      ref={ref}
      onPointerEnter={() => setHovering(true)}
      onPointerLeave={() => setHovering(false)}
      onPointerMove={handleMove}
      className={cn('relative overflow-hidden cursor-zoom-in rounded-lg', className)}
    >
      {children}
      <AnimatePresence>
        {hovering && (
          <motion.div
            initial={{ opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.72 }}
            transition={{ duration: 0.14 }}
            style={{
              maskImage: `radial-gradient(circle ${lensSize / 2}px at ${pos.x}px ${pos.y}px, black 98%, transparent 100%)`,
              WebkitMaskImage: `radial-gradient(circle ${lensSize / 2}px at ${pos.x}px ${pos.y}px, black 98%, transparent 100%)`,
              transformOrigin: `${pos.x}px ${pos.y}px`,
              transform: `scale(${zoomFactor})`,
              willChange: 'transform, opacity',
            }}
            className="pointer-events-none absolute inset-0"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {hovering && (
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.14 }}
            style={{
              left: pos.x - lensSize / 2,
              top: pos.y - lensSize / 2,
              width: lensSize,
              height: lensSize,
            }}
            className="pointer-events-none absolute rounded-full border-2 border-white/80 shadow-[0_8px_32px_rgba(0,0,0,0.45)]"
          />
        )}
      </AnimatePresence>
    </div>
  );
};
