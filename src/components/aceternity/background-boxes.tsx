import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface BackgroundBoxesProps {
  className?: string;
  rows?: number;
  cols?: number;
}

const BOX_COLORS = [
  'rgba(56, 189, 248, 0.28)',
  'rgba(129, 140, 248, 0.26)',
  'rgba(167, 139, 250, 0.24)',
  'rgba(45, 212, 191, 0.24)',
  'rgba(244, 114, 182, 0.20)',
];

/**
 * Aceternity UI BackgroundBoxes — lightweight interactive skewed tile matrix.
 * Capped rows/cols so DOM count stays small and buttery-smooth at 60fps.
 */
export const BackgroundBoxes: React.FC<BackgroundBoxesProps> = ({
  className,
  rows = 8,
  cols = 14,
}) => {
  const grid = useMemo(
    () => ({
      rowIdx: Array.from({ length: rows }, (_, i) => i),
      colIdx: Array.from({ length: cols }, (_, j) => j),
    }),
    [rows, cols]
  );

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]',
        className
      )}
    >
      <div
        className="pointer-events-auto absolute -inset-x-[20%] -top-[35%] flex w-[140%] h-[170%] justify-center opacity-45 dark:opacity-35"
        style={{
          transform: 'skewX(-42deg) skewY(12deg) scale(0.82)',
        }}
      >
        {grid.rowIdx.map((r) => (
          <div
            key={`box-r-${r}`}
            className="w-16 h-12 border-l border-black/[0.045] dark:border-white/[0.045] relative"
          >
            {grid.colIdx.map((c) => {
              const color = BOX_COLORS[(r * 7 + c * 3) % BOX_COLORS.length];
              return (
                <motion.div
                  key={`box-c-${r}-${c}`}
                  whileHover={{
                    backgroundColor: color,
                    transition: { duration: 0 },
                  }}
                  transition={{ duration: 0.9, ease: 'easeOut' }}
                  className="w-16 h-10 border-t border-r border-black/[0.045] dark:border-white/[0.045]"
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

BackgroundBoxes.displayName = 'BackgroundBoxes';
