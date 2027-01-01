import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../lib/utils';

interface OrbitingCirclesProps {
  className?: string;
  duration?: number;
  delay?: number;
  radius?: number;
  size?: number;
  bgColor?: string;
  borderColor?: string;
  borderWidth?: number;
  orbitCount?: number;
}

/**
 * Orbiting circles animation with customizable parameters.
 */
export const OrbitingCircles: React.FC<OrbitingCirclesProps> = ({
  className,
  duration = 20,
  delay = 0,
  radius = 80,
  size = 10,
  bgColor = 'rgba(255, 255, 255, 0.2)',
  borderColor = 'rgba(255, 255, 255, 0.5)',
  borderWidth = 1,
  orbitCount = 3,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={containerRef}
      className={cn('relative w-64 h-64', className)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <motion.div
        className="absolute inset-0 flex items-center justify-center will-change-transform"
        animate={{ rotate: [0, 360] }}
        transition={{
          duration: isHovered ? duration * 0.6 : duration,
          repeat: Infinity,
          ease: 'linear',
        }}
      >
        {Array.from({ length: orbitCount }).map((_, index) => {
          const angle = (index / orbitCount) * 2 * Math.PI;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          const accentBg = bgColor === 'rgba(255, 255, 255, 0.2)'
            ? 'color-mix(in srgb, var(--brand-blue) 35%, transparent)'
            : bgColor;
          const accentBorder = borderColor === 'rgba(255, 255, 255, 0.5)'
            ? 'var(--brand-accent-tint)'
            : borderColor;

          return (
            <motion.div
              key={index}
              className="absolute rounded-full border will-change-transform"
              style={{
                width: size,
                height: size,
                backgroundColor: accentBg,
                borderColor: accentBorder,
                borderWidth,
                left: `calc(50% + ${x}px - ${size / 2}px)`,
                top: `calc(50% + ${y}px - ${size / 2}px)`,
              }}
              animate={{
                scale: [1, 1.18, 1],
                opacity: [0.75, 1, 0.75],
              }}
              transition={{
                duration: 3.2,
                delay: (index / orbitCount) * 1.4,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            />
          );
        })}
      </motion.div>

      <motion.div
        className="absolute inset-0 flex items-center justify-center"
        animate={{
          scale: isHovered ? 1.08 : 1,
        }}
        transition={{
          duration: 0.3,
          ease: [0.22, 1, 0.36, 1],
        }}
      >
        <div
          className="w-20 h-20 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-lg"
          style={{
            background: 'linear-gradient(135deg, var(--brand-blue), var(--brand-blue-hover))',
            boxShadow: '0 0 28px var(--brand-blue-glow)',
          }}
        >
          {orbitCount}
        </div>
      </motion.div>
    </div>
  );
};