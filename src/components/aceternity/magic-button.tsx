import React, { useState } from 'react';
import { cn } from '../../lib/utils';

interface MagicButtonProps {
  title: string;
  icon?: React.ReactNode;
  position?: 'left' | 'right';
  handleClick?: () => void;
  otherClasses?: string;
}

export const MagicButton: React.FC<MagicButtonProps> = ({
  title,
  icon,
  iconPosition = 'right',
  handleClick,
  otherClasses,
}) => {
  const [cursorPosition, setCursorPosition] = useState({ x: '50%', y: '50%' });

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setCursorPosition({ x: `${x}px`, y: `${y}px` });
  };

  const handleMouseLeave = () => {
    setCursorPosition({ x: '50%', y: '50%' });
  };

  return (
    <button
      className={cn(
        'relative inline-flex h-12 w-full overflow-hidden rounded-lg bg-slate-900 p-2 text-sm font-medium text-white transition-all duration-300 hover:ring-2 hover:ring-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 dark:bg-slate-800 dark:ring-offset-slate-900 dark:hover:ring-slate-400 dark:focus:ring-slate-400',
        otherClasses
      )}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <span className="relative z-20">{title}</span>
      <span
        className="pointer-events-none absolute -inset-px opacity-0 transition-opacity duration-300 hover:opacity-100"
        style={{
          background: `radial-gradient(200px circle at ${cursorPosition.x} ${cursorPosition.y}, rgba(255,255,255,0.1), transparent 40%)`,
        }}
      />
      {icon && (
        <span className={`absolute top-1/2 z-20 -translate-y-1/2 ${iconPosition === 'right' ? 'right-3' : 'left-3'}`}>
          {icon}
        </span>
      )}
    </button>
  );
};