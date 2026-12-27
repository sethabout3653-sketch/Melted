import React, { useRef, useCallback } from 'react';
import { cn } from '../../lib/utils';

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  spotlightColor?: string;
  spotlightSize?: number;
  borderGlow?: boolean;
  disableOnPerfLite?: boolean;
}

/**
 * 60 FPS interactive spotlight card: tracks pointer via RAF-throttled CSS vars
 * directly on the DOM node (zero React re-renders on pointermove!).
 */
export const SpotlightCard = React.forwardRef<HTMLDivElement, SpotlightCardProps>(
  (
    {
      children,
      className,
      spotlightColor = 'rgba(10, 132, 255, 0.12)',
      spotlightSize = 280,
      borderGlow = true,
      disableOnPerfLite = true,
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
        if (disableOnPerfLite && document.documentElement.classList.contains('perf-lite')) return;
        const el = innerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        coordsRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        if (rafRef.current !== null) return;
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          el.style.setProperty('--mx', `${coordsRef.current.x}px`);
          el.style.setProperty('--my', `${coordsRef.current.y}px`);
        });
      },
      [disableOnPerfLite, onPointerMove]
    );

    const handleEnter = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        onPointerEnter?.(e);
        innerRef.current?.style.setProperty('--spot-op', '1');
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
        innerRef.current?.style.setProperty('--spot-op', '0');
      },
      [onPointerLeave]
    );

    return (
      <div
        ref={setRefs}
        onPointerMove={handleMove}
        onPointerEnter={handleEnter}
        onPointerLeave={handleLeave}
        className={cn(
          'relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition-[border-color,transform] duration-200',
          borderGlow && 'hover:border-[var(--brand-blue)]/35',
          className
        )}
        {...props}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
          style={{
            opacity: 'var(--spot-op, 0)',
            background: `radial-gradient(${spotlightSize}px circle at var(--mx, 50%) var(--my, 50%), ${spotlightColor}, transparent 68%)`,
          }}
        />
        <div className="relative z-10 h-full w-full">{children}</div>
      </div>
    );
  }
);

SpotlightCard.displayName = 'SpotlightCard';
