import React, { useRef, useCallback } from 'react';
import { cn } from '../../lib/utils';

interface GlowingInputWrapperProps {
  children: React.ReactNode;
  className?: string;
  radius?: number;
}

/**
 * 60 FPS interactive cursor-lit input wrapper (RAF CSS vars, zero React re-renders).
 */
export const GlowingInputWrapper: React.FC<GlowingInputWrapperProps> = ({
  children,
  className,
  radius = 120,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const posRef = useRef({ x: 0, y: 0 });

  const handleMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || document.documentElement.classList.contains('perf-lite')) return;
    const rect = el.getBoundingClientRect();
    posRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      el.style.setProperty('--gx', `${posRef.current.x}px`);
      el.style.setProperty('--gy', `${posRef.current.y}px`);
    });
  }, []);

  const handleEnter = useCallback(() => {
    ref.current?.style.setProperty('--glow-op', '1');
  }, []);

  const handleLeave = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    ref.current?.style.setProperty('--glow-op', '0');
  }, []);

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      className={cn(
        'relative rounded-lg p-[1px] transition-shadow duration-200 focus-within:ring-2 focus-within:ring-[var(--brand-blue)]/30',
        className
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-200"
        style={{
          opacity: 'var(--glow-op, 0)',
          background: `radial-gradient(${radius}px circle at var(--gx, 50%) var(--gy, 50%), color-mix(in srgb, var(--brand-blue) 55%, transparent), transparent 70%)`,
        }}
      />
      <div className="relative z-10 rounded-[inherit]">{children}</div>
    </div>
  );
};
