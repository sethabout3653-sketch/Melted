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

// macOS boot timing: exactly 8 seconds total (8000ms) as requested.
const TOTAL_BOOT_MS = 8000;
const BAR_DELAY_MS = IS_BOOT_PERF_LITE ? 10000 : 1200;
const COMPLETE_HOLD_MS = IS_BOOT_PERF_LITE ? 0 : 350;
const BAR_DURATION_MS = IS_BOOT_PERF_LITE ? 0 : TOTAL_BOOT_MS - BAR_DELAY_MS - COMPLETE_HOLD_MS;
const BOOT_DURATION_MS = IS_BOOT_PERF_LITE ? 220 : TOTAL_BOOT_MS;
const FADE_DURATION_MS = IS_BOOT_PERF_LITE ? 150 : 450;

/**
 * Staged macOS boot progression curve.
 * Maps normalized elapsed time [0..1] to progress [0..100] with realistic
 * initial jump, steady climb, brief firmware/system stalls, and smooth finish.
 */
function sampleMacOSBootProgress(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  const stops: Array<[number, number]> = [
    [0.0, 0],
    [0.08, 13],
    [0.18, 28],
    [0.29, 36], // Brief early firmware stall
    [0.39, 38],
    [0.54, 58],
    [0.65, 71], // Characteristic mid-late pause
    [0.77, 73],
    [0.88, 90],
    [0.96, 98],
    [1.0, 100],
  ];

  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, p0] = stops[i];
    const [t1, p1] = stops[i + 1];
    if (clamped >= t0 && clamped <= t1) {
      const localT = (clamped - t0) / (t1 - t0 || 1);
      // Smoothstep easing between stops for natural deceleration/acceleration
      const eased = localT * localT * (3 - 2 * localT);
      return p0 + (p1 - p0) * eased;
    }
  }
  return 100;
}

const STARTUP_SOUND_URL = '/api/sounds/myinstants/startup';

// Keep the startup audio alive outside React unmount lifecycle so the full
// Windows 7 startup chime finishes playing after the loading screen fades away.
let activeStartupAudio: HTMLAudioElement | null = null;
let pendingUnlockCleanup: (() => void) | null = null;

function preloadWindows7StartupAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || IS_BOOT_PERF_LITE) return null;
  if (!activeStartupAudio) {
    const audio = new Audio(STARTUP_SOUND_URL);
    audio.preload = 'auto';
    audio.volume = 0.8;
    activeStartupAudio = audio;
  }
  return activeStartupAudio;
}

function playWindows7StartupAudio(): void {
  if (typeof window === 'undefined' || IS_BOOT_PERF_LITE) return;
  const audio = preloadWindows7StartupAudio();
  if (!audio) return;

  try {
    audio.currentTime = 0;
  } catch {
    // Audio may not be seekable before metadata loads
  }

  const playPromise = audio.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(() => {
      // Autoplay blocked before first user gesture: play once on first interaction
      if (pendingUnlockCleanup) return;
      const onFirstGesture = () => {
        if (pendingUnlockCleanup) {
          pendingUnlockCleanup();
          pendingUnlockCleanup = null;
        }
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
    });
  }
}

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onComplete,
  holdBlackOnComplete = false,
}) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');
  const [showBar, setShowBar] = useState(false);
  const [displayProgress, setDisplayProgress] = useState(0);
  const audioPlayedRef = useRef(false);
  const exitingRef = useRef(false);
  const barTimerRef = useRef<number | undefined>(undefined);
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

    if (barTimerRef.current !== undefined) {
      window.clearTimeout(barTimerRef.current);
      barTimerRef.current = undefined;
    }

    if (mainTimerRef.current !== undefined) {
      window.clearTimeout(mainTimerRef.current);
      mainTimerRef.current = undefined;
    }

    if (animationRef.current !== undefined) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = undefined;
    }

    // Complete bar visually when exiting naturally or skipping
    setDisplayProgress(100);

    if (!IS_BOOT_PERF_LITE && !audioPlayedRef.current) {
      audioPlayedRef.current = true;
      playWindows7StartupAudio();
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
      preloadWindows7StartupAudio();

      barTimerRef.current = window.setTimeout(() => {
        barStartRef.current = performance.now();
        setShowBar(true);
      }, BAR_DELAY_MS);
    }

    mainTimerRef.current = window.setTimeout(triggerExit, BOOT_DURATION_MS);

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
      if (pendingUnlockCleanup) {
        pendingUnlockCleanup();
        pendingUnlockCleanup = null;
      }
      if (activeStartupAudio) {
        activeStartupAudio.pause();
        activeStartupAudio.src = '';
        activeStartupAudio = null;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (barTimerRef.current !== undefined) window.clearTimeout(barTimerRef.current);
      if (mainTimerRef.current !== undefined) window.clearTimeout(mainTimerRef.current);
      if (unmountTimerRef.current !== undefined) window.clearTimeout(unmountTimerRef.current);
      if (animationRef.current !== undefined) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [triggerExit]);

  // Smooth rAF loop anchored to actual bar start timestamp and 8-second sequence
  useEffect(() => {
    if (!showBar || IS_BOOT_PERF_LITE || BAR_DURATION_MS <= 0) return;

    if (barStartRef.current === null) {
      barStartRef.current = performance.now();
    }

    let cancelled = false;
    const tick = (now: number) => {
      if (cancelled || exitingRef.current) return;
      const start = barStartRef.current ?? now;
      const normalized = Math.min(1, Math.max(0, (now - start) / BAR_DURATION_MS));
      const next = prefersReduced
        ? normalized * 100
        : sampleMacOSBootProgress(normalized);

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

        {/* Minimal macOS boot progress bar — pure white pill, zero text or percentages */}
        <motion.div
          initial={false}
          animate={{ opacity: showBar ? 1 : 0 }}
          transition={{ duration: animateBarFade ? 0.45 : 0.01, ease: [0.16, 1, 0.3, 1] }}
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
