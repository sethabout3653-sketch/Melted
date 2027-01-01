import React from 'react';
import { cn } from '../../lib/utils';

export interface BackgroundBeamsProps {
  className?: string;
}

const BEAM_PATHS = [
  'M-120 -60C60 120 260 220 520 260C780 300 1020 390 1280 560',
  'M-80 20C110 180 320 260 580 300C840 340 1080 430 1320 600',
  'M-160 110C40 240 240 310 500 340C760 370 1000 460 1260 640',
  'M120 -120C280 60 470 150 720 190C970 230 1160 320 1380 470',
];

/**
 * Aceternity UI BackgroundBeams — calm, lightweight SVG light beams with subtle
 * CSS gradient flow. Zero JS loops and automatically hidden in `perf-lite`.
 */
export const BackgroundBeams: React.FC<BackgroundBeamsProps> = ({ className }) => {
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  if (isPerfLite) return null;

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden select-none',
        className
      )}
    >
      <svg
        viewBox="0 0 1200 600"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full opacity-55"
      >
        <defs>
          <linearGradient id="aceternity-beam-a" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--brand-blue, #38bdf8)" stopOpacity="0" />
            <stop offset="45%" stopColor="var(--brand-accent-tint, #7dd3fc)" stopOpacity="0.48" />
            <stop offset="70%" stopColor="var(--brand-blue, #0ea5e9)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--brand-blue, #0ea5e9)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="aceternity-beam-b" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>
        {BEAM_PATHS.map((d, idx) => (
          <path
            key={idx}
            d={d}
            stroke={idx % 2 === 0 ? 'url(#aceternity-beam-a)' : 'url(#aceternity-beam-b)'}
            strokeWidth={idx === 0 ? 1.6 : 1.1}
            strokeLinecap="round"
            opacity={0.35 + (idx % 2) * 0.25}
          />
        ))}
      </svg>
    </div>
  );
};

BackgroundBeams.displayName = 'BackgroundBeams';
