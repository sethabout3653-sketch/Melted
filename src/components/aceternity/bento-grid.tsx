import React from 'react';
import { cn } from '../../lib/utils';

export const BentoGrid = ({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) => {
  return (
    <div
      className={cn(
        'grid grid-cols-1 md:grid-cols-3 gap-3.5 max-w-7xl mx-auto',
        className
      )}
    >
      {children}
    </div>
  );
};

export const BentoGridItem = ({
  className,
  title,
  description,
  header,
  icon,
  onClick,
}: {
  className?: string;
  title?: string | React.ReactNode;
  description?: string | React.ReactNode;
  header?: React.ReactNode;
  icon?: React.ReactNode;
  onClick?: () => void;
}) => {
  const interactive = Boolean(onClick);
  return (
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={cn(
        'group/bento row-span-1 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/75 dark:bg-[#14161e]/78 backdrop-blur-xl p-4 flex flex-col justify-between gap-3 shadow-[0_10px_30px_-14px_rgba(0,0,0,0.35)] transition-[transform,border-color,background-color,box-shadow] duration-200',
        interactive &&
          'cursor-pointer hover:-translate-y-0.5 hover:border-[var(--brand-blue)]/45 hover:bg-white/90 dark:hover:bg-[#191c26]/90 hover:shadow-[0_16px_40px_-16px_rgba(0,0,0,0.48)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]',
        className
      )}
    >
      {header && <div className="w-full min-h-0">{header}</div>}
      <div className="transition-transform duration-200 group-hover/bento:translate-x-0.5 min-w-0">
        {icon && <div className="mb-1.5">{icon}</div>}
        {title && (
          <div className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100 leading-snug truncate">
            {title}
          </div>
        )}
        {description && (
          <div className="text-[12px] text-zinc-600 dark:text-zinc-400 leading-relaxed mt-0.5">
            {description}
          </div>
        )}
      </div>
    </div>
  );
};
