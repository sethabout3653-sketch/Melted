import React, { useCallback, useEffect, useRef } from 'react';
import { cn } from '../../lib/utils';

export interface GlowingEffectProps {
  /** Radial angle spread in degrees. */
  spread?: number;
  /** Disable pointer tracking (renders nothing). */
  disabled?: boolean;
  /** Activation distance from card bounds in px. */
  proximity?: number;
  /** Border ring thickness in px. */
  borderWidth?: number;
  /** Additional class names for the outer overlay. */
  className?: string;
}

/**
 * Aceternity UI GlowingEffect — subtle pointer-following conic rim highlight.
 * Uses CSS custom properties updated via rAF with zero React re-renders.
 */
export const GlowingEffect: React.FC<GlowingEffectProps> = ({
  spread = 42,
  disabled = false,
  proximity = 64,
  borderWidth = 1.5,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);
  const angleRef = useRef(0);

  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  const updatePointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const isInside =
        clientX >= rect.left - proximity &&
        clientX <= rect.right + proximity &&
        clientY >= rect.top - proximity &&
        clientY <= rect.bottom + proximity;

      el.style.setProperty('--glow-active', isInside ? '1' : '0');
      if (!isInside) return;

      const nextAngle = (Math.atan2(clientY - centerY, clientX - centerX) * 180) / Math.PI + 90;
      angleRef.current = nextAngle;
      el.style.setProperty('--glow-angle', `${nextAngle}deg`);
    },
    [proximity]
  );

  useEffect(() => {
    if (disabled || isPerfLite) return;

    const handleMove = (e: PointerEvent) => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(() => {
        updatePointer(e.clientX, e.clientY);
        frameRef.current = null;
      });
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handleMove);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [disabled, isPerfLite, updatePointer]);

  if (disabled || isPerfLite) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute -inset-px rounded-[inherit] transition-opacity duration-300',
        className
      )}
      style={
        {
          opacity: 'var(--glow-active, 0)',
          padding: `${borderWidth}px`,
          '--glow-angle': '0deg',
          '--glow-spread': `${spread}deg`,
          background:
            'conic-gradient(from calc(var(--glow-angle) - var(--glow-spread) / 2), transparent 0deg, rgba(56,189,248,0.85) calc(var(--glow-spread) * 0.35), rgba(129,140,248,0.85) calc(var(--glow-spread) * 0.65), transparent var(--glow-spread))',
          WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
        } as React.CSSProperties
      }
    />
  );
};

GlowingEffect.displayName = 'GlowingEffect';
