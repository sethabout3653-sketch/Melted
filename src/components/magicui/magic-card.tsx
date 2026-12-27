import React, { useRef, useCallback } from 'react';
import { cn } from '../../lib/utils';

interface MagicCardProps extends React.HTMLAttributes<HTMLDivElement> {
  gradientSize?: number;
  gradientColor?: string;
  gradientOpacity?: number;
}

/**
 * 60 FPS interactive MagicCard with RAF-throttled CSS-var spotlight (zero React re-renders).
 */
export const MagicCard: React.FC<MagicCardProps> = ({
  children,
  className,
  gradientSize = 240,
  gradientColor = 'var(--brand-blue)',
  gradientOpacity = 0.14,
  onPointerMove,
  onPointerEnter,
  onPointerLeave,
  ...props
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const posRef = useRef({ x: 0, y: 0 });

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerMove?.(e);
      const el = ref.current;
      if (!el || document.documentElement.classList.contains('perf-lite')) return;
      const rect = el.getBoundingClientRect();
      posRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        el.style.setProperty('--mx', `${posRef.current.x}px`);
        el.style.setProperty('--my', `${posRef.current.y}px`);
      });
    },
    [onPointerMove]
  );

  const handleEnter = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerEnter?.(e);
      ref.current?.style.setProperty('--mc-op', String(gradientOpacity));
    },
    [gradientOpacity, onPointerEnter]
  );

  const handleLeave = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerLeave?.(e);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ref.current?.style.setProperty('--mc-op', '0');
    },
    [onPointerLeave]
  );

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      className={cn(
        'relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition-colors duration-200 hover:border-[var(--foreground)]/25',
        className
      )}
      {...props}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: 'var(--mc-op, 0)',
          background: `radial-gradient(${gradientSize}px circle at var(--mx, 50%) var(--my, 50%), ${gradientColor}, transparent 72%)`,
        }}
      />
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  );
};
