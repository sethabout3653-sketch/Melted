import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface RippleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  rippleColor?: string;
  /** Skip default solid button surface/padding so cards and custom list rows keep their own colors and layout. */
  bare?: boolean;
  /** Optional class for the inner content wrapper sitting above the ripple layer. */
  contentClassName?: string;
}

interface RippleItem {
  id: number;
  x: number;
  y: number;
  size: number;
}

/**
 * Animate UI RippleButton — tactile button with expanding GPU-only ripple from pointer origin.
 */
export const RippleButton: React.FC<RippleButtonProps> = ({
  children,
  className,
  contentClassName,
  bare = false,
  rippleColor = 'rgba(255, 255, 255, 0.35)',
  onClick,
  type = 'button',
  ...props
}) => {
  const [ripples, setRipples] = useState<RippleItem[]>([]);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.4;
    const id = Date.now() + Math.random();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setRipples((prev) => [...prev.slice(-3), { id, x, y, size }]);
    onClick?.(e);
  };

  return (
    <button
      type={type}
      onClick={handleClick}
      className={cn(
        'relative overflow-hidden cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.985] transition-transform',
        !bare &&
          'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 transition-colors',
        className
      )}
      {...props}
    >
      <span
        className={cn(
          'relative z-10',
          !bare && 'inline-flex items-center gap-2',
          bare && 'block w-full h-full',
          contentClassName
        )}
      >
        {children}
      </span>
      <AnimatePresence>
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            aria-hidden="true"
            initial={{ scale: 0, opacity: 0.6 }}
            animate={{ scale: 1, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            onAnimationComplete={() =>
              setRipples((prev) => prev.filter((item) => item.id !== r.id))
            }
            className="pointer-events-none absolute rounded-full will-change-transform"
            style={{
              left: r.x - r.size / 2,
              top: r.y - r.size / 2,
              width: r.size,
              height: r.size,
              backgroundColor: rippleColor,
            }}
          />
        ))}
      </AnimatePresence>
    </button>
  );
};

RippleButton.displayName = 'RippleButton';
