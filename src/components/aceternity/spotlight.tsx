import React from 'react';
import { cn } from '../../lib/utils';

export interface SpotlightProps {
  className?: string;
  fill?: string;
}

/**
 * Aceternity Spotlight — soft sweeping elliptical light for hero sections.
 */
export const Spotlight: React.FC<SpotlightProps> = ({ className, fill = 'rgba(120, 175, 255, 0.35)' }) => (
  <svg
    aria-hidden="true"
    className={cn(
      'ac-spotlight pointer-events-none absolute left-0 top-0 z-[1] h-[169%] w-[138%] lg:w-[84%] opacity-0 mix-blend-screen',
      className
    )}
    viewBox="0 0 3787 2842"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <g filter="url(#ac-spotlight-filter)">
      <ellipse
        cx="1924.71"
        cy="273.501"
        rx="1924.71"
        ry="273.501"
        transform="matrix(-0.822377 -0.568943 -0.568943 0.822377 3631.88 2291.09)"
        fill={fill}
        fillOpacity="0.32"
      />
    </g>
    <defs>
      <filter
        id="ac-spotlight-filter"
        x="0.860352"
        y="0.838989"
        width="3785.16"
        height="2840.26"
        filterUnits="userSpaceOnUse"
        colorInterpolationFilters="sRGB"
      >
        <feFlood floodOpacity="0" result="BackgroundImageFix" />
        <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
        <feGaussianBlur stdDeviation="151" result="effect1_foregroundBlur_1065_8" />
      </filter>
    </defs>
  </svg>
);

export default Spotlight;
