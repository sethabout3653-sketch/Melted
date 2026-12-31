import React, { useRef, useCallback } from 'react';
import { cn } from '../../lib/utils';

interface GlareCardProps extends React.HTMLAttributes<HTMLDivElement> {
  maxTilt?: number;
  glareOpacity?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * 60 FPS Aceternity Glare Card.
 * Tracks pointer via RAF-throttled CSS variables and GPU 3D transform with zero React re-renders.
 */
export const GlareCard: React.FC<GlareCardProps> = ({
  maxTilt = 6,
  glareOpacity = 0.22,
  className,
  children,
  onPointerMove,
  onPointerEnter,
  onPointerLeave,
  ...props
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const nextRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerMove?.(e);
      if (document.documentElement.classList.contains('perf-lite')) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / Math.max(1, rect.width);
      const py = (e.clientY - rect.top) / Math.max(1, rect.height);
      nextRef.current = {
        rx: (0.5 - py) * maxTilt * 2,
        ry: (px - 0.5) * maxTilt * 2,
        gx: px * 100,
        gy: py * 100,
      };
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const { rx, ry, gx, gy } = nextRef.current;
        el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
        el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        el.style.setProperty('--gx', `${gx.toFixed(1)}%`);
        el.style.setProperty('--gy', `${gy.toFixed(1)}%`);
      });
    },
    [maxTilt, onPointerMove]
  );

  const handleEnter = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerEnter?.(e);
      if (document.documentElement.classList.contains('perf-lite')) return;
      const el = ref.current;
      if (!el) return;
      el.style.willChange = 'transform';
      el.style.setProperty('--glare-op', String(glareOpacity));
    },
    [glareOpacity, onPointerEnter]
  );

  const handleLeave = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerLeave?.(e);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const el = ref.current;
      if (!el) return;
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
      el.style.setProperty('--glare-op', '0');
      el.style.willChange = 'auto';
    },
    [onPointerLeave]
  );

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      style={
        {
          '--rx': '0deg',
          '--ry': '0deg',
          '--gx': '50%',
          '--gy': '50%',
          '--glare-op': '0',
          transform: 'perspective(900px) rotateX(var(--rx)) rotateY(var(--ry))',
          transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        } as React.CSSProperties
      }
      className={cn('relative overflow-hidden rounded-xl', className)}
      {...props}
    >
      {children}
      <div
        aria-hidden="true"
        style={{
          opacity: 'var(--glare-op)',
          background:
            'radial-gradient(220px circle at var(--gx) var(--gy), rgba(255,255,255,0.65), rgba(255,255,255,0.08) 42%, transparent 72%)',
          transition: 'opacity 200ms ease',
        }}
        className="pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-overlay"
      />
    </div>
  );
};
