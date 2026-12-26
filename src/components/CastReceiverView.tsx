import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { Tv, Cast, Maximize2, Minimize2, Volume2, VolumeX, ArrowRight } from 'lucide-react';
import type { CastCaptionTrack } from '../services/castService';

interface RoomMedia {
  url: string;
  directUrl?: string;
  streamType?: 'hls' | 'file';
  title: string;
  subtitle?: string;
  artwork?: string;
  isLive?: boolean;
  captions?: CastCaptionTrack[];
  activeCaptionId?: string;
}

interface RoomState {
  code: string;
  receiversCount: number;
  media: RoomMedia | null;
  paused: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  commandSeq: number;
  pendingSeek?: number | null;
  pendingSeekSeq?: number;
}

interface CastReceiverViewProps {
  initialRoomParam: string;
}

export const CastReceiverView: React.FC<CastReceiverViewProps> = ({ initialRoomParam }) => {
  const cleanInitial = initialRoomParam.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const [roomCode, setRoomCode] = useState<string>(() =>
    cleanInitial.length >= 4 ? cleanInitial : ''
  );
  const [codeDraft, setCodeDraft] = useState('');
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [localMuted, setLocalMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showHud, setShowHud] = useState(true);
  const [useDirectFallback, setUseDirectFallback] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const loadedUrlRef = useRef<string>('');
  const lastSeekSeqRef = useRef<number>(0);
  const hudTimerRef = useRef<number | null>(null);

  // If ?cast_room=1 (or short flag), auto-provision a fresh room code on mount
  useEffect(() => {
    if (roomCode.length >= 4) return;
    let cancelled = false;
    fetch('/api/cast/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled || !data?.room?.code) return;
        const created = String(data.room.code);
        setRoomCode(created);
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('cast_room', created);
          window.history.replaceState({}, '', url.toString());
        } catch {}
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [roomCode]);

  // Subscribe to SSE room commands & state
  useEffect(() => {
    if (!roomCode || roomCode.length < 4) return;
    const es = new EventSource(`/api/cast/room/${encodeURIComponent(roomCode)}/events?role=receiver`);
    es.addEventListener('state', (ev: MessageEvent) => {
      try {
        const next: RoomState = JSON.parse(ev.data);
        setRoomState(next);
        setErrorMsg(null);
      } catch {}
    });
    es.onerror = () => {};
    return () => {
      es.close();
    };
  }, [roomCode]);

  // Track fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const primaryMediaUrl = roomState?.media?.url || '';
  const directMediaUrl = roomState?.media?.directUrl || '';
  const activeMediaUrl =
    useDirectFallback && directMediaUrl && directMediaUrl !== primaryMediaUrl
      ? directMediaUrl
      : primaryMediaUrl;
  const isLive = Boolean(roomState?.media?.isLive);
  const streamTypeHint = roomState?.media?.streamType;

  useEffect(() => {
    setUseDirectFallback(false);
  }, [primaryMediaUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeMediaUrl) {
      if (hlsRef.current) {
        try { hlsRef.current.destroy(); } catch {}
        hlsRef.current = null;
      }
      if (video && loadedUrlRef.current) {
        try {
          video.pause();
          video.removeAttribute('src');
          video.load();
        } catch {}
      }
      loadedUrlRef.current = '';
      return;
    }

    if (loadedUrlRef.current === activeMediaUrl) return;
    loadedUrlRef.current = activeMediaUrl;
    setErrorMsg(null);

    if (hlsRef.current) {
      try { hlsRef.current.destroy(); } catch {}
      hlsRef.current = null;
    }

    const startPlayback = () => {
      video.play().catch((err) => {
        if (err?.name === 'NotAllowedError') {
          video.muted = true;
          setLocalMuted(true);
          video.play().catch(() => {});
        }
      });
    };

    const looksHls =
      streamTypeHint === 'hls' ||
      activeMediaUrl.toLowerCase().includes('.m3u8') ||
      activeMediaUrl.includes('/api/proxy-stream') ||
      activeMediaUrl.includes('/api/movie-server/proxy');

    if (looksHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: isLive,
        maxBufferLength: 60,
        startPosition: !isLive && roomState?.pendingSeek ? roomState.pendingSeek : -1,
      });
      hlsRef.current = hls;
      hls.loadSource(activeMediaUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        startPlayback();
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }
        if (
          data.type === Hls.ErrorTypes.NETWORK_ERROR &&
          !useDirectFallback &&
          directMediaUrl &&
          directMediaUrl !== primaryMediaUrl
        ) {
          setUseDirectFallback(true);
          return;
        }
        // Fallback to native src if proxy URL is actually an MP4 or Safari native HLS
        try {
          hls.destroy();
          hlsRef.current = null;
          video.src = activeMediaUrl;
          startPlayback();
        } catch {
          setErrorMsg('Unable to decode stream on this display.');
        }
      });
    } else {
      video.src = activeMediaUrl;
      startPlayback();
    }
  }, [activeMediaUrl, primaryMediaUrl, directMediaUrl, useDirectFallback, isLive, streamTypeHint, roomState?.pendingSeek]);

  // Apply remote commands (play/pause, volume/mute, seek)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !roomState || !roomState.media) return;

    if (roomState.paused && !video.paused) {
      video.pause();
    } else if (!roomState.paused && video.paused) {
      video.play().catch((err) => {
        if (err?.name === 'NotAllowedError') {
          video.muted = true;
          setLocalMuted(true);
          video.play().catch(() => {});
        }
      });
    }

    video.muted = Boolean(roomState.muted || localMuted);
    if (typeof roomState.volume === 'number') {
      video.volume = Math.max(0, Math.min(1, roomState.volume));
    }

    if (
      typeof roomState.pendingSeek === 'number' &&
      roomState.pendingSeekSeq &&
      roomState.pendingSeekSeq !== lastSeekSeqRef.current
    ) {
      lastSeekSeqRef.current = roomState.pendingSeekSeq;
      if (Math.abs(video.currentTime - roomState.pendingSeek) > 1.5) {
        try {
          video.currentTime = roomState.pendingSeek;
        } catch {}
      }
    }
  }, [roomState, localMuted]);

  // Send telemetry back to room sender
  useEffect(() => {
    if (!roomCode || !roomState?.media) return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video) return;
      fetch(`/api/cast/room/${encodeURIComponent(roomCode)}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'telemetry',
          currentTime: Number.isFinite(video.currentTime) ? video.currentTime : 0,
          duration: Number.isFinite(video.duration) ? video.duration : 0,
          paused: video.paused,
        }),
      }).catch(() => {});
    }, 2000);
    return () => window.clearInterval(timer);
  }, [roomCode, roomState?.media?.url]);

  const wakeHud = () => {
    setShowHud(true);
    if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => setShowHud(false), 3500);
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen().catch(() => {});
    }
  };

  const handleJoinCustomCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeDraft.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) return;
    setRoomCode(cleaned);
    setCodeDraft('');
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('cast_room', cleaned);
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={wakeHud}
      onClick={wakeHud}
      className="fixed inset-0 z-[9999] bg-[#05070c] text-white flex flex-col select-none overflow-hidden"
    >
      {roomState?.media ? (
        <div className="relative w-full h-full bg-black">
          <video
            ref={videoRef}
            playsInline
            autoPlay
            onError={() => {
              if (!useDirectFallback && directMediaUrl && directMediaUrl !== primaryMediaUrl) {
                setUseDirectFallback(true);
              } else if (activeMediaUrl) {
                setErrorMsg('Unable to play this stream on this display.');
              }
            }}
            className="w-full h-full object-contain"
          >
            {roomState.media.captions
              ?.filter((c) => c.id === roomState.media?.activeCaptionId)
              .map((c) => (
                <track
                  key={c.id}
                  kind="subtitles"
                  src={c.url}
                  srcLang={c.lang || 'en'}
                  label={c.label}
                  default
                />
              ))}
          </video>

          {/* Subtle Top/Bottom Receiver HUD */}
          <div
            className={`absolute top-0 inset-x-0 p-6 bg-gradient-to-b from-black/80 via-black/35 to-transparent flex items-center justify-between gap-4 transition-opacity duration-300 ${
              showHud ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="min-w-0">
              <p className="text-lg font-semibold tracking-tight truncate">{roomState.media.title}</p>
              <p className="text-xs text-white/65 truncate mt-0.5">
                {roomState.media.subtitle || (roomState.media.isLive ? 'Live TV' : 'Cast Display')}
                {` · Room ${roomCode}`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const video = videoRef.current;
                  if (!video) return;
                  const next = !video.muted;
                  video.muted = next;
                  setLocalMuted(next);
                }}
                className="px-3 py-2 rounded-xl bg-black/55 hover:bg-black/75 border border-white/15 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                {localMuted || roomState.muted ? <VolumeX className="w-4 h-4 text-amber-400" /> : <Volume2 className="w-4 h-4" />}
                <span>{localMuted || roomState.muted ? 'Tap to Unmute' : 'Sound On'}</span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="p-2.5 rounded-xl bg-black/55 hover:bg-black/75 border border-white/15 cursor-pointer"
                aria-label="Toggle full screen"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 px-4 py-2.5 rounded-xl bg-black/80 border border-white/15 text-xs text-amber-200">
              {errorMsg}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto w-full">
          <div className="w-16 h-16 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center mb-6">
            <Tv className="w-7 h-7 text-[var(--brand-blue)]" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white [text-wrap:balance]">
            Ready to Cast on This Screen
          </h1>
          <p className="text-sm text-white/60 mt-2 leading-relaxed">
            Open Live TV or Movies on your phone or laptop, click Cast, and enter this room code to stream on this Newline panel or TV.
          </p>

          <div className="mt-7 w-full rounded-2xl bg-white/[0.04] border border-white/10 p-6">
            <p className="text-xs text-white/50">Display room code</p>
            <p className="text-4xl sm:text-5xl font-bold tracking-[0.22em] text-white tabular-nums mt-2">
              {roomCode || '······'}
            </p>
          </div>

          <form onSubmit={handleJoinCustomCode} className="mt-6 w-full flex items-center gap-2">
            <input
              type="text"
              value={codeDraft}
              onChange={(e) => setCodeDraft(e.target.value.toUpperCase())}
              placeholder="Switch to another room code"
              maxLength={12}
              className="flex-1 px-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/12 text-sm uppercase tracking-wider text-white placeholder:text-white/35 placeholder:normal-case placeholder:tracking-normal focus:outline-none focus:border-[var(--brand-blue)]"
            />
            <button
              type="submit"
              disabled={codeDraft.trim().length < 4}
              className="px-4 py-2.5 rounded-xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <span>Join</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={toggleFullscreen}
              className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-xs font-medium text-white/85 flex items-center gap-2 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? 'Exit full screen' : 'Full screen display'}</span>
            </button>
            <a
              href="/"
              className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs font-medium text-white/65 flex items-center gap-2"
            >
              <Cast className="w-3.5 h-3.5" />
              <span>Return to Portal</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
