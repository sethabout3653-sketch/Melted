import React from 'react';
import { cn } from '../../lib/utils';

export interface MinimalCardProps {
  image?: string;
  imageAlt?: string;
  title: string;
  description?: string;
  footer?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

/**
 * Cult UI MinimalCard — editorial gallery card with recessed media frame and calm hover lift.
 */
export const MinimalCard: React.FC<MinimalCardProps> = ({
  image,
  imageAlt = '',
  title,
  description,
  footer,
  onClick,
  className,
}) => {
  const Tag = onClick ? 'button' : 'article';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'group flex flex-col rounded-[22px] border border-black/[0.07] bg-neutral-50 p-2 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md',
        'dark:border-white/[0.09] dark:bg-[#161618]',
        onClick && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]',
        className
      )}
    >
      {image && (
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[16px] bg-neutral-200 dark:bg-zinc-900">
          <img
            src={image}
            alt={imageAlt || title}
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1 px-2.5 pb-2 pt-3">
        <h3 className="text-sm font-semibold leading-snug text-neutral-900 dark:text-neutral-100">
          {title}
        </h3>
        {description && (
          <p className="text-xs leading-relaxed text-neutral-600 line-clamp-2 dark:text-neutral-400">
            {description}
          </p>
        )}
        {footer && <div className="mt-auto pt-2.5">{footer}</div>}
      </div>
    </Tag>
  );
};

MinimalCard.displayName = 'MinimalCard';
