import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export interface HyperTextProps {
  text: string;
  duration?: number;
  className?: string;
  animateOnHover?: boolean;
  startOnMount?: boolean;
}

/**
 * Magic UI HyperText — crisp scramble-reveal display text that resolves into place.
 * Respects `prefers-reduced-motion` and preserves exact character width.
 */
export const HyperText: React.FC<HyperTextProps> = ({
  text,
  duration = 650,
  className,
  animateOnHover = true,
  startOnMount = true,
}) => {
  const prefersReduced = useReducedMotion();
  const [displayText, setDisplayText] = useState<string>(text);
  const frameRef = useRef<number | null>(null);

  const runScramble = useCallback(() => {
    if (prefersReduced) {
      setDisplayText(text);
      return;
    }

    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    const start = performance.now();
    const len = text.length;

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const revealed = Math.floor(progress * len);

      let out = '';
      for (let i = 0; i < len; i++) {
        const ch = text[i];
        if (ch === ' ' || i < revealed) {
          out += ch;
        } else {
          out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
      }
      setDisplayText(out);

      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        setDisplayText(text);
        frameRef.current = null;
      }
    };

    frameRef.current = requestAnimationFrame(step);
  }, [text, duration, prefersReduced]);

  useEffect(() => {
    if (startOnMount) runScramble();
    else setDisplayText(text);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [text, startOnMount, runScramble]);

  return (
    <span
      onMouseEnter={animateOnHover ? runScramble : undefined}
      className={cn('inline-block tabular-nums whitespace-pre', className)}
    >
      {displayText}
    </span>
  );
};

HyperText.displayName = 'HyperText';
