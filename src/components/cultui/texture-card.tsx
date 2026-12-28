import React from 'react';
import { cn } from '../../lib/utils';

export interface TextureCardProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
}

/**
 * Cult UI TextureCard — double-bezel nested card shell with crisp inner hairline
 * matching modern macOS Sequoia desktop surfaces.
 */
export const TextureCard: React.FC<TextureCardProps> = ({
  children,
  className,
  innerClassName,
}) => {
  return (
    <div
      className={cn(
        'rounded-[24px] border border-black/[0.08] bg-neutral-100/80 p-1.5 shadow-sm',
        'dark:border-white/[0.08] dark:bg-zinc-900/75',
        className
      )}
    >
      <div
        className={cn(
          'rounded-[18px] border border-black/[0.06] bg-white p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]',
          'dark:border-white/[0.08] dark:bg-[#141416] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]',
          innerClassName
        )}
      >
        {children}
      </div>
    </div>
  );
};

TextureCard.displayName = 'TextureCard';
