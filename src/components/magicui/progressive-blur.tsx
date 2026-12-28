import React from 'react';
import { cn } from '../../lib/utils';

export interface ProgressiveBlurProps {
  className?: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
  /** Height (for top/bottom) or width (for left/right) of the feathered mask. */
  height?: string;
}

/**
 * Magic UI ProgressiveBlur — layered feathered blur edge for scrollable media shelves.
 */
export const ProgressiveBlur: React.FC<ProgressiveBlurProps> = ({
  className,
  position = 'bottom',
  height = '4.5rem',
}) => {
  const isVertical = position === 'top' || position === 'bottom';
  const dir =
    position === 'top'
      ? 'to top'
      : position === 'bottom'
      ? 'to bottom'
      : position === 'left'
      ? 'to left'
      : 'to right';

  const positionClass =
    position === 'top'
      ? 'inset-x-0 top-0'
      : position === 'bottom'
      ? 'inset-x-0 bottom-0'
      : position === 'left'
      ? 'inset-y-0 left-0'
      : 'inset-y-0 right-0';

  const layers = [
    { blur: 1, stop: '0%', end: '35%' },
    { blur: 3, stop: '25%', end: '65%' },
    { blur: 6, stop: '55%', end: '90%' },
    { blur: 10, stop: '78%', end: '100%' },
  ];

  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute z-10', positionClass, className)}
      style={isVertical ? { height } : { width: height }}
    >
      {layers.map((layer) => (
        <div
          key={layer.blur}
          className="absolute inset-0"
          style={{
            backdropFilter: `blur(${layer.blur}px)`,
            WebkitBackdropFilter: `blur(${layer.blur}px)`,
            maskImage: `linear-gradient(${dir}, transparent ${layer.stop}, black ${layer.end})`,
            WebkitMaskImage: `linear-gradient(${dir}, transparent ${layer.stop}, black ${layer.end})`,
          }}
        />
      ))}
    </div>
  );
};

ProgressiveBlur.displayName = 'ProgressiveBlur';
