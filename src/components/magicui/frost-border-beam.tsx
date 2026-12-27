import React from 'react';
import { cn } from '../../lib/utils';

interface FrostBorderBeamProps {
  className?: string;
  /** Seconds for a full traversal. */
  duration?: number;
  /** Seconds before the beam starts. */
  delay?: number;
  /** Which edges the beam travels along. */
  edge?: 'top' | 'bottom' | 'sides';
  /** Reverse direction. */
  reverse?: boolean;
  /** Beam color — defaults to the frosted brand blue. */
  color?: string;
}

/**
 * Magic UI × FrostBorderBeam — a sliver of light traveling around the edge of a
 * frosted panel, like sunlight catching the polished rim of an ice block.
 *
 * Motion design: slow, continuous, and unhurried (no repeatDelay gaps) so it reads as
 * ambient refraction rather than a robotic blinking loop. Pure CSS animation on
 * transform — zero JS per frame.
 */
export const FrostBorderBeam: React.FC<FrostBorderBeamProps> = ({
  className,
  duration = 8,
  delay = 0,
  edge = 'top',
  reverse = false,
  color = 'var(--brand-blue)',
}) => {
  const isTop = edge === 'top';
  const isBottom = edge === 'bottom';
  const isSides = edge === 'sides';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]',
        className
      )}
    >
      {/* Top / bottom edge beams */}
      {(isTop || isBottom) && (
        <div
          className={cn(
            'absolute inset-x-0 h-px',
            isTop ? 'top-0' : 'bottom-0'
          )}
          style={{ animation: `frostBeamEdge ${duration}s linear ${delay}s infinite${reverse ? ' reverse' : ''}` }}
        >
          <div
            className="h-full w-2/5 rounded-full"
            style={{
              background: `linear-gradient(90deg, transparent, ${color}, rgba(255,255,255,0.9), transparent)`,
            }}
          />
        </div>
      )}

      {/* Side edge beams */}
      {(isSides || isBottom) && (
        <>
          <div
            className="absolute inset-y-0 left-0 w-px"
            style={{ animation: `frostBeamSideV ${duration}s linear ${delay}s infinite${reverse ? ' reverse' : ''}` }}
          >
            <div
              className="w-full h-2/5 rounded-full"
              style={{
                background: `linear-gradient(180deg, transparent, ${color}, rgba(255,255,255,0.9), transparent)`,
              }}
            />
          </div>
          <div
            className="absolute inset-y-0 right-0 w-px"
            style={{ animation: `frostBeamSideV ${duration}s linear ${delay + duration / 2}s infinite${reverse ? ' reverse' : ''}` }}
          >
            <div
              className="w-full h-2/5 rounded-full"
              style={{
                background: `linear-gradient(180deg, transparent, ${color}, rgba(255,255,255,0.9), transparent)`,
              }}
            />
          </div>
        </>
      )}
    </div>
  );
};

FrostBorderBeam.displayName = 'FrostBorderBeam';
