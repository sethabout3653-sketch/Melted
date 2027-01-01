import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface BackgroundBeamsProps {
  className?: string;
}

const BEAM_PATHS = [
  'M-380 -189C-380 -189 -312 216 248 200C691 188 572 -407 248 -407C-100 -407 -252 229 248 200',
  'M-380 -189C-380 -189 -220 248 312 200C756 160 560 -380 248 -380C-80 -380 -200 210 312 200',
  'M-380 -189C-380 -189 -180 280 380 204C820 140 600 -360 248 -360C-60 -360 -160 200 380 204',
  'M-380 -189C-380 -189 -140 300 440 190C860 110 640 -330 248 -330C-40 -330 -110 190 440 190',
  'M-380 -189C-380 -189 -100 320 500 180C900 80 660 -300 248 -300C-20 -300 -70 170 500 180',
  'M-380 -189C-380 -189 -60 340 560 170C940 40 680 -270 248 -270C0 -270 -30 150 560 170',
];

/**
 * Aceternity BackgroundBeams — animated SVG beams that sweep across empty states,
 * hero banners and dialogs. Hidden automatically in perf-lite mode.
 */
export const BackgroundBeams: React.FC<BackgroundBeamsProps> = ({ className }) => {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_80%)]',
        className
      )}
    >
      <svg
        className="h-full w-full"
        viewBox="0 0 696 316"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ac-beam-gradient" x1="0" y1="0" x2="1" y2="0">
            <stop stopColor="var(--brand-blue, #0a84ff)" stopOpacity="0" />
            <stop offset="0.4" stopColor="var(--brand-blue, #0a84ff)" stopOpacity="0.7" />
            <stop offset="0.7" stopColor="#a855f7" stopOpacity="0.8" />
            <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
          </linearGradient>
        </defs>

        {BEAM_PATHS.map((d, i) => (
          <motion.path
            key={i}
            d={d}
            stroke="url(#ac-beam-gradient)"
            strokeWidth={i % 2 === 0 ? 0.9 : 0.6}
            strokeOpacity={0.55}
            initial={{ pathLength: 0, pathOffset: 0 }}
            animate={{ pathLength: [0, 1, 1], pathOffset: [0, 0, 1] }}
            transition={{
              duration: 5 + i * 0.7,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: i * 0.55,
            }}
          />
        ))}
      </svg>
    </div>
  );
};

export default BackgroundBeams;
