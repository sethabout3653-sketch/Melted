import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Cpu,
  FileText,
  Film,
  Gamepad2,
  Grid2x2,
  MessageCircle,
  MessageSquare,
  Moon,
  Music,
  Pause,
  Play,
  RotateCcw,
  StickyNote,
  Sun,
  Timer,
  Tv,
} from 'lucide-react';
import { MorphingDock, type MorphingDockItem } from './ui/morphing-dock';
import { Progress, Slider } from './animate-ui';
import type { AppTab } from './AppSidebar';
import { formatBytes } from '../services/osFileSystem';

interface MorphingDockWidgetProps {
  onOpenApp?: (tab: AppTab) => void;
  activeMusicTrack?: { title: string; artist: string; cover?: string | null } | null;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  windowsCount?: number;
  onlineCount?: number;
  onClose?: () => void;
}

export const MorphingDockWidget: React.FC<MorphingDockWidgetProps> = ({
  onOpenApp,
  activeMusicTrack,
  theme = 'dark',
  onToggleTheme,
  windowsCount = 0,
  onlineCount = 1,
  onClose,
}) => {
  // Focus Timer state
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  const timerMin = Math.floor(timerSeconds / 60);
  const timerSec = timerSeconds % 60;
  const timerProgress = Math.round(((1500 - timerSeconds) / 1500) * 100);

  // Quick Notes state
  const [scratchpadText, setScratchpadText] = useState(() => {
    try {
      return localStorage.getItem('frosted_quick_scratchpad') || '';
    } catch {
      return '';
    }
  });

  const handleScratchpadChange = (text: string) => {
    setScratchpadText(text);
    try {
      localStorage.setItem('frosted_quick_scratchpad', text);
    } catch {}
  };

  // Music Volume
  const [volume, setVolume] = useState(75);
  const [isPlaying, setIsPlaying] = useState(Boolean(activeMusicTrack));

  // Storage usage estimation
  const [storageBytes, setStorageBytes] = useState(14 * 1024 * 1024);
  useEffect(() => {
    try {
      const stored = localStorage.getItem('frosted_fs_entries_v1');
      if (stored) {
        setStorageBytes(Math.max(1024 * 1024, stored.length * 2));
      }
    } catch {}
  }, []);

  const items: MorphingDockItem[] = [
    {
      id: 'timer',
      label: 'Focus Timer',
      icon: <Timer className="w-5 h-5" />,
      panel: (
        <div className="space-y-3.5 py-1">
          <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
            <div className="text-3xl font-mono font-bold tracking-tight text-zinc-900 dark:text-white tabular-nums">
              {String(timerMin).padStart(2, '0')}:{String(timerSec).padStart(2, '0')}
            </div>
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-1">
              {timerRunning ? 'Focus session in progress' : '25-minute Pomodoro session'}
            </p>
          </div>

          <Progress.Root value={timerProgress} aria-label="Timer progress">
            <Progress.Track className="h-1.5">
              <Progress.Indicator />
            </Progress.Track>
          </Progress.Root>

          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setTimerRunning((v) => !v)}
              className="h-8 px-4 rounded-xl bg-[var(--brand-blue)] hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity cursor-pointer shadow-sm"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{timerRunning ? 'Pause' : 'Start Focus'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setTimerSeconds(25 * 60);
              }}
              className="h-8 px-3 rounded-xl border border-black/10 dark:border-white/12 text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      ),
    },
    {
      id: 'music',
      label: 'Audio Player',
      icon: <Music className="w-5 h-5" />,
      panel: (
        <div className="space-y-3 py-1">
          <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
            {activeMusicTrack?.cover ? (
              <img
                src={activeMusicTrack.cover}
                alt=""
                className="w-10 h-10 rounded-full object-cover shrink-0 bg-zinc-200 dark:bg-zinc-800 shadow-sm"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] flex items-center justify-center shrink-0">
                <Music className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold truncate text-zinc-900 dark:text-white">
                {activeMusicTrack?.title || 'FrostHub Ambient Wave'}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {activeMusicTrack?.artist || 'Ready to stream'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className="w-8 h-8 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center shrink-0 cursor-pointer shadow-sm hover:opacity-90"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Volume</span>
              <span className="tabular-nums font-medium">{volume}%</span>
            </div>
            <Slider.Root min={0} max={100} step={1} value={volume} onValueChange={(v) => setVolume(v)}>
              <Slider.Control>
                <Slider.Track className="h-1.5">
                  <Slider.Indicator />
                  <Slider.Thumb aria-label="Music volume" />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          </div>

          {onOpenApp && (
            <button
              type="button"
              onClick={() => {
                onOpenApp('music');
                onClose?.();
              }}
              className="w-full h-8 rounded-xl border border-black/10 dark:border-white/12 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Open Music App</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
    {
      id: 'scratchpad',
      label: 'Quick Scratchpad',
      icon: <StickyNote className="w-5 h-5" />,
      panel: (
        <div className="space-y-2 py-1">
          <textarea
            value={scratchpadText}
            onChange={(e) => handleScratchpadChange(e.target.value)}
            placeholder="Type quick thoughts, ideas, or temporary text here..."
            className="w-full h-28 p-2.5 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-white/[0.03] text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 resize-none outline-none focus:ring-1 focus:ring-[var(--brand-blue)]"
          />
          <div className="flex items-center justify-between text-[10.5px] text-zinc-500 dark:text-zinc-400">
            <span>Auto-saved to device</span>
            {onOpenApp && (
              <button
                type="button"
                onClick={() => {
                  onOpenApp('notepad');
                  onClose?.();
                }}
                className="text-[var(--brand-blue)] hover:underline font-medium cursor-pointer"
              >
                Open in Notepad
              </button>
            )}
          </div>
        </div>
      ),
    },
    {
      id: 'system',
      label: 'System Status',
      icon: <Cpu className="w-5 h-5" />,
      panel: (
        <div className="space-y-3 py-1">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
              <span className="text-[10.5px] text-zinc-500 dark:text-zinc-400">Active Windows</span>
              <div className="text-base font-bold text-zinc-900 dark:text-white mt-0.5 tabular-nums">
                {windowsCount}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
              <span className="text-[10.5px] text-zinc-500 dark:text-zinc-400">Community</span>
              <div className="text-base font-bold text-zinc-900 dark:text-white mt-0.5 tabular-nums">
                {onlineCount} Online
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Drive (C:) Used</span>
              <span className="tabular-nums font-medium">{formatBytes(storageBytes)}</span>
            </div>
            <Progress.Root
              value={Math.min(100, Math.max(8, Math.round((storageBytes / (100 * 1024 * 1024)) * 100)))}
              aria-label="Storage"
            >
              <Progress.Track className="h-1.5">
                <Progress.Indicator />
              </Progress.Track>
            </Progress.Root>
          </div>

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-full h-8 px-3 rounded-xl border border-black/10 dark:border-white/12 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] inline-flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                {theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                <span>Appearance Mode</span>
              </span>
              <span className="text-[11px] text-zinc-400 font-medium capitalize">{theme}</span>
            </button>
          )}
        </div>
      ),
    },
    {
      id: 'launcher',
      label: 'Quick Launcher',
      icon: <Grid2x2 className="w-5 h-5" />,
      panel: (
        <div className="grid grid-cols-3 gap-2 py-1">
          {[
            { id: 'assistant', label: 'Assistant', icon: MessageCircle, color: 'text-amber-500' },
            { id: 'games', label: 'Games', icon: Gamepad2, color: 'text-sky-500' },
            { id: 'movies', label: 'Movies & TV', icon: Film, color: 'text-purple-500' },
            { id: 'files', label: 'Files', icon: FileText, color: 'text-blue-500' },
            { id: 'music', label: 'Music', icon: Music, color: 'text-pink-500' },
            { id: 'chat', label: 'Community', icon: MessageSquare, color: 'text-emerald-500' },
          ].map((app) => {
            const AppIcon = app.icon;
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => {
                  onOpenApp?.(app.id as AppTab);
                  onClose?.();
                }}
                className="flex flex-col items-center justify-center p-2.5 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.06] text-center cursor-pointer transition-colors group"
              >
                <AppIcon className={`w-5 h-5 mb-1 ${app.color} group-hover:scale-110 transition-transform`} />
                <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                  {app.label}
                </span>
              </button>
            );
          })}
        </div>
      ),
    },
  ];

  return (
    <MorphingDock
      items={items}
      defaultActiveId="timer"
      stiffness={380}
      damping={30}
      className="w-full"
    />
  );
};
