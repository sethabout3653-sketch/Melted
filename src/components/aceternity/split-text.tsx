import React, { useState, useEffect } from 'react';
import { cn } from '../../lib/utils';

interface SplitTextProps {
  text: string;
  className?: string;
  delay?: number;
  as?: React.ElementType;
  charClassName?: string;
}

export const SplitText: React.FC<SplitTextProps> = ({
  text,
  className,
  delay = 50,
  as: Component = 'h1',
  charClassName,
}) => {
  const [chars, setChars] = useState<React.ReactElement<{ className?: string }>[]>([]);

  useEffect(() => {
    const splitText = text.split('');
    const elements = splitText.map((char, index) => (
      <span
        key={index}
        className={cn('inline-block opacity-0', charClassName)}
        style={{
          transitionDelay: `${index * delay}ms`,
        }}
      >
        {char === ' ' ? '\u00A0' : char}
      </span>
    ));

    setChars(elements);

    // Trigger animation after a short delay
    const timer = setTimeout(() => {
      setChars(prev => prev.map((span, index) => 
        React.cloneElement(span, {
          className: cn('inline-block opacity-100', charClassName)
        })
      ));
    }, 100);

    return () => clearTimeout(timer);
  }, [text, delay, charClassName]);

  return (
    <Component className={cn(className)}>
      {chars}
    </Component>
  );
};