import React, { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&@';

export interface TextScrambleProps {
  text: string;
  className?: string;
  /** Reveal duration in milliseconds. */
  duration?: number;
  /** Render as a heading/paragraph element. */
  as?: 'span' | 'h1' | 'h2' | 'h3' | 'p';
  /** Play once on mount instead of on every text change. */
  once?: boolean;
}

/**
 * Aceternity TextScramble — characters decode from random glyphs into the final text.
 * Honors prefers-reduced-motion and the global perf-lite flag.
 */
export const TextScramble: React.FC<TextScrambleProps> = ({
  text,
  className,
  duration = 520,
  as: Tag = 'span',
  once = false,
}) => {
  const [display, setDisplay] = useState(text);
  const rafRef = useRef<number | null>(null);
  const hasPlayedRef = useRef(false);

  useEffect(() => {
    if (once && hasPlayedRef.current) {
      setDisplay(text);
      return;
    }
    if (typeof window === 'undefined') {
      setDisplay(text);
      return;
    }
    const reduce =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.classList.contains('perf-lite');
    if (reduce || !text) {
      setDisplay(text);
      hasPlayedRef.current = true;
      return;
    }

    hasPlayedRef.current = true;
    const start = performance.now();
    const total = Math.max(180, duration);
    const chars = Array.from(text);

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / total);
      const revealed = Math.floor(progress * chars.length);
      let out = '';
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (ch === ' ' || i < revealed) {
          out += ch;
        } else if (i === revealed) {
          out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        } else if (i < revealed + 2) {
          out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        } else {
          out += '\u00A0';
        }
      }
      setDisplay(out);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setDisplay(text);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [text, duration, once]);

  return (
    <Tag className={cn('inline-block tabular-nums', className)} aria-label={text}>
      {display}
    </Tag>
  );
};

export default TextScramble;
