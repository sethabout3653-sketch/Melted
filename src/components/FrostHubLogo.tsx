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
      text: 'text-lg font-black',
      icon: 'w-4 h-4',
      community: 'text-[10px] tracking-[0.4em] mt-0.5',
    },
    md: {
      text: 'text-xl sm:text-2xl lg:text-3xl font-black',
      icon: 'w-5 h-5 sm:w-6 sm:h-6',
      community: 'text-[10px] sm:text-xs tracking-[0.42em] mt-0.5 sm:mt-1',
    },
    lg: {
      text: 'text-3xl sm:text-4xl font-black',
      icon: 'w-8 h-8 sm:w-9 sm:h-9',
      community: 'text-xs sm:text-sm tracking-[0.45em] mt-1.5',
    },
    xl: {
      text: 'text-4xl sm:text-5xl font-black',
      icon: 'w-10 h-10 sm:w-12 sm:h-12',
      community: 'text-sm sm:text-base tracking-[0.5em] mt-2',
    },
  }[size];

  return (
    <div 
      onClick={onClick}
      className={`frosthub-logo inline-flex flex-col items-center justify-center select-none leading-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{ fontFamily: 'var(--app-font-family)' }}
    >
      <div className={`flex items-center gap-2 tracking-tight leading-none ${sizeClasses.text}`} style={{ fontFamily: 'var(--app-font-heading)' }}>
        <svg 
          className={`shrink-0 text-[var(--brand-blue)]`} 
          style={{ filter: 'drop-shadow(0 0 10px var(--brand-blue-glow))' }}
          viewBox="0 0 64 64" 
          width="1em" 
          height="1em" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="5.5" 
          strokeLinecap="round" 
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {[0, 60, 120, 180, 240, 300].map((angle) => (
            <g key={angle} transform={`rotate(${angle} 32 32)`}>
              <line x1="32" y1="32" x2="32" y2="5" />
              <line x1="32" y1="13" x2="25" y2="6" />
              <line x1="32" y1="13" x2="39" y2="6" />
              <line x1="32" y1="21" x2="26.5" y2="15.5" />
              <line x1="32" y1="21" x2="37.5" y2="15.5" />
            </g>
          ))}
        </svg>
        <span 
          className="frosthub-logo-text text-slate-900 dark:text-white tracking-tight transition-colors font-black"
          style={{ fontFamily: 'var(--app-font-heading)', fontWeight: 900 }}
        >
          Frosted
        </span>
      </div>
      {variant === 'community' && (
        <span 
          className={`frosthub-logo-community text-slate-600 dark:text-slate-100 tracking-widest lowercase opacity-95 font-semibold ${sizeClasses.community}`}
          style={{ 
            fontFamily: 'var(--app-font-family)',
            fontWeight: 600 
          }}
        >
          community
        </span>
      )}
    </div>
  );
};

export default FrostHubLogo;
