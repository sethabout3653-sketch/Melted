import React, { useEffect, useState } from 'react';
import { cn } from '../../lib/utils';

export interface EncryptedTextProps {
  text: string;
  className?: string;
  /** Milliseconds between revealing each real character. */
  revealDelayMs?: number;
  /** Milliseconds between scramble ticks for unrevealed characters. */
  flipDelayMs?: number;
  charset?: string;
  encryptedClassName?: string;
  revealedClassName?: string;
}

const DEFAULT_CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*';

/**
 * Aceternity UI EncryptedText (inspired by ui.aceternity.com/components/encrypted-text).
 * Progressively resolves scrambled glyphs into crisp real text. Respects `perf-lite`.
 */
export const EncryptedText: React.FC<EncryptedTextProps> = ({
  text,
  className,
  revealDelayMs = 42,
  flipDelayMs = 48,
  charset = DEFAULT_CHARSET,
  encryptedClassName = 'text-[var(--brand-blue)]/70',
  revealedClassName = '',
}) => {
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  const [revealCount, setRevealCount] = useState(isPerfLite ? text.length : 0);
  const [scrambleTick, setScrambleTick] = useState(0);

  useEffect(() => {
    if (isPerfLite) {
      setRevealCount(text.length);
      return;
    }
    setRevealCount(0);
    const start = performance.now();
    let rafId = 0;
    let lastFlip = start;

    const tick = (now: number) => {
      const elapsed = now - start;
      const nextReveal = Math.min(text.length, Math.floor(elapsed / Math.max(10, revealDelayMs)));
      setRevealCount(nextReveal);

      if (now - lastFlip >= flipDelayMs) {
        lastFlip = now;
        setScrambleTick((t) => t + 1);
      }

      if (nextReveal < text.length) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [text, revealDelayMs, flipDelayMs, isPerfLite]);

  const revealed = text.slice(0, revealCount);
  const remaining = text.slice(revealCount);

  return (
    <span className={cn('inline-block', className)} aria-label={text}>
      <span className={revealedClassName}>{revealed}</span>
      {remaining && (
        <span className={encryptedClassName} aria-hidden="true">
          {remaining
            .split('')
            .map((ch, idx) =>
              ch === ' '
                ? ' '
                : charset[(idx * 7 + scrambleTick * 13 + ch.charCodeAt(0)) % charset.length]
            )
            .join('')}
        </span>
      )}
    </span>
  );
};

EncryptedText.displayName = 'EncryptedText';
