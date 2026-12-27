import React, { useCallback, useRef } from 'react';
import { cn } from '../../lib/utils';

export interface CometCardProps extends React.HTMLAttributes<HTMLDivElement> {
  rotateDepth?: number;
  translateDepth?: number;
  children: React.ReactNode;
}

/**
 * Aceternity Comet Card: smooth GPU-driven 3D perspective tilt with subtle comet sheen.
 */
export const CometCard: React.FC<CometCardProps> = ({
  rotateDepth = 10,
  translateDepth = 10,
  className,
  children,
  onPointerMove,
  onPointerLeave,
  ...props
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const coordsRef = useRef({ rx: 0, ry: 0, tx: 0, ty: 0, gx: 50, gy: 50, active: false });

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerMove?.(e);
      if (document.documentElement.classList.contains('perf-lite')) return;
      const el = cardRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
      const py = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
      coordsRef.current = {
        rx: -py * rotateDepth,
        ry: px * rotateDepth,
        tx: px * translateDepth,
        ty: py * translateDepth,
        gx: (px + 0.5) * 100,
        gy: (py + 0.5) * 100,
        active: true,
      };
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const c = coordsRef.current;
        el.style.setProperty('--cc-rx', `${c.rx.toFixed(2)}deg`);
        el.style.setProperty('--cc-ry', `${c.ry.toFixed(2)}deg`);
        el.style.setProperty('--cc-tx', `${c.tx.toFixed(1)}px`);
        el.style.setProperty('--cc-ty', `${c.ty.toFixed(1)}px`);
        el.style.setProperty('--cc-gx', `${c.gx.toFixed(1)}%`);
        el.style.setProperty('--cc-gy', `${c.gy.toFixed(1)}%`);
        el.style.setProperty('--cc-glare', c.active ? '0.16' : '0');
      });
    },
    [rotateDepth, translateDepth, onPointerMove]
  );

  const handleLeave = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerLeave?.(e);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const el = cardRef.current;
      if (!el) return;
      el.style.setProperty('--cc-rx', '0deg');
      el.style.setProperty('--cc-ry', '0deg');
      el.style.setProperty('--cc-tx', '0px');
      el.style.setProperty('--cc-ty', '0px');
      el.style.setProperty('--cc-glare', '0');
    },
    [onPointerLeave]
  );

  return (
    <div style={{ perspective: 1000 }} className="w-full">
      <div
        ref={cardRef}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        style={
          {
            '--cc-rx': '0deg',
            '--cc-ry': '0deg',
            '--cc-tx': '0px',
            '--cc-ty': '0px',
            '--cc-gx': '50%',
            '--cc-gy': '50%',
            '--cc-glare': '0',
            transform:
              'rotateX(var(--cc-rx)) rotateY(var(--cc-ry)) translate3d(var(--cc-tx), var(--cc-ty), 0)',
            transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'transform',
          } as React.CSSProperties
        }
        className={cn(
          'relative rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/80 dark:bg-zinc-900/80 shadow-lg overflow-hidden',
          className
        )}
        {...props}
      >
        {children}
        <div
          aria-hidden="true"
          style={{
            opacity: 'var(--cc-glare)',
            background:
              'radial-gradient(280px circle at var(--cc-gx) var(--cc-gy), rgba(255,255,255,0.75), rgba(255,255,255,0.12) 45%, transparent 72%)',
            transition: 'opacity 200ms ease',
          }}
          className="pointer-events-none absolute inset-0 mix-blend-overlay"
        />
      </div>
    </div>
  );
};
