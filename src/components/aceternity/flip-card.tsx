import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../lib/utils';

interface FlipCardProps {
  front: React.ReactNode;
  back: React.ReactNode;
  className?: string;
  flipDuration?: number;
  flipDelay?: number;
  flipOnHover?: boolean;
  flipOnClick?: boolean;
}

/**
 * Interactive flip card with front and back sides.
 */
export const FlipCard: React.FC<FlipCardProps> = ({
  front,
  back,
  className,
  flipDuration = 0.6,
  flipDelay = 0.1,
  flipOnHover = true,
  flipOnClick = false,
}) => {
  const [isFlipped, setIsFlipped] = useState(false);

  const handleFlip = () => {
    setIsFlipped(!isFlipped);
  };

  return (
    <div
      className={cn(
        'relative w-full h-64 perspective-1000',
        className
      )}
      style={{ perspective: '1000px' }}
    >
      <AnimatePresence mode="wait">
        <motion.div
          className="absolute inset-0 w-full h-full backface-hidden"
          initial={false}
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{
            duration: flipDuration,
            delay: flipDelay,
            ease: 'easeInOut',
          }}
          style={{ transformStyle: 'preserve-3d' }}
          onClick={flipOnClick ? handleFlip : undefined}
          onMouseEnter={flipOnHover ? handleFlip : undefined}
          onMouseLeave={flipOnHover ? handleFlip : undefined}
        >
          {/* Front of card */}
          <div
            className="absolute inset-0 w-full h-full backface-hidden"
            style={{ backfaceVisibility: 'hidden' }}
          >
            {front}
          </div>
          
          {/* Back of card */}
          <div
            className="absolute inset-0 w-full h-full backface-hidden"
            style={{ 
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            {back}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};