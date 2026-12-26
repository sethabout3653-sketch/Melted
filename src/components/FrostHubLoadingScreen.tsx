import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FrostedSnowflake } from './FrostHubLogo';

interface FrostHubLoadingScreenProps {
  onComplete?: () => void;
  /** When true, inner logo & dots fade to black (0.4s) while the black backdrop stays opaque for a seamless handoff to the Welcome screen. */
  holdBlackOnComplete?: boolean;
}

const IS_BOOT_PERF_LITE =
  typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
const SPINNER_DELAY_MS = IS_BOOT_PERF_LITE ? 10000 : 2000;
const SPINNER_DURATION_MS = IS_BOOT_PERF_LITE ? 0 : 5000;
const BOOT_DURATION_MS = IS_BOOT_PERF_LITE ? 220 : SPINNER_DELAY_MS + SPINNER_DURATION_MS;
const FADE_DURATION_MS = IS_BOOT_PERF_LITE ? 150 : 400;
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

    if (!IS_BOOT_PERF_LITE && !audioPlayedRef.current) {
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

    if (!IS_BOOT_PERF_LITE) {
      const audio = new Audio('/assets/aistudio/undertale-flicker_cab9144e.mp3');
      audio.preload = 'auto';
      audioRef.current = audio;

      spinnerTimerRef.current = window.setTimeout(() => {
        setShowSpinner(true);
      }, SPINNER_DELAY_MS);
    }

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
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#000000] select-none overflow-hidden transition-opacity duration-[400ms] ease-out ${
        isFading && !holdBlackOnComplete ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div
        className={`relative z-10 flex flex-col items-center justify-center gap-14 sm:gap-16 transition-opacity duration-[400ms] ease-out ${
          isFading ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Pure crisp white hexagonal snowflake — zero color glow or neon aura */}
        <div className={`relative flex items-center justify-center ${IS_BOOT_PERF_LITE ? '' : 'motion-safe:animate-[winBootLogoIn_640ms_cubic-bezier(0.22,1,0.36,1)_both]'}`}>
          <FrostedSnowflake
            strokeWidthScale={1}
            className={`w-20 h-20 sm:w-24 sm:h-24 text-white ${IS_BOOT_PERF_LITE ? '' : 'motion-safe:animate-[winBootSnowDrift_18s_linear_infinite]'}`}
          />
        </div>

        {/* Minimal crisp white orbiting dot ring — appears after 2s */}
        <div
          aria-hidden="true"
          className={`relative w-8 h-8 sm:w-9 sm:h-9 transition-opacity duration-300 ease-out ${
            showSpinner ? 'opacity-100' : 'opacity-0'
          }`}
        >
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
                  <span className="block mx-auto w-[4px] h-[4px] sm:w-[4.5px] sm:h-[4.5px] rounded-full bg-white/95" />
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
