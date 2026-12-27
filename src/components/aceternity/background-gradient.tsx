import React from 'react';
import { cn } from '../../lib/utils';

/**
 * Aceternity BackgroundGradient: serene multi-stop ambient hairline frame around key OS widgets.
 */
export const BackgroundGradient: React.FC<{
  children?: React.ReactNode;
  className?: string;
  containerClassName?: string;
  active?: boolean;
}> = ({ children, className, containerClassName, active = true }) => {
  return (
    <div
      className={cn(
        'relative p-[1px] rounded-2xl overflow-hidden',
        containerClassName
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300',
          active ? 'opacity-100' : 'opacity-40'
        )}
        style={{
          background:
            'radial-gradient(circle at 0% 100%, color-mix(in srgb, var(--brand-blue) 55%, transparent), transparent 55%), radial-gradient(circle at 100% 0%, rgba(99,102,241,0.5), transparent 55%), radial-gradient(circle at 100% 100%, rgba(14,165,233,0.4), transparent 55%), radial-gradient(circle at 0% 0%, rgba(56,189,248,0.38), transparent 55%)',
        }}
      />
      <div
        className={cn(
          'relative z-10 rounded-[calc(1rem-1px)] bg-white/90 dark:bg-[#13151d]/92 backdrop-blur-xl',
          className
        )}
      >
        {children}
      </div>
    </div>
  );
};
