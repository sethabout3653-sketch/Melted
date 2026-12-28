import React, { useMemo } from 'react';
import { cn } from '../../lib/utils';

interface FrostParticlesProps {
  /** Number of drifting crystals. Keep ≤ 18 for 60fps. */
  count?: number;
  /** Class for the positioning context (needs `absolute` + a parent with size). */
  className?: string;
  /** Base color for the crystals. */
  color?: string;
}

/**
 * Aceternity × Frosted Particles — ambient ice crystals that drift and sway
 * like dust motes caught in winter light.
 *
 * Motion design: every particle gets its own randomized duration, delay, drift
 * distance, and sway so nothing moves in lockstep (the anti-robotic principle).
 * Pure CSS keyframes on transform/opacity — zero JS per frame.
 */
export const FrostParticles: React.FC<FrostParticlesProps> = ({
  count = 10,
  className,
  color = 'rgba(255,255,255,0.9)',
}) => {
  const particles = useMemo(() => {
    const rng = (min: number, max: number) => min + Math.random() * (max - min);
    return Array.from({ length: Math.max(1, Math.min(count, 18)) }, (_, i) => ({
      id: i,
      size: rng(2, 5),
      left: rng(2, 96),
      duration: rng(11, 24),
      delay: -rng(0, 20),
      drift: rng(-40, 60),
      sway: rng(8, 20),
      opacity: rng(0.25, 0.7),
    }));
  }, [count]);

  if (typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite')) {
    return null;
  }

  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      {particles.map((p) => (
        <span
          key={p.id}
          className="absolute rounded-full will-change-transform"
          style={
            {
              width: p.size,
              height: p.size,
              left: `${p.left}%`,
              top: '-8px',
              background: `radial-gradient(circle, ${color} 0%, transparent 72%)`,
              opacity: p.opacity,
              animation: `frostParticleDrift ${p.duration}s linear ${p.delay}s infinite`,
              '--p-opacity': `${p.opacity}`,
              '--p-drift': `${p.drift}px`,
              '--p-sway': `${p.sway}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

FrostParticles.displayName = 'FrostParticles';
