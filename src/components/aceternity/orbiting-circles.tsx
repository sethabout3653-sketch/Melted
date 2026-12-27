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
        className="absolute inset-0 flex items-center justify-center"
        animate={{
          rotate: isHovered ? 360 : 0,
        }}
        transition={{
          duration,
          repeat: Infinity,
          ease: 'linear',
        }}
      >
        {Array.from({ length: orbitCount }).map((_, index) => {
          const angle = (index / orbitCount) * 2 * Math.PI;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          
          return (
            <motion.div
              key={index}
              className="absolute rounded-full border"
              style={{
                width: size,
                height: size,
                backgroundColor: bgColor,
                borderColor: borderColor,
                borderWidth: borderWidth,
                left: `calc(50% + ${x}px - ${size / 2}px)`,
                top: `calc(50% + ${y}px - ${size / 2}px)`,
              }}
              animate={{
                x: isHovered ? Math.cos(angle + Math.PI / 4) * radius : x,
                y: isHovered ? Math.sin(angle + Math.PI / 4) * radius : y,
              }}
              transition={{
                duration: duration / 2,
                repeat: Infinity,
                repeatType: 'reverse',
                ease: 'easeInOut',
              }}
            />
          );
        })}
      </motion.div>
      
      <motion.div
        className="absolute inset-0 flex items-center justify-center"
        animate={{
          scale: isHovered ? 1.1 : 1,
        }}
        transition={{
          duration: 0.3,
          ease: 'easeInOut',
        }}
      >
        <div className="w-20 h-20 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-lg">
          {orbitCount}
        </div>
      </motion.div>
    </div>
  );
};