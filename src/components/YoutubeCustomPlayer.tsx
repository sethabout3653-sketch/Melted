import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

export interface YoutubePlayableVideo {
  id: string;
  title: string;
  author: string;
  thumbnail: string;
  duration?: number;
  durationText?: string;
  views?: string;
  published?: string;
  isLive?: boolean;
  isShort?: boolean;
}

export function formatVideoTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function streamUrl(videoId: string, attempt: number): string {
  const base = `/api/yt-stream?v=${encodeURIComponent(videoId)}`;
  return attempt > 0 ? `${base}&refresh=1&retry=${attempt}` : base;
}

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

/* -------------------------------------------------------------------------- */
/*                            Standard 16:9 player                            */
/* -------------------------------------------------------------------------- */

export interface YoutubeVideoPlayerProps {
  videoId: string;
  title: string;
  author?: string;
  poster?: string;
  autoPlay?: boolean;
  onEnded?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
}

export const YoutubeVideoPlayer: React.FC<YoutubeVideoPlayerProps> = ({
  videoId,
  title,
  author,
  poster,
  autoPlay = true,
  onEnded,
  onNext,
  onPrev,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [rate, setRate] = useState(1);
  const [rateOpen, setRateOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const src = streamUrl(videoId, attempt);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealControls = useCallback(() => {
    setShowControls(true);
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      const video = videoRef.current;
      if (video && !video.paused) {
        setShowControls(false);
        setRateOpen(false);
      }
    }, 2800);
  }, [clearHideTimer]);

  useEffect(() => {
    revealControls();
    return clearHideTimer;
  }, [revealControls, clearHideTimer]);

  // Reset transient state whenever the video changes.
  useEffect(() => {
    setError(false);
    setWaiting(true);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setBuffered(0);
    setAttempt(0);
    setRate(1);
  }, [videoId]);

  // Move keyboard focus into the player so shortcuts work immediately.
  useEffect(() => {
    containerRef.current?.focus({ preventScroll: true });
  }, [videoId]);

  // Kick off playback (the parent click is a user gesture on this tab).
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !autoPlay) return;
    video.volume = volume;
    video.play().catch(() => {
      // Autoplay can still be blocked in some browsers; the user can press play.
      setPlaying(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, src, autoPlay]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => setError(true));
    } else {
      video.pause();
    }
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video || !Number.isFinite(video.duration)) return;
      video.currentTime = Math.min(Math.max(0, video.currentTime + delta), video.duration);
      revealControls();
    },
    [revealControls]
  );

  const seekTo = useCallback(
    (value: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.currentTime = Math.min(Math.max(0, value), video.duration || 0);
      setCurrentTime(video.currentTime);
      revealControls();
    },
    [revealControls]
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    revealControls();
  }, [revealControls]);

  const changeVolume = useCallback(
    (value: number) => {
      const video = videoRef.current;
      if (!video) return;
      const next = Math.min(1, Math.max(0, value));
      video.volume = next;
      video.muted = next === 0;
      setVolume(next);
      setMuted(next === 0);
      revealControls();
    },
    [revealControls]
  );

  const changeRate = useCallback((value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = value;
    setRate(value);
    setRateOpen(false);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      // Fullscreen may be blocked; ignore.
    }
  }, []);

  const togglePip = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const doc = document as any;
      if (doc.pictureInPictureElement) {
        await doc.exitPictureInPicture?.();
      } else {
        await (video as any).requestPictureInPicture?.();
      }
    } catch {
      // PiP unsupported; ignore.
    }
  }, []);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      switch (event.key) {
        case ' ':
        case 'k':
        case 'K':
          event.preventDefault();
          togglePlay();
          break;
        case 'ArrowRight':
          event.preventDefault();
          seekBy(5);
          break;
        case 'ArrowLeft':
          event.preventDefault();
          seekBy(-5);
          break;
        case 'ArrowUp':
          event.preventDefault();
          changeVolume(volume + 0.05);
          break;
        case 'ArrowDown':
          event.preventDefault();
          changeVolume(volume - 0.05);
          break;
        case 'f':
        case 'F':
          event.preventDefault();
          void toggleFullscreen();
          break;
        case 'm':
        case 'M':
          event.preventDefault();
          toggleMute();
          break;
        case 'n':
        case 'N':
          onNext?.();
          break;
        case 'p':
        case 'P':
          onPrev?.();
          break;
        default:
          break;
      }
      revealControls();
    },
    [changeVolume, onNext, onPrev, revealControls, seekBy, toggleFullscreen, toggleMute, togglePlay, volume]
  );

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPercent = duration > 0 ? Math.min(100, (buffered / duration) * 100) : 0;
  const showBigPlay = !playing && !waiting && !error;

  const retry = () => {
    setError(false);
    setWaiting(true);
    setAttempt((prev) => prev + 1);
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={revealControls}
      onTouchStart={revealControls}
      className="group relative w-full h-full overflow-hidden bg-black outline-none select-none"
      aria-label={title}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        autoPlay={autoPlay}
        preload="metadata"
        onClick={togglePlay}
        onDoubleClick={() => void toggleFullscreen()}
        onPlay={() => {
          setPlaying(true);
          setWaiting(false);
          revealControls();
        }}
        onPause={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => {
          setWaiting(false);
          setPlaying(true);
        }}
        onCanPlay={() => setWaiting(false)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)}
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration || 0);
          setWaiting(false);
        }}
        onProgress={(event) => {
          const video = event.currentTarget;
          if (video.buffered.length > 0) {
            setBuffered(video.buffered.end(video.buffered.length - 1));
          }
        }}
        onVolumeChange={(event) => {
          setMuted(event.currentTarget.muted);
          setVolume(event.currentTarget.volume);
        }}
        onEnded={() => {
          setPlaying(false);
          onEnded?.();
        }}
        onError={() => {
          setError(true);
          setWaiting(false);
        }}
        className="w-full h-full object-contain bg-black cursor-pointer"
      />

      {waiting && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Loader2 className="w-10 h-10 text-white/90 animate-spin" />
        </div>
      )}

      {showBigPlay && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play"
          className="absolute inset-0 m-auto flex w-16 h-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm ring-1 ring-white/20 hover:bg-[var(--brand-blue)] transition-colors cursor-pointer"
        >
          <Play className="w-7 h-7 fill-current ml-0.5" />
        </button>
      )}

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 px-6 text-center">
          <AlertCircle className="w-9 h-9 text-rose-400" />
          <p className="max-w-sm text-sm text-white/80 leading-relaxed">
            This video could not be loaded. It may be restricted, removed, or the stream link expired.
          </p>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--brand-blue)] hover:opacity-90 text-white text-sm font-semibold transition-opacity cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
            Retry stream
          </button>
        </div>
      )}

      {/* Controls */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3 pb-2.5 pt-10 transition-opacity duration-200 ${
          showControls || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="relative h-1.5 w-full mb-1.5">
          <div className="absolute inset-y-0 left-0 w-full rounded-full bg-white/20" />
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white/35"
            style={{ width: `${bufferedPercent}%` }}
          />
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-[var(--brand-blue)]"
            style={{ width: `${progressPercent}%` }}
          />
          <span
            className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-white shadow"
            style={{ left: `calc(${progressPercent}% - 6px)` }}
          />
          <input
            type="range"
            min={0}
            max={Number.isFinite(duration) && duration > 0 ? duration : 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => seekTo(Number(event.target.value))}
            aria-label="Seek video"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        <div className="flex items-center gap-1.5 text-white">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
            className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
          >
            {playing ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
          </button>

          <button
            type="button"
            onClick={() => seekBy(-10)}
            aria-label="Back 10 seconds"
            className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => seekBy(10)}
            aria-label="Forward 10 seconds"
            className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
          >
            <RotateCw className="h-4 w-4" />
          </button>

          <div className="group/volume flex items-center">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-5 h-5" />
              ) : volume < 0.5 ? (
                <Volume1 className="w-5 h-5" />
              ) : (
                <Volume2 className="w-5 h-5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(event) => changeVolume(Number(event.target.value))}
              aria-label="Volume"
              className="w-0 sm:w-16 opacity-0 sm:opacity-100 accent-[var(--brand-blue)] cursor-pointer"
            />
          </div>

          <span className="ml-1 text-[11px] sm:text-xs tabular-nums text-white/85">
            {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
          </span>

          <div className="ml-auto flex items-center gap-0.5">
            {onNext && (
              <button
                type="button"
                onClick={onNext}
                aria-label="Next video"
                className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
              >
                <SkipForward className="w-5 h-5" />
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setRateOpen((prev) => !prev)}
                aria-label="Playback speed"
                className="px-2 py-1.5 rounded-full hover:bg-white/15 text-xs font-semibold tabular-nums transition-colors cursor-pointer"
              >
                {rate}x
              </button>
              {rateOpen && (
                <div className="absolute bottom-full right-0 mb-2 w-24 overflow-hidden rounded-xl bg-[#15161d] ring-1 ring-white/15 shadow-2xl">
                  {PLAYBACK_RATES.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => changeRate(value)}
                      className={`block w-full px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                        rate === value
                          ? 'bg-[var(--brand-blue)] text-white'
                          : 'text-white/80 hover:bg-white/10'
                      }`}
                    >
                      {value}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void togglePip()}
              aria-label="Picture in picture"
              className="hidden sm:inline-flex p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
            >
              <PictureInPicture2 className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Small title overlay while paused */}
      {!playing && !error && (
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 to-transparent px-4 py-3">
          <p className="line-clamp-1 text-sm font-semibold text-white/90">{title}</p>
          {author && <p className="line-clamp-1 text-[11px] text-white/60">{author}</p>}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                        Vertical Shorts player (9:16)                       */
/* -------------------------------------------------------------------------- */

export interface YoutubeShortsPlayerProps {
  shorts: YoutubePlayableVideo[];
  startIndex?: number;
  onClose: () => void;
  onIndexChange?: (index: number) => void;
}

export const YoutubeShortsPlayer: React.FC<YoutubeShortsPlayerProps> = ({
  shorts,
  startIndex = 0,
  onClose,
  onIndexChange,
}) => {
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(0, startIndex), Math.max(0, shorts.length - 1))
  );
  const [attempt, setAttempt] = useState(0);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState(false);
  const [progress, setProgress] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pointerStartRef = useRef<{ y: number; time: number } | null>(null);
  const didSwipeRef = useRef(false);

  const current = shorts[index];
  const total = shorts.length;

  const goTo = useCallback(
    (next: number) => {
      if (total === 0) return;
      const wrapped = ((next % total) + total) % total;
      setIndex(wrapped);
      setAttempt(0);
      setError(false);
      setWaiting(true);
      setProgress(0);
      onIndexChange?.(wrapped);
    },
    [onIndexChange, total]
  );

  const goNext = useCallback(() => goTo(index + 1), [goTo, index]);
  const goPrev = useCallback(() => goTo(index - 1), [goTo, index]);

  useEffect(() => {
    if (!current) return;
    const video = videoRef.current;
    if (!video) return;
    video.volume = 1;
    video.muted = muted;
    video.play().catch(() => {
      // Fall back to muted autoplay if the browser blocks sound.
      video.muted = true;
      setMuted(true);
      video.play().catch(() => setPlaying(false));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, current?.id, attempt]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        goPrev();
      } else if (event.key === ' ' || event.key === 'k' || event.key === 'K') {
        event.preventDefault();
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) void video.play().catch(() => {});
        else video.pause();
      } else if (event.key === 'm' || event.key === 'M') {
        const video = videoRef.current;
        if (!video) return;
        video.muted = !video.muted;
        setMuted(video.muted);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [goNext, goPrev, onClose]);

  const handleEnded = useCallback(() => {
    if (total > 1) {
      goNext();
      return;
    }
    const video = videoRef.current;
    if (video) {
      video.currentTime = 0;
      void video.play().catch(() => {});
    }
  }, [goNext, total]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setError(true));
    else video.pause();
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { y: event.clientY, time: Date.now() };
    didSwipeRef.current = false;
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaY) > 70) {
      didSwipeRef.current = true;
      if (deltaY < 0) goNext();
      else goPrev();
    }
  };

  const handleVideoClick = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    togglePlay();
  };

  if (!current) return null;

  const src = streamUrl(current.id, attempt);

  return (
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center bg-black/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="YouTube Shorts player"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close Shorts"
        className="absolute right-3 top-3 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20 transition-colors cursor-pointer"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        className="relative h-[100dvh] max-h-[100dvh] overflow-hidden bg-black"
        style={{ width: 'min(100vw, 56.25dvh)' }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        <video
          key={current.id}
          ref={videoRef}
          src={src}
          poster={current.thumbnail}
          playsInline
          autoPlay
          preload="auto"
          onClick={handleVideoClick}
          onPlay={() => {
            setPlaying(true);
            setWaiting(false);
          }}
          onPause={() => setPlaying(false)}
          onWaiting={() => setWaiting(true)}
          onPlaying={() => {
            setWaiting(false);
            setPlaying(true);
          }}
          onCanPlay={() => setWaiting(false)}
          onTimeUpdate={(event) => {
            const video = event.currentTarget;
            setProgress(video.duration ? (video.currentTime / video.duration) * 100 : 0);
          }}
          onEnded={handleEnded}
          onError={() => {
            setError(true);
            setWaiting(false);
          }}
          onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
          className="h-full w-full object-contain bg-black"
        />

        {waiting && !error && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Loader2 className="h-10 w-10 animate-spin text-white/90" />
          </div>
        )}

        {!playing && !waiting && !error && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Play short"
            className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/20 backdrop-blur-sm hover:bg-[var(--brand-blue)] transition-colors cursor-pointer"
          >
            <Play className="ml-0.5 h-7 w-7 fill-current" />
          </button>
        )}

        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 px-6 text-center">
            <AlertCircle className="h-9 w-9 text-rose-400" />
            <p className="max-w-xs text-sm leading-relaxed text-white/80">
              This short could not be loaded. It may be restricted or the stream link expired.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(false);
                  setWaiting(true);
                  setAttempt((prev) => prev + 1);
                }}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--brand-blue)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
              >
                <RotateCw className="h-4 w-4" />
                Retry
              </button>
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/15 hover:bg-white/20 transition-colors cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}

        {/* Vertical navigation */}
        <div className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous short"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white ring-1 ring-white/20 backdrop-blur-sm hover:bg-white/20 transition-colors cursor-pointer"
          >
            <ChevronUp className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next short"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white ring-1 ring-white/20 backdrop-blur-sm hover:bg-white/20 transition-colors cursor-pointer"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-4 pb-4 pt-16">
          <div className="pointer-events-auto mb-2 h-1 w-full overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-[var(--brand-blue)] transition-[width] duration-150"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
          <p className="line-clamp-2 text-sm font-bold leading-snug text-white">{current.title}</p>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-white/70">
            <span className="font-semibold text-white/90">{current.author || 'YouTube'}</span>
            {current.views && <span>&middot; {current.views}</span>}
            <span className="ml-auto tabular-nums">
              {index + 1} / {total}
            </span>
          </div>
          <div className="pointer-events-auto mt-2 flex items-center gap-1">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="rounded-full p-1.5 text-white hover:bg-white/15 transition-colors cursor-pointer"
            >
              {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="rounded-full p-1.5 text-white hover:bg-white/15 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <span className="ml-1 text-[11px] font-medium text-white/60">Swipe up for next</span>
          </div>
        </div>
      </div>
    </div>
  );
};
