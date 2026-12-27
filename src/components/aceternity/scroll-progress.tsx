import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

interface ScrollProgressProps {
  className?: string;
  color?: string;
  height?: string;
  showPercentage?: boolean;
  animationDuration?: number; // in milliseconds
}

export const ScrollProgress: React.FC<ScrollProgressProps> = ({
  className,
  color = 'rgb(59, 130, 246)', // blue-500
  height = '4px',
  showPercentage = false,
  animationDuration = 300, // Default to 300ms
}) => {
  const [scrollPercentage, setScrollPercentage] = useState(0);
  const [displayPercentage, setDisplayPercentage] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<number | null>(null);
  const lastScrollPercentage = useRef(0);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const scrollPercent = (scrollTop / docHeight) * 100;
      
      setScrollPercentage(scrollPercent);
      
      // Show/hide based on scroll position
      setIsVisible(scrollTop > 50);
      
      // Smoothly animate the progress bar
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      
      const animate = () => {
        setDisplayPercentage(prev => {
          const diff = scrollPercent - prev;
          
          // If we're very close to the target, just set it directly
          if (Math.abs(diff) < 0.1) {
            return scrollPercent;
          }
          
          // Move towards the target with easing
          const easeFactor = 0.1; // Lower values = slower animation
          const newValue = prev + diff * easeFactor;
          
          animationRef.current = requestAnimationFrame(animate);
          return newValue;
        });
      };
      
      animationRef.current = requestAnimationFrame(animate);
    };

    window.addEventListener('scroll', handleScroll);
    handleScroll(); // Initial check

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  return (
    <div
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-opacity duration-300',
        isVisible ? 'opacity-100' : 'opacity-0',
        className
      )}
    >
      <div
        ref={progressBarRef}
        className="relative h-0.5 w-full"
        style={{ height }}
      >
        <motion.div
          className="absolute top-0 left-0 h-full rounded-full"
          style={{
            backgroundColor: color,
          }}
          animate={{ width: `${displayPercentage}%` }}
          transition={{ 
            duration: animationDuration / 1000, // Convert ms to seconds
            ease: 'easeOut'
          }}
        />
        {showPercentage && (
          <motion.div
            className="absolute top-full mt-1 text-xs font-medium text-gray-600 dark:text-gray-300"
            style={{
              left: `calc(${displayPercentage}% - 20px)`,
            }}
            animate={{ 
              left: `calc(${displayPercentage}% - 20px)`,
              opacity: displayPercentage > 5 ? 1 : 0
            }}
            transition={{ 
              duration: animationDuration / 1000,
              ease: 'easeOut'
            }}
          >
            {Math.round(displayPercentage)}%
          </motion.div>
        )}
      </div>
    </div>
  );
};