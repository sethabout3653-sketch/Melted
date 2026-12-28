import React, { useRef } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { KbdShortcut } from './kbd-shortcut';

export interface SearchFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  shortcut?: string[];
  containerClassName?: string;
}

/**
 * Origin UI SearchField — clean search input with leading icon, clear button, and optional shortcut hint.
 */
export const SearchField: React.FC<SearchFieldProps> = ({
  value,
  onChange,
  onClear,
  shortcut,
  placeholder = 'Search…',
  containerClassName,
  className,
  ...props
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = () => {
    onChange('');
    onClear?.();
    inputRef.current?.focus();
  };

  return (
    <div
      className={cn(
        'group relative flex items-center rounded-xl border transition-colors',
        'border-black/[0.1] bg-white text-neutral-900 focus-within:border-[var(--brand-blue)] focus-within:ring-2 focus-within:ring-[var(--brand-blue)]/20',
        'dark:border-white/[0.12] dark:bg-zinc-900 dark:text-neutral-100',
        containerClassName
      )}
    >
      <Search className="ml-3 h-4 w-4 shrink-0 text-neutral-400 transition-colors group-focus-within:text-neutral-600 dark:text-neutral-500 dark:group-focus-within:text-neutral-300" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(
          'h-10 w-full bg-transparent px-2.5 text-sm placeholder:text-neutral-400 focus:outline-none dark:placeholder:text-neutral-500 [&::-webkit-search-cancel-button]:hidden',
          className
        )}
        {...props}
      />
      {value ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="mr-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-black/[0.06] hover:text-neutral-700 dark:hover:bg-white/[0.08] dark:hover:text-neutral-200 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : shortcut && shortcut.length > 0 ? (
        <div className="mr-2.5 shrink-0 pointer-events-none">
          <KbdShortcut keys={shortcut} />
        </div>
      ) : null}
    </div>
  );
};

SearchField.displayName = 'SearchField';
