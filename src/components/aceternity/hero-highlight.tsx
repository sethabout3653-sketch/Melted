import React, { useCallback } from 'react';
import { motion, useMotionTemplate, useMotionValue } from 'motion/react';
import { cn } from '../../lib/utils';

export interface HeroHighlightProps {
  children: React.ReactNode;
  className?: string;
  containerClassName?: string;
  dotColor?: string;
  spotlightColor?: string;
}

/**
 * Aceternity UI HeroHighlight — interactive radial dot-grid spotlight
 * tracking the pointer with useMotionValue + useMotionTemplate (60fps, zero React re-renders).
 */
export const HeroHighlight: React.FC<HeroHighlightProps> = ({
  children,
  className,
  containerClassName,
  dotColor = 'color-mix(in srgb, var(--brand-blue) 42%, transparent)',
  spotlightColor = 'color-mix(in srgb, var(--brand-blue) 14%, transparent)',
}) => {
  const mouseX = useMotionValue(-300);
  const mouseY = useMotionValue(-300);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const { left, top } = e.currentTarget.getBoundingClientRect();
      mouseX.set(e.clientX - left);
      mouseY.set(e.clientY - top);
    },
    [mouseX, mouseY]
  );

  const handleMouseLeave = useCallback(() => {
    mouseX.set(-300);
    mouseY.set(-300);
  }, [mouseX, mouseY]);

  const maskImage = useMotionTemplate`radial-gradient(220px circle at ${mouseX}px ${mouseY}px, black 0%, transparent 100%)`;
  const glowBg = useMotionTemplate`radial-gradient(320px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 75%)`;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn('relative group/highlight overflow-hidden', containerClassName)}
    >
      {/* Subtle static dot field */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.22]"
        style={{
          backgroundImage: 'radial-gradient(circle, currentColor 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />
      {/* Cursor-revealed glowing dot layer */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 group-hover/highlight:opacity-100 transition-opacity duration-200"
        style={{
          backgroundImage: `radial-gradient(circle, ${dotColor} 1.25px, transparent 1.25px)`,
          backgroundSize: '20px 20px',
          WebkitMaskImage: maskImage,
          maskImage,
        }}
      />
      {/* Soft radial wash */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 group-hover/highlight:opacity-100 transition-opacity duration-300"
        style={{ backgroundImage: glowBg }}
      />
      <div className={cn('relative z-10', className)}>{children}</div>
    </div>
  );
};

HeroHighlight.displayName = 'HeroHighlight';

export const Highlight: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => {
  return (
    <motion.span
      initial={{ backgroundSize: '0% 100%' }}
      animate={{ backgroundSize: '100% 100%' }}
      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1], delay: 0.12 }}
      style={{
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'left center',
        backgroundImage:
          'linear-gradient(90deg, color-mix(in srgb, var(--brand-blue) 22%, transparent), color-mix(in srgb, var(--brand-accent-tint) 18%, transparent))',
      }}
      className={cn('relative inline-block px-1.5 py-0.5 rounded-md', className)}
    >
      {children}
    </motion.span>
  );
};

Highlight.displayName = 'Highlight';
