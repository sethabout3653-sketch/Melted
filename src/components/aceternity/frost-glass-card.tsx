import React, { useRef, useCallback } from 'react';
import { cn } from '../../lib/utils';

interface FrostGlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Tint color for the pointer-tracking refraction glow. */
  refractionColor?: string;
  /** Radius of the refraction glow in px. */
  refractionSize?: number;
  /** Maximum 3D tilt in degrees (glass slab flex). */
  maxTilt?: number;
  /** Enable the diagonal sheen sweep on hover. */
  sheen?: boolean;
  children: React.ReactNode;
}

/**
 * Aceternity × Frosted GlassCard — a pane of frosted glass that tracks the pointer.
 *
 * Motion design: the card tilts like a real glass slab catching light (3D rotateX/rotateY
 * driven by CSS variables written directly to the DOM — zero React re-renders), a soft
 * refraction glow follows the cursor like light bending through ice, and a diagonal sheen
 * sweeps across on hover. All transform/opacity — locked 60fps.
 */
export const FrostGlassCard = React.forwardRef<HTMLDivElement, FrostGlassCardProps>(
  (
    {
      children,
      className,
      refractionColor = 'rgba(14, 165, 233, 0.14)',
      refractionSize = 300,
      maxTilt = 4.5,
      sheen = true,
      onPointerMove,
      onPointerEnter,
      onPointerLeave,
      ...props
    },
    ref
  ) => {
    const innerRef = useRef<HTMLDivElement | null>(null);
    const rafRef = useRef<number | null>(null);
    const coordsRef = useRef({ x: 0, y: 0 });

    const setRefs = useCallback(
      (node: HTMLDivElement | null) => {
        innerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref]
    );

    const handleMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        onPointerMove?.(e);
        if (document.documentElement.classList.contains('perf-lite')) return;
        const el = innerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        coordsRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        if (rafRef.current !== null) return;
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          const { x, y } = coordsRef.current;
          const px = x / Math.max(1, rect.width) - 0.5;
          const py = y / Math.max(1, rect.height) - 0.5;
          el.style.setProperty('--mx', `${x}px`);
          el.style.setProperty('--my', `${y}px`);
          el.style.setProperty('--tilt-rx', `${(-py * maxTilt * 2).toFixed(2)}deg`);
          el.style.setProperty('--tilt-ry', `${(px * maxTilt * 2).toFixed(2)}deg`);
        });
      },
      [maxTilt, onPointerMove]
    );

    const handleEnter = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        onPointerEnter?.(e);
        const el = innerRef.current;
        if (!el || document.documentElement.classList.contains('perf-lite')) return;
        el.style.setProperty('--refract-op', '1');
        el.style.setProperty('--tilt-on', '1');
      },
      [onPointerEnter]
    );

    const handleLeave = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        onPointerLeave?.(e);
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        const el = innerRef.current;
        if (!el) return;
        el.style.setProperty('--refract-op', '0');
        el.style.setProperty('--tilt-rx', '0deg');
        el.style.setProperty('--tilt-ry', '0deg');
        el.style.setProperty('--tilt-on', '0');
      },
      [onPointerLeave]
    );

    return (
      <div
        ref={setRefs}
        onPointerMove={handleMove}
        onPointerEnter={handleEnter}
        onPointerLeave={handleLeave}
        style={
          {
            '--mx': '50%',
            '--my': '50%',
            '--tilt-rx': '0deg',
            '--tilt-ry': '0deg',
            '--refract-op': '0',
            '--tilt-on': '0',
            transform:
              'perspective(1100px) rotateX(var(--tilt-rx)) rotateY(var(--tilt-ry)) translateZ(0)',
            transition: 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)',
            willChange: 'transform',
          } as React.CSSProperties
        }
        className={cn(
          'relative overflow-hidden rounded-2xl frost-glass group/fglass',
          className
        )}
        {...props}
      >
        {/* Pointer-tracking refraction glow — light bending through ice */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-500 ease-out"
          style={{
            opacity: 'var(--refract-op)',
            background: `radial-gradient(${refractionSize}px circle at var(--mx) var(--my), ${refractionColor}, transparent 70%)`,
          }}
        />

        {/* Diagonal sheen sweep — like sunlight refracting across frost */}
        {sheen && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-1/2 -translate-x-[160%] skew-x-[-20deg] transition-transform duration-700 ease-out group-hover/fglass:translate-x-[360%] will-change-transform"
            style={{
              background:
                'linear-gradient(90deg, transparent, rgba(255,255,255,0.12) 40%, rgba(255,255,255,0.3) 50%, rgba(255,255,255,0.12) 60%, transparent)',
            }}
          />
        )}

        <div className="relative z-20 h-full w-full">{children}</div>
      </div>
    );
  }
);

FrostGlassCard.displayName = 'FrostGlassCard';
