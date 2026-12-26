import React from 'react';
import { cn } from '../../lib/utils';

interface AnimatedShinyTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  shimmerWidth?: number;
}

export const AnimatedShinyText: React.FC<AnimatedShinyTextProps> = ({
  children,
  className,
  shimmerWidth = 110,
  style,
  ...props
}) => {
  return (
    <span
      {...props}
      style={{
        ['--shiny-width' as string]: `${shimmerWidth}px`,
        ...style,
      }}
      className={cn(
        'inline-block bg-clip-text text-transparent bg-no-repeat bg-[length:var(--shiny-width)_100%] bg-[position:0_0] animate-[frostShinyText_3.4s_cubic-bezier(.6,.6,0,1)_infinite]',
        'bg-gradient-to-r from-zinc-500/80 via-zinc-950/95 via-50% to-zinc-500/80',
        'dark:from-zinc-400/80 dark:via-white dark:via-50% dark:to-zinc-400/80',
        'motion-reduce:animate-none motion-reduce:text-zinc-600 dark:motion-reduce:text-zinc-300',
        className
      )}
    >
      {children}
    </span>
  );
};
