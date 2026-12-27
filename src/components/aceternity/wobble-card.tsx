import React, { useRef, useState } from 'react';
import { cn } from '../../lib/utils';

/**
 * Aceternity WobbleCard: subtle 3D pointer-responsive surface shift using GPU transform only.
 */
export const WobbleCard: React.FC<{
  children: React.ReactNode;
  containerClassName?: string;
  className?: string;
}> = ({ children, containerClassName, className }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isHovering, setIsHovering] = useState(false);

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (document.documentElement.classList.contains('perf-lite')) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (event.clientX - (rect.left + rect.width / 2)) / 36;
    const y = (event.clientY - (rect.top + rect.height / 2)) / 36;
    setMousePos({
      x: Math.max(-7, Math.min(7, x)),
      y: Math.max(-5, Math.min(5, y)),
    });
  };

  return (
    <section
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => {
        setIsHovering(false);
        setMousePos({ x: 0, y: 0 });
      }}
      style={{
        transform: isHovering
          ? `translate3d(${mousePos.x}px, ${mousePos.y}px, 0) scale3d(1.008, 1.008, 1)`
          : 'translate3d(0px, 0px, 0) scale3d(1, 1, 1)',
        transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={cn(
        'relative overflow-hidden rounded-3xl will-change-transform',
        containerClassName
      )}
    >
      <div
        style={{
          transform: isHovering
            ? `translate3d(${-mousePos.x * 0.45}px, ${-mousePos.y * 0.45}px, 0)`
            : 'translate3d(0px, 0px, 0)',
          transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={cn('relative h-full w-full', className)}
      >
        {children}
      </div>
    </section>
  );
};
