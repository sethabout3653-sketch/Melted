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
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-black select-none transition-opacity duration-[400ms] ease-out ${
        isFading && !holdBlackOnComplete ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div
        className={`flex flex-col items-center justify-center gap-16 sm:gap-20 transition-opacity duration-[400ms] ease-out ${
          isFading ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Frosted favicon mark matching /favicon.svg — shown instantly */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 64 64"
          aria-hidden="true"
          className="w-20 h-20 sm:w-24 sm:h-24 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {ARM_ANGLES.map((angle) => (
            <g key={angle} transform={`rotate(${angle} 32 32)`}>
              <line x1="32" y1="32" x2="32" y2="5" />
              <line x1="32" y1="13" x2="25" y2="6" />
              <line x1="32" y1="13" x2="39" y2="6" />
              <line x1="32" y1="21" x2="26.5" y2="15.5" />
              <line x1="32" y1="21" x2="37.5" y2="15.5" />
            </g>
          ))}
        </svg>

        {/* Minimal Windows-style orbiting dot ring — appears after 2s */}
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
                    className="block mx-auto w-[4.5px] h-[4.5px] sm:w-[5px] sm:h-[5px] rounded-full bg-white"
                    data-dot={index}
                  />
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
