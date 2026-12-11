import React, { useEffect, useState } from 'react';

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
        className="relative flex w-full max-w-sm flex-col items-center text-center"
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
          className="mb-8"
          style={{
            animation: 'winBootBreathe 3.4s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite',
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            className="h-[76px] w-[76px] sm:h-[88px] sm:w-[88px]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ filter: 'drop-shadow(0 8px 26px rgba(59,130,246,0.24))' }}
          >
            <path d="M8 18 45 13v35H8V18Z" fill="#60A5FA" />
            <path d="m51 12 41-6v42H51V12Z" fill="#3B82F6" />
            <path d="M8 54h37v35L8 84V54Z" fill="#3B82F6" />
            <path d="M51 54h41v42l-41-6V54Z" fill="#2563EB" />
          </svg>
        </div>

        <h1 className="text-lg font-medium tracking-tight text-white sm:text-xl">
          Getting your space ready
        </h1>
        <div className="relative mt-7 h-[3px] w-48 overflow-hidden rounded-full bg-white/[0.16] sm:w-56">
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
