import React, { useState } from 'react';
import { motion, useMotionTemplate, useMotionValue } from 'motion/react';
import { cn } from '../../lib/utils';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function generateMatrix(len = 480): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
  }
  return out;
}

export interface EvervaultCardProps {
  text?: string;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Aceternity UI — EvervaultCard
 * Interactive card that reveals an encrypted character matrix and soft gradient under the pointer.
 */
export const EvervaultCard: React.FC<EvervaultCardProps> = ({ text, children, className }) => {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const [matrix, setMatrix] = useState(() => generateMatrix(420));

  const maskImage = useMotionTemplate`radial-gradient(200px at ${mouseX}px ${mouseY}px, white, transparent)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { left, top } = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - left);
    mouseY.set(e.clientY - top);
    setMatrix(generateMatrix(420));
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className={cn(
        'group/evervault relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/60 flex items-center justify-center p-4',
        className
      )}
    >
      <div className="pointer-events-none absolute inset-0 rounded-2xl [mask-image:linear-gradient(white,transparent)] opacity-0 group-hover/evervault:opacity-60 transition-opacity duration-300" />
      <motion.div
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 group-hover/evervault:opacity-100 backdrop-blur-xl transition-opacity duration-300"
        style={{
          maskImage,
          WebkitMaskImage: maskImage,
          backgroundImage:
            'linear-gradient(120deg, color-mix(in srgb, var(--brand-blue) 42%, transparent), color-mix(in srgb, var(--brand-accent-tint) 32%, transparent), color-mix(in srgb, var(--brand-blue-hover) 36%, transparent))',
        }}
      />
      <motion.div
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 mix-blend-overlay group-hover/evervault:opacity-100 transition-opacity duration-300"
        style={{ maskImage, WebkitMaskImage: maskImage }}
      >
        <p className="absolute inset-x-0 top-0 p-2 text-[10px] leading-tight font-mono font-bold break-words text-white/90 select-none">
          {matrix}
        </p>
      </motion.div>
      <div className="relative z-10 flex items-center justify-center">
        {children ?? (
          <span className="text-lg font-semibold tracking-tight text-white">{text}</span>
        )}
      </div>
    </div>
  );
};
