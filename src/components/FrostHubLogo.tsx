import React from 'react';
import { motion } from 'motion/react';

interface FrostedSnowflakeProps {
  className?: string;
  strokeWidthScale?: number;
}

const OUTER_ANGLES = [0, 60, 120, 180, 240, 300] as const;
const INNER_ANGLES = [30, 90, 150, 210, 270, 330] as const;

/**
 * Geometric 6-fold hexagonal crystal snowflake mark.
 * Uses pure currentColor strokes with exact 60° branch symmetry so it stays
 * crisp from 16px favicon scale up to 96px+ boot screens.
 */
export const FrostedSnowflake: React.FC<FrostedSnowflakeProps> = ({
  className = 'w-6 h-6',
  strokeWidthScale = 1,
}) => {
  const sw = (base: number) => Number((base * strokeWidthScale).toFixed(2));

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {/* Crisp hollow hexagonal crystal core */}
      <polygon
        points="32,26.2 37.02,29.1 37.02,34.9 32,37.8 26.98,34.9 26.98,29.1"
        strokeWidth={sw(2.2)}
      />

      {/* Six primary dendrite arms with exact 60° chevron pairs */}
      {OUTER_ANGLES.map((angle) => (
        <g key={`arm-${angle}`} transform={`rotate(${angle} 32 32)`}>
          {/* Main spine from hexagon vertex to tip */}
          <line x1="32" y1="26.2" x2="32" y2="5.5" strokeWidth={sw(2.8)} />
          {/* Inner wide chevron */}
          <polyline points="24.2,15.5 32,20 39.8,15.5" strokeWidth={sw(2.15)} />
          {/* Outer refined chevron */}
          <polyline points="26.8,10.2 32,13.2 37.2,10.2" strokeWidth={sw(1.9)} />
          {/* Tiny diamond facet near the upper tip */}
          <polygon
            points="32,4.4 33.4,6.4 32,8.4 30.6,6.4"
            fill="currentColor"
            stroke="none"
          />
        </g>
      ))}

      {/* Delicate mid-angle secondary spurs for balanced crystal silhouette */}
      {INNER_ANGLES.map((angle) => (
        <g key={`spur-${angle}`} transform={`rotate(${angle} 32 32)`}>
          <line x1="32" y1="27" x2="32" y2="20" strokeWidth={sw(1.9)} />
          <polyline points="29.2,22 32,23.6 34.8,22" strokeWidth={sw(1.6)} />
        </g>
      ))}
    </svg>
  );
};

interface FrostHubLogoProps {
  variant?: 'standard' | 'community';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  onClick?: () => void;
}

export const FrostHubLogo: React.FC<FrostHubLogoProps> = ({
  variant = 'standard',
  size = 'md',
  className = '',
  onClick,
}) => {
  const sizeClasses = {
    sm: {
      text: 'text-[17px] font-semibold',
      icon: 'w-[18px] h-[18px]',
      community: 'text-[11px] tracking-[0.06em] mt-0.5',
    },
    md: {
      text: 'text-[21px] font-semibold',
      icon: 'w-[21px] h-[21px]',
      community: 'text-[11px] tracking-[0.08em] mt-0.5',
    },
    lg: {
      text: 'text-3xl font-semibold',
      icon: 'w-7 h-7',
      community: 'text-xs tracking-[0.08em] mt-1',
    },
    xl: {
      text: 'text-4xl font-semibold',
      icon: 'w-9 h-9',
      community: 'text-sm tracking-[0.08em] mt-1.5',
    },
  }[size];

  return (
    <motion.div
      onClick={onClick}
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      variants={{
        rest: { scale: 1 },
        hover: { scale: onClick ? 1.03 : 1.02 },
      }}
      whileHover="hover"
      whileTap={onClick ? { scale: 0.95 } : undefined}
      transition={{ 
        type: 'spring', 
        stiffness: 400, 
        damping: 25, 
        mass: 0.9,
        duration: 0.3
      }}
      className={`frosthub-logo group/logo inline-flex flex-col items-center justify-center select-none leading-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{ fontFamily: 'var(--app-font-family)' }}
    >
      <div
        className={`flex items-center gap-2 tracking-[-0.025em] leading-none ${sizeClasses.text}`}
        style={{ fontFamily: 'var(--app-font-heading)' }}
      >
        <motion.span
          className="inline-flex shrink-0"
          animate={{ rotate: 0 }}
          whileHover={{ rotate: 15 }}
          whileTap={{ rotate: -5 }}
          transition={{ 
            type: 'spring', 
            stiffness: 300, 
            damping: 20, 
            mass: 0.8,
            duration: 0.4
          }}
        >
          <FrostedSnowflake
            strokeWidthScale={1.08}
            className={`shrink-0 text-slate-900 dark:text-white ${sizeClasses.icon}`}
          />
        </motion.span>
        <span
          className="frosthub-logo-text text-slate-900 dark:text-white tracking-[-0.025em] transition-colors font-semibold"
          style={{ fontFamily: 'var(--app-font-heading)' }}
        >
          Frosted
        </span>
      </div>
      {variant === 'community' && (
        <motion.span
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ 
            delay: 0.08, 
            duration: 0.4, 
            ease: [0.25, 0.46, 0.45, 0.94],
            type: 'spring',
            stiffness: 300,
            damping: 20
          }}
          className={`frosthub-logo-community text-slate-500 dark:text-slate-400 font-medium ${sizeClasses.community}`}
          style={{
            fontFamily: 'var(--app-font-family)',
          }}
        >
          Community
        </motion.span>
      )}
    </motion.div>
  );
};

export default FrostHubLogo;
