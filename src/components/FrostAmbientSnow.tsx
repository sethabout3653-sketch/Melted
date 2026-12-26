import React from 'react';

const FLAKES = [
  { left: '4%', size: 3, delay: '0s', dur: '16s', drift: '28px', opacity: 0.45 },
  { left: '11%', size: 2, delay: '-4s', dur: '21s', drift: '-22px', opacity: 0.35 },
  { left: '19%', size: 4, delay: '-9s', dur: '18s', drift: '18px', opacity: 0.32 },
  { left: '28%', size: 2.5, delay: '-2s', dur: '23s', drift: '-30px', opacity: 0.4 },
  { left: '36%', size: 3, delay: '-12s', dur: '17s', drift: '24px', opacity: 0.28 },
  { left: '45%', size: 2, delay: '-6s', dur: '20s', drift: '-18px', opacity: 0.36 },
  { left: '54%', size: 3.5, delay: '-14s', dur: '19s', drift: '22px', opacity: 0.3 },
  { left: '62%', size: 2, delay: '-3s', dur: '22s', drift: '-26px', opacity: 0.38 },
  { left: '71%', size: 3.5, delay: '-8s', dur: '16.5s', drift: '20px', opacity: 0.34 },
  { left: '79%', size: 2.5, delay: '-11s', dur: '24s', drift: '-24px', opacity: 0.4 },
  { left: '87%', size: 3, delay: '-5s', dur: '18.5s', drift: '16px', opacity: 0.3 },
  { left: '94%', size: 2, delay: '-15s', dur: '21.5s', drift: '-20px', opacity: 0.36 },
];

/**
 * Pure-CSS ambient drifting ice dust layer for Frosted atmosphere.
 * Automatically hidden under html.perf-lite (Echo Show / Chromebooks) and prefers-reduced-motion.
 */
export const FrostAmbientSnow: React.FC = React.memo(() => (
  <div
    aria-hidden="true"
    className="frost-ambient-snow pointer-events-none fixed inset-0 z-[1] overflow-hidden select-none"
  >
    {FLAKES.map((f, i) => (
      <span
        key={i}
        className="frost-ambient-flake"
        style={
          {
            left: f.left,
            width: `${f.size}px`,
            height: `${f.size}px`,
            opacity: f.opacity,
            animationDuration: f.dur,
            animationDelay: f.delay,
            '--flake-drift': f.drift,
          } as React.CSSProperties
        }
      />
    ))}
  </div>
));
