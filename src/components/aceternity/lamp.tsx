import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface LampBannerProps {
  children: React.ReactNode;
  className?: string;
  accent?: 'accent' | 'sky' | 'amber' | 'rose' | 'violet' | 'emerald';
  compact?: boolean;
}

const ACCENT_STOPS: Record<Exclude<NonNullable<LampBannerProps['accent']>, 'accent'>, { from: string; glow: string; bar: string }> = {
  sky: {
    from: 'from-sky-500/45',
    glow: 'bg-sky-400/25',
    bar: 'bg-sky-400/70',
  },
  amber: {
    from: 'from-amber-400/45',
    glow: 'bg-amber-400/22',
    bar: 'bg-amber-400/75',
  },
  rose: {
    from: 'from-rose-500/42',
    glow: 'bg-rose-400/20',
    bar: 'bg-rose-400/70',
  },
  violet: {
    from: 'from-violet-500/45',
    glow: 'bg-violet-400/24',
    bar: 'bg-violet-400/70',
  },
  emerald: {
    from: 'from-emerald-500/40',
    glow: 'bg-emerald-400/22',
    bar: 'bg-emerald-400/70',
  },
};

/**
 * Aceternity UI Lamp Banner — dual conic-gradient spotlight cones
 * inspired by ui.aceternity.com/components/lamp-effect.
 * Pure compositor transforms & opacity; respects reduced motion.
 */
export const LampBanner: React.FC<LampBannerProps> = ({
  children,
  className,
  accent = 'accent',
  compact = true,
}) => {
  const palette = accent === 'accent' ? null : ACCENT_STOPS[accent];

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl',
        compact ? 'pt-6 pb-4 px-4 sm:px-6' : 'pt-12 pb-8 px-6',
        className
      )}
    >
      {/* Left & right conic light cones */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden"
      >
        <motion.div
          initial={{ opacity: 0.35, scaleX: 0.65 }}
          animate={{ opacity: 0.85, scaleX: 1 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          style={{
            backgroundImage: palette
              ? 'conic-gradient(from 70deg at center top, var(--tw-gradient-stops))'
              : 'conic-gradient(from 70deg at center top, color-mix(in srgb, var(--brand-blue) 45%, transparent), transparent 65%)',
          }}
          className={cn(
            'absolute right-1/2 top-0 h-40 w-[26rem] origin-top-right blur-[2px]',
            palette && `bg-gradient-to-r ${palette.from} via-transparent to-transparent`
          )}
        />
        <motion.div
          initial={{ opacity: 0.35, scaleX: 0.65 }}
          animate={{ opacity: 0.85, scaleX: 1 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          style={{
            backgroundImage: palette
              ? 'conic-gradient(from 290deg at center top, var(--tw-gradient-stops))'
              : 'conic-gradient(from 290deg at center top, color-mix(in srgb, var(--brand-blue) 45%, transparent), transparent 65%)',
          }}
          className={cn(
            'absolute left-1/2 top-0 h-40 w-[26rem] origin-top-left blur-[2px]',
            palette && `bg-gradient-to-l ${palette.from} via-transparent to-transparent`
          )}
        />
        <div
          style={palette ? undefined : { backgroundColor: 'color-mix(in srgb, var(--brand-blue) 28%, transparent)' }}
          className={cn(
            'absolute left-1/2 -translate-x-1/2 -top-8 h-24 w-64 rounded-full blur-3xl opacity-80',
            palette?.glow
          )}
        />
        <motion.div
          initial={{ scaleX: 0.4, opacity: 0.4 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          style={palette ? undefined : { backgroundColor: 'var(--brand-accent-tint)' }}
          className={cn(
            'absolute left-1/2 -translate-x-1/2 top-0 h-[2px] w-48 sm:w-72 rounded-full origin-center',
            palette?.bar
          )}
        />
      </div>

      <div className="relative z-10">{children}</div>
    </div>
  );
};

LampBanner.displayName = 'LampBanner';
