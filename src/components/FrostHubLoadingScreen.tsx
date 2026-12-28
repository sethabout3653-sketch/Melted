import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { FrostedSnowflake } from './FrostHubLogo';
import { Progress } from './ui/progress';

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

// Calculate progress value (0-100)
const getProgressValue = (showSpinner: boolean) => {
  if (!showSpinner) return 0;
  const elapsed = Date.now() - SPINNER_DELAY_MS;
  const progress = Math.min(100, Math.max(0, (elapsed / SPINNER_DURATION_MS) * 100));
  return progress;
};

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onComplete,
  holdBlackOnComplete = false,
}) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');
  const [showSpinner, setShowSpinner] = useState(false);
  const [displayProgress, setDisplayProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioPlayedRef = useRef(false);
  const exitingRef = useRef(false);
  const spinnerTimerRef = useRef<number | undefined>(undefined);
  const mainTimerRef = useRef<number | undefined>(undefined);
  const unmountTimerRef = useRef<number | undefined>(undefined);
  const onCompleteRef = useRef(onComplete);
  const prefersReduced = useReducedMotion();
  const animationRef = useRef<number | undefined>(undefined);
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

  // Cleanup audio when component unmounts
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
    };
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
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
        event.preventDefault();
        triggerExit();
      }
    };

    // Handle window close/unload to stop audio
    const handleBeforeUnload = () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (spinnerTimerRef.current !== undefined) window.clearTimeout(spinnerTimerRef.current);
      if (mainTimerRef.current !== undefined) window.clearTimeout(mainTimerRef.current);
      if (unmountTimerRef.current !== undefined) window.clearTimeout(unmountTimerRef.current);
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [triggerExit]);

  // Animation loop for smooth progress updates
  useEffect(() => {
    const animateProgress = () => {
      const actualProgress = getProgressValue(showSpinner);
      
      setDisplayProgress(prev => {
        const diff = actualProgress - prev;
        
        // If we're very close to the target, just set it directly
        if (Math.abs(diff) < 0.5) {
          return actualProgress;
        }
        
        // Move towards the target with easing
        const easeFactor = 0.1; // Lower values = slower animation
        const newValue = prev + diff * easeFactor;
        
        animationRef.current = requestAnimationFrame(animateProgress);
        return newValue;
      });
    };

    // Start animation when spinner is shown
    if (showSpinner) {
      animationRef.current = requestAnimationFrame(animateProgress);
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [showSpinner]);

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
      transition={{ duration: IS_BOOT_PERF_LITE ? 0.15 : 0.4, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#000000] select-none overflow-hidden ${
        isFading && !holdBlackOnComplete ? 'pointer-events-none' : ''
      }`}
    >
      <motion.div
        className="relative z-10 flex flex-col items-center justify-center gap-14 sm:gap-16"
        initial={false}
        animate={{ opacity: isFading ? 0 : 1, scale: isFading ? 0.96 : 1 }}
        transition={{ duration: IS_BOOT_PERF_LITE ? 0.15 : 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Pure crisp white hexagonal snowflake — zero color glow or neon aura */}
        <motion.div
          className="relative flex items-center justify-center will-change-transform"
          initial={animateEntrance ? { opacity: 0, scale: 0.62, rotate: -70 } : false}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={
            animateEntrance
              ? { type: 'spring', stiffness: 180, damping: 16, mass: 0.8 }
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
                ? { duration: 9, repeat: Infinity, ease: 'easeInOut' }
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

        {/* Progress bar — appears after 2s */}
        <div
          aria-hidden="true"
          className={`w-32 sm:w-40 transition-opacity duration-300 ease-out ${
            showSpinner ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {showSpinner && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
              className="space-y-2"
            >
              <Progress value={displayProgress} />
              <motion.div
                className="flex justify-between items-center text-xs text-white/70"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2, duration: 0.3 }}
              >
                <span>Frosted</span>
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.3, duration: 0.3 }}
                >
                  {Math.floor(displayProgress)}%
                </motion.span>
              </motion.div>
            </motion.div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

export default FrostHubLoadingScreen;
