import React, { useEffect, useState } from 'react';
import { FrostHubLogo } from './FrostHubLogo';

type BootPhase = 'entering' | 'active' | 'fading' | 'done';

const BOOT_DURATION_MS = 3000;
const FADE_DURATION_MS = 950;

interface FrostHubLoadingScreenProps {
  onFadeStart?: () => void;
  onComplete?: () => void;
}

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onFadeStart,
  onComplete,
}) => {
  const [phase, setPhase] = useState<BootPhase>('entering');

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setPhase((prev) => (prev === 'entering' ? 'active' : prev));
      });
    });

    const fadeTimer = window.setTimeout(() => {
      setPhase('fading');
      onFadeStart?.();
    }, BOOT_DURATION_MS);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
      onComplete?.();
    }, BOOT_DURATION_MS + FADE_DURATION_MS + 60);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFadeStart, onComplete]);

  if (phase === 'done') {
    return null;
  }

  const isEntering = phase === 'entering';
  const isFading = phase === 'fading';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden select-none bg-[#080b14] px-6 ${
        isFading ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
      style={{
        opacity: isFading ? 0 : 1,
        transition: `opacity ${FADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        willChange: 'opacity',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 40%, rgba(59, 130, 246, 0.2) 0%, rgba(30, 64, 175, 0.08) 32%, transparent 68%), linear-gradient(145deg, #0d1323 0%, #080b14 55%, #10101b 100%)',
          opacity: isFading ? 0 : 1,
          transition: `opacity ${FADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
      />

      <div
        className="relative flex w-full max-w-sm flex-col items-center rounded-[2rem] border border-white/[0.09] bg-white/[0.045] px-8 py-12 text-center shadow-[0_32px_100px_rgba(0,0,0,0.28)] backdrop-blur-xl sm:px-12 sm:py-14"
        style={{
          opacity: isEntering || isFading ? 0 : 1,
          transform: isEntering
            ? 'translate3d(0, 6px, 0) scale(0.965)'
            : isFading
              ? 'translate3d(0, -3px, 0) scale(1.03)'
              : 'translate3d(0, 0, 0) scale(1)',
          filter: isFading ? 'blur(4px)' : 'blur(0px)',
          transition: isFading
            ? `opacity 760ms cubic-bezier(0.22, 1, 0.36, 1), transform ${FADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1), filter 780ms cubic-bezier(0.22, 1, 0.36, 1)`
            : 'opacity 640ms cubic-bezier(0.22, 1, 0.36, 1), transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'opacity, transform, filter',
        }}
      >
        <div
          className="mb-9"
          style={{
            animation: 'winBootBreathe 3.4s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite',
          }}
        >
          <FrostHubLogo size="lg" />
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
          Your space is almost ready
        </h1>
        <p className="mt-2 max-w-[260px] text-sm leading-relaxed text-slate-400">
          Just getting everything in place. Make yourself at home.
        </p>

        <div className="mt-9 flex items-center gap-2 text-xs font-medium text-slate-300">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-blue-400 shadow-[0_0_12px_rgba(96,165,250,0.8)]"
            style={{ animation: 'winBootBreathe 1.4s ease-in-out infinite' }}
          />
          Getting things ready
        </div>

        <div className="relative mt-4 h-1 w-full overflow-hidden rounded-full bg-white/[0.09]">
          <div
            className="absolute inset-y-0 w-1/3 rounded-full"
            style={{
              background: 'linear-gradient(90deg, transparent, #60a5fa, #bfdbfe, transparent)',
              boxShadow: '0 0 16px rgba(96, 165, 250, 0.45)',
              animation: 'winBootProgressSheen 1.6s cubic-bezier(0.4, 0, 0.2, 1) infinite',
            }}
          />
        </div>
      </div>
    </div>
  );
};
