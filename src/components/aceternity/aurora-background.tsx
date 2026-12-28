import React from 'react';
import { cn } from '../../lib/utils';

export interface AuroraBackgroundProps {
  children: React.ReactNode;
  className?: string;
  showRadialGradient?: boolean;
}

/**
 * Aceternity UI AuroraBackground — subtle layered winter aurora wash.
 * Pure compositor-friendly CSS gradients; falls back to static ambient tint in `perf-lite`.
 */
export const AuroraBackground: React.FC<AuroraBackgroundProps> = ({
  children,
  className,
  showRadialGradient = true,
}) => {
  return (
    <div
      className={cn(
        'relative flex flex-col overflow-hidden bg-neutral-50 text-neutral-900 dark:bg-[#09090b] dark:text-neutral-50',
        className
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -inset-[12px] opacity-40 dark:opacity-35',
          '[--aurora-light:repeating-linear-gradient(100deg,#38bdf8_10%,#818cf8_20%,#a5f3fc_30%,#60a5fa_40%)]',
          '[--aurora-dark:repeating-linear-gradient(100deg,#0284c7_10%,#4f46e5_20%,#0ea5e9_30%,#1d4ed8_40%)]',
          '[background-image:var(--aurora-light)] dark:[background-image:var(--aurora-dark)]',
          '[background-size:260%_180%] blur-[48px] will-change-transform',
          'motion-safe:animate-[frostAuroraDrift_28s_ease-in-out_infinite_alternate]',
          showRadialGradient &&
            '[mask-image:radial-gradient(ellipse_at_80%_0%,black_15%,transparent_72%)]'
        )}
      />
      <div className="relative z-10 flex-1">{children}</div>
    </div>
  );
};

AuroraBackground.displayName = 'AuroraBackground';
