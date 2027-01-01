import React, { useState, useRef, useCallback } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface TextRevealCardProps {
  text: string;
  revealText: string;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Aceternity UI TextRevealCard — interactive pointer-scrub card that smoothly
 * unveils a warm secondary message as you glide across it.
 */
export const TextRevealCard: React.FC<TextRevealCardProps> = ({
  text,
  revealText,
  children,
  className,
}) => {
  const [widthPercent, setWidthPercent] = useState(0);
  const [active, setActive] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handleMove = useCallback((clientX: number) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relative = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setWidthPercent(relative * 100);
  }, []);

  return (
    <div
      ref={cardRef}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => {
        setActive(false);
        setWidthPercent(0);
      }}
      onMouseMove={(e) => handleMove(e.clientX)}
      onTouchStart={() => setActive(true)}
      onTouchEnd={() => {
        setActive(false);
        setWidthPercent(0);
      }}
      onTouchMove={(e) => {
        if (e.touches[0]) handleMove(e.touches[0].clientX);
      }}
      className={cn(
        'relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 select-none cursor-ew-resize',
        className
      )}
    >
      {children}
      <div className="relative flex items-center min-h-[3.25rem] overflow-hidden mt-2">
        <motion.div
          animate={{
            clipPath: `inset(0 ${100 - widthPercent}% 0 0)`,
            opacity: active ? 1 : 0,
          }}
          transition={{ duration: active ? 0.06 : 0.35, ease: 'easeOut' }}
          className="absolute inset-0 z-20 flex items-center bg-[var(--card)] will-change-[clip-path]"
        >
          <p className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--brand-blue)] truncate">
            {revealText}
          </p>
        </motion.div>
        <p className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--muted-foreground)]/65 truncate">
          {text}
        </p>
      </div>
    </div>
  );
};

TextRevealCard.displayName = 'TextRevealCard';
