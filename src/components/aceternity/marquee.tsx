import React from 'react';
import { cn } from '../../lib/utils';

interface MarqueeProps {
  className?: string;
  pauseOnHover?: boolean;
  children: React.ReactNode;
}

export const Marquee: React.FC<MarqueeProps> = ({
  className,
  pauseOnHover = false,
  children,
}) => {
  return (
    <div
      className={cn(
        'flex overflow-hidden [--duration:20s] [--gap:1rem]',
        pauseOnHover && 'hover:[--duration:40s]',
        className
      )}
    >
      <div
        className={cn(
          'flex min-w-full animate-marquee',
          pauseOnHover && 'hover:animate-paused'
        )}
      >
        {children}
      </div>
      <div
        className={cn(
          'flex min-w-full animate-marquee',
          pauseOnHover && 'hover:animate-paused'
        )}
        aria-hidden
      >
        {children}
      </div>
    </div>
  );
};

interface MarqueeItemProps {
  className?: string;
  children: React.ReactNode;
}

export const MarqueeItem: React.FC<MarqueeItemProps> = ({ className, children }) => {
  return <div className={cn('flex shrink-0 items-center justify-center', className)}>{children}</div>;
};