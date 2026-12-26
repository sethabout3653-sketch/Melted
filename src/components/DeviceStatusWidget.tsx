import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Timer,
  X,
} from 'lucide-react';
import { popoverVariants, frostIconSwap } from '../utils/animations';
import { Separator } from './ui/separator';

interface BatteryManagerLike extends EventTarget {
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
  level: number;
}

interface BatteryInfo {
  level: number; // 0..100
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
}

const PRESETS = [
  { label: '5m', seconds: 5 * 60 },
  { label: '10m', seconds: 10 * 60 },
  { label: '15m', seconds: 15 * 60 },
  { label: '30m', seconds: 30 * 60 },
  { label: '1h', seconds: 60 * 60 },
];

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatDurationMinutes(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 60 * 60 * 24) return null;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  if (hrs > 0) return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  return `${Math.max(1, mins)}m`;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration);
    };
    playTone(587.33, 0, 0.35);
    playTone(880, 0.18, 0.55);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {}
}

/**
 * Calm, unobtrusive live clock + real device battery readout + built-in countdown timer.
 * Uses only real browser Battery Status API (omits battery cleanly when unsupported).
 */
export const DeviceStatusWidget: React.FC = React.memo(() => {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState<number>(() => Date.now());
  const [battery, setBattery] = useState<BatteryInfo | null>(null);

  // Countdown timer state (deadline-based so low-power throttling never drifts time)
  const [timerDuration, setTimerDuration] = useState<number>(15 * 60);
  const [timerRemaining, setTimerRemaining] = useState<number>(0);
  const [timerDeadline, setTimerDeadline] = useState<number | null>(null);
  const [timerDone, setTimerDone] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('');

  const wrapRef = useRef<HTMLDivElement | null>(null);

  const isRunning = timerDeadline !== null;

  // Real Battery Status API
  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof (navigator as any).getBattery !== 'function') {
      return;
    }
    let mounted = true;
    let batteryObj: BatteryManagerLike | null = null;

    const sync = () => {
      if (!mounted || !batteryObj) return;
      setBattery({
        level: Math.round(Math.max(0, Math.min(1, batteryObj.level)) * 100),
        charging: Boolean(batteryObj.charging),
        chargingTime: batteryObj.chargingTime,
        dischargingTime: batteryObj.dischargingTime,
      });
    };

    (navigator as any)
      .getBattery()
      .then((b: BatteryManagerLike) => {
        if (!mounted || !b) return;
        batteryObj = b;
        sync();
        b.addEventListener('levelchange', sync);
        b.addEventListener('chargingchange', sync);
        b.addEventListener('chargingtimechange', sync);
        b.addEventListener('dischargingtimechange', sync);
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (batteryObj) {
        batteryObj.removeEventListener('levelchange', sync);
        batteryObj.removeEventListener('chargingchange', sync);
        batteryObj.removeEventListener('chargingtimechange', sync);
        batteryObj.removeEventListener('dischargingtimechange', sync);
      }
    };
  }, []);

  // Lightweight clock & timer tick (pauses UI updates when tab hidden, snaps on resume)
  useEffect(() => {
    const update = () => {
      const t = Date.now();
      setNow(t);
      if (timerDeadline !== null) {
        const left = Math.ceil((timerDeadline - t) / 1000);
        if (left <= 0) {
          setTimerDeadline(null);
          setTimerRemaining(0);
          setTimerDone(true);
          playGentleChime();
        } else {
          setTimerRemaining(left);
        }
      }
    };

    update();
    const intervalMs = isRunning || open ? 1000 : 15000;
    const id = window.setInterval(() => {
      if (!document.hidden || isRunning) {
        update();
      }
    }, intervalMs);

    const onVis = () => {
      if (!document.hidden) update();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [timerDeadline, isRunning, open]);

  // Close popover on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const startTimer = useCallback((seconds: number) => {
    const safe = Math.max(10, Math.min(24 * 3600, Math.round(seconds)));
    setTimerDuration(safe);
    setTimerRemaining(safe);
    setTimerDeadline(Date.now() + safe * 1000);
    setTimerDone(false);
  }, []);

  const toggleTimer = useCallback(() => {
    if (isRunning && timerDeadline !== null) {
      const left = Math.max(1, Math.ceil((timerDeadline - Date.now()) / 1000));
      setTimerRemaining(left);
      setTimerDeadline(null);
      return;
    }
    const base = timerRemaining > 0 ? timerRemaining : timerDuration;
    setTimerDone(false);
    setTimerRemaining(base);
    setTimerDeadline(Date.now() + base * 1000);
  }, [isRunning, timerDeadline, timerRemaining, timerDuration]);

  const resetTimer = useCallback(() => {
    setTimerDeadline(null);
    setTimerRemaining(0);
    setTimerDone(false);
  }, []);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = parseFloat(customMinutes);
    if (!Number.isFinite(mins) || mins <= 0) return;
    startTimer(mins * 60);
    setCustomMinutes('');
  };

  const nowDate = new Date(now);
  const timeLabel = nowDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const dateLabel = nowDate.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

  const BatteryIcon = !battery
    ? null
    : battery.charging
      ? BatteryCharging
      : battery.level <= 20
        ? BatteryLow
        : battery.level <= 60
          ? BatteryMedium
          : BatteryFull;

  const batteryColorClass = !battery
    ? ''
    : battery.charging
      ? 'text-emerald-500'
      : battery.level <= 20
        ? 'text-rose-500'
        : 'text-zinc-500 dark:text-zinc-400';

  const batteryDetail = !battery
    ? null
    : battery.charging
      ? (() => {
          const eta = formatDurationMinutes(battery.chargingTime);
          return eta ? `Charging · ${eta} left` : 'Charging';
        })()
      : (() => {
          const eta = formatDurationMinutes(battery.dischargingTime);
          return eta ? `On battery · ~${eta} left` : 'On battery';
        })();

  const hasActiveTimer = isRunning || timerRemaining > 0 || timerDone;

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (timerDone && !open) setTimerDone(false);
        }}
        aria-label="Clock, timer, and battery status"
        aria-expanded={open}
        className={`press flex items-center gap-2 sm:gap-2.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-full text-[12px] sm:text-[13px] font-medium tabular-nums whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
          timerDone
            ? 'frost-timer-pulse bg-amber-500/15 text-amber-600 dark:text-amber-300'
            : hasActiveTimer
              ? 'bg-[var(--brand-blue)]/12 text-[var(--brand-blue)]'
              : 'text-zinc-600 hover:text-zinc-950 hover:bg-black/[0.045] dark:text-zinc-300 dark:hover:text-white dark:hover:bg-white/[0.07]'
        }`}
      >
        {/* Timer readout when active, otherwise live clock */}
        <AnimatePresence mode="wait" initial={false}>
          {hasActiveTimer ? (
            <motion.span
              key="timer-readout"
              variants={frostIconSwap}
              initial="initial"
              animate="animate"
              exit="exit"
              className="flex items-center gap-1.5"
            >
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span>{timerDone ? 'Done' : formatCountdown(timerRemaining)}</span>
            </motion.span>
          ) : (
            <motion.span
              key="clock-readout"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {timeLabel}
            </motion.span>
          )}
        </AnimatePresence>

        {/* Real battery level (shown only when device browser exposes it) */}
        {battery && BatteryIcon && (
          <span className="flex items-center gap-1 pl-2 border-l border-black/[0.08] dark:border-white/[0.1]">
            <BatteryIcon className={`w-4 h-4 shrink-0 ${batteryColorClass}`} />
            <span className={battery.level <= 20 && !battery.charging ? 'text-rose-500 font-semibold' : ''}>
              {battery.level}%
            </span>
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Clock, timer, and battery"
            variants={popoverVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="frost-popover absolute top-full right-0 mt-2.5 w-72 p-4 rounded-2xl z-[70] space-y-4 origin-top-right"
          >
            {/* Header: Clock & Date */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white tabular-nums leading-tight">
                  {timeLabel}
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  <span>{dateLabel}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="p-1.5 -mr-1 -mt-1 rounded-full text-zinc-400 hover:text-zinc-900 hover:bg-black/[0.05] dark:hover:text-white dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Real Battery Row */}
            {battery && BatteryIcon && (
              <div className="flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl bg-black/[0.035] dark:bg-white/[0.045]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BatteryIcon className={`w-5 h-5 shrink-0 ${batteryColorClass}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {batteryDetail}
                    </div>
                  </div>
                </div>
                <span className="text-sm font-semibold tabular-nums text-zinc-950 dark:text-white shrink-0">
                  {battery.level}%
                </span>
              </div>
            )}

            {/* Built-in Timer Controls */}
            <Separator />
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5" />
                  <span>Timer</span>
                </span>
                {hasActiveTimer && (
                  <span
                    className={`text-sm font-semibold tabular-nums ${
                      timerDone ? 'text-amber-500' : 'text-[var(--brand-blue)]'
                    }`}
                  >
                    {timerDone ? 'Time is up' : formatCountdown(timerRemaining)}
                  </span>
                )}
              </div>

              {/* Quick preset buttons */}
              <div className="grid grid-cols-5 gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => startTimer(p.seconds)}
                    className="frost-control press h-8 rounded-full text-xs font-medium text-[var(--foreground)] cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Custom minutes input */}
              <form onSubmit={handleCustomSubmit} className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={1440}
                  step="any"
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  placeholder="Custom minutes"
                  aria-label="Custom timer minutes"
                  className="flex-1 min-w-0 h-9 px-3 rounded-full bg-black/[0.04] dark:bg-white/[0.06] text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue)]/30"
                />
                <button
                  type="submit"
                  className="press h-9 px-3.5 rounded-full bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer shrink-0"
                >
                  Set
                </button>
              </form>

              {/* Active timer play/pause/reset */}
              {hasActiveTimer && (
                <div className="flex items-center gap-2">
                  {!timerDone && (
                    <button
                      type="button"
                      onClick={toggleTimer}
                      className="press flex-1 h-9 rounded-full bg-[var(--brand-blue)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
                    >
                      {isRunning ? (
                        <>
                          <Pause className="w-3.5 h-3.5 fill-current" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Resume</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetTimer}
                    className={`press h-9 px-4 rounded-full bg-black/[0.05] hover:bg-black/[0.1] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-xs font-medium text-zinc-700 dark:text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer ${
                      timerDone ? 'flex-1' : ''
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{timerDone ? 'Dismiss' : 'Reset'}</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
