import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

const FLAKES = [
  { left: '4%', size: 3, delay: 0, dur: 16, drift: 28, opacity: 0.45 },
  { left: '11%', size: 2, delay: 3.4, dur: 21, drift: -22, opacity: 0.35 },
  { left: '19%', size: 4, delay: 7.2, dur: 18, drift: 18, opacity: 0.32 },
  { left: '28%', size: 2.5, delay: 1.6, dur: 23, drift: -30, opacity: 0.4 },
  { left: '36%', size: 3, delay: 9.8, dur: 17, drift: 24, opacity: 0.28 },
  { left: '45%', size: 2, delay: 5.1, dur: 20, drift: -18, opacity: 0.36 },
  { left: '54%', size: 3.5, delay: 11.4, dur: 19, drift: 22, opacity: 0.3 },
  { left: '62%', size: 2, delay: 2.4, dur: 22, drift: -26, opacity: 0.38 },
  { left: '71%', size: 3.5, delay: 6.6, dur: 16.5, drift: 20, opacity: 0.34 },
  { left: '79%', size: 2.5, delay: 8.9, dur: 24, drift: -24, opacity: 0.4 },
  { left: '87%', size: 3, delay: 4.1, dur: 18.5, drift: 16, opacity: 0.3 },
  { left: '94%', size: 2, delay: 12.2, dur: 21.5, drift: -20, opacity: 0.36 },
];

/**
 * Ambient drifting ice dust layer for Frosted atmosphere.
 * Powered by Motion with transform/opacity-only keyframes and automatically
 * disabled under html.perf-lite (Echo Show / Chromebooks) and prefers-reduced-motion.
 */
export const FrostAmbientSnow: React.FC = React.memo(() => {
  const prefersReduced = useReducedMotion();
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
  const animate = !prefersReduced && !isPerfLite;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden select-none"
    >
      {animate &&
        FLAKES.map((f, i) => (
          <motion.span
            key={i}
            className="absolute top-0 rounded-full bg-white shadow-[0_0_6px_rgba(186,230,253,0.55)] will-change-transform dark:bg-sky-100/80"
            style={{
              left: f.left,
              width: f.size,
              height: f.size,
            }}
            initial={{ y: '-10vh', x: 0, opacity: 0 }}
            animate={{
              y: ['-10vh', '110vh'],
              x: [0, f.drift, -f.drift * 0.5, 0],
              opacity: [0, f.opacity, f.opacity, 0],
            }}
            transition={{
              duration: f.dur,
              delay: f.delay,
              repeat: Infinity,
              ease: 'linear',
              times: [0, 0.18, 0.84, 1],
            }}
          />
        ))}
    </div>
  );
});
