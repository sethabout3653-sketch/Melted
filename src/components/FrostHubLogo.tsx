import React from 'react';
import { motion } from 'motion/react';
import { useSeasonalBrand } from '../utils/seasonalBrand';

interface FrostedSnowflakeProps {
  className?: string;
  strokeWidthScale?: number;
}

const OUTER_ANGLES = [0, 60, 120, 180, 240, 300] as const;
const INNER_ANGLES = [30, 90, 150, 210, 270, 330] as const;

/**
 * Minimal geometric flame mark for the summer "Melted" brand.
 * Uses pure currentColor strokes/opacity fill so it stays crisp from
 * 16px icons up to 96px+ boot screens and matches Frosted's weight.
 */
export const MeltedFlame: React.FC<FrostedSnowflakeProps> = ({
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
      {/* Outer flame silhouette */}
      <path
        d="M32 6C34.2 11.8 41.5 18.6 45.4 25.4C47.7 29.4 49 33.4 49 37.8C49 48.1 41.4 56 32 56C22.6 56 15 48.1 15 37.8C15 31.6 17.8 25.8 21.8 21.2C21.6 25.2 23.4 28.4 26.4 29.4C24.8 22.6 27 13.8 32 6Z"
        strokeWidth={sw(3)}
        fill="currentColor"
        fillOpacity="0.14"
      />
      {/* Inner core tongue */}
      <path
        d="M32 29C34.8 33.2 39 37.6 39 42.5C39 47 35.9 50.5 32 50.5C28.1 50.5 25 47 25 42.5C25 37.6 29.2 33.2 32 29Z"
        strokeWidth={sw(2.2)}
        fill="currentColor"
        fillOpacity="0.85"
      />
    </svg>
  );
};

/**
 * Seasonal brand mark:
 * - Winter / rest of year ("Frosted"): Geometric 6-fold hexagonal crystal snowflake
 * - Summer ("Melted"): Minimal geometric flame mark
 * Uses pure currentColor strokes so it stays crisp from 16px favicon scale up to 96px+ boot screens.
 */
export const FrostedSnowflake: React.FC<FrostedSnowflakeProps> = ({
  className = 'w-6 h-6',
  strokeWidthScale = 1,
}) => {
  const brand = useSeasonalBrand();
  if (brand.isSummer) {
    return <MeltedFlame className={className} strokeWidthScale={strokeWidthScale} />;
  }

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
  const brand = useSeasonalBrand();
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
        hover: { scale: onClick ? 1.02 : 1 },
      }}
      whileHover="hover"
      whileTap={onClick ? { scale: 0.98 } : undefined}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={`frosthub-logo group/logo inline-flex flex-col items-center justify-center select-none leading-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{ fontFamily: 'var(--app-font-family)' }}
    >
      <div
        className={`flex items-center gap-2 tracking-[-0.025em] leading-none ${sizeClasses.text}`}
        style={{ fontFamily: 'var(--app-font-heading)' }}
      >
        <motion.span
          className="inline-flex shrink-0"
          variants={
            brand.isSummer
              ? { rest: { y: 0, scale: 1 }, hover: { y: -1, scale: 1.08 } }
              : { rest: { rotate: 0 }, hover: { rotate: 90 } }
          }
          transition={{ type: 'spring', stiffness: 220, damping: 18, mass: 0.6 }}
        >
          <FrostedSnowflake
            strokeWidthScale={1.08}
            className={`shrink-0 ${
              brand.isSummer
                ? 'text-orange-500 dark:text-amber-400'
                : 'text-slate-900 dark:text-white'
            } ${sizeClasses.icon}`}
          />
        </motion.span>
        <span
          className="frosthub-logo-text text-slate-900 dark:text-white tracking-[-0.025em] transition-colors font-semibold"
          style={{ fontFamily: 'var(--app-font-heading)' }}
        >
          {brand.name}
        </span>
      </div>
      {variant === 'community' && (
        <motion.span
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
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
