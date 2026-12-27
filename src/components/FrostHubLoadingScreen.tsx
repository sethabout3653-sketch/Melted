import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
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
  const prefersReduced = useReducedMotion();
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
  const animateEntrance = !IS_BOOT_PERF_LITE && !prefersReduced;
  const animateOrbit = !IS_BOOT_PERF_LITE && !prefersReduced;

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Loading Frosted"
      onClick={triggerExit}
      initial={false}
      animate={{ opacity: isFading && !holdBlackOnComplete ? 0 : 1 }}
      transition={{ 
        duration: IS_BOOT_PERF_LITE ? 0.15 : 0.5, 
        ease: [0.25, 0.46, 0.45, 0.94],
        type: 'spring',
        stiffness: 200,
        damping: 25
      }}
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#000000] select-none overflow-hidden ${
        isFading && !holdBlackOnComplete ? 'pointer-events-none' : ''
      }`}
    >
      <motion.div
        className="relative z-10 flex flex-col items-center justify-center gap-14 sm:gap-16"
        initial={false}
        animate={{ opacity: isFading ? 0 : 1, scale: isFading ? 0.96 : 1 }}
        transition={{ 
          duration: IS_BOOT_PERF_LITE ? 0.15 : 0.5, 
          ease: [0.25, 0.46, 0.45, 0.94],
          type: 'spring',
          stiffness: 200,
          damping: 25
        }}
      >
        {/* Pure crisp white hexagonal snowflake — zero color glow or neon aura */}
        <motion.div
          className="relative flex items-center justify-center will-change-transform"
          initial={animateEntrance ? { opacity: 0, scale: 0.62, rotate: -70 } : false}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={
            animateEntrance
              ? { 
                  type: 'spring', 
                  stiffness: 200, 
                  damping: 20, 
                  mass: 0.9,
                  duration: 0.8
                }
              : { duration: 0.01 }
          }
        >
          <motion.div
            animate={
              animateEntrance
                ? { y: [0, -5, 0, 4, 0], rotate: [0, 4, 0, -4, 0] }
                : undefined
            }
            transition={
              animateEntrance
                ? { 
                    duration: 10, 
                    repeat: Infinity, 
                    ease: [0.25, 0.46, 0.45, 0.94],
                    type: 'spring',
                    stiffness: 80,
                    damping: 15
                  }
                : undefined
            }
            className="will-change-transform"
          >
            <FrostedSnowflake
              strokeWidthScale={1}
              className="w-20 h-20 sm:w-24 sm:h-24 text-white"
            />
          </motion.div>
        </motion.div>

        {/* Minimal crisp white orbiting dot ring — appears after 2s */}
        <div
          aria-hidden="true"
          className={`relative w-8 h-8 sm:w-9 sm:h-9 transition-opacity duration-300 ease-out ${
            showSpinner ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {showSpinner && (
            <>
              {DOT_DELAYS_MS.map((delayMs, idx) =>
                animateOrbit ? (
                  <motion.span
                    key={delayMs}
                    className="absolute inset-0 will-change-transform"
                    initial={{ rotate: 180, opacity: 0 }}
                    animate={{ rotate: [180, 540], opacity: [0, 1, 1, 1] }}
                    transition={{
                      duration: 4,
                      delay: delayMs / 1000,
                      repeat: Infinity,
                      ease: [0.25, 0.46, 0.45, 0.94],
                      type: 'spring',
                      stiffness: 100,
                      damping: 15
                    }}
                  >
                    <span
                      className="block mx-auto w-[4px] h-[4px] sm:w-[4.5px] sm:h-[4.5px] rounded-full bg-white/95"
                      style={{ opacity: 1 - idx * 0.14 }}
                    />
                  </motion.span>
                ) : (
                  <span
                    key={delayMs}
                    className="absolute inset-0"
                    style={{ opacity: 0 }}
                  >
                    <span className="block mx-auto w-[4px] h-[4px] sm:w-[4.5px] sm:h-[4.5px] rounded-full bg-white/95" />
                  </span>
                )
              )}
              {!animateOrbit && (
                <motion.span
                  className="absolute inset-0 rounded-full border-2 border-white/25 border-t-white"
                  animate={prefersReduced ? undefined : { rotate: [0, 360] }}
                  transition={
                    prefersReduced
                      ? undefined
                      : { 
                          duration: 1.5, 
                          repeat: Infinity, 
                          ease: [0.25, 0.46, 0.45, 0.94],
                          type: 'spring',
                          stiffness: 150,
                          damping: 20
                        }
                  }
                />
              )}
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

export default FrostHubLoadingScreen;
