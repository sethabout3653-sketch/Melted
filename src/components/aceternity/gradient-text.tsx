import React from 'react';
import { cn } from '../../lib/utils';

interface GradientTextProps {
  children: React.ReactNode;
  className?: string;
  from?: string;
  via?: string;
  to?: string;
  as?: keyof JSX.IntrinsicElements;
}

export const GradientText: React.FC<GradientTextProps> = ({
  children,
  className,
  from = 'from-purple-600',
  via = 'via-pink-600',
  to = 'to-blue-600',
  as: Component = 'h1',
}) => {
  return (
    <Component
      className={cn(
        'bg-clip-text text-transparent bg-gradient-to-r',
        from,
        via,
        to,
        className
      )}
    >
      {children}
    </Component>
  );
};