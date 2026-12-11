import React, { useEffect, useState } from 'react';

type BootPhase = 'logo' | 'bar' | 'fading_bar' | 'black_hold' | 'fading_app' | 'done';

const BRANCH_ANGLES = [0, 60, 120, 180, 240, 300];

interface FrostHubLoadingScreenProps {
  onFadeStart?: () => void;
  onComplete?: () => void;
}

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onFadeStart,
  onComplete,
}) => {
  const [phase, setPhase] = useState<BootPhase>('logo');
  const [showBar, setShowBar] = useState(false);

  useEffect(() => {
    // Phase 1: Logo appears instantly (0s - 5s)
    const barTimer = window.setTimeout(() => {
      setShowBar(true);
      setPhase('bar');
    }, 5000);

    // Phase 2: Bar runs for 10s (5s - 15s), then fade out bar (15s - 16s)
    const fadeBarTimer = window.setTimeout(() => {
      setPhase('fading_bar');
      onFadeStart?.();
    }, 15000);

    // Phase 3: Pure black screen hold for 2s (16s - 18s)
    const blackHoldTimer = window.setTimeout(() => {
      setPhase('black_hold');
    }, 16000);

    // Phase 4: Fade to app over 950ms (18s onwards)
    const fadeAppTimer = window.setTimeout(() => {
      setPhase('fading_app');
    }, 18000);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
      onComplete?.();
    }, 18950);

    return () => {
      window.clearTimeout(barTimer);
      window.clearTimeout(fadeBarTimer);
      window.clearTimeout(blackHoldTimer);
      window.clearTimeout(fadeAppTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFadeStart, onComplete]);

  if (phase === 'done') {
    return null;
  }

  const isFadingApp = phase === 'fading_app';
  const isBlackHold = phase === 'black_hold' || isFadingApp;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden select-none bg-[#000000]"
      style={{
        opacity: isFadingApp ? 0 : 1,
        transition: 'opacity 950ms cubic-bezier(0.22, 1, 0.36, 1)',
        willChange: 'opacity',
      }}
    >
      <div className="relative flex flex-col items-center justify-center">
        {/* Favicon Snowflake Logo - stays up in position throughout boot sequence */}
        <div
          className="flex items-center justify-center"
          style={{
            opacity: isBlackHold ? 0 : 1,
            transition: 'opacity 600ms cubic-bezier(0.22, 1, 0.36, 1)',
            animation: !isBlackHold ? 'winBootBreathe 3.4s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite' : 'none',
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 64 64"
            className="w-[78px] h-[78px] sm:w-[92px] sm:h-[92px]"
            fill="none"
            stroke="#ffffff"
            strokeWidth="5.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              filter: 'drop-shadow(0 10px 28px rgba(255, 255, 255, 0.2))',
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

        {/* Loading Bar - shows up after 5s and animates smoothly using inline keyframe/marquee */}
        {showBar && (
          <div
            className="relative mt-12 sm:mt-16 w-[180px] sm:w-[210px] h-[4px] rounded-full bg-white/[0.12] overflow-hidden"
            style={{
              opacity: phase === 'fading_bar' ? 0 : 1,
              transition: 'opacity 600ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <div
              className="absolute inset-y-0 w-24 rounded-full"
              style={{
                background: 'linear-gradient(90deg, transparent, #ffffff, transparent)',
                boxShadow: '0 0 12px rgba(255, 255, 255, 0.8)',
                animation: 'winBootMarqueeFlow 1400ms cubic-bezier(0.4, 0, 0.2, 1) infinite',
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
