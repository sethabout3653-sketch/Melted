import React from 'react';
import { cn } from '../../lib/utils';
import { BorderBeam } from '../magicui/border-beam';

interface MovingBorderFrameProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  /** Kept for API compatibility */
  duration?: number;
  borderWidth?: number;
  accentColor?: string;
  secondaryColor?: string;
  active?: boolean;
}

/**
 * High-FPS hairline frame with a delicate top-edge GPU-composited light accent
 * and hover border illumination. Uses only transform + opacity (zero spinning conic repaints).
 */
export const MovingBorderFrame: React.FC<MovingBorderFrameProps> = ({
  children,
  className,
  innerClassName,
  borderWidth = 1,
  accentColor = 'var(--brand-blue)',
  active = true,
}) => {
  return (
    <div
      style={{ padding: borderWidth }}
      className={cn(
        'group/frame relative overflow-hidden rounded-2xl bg-[var(--border)] transition-colors duration-200',
        active && 'hover:bg-[var(--brand-blue)]/35',
        className
      )}
    >
      {/* Subtle static corner sheen that intensifies cleanly on hover via opacity */}
      {active && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60 group-hover/frame:opacity-100 transition-opacity duration-300"
          style={{
            background: `linear-gradient(135deg, color-mix(in srgb, ${accentColor} 45%, transparent) 0%, transparent 38%, transparent 62%, color-mix(in srgb, ${accentColor} 28%, transparent) 100%)`,
          }}
        />
      )}
      {active && (
        <BorderBeam
          size={96}
          duration={6}
          borderWidth={Math.max(1, borderWidth)}
          colorFrom={accentColor}
          colorTo="rgba(255,255,255,0.85)"
        />
      )}
      <div
        className={cn(
          'relative z-10 h-full w-full overflow-hidden rounded-[inherit] bg-[var(--card)]',
          innerClassName
        )}
      >
        {children}
      </div>
    </div>
  );
};
