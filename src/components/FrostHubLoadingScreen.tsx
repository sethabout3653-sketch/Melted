import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { FrostedSnowflake } from './FrostHubLogo';
import { MacOSBootProgress } from './cultui/macos-boot-progress';

interface FrostHubLoadingScreenProps {
  onComplete?: () => void;
  /** When true, inner logo & progress bar fade to black (0.45s) while the black backdrop stays opaque for a seamless handoff to the Welcome screen. */
  holdBlackOnComplete?: boolean;
}

const IS_BOOT_PERF_LITE =
  typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

// After the Mac startup sound finishes, show the continuous 8-second progress bar.
const BAR_DURATION_MS = 8000;
const SOUND_MAX_WAIT_MS = 6500;
const AUTOPLAY_FALLBACK_MS = 250;
const FADE_DURATION_MS = IS_BOOT_PERF_LITE ? 120 : 280;

/**
 * Continuous linear progression so the progress bar moves steadily from 0 to 100
 * for the full 8-second duration with no pauses or stalls.
 */
function sampleContinuousBootProgress(t: number): number {
  return Math.min(1, Math.max(0, t)) * 100;
}

const STARTUP_SOUND_URL = '/api/sounds/myinstants/startup?v=macos-46622';

let activeStartupAudio: HTMLAudioElement | null = null;
let pendingUnlockCleanup: (() => void) | null = null;

function getStartupAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || IS_BOOT_PERF_LITE) return null;
  if (!activeStartupAudio) {
    const audio = new Audio(STARTUP_SOUND_URL);
    audio.preload = 'auto';
    audio.volume = 0.85;
    audio.load();
    activeStartupAudio = audio;
  }
  return activeStartupAudio;
}

// Kick off eager fetch at module evaluation time so the sound is buffered before mount.
if (typeof window !== 'undefined' && !IS_BOOT_PERF_LITE) {
  getStartupAudio();
}

