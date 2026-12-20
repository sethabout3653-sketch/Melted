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
const DOT_DELAYS_MS = [0, 115, 230, 345, 460] as const;

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onComplete,
  holdBlackOnComplete = false,
}) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');
  const [showSpinner, setShowSpinner] = useState(false);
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

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Frosted"
      onClick={triggerExit}
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-black select-none transition-opacity duration-[400ms] ease-out ${isFading && !holdBlackOnComplete ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
    >
      <div
        className={`flex flex-col items-center justify-center gap-16 sm:gap-20 transition-opacity duration-[400ms] ease-out ${isFading ? 'opacity-0' : 'opacity-100'}`}
      >
        {/* Frosted snowflake mark - follows accent color */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 64 64"
          aria-hidden="true"
          className="w-20 h-20 sm:w-24 sm:h-24 text-[var(--brand-blue)] drop-shadow-[0_0_22px_var(--brand-blue-glow)]"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <defs>
            <radialGradient id="loading-glow" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.75" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g>
            {/* Outer branches */}
            {[0, 60, 120, 180, 240, 300].map((angle) => (
              <g key={`main-outer-${angle}`} transform={`rotate(${angle} 32 32)`}>
                <line x1="32" y1="32" x2="32" y2="6" />
                <line x1="32" y1="16" x2="26" y2="14" strokeWidth="2.2" />
                <line x1="32" y1="16" x2="38" y2="14" strokeWidth="2.2" />
                <line x1="32" y1="24" x2="27.5" y2="22.5" strokeWidth="1.8" />
                <line x1="32" y1="24" x2="36.5" y2="22.5" strokeWidth="1.8" />
              </g>
            ))}
            {/* Inner branches */}
            {[30, 90, 150, 210, 270, 330].map((angle) => (
              <g key={`main-inner-${angle}`} transform={`rotate(${angle} 32 32)`}>
                <line x1="32" y1="32" x2="32" y2="14" strokeWidth="2.4" />
                <line x1="32" y1="22" x2="28.5" y2="20.5" strokeWidth="1.8" />
                <line x1="32" y1="22" x2="35.5" y2="20.5" strokeWidth="1.8" />
              </g>
            ))}
            {/* Center glow */}
            <circle cx="32" cy="32" r="4.5" fill="url(#loading-glow)" opacity="0.7">
              <animate attributeName="opacity" values="0.35;0.85;0.35" dur="2.8s" repeatCount="indefinite" />
            </circle>
            <circle cx="32" cy="32" r="1.8" fill="currentColor" opacity="0.95" />
          </g>
        </svg>

        {/* Minimal orbiting dot ring — appears after 2s */}
        <div aria-hidden="true" className="relative w-9 h-9 sm:w-10 sm:h-10">
          {showSpinner && (
            <>
              {DOT_DELAYS_MS.map((delayMs) => (
                <span
                  key={delayMs}
                  className="absolute inset-0 motion-safe:animate-[winBootOrbit_3200ms_infinite] motion-reduce:hidden"
                  style={{
                    animationDelay: `${delayMs}ms`,
                    opacity: 0,
                  }}
                >
                  <span className="block mx-auto w-[4.5px] h-[4.5px] sm:w-[5px] sm:h-[5px] rounded-full bg-white/90" />
                </span>
              ))}
              <span className="hidden motion-reduce:block absolute inset-0 rounded-full border-2 border-white/25 border-t-white" />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default FrostHubLoadingScreen;
