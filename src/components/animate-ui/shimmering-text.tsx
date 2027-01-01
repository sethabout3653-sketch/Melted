import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export interface ShimmeringTextProps {
  text: string;
  className?: string;
  duration?: number;
  wave?: boolean;
}

/**
 * Animate UI ShimmeringText — smooth sweeping specular glint across typography
 * inspired by animate-ui.com/docs/primitives/texts/shimmering.
 */
export const ShimmeringText: React.FC<ShimmeringTextProps> = ({
  text,
  className,
  duration = 2.6,
  wave = false,
}) => {
  return (
    <span className={cn('relative inline-flex items-center', className)}>
      {wave ? (
        text.split('').map((char, i) => (
          <motion.span
            key={`${char}-${i}`}
            className="inline-block will-change-transform"
            initial={{ opacity: 0.72 }}
            animate={{
              opacity: [0.72, 1, 0.72],
              y: [0, -1.25, 0],
            }}
            transition={{
              duration,
              repeat: Infinity,
              delay: i * 0.06,
              ease: 'easeInOut',
            }}
          >
            {char === ' ' ? '\u00A0' : char}
          </motion.span>
        ))
      ) : (
        <motion.span
          className="inline-block bg-clip-text text-transparent bg-[length:220%_100%]"
          style={{
            backgroundImage:
              'linear-gradient(110deg, currentColor 38%, var(--brand-accent-tint, #7dd3fc) 50%, currentColor 62%)',
            WebkitTextFillColor: 'transparent',
          }}
          initial={{ backgroundPosition: '160% 0' }}
          animate={{ backgroundPosition: ['160% 0', '-160% 0', '-160% 0'] }}
          transition={{
            duration: duration + 2,
            times: [0, 0.56, 1],
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          {text}
        </motion.span>
      )}
    </span>
  );
};

ShimmeringText.displayName = 'ShimmeringText';