function stopStartupAudio(): void {
  if (pendingUnlockCleanup) {
    pendingUnlockCleanup();
    pendingUnlockCleanup = null;
  }
  if (activeStartupAudio) {
    try {
      activeStartupAudio.pause();
      activeStartupAudio.currentTime = 0;
    } catch {}
  }
}

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onComplete,
  holdBlackOnComplete = false,
}) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');
  const [showBar, setShowBar] = useState(false);
  const [displayProgress, setDisplayProgress] = useState(0);
  const exitingRef = useRef(false);
  const barStartedRef = useRef(false);
  const soundFallbackTimerRef = useRef<number | undefined>(undefined);
  const mainTimerRef = useRef<number | undefined>(undefined);
  const unmountTimerRef = useRef<number | undefined>(undefined);
  const barStartRef = useRef<number | null>(null);
  const animationRef = useRef<number | undefined>(undefined);
  const onCompleteRef = useRef(onComplete);
  const prefersReduced = useReducedMotion();
  onCompleteRef.current = onComplete;

  const triggerExit = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;

    if (soundFallbackTimerRef.current !== undefined) {
      window.clearTimeout(soundFallbackTimerRef.current);
      soundFallbackTimerRef.current = undefined;
    }
    if (mainTimerRef.current !== undefined) {
      window.clearTimeout(mainTimerRef.current);
      mainTimerRef.current = undefined;
    }
    if (animationRef.current !== undefined) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = undefined;
    }

    stopStartupAudio();
    setDisplayProgress(100);
    setPhase('fading');
    unmountTimerRef.current = window.setTimeout(() => {
      setPhase('done');
      onCompleteRef.current?.();
    }, FADE_DURATION_MS);
  }, []);

  const startProgressBar = useCallback(() => {
    if (exitingRef.current || barStartedRef.current) return;
    barStartedRef.current = true;

    if (soundFallbackTimerRef.current !== undefined) {
      window.clearTimeout(soundFallbackTimerRef.current);
      soundFallbackTimerRef.current = undefined;
    }

    barStartRef.current = performance.now();
    setShowBar(true);
    mainTimerRef.current = window.setTimeout(triggerExit, BAR_DURATION_MS);
  }, [triggerExit]);

  useEffect(() => {
    try {
      localStorage.setItem('frostHubFirstVisit', 'false');
    } catch {
      // Ignore storage access errors
    }

    let cancelled = false;
    const audio = getStartupAudio();
    const onEnded = () => {
      if (!cancelled) startProgressBar();
    };
    const onError = () => {
      if (!cancelled) startProgressBar();
    };

    if (!audio) {
      startProgressBar();
    } else {
      audio.addEventListener('ended', onEnded, { once: true });
      audio.addEventListener('error', onError, { once: true });

      // Safety cap so boot never stalls if an audio stream hangs before firing `ended`.
      soundFallbackTimerRef.current = window.setTimeout(() => {
        if (!cancelled) startProgressBar();
      }, SOUND_MAX_WAIT_MS);

      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (cancelled || exitingRef.current) return;
          // Autoplay blocked: unlock once on first gesture while revealing the bar promptly.
          if (!pendingUnlockCleanup) {
            const onFirstGesture = () => {
              if (pendingUnlockCleanup) {
                pendingUnlockCleanup();
                pendingUnlockCleanup = null;
              }
              if (exitingRef.current) return;
              try {
                audio.currentTime = 0;
              } catch {}
              audio.play().catch(() => {});
            };
            const expiryTimer = window.setTimeout(() => {
              if (pendingUnlockCleanup) {
                pendingUnlockCleanup();
                pendingUnlockCleanup = null;
              }
            }, 15000);
            const cleanup = () => {
              window.clearTimeout(expiryTimer);
              window.removeEventListener('pointerdown', onFirstGesture);
              window.removeEventListener('keydown', onFirstGesture);
              window.removeEventListener('touchstart', onFirstGesture);
            };
            pendingUnlockCleanup = cleanup;
            window.addEventListener('pointerdown', onFirstGesture, { passive: true, once: true });
            window.addEventListener('keydown', onFirstGesture, { passive: true, once: true });
            window.addEventListener('touchstart', onFirstGesture, { passive: true, once: true });
          }

          if (soundFallbackTimerRef.current !== undefined) {
            window.clearTimeout(soundFallbackTimerRef.current);
          }
          soundFallbackTimerRef.current = window.setTimeout(() => {
            if (!cancelled) startProgressBar();
          }, AUTOPLAY_FALLBACK_MS);
        });
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = (event.target || document.activeElement) as HTMLElement | null;
      const tag = (target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (
        event.key === 'Escape' ||
        event.key === 'Enter' ||
        event.key === ' ' ||
        event.key === 'ArrowDown'
      ) {
        event.preventDefault();
        triggerExit();
      }
    };

    const handleBeforeUnload = () => {
      stopStartupAudio();
      if (activeStartupAudio) {
        activeStartupAudio.src = '';
        activeStartupAudio = null;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (audio) {
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('error', onError);
      }
      if (soundFallbackTimerRef.current !== undefined) window.clearTimeout(soundFallbackTimerRef.current);
      if (mainTimerRef.current !== undefined) window.clearTimeout(mainTimerRef.current);
      if (unmountTimerRef.current !== undefined) window.clearTimeout(unmountTimerRef.current);
      if (animationRef.current !== undefined) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [startProgressBar, triggerExit]);

  // Smooth rAF loop anchored to when the progress bar appears (after the startup sound finishes)
  useEffect(() => {
    if (!showBar || BAR_DURATION_MS <= 0) return;

    if (barStartRef.current === null) {
      barStartRef.current = performance.now();
    }

    let cancelled = false;
    const tick = (now: number) => {
      if (cancelled || exitingRef.current) return;
      const start = barStartRef.current ?? now;
      const normalized = Math.min(1, Math.max(0, (now - start) / BAR_DURATION_MS));
      const next = sampleContinuousBootProgress(normalized);

      setDisplayProgress(next);

      if (normalized < 1) {
        animationRef.current = requestAnimationFrame(tick);
      } else {
        animationRef.current = undefined;
      }
    };

    animationRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (animationRef.current !== undefined) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = undefined;
      }
    };
  }, [showBar, prefersReduced]);

  if (phase === 'done') return null;

  const isFading = phase === 'fading';
  const animateBarFade = !IS_BOOT_PERF_LITE && !prefersReduced;

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Loading Frosted"
      onClick={(e) => {
        e.stopPropagation();
        triggerExit();
      }}
      initial={false}
      animate={{ opacity: isFading && !holdBlackOnComplete ? 0 : 1 }}
      transition={{ duration: IS_BOOT_PERF_LITE ? 0.15 : 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#000000] select-none overflow-hidden ${
        isFading && !holdBlackOnComplete ? 'pointer-events-none' : ''
      }`}
    >
      <motion.div
        className="relative z-10 flex flex-col items-center justify-center gap-12 sm:gap-14"
        initial={false}
        animate={{ opacity: isFading ? 0 : 1 }}
        transition={{ duration: IS_BOOT_PERF_LITE ? 0.15 : 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Pure crisp white hexagonal snowflake — completely still */}
        <div className="relative flex items-center justify-center">
          <FrostedSnowflake
            strokeWidthScale={1}
            className="w-20 h-20 sm:w-24 sm:h-24 text-white"
          />
        </div>

        {/* Minimal macOS boot progress bar — revealed right after the startup sound finishes */}
        <motion.div
          initial={false}
          animate={{ opacity: showBar ? 1 : 0 }}
          transition={{ duration: animateBarFade ? 0.35 : 0.01, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center justify-center"
        >
          <MacOSBootProgress
            value={displayProgress}
            size="boot"
            ariaLabel="Starting Frosted"
          />
        </motion.div>
      </motion.div>
    </motion.div>
  );
};

export default FrostHubLoadingScreen;
