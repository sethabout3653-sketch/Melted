import React, { useEffect, useState } from 'react';

type BootPhase = 'entering' | 'active' | 'fading' | 'done';

const BOOT_DURATION_MS = 3000;
const FADE_DURATION_MS = 950;
const BRANCH_ANGLES = [0, 60, 120, 180, 240, 300];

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
      aria-hidden="true"
      className={`fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden select-none bg-[#000000] ${
        isFading ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
      style={{
        opacity: isFading ? 0 : 1,
        transition: `opacity ${FADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        willChange: 'opacity',
      }}
    >
      {/* Subtle organic atmospheric halo */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(255, 255, 255, 0.055) 0%, rgba(148, 192, 255, 0.025) 28%, rgba(0, 0, 0, 0) 64%)',
          opacity: isFading ? 0 : 1,
          transition: `opacity ${FADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
      />

      {/* Minimal Windows 7/10-inspired centerpiece: favicon mark + smooth luminous bar */}
      <div
        className="relative flex flex-col items-center justify-center"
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
        {/* Favicon logo as the boot menu icon */}
        <div
          className="flex items-center justify-center"
          style={{
            animation: 'winBootBreathe 3.4s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite',
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 64 64"
            className="w-[74px] h-[74px] sm:w-[86px] sm:h-[86px]"
            fill="none"
            stroke="#ffffff"
            strokeWidth="5.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              filter: 'drop-shadow(0 8px 28px rgba(255, 255, 255, 0.16))',
            }}
          >
            {BRANCH_ANGLES.map((angle) => (
              <g key={angle} transform={`rotate(${angle} 32 32)`}>
                <line x1="32" y1="32" x2="32" y2="5" />
                <line x1="32" y1="13" x2="25" y2="6" />
                <line x1="32" y1="13" x2="39" y2="6" />
                <line x1="32" y1="21" x2="26.5" y2="15.5" />
                <line x1="32" y1="21" x2="37.5" y2="15.5" />
              </g>
            ))}
          </svg>
        </div>

        {/* Sleek Windows 7/10-inspired smooth luminous progress bar */}
        <div className="relative mt-11 sm:mt-12 w-[164px] sm:w-[184px] h-[4px] rounded-full bg-white/[0.11] overflow-hidden ring-1 ring-inset ring-white/[0.08]">
          <div
            className="relative h-full w-full origin-left rounded-full overflow-hidden"
            style={{
              background:
                'linear-gradient(90deg, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.98) 70%, #dbeafe 100%)',
              boxShadow: '0 0 12px rgba(255, 255, 255, 0.45)',
              animation: `winBootProgressFill ${BOOT_DURATION_MS - 120}ms cubic-bezier(0.25, 0.8, 0.35, 1) forwards`,
            }}
          >
            <div
              className="absolute inset-y-0 w-16 rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.9) 50%, rgba(255,255,255,0) 100%)',
                animation: 'winBootProgressSheen 1550ms cubic-bezier(0.4, 0, 0.2, 1) infinite',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
