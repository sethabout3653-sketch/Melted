import React, { useState } from 'react';
import { cn } from '../../lib/utils';

interface FloatingLabelInputProps {
  id: string;
  label: string;
  type?: string;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
}

export const FloatingLabelInput: React.FC<FloatingLabelInputProps> = ({
  id,
  label,
  type = 'text',
  value = '',
  onChange,
  className,
  placeholder,
  required = false,
}) => {
  const [isFocused, setIsFocused] = useState(false);

  const handleFocus = () => setIsFocused(true);
  const handleBlur = () => setIsFocused(!!value);

  return (
    <div className="relative w-full">
      <input
        type={type}
        id={id}
        value={value}
        onChange={onChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={cn(
          'peer w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 placeholder-transparent focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:focus:border-blue-500 dark:focus:ring-blue-500',
          className
        )}
        placeholder={placeholder}
        required={required}
      />
      <label
        htmlFor={id}
        className={cn(
          'absolute left-4 top-2 z-10 origin-[0] -translate-y-4 scale-90 transform bg-white px-2 text-sm text-gray-500 transition-all duration-200 peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:scale-100 peer-focus:top-2 peer-focus:-translate-y-4 peer-focus:scale-90 peer-focus:text-blue-600 dark:bg-gray-800 dark:text-gray-400 dark:peer-focus:text-blue-500',
          isFocused && 'text-blue-600 dark:text-blue-500'
        )}
      >
        {label}
      </label>
    </div>
  );
};