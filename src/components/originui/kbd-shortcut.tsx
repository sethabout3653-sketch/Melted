import React from 'react';
import { cn } from '../../lib/utils';

export interface KbdShortcutProps {
  /** Key symbols/labels to render, e.g. `['⌘', 'K']` or `['Esc']`. */
  keys: string[];
  className?: string;
  size?: 'xs' | 'sm';
}

/**
 * Origin UI KbdShortcut — tactile inline keycap combo indicator.
 */
export const KbdShortcut: React.FC<KbdShortcutProps> = ({
  keys,
  className,
  size = 'xs',
}) => {
  return (
    <span className={cn('inline-flex items-center gap-1 select-none', className)}>
      {keys.map((key, idx) => (
        <kbd
          key={`${key}-${idx}`}
          className={cn(
            'inline-flex items-center justify-center rounded-md border font-mono font-medium leading-none',
            'border-black/[0.12] bg-neutral-100 text-neutral-700 shadow-[0_1px_0_rgba(0,0,0,0.06)]',
            'dark:border-white/[0.14] dark:bg-zinc-900 dark:text-neutral-200 dark:shadow-[0_1px_0_rgba(255,255,255,0.06)]',
            size === 'xs' ? 'min-w-[18px] h-[18px] px-1 text-[10px]' : 'min-w-[22px] h-[22px] px-1.5 text-[11px]'
          )}
        >
          {key}
        </kbd>
      ))}
    </span>
  );
};

KbdShortcut.displayName = 'KbdShortcut';
