import React from 'react';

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
      text: 'text-[17px] font-bold',
      community: 'text-[10px] tracking-[0.26em] mt-0.5',
    },
    md: {
      text: 'text-[22px] font-bold',
      community: 'text-[11px] tracking-[0.28em] mt-0.5',
    },
    lg: {
      text: 'text-3xl font-bold',
      community: 'text-xs tracking-[0.3em] mt-1',
    },
    xl: {
      text: 'text-4xl font-bold',
      community: 'text-sm tracking-[0.32em] mt-1.5',
    },
  }[size];

  return (
    <div
      onClick={onClick}
      className={`frosthub-logo group/logo inline-flex flex-col items-center justify-center select-none leading-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{ fontFamily: 'var(--app-font-family)' }}
    >
      <div
        className={`flex items-center gap-2 tracking-[-0.03em] leading-none ${sizeClasses.text}`}
        style={{ fontFamily: 'var(--app-font-heading)' }}
      >
        <svg
          className="shrink-0 text-[var(--brand-blue)] transition-transform duration-500 ease-[cubic-bezier(0.25, 0.46, 0.45, 0.94)] group-hover/logo:rotate-[360deg] group-hover/logo:scale-110"
          viewBox="0 0 64 64"
          width="0.95em"
          height="0.95em"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {/* Main snowflake with intricate design */}
          <g>
            {/* Outer branches */}
            {[0, 60, 120, 180, 240, 300].map((angle) => (
              <g key={`outer-${angle}`} transform={`rotate(${angle} 32 32)`}>
                <line x1="32" y1="32" x2="32" y2="8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <line x1="32" y1="18" x2="26" y2="16" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <line x1="32" y1="18" x2="38" y2="16" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ))}

            {/* Inner branches */}
            {[30, 90, 150, 210, 270, 330].map((angle) => (
              <g key={`inner-${angle}`} transform={`rotate(${angle} 32 32)`}>
                <line x1="32" y1="32" x2="32" y2="14" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <line x1="32" y1="22" x2="28" y2="21" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <line x1="32" y1="22" x2="36" y2="21" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ))}

            {/* Center glow circle */}
            <circle cx="32" cy="32" r="4" fill="url(#frost-center-glow)" opacity="0.5">
              <animate attributeName="opacity" values="0.3;0.8;0.3" dur="3s" repeatCount="indefinite" />
            </circle>

            {/* Gradient definitions */}
            <defs>
              <radialGradient id="frost-center-glow" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.6" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </radialGradient>
            </defs>
          </g>
        </svg>
        <span
          className="frosthub-logo-text text-slate-900 dark:text-white tracking-[-0.03em] transition-colors font-bold"
          style={{ fontFamily: 'var(--app-font-heading)' }}
        >
          Frosted
        </span>
      </div>
      {variant === 'community' && (
        <span
          className={`frosthub-logo-community text-slate-500 dark:text-slate-400 lowercase font-medium ${sizeClasses.community}`}
          style={{
            fontFamily: 'var(--app-font-family)',
          }}
        >
          community
        </span>
      )}
    </div>
  );
};

export default FrostHubLogo;
