import React from 'react';

const FLAKES = [
  { left: '4%', size: 3, delay: 0, dur: 16, drift: 28, opacity: 0.45 },
  { left: '19%', size: 4, delay: 7.2, dur: 18, drift: 18, opacity: 0.32 },
  { left: '36%', size: 3, delay: 9.8, dur: 17, drift: 24, opacity: 0.28 },
  { left: '54%', size: 3.5, delay: 11.4, dur: 19, drift: 22, opacity: 0.3 },
  { left: '71%', size: 3.5, delay: 6.6, dur: 16.5, drift: 20, opacity: 0.34 },
  { left: '87%', size: 3, delay: 4.1, dur: 18.5, drift: 16, opacity: 0.3 },
];

/**
 * Pure CSS compositor-only ambient ice dust layer (0% JS CPU cost).
 */
export const FrostAmbientSnow: React.FC = React.memo(() => {
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
  if (isPerfLite) return null;

  return (
    <div
      aria-hidden="true"
      className="frost-ambient-snow pointer-events-none fixed inset-0 z-[1] overflow-hidden select-none"
    >
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="absolute top-0 rounded-full bg-white dark:bg-sky-100/80"
          style={
            {
              left: f.left,
              width: f.size,
              height: f.size,
              opacity: 0,
              '--p-opacity': f.opacity,
              '--p-drift': `${f.drift}px`,
              '--p-sway': `${f.drift * 0.4}px`,
              animation: `frostParticleDrift ${f.dur}s linear ${f.delay}s infinite`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
});
