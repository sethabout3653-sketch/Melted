import React, { createContext, useContext, useRef } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import { cn } from '../../lib/utils';

const CardHoverContext = createContext(false);

interface CardContainerProps {
  children: React.ReactNode;
  className?: string;
  containerClassName?: string;
  maxTilt?: number;
}

const TILT_SPRING = { stiffness: 300, damping: 24, mass: 0.6 };

/**
 * 60 FPS Aceternity 3D Card Effect.
 * Smooth spring-driven rotateX/rotateY with zero React re-renders during pointer movement.
 */
export const CardContainer: React.FC<CardContainerProps> = ({
  children,
  className,
  containerClassName,
  maxTilt = 8,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rawRx = useMotionValue(0);
  const rawRy = useMotionValue(0);
  const rotateX = useSpring(rawRx, TILT_SPRING);
  const rotateY = useSpring(rawRy, TILT_SPRING);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (document.documentElement.classList.contains('perf-lite')) return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const py = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    rawRx.set(-py * maxTilt * 2);
    rawRy.set(px * maxTilt * 2);
  };

  const handleLeave = () => {
    rawRx.set(0);
    rawRy.set(0);
  };

  return (
    <CardHoverContext.Provider value={true}>
      <div
        className={cn('relative', containerClassName)}
        style={{ perspective: '1000px' }}
      >
        <motion.div
          ref={containerRef}
          onPointerMove={handleMove}
          onPointerLeave={handleLeave}
          style={{
            rotateX,
            rotateY,
            transformStyle: 'preserve-3d',
            willChange: 'transform',
          }}
          className={cn('relative transition-shadow duration-200', className)}
        >
          {children}
        </motion.div>
      </div>
    </CardHoverContext.Provider>
  );
};

export const CardBody: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <div className={cn('[transform-style:preserve-3d] [&>*]:[transform-style:preserve-3d]', className)}>
    {children}
  </div>
);

export const CardItem: React.FC<{
  children: React.ReactNode;
  className?: string;
  translateZ?: number;
}> = ({ children, className, translateZ = 20 }) => {
  const inside = useContext(CardHoverContext);
  return (
    <div
      style={
        inside
          ? { transform: `translateZ(${translateZ}px)`, willChange: 'transform' }
          : undefined
      }
      className={cn('transition-transform duration-200', className)}
    >
      {children}
    </div>
  );
};
