import React, { useCallback, useEffect, useRef, useState } from 'react';

interface FrostHubLoadingScreenProps {
  onComplete?: () => void;
  /** When true, inner logo & dots fade to black (0.4s) while the black backdrop stays opaque for a seamless handoff to the Welcome screen. */
  holdBlackOnComplete?: boolean;
}

const SPINNER_DELAY_MS = 2000;
const SPINNER_DURATION_MS = 5000;
const BOOT_DURATION_MS = SPINNER_DELAY_MS + SPINNER_DURATION_MS;
const FADE_DURATION_MS = 400;
const ARM_ANGLES = [0, 60, 120, 180, 240, 300] as const;
const DOT_DELAYS_MS = [0, 115, 230, 345, 460] as const;

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onComplete,
  holdBlackOnComplete = false,
}) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');
  const [showSpinner, setShowSpinner] = useState(false);
  const [showSnowflakes, setShowSnowflakes] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioPlayedRef = useRef(false);
  const exitingRef = useRef(false);
  const spinnerTimerRef = useRef<number | undefined>(undefined);
  const mainTimerRef = useRef<number | undefined>(undefined);
  const unmountTimerRef = useRef<number | undefined>(undefined);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const triggerExit = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;

    if (spinnerTimerRef.current !== undefined) {
      window.clearTimeout(spinnerTimerRef.current);
      spinnerTimerRef.current = undefined;
    }

    if (mainTimerRef.current !== undefined) {
      window.clearTimeout(mainTimerRef.current);
      mainTimerRef.current = undefined;
    }

    if (!audioPlayedRef.current) {
      audioPlayedRef.current = true;
      audioRef.current?.play().catch(() => {});
    }

    setPhase('fading');
    unmountTimerRef.current = window.setTimeout(() => {
      setPhase('done');
      onCompleteRef.current?.();
    }, FADE_DURATION_MS);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('frostHubFirstVisit', 'false');
    } catch {
      // Ignore storage access errors
    }

    const audio = new Audio('/assets/aistudio/undertale-flicker_cab9144e.mp3');
    audio.preload = 'auto';
    audioRef.current = audio;

    spinnerTimerRef.current = window.setTimeout(() => {
      setShowSpinner(true);
      setShowSnowflakes(true);
    }, SPINNER_DELAY_MS);

    mainTimerRef.current = window.setTimeout(triggerExit, BOOT_DURATION_MS);

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = (event.target || document.activeElement) as HTMLElement | null;
      const tag = (target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        triggerExit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (spinnerTimerRef.current !== undefined) window.clearTimeout(spinnerTimerRef.current);
      if (mainTimerRef.current !== undefined) window.clearTimeout(mainTimerRef.current);
      if (unmountTimerRef.current !== undefined) window.clearTimeout(unmountTimerRef.current);
    };
  }, [triggerExit]);

  if (phase === 'done') return null;

  const isFading = phase === 'fading';

  // Snowflake decoration component (using CSS symbols)
  const SnowflakeDecoration = ({ className = '', delay = 0, scaleFactor = 1 }: any) => (
    <svg
      className={`absolute ${className}`}
      viewBox="0 0 64 64"
      style={{
        left: `${Math.random() * 100}%`,
        top: '-20px',
        animationDelay: `${delay}s`,
        transform: `scale(${scaleFactor})`,
      }}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="4"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <g>
        <circle cx="32" cy="32" r="3" fill="currentColor" />
        <circle cx="32" cy="32" r="6" fill="none" stroke-width="2" />
        {[0, 60, 120, 180, 240, 300].map((angle) => (
          <g key={`outer-${angle}`} transform={`rotate(${angle} 32 32)`}>
            <line x1="32" y1="32" x2="32" y2="8" />
            <line x1="32" y1="18" x2="26" y2="16" stroke-width="2" />
            <line x1="32" y1="18" x2="38" y2="16" stroke-width="2" />
          </g>
        ))}
        {[30, 90, 150, 210, 270, 330].map((angle) => (
          <g key={`inner-${angle}`} transform={`rotate(${angle} 32 32)`}>
            <line x1="32" y1="32" x2="32" y2="14" stroke-width="2.5" />
            <line x1="32" y1="22" x2="28" y2="21" stroke-width="2" />
            <line x1="32" y1="22" x2="36" y2="21" stroke-width="2" />
          </g>
        ))}
      </g>
    </svg>
  );

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Frosted"
      onClick={triggerExit}
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-black select-none transition-opacity duration-[400ms] ease-out ${isFading && !holdBlackOnComplete ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
    >
      {/* Beautiful snowflake decorations falling animated */}
      {showSnowflakes &&
        Array.from({ length: 12 }).map((_, i) => (
          <SnowflakeDecoration
            key={`snow-${i}`}
            className={`frost-background ${i % 3 === 0 ? 'sparkling' : ''}`}
            delay={i * 1}
            scaleFactor={1 + (i % 3) * 0.3}
          />
        ))}

      <div
        className={`flex flex-col items-center justify-center gap-16 sm:gap-20 transition-opacity duration-[400ms] ease-out ${isFading ? 'opacity-0' : 'opacity-100'}`}
      >
        {/* Frost logo mark - replaced with beautiful snowflake */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 64 64"
          aria-hidden="true"
          className={`w-20 h-20 sm:w-24 sm:h-24 transition-all duration-500 ${showSpinner ? 'scale-100 opacity-100' : 'scale-0 opacity-0'}`}
          style={{
            color: 'var(--brand-blue)',
          }}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {showSpinner && (
            <g>
              {/* Decorative falling snowflakes around the main logo */}
              {[0, 4, 8].map((offsetAngle) => (
                <g
                  key={`orb-${offsetAngle}`}
                  transform={`rotate(${offsetAngle * 90} 32 32) translate(0, -30)`}
                >
                  <line x1="0" y1="0" x2="0" y2="-12" stroke="currentColor" strokeWidth="2" />
                  <line x1="0" y1="-5" x2="-5" y2="-7" stroke="currentColor" strokeWidth="1.5" />
                  <line x1="0" y1="-5" x2="5" y2="-7" stroke="currentColor" strokeWidth="1.5" />
                </g>
              ))}

              {/* Main intricate snowflake */}
              <g>
                {[0, 60, 120, 180, 240, 300].map((angle) => (
                  <g key={`main-outer-${angle}`} transform={`rotate(${angle} 32 32)`}>
                    <line x1="32" y1="32" x2="32" y2="6" />
                    <line x1="32" y1="16" x2="26" y2="14" strokeWidth="2" />
                    <line x1="32" y1="16" x2="38" y2="14" strokeWidth="2" />
                  </g>
                ))}
                {[30, 90, 150, 210, 270, 330].map((angle) => (
                  <g key={`main-inner-${angle}`} transform={`rotate(${angle} 32 32)`}>
                    <line x1="32" y1="32" x2="32" y2="12" strokeWidth="3" />
                    <line x1="32" y1="20" x2="28" y2="19" strokeWidth="2" />
                    <line x1="32" y1="20" x2="36" y2="19" strokeWidth="2" />
                  </g>
                ))}
                {/* Center glow */}
                <circle cx="32" cy="32" r="4" fill="url(#loading-glow)" opacity="0.6">
                  <animate attributeName="opacity" values="0.4;0.9;0.4" dur="2.5s" repeatCount="indefinite" />
                </circle>
              </g>

              <defs>
                <radialGradient id="loading-glow" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </radialGradient>
              </defs>
            </g>
          )}
        </svg>

        {/* Decorative twinkling snowflakes around the spinner */}
        {showSpinner &&
          Array.from({ length: 6 }).map((_, i) => (
            <div
              key={`direction-${i}`}
              className={`absolute transition-all duration-3000 ease-in-out ${i % 2 === 0 ? 'top-1/2 translate-x-12 rotate-[-15deg]' : 'top-1/2 translate-x-[-1.5rem] rotate-[15deg]'}`}
              style={{
                animation: `whirlwind ${3 + i}s linear infinite`,
                animationDelay: `${i * 0.5}s`,
              }}
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 64 64"
                fill="none"
                stroke="currentColor"
                stroke-width="3"
                opacity="0.7"
              >
                {[0, 60, 120, 180, 240, 300].map((angle) => (
                  <line
                    key={`spoke-${angle}`}
                    x1="32"
                    y1="32"
                    x2="32"
                    y2="8"
                    transform={`rotate(${angle} 32 32)`}
                  />
                ))}
              </svg>
            </div>
          ))}

        {/* Minimal sophisticated orbiting dot ring — appears after 2s */}
        <div
          aria-hidden="true"
          className="relative w-9 h-9 sm:w-10 sm:h-10"
        >
          {showSpinner && (
            <>
              {DOT_DELAYS_MS.map((delayMs, index) => (
                <span
                  key={delayMs}
                  className="absolute inset-0 motion-safe:animate-[winBootOrbit_3200ms_infinite] motion-reduce:hidden"
                  style={{
                    animationDelay: `${delayMs}ms`,
                    opacity: 0,
                  }}
                >
                  <span
                    className="block mx-auto w-[4.5px] h-[4.5px] sm:w-[5px] sm:h-[5px] rounded-full transition-all duration-500"
                    style={{
                      backgroundColor: 'var(--brand-blue)',
                      boxShadow: `0 0 ${6 - index}px var(--brand-blue-glow)`,
                    }}
                    data-dot={index}
                  />
                </span>
              ))}
              <span className="hidden motion-reduce:block absolute inset-0 rounded-full border-2 border-transparent border-t-white/40" />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default FrostHubLoadingScreen;
