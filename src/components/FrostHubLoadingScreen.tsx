import React, { useEffect, useState } from 'react';

type BootPhase = 'logo' | 'spinner' | 'fading_spinner' | 'black_hold' | 'fading_app' | 'done';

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
  const [showSpinner, setShowSpinner] = useState(false);

  useEffect(() => {
    // Phase 1: Logo appears instantly on pure black screen (Windows 11 style)
    const spinnerTimer = window.setTimeout(() => {
      setShowSpinner(true);
      setPhase('spinner');
    }, 1800);

    // Phase 2: Windows 11 Progress Ring runs, then fades out cleanly
    const fadeSpinnerTimer = window.setTimeout(() => {
      setPhase('fading_spinner');
      onFadeStart?.();
    }, 11800);

    // Phase 3: Pure black screen hold before desktop/app reveal (exact Win11 transition feel)
    const blackHoldTimer = window.setTimeout(() => {
      setPhase('black_hold');
    }, 12400);

    // Phase 4: Fade into app
    const fadeAppTimer = window.setTimeout(() => {
      setPhase('fading_app');
    }, 13400);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
      onComplete?.();
    }, 14250);

    return () => {
      window.clearTimeout(spinnerTimer);
      window.clearTimeout(fadeSpinnerTimer);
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
    <>
      <style>{`
        @keyframes win11RingRotate {
          0% {
            transform: rotate(0deg);
          }
          100% {
            transform: rotate(360deg);
          }
        }

        @keyframes win11RingDash {
          0% {
            stroke-dasharray: 1, 150;
            stroke-dashoffset: 0;
          }
          50% {
            stroke-dasharray: 92, 150;
            stroke-dashoffset: -28;
          }
          100% {
            stroke-dasharray: 92, 150;
            stroke-dashoffset: -124;
          }
        }

        @keyframes frostLogoAppear {
          0% {
            opacity: 0;
            transform: scale(0.96);
          }
          100% {
            opacity: 1;
            transform: scale(1);
          }
        }
      `}</style>

      <div
        role="status"
        aria-live="polite"
        aria-label="Loading FrostHub"
        className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden select-none bg-[#000000]"
        style={{
          opacity: isFadingApp ? 0 : 1,
          transition: 'opacity 850ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'opacity',
        }}
      >
        {/* Center Container anchored identically to Windows 11 BIOS/Boot layout */}
        <div className="relative flex flex-col items-center justify-center">
          {/* Frosted Glass Snowflake Favicon Container */}
          <div
            className="relative flex items-center justify-center w-[96px] h-[96px] sm:w-[112px] sm:h-[112px] rounded-[26px]"
            style={{
              opacity: isBlackHold ? 0 : 1,
              transition: 'opacity 450ms cubic-bezier(0.22, 1, 0.36, 1)',
              animation: 'frostLogoAppear 650ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
              background:
                'linear-gradient(145deg, rgba(255, 255, 255, 0.14) 0%, rgba(186, 230, 253, 0.06) 50%, rgba(255, 255, 255, 0.03) 100%)',
              backdropFilter: 'blur(20px) saturate(160%)',
              WebkitBackdropFilter: 'blur(20px) saturate(160%)',
              boxShadow:
                '0 18px 45px rgba(0, 0, 0, 0.85), inset 0 1px 1px rgba(255, 255, 255, 0.32), inset 0 -1px 2px rgba(125, 211, 252, 0.15)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
            }}
          >
            {/* Subtle top-left specular frost sheen */}
            <div
              className="pointer-events-none absolute inset-0 rounded-[26px]"
              style={{
                background:
                  'radial-gradient(circle at 25% 20%, rgba(255, 255, 255, 0.25), transparent 60%)',
              }}
            />

            {/* Snowflake Favicon SVG */}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 64 64"
              className="relative z-10 w-[56px] h-[56px] sm:w-[66px] sm:h-[66px]"
              fill="none"
              stroke="url(#frostedSnowflakeGrad)"
              strokeWidth="5.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                filter: 'drop-shadow(0 4px 12px rgba(186, 230, 253, 0.35))',
              }}
            >
              <defs>
                <linearGradient id="frostedSnowflakeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
                  <stop offset="55%" stopColor="#e0f2fe" stopOpacity="0.92" />
                  <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.85" />
                </linearGradient>
              </defs>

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

          {/* Exact Windows 11 Boot Progress Ring (Positioned below logo just like Win11) */}
          <div
            className="mt-16 sm:mt-20 flex items-center justify-center h-[36px] w-[36px]"
            style={{
              opacity:
                !showSpinner || phase === 'fading_spinner' || isBlackHold ? 0 : 1,
              transition: 'opacity 400ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {showSpinner && (
              <svg
                viewBox="0 0 50 50"
                className="w-[32px] h-[32px] sm:w-[36px] sm:h-[36px]"
                style={{
                  animation: 'win11RingRotate 2s linear infinite',
                }}
              >
                <circle
                  cx="25"
                  cy="25"
                  r="20"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  style={{
                    animation: 'win11RingDash 1.5s cubic-bezier(0.4, 0, 0.2, 1) infinite',
                  }}
                />
              </svg>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default FrostHubLoadingScreen;
