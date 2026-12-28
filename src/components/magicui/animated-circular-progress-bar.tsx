import React from 'react';
import { cn } from '../../lib/utils';

export interface AnimatedCircularProgressBarProps {
  value: number;
  min?: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  primaryColor?: string;
  trackColor?: string;
  showValue?: boolean;
  className?: string;
}

/**
 * Magic UI AnimatedCircularProgressBar — clean GPU-smoothed SVG ring indicator.
 */
export const AnimatedCircularProgressBar: React.FC<AnimatedCircularProgressBarProps> = ({
  value,
  min = 0,
  max = 100,
  size = 64,
  strokeWidth = 6,
  primaryColor = 'var(--brand-blue, #3b82f6)',
  trackColor = 'currentColor',
  showValue = true,
  className,
}) => {
  const safeMax = max === min ? min + 1 : max;
  const pct = Math.min(100, Math.max(0, ((value - min) / (safeMax - min)) * 100));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct / 100);

  return (
    <div
      role="progressbar"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className={cn('relative inline-flex items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeOpacity={0.14}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={primaryColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      {showValue && (
        <span className="absolute text-xs font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
          {Math.round(pct)}%
        </span>
      )}
    </div>
  );
};

AnimatedCircularProgressBar.displayName = 'AnimatedCircularProgressBar';
