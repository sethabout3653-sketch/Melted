import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Hash, 
  Video, 
  VideoOff, 
  Mic, 
  MicOff, 
  Headphones, 
  PhoneOff, 
  Send, 
  PlusCircle, 
  Search, 
  Monitor, 
  Smartphone,
  RotateCw, 
  AlertCircle, 
  X, 
  Menu,
  Users, 
  Gamepad2, 
  MessageSquare, 
  Download, 
  FileText,
  Play,
  Pause,
  Volume2,
  VolumeX,
  ShieldAlert,
  ShieldCheck,
  Check,
  Hand,
  MessageCircle,
  Trash2,
  Maximize2,
  Minimize2,
  User,
  LogOut,
  UserPlus,
  UserCheck,
  UserMinus,
  Clock,
  Copy
} from 'lucide-react';

import { UserAvatar } from './UserAvatar';
import { processAvatarImage, persistAvatarUrl } from '../utils/avatarUtils';
import { updateFrostedAccountProfile, getStoredFrostedAccount } from '../services/frostedAuthService';
import { FontSettingsSection } from './FontSettingsSection';
import { FrostHubLogo } from './FrostHubLogo';
import { GooeyInput } from './ui/gooey-input';
import { BorderBeam } from './magicui/border-beam';
import { AnimatedShinyText } from './magicui/animated-shiny-text';
import { NumberTicker } from './magicui/number-ticker';
import { snappySpring } from '../utils/animations';
import FoldSend, { type FoldSendHandle } from './FoldSend';
import { FilePickerModal } from './FilePickerModal';
import { GooeyTabs } from './animata';
import { Magnetic, ShimmeringText, Slider } from './animate-ui';
import { Button } from './ui/button';
import { WindowsContextMenu, type WindowsContextMenuState } from './WindowsContextMenu';
import {
  subscribeFriendRequests,
  subscribeFriendships,
  sendFriendRequest,
  acceptFriendRequest,
  removeFriendRequest,
  removeFriendship,
  searchDiscoverableUsers,
  getDmChannelId,
  extractDmPeerId,
  type FriendProfile,
  type FriendRequestItem,
  type FriendshipItem,
} from '../services/friendsService';

import { RankPill, resolveRankFromState } from './RankStudioView';
import type { PublicModState } from '../services/moderationClient';

interface ChatViewProps {
  globalChat: any;
  initialChannel?: string | null;
  /** True only for moderators, admins, and head admins. Controls moderation of other users' messages. */
  canModerate?: boolean;
  modState?: PublicModState;
}
import { GiphyFetch } from '@giphy/js-fetch-api';

// Official Giphy SDK Client with active Web API Key
const gf = new GiphyFetch('sXpGFDGZs0Dv1mmNFvYaGUvYwKX0PWIh');

const GIPHY_CATEGORIES = [
  { label: '🔥 Trending', query: '' },
  { label: '🎮 Gaming', query: 'gaming' },
  { label: '😂 Memes', query: 'memes' },
  { label: '💥 Reactions', query: 'reactions' },
  { label: '⚡ Anime', query: 'anime' },
  { label: '👏 GG', query: 'gg victory' },
  { label: '🐱 Cats', query: 'cats' },
  { label: '🎉 Party', query: 'party' },
  { label: '🤯 Mind Blown', query: 'mind blown' },
  { label: '🍿 Popcorn', query: 'popcorn' },
  { label: '💃 Dance', query: 'dance' },
  { label: '🤝 Respect', query: 'respect' },
];

// Audio attachment player remains local to ChatView for message history context
const AudioAttachmentPlayer: React.FC<{
  url: string;
  name?: string;
  onDownload?: () => void;
  showDownload?: boolean;
}> = ({ url, name, onDownload, showDownload = true }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  // Cleanup audio when component unmounts
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, []);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch(() => {});
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    audioRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || 0);
    }
  };

  const handleSeek = (nextTime: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds) || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-lg space-y-2">
      <audio
        ref={audioRef}
        src={url || undefined}
        crossOrigin="anonymous"
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
      />

      {/* Attachment Name */}
      {name && (
        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-full">
          {name}
        </p>
      )}

      {/* Player Controls Bar */}
      <div className="flex items-center gap-3">
        {/* Play / Pause Button */}
        <Button
          type="button"
          variant="accent"
          size="icon"
          onClick={togglePlay}
          className="rounded-xl shrink-0"
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </Button>

        {/* Scrubber Bar (Animate UI Slider) */}
        <div className="flex-1 min-w-0 space-y-0.5">
          <Slider.Root
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            disabled={!duration}
            onValueChange={(v) => handleSeek(Number(v))}
          >
            <Slider.Control className="py-1.5">
              <Slider.Track>
                <Slider.Indicator />
                <Slider.Thumb />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
          <div className="flex items-center justify-between text-[10px] text-[var(--muted-foreground)] font-mono tabular-nums">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Mute Button */}
        <button
          type="button"
          onClick={toggleMute}
          className="p-1.5 rounded-lg text-slate-400 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {/* Download Button */}
        {showDownload && onDownload && (
          <button
            type="button"
            onClick={onDownload}
            className="p-1.5 rounded-lg text-slate-400 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
            title="Download Audio"
          >
            <Download className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

// Shared offscreen canvas for lightweight, real-time black frame detection
let sampleCanvas: HTMLCanvasElement | null = null;
let sampleCtx: CanvasRenderingContext2D | null = null;

function checkIsVideoFrameBlack(video: HTMLVideoElement | null): boolean {
  if (!video || video.videoWidth === 0 || video.videoHeight === 0 || video.readyState < 2 || video.paused || video.ended) {
    return true; // Not ready, 0 dimensions, paused, or ended -> treat as black
  }
  try {
    if (!sampleCanvas && typeof document !== 'undefined') {
      sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = 16;
      sampleCanvas.height = 16;
      sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!sampleCtx || !sampleCanvas) return true;
    sampleCtx.drawImage(video, 0, 0, 16, 16);
    const data = sampleCtx.getImageData(0, 0, 16, 16).data;
    let totalLuminance = 0;
    let maxLuma = 0;
    // Sample 256 pixels (16x16)
    for (let i = 0; i < data.length; i += 4) {
      const luma = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
      totalLuminance += luma;
      if (luma > maxLuma) maxLuma = luma;
    }
    const avgLuminance = totalLuminance / 256;
    // Only treat truly pitch-black/closed-shutter frames as black so dim rooms still show video
    return avgLuminance < 4 && maxLuma < 10;
  } catch {
    return false; // Do not hide a working camera if canvas readback fails
  }
}

// Remote Video Player with robust black frame detection, orientation checking, and avatar fallback
const RemoteVideoPlayer: React.FC<{ 
  stream: MediaStream | undefined;
  username: string;
  avatarColor?: string;
  user?: any;
  renderAvatar?: (u: any, sizeClass: string) => React.ReactNode;
  onOrientationChange?: (isVertical: boolean) => void;
  onBlackStateChange?: (isBlack: boolean) => void;
  onToggleFullscreen?: () => void;
  isScreen?: boolean;
  isVertical?: boolean;
  isSpeaking?: boolean;
}> = ({ stream, username, user, renderAvatar, onOrientationChange, onBlackStateChange, onToggleFullscreen, isScreen = false, isSpeaking = false }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasVideoFrame, setHasVideoFrame] = useState(false);
  const [isBlack, setIsBlack] = useState(!isScreen);

  const onOrientationChangeRef = useRef(onOrientationChange);
  useEffect(() => {
    onOrientationChangeRef.current = onOrientationChange;
  }, [onOrientationChange]);

  const onBlackStateChangeRef = useRef(onBlackStateChange);
  useEffect(() => {
    onBlackStateChangeRef.current = onBlackStateChange;
  }, [onBlackStateChange]);

  const lastReportedBlackRef = useRef<boolean | null>(null);
  const reportBlackState = useCallback((nextBlack: boolean) => {
    setIsBlack((prev) => (prev === nextBlack ? prev : nextBlack));
    if (lastReportedBlackRef.current !== nextBlack) {
      lastReportedBlackRef.current = nextBlack;
      onBlackStateChangeRef.current?.(nextBlack);
    }
  }, []);

  const checkOrientation = useCallback(() => {
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      setHasVideoFrame(true);
      const vertical = video.videoHeight > video.videoWidth;
      onOrientationChangeRef.current?.(vertical);
      return;
    }
    const track = stream?.getVideoTracks()[0];
    const settings = track?.getSettings?.();
    if (settings && settings.width && settings.height) {
      setHasVideoFrame(true);
      const vertical = settings.height > settings.width;
      onOrientationChangeRef.current?.(vertical);
    }
  }, [stream]);

  const checkOrientationRef = useRef(checkOrientation);
  useEffect(() => {
    checkOrientationRef.current = checkOrientation;
  }, [checkOrientation]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!stream) {
      video.pause();
      video.srcObject = null;
      setHasVideoFrame(false);
      reportBlackState(true);
      return;
    }

    const allVideoTracks = stream.getVideoTracks();
    const liveTracks = allVideoTracks.filter((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted);

    if (liveTracks.length === 0) {
      setHasVideoFrame(false);
      reportBlackState(true);
    }

    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }

    video.muted = true;
    video.defaultMuted = true;

    let confirmedLiveNonBlack = false;

    const checkFrame = () => {
      const vid = videoRef.current;
      if (!vid || !stream) return;

      const currentTracks = stream.getVideoTracks();
      const hasLiveEnabledTrack = currentTracks.some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled);
      if (!hasLiveEnabledTrack) {
        confirmedLiveNonBlack = false;
        setHasVideoFrame(false);
        reportBlackState(true);
        return;
      }

      if (isScreen) {
        const hasUnmutedScreenTrack = currentTracks.some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted);
        if (!hasUnmutedScreenTrack) {
          confirmedLiveNonBlack = false;
          setHasVideoFrame(false);
          reportBlackState(true);
          return;
        }
        if (vid.videoWidth > 0 && vid.videoHeight > 0) {
          confirmedLiveNonBlack = true;
          setHasVideoFrame(true);
          reportBlackState(false);
          checkOrientationRef.current();
        }
        return;
      }

      const hasUnmutedCamTrack = currentTracks.some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted);
      if (!hasUnmutedCamTrack) {
        confirmedLiveNonBlack = false;
        setHasVideoFrame(false);
        reportBlackState(true);
        return;
      }

      if (vid.videoWidth > 0 && vid.videoHeight > 0 && vid.readyState >= 2 && !vid.paused && !vid.ended) {
        if (confirmedLiveNonBlack) {
          reportBlackState(false);
          setHasVideoFrame(true);
          return;
        }
        const frameIsBlack = checkIsVideoFrameBlack(vid);
        reportBlackState(frameIsBlack);
        if (!frameIsBlack) {
          confirmedLiveNonBlack = true;
          setHasVideoFrame(true);
          checkOrientationRef.current();
        }
      } else {
        confirmedLiveNonBlack = false;
        reportBlackState(true);
      }
    };

    const tryPlay = () => {
      if (video && video.srcObject) {
        video.play().then(() => {
          checkFrame();
        }).catch((err) => {
          console.warn('[RemoteVideoPlayer] Play waiting for user interaction:', err);
        });
      }
    };

    tryPlay();

    const handleUnmute = () => {
      confirmedLiveNonBlack = false;
      allVideoTracks.forEach((t: MediaStreamTrack) => { t.enabled = true; });
      tryPlay();
    };

    const handleMuteOrEnd = () => {
      confirmedLiveNonBlack = false;
      setHasVideoFrame(false);
      reportBlackState(true);
    };

    allVideoTracks.forEach((t: MediaStreamTrack) => {
      t.addEventListener('unmute', handleUnmute);
      t.addEventListener('mute', handleMuteOrEnd);
      t.addEventListener('ended', handleMuteOrEnd);
    });

    const handleAddTrack = (e: MediaStreamTrackEvent) => {
      if (e.track.kind === 'video') {
        confirmedLiveNonBlack = false;
        e.track.enabled = true;
        e.track.addEventListener('unmute', handleUnmute);
        e.track.addEventListener('mute', handleMuteOrEnd);
        e.track.addEventListener('ended', handleMuteOrEnd);
        tryPlay();
      }
    };
    const handleRemoveTrack = (e: MediaStreamTrackEvent) => {
      if (e.track.kind === 'video') {
        handleMuteOrEnd();
        try { video.pause(); } catch {}
      }
    };
    stream.addEventListener('addtrack', handleAddTrack);
    stream.addEventListener('removetrack', handleRemoveTrack);

    video.addEventListener('loadeddata', checkFrame);
    video.addEventListener('loadedmetadata', checkFrame);
    video.addEventListener('canplay', checkFrame);
    video.addEventListener('playing', checkFrame);
    video.addEventListener('pause', checkFrame);
    video.addEventListener('emptied', handleMuteOrEnd);

    const freezeWatchdog = setInterval(() => {
      if (video) {
        const hasLiveUnmuted = stream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted);
        if (!hasLiveUnmuted) {
          handleMuteOrEnd();
          return;
        }
        if (video.paused && video.srcObject) {
          video.play().catch(() => {});
        }
        if (!confirmedLiveNonBlack) {
          checkFrame();
        }
      }
    }, 800);

    const onUserGesture = () => {
      tryPlay();
    };

    window.addEventListener('click', onUserGesture, { once: true });
    window.addEventListener('touchstart', onUserGesture, { once: true });
    window.addEventListener('keydown', onUserGesture, { once: true });

    return () => {
      clearInterval(freezeWatchdog);
      allVideoTracks.forEach((t: MediaStreamTrack) => {
        t.removeEventListener('unmute', handleUnmute);
        t.removeEventListener('mute', handleMuteOrEnd);
        t.removeEventListener('ended', handleMuteOrEnd);
      });
      stream.removeEventListener('addtrack', handleAddTrack);
      stream.removeEventListener('removetrack', handleRemoveTrack);
      video.removeEventListener('loadeddata', checkFrame);
      video.removeEventListener('loadedmetadata', checkFrame);
      video.removeEventListener('canplay', checkFrame);
      video.removeEventListener('playing', checkFrame);
      video.removeEventListener('pause', checkFrame);
      video.removeEventListener('emptied', handleMuteOrEnd);
      window.removeEventListener('click', onUserGesture);
      window.removeEventListener('touchstart', onUserGesture);
      window.removeEventListener('keydown', onUserGesture);
      video.pause();
      video.srcObject = null;
    };
  }, [stream, isScreen, reportBlackState]);

  const canExpand = isScreen
    ? Boolean(stream && hasVideoFrame)
    : Boolean(stream && hasVideoFrame && !isBlack);

  const enterFullscreen = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!canExpand) return;
    if (onToggleFullscreen) {
      onToggleFullscreen();
      return;
    }
    const target = videoRef.current?.closest('[data-screen-tile]') ?? videoRef.current?.parentElement;
    if (!target || !document.fullscreenEnabled) return;
    target.requestFullscreen().catch((error) => {
      console.warn('[RemoteVideoPlayer] Fullscreen request was not allowed:', error);
    });
  };

  return (
    <div 
      onDoubleClick={canExpand ? enterFullscreen : undefined}
      className={`relative w-full h-full flex items-center justify-center overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#141720] ${canExpand ? 'cursor-pointer' : ''}`}
    >
      {canExpand && (isScreen || onToggleFullscreen) && (
        <button
          type="button"
          onClick={enterFullscreen}
          aria-label={`View ${username} in fullscreen`}
          title={isScreen ? 'View shared screen fullscreen' : 'View camera fullscreen'}
          className="absolute right-3 top-3 z-30 grid h-8 w-8 place-items-center rounded-lg border border-white/15 bg-black/65 text-white transition hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)] cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
      {!isScreen && renderAvatar && user && (isBlack || !hasVideoFrame || !stream) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-100 dark:bg-[#141720] z-10 transition-opacity duration-200">
          <div className={`transition-shadow duration-150 rounded-full ${isSpeaking ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-slate-100 dark:ring-offset-[#141720]' : ''}`}>
            {renderAvatar(user, 'w-20 h-20 sm:w-24 sm:h-24 text-2xl sm:text-3xl')}
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <VideoOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Camera off</span>
          </div>
        </div>
      )}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedMetadata={(e) => {
          checkOrientation();
          (e.target as HTMLVideoElement).play().catch(() => {});
        }}
        onLoadedData={() => {
          const video = videoRef.current;
          if (video && video.videoWidth > 0) {
            if (isScreen) {
              setHasVideoFrame(true);
              reportBlackState(false);
            } else {
              const black = checkIsVideoFrameBlack(video);
              reportBlackState(black);
              if (!black) setHasVideoFrame(true);
            }
          }
        }}
        onCanPlay={() => {
          const video = videoRef.current;
          if (video && video.videoWidth > 0) {
            if (isScreen) {
              setHasVideoFrame(true);
              reportBlackState(false);
            } else {
              const black = checkIsVideoFrameBlack(video);
              reportBlackState(black);
              if (!black) setHasVideoFrame(true);
            }
          }
        }}
        onPlaying={() => {
          const video = videoRef.current;
          if (video) {
            if (isScreen) {
              setHasVideoFrame(true);
              reportBlackState(false);
            } else {
              const black = checkIsVideoFrameBlack(video);
              reportBlackState(black);
              if (!black) setHasVideoFrame(true);
            }
          }
          checkOrientation();
        }}
        onResize={checkOrientation}
        className={`w-full h-full ${isScreen ? 'object-contain' : 'object-cover'} rounded-3xl ${(!isBlack && hasVideoFrame && stream) ? 'opacity-100' : 'opacity-0 pointer-events-none'} transition-opacity duration-200`}
      />
    </div>
  );
};

// Local Video Player
const LocalVideoPlayer: React.FC<{ 
  stream: MediaStream | null;
  user: any;
  renderAvatar: (u: any, sizeClass: string) => React.ReactNode;
  onOrientationChange?: (isVertical: boolean) => void;
  onBlackStateChange?: (isBlack: boolean) => void;
  onToggleFullscreen?: () => void;
  isMirrored?: boolean;
  isScreen?: boolean;
  isSpeaking?: boolean;
}> = ({ stream, user, renderAvatar, onOrientationChange, onBlackStateChange, onToggleFullscreen, isMirrored = true, isScreen = false, isSpeaking = false }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasFrame, setHasFrame] = useState(false);
  const [isBlack, setIsBlack] = useState(!isScreen);

  const onOrientationChangeRef = useRef(onOrientationChange);
  useEffect(() => {
    onOrientationChangeRef.current = onOrientationChange;
  }, [onOrientationChange]);

  const onBlackStateChangeRef = useRef(onBlackStateChange);
  useEffect(() => {
    onBlackStateChangeRef.current = onBlackStateChange;
  }, [onBlackStateChange]);

  const lastReportedBlackRef = useRef<boolean | null>(null);
  const reportBlackState = useCallback((nextBlack: boolean) => {
    setIsBlack((prev) => (prev === nextBlack ? prev : nextBlack));
    if (lastReportedBlackRef.current !== nextBlack) {
      lastReportedBlackRef.current = nextBlack;
      onBlackStateChangeRef.current?.(nextBlack);
    }
  }, []);

  const checkOrientation = useCallback(() => {
    const isMobile = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      setHasFrame(true);
      const vertical = video.videoHeight > video.videoWidth;
      onOrientationChangeRef.current?.(vertical);
      return;
    }
    const track = stream?.getVideoTracks()[0];
    const settings = track?.getSettings?.();
    if (settings && settings.width && settings.height) {
      setHasFrame(true);
      const vertical = settings.height > settings.width;
      onOrientationChangeRef.current?.(vertical);
      return;
    }
    if (isMobile && typeof window !== 'undefined' && window.innerHeight > window.innerWidth) {
      onOrientationChangeRef.current?.(true);
    }
  }, [stream]);

  const checkOrientationRef = useRef(checkOrientation);
  useEffect(() => {
    checkOrientationRef.current = checkOrientation;
  }, [checkOrientation]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!stream) {
      video.pause();
      video.srcObject = null;
      setHasFrame(false);
      reportBlackState(true);
      return;
    }

    const allVideoTracks = stream.getVideoTracks();
    const liveTracks = allVideoTracks.filter((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted);
    if (liveTracks.length === 0) {
      setHasFrame(false);
      reportBlackState(true);
    }

    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }

    video.muted = true;
    video.defaultMuted = true;

    let confirmedLiveNonBlack = false;

    const checkFrame = () => {
      const vid = videoRef.current;
      if (!vid || !stream) return;

      const hasLiveEnabledTrack = stream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled);
      if (!hasLiveEnabledTrack) {
        confirmedLiveNonBlack = false;
        setHasFrame(false);
        reportBlackState(true);
        return;
      }

      if (isScreen) {
        if (vid.videoWidth > 0 && vid.videoHeight > 0) {
          confirmedLiveNonBlack = true;
          setHasFrame(true);
          reportBlackState(false);
          checkOrientationRef.current();
        }
        return;
      }

      if (vid.videoWidth > 0 && vid.videoHeight > 0 && vid.readyState >= 2 && !vid.paused && !vid.ended) {
        if (confirmedLiveNonBlack) {
          reportBlackState(false);
          setHasFrame(true);
          return;
        }
        const frameIsBlack = checkIsVideoFrameBlack(vid);
        reportBlackState(frameIsBlack);
        if (!frameIsBlack) {
          confirmedLiveNonBlack = true;
          setHasFrame(true);
          checkOrientationRef.current();
        }
      } else {
        confirmedLiveNonBlack = false;
        reportBlackState(true);
      }
    };

    video.play().then(() => {
      checkFrame();
    }).catch(() => {});

    const handleMuteOrEnd = () => {
      confirmedLiveNonBlack = false;
      setHasFrame(false);
      reportBlackState(true);
    };

    const handleUnmute = () => {
      confirmedLiveNonBlack = false;
      checkFrame();
    };

    allVideoTracks.forEach((t: MediaStreamTrack) => {
      t.addEventListener('unmute', handleUnmute);
      t.addEventListener('mute', handleMuteOrEnd);
      t.addEventListener('ended', handleMuteOrEnd);
    });

    video.addEventListener('loadeddata', checkFrame);
    video.addEventListener('loadedmetadata', checkFrame);
    video.addEventListener('canplay', checkFrame);
    video.addEventListener('playing', checkFrame);
    video.addEventListener('pause', checkFrame);
    video.addEventListener('emptied', handleMuteOrEnd);

    const freezeWatchdog = setInterval(() => {
      if (video) {
        if (video.paused && video.srcObject) {
          video.play().catch(() => {});
        }
        if (!confirmedLiveNonBlack) {
          checkFrame();
        }
      }
    }, 1500);

    return () => {
      clearInterval(freezeWatchdog);
      allVideoTracks.forEach((t: MediaStreamTrack) => {
        t.removeEventListener('unmute', handleUnmute);
        t.removeEventListener('mute', handleMuteOrEnd);
        t.removeEventListener('ended', handleMuteOrEnd);
      });
      video.removeEventListener('loadeddata', checkFrame);
      video.removeEventListener('loadedmetadata', checkFrame);
      video.removeEventListener('canplay', checkFrame);
      video.removeEventListener('playing', checkFrame);
      video.removeEventListener('pause', checkFrame);
      video.removeEventListener('emptied', handleMuteOrEnd);
      video.pause();
      video.srcObject = null;
    };
  }, [stream, isScreen, reportBlackState]);

  return (
    <div 
      onDoubleClick={onToggleFullscreen}
      className={`relative w-full h-full flex items-center justify-center overflow-hidden rounded-3xl bg-white dark:bg-slate-900 ${onToggleFullscreen ? 'cursor-pointer' : ''}`}
    >
      {onToggleFullscreen && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFullscreen();
          }}
          aria-label="View your camera in fullscreen"
          title="View camera fullscreen"
          className="absolute right-3 top-3 z-30 grid h-9 w-9 place-items-center rounded-xl border border-white/20 bg-slate-950/75 text-white shadow-lg transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)] cursor-pointer"
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {!isScreen && (isBlack || !stream || !hasFrame) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-100 dark:bg-[#141720] z-10 transition-opacity duration-200">
          <div className={`transition-shadow duration-150 rounded-full ${isSpeaking ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-slate-100 dark:ring-offset-[#141720]' : ''}`}>
            {renderAvatar(user, 'w-20 h-20 sm:w-24 sm:h-24 text-2xl sm:text-3xl')}
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <VideoOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Camera off</span>
          </div>
        </div>
      )}
      {/* Local Video Stream with optional mirror preview */}
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        onLoadedMetadata={(e) => {
          checkOrientation();
          (e.target as HTMLVideoElement).play().catch(() => {});
        }}
        onResize={checkOrientation}
        className={`w-full h-full ${isScreen ? 'object-contain' : 'object-cover'} rounded-3xl ${isMirrored && !isScreen ? 'transform scale-x-[-1]' : ''} ${(!isBlack && stream && hasFrame) ? 'opacity-100' : 'opacity-0 pointer-events-none'} transition-opacity duration-200`}
      />
    </div>
  );
};

// Fullscreen Stage Portal Overlay (supports Camera video, Screen Share, and Avatar "Myself" / Peer modes)
const FullscreenStageOverlay: React.FC<{
  media: {
    key: string;
    type: 'self' | 'remote-cam' | 'remote-screen' | 'remote-peer';
    stream?: MediaStream | null;
    hasLiveVideo: boolean;
    label: string;
    user: any;
    isMirrored: boolean;
    isScreen: boolean;
    isSpeaking: boolean;
    isMuted: boolean;
    isSelf: boolean;
  };
  renderAvatar: (u: any, sizeClass: string) => React.ReactNode;
  onClose: () => void;
  toggleMute?: () => void;
  toggleCamera?: () => void;
  isMuted?: boolean;
  isVideoEnabled?: boolean;
  toggleHandRaise?: () => void;
  isHandRaised?: boolean;
}> = ({
  media,
  renderAvatar,
  onClose,
  toggleMute,
  toggleCamera,
  isMuted = false,
  isVideoEnabled = false,
  toggleHandRaise,
  isHandRaised = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [isBlackFrame, setIsBlackFrame] = useState(false);
  const [isNativeFs, setIsNativeFs] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (!media.stream || !media.hasLiveVideo) {
      el.pause();
      el.srcObject = null;
      setIsBlackFrame(true);
      return;
    }

    if (el.srcObject !== media.stream) {
      el.srcObject = media.stream;
    }
    el.muted = true;
    el.defaultMuted = true;

    let confirmedLiveNonBlack = false;

    const checkFrame = () => {
      const vid = videoRef.current;
      if (!vid || !media.stream) return;
      if (vid.videoWidth > 0 && vid.videoHeight > 0) {
        if (media.isScreen) {
          confirmedLiveNonBlack = true;
          setIsBlackFrame(false);
        } else if (!confirmedLiveNonBlack) {
          const black = checkIsVideoFrameBlack(vid);
          if (!black) confirmedLiveNonBlack = true;
          setIsBlackFrame(black);
        }
      }
    };

    el.play().then(checkFrame).catch(() => {});

    el.addEventListener('loadeddata', checkFrame);
    el.addEventListener('canplay', checkFrame);
    el.addEventListener('playing', checkFrame);

    const interval = setInterval(() => {
      if (el.paused && el.srcObject) {
        el.play().catch(() => {});
      }
      if (!confirmedLiveNonBlack) {
        checkFrame();
      }
    }, 1500);

    return () => {
      clearInterval(interval);
      el.removeEventListener('loadeddata', checkFrame);
      el.removeEventListener('canplay', checkFrame);
      el.removeEventListener('playing', checkFrame);
      el.pause();
      el.srcObject = null;
    };
  }, [media.stream, media.hasLiveVideo, media.isScreen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const handleFsChange = () => {
      setIsNativeFs(Boolean(document.fullscreenElement));
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFsChange);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFsChange);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [onClose]);

  const toggleNativeFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      if (containerRef.current?.requestFullscreen) {
        containerRef.current.requestFullscreen().catch(() => {
          document.documentElement.requestFullscreen?.().catch(() => {});
        });
      } else {
        document.documentElement.requestFullscreen?.().catch(() => {});
      }
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const shouldRenderVideo = Boolean(
    media.hasLiveVideo &&
    media.stream &&
    (!isBlackFrame || media.isScreen)
  );

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={containerRef}
      className="fixed inset-0 z-[999999] bg-slate-950 text-white flex flex-col justify-between overflow-hidden select-none"
    >
      {/* Top Floating Glass Bar */}
      <div className="absolute top-0 inset-x-0 p-3 sm:p-5 z-30 flex items-center justify-between bg-gradient-to-b from-slate-950/95 via-slate-950/70 to-transparent pointer-events-none">
        <div className="flex items-center gap-2 sm:gap-2.5 pointer-events-auto min-w-0">
          {/* Mode Pill */}
          <div className="px-3 py-1.5 rounded-xl bg-black/75 border border-white/10 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shrink-0">
            {media.isScreen ? (
              <>
                <Monitor className="w-3.5 h-3.5 text-slate-200" />
                <span className="text-white">Screen Share</span>
              </>
            ) : media.isSelf ? (
              <>
                <User className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-200">Myself</span>
              </>
            ) : (
              <>
                <Video className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-200">Camera</span>
              </>
            )}
          </div>

          <div className="px-3 py-1.5 rounded-lg bg-black/70 border border-white/10 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 truncate max-w-[160px] sm:max-w-md">
            <span className="truncate">{media.label}</span>
          </div>

          {/* Speaking Indicator */}
          {media.isSpeaking && (
            <div className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-medium flex items-center gap-1.5 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span className="hidden sm:inline">Speaking</span>
            </div>
          )}

          {/* Muted Indicator */}
          {media.isMuted && (
            <div className="px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-500/35 text-red-300 text-xs font-medium flex items-center gap-1.5 shrink-0">
              <MicOff className="w-3.5 h-3.5 text-red-400" />
              <span className="hidden sm:inline">Muted</span>
            </div>
          )}
        </div>

        {/* Action Controls Top Right */}
        <div className="flex items-center gap-2 pointer-events-auto shrink-0 ml-2">
          {shouldRenderVideo && (
            <button
              type="button"
              onClick={() => setFitMode((m) => (m === 'contain' ? 'cover' : 'contain'))}
              aria-label="Toggle fit mode"
              title={fitMode === 'contain' ? 'Switch to Fill screen' : 'Switch to Fit screen'}
              className="px-3 py-2 rounded-xl border border-white/15 bg-black/70 hover:bg-black/90 text-white text-xs font-semibold shadow-lg transition flex items-center gap-1.5 cursor-pointer"
            >
              <span>{fitMode === 'contain' ? 'Fill' : 'Fit'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleNativeFullscreen}
            aria-label="Toggle native fullscreen"
            title="Toggle native fullscreen"
            className="p-2 rounded-xl border border-white/15 bg-black/70 hover:bg-black/90 text-white shadow-lg transition cursor-pointer"
          >
            {isNativeFs ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Exit fullscreen"
            title="Exit fullscreen (Esc)"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/20 bg-red-600/90 hover:bg-red-500 text-white text-xs font-semibold shadow-lg transition cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Exit</span>
          </button>
        </div>
      </div>

      {/* Main Center Stage */}
      <div
        onDoubleClick={() => {
          if (shouldRenderVideo) {
            setFitMode((m) => (m === 'contain' ? 'cover' : 'contain'));
          }
        }}
        className="relative flex-1 w-full h-full flex items-center justify-center overflow-hidden bg-slate-950"
      >
        {/* Live Video Element */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full ${
            fitMode === 'contain' ? 'object-contain' : 'object-cover'
          } ${media.isMirrored && !media.isScreen ? 'transform scale-x-[-1]' : ''} ${
            shouldRenderVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
          } transition-opacity duration-300`}
        />

        {/* Fallback / Avatar Display (when video is off, black, or loading) */}
        {!shouldRenderVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-10 animate-fadeIn">
            <div className="relative flex flex-col items-center justify-center mb-6">
              <div
                className={`transition-shadow duration-150 rounded-full ${
                  media.isSpeaking
                    ? 'ring-2 ring-emerald-500 ring-offset-4 ring-offset-slate-950'
                    : ''
                }`}
              >
                {renderAvatar(media.user, 'w-32 h-32 sm:w-44 sm:h-44 text-5xl sm:text-6xl')}
              </div>
              {media.isSpeaking && (
                <div className="mt-3 text-xs font-medium text-emerald-400">
                  Speaking
                </div>
              )}
            </div>

            <h2 className="text-2xl sm:text-4xl font-semibold text-white font-heading tracking-tight mb-2">
              {media.label}
            </h2>

            <p className="text-sm sm:text-base text-slate-400 max-w-md font-medium">
              {media.isSelf ? (
                isVideoEnabled ? (
                  'Starting camera video stream...'
                ) : (
                  'Your camera is currently turned off. You can turn it on using the button below.'
                )
              ) : media.isScreen ? (
                'Screen share is loading or stopped.'
              ) : (
                'Camera is currently turned off.'
              )}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Floating Action Bar */}
      <div className="absolute bottom-0 inset-x-0 p-4 sm:p-6 z-30 flex items-center justify-center bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-transparent pointer-events-none">
        {media.isSelf ? (
          <div className="flex items-center gap-2 sm:gap-3 p-2 rounded-2xl bg-black/75 border border-white/10 shadow-2xl pointer-events-auto">
            {/* Quick Mic Toggle */}
            {toggleMute && (
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`press flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-colors cursor-pointer ${
                  isMuted
                    ? 'bg-red-600 hover:bg-red-500 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white'
                }`}
              >
                {isMuted ? <MicOff className="w-4 h-4 text-white" /> : <Mic className="w-4 h-4 text-emerald-400" />}
                <span>{isMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
              </button>
            )}

            {/* Quick Camera Toggle */}
            {toggleCamera && (
              <button
                type="button"
                onClick={toggleCamera}
                aria-label={isVideoEnabled ? 'Turn off camera' : 'Turn on camera'}
                className={`press flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-colors cursor-pointer ${
                  isVideoEnabled
                    ? 'bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white'
                }`}
              >
                {isVideoEnabled ? <VideoOff className="w-4 h-4 text-white" /> : <Video className="w-4 h-4 text-slate-200" />}
                <span>{isVideoEnabled ? 'Turn Off Camera' : 'Turn On Camera'}</span>
              </button>
            )}

            {/* Quick Hand Raise Toggle */}
            {toggleHandRaise && (
              <button
                type="button"
                onClick={toggleHandRaise}
                aria-label={isHandRaised ? 'Lower hand' : 'Raise hand'}
                className={`press flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-colors cursor-pointer ${
                  isHandRaised
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white'
                }`}
              >
                <Hand className={`w-4 h-4 ${isHandRaised ? 'text-slate-950' : 'text-amber-400'}`} />
                <span>{isHandRaised ? 'Lower Hand' : 'Raise Hand'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-black/75 border border-white/10 pointer-events-auto text-xs font-medium text-slate-200">
            <span className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${media.isSpeaking ? 'bg-emerald-400' : 'bg-slate-400'}`} />
              {media.isSpeaking ? 'Speaking' : media.isMuted ? 'Muted' : 'Connected'}
            </span>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

function formatChatChannelActivity(channel?: string, isInVoice?: boolean): string {
  if (isInVoice || channel === 'video-general' || channel === 'voice-general') return 'In General Voice';
  if (channel && channel.startsWith('dm-')) return 'In Private Chat';
  return 'In #general';
}

interface ChatInputFormProps {
  onSendMessage: (text: string) => void;
  pendingFile: any;
  onOpenFileUpload: () => void;
  isGiphyOpen: boolean;
  onToggleGiphy: () => void;
  activeChannel: string;
  idleActivity: string;
  updateUser: (data: any) => void;
}

const ChatInputForm: React.FC<ChatInputFormProps> = React.memo(({
  onSendMessage,
  pendingFile,
  onOpenFileUpload,
  isGiphyOpen,
  onToggleGiphy,
  activeChannel,
  idleActivity,
  updateUser,
}) => {
  const [localText, setLocalText] = useState('');
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef(0);
  const foldSendRef = useRef<FoldSendHandle | null>(null);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!localText.trim() && !pendingFile) return;
    foldSendRef.current?.triggerSend();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setLocalText(value);

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    if (value.trim().length > 0) {
      const now = Date.now();
      if (now - lastTypingSentRef.current >= 2000) {
        lastTypingSentRef.current = now;
        updateUser({
          typing_channel: activeChannel,
          typing_at: now,
          activity: 'Typing...'
        });
      }

      typingTimeoutRef.current = setTimeout(() => {
        lastTypingSentRef.current = 0;
        updateUser({
          typing_channel: undefined,
          typing_at: 0,
          activity: idleActivity
        });
      }, 2200);
    } else {
      lastTypingSentRef.current = 0;
      updateUser({ 
        typing_channel: undefined, 
        typing_at: 0, 
        activity: idleActivity 
      });
    }
  };

  const canSubmit = Boolean(localText.trim() || pendingFile);

  return (
    <form onSubmit={handleSubmit} className="relative frost-control rounded-full px-2.5 sm:px-3.5 py-1.5 flex items-center gap-1.5 sm:gap-2 transition-colors shadow-sm focus-within:border-[var(--brand-blue)]/50">
      <div className="pointer-events-none absolute inset-0 rounded-full overflow-hidden">
        <BorderBeam size={115} duration={13} borderWidth={1} />
      </div>
      {/* File Attachment Button */}
      <button
        type="button"
        onClick={onOpenFileUpload}
        className="press relative z-10 w-9 h-9 shrink-0 rounded-full text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.09] flex items-center justify-center transition-colors cursor-pointer"
        title="Attach from Frosted Files or device"
      >
        <PlusCircle className="w-[19px] h-[19px]" />
      </button>

      <input
        type="text"
        value={localText}
        onChange={handleInputChange}
        placeholder={activeChannel.startsWith('dm-') ? 'Write a private message...' : 'Message #general'}
        className="relative z-10 flex-1 min-w-0 bg-transparent text-base md:text-sm text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none py-1.5"
      />

      {/* GIF Button */}
      <button
        type="button"
        onClick={onToggleGiphy}
        className={`press relative z-10 shrink-0 h-8 px-3 rounded-full text-[11.5px] font-semibold tracking-wide transition-colors cursor-pointer flex items-center justify-center ${
          isGiphyOpen 
            ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950' 
            : 'bg-black/[0.05] dark:bg-white/[0.07] hover:bg-black/[0.09] dark:hover:bg-white/[0.12] text-zinc-600 dark:text-zinc-300'
        }`}
        title="GIFs"
      >
        GIF
      </button>

      {/* Send Button using FoldSend */}
      <div className="relative z-20 shrink-0">
        <FoldSend
          ref={foldSendRef}
          onSend={async () => {
            if (!canSubmit) throw new Error('Cannot send empty message');
            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
            lastTypingSentRef.current = 0;
            updateUser({ activity: idleActivity, typing_channel: undefined, typing_at: 0 });
            const toSend = localText;
            setLocalText('');
            onSendMessage(toSend);
          }}
          label="Send"
          pendingLabel="Sending"
          successLabel="Sent"
          retryLabel="Retry"
          background="var(--brand-blue)"
          color="#ffffff"
          width={92}
          height={38}
          radius={19}
          disabled={!canSubmit}
        />
      </div>
    </form>
  );
});

export const ChatView: React.FC<ChatViewProps> = React.memo(({ globalChat, initialChannel, canModerate = false, modState }) => {
  const {
    currentUser,
    setCurrentUser,
    users,
    messages,
    channelClears = {},
    updateUser,
    syncUserProfile,
    insertMessage,
    deleteMessage,
    deleteChannelMessages,
    registerUser,
    sendRtcSignal,
    setRtcSignalHandler,
    setMediaHandlers,
    isConnected,
    isInVideo,
    isVideoEnabled,
    isScreenSharing,
    isMuted,
    setIsMuted,
    isDeafened,
    setIsDeafened,
    localAudioStream,
    cameraStream,
    screenStream,
    activeVideoStream,
    remoteStreams,
    remoteScreenAudioStreams,
    remoteCameraStreams,
    remoteScreenStreams,
    remoteSpeaking,
    joinVoiceChannel,
    stopVoiceChannel,
    micPermissionStatus,
    requestMicrophonePermission,
    micError,
    setMicError,
    cameraError,
    setCameraError,
    screenShareError,
    setScreenShareError,
    toggleCamera,
    toggleScreenShare,
  } = globalChat;

  const toggleMute = () => setIsMuted(!isMuted);

  const voiceUsers = useMemo(() => {
    return users.filter((u: any) => (u.current_channel === 'video-general' || u.current_channel === 'voice-general') && u.id !== currentUser.id);
  }, [users, currentUser.id]);

  const isUserSpeaking = useCallback((userId: string) => {
    if (userId === currentUser.id) return Boolean(globalChat.is_speaking || globalChat.isSpeaking);
    const peer = users.find((u: any) => u.id === userId);
    return Boolean(peer?.is_speaking || remoteSpeaking[userId]);
  }, [currentUser.id, globalChat.is_speaking, globalChat.isSpeaking, users, remoteSpeaking]);

  const renderUserActivity = useCallback((u: any) => {
    if (!u) return <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium truncate block">In #general</span>;
    if (typeof u === 'string') {
      const trimmed = u.trim();
      const normalized =
        !trimmed ||
        trimmed === 'Online' ||
        trimmed === 'Browsing Games' ||
        trimmed === 'Browsing Frosted' ||
        trimmed === 'Chatting in #text-general'
          ? 'In #general'
          : trimmed === 'In General Voice Channel' || trimmed === 'Chatting in #video-general'
            ? 'In General Voice'
            : trimmed.startsWith('Chatting in #dm-')
              ? 'In Private Chat'
              : trimmed;
      return <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium truncate block">{normalized}</span>;
    }
    const isTypingNow =
      u.activity === 'Typing...' ||
      Boolean(u.typing_channel && u.typing_at && Date.now() - u.typing_at < 4000);
    const rawActivity = typeof u.activity === 'string' ? u.activity.trim() : '';
    const isGenericActivity =
      !rawActivity ||
      rawActivity === 'Online' ||
      rawActivity === 'Browsing Games' ||
      rawActivity === 'Browsing Frosted' ||
      rawActivity === 'In #general' ||
      rawActivity === 'Chatting in #text-general' ||
      rawActivity === 'Chatting in #video-general' ||
      rawActivity === 'In General Voice Channel' ||
      rawActivity.startsWith('Chatting in #dm-');

    let text = 'In #general';
    let textColor = 'text-slate-400 dark:text-slate-500';
    if (u.is_hand_raised) {
      text = '✋ Hand Raised';
      textColor = 'text-amber-500 font-bold';
    } else if (isTypingNow) {
      text = 'Typing...';
      textColor = 'text-[var(--brand-blue)] font-medium';
    } else if (u.current_channel === 'video-general' || u.current_channel === 'voice-general') {
      text = 'In General Voice';
      textColor = 'text-[var(--brand-blue)] font-medium';
    } else if (u.current_channel && u.current_channel.startsWith('dm-')) {
      text = 'In Private Chat';
      textColor = 'text-emerald-600 dark:text-emerald-400 font-medium';
    } else if (!isGenericActivity) {
      text = rawActivity;
      textColor = 'text-slate-600 dark:text-slate-300 font-medium';
    } else {
      text = 'In #general';
      textColor = 'text-slate-400 dark:text-slate-500';
    }
    return <span className={`text-[11px] ${textColor} font-medium truncate block`}>{text}</span>;
  }, []);

  const { activeChannel, setActiveChannel } = globalChat;
  const [showMicPermissionModal, setShowMicPermissionModal] = useState(false);

  // Members can only delete their own messages. Moderators, admins, and head admins
  // can moderate (delete) anyone's messages in community channels and DMs.
  const canDeleteMessage = useCallback(
    (msg: any) => {
      if (!msg) return false;
      if (canModerate) return true;
      return Boolean(msg.sender_id && msg.sender_id === currentUser?.id);
    },
    [canModerate, currentUser?.id]
  );

  const renderUserRank = useCallback(
    (username?: string | null, userId?: string | null) => {
      if (!modState || !username) return null;
      const rank = resolveRankFromState(username, modState, userId || undefined);
      return <RankPill rank={rank} />;
    },
    [modState]
  );

  const handleDeleteMessage = useCallback(
    (msg: any) => {
      if (!canDeleteMessage(msg)) return;
      deleteMessage(msg.id);
    },
    [canDeleteMessage, deleteMessage]
  );

  useEffect(() => {
    if (initialChannel) {
      setActiveChannel(initialChannel);
    }
  }, [initialChannel, setActiveChannel]);

  const handleStopVoice = useCallback(() => {
    stopVoiceChannel();
    setActiveChannel('text-general');
  }, [stopVoiceChannel, setActiveChannel]);

  // Automatically join voice when opening General Voice channel if not already in video
  useEffect(() => {
    if (activeChannel === 'video-general' && !isInVideo) {
      joinVoiceChannel(false);
    }
  }, [activeChannel, isInVideo, joinVoiceChannel]);





  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');



  const [messageSearch, setMessageSearch] = useState('');
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [chatCtxMenu, setChatCtxMenu] = useState<WindowsContextMenuState | null>(null);
  const activeChannelClear = channelClears?.[activeChannel] || null;

  // Filter messages for currently selected channel and active search query
  const activeChannelMessages = useMemo(() => {
    let channelMessages: any[] = [];
    if (activeChannel === 'text-general') {
      channelMessages = messages.filter((m: any) => !m.channel_id || m.channel_id === 'text-general' || m.channel_id === 'general');
    } else if (activeChannel.startsWith('dm-')) {
      channelMessages = messages.filter((m: any) => m.channel_id === activeChannel);
    }

    const q = messageSearch.trim().toLowerCase();
    if (!q) return channelMessages;

    return channelMessages.filter((m: any) => {
      const content = (m.content || '').toLowerCase();
      const liveUser = users.find((u: any) => u.id === m.sender_id);
      const sender = (liveUser?.username || m.sender_name || '').toLowerCase();
      const attachmentName = (m.attachment_name || '').toLowerCase();
      return content.includes(q) || sender.includes(q) || attachmentName.includes(q);
    });
  }, [messages, users, activeChannel, messageSearch]);

  // Active Typing Users for currently selected channel (General or DM)
  const typingUsers = useMemo(() => {
    const now = Date.now();
    return users.filter((u: any) => {
      if (!u || !u.id || u.id === currentUser.id) return false;

      // Direct channel typing match
      const isChannelMatch = u.typing_channel === activeChannel;
      const isTypingRecently = u.typing_at && (now - u.typing_at < 4000);

      // Fallback match for legacy/general activity
      const isFallbackMatch = u.current_channel === activeChannel && u.activity === 'Typing...' && u.updated_at && (now - u.updated_at < 4000);

      return (isChannelMatch && isTypingRecently) || isFallbackMatch;
    });
  }, [users, currentUser.id, activeChannel]);

  const profileAvatarInputRef = useRef<HTMLInputElement | null>(null);

  // Attachment Uploading States with Real Progress
  const [pendingFile, setPendingFile] = useState<{
    id: string;
    fileObj: File;
    filename: string;
    mimeType: string;
    size: number;
    previewUrl?: string;
    type: 'image' | 'video' | 'audio' | 'file';
    uploadProgress: number;
    isUploading: boolean;
    uploadedUrl: string | null;
    error: string | null;
    xhrRef?: XMLHttpRequest;
    uploadPromise: Promise<string>;
    abortUpload: () => void;
    subscribeProgress: (cb: (pct: number) => void) => () => void;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isChatFilePickerOpen, setIsChatFilePickerOpen] = useState(false);

  // Friends & Direct Messages state (Firestore real-time)
  const [friendships, setFriendships] = useState<FriendshipItem[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestItem[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestItem[]>([]);
  const [friendsTab, setFriendsTab] = useState<'online' | 'all' | 'pending' | 'add'>('online');
  const [friendSearchQuery, setFriendSearchQuery] = useState('');
  const [discoverUsers, setDiscoverUsers] = useState<FriendProfile[]>([]);
  const [isSearchingFriends, setIsSearchingFriends] = useState(false);
  const [friendActionFeedback, setFriendActionFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser?.id) return;
    const unsubReqs = subscribeFriendRequests(currentUser.id, (inc, out) => {
      setIncomingRequests(inc);
      setOutgoingRequests(out);
    });
    const unsubFriends = subscribeFriendships(currentUser.id, (list) => {
      setFriendships(list);
    });
    return () => {
      unsubReqs();
      unsubFriends();
    };
  }, [currentUser?.id]);

  useEffect(() => {
    if (activeChannel !== 'friends' && friendsTab !== 'add') return;
    let cancelled = false;
    setIsSearchingFriends(true);
    const timer = setTimeout(() => {
      void searchDiscoverableUsers(friendSearchQuery, currentUser.id, users)
        .then((results) => {
          if (!cancelled) setDiscoverUsers(results);
        })
        .finally(() => {
          if (!cancelled) setIsSearchingFriends(false);
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeChannel, friendsTab, friendSearchQuery, currentUser.id, users]);

  const resolvedFriends = useMemo(() => {
    const onlineById = new Map<string, any>();
    users.forEach((u: any) => onlineById.set(String(u.id), u));

    return friendships
      .map((item) => {
        const peerId = item.members.find((id) => id !== currentUser.id);
        if (!peerId) return null;
        const snapshot = item.profiles?.[peerId];
        const live = onlineById.get(peerId);
        return {
          id: peerId,
          username: live?.username || snapshot?.username || 'Friend',
          avatar_color: live?.avatar_color || snapshot?.avatarColor || '#0066ff',
          avatar_url: live ? (live.avatar_url ?? '') : (snapshot?.avatarUrl || ''),
          isOnline: Boolean(live),
          liveUser: live || null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || a.username.localeCompare(b.username));
  }, [friendships, users, currentUser.id]);

  const dmConversations = useMemo(() => {
    const map = new Map<string, {
      channelId: string;
      peerId: string;
      username: string;
      avatar_color?: string;
      avatar_url?: string;
      isOnline: boolean;
    }>();

    const onlineById = new Map<string, any>();
    users.forEach((u: any) => onlineById.set(String(u.id), u));

    for (const f of resolvedFriends) {
      const channelId = getDmChannelId(currentUser.id, f.id);
      map.set(channelId, {
        channelId,
        peerId: f.id,
        username: f.username,
        avatar_color: f.avatar_color,
        avatar_url: f.avatar_url,
        isOnline: f.isOnline,
      });
    }

    for (const m of messages as any[]) {
      const ch = typeof m.channel_id === 'string' ? m.channel_id : '';
      if (!ch.startsWith('dm-') || map.has(ch)) continue;
      const peerId = extractDmPeerId(ch, currentUser.id);
      if (!peerId) continue;
      const live = onlineById.get(peerId);
      const fromOtherMsg = (messages as any[]).find(
        (msg) => msg.channel_id === ch && msg.sender_id && msg.sender_id !== currentUser.id
      );
      map.set(ch, {
        channelId: ch,
        peerId,
        username: live?.username || fromOtherMsg?.sender_name || 'Private Chat',
        avatar_color: live?.avatar_color || fromOtherMsg?.avatar_color || '#0066ff',
        avatar_url: live ? (live.avatar_url ?? '') : (fromOtherMsg?.sender_avatar_url || ''),
        isOnline: Boolean(live),
      });
    }

    if (activeChannel.startsWith('dm-') && !map.has(activeChannel)) {
      const peerId = extractDmPeerId(activeChannel, currentUser.id);
      if (peerId) {
        const live = onlineById.get(peerId);
        map.set(activeChannel, {
          channelId: activeChannel,
          peerId,
          username: live?.username || 'Private Chat',
          avatar_color: live?.avatar_color || '#0066ff',
          avatar_url: live?.avatar_url || '',
          isOnline: Boolean(live),
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => Number(b.isOnline) - Number(a.isOnline) || a.username.localeCompare(b.username)
    );
  }, [resolvedFriends, messages, users, currentUser.id, activeChannel]);

  const activeDmPeer = useMemo(() => {
    if (!activeChannel.startsWith('dm-')) return null;
    const conv = dmConversations.find((c) => c.channelId === activeChannel);
    if (conv) return conv;
    const peerId = extractDmPeerId(activeChannel, currentUser.id);
    if (!peerId) return null;
    const live = users.find((u: any) => u.id === peerId);
    return {
      channelId: activeChannel,
      peerId,
      username: live?.username || 'Private Chat',
      avatar_color: live?.avatar_color || '#0066ff',
      avatar_url: live?.avatar_url || '',
      isOnline: Boolean(live),
    };
  }, [activeChannel, dmConversations, currentUser.id, users]);

  const getRelationWithUser = useCallback(
    (targetId: string) => {
      if (!targetId || targetId === currentUser.id) return { kind: 'self' as const };
      if (resolvedFriends.some((f) => f.id === targetId)) {
        return { kind: 'friend' as const };
      }
      const inc = incomingRequests.find((r) => r.fromId === targetId);
      if (inc) return { kind: 'incoming' as const, request: inc };
      const out = outgoingRequests.find((r) => r.toId === targetId);
      if (out) return { kind: 'outgoing' as const, request: out };
      return { kind: 'none' as const };
    },
    [currentUser.id, resolvedFriends, incomingRequests, outgoingRequests]
  );

  const handleAddFriendAction = useCallback(
    async (target: FriendProfile) => {
      const me: FriendProfile = {
        id: currentUser.id,
        username: currentUser.username,
        avatarColor: currentUser.avatar_color,
        avatarUrl: currentUser.avatar_url,
      };
      const outcome = await sendFriendRequest(me, target);
      setFriendActionFeedback(
        outcome === 'accepted'
          ? `You and ${target.username} are now friends!`
          : `Friend request sent to ${target.username}.`
      );
      setTimeout(() => setFriendActionFeedback(null), 3200);
    },
    [currentUser.id, currentUser.username, currentUser.avatar_color, currentUser.avatar_url]
  );

  // Giphy Search & Modal State using Official SDK
  const [isGiphyOpen, setIsGiphyOpen] = useState(false);
  const [giphySearch, setGiphySearch] = useState('');
  const [activeCategoryLabel, setActiveCategoryLabel] = useState('🔥 Trending');

  // Call & Audio Level States
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [isMicTesting, setIsMicTesting] = useState(false);
  const handRaiseAudioRef = useRef<HTMLAudioElement | null>(null);
  const raisedUsersRef = useRef<Set<string> | null>(null);

  const playHandRaiseSound = useCallback(() => {
    const audio = handRaiseAudioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }, []);

  useEffect(() => {
    const raisedUsers = new Set<string>((users as any[]).filter((user) => user.is_hand_raised).map((user) => String(user.id)));
    if (raisedUsersRef.current) {
      const someoneNewRaised = [...raisedUsers].some((userId) => userId !== currentUser.id && !raisedUsersRef.current?.has(userId));
      if (someoneNewRaised) playHandRaiseSound();
    }
    raisedUsersRef.current = raisedUsers;
  }, [users, currentUser.id, playHandRaiseSound]);

  // Mobile Drawer toggles
  const [isMobileChannelsOpen, setIsMobileChannelsOpen] = useState(false);
  const [isMobileMembersOpen, setIsMobileMembersOpen] = useState(false);

  // Refs for scrolling and canvas
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Orientation and sync states
  const [localIsVertical, setLocalIsVertical] = useState(() => {
    return typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  });
  const [peerOrientations, setPeerOrientations] = useState<Record<string, boolean>>({});
  const [peerCameraBlack, setPeerCameraBlack] = useState<Record<string, boolean>>({});
  const [localCameraBlack, setLocalCameraBlack] = useState<boolean>(true);
  const [fullscreenKey, setFullscreenKey] = useState<string | null>(null);

  const handleEnterFullscreen = useCallback((key: string) => {
    if (key.startsWith('remote-cam:')) {
      const peerId = key.slice('remote-cam:'.length);
      const peer = voiceUsers.find((u: any) => u.id === peerId);
      const camStream = remoteCameraStreams[peerId];
      const hasLiveCam = Boolean(
        peer &&
        peer.has_video !== false &&
        !peerCameraBlack[peerId] &&
        camStream &&
        camStream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted)
      );
      if (!hasLiveCam) return;
    }
    if (key.startsWith('remote-screen:')) {
      const peerId = key.slice('remote-screen:'.length);
      const peer = voiceUsers.find((u: any) => u.id === peerId);
      const scrStream = remoteScreenStreams[peerId];
      const hasLiveScreen = Boolean(
        peer &&
        peer.is_screen_sharing !== false &&
        scrStream &&
        scrStream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted)
      );
      if (!hasLiveScreen) return;
    }
    setFullscreenKey((prev) => (prev === key ? null : key));
    if (typeof document !== 'undefined' && document.fullscreenEnabled && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, [voiceUsers, remoteCameraStreams, remoteScreenStreams, peerCameraBlack]);

  const activeFullscreenMedia = useMemo(() => {
    if (!fullscreenKey || !isInVideo) return null;

    // You cannot full screen yourself
    if (fullscreenKey === 'self' || fullscreenKey === 'local-camera' || fullscreenKey === 'local-avatar') {
      return null;
    }

    if (fullscreenKey.startsWith('remote-cam:')) {
      const peerId = fullscreenKey.slice('remote-cam:'.length);
      const peer = voiceUsers.find((u: any) => u.id === peerId);
      if (!peer || peer.has_video === false || peerCameraBlack[peerId]) return null;
      const camStream = remoteCameraStreams[peerId];
      const isLive = Boolean(
        camStream &&
        camStream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted)
      );
      // When camera is off, muted, or frozen/black, never allow fullscreen
      if (!isLive || !camStream) return null;
      return {
        key: fullscreenKey,
        type: 'remote-cam' as const,
        stream: camStream,
        hasLiveVideo: true,
        label: `${peer.username}'s Camera`,
        user: peer,
        isScreen: false,
        isMirrored: false,
        isSpeaking: Boolean(remoteSpeaking[peerId] || peer.is_speaking),
        isMuted: Boolean(peer.is_muted),
        isSelf: false,
      };
    }

    if (fullscreenKey.startsWith('remote-screen:')) {
      const peerId = fullscreenKey.slice('remote-screen:'.length);
      const peer = voiceUsers.find((u: any) => u.id === peerId);
      if (!peer || peer.is_screen_sharing === false) return null;
      const scrStream = remoteScreenStreams[peerId];
      const isLive = Boolean(
        scrStream &&
        scrStream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted)
      );
      if (!isLive || !scrStream) return null;
      return {
        key: fullscreenKey,
        type: 'remote-screen' as const,
        stream: scrStream,
        hasLiveVideo: true,
        label: `${peer.username}'s Screen`,
        user: peer,
        isScreen: true,
        isMirrored: false,
        isSpeaking: Boolean(remoteSpeaking[peerId] || peer.is_speaking),
        isMuted: Boolean(peer.is_muted),
        isSelf: false,
      };
    }

    return null;
  }, [
    fullscreenKey,
    isInVideo,
    voiceUsers,
    remoteCameraStreams,
    remoteScreenStreams,
    remoteSpeaking,
    peerCameraBlack
  ]);

  useEffect(() => {
    if (fullscreenKey && !activeFullscreenMedia) {
      setFullscreenKey(null);
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  }, [fullscreenKey, activeFullscreenMedia]);

  // GIF items state
  const [gifs, setGifs] = useState<any[]>([]);
  const [isGifsLoading, setIsGifsLoading] = useState(false);

  const handleCategorySelect = (category: { label: string; query: string }) => {
    setActiveCategoryLabel(category.label);
    setGiphySearch(category.query);
  };

  const toggleHandRaise = () => {
    const nextState = !currentUser.is_hand_raised;
    if (nextState) playHandRaiseSound();
    setCurrentUser((prev: any) => ({ ...prev, is_hand_raised: nextState }));
    updateUser({ is_hand_raised: nextState });
  };

  // Fetch GIFs effect
  useEffect(() => {
    if (!isGiphyOpen) return;
    
    // Custom blocklist
    const blocklist = ['twerk'];
    const query = giphySearch.trim().toLowerCase();
    
    if (blocklist.some(term => query.includes(term))) {
      setGifs([]);
      setIsGifsLoading(false);
      return;
    }

    let isCurrent = true;
    setIsGifsLoading(true);
    
    const loadGifs = async () => {
      try {
        const res = query 
          ? await gf.search(query, { limit: 24, rating: 'g' })
          : await gf.trending({ limit: 24, rating: 'g' });
        
        if (isCurrent && res?.data) {
          setGifs(res.data);
        }
      } catch (err) {
        console.warn('Giphy fetch error:', err);
      } finally {
        if (isCurrent) setIsGifsLoading(false);
      }
    };
    loadGifs();
    return () => { isCurrent = false; };
  }, [isGiphyOpen, giphySearch]);

  // Sync scroll to bottom on new messages - Smart Scroll Logic
  useEffect(() => {
    const container = chatScrollRef.current;
    if (!container) return;

    // Even smaller threshold for mobile to avoid jumping while reading
    const threshold = 60; 
    const isNearBottom = container.scrollHeight - container.scrollTop <= container.clientHeight + threshold;
    const lastMsg = messages[messages.length - 1];
    const isFromMe = lastMsg?.sender_id === currentUser.id;

    // Only auto-scroll if near bottom or if I sent the message
    if (isNearBottom || isFromMe) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, currentUser.id]);

  useEffect(() => {
    setEditName(currentUser.username);
    setEditColor(currentUser.avatar_color || 'var(--vibrant-cyan)');
    setEditAvatarUrl(currentUser.avatar_url || '');
  }, [currentUser.username, currentUser.avatar_color, currentUser.avatar_url]);

  const [isAvatarProcessing, setIsAvatarProcessing] = useState(false);
  const [avatarUploadError, setAvatarUploadError] = useState<string | null>(null);

  const handleProfileAvatarFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarUploadError(null);
    setIsAvatarProcessing(true);
    try {
      const optimizedDataUrl = await processAvatarImage(file, 256);
      setEditAvatarUrl(optimizedDataUrl);
    } catch (err: any) {
      console.error('[Avatar upload error]:', err);
      setAvatarUploadError(err?.message || 'Failed to process avatar image. Please try another file.');
    } finally {
      setIsAvatarProcessing(false);
      e.target.value = '';
    }
  };

  const saveProfile = () => {
    const cleanName = editName.trim().slice(0, 32) || currentUser.username || 'Player';
    const cleanColor = editColor || '#0066ff';
    const cleanAvatarUrl = editAvatarUrl || '';
    const updatedUser = { ...currentUser, username: cleanName, avatar_color: cleanColor, avatar_url: cleanAvatarUrl };

    setEditName(cleanName);
    setCurrentUser(updatedUser);
    try {
      localStorage.setItem('frosthub_chat_username', cleanName);
      localStorage.setItem('frosthub_chat_usercolor', cleanColor);
    } catch {}
    persistAvatarUrl(cleanAvatarUrl);

    // Sync to signed-in Frosted account, Firestore frosted_accounts, sidebar, menu bar & Settings
    if (getStoredFrostedAccount()) {
      void updateFrostedAccountProfile({
        displayName: cleanName,
        avatarUrl: cleanAvatarUrl,
        avatarColor: cleanColor,
      });
    } else {
      window.dispatchEvent(new CustomEvent('frosthub:account_updated', { detail: { session: null } }));
    }

    // Broadcast to all connected clients and update historical messages in memory + Firestore
    if (typeof syncUserProfile === 'function') {
      void syncUserProfile({
        username: cleanName,
        avatar_color: cleanColor,
        avatar_url: cleanAvatarUrl,
      });
    } else {
      updateUser({ username: cleanName, avatar_color: cleanColor, avatar_url: cleanAvatarUrl });
    }
    registerUser(updatedUser);

    setIsProfileModalOpen(false);
  };

  // Helper to render user avatar (supports custom image upload / URL or colored initials fallback with robust error handling)
  const renderAvatar = (u: { username: string; avatar_color?: string; avatar_url?: string }, sizeClass: string = 'w-9 h-9 text-xs') => {
    return (
      <UserAvatar
        username={u.username}
        avatarColor={u.avatar_color}
        avatarUrl={u.avatar_url}
        sizeClass={sizeClass}
      />
    );
  };

  const isMediaActive = activeChannel === 'video-general' || isInVideo;

  const handleChannelSelect = (channel: string) => {
    setActiveChannel(channel);
    setIsMobileChannelsOpen(false);
    if (channel === 'video-general') {
      const newActivity = 'In General Voice';
      setCurrentUser((prev: any) => ({ ...prev, current_channel: 'video-general', activity: newActivity }));
      updateUser({ current_channel: 'video-general', activity: newActivity });
      if (!isInVideo) {
        joinVoiceChannel(false);
      }
    } else if (!isInVideo) {
      let newActivity = 'In #general';
      if (channel.startsWith('dm-')) newActivity = 'In Private Chat';
      setCurrentUser((prev: any) => ({ ...prev, current_channel: channel as any, activity: newActivity }));
      updateUser({ current_channel: channel as any, activity: newActivity });
    }
  };

  // FILE SELECTION AND FAST BINARY UPLOAD (0ms instant preview + parallel upload)
  const processSelectedFile = useCallback(
    (file: File) => {
      if (!file) return;

      // Abort any previous unsubmitted upload
      if (pendingFile?.isUploading) {
        try {
          pendingFile.abortUpload();
        } catch {}
      }

      // Search comprehensive list of literally every audio extension
      const AUDIO_EXT_REGEX = /\.(mp3|wav|ogg|oga|ogv|flac|aac|m4a|opus|weba|aiff?|wma|alac|midi?|amr|ac3|dts|ape|ra|ram|caf|mka|spx|voc|xm|it|mod|s3m|3gp)$/i;

      let attachmentType: 'image' | 'video' | 'audio' | 'file' = 'file';
      if (file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i.test(file.name)) attachmentType = 'image';
      else if (file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|ogg|m4v|avi)$/i.test(file.name)) attachmentType = 'video';
      else if (file.type.startsWith('audio/') || AUDIO_EXT_REGEX.test(file.name)) attachmentType = 'audio';

      const localPreview =
        attachmentType === 'image' || attachmentType === 'video' || attachmentType === 'audio'
          ? URL.createObjectURL(file)
          : undefined;

      const pendingId = 'att-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      const progressListeners = new Set<(pct: number) => void>();
      let activeXhr: XMLHttpRequest | null = null;
      let isCancelled = false;

      const subscribeProgress = (cb: (pct: number) => void) => {
        progressListeners.add(cb);
        return () => {
          progressListeners.delete(cb);
        };
      };

      const readLocalFallback = (): Promise<string> =>
        new Promise((resolve) => {
          if (localPreview) {
            resolve(localPreview);
            return;
          }
          try {
            resolve(URL.createObjectURL(file));
          } catch {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => resolve('');
            reader.readAsDataURL(file);
          }
        });

      let settled = false;
      const uploadPromise = new Promise<string>((resolve, reject) => {
        const emitProgress = (pct: number) => {
          progressListeners.forEach((cb) => {
            try {
              cb(pct);
            } catch {}
          });
          setPendingFile((prev) =>
            prev && prev.id === pendingId ? { ...prev, uploadProgress: pct } : prev
          );
        };

        const handleSuccess = (finalUrl: string) => {
          if (settled) return;
          settled = true;
          emitProgress(100);
          setPendingFile((prev) =>
            prev && prev.id === pendingId
              ? { ...prev, uploadProgress: 100, isUploading: false, uploadedUrl: finalUrl, error: null }
              : prev
          );
          resolve(finalUrl);
        };

        const handleFailure = async (statusMsg: string) => {
          if (settled) return;
          const fallbackUrl = await readLocalFallback();
          if (fallbackUrl) {
            handleSuccess(fallbackUrl);
            return;
          }
          if (settled) return;
          settled = true;
          const errMessage = statusMsg || 'Upload failed';
          setPendingFile((prev) =>
            prev && prev.id === pendingId
              ? { ...prev, isUploading: false, error: errMessage }
              : prev
          );
          reject(new Error(errMessage));
        };

        const CHUNK_SIZE = 16 * 1024 * 1024; // 16 MB chunks allow unlimited MB/GB/TB uploads smoothly

        const uploadSingleOrChunked = async () => {
          if (file.size <= CHUNK_SIZE) {
            await new Promise<void>((resChunk, rejChunk) => {
              const xhr = new XMLHttpRequest();
              activeXhr = xhr;
              xhr.upload.onprogress = (event) => {
                if (event.lengthComputable && event.total > 0) {
                  emitProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
                }
              };
              xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                  try {
                    const response = JSON.parse(xhr.responseText);
                    if (response?.url) {
                      handleSuccess(response.url);
                      resChunk();
                      return;
                    }
                  } catch {}
                }
                rejChunk(new Error(`Upload failed (${xhr.status || 'server error'})`));
              };
              xhr.onerror = () => rejChunk(new Error('Network error while uploading'));
              xhr.onabort = () => {
                settled = true;
                reject(new Error('Upload cancelled'));
              };
              xhr.open(
                'POST',
                `/api/upload?filename=${encodeURIComponent(file.name)}&mimeType=${encodeURIComponent(file.type || 'application/octet-stream')}`
              );
              xhr.setRequestHeader('Content-Type', 'application/octet-stream');
              xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name));
              xhr.setRequestHeader('X-Mime-Type', file.type || 'application/octet-stream');
              xhr.send(file);
            });
            return;
          }

          const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
          const uploadId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

          for (let idx = 0; idx < totalChunks; idx++) {
            if (isCancelled || settled) return;
            const start = idx * CHUNK_SIZE;
            const end = Math.min(file.size, start + CHUNK_SIZE);
            const blobSlice = file.slice(start, end);

            const chunkResp = await new Promise<any>((resChunk, rejChunk) => {
              const xhr = new XMLHttpRequest();
              activeXhr = xhr;
              xhr.upload.onprogress = (event) => {
                const loadedTotal = start + (event.lengthComputable ? event.loaded : 0);
                emitProgress(Math.min(99, Math.round((loadedTotal / file.size) * 100)));
              };
              xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                  try {
                    resChunk(JSON.parse(xhr.responseText));
                    return;
                  } catch {}
                }
                rejChunk(new Error(`Chunk ${idx + 1}/${totalChunks} failed (${xhr.status || 'error'})`));
              };
              xhr.onerror = () => rejChunk(new Error('Network error while uploading chunk'));
              xhr.onabort = () => {
                settled = true;
                reject(new Error('Upload cancelled'));
              };
              xhr.open(
                'POST',
                `/api/upload?filename=${encodeURIComponent(file.name)}&mimeType=${encodeURIComponent(file.type || 'application/octet-stream')}&uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${idx}&totalChunks=${totalChunks}&totalSize=${file.size}`
              );
              xhr.setRequestHeader('Content-Type', 'application/octet-stream');
              xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name));
              xhr.setRequestHeader('X-Mime-Type', file.type || 'application/octet-stream');
              xhr.setRequestHeader('X-Upload-Id', uploadId);
              xhr.setRequestHeader('X-Chunk-Index', String(idx));
              xhr.setRequestHeader('X-Total-Chunks', String(totalChunks));
              xhr.setRequestHeader('X-Total-Size', String(file.size));
              xhr.send(blobSlice);
            });

            if (idx === totalChunks - 1 && chunkResp?.url) {
              handleSuccess(chunkResp.url);
              return;
            }
          }
        };

        uploadSingleOrChunked().catch((err) => {
          if (isCancelled || settled) return;
          void handleFailure(err?.message || 'Upload failed');
        });
      });

      const abortUpload = () => {
        isCancelled = true;
        try {
          activeXhr?.abort();
        } catch {}
      };

      // Show preview in 0ms immediately
      setPendingFile({
        id: pendingId,
        fileObj: file,
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        previewUrl: localPreview,
        type: attachmentType,
        uploadProgress: 0,
        isUploading: true,
        uploadedUrl: null,
        error: null,
        xhrRef: activeXhr || undefined,
        uploadPromise,
        abortUpload,
        subscribeProgress,
      });
    },
    [pendingFile]
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
    e.target.value = '';
  };

  const cancelPendingFile = () => {
    if (pendingFile) {
      pendingFile.abortUpload();
    }
    setPendingFile(null);
  };

  const idleChatActivity = useMemo(
    () => formatChatChannelActivity(activeChannel, isInVideo),
    [activeChannel, isInVideo]
  );

  // Submit Message immediately (0ms optimistic render; completes upload in background if still uploading)
  const handleSendMessage = useCallback(
    (textToSend: string) => {
      updateUser({ activity: idleChatActivity, typing_channel: undefined, typing_at: 0 });
      if (!textToSend.trim() && !pendingFile) return;

      if (pendingFile) {
        if (pendingFile.error && !pendingFile.uploadedUrl) {
          return;
        }

        const currentPending = pendingFile;
        setPendingFile(null);

        if (currentPending.uploadedUrl) {
          void insertMessage(textToSend, activeChannel, {
            url: currentPending.uploadedUrl,
            type: currentPending.type,
            name: currentPending.filename,
          });
        } else {
          void insertMessage(textToSend, activeChannel, {
            url: currentPending.previewUrl || '',
            type: currentPending.type,
            name: currentPending.filename,
            uploadPromise: currentPending.uploadPromise,
            abortUpload: currentPending.abortUpload,
            subscribeProgress: currentPending.subscribeProgress,
          });
        }
        return;
      }

      void insertMessage(textToSend, activeChannel);
    },
    [pendingFile, activeChannel, idleChatActivity, insertMessage, updateUser]
  );

  // Helper to reliably download image, video, audio, or any file attachment into Frosted Files + device
  const downloadAttachment = useCallback((url: string, filename: string) => {
    if (!url) return;
    const targetName = filename || 'download';
    const downloadUrl = `/api/download?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(targetName)}`;
    import('../services/osFileSystem')
      .then(({ captureDownloadFromUrl }) =>
        captureDownloadFromUrl(downloadUrl, targetName, { alsoSaveToDevice: true })
      )
      .catch(() => {
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = targetName;
        a.dataset.frostedExport = '1';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      });
  }, []);

  // Helper to categorize attachment into image, video, audio, or unknown
  const getAttachmentCategory = useCallback((url?: string, name?: string, type?: string): 'image' | 'video' | 'audio' | 'unknown' => {
    const cleanUrl = (url || '').toLowerCase();
    const cleanName = (name || '').toLowerCase();
    const cleanType = (type || '').toLowerCase();

    // Comprehensive audio file extension detection
    const AUDIO_EXT_REGEX = /\.(mp3|wav|ogg|oga|ogv|flac|aac|m4a|opus|weba|aiff?|wma|alac|midi?|amr|ac3|dts|ape|ra|ram|caf|mka|spx|voc|xm|it|mod|s3m|3gp)(\?.*)?$/i;

    if (
      cleanType === 'video' ||
      cleanUrl.startsWith('data:video/') ||
      /\.(mp4|webm|mov|mkv|ogg|m4v|avi)(\?.*)?$/i.test(cleanUrl) ||
      /\.(mp4|webm|mov|mkv|ogg|m4v|avi)$/i.test(cleanName)
    ) {
      return 'video';
    }

    if (
      cleanType === 'image' ||
      cleanType === 'gif' ||
      cleanUrl.startsWith('data:image/') ||
      cleanUrl.includes('giphy.com') ||
      /\.(png|jpe?g|gif|webp|svg|bmp|ico)(\?.*)?$/i.test(cleanUrl) ||
      /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i.test(cleanName)
    ) {
      return 'image';
    }

    if (
      cleanType === 'audio' ||
      cleanUrl.startsWith('data:audio/') ||
      AUDIO_EXT_REGEX.test(cleanUrl) ||
      AUDIO_EXT_REGEX.test(cleanName)
    ) {
      return 'audio';
    }

    return 'unknown';
  }, []);

  // Select Giphy GIF from Official SDK Grid
  const selectGiphyGif = (gif: any) => {
    const gifUrl = gif.images?.original?.url || gif.images?.downsized_medium?.url || gif.images?.fixed_height?.url;
    if (!gifUrl) return;
    
    insertMessage('', activeChannel, {
      url: gifUrl,
      type: 'image',
      name: 'gif.gif',
    });
    setIsGiphyOpen(false);
  };

  return (
    <div className="flex flex-1 min-h-0 h-full w-full bg-transparent text-slate-900 dark:text-slate-100 font-sans antialiased overflow-hidden select-none transition-colors">
      <audio ref={handRaiseAudioRef} src="/hand-raise.mp3" preload="auto" className="hidden" aria-hidden="true" />
      
      {/* Hidden Global File Input */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileSelect} 
        style={{ display: 'none' }} 
        accept="*"
      />

      {/* LEFT NAVIGATION SIDEBAR - Frosted Discord-inspired channel rail */}
      <aside className="hidden md:flex w-60 lg:w-64 frost-glass border-r border-black/[0.06] dark:border-white/[0.07] flex-col justify-between shrink-0 overflow-hidden">
        <div className="p-3.5 space-y-6 flex-1 min-h-0 overflow-y-auto">
          
          {/* Header Branding */}
          <div className="flex items-center justify-center py-2.5 shrink-0 w-full">
            <FrostHubLogo variant="community" size="md" />
          </div>

          {/* CHANNELS SECTION */}
          <div className="space-y-5">

            {/* Social / Friends Nav */}
            <div className="space-y-1">
              <Magnetic strength={0.18} range={60} className="w-full">
              <button
                type="button"
                onClick={() => handleChannelSelect('friends')}
                className={`press w-full px-3 py-2 rounded-2xl flex items-center justify-between transition-colors cursor-pointer ${
                  activeChannel === 'friends'
                    ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Users className={`w-4 h-4 shrink-0 ${activeChannel === 'friends' ? 'opacity-90' : 'opacity-60'}`} />
                  <span className="text-[13.5px] truncate">Friends</span>
                </div>
                {incomingRequests.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                    {incomingRequests.length}
                  </span>
                )}
              </button>
              </Magnetic>
            </div>
            
            {/* Text Channels */}
            <div className="space-y-1">
              <div className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                <ShimmeringText text="Text" duration={3.4} />
              </div>

              {/* General Text Channel */}
              <button
                type="button"
                onClick={() => handleChannelSelect('text-general')}
                className={`press w-full px-3 py-2 rounded-2xl flex items-center justify-between transition-colors cursor-pointer ${
                  activeChannel === 'text-general'
                    ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Hash className={`w-4 h-4 shrink-0 ${activeChannel === 'text-general' ? 'opacity-90' : 'opacity-60'}`} />
                  <span className="text-[13.5px] truncate">general</span>
                </div>
                <span className={`text-[11px] tabular-nums ${activeChannel === 'text-general' ? 'text-white/75 dark:text-zinc-600' : 'text-zinc-400 dark:text-zinc-500'}`}>
                  {messages.filter((m: any) => !m.channel_id || m.channel_id === 'text-general' || m.channel_id === 'general').length}
                </span>
              </button>
            </div>

            {/* Voice Channels */}
            <div className="space-y-1">
              <div className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 flex items-center justify-between">
                <span>Voice</span>
                {(voiceUsers.length + (isInVideo ? 1 : 0)) > 0 && (
                  <AnimatedShinyText className="text-[10px] font-semibold normal-case tracking-normal">
                    Live
                  </AnimatedShinyText>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleChannelSelect('video-general')}
                className={`press w-full px-3 py-2 rounded-2xl flex items-center justify-between transition-colors cursor-pointer ${
                  activeChannel === 'video-general'
                    ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mic className={`w-4 h-4 shrink-0 ${activeChannel === 'video-general' ? 'text-emerald-400 dark:text-emerald-600' : 'opacity-60'}`} />
                  <span className="text-[13.5px] truncate">General Voice</span>
                </div>
                <span className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${activeChannel === 'video-general' ? 'text-white/80 dark:text-zinc-600' : 'text-zinc-400 dark:text-zinc-500'}`}>
                  {(voiceUsers.length + (isInVideo ? 1 : 0)) > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                  <NumberTicker value={voiceUsers.length + (isInVideo ? 1 : 0)} />
                </span>
              </button>
            </div>

            {/* Direct Messages */}
            <div className="space-y-1">
              <div className="px-3 pb-0.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                <span>Direct Messages</span>
                <button
                  type="button"
                  onClick={() => {
                    setFriendsTab('add');
                    handleChannelSelect('friends');
                  }}
                  title="Add Friend"
                  className="p-0.5 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                </button>
              </div>
              {dmConversations.length === 0 ? (
                <div className="px-3 py-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                  Click any member or add a friend to message
                </div>
              ) : (
                dmConversations.map((conv) => (
                  <motion.button
                    key={conv.channelId}
                    type="button"
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    whileTap={{ scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    onClick={() => handleChannelSelect(conv.channelId)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setChatCtxMenu({
                        x: e.clientX,
                        y: e.clientY,
                        title: conv.username,
                        items: [
                          {
                            id: 'open-dm',
                            label: `Open chat with ${conv.username}`,
                            icon: MessageCircle,
                            onSelect: () => handleChannelSelect(conv.channelId),
                          },
                          ...(canModerate
                            ? [
                                {
                                  id: 'clear-dm',
                                  label: 'Delete all messages',
                                  icon: Trash2,
                                  danger: true,
                                  onSelect: () => deleteChannelMessages(conv.channelId),
                                },
                              ]
                            : []),
                        ],
                      });
                    }}
                    className={`press w-full px-2.5 py-1.5 rounded-2xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                      activeChannel === conv.channelId
                        ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="relative shrink-0">
                      {renderAvatar({ username: conv.username, avatar_color: conv.avatar_color, avatar_url: conv.avatar_url }, 'w-7 h-7 text-[10px]')}
                      <div className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-white dark:ring-[#111319] ${conv.isOnline ? 'bg-emerald-500' : 'bg-zinc-400'}`} />
                    </div>
                    <span className="text-[13px] truncate flex-1 text-left">{conv.username}</span>
                  </motion.button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* CURRENT USER FLOATING PROFILE CARD (Discord-inspired) */}
        <div className="p-2.5 shrink-0">
          <div className="frost-popover rounded-2xl p-2 flex items-center justify-between gap-1.5">
            <div
              onClick={() => setIsProfileModalOpen(true)}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer p-1 rounded-xl hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors flex-1"
            >
              <div className="relative shrink-0">
                {renderAvatar(currentUser, 'w-9 h-9 text-xs')}
                <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#141418]" />
              </div>

              <div className="min-w-0">
                <div className="font-semibold text-zinc-900 dark:text-white text-[13px] truncate leading-tight">
                  {currentUser.username}
                </div>
                <div className="mt-0.5 leading-tight">
                  {renderUserActivity(currentUser)}
                </div>
              </div>
            </div>

            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={toggleMute}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isMuted
                  ? 'text-white bg-rose-500 hover:bg-rose-600'
                  : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.09]'
              }`}
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </motion.button>
          </div>
        </div>

      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col bg-transparent min-w-0 min-h-0 relative overflow-hidden">
        
        {/* TEXT CHANNEL & PRIVATE CHAT VIEW */}
        {(activeChannel === 'text-general' || activeChannel.startsWith('dm-')) && (
          <div className="flex-1 min-h-0 flex overflow-hidden">
            
            {/* Center Chat Messages Column */}
            <div className="flex-1 min-h-0 flex flex-col min-w-0 relative overflow-hidden bg-white/55 dark:bg-[#09090b]/55">
              
              {/* Frosted Top Header */}
              <header className="h-14 px-4 sm:px-6 frost-bar border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between shrink-0 gap-2 sm:gap-4">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  {/* Mobile Channels button */}
                  <button
                    type="button"
                    onClick={() => setIsMobileChannelsOpen(true)}
                    className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-full text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
                    title="Open Channels"
                  >
                    <Menu className="w-5 h-5" />
                  </button>

                  {activeChannel.startsWith('dm-') ? (
                    <>
                      {activeDmPeer ? (
                        <div className="relative shrink-0">
                          {renderAvatar(
                            {
                              username: activeDmPeer.username,
                              avatar_color: activeDmPeer.avatar_color,
                              avatar_url: activeDmPeer.avatar_url,
                            },
                            'w-7 h-7 text-[10px]'
                          )}
                          <div
                            className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-white dark:ring-[#111319] ${
                              activeDmPeer.isOnline ? 'bg-emerald-500' : 'bg-zinc-400'
                            }`}
                          />
                        </div>
                      ) : (
                        <div className="w-7 h-7 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-500 shrink-0">
                          <MessageCircle className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <span className="font-semibold text-zinc-950 dark:text-white text-sm sm:text-[15px] truncate">
                        {activeDmPeer?.username || 'Private chat'}
                      </span>
                      {activeDmPeer && renderUserRank(activeDmPeer.username, activeDmPeer.peerId)}
                      {activeDmPeer && (() => {
                        const rel = getRelationWithUser(activeDmPeer.peerId);
                        if (rel.kind === 'friend') {
                          return (
                            <button
                              type="button"
                              onClick={() => void removeFriendship(currentUser.id, activeDmPeer.peerId)}
                              title="Remove friend"
                              className="frost-control px-2.5 py-1 rounded-full text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1 shrink-0 cursor-pointer hover:opacity-80"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span className="hidden sm:inline">Friends</span>
                            </button>
                          );
                        }
                        if (rel.kind === 'outgoing') {
                          return (
                            <button
                              type="button"
                              onClick={() => void removeFriendRequest(rel.request.id)}
                              title="Cancel friend request"
                              className="frost-control px-2.5 py-1 rounded-full text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Clock className="w-3 h-3" />
                              <span className="hidden sm:inline">Requested</span>
                            </button>
                          );
                        }
                        if (rel.kind === 'incoming') {
                          return (
                            <button
                              type="button"
                              onClick={() => void acceptFriendRequest(rel.request)}
                              className="px-2.5 py-1 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Accept Friend</span>
                            </button>
                          );
                        }
                        if (rel.kind === 'none') {
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                void handleAddFriendAction({
                                  id: activeDmPeer.peerId,
                                  username: activeDmPeer.username,
                                  avatarColor: activeDmPeer.avatar_color,
                                  avatarUrl: activeDmPeer.avatar_url,
                                })
                              }
                              className="frost-control px-2.5 py-1 rounded-full text-[11px] font-semibold text-[var(--brand-blue)] flex items-center gap-1 shrink-0 cursor-pointer hover:opacity-90"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span className="hidden sm:inline">Add Friend</span>
                            </button>
                          );
                        }
                        return null;
                      })()}
                    </>
                  ) : (
                    <>
                      <div className="w-7 h-7 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] flex items-center justify-center text-zinc-600 dark:text-zinc-300 shrink-0">
                        <Hash className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-semibold text-zinc-950 dark:text-white text-sm sm:text-[15px] truncate">general</span>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsMobileMembersOpen(true)}
                    className="frost-control px-2.5 py-1 rounded-full text-[11.5px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer tabular-nums"
                    title="View online members"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span><NumberTicker value={users.length} /> online</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {canModerate && activeChannel.startsWith('dm-') && activeChannelMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => deleteChannelMessages(activeChannel)}
                      title="Delete all messages in this DM"
                      className="h-8 px-2.5 rounded-full bg-rose-500/12 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Delete all</span>
                    </button>
                  )}

                  {/* Mobile Search Toggle */}
                  <button
                    type="button"
                    onClick={() => setIsMobileSearchOpen((prev) => !prev)}
                    className={`sm:hidden min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-full transition-colors cursor-pointer ${
                      isMobileSearchOpen || messageSearch
                        ? 'text-white bg-zinc-900 dark:bg-white dark:text-zinc-950'
                        : 'text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                    }`}
                    title="Search messages"
                  >
                    <Search className="w-4 h-4" />
                  </button>

                  {/* Desktop/Tablet Search Input */}
                  <div className="hidden sm:flex items-center justify-end">
                    <GooeyInput
                      placeholder="Search messages"
                      value={messageSearch}
                      onValueChange={setMessageSearch}
                      collapsedWidth={132}
                      expandedWidth={210}
                      expandedOffset={44}
                      gooeyBlur={5}
                      classNames={{
                        buttonRow: 'h-9',
                        filterWrap: 'h-9',
                        trigger: 'h-9 text-[12.5px] px-3',
                        bubble: 'size-9',
                        bubbleSurface: 'size-9',
                      }}
                    />
                  </div>

                  {/* Mobile / Tablet Members drawer toggle button */}
                  <button
                    type="button"
                    onClick={() => setIsMobileMembersOpen(true)}
                    className="lg:hidden min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-full text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer gap-1 text-xs font-medium"
                    title="View members"
                  >
                    <Users className="w-4 h-4" />
                    <span className="hidden sm:inline text-xs text-zinc-400 tabular-nums">{users.length}</span>
                  </button>
                </div>
              </header>

              {/* Mobile Expandable Search Bar */}
              {isMobileSearchOpen && (
                <div className="sm:hidden px-3 py-2 border-b border-slate-200/70 dark:border-white/[0.07] bg-slate-50/90 dark:bg-[#0e1015] shrink-0 flex items-center justify-center">
                  <GooeyInput
                    placeholder="Search messages..."
                    value={messageSearch}
                    onValueChange={setMessageSearch}
                    open={isMobileSearchOpen}
                    autoFocus
                    onOpenChange={(next) => {
                      if (!next && !messageSearch) setIsMobileSearchOpen(false);
                    }}
                    collapsedWidth={150}
                    expandedWidth={256}
                    expandedOffset={46}
                    gooeyBlur={5}
                    classNames={{
                      buttonRow: 'h-9',
                      filterWrap: 'h-9',
                      trigger: 'h-9 text-sm px-3.5',
                      bubble: 'size-9',
                      bubbleSurface: 'size-9',
                    }}
                  />
                </div>
              )}

              {/* Chat Scroll Area (Messages) */}
              <div 
                ref={chatScrollRef}
                className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 md:p-6 space-y-4 sm:space-y-6"
              >
                {messageSearch.trim() && (
                  <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#141720] border border-slate-200/80 dark:border-white/[0.08] text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                      {activeChannelMessages.length} {activeChannelMessages.length === 1 ? 'match' : 'matches'} for &ldquo;{messageSearch}&rdquo;
                    </span>
                    <button
                      type="button"
                      onClick={() => setMessageSearch('')}
                      className="text-xs font-semibold text-[var(--brand-blue)] hover:underline shrink-0 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}

                {messageSearch.trim() && activeChannelMessages.length === 0 && (
                  <div className="py-12 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
                    No messages matching &ldquo;{messageSearch}&rdquo;
                  </div>
                )}

                {/* Instant DM Clear / Empty Notice */}
                {activeChannel.startsWith('dm-') && !messageSearch.trim() && activeChannelClear && (
                  activeChannelMessages.length === 0 ? (
                    <div className="py-14 flex flex-col items-center justify-center text-center">
                      <div className="w-11 h-11 rounded-2xl bg-rose-500/12 text-rose-500 flex items-center justify-center mb-3">
                        <Trash2 className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {activeChannelClear.cleared_by === currentUser.id
                          ? 'You deleted all messages'
                          : `${activeChannelClear.cleared_by_name || activeDmPeer?.username || 'This user'} deleted all messages`}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        {new Date(activeChannelClear.cleared_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center py-1">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.08] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        <Trash2 className="w-3 h-3 text-rose-500" />
                        <span>
                          {activeChannelClear.cleared_by === currentUser.id
                            ? 'You deleted earlier messages'
                            : `${activeChannelClear.cleared_by_name || activeDmPeer?.username || 'User'} deleted earlier messages`}
                        </span>
                        <span className="opacity-70">
                          · {new Date(activeChannelClear.cleared_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                        </span>
                      </span>
                    </div>
                  )
                )}

                {activeChannel.startsWith('dm-') && !messageSearch.trim() && !activeChannelClear && activeChannelMessages.length === 0 && (
                  <div className="py-14 flex flex-col items-center justify-center text-center">
                    <div className="w-11 h-11 rounded-2xl bg-[var(--brand-blue)]/12 text-[var(--brand-blue)] flex items-center justify-center mb-3">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Private conversation with {activeDmPeer?.username || 'Friend'}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      Send a message to start chatting directly.
                    </p>
                  </div>
                )}

                {/* Messages List */}
                <div className="space-y-1">
                  <AnimatePresence initial={false}>
                    {activeChannelMessages.map((msg: any) => {
                      const msgUser = users.find((u: any) => u.id === msg.sender_id);
                      const displayUsername = msgUser?.username || msg.sender_name;
                      const displayAvatarColor = msgUser?.avatar_color || msg.avatar_color;
                      const displayAvatarUrl = msgUser ? (msgUser.avatar_url ?? '') : msg.sender_avatar_url;

                      return (
                        <motion.div
                          key={msg.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const canDelete = canDeleteMessage(msg);
                            const items: any[] = [];
                            if (msg.content) {
                              items.push({
                                id: 'copy-msg',
                                label: 'Copy message text',
                                icon: Copy,
                                onSelect: () => {
                                  navigator.clipboard?.writeText(String(msg.content)).catch(() => {});
                                },
                              });
                            }
                            if (canDelete) {
                              items.push({
                                id: 'delete-msg',
                                label: msg.sender_id === currentUser?.id ? 'Delete message' : 'Delete message (moderator)',
                                icon: Trash2,
                                danger: true,
                                onSelect: () => handleDeleteMessage(msg),
                              });
                            }
                            if (activeChannel.startsWith('dm-') && canModerate) {
                              if (items.length > 0) items.push({ id: 'sep-dm', separator: true });
                              items.push({
                                id: 'delete-all-dm',
                                label: 'Delete all messages in DM',
                                icon: Trash2,
                                danger: true,
                                onSelect: () => deleteChannelMessages(activeChannel),
                              });
                            }
                            if (items.length > 0) {
                              setChatCtxMenu({ x: e.clientX, y: e.clientY, items });
                            }
                          }}
                          className="flex items-start gap-2.5 sm:gap-3.5 group hover:bg-slate-50/80 dark:hover:bg-white/[0.03] -mx-2 sm:-mx-4 px-2 sm:px-4 py-2 rounded-xl transition-colors"
                        >
                          <div className="shrink-0">
                            {renderAvatar({ username: displayUsername, avatar_color: displayAvatarColor, avatar_url: displayAvatarUrl }, 'w-8 h-8 sm:w-9 sm:h-9 text-xs')}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-semibold text-slate-900 dark:text-white text-sm hover:underline cursor-pointer truncate max-w-full">
                                {displayUsername}
                              </span>
                              {renderUserRank(displayUsername, msg.sender_id)}
                              <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                                {msg.timestamp}
                              </span>
                            </div>
                          
                          {msg.content && (
                            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed break-words whitespace-pre-wrap mt-0.5">
                              {msg.content}
                            </p>
                          )}

                          {/* Attachment Rendering */}
                          {(msg.attachment_url || msg.is_uploading || msg.upload_error) && (() => {
                            const category = getAttachmentCategory(msg.attachment_url, msg.attachment_name, msg.attachment_type);

                            if (category === 'audio' && msg.attachment_url) {
                              return (
                                <div className="mt-2 max-w-full">
                                  <AudioAttachmentPlayer
                                    url={msg.attachment_url}
                                    name={msg.attachment_name}
                                    onDownload={() => downloadAttachment(msg.attachment_url, msg.attachment_name || 'audio.mp3')}
                                  />
                                </div>
                              );
                            }

                            if (category === 'video' && msg.attachment_url) {
                              return (
                                <div className="mt-2 space-y-2 max-w-full sm:max-w-lg">
                                  {msg.attachment_name && (
                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                                      {msg.attachment_name}
                                    </p>
                                  )}
                                  <video
                                    src={msg.attachment_url}
                                    controls
                                    playsInline
                                    preload="metadata"
                                    className="max-h-60 sm:max-h-80 max-w-full w-auto rounded-xl bg-black border border-slate-200 dark:border-white/10"
                                  />
                                  {!msg.is_uploading && !msg.upload_error && (
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => downloadAttachment(msg.attachment_url, msg.attachment_name || 'video.mp4')}
                                        className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white bg-slate-100 dark:bg-[#1a1a24] hover:bg-slate-200 dark:hover:bg-[#252534] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 transition-colors cursor-pointer"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>Download</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            }

                            if (category === 'image' && msg.attachment_url) {
                              return (
                                <div className="mt-2 space-y-2 block max-w-full sm:max-w-md">
                                  {msg.attachment_name && msg.attachment_name !== 'gif.gif' && (
                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                                      {msg.attachment_name}
                                    </p>
                                  )}
                                  <img
                                    src={msg.attachment_url}
                                    alt={msg.attachment_name || 'Attachment'}
                                    className="max-h-60 sm:max-h-80 max-w-full w-auto object-contain rounded-xl border border-slate-200 dark:border-white/10 bg-black/5 dark:bg-black/20"
                                  />
                                  {!msg.is_uploading && !msg.upload_error && (
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => downloadAttachment(msg.attachment_url, msg.attachment_name || 'image.png')}
                                        className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white bg-slate-100 dark:bg-[#1a1a24] hover:bg-slate-200 dark:hover:bg-[#252534] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 transition-colors cursor-pointer"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>Download</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            }

                            return (
                              <div className="mt-2 p-2.5 sm:p-3 bg-slate-100/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] rounded-xl w-full max-w-full sm:max-w-sm flex items-center justify-between gap-3">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate min-w-0 flex-1">
                                  {msg.attachment_name || 'Attachment'}
                                </span>
                                {msg.attachment_url && !msg.is_uploading && !msg.upload_error && (
                                  <button
                                    type="button"
                                    onClick={() => downloadAttachment(msg.attachment_url, msg.attachment_name || 'attachment')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--brand-blue)] hover:opacity-90 text-white text-xs font-semibold rounded-lg transition-opacity shrink-0 cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Download</span>
                                  </button>
                                )}
                              </div>
                            );
                          })()}

                          {msg.is_uploading && (
                            <div className="mt-2 max-w-xs space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                                <span>Sending attachment...</span>
                                <span>{msg.upload_progress ?? 0}%</span>
                              </div>
                              <div className="h-1 w-full bg-slate-200 dark:bg-white/[0.08] rounded-full overflow-hidden">
                                <div
                                  className="h-full w-full bg-[var(--brand-blue)] origin-left transition-transform duration-150 rounded-full"
                                  style={{ transform: `scaleX(${(msg.upload_progress ?? 0) / 100})` }}
                                />
                              </div>
                            </div>
                          )}

                          {msg.upload_error && (
                            <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-red-500 bg-red-500/10 border border-red-500/20 px-2.5 py-1 rounded-lg">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{msg.upload_error}</span>
                            </div>
                          )}

                        </div>
                        {canDeleteMessage(msg) && (
                          <div className="shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(msg)}
                              className="p-1.5 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                              title={msg.sender_id === currentUser?.id ? 'Delete message' : 'Delete message (moderator)'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
                <div ref={messagesEndRef} />
              </div>

              {/* Attachment Preview Before Sending */}
              {pendingFile && (
                <div className="shrink-0 mx-2.5 sm:mx-4 mb-2 p-2.5 sm:p-3 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl relative shadow-lg">
                  <div className="flex flex-wrap sm:flex-nowrap items-start gap-2.5 sm:gap-3">
                    {/* If Image: Show actual image preview */}
                    {pendingFile.type === 'image' && pendingFile.previewUrl && (
                      <div className="relative max-w-full">
                        <img 
                          src={pendingFile.previewUrl} 
                          alt="Attachment preview" 
                          className="max-h-36 sm:max-h-40 max-w-full sm:max-w-xs rounded-xl object-contain bg-black/40 border border-slate-200 dark:border-white/10" 
                        />
                      </div>
                    )}

                    {/* If Video: Show actual video player */}
                    {pendingFile.type === 'video' && pendingFile.previewUrl && (
                      <div className="relative max-w-full">
                        <video 
                          src={pendingFile.previewUrl} 
                          controls 
                          playsInline 
                          className="max-h-36 sm:max-h-40 max-w-full sm:max-w-xs rounded-xl bg-black border border-slate-200 dark:border-white/10" 
                        />
                      </div>
                    )}

                    {/* If Audio: Show actual audio player tailored for that extension */}
                    {pendingFile.type === 'audio' && pendingFile.previewUrl && (
                      <div className="flex-1 min-w-0">
                        <AudioAttachmentPlayer
                          url={pendingFile.previewUrl}
                          name={pendingFile.filename}
                          showDownload={false}
                        />
                      </div>
                    )}

                    {/* If File/Other: Clean file info */}
                    {pendingFile.type === 'file' && (
                      <div className="flex-1 min-w-0 flex items-center gap-2.5 p-2.5 bg-slate-100 dark:bg-white/[0.05] rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                        <FileText className="w-5 h-5 text-[var(--brand-blue)] shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{pendingFile.filename}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{
                            pendingFile.size >= 1024 ** 4
                              ? `${(pendingFile.size / 1024 ** 4).toFixed(2)} TB`
                              : pendingFile.size >= 1024 ** 3
                              ? `${(pendingFile.size / 1024 ** 3).toFixed(2)} GB`
                              : pendingFile.size >= 1024 ** 2
                              ? `${(pendingFile.size / 1024 ** 2).toFixed(2)} MB`
                              : `${(pendingFile.size / 1024).toFixed(1)} KB`
                          }</p>
                        </div>
                      </div>
                    )}

                    {/* Upload progress & error info */}
                    {pendingFile.isUploading && (
                      <div className="flex-1 min-w-[140px] self-center">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                            <span>Uploading (ready to send)</span>
                            <span>{pendingFile.uploadProgress}%</span>
                          </div>
                          <div className="h-1 w-full bg-slate-200 dark:bg-white/[0.08] rounded-full overflow-hidden">
                            <div 
                              className="h-full w-full bg-[var(--brand-blue)] origin-left transition-transform duration-150 rounded-full" 
                              style={{ transform: `scaleX(${pendingFile.uploadProgress / 100})` }} 
                            />
                          </div>
                        </div>
                      </div>
                    )}
                    {pendingFile.error && (
                      <div className="flex-1 min-w-[140px] self-center text-xs font-semibold text-red-500 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{pendingFile.error}</span>
                      </div>
                    )}

                    {/* Remove button */}
                    <button 
                      type="button"
                      onClick={cancelPendingFile}
                      className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                      title="Remove attachment"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* GIPHY POPOVER MODAL */}
              {isGiphyOpen && (
                <div className="frost-popover absolute bottom-16 sm:bottom-20 left-2 right-2 sm:left-4 sm:right-4 z-50 rounded-2xl p-3 sm:p-4 max-w-xl mx-auto max-h-[min(60dvh,26rem)] flex flex-col space-y-2.5 sm:space-y-3">
                  
                  {/* Modal Header */}
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-white/[0.07] shrink-0">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">GIFs</span>
                    <button 
                      onClick={() => setIsGiphyOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Search Bar Input */}
                  <div className="relative shrink-0">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input 
                      type="text" 
                      value={giphySearch}
                      onChange={(e) => {
                        setGiphySearch(e.target.value);
                        setActiveCategoryLabel('');
                      }}
                      placeholder="Search GIFs..."
                      className="w-full bg-slate-100/80 dark:bg-white/[0.05] border border-transparent focus:border-[var(--brand-blue)]/60 text-base md:text-xs text-slate-900 dark:text-white placeholder-slate-400 rounded-xl pl-10 pr-9 py-2.5 focus:outline-none transition-colors"
                      autoFocus
                    />
                    {giphySearch && (
                      <button 
                        onClick={() => {
                          setGiphySearch('');
                          setActiveCategoryLabel('🔥 Trending');
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Category Bar */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none shrink-0">
                    {GIPHY_CATEGORIES.map((cat) => {
                      const isActive = activeCategoryLabel === cat.label || (cat.query && giphySearch.toLowerCase() === cat.query.toLowerCase());
                      return (
                        <button
                          key={cat.label}
                          onClick={() => handleCategorySelect(cat)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                            isActive
                              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                              : 'bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.1] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Native GIF Grid */}
                  <div className="flex-1 min-h-0 overflow-y-auto pr-1 bg-slate-50/80 dark:bg-[#0b0d11] p-2 rounded-xl border border-slate-200/60 dark:border-white/[0.06]">
                    {isGifsLoading ? (
                      <div className="py-12 flex items-center justify-center text-xs text-slate-400">
                        Loading GIFs...
                      </div>
                    ) : gifs.length > 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {gifs
                          .filter((gif) => Boolean(gif.images?.fixed_width?.url?.trim()))
                          .map((gif) => (
                          <button
                            key={gif.id}
                            type="button"
                            onClick={() => selectGiphyGif(gif)}
                            className="relative aspect-video rounded-xl overflow-hidden bg-slate-200 dark:bg-white/[0.05] hover:opacity-90 transition-opacity cursor-pointer group"
                          >
                            <img
                              src={gif.images.fixed_width.url}
                              alt={gif.title || 'GIF'}
                              loading="eager"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="py-12 text-center text-xs text-slate-400">
                        No GIFs found
                      </div>
                    )}
                  </div>

                </div>
              )}

              <div className="px-2.5 sm:px-4 pb-[calc(4.25rem+env(safe-area-inset-bottom))] lg:pb-4 pt-0 shrink-0">
                {/* Active Typing Indicator Bar */}
                <AnimatePresence>
                  {typingUsers.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 4, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: 'auto' }}
                      exit={{ opacity: 0, y: 4, height: 0 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="px-2 pb-2 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 overflow-hidden select-none"
                    >
                      {/* Calm Pulsing Dots */}
                      <span className="flex items-center gap-1 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-pulse" style={{ animationDelay: '0ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-pulse" style={{ animationDelay: '180ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-pulse" style={{ animationDelay: '360ms' }} />
                      </span>

                      {/* Formatted Typing String */}
                      <span className="truncate">
                        {typingUsers.length === 1 && (
                          <span>
                            <strong className="text-slate-900 dark:text-white font-semibold">{typingUsers[0].username}</strong> is typing...
                          </span>
                        )}
                        {typingUsers.length > 1 && (
                          <span>
                            <strong className="text-slate-900 dark:text-white font-semibold">{typingUsers.length} people</strong> are typing: {typingUsers.map((u: any) => u.username).join(', ')}
                          </span>
                        )}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <ChatInputForm
                  onSendMessage={handleSendMessage}
                  pendingFile={pendingFile}
                  onOpenFileUpload={() => setIsChatFilePickerOpen(true)}
                  isGiphyOpen={isGiphyOpen}
                  onToggleGiphy={() => setIsGiphyOpen(!isGiphyOpen)}
                  activeChannel={activeChannel}
                  idleActivity={idleChatActivity}
                  updateUser={updateUser}
                />
              </div>


            </div>

            {/* Right Sidebar: Member List - Desktop */}
            <aside className="hidden lg:flex w-60 frost-glass border-l border-black/[0.06] dark:border-white/[0.07] p-4 flex-col shrink-0 overflow-hidden">
              
              {/* Online Members Header */}
              <div className="shrink-0 pb-3 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 tabular-nums flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Online · <NumberTicker value={users.length} />
                </span>
              </div>

              {/* Scrollable Member List */}
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pt-3 pr-1">
                {users.map((u: any) => {
                  const rel = getRelationWithUser(u.id);
                  return (
                    <div
                      key={u.id}
                      onClick={() => {
                        if (u.id !== currentUser.id) {
                          handleChannelSelect(getDmChannelId(currentUser.id, u.id));
                        }
                      }}
                      className={`group flex items-center gap-2.5 p-2 rounded-2xl transition-colors ${
                        u.id !== currentUser.id ? 'hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer' : ''
                      }`}
                      title={u.id !== currentUser.id ? `Direct Message ${u.username}` : 'Your profile'}
                    >
                      <div className="relative shrink-0">
                        {renderAvatar(u, 'w-8 h-8 text-xs')}
                        <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111319]" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-zinc-900 dark:text-white text-[13px] truncate">
                            {u.username}
                          </span>
                          {renderUserRank(u.username, u.id)}
                          {u.is_hand_raised && <Hand className="w-3 h-3 text-amber-500 shrink-0" />}
                          {u.id === currentUser.id && (
                            <span className="text-[10.5px] text-zinc-400 dark:text-zinc-500 font-medium shrink-0">
                              you
                            </span>
                          )}
                        </div>
                        {renderUserActivity(u)}
                      </div>

                      {u.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (rel.kind === 'none') {
                              void handleAddFriendAction({
                                id: u.id,
                                username: u.username,
                                avatarColor: u.avatar_color,
                                avatarUrl: u.avatar_url,
                              });
                            } else if (rel.kind === 'incoming') {
                              void acceptFriendRequest(rel.request);
                            } else if (rel.kind === 'outgoing') {
                              void removeFriendRequest(rel.request.id);
                            } else if (rel.kind === 'friend') {
                              handleChannelSelect(getDmChannelId(currentUser.id, u.id));
                            }
                          }}
                          title={
                            rel.kind === 'friend'
                              ? 'Friend — Message'
                              : rel.kind === 'incoming'
                              ? 'Accept friend request'
                              : rel.kind === 'outgoing'
                              ? 'Cancel friend request'
                              : 'Add friend'
                          }
                          className={`opacity-0 group-hover:opacity-100 p-1.5 rounded-lg transition-all shrink-0 cursor-pointer ${
                            rel.kind === 'friend'
                              ? 'opacity-100 text-emerald-500 hover:bg-emerald-500/10'
                              : rel.kind === 'incoming'
                              ? 'opacity-100 text-amber-500 hover:bg-amber-500/10'
                              : rel.kind === 'outgoing'
                              ? 'opacity-100 text-zinc-400 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                              : 'text-zinc-400 hover:text-[var(--brand-blue)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                          }`}
                        >
                          {rel.kind === 'friend' ? (
                            <UserCheck className="w-3.5 h-3.5" />
                          ) : rel.kind === 'incoming' ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : rel.kind === 'outgoing' ? (
                            <Clock className="w-3.5 h-3.5" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Mobile / Tablet Members Drawer Overlay */}
            {isMobileMembersOpen && (
              <div className="fixed inset-0 z-[250] lg:hidden flex justify-end animate-in fade-in duration-200">
                <div 
                  className="fixed inset-0 bg-black/60"
                  onClick={() => setIsMobileMembersOpen(false)}
                />
                <aside className="relative frost-modal w-72 max-w-[85vw] h-full border-l border-black/[0.08] dark:border-white/[0.08] p-4 flex flex-col z-10 shadow-2xl animate-in slide-in-from-right duration-200">
                  <div className="shrink-0 pb-3 flex items-center justify-between border-b border-slate-200/70 dark:border-white/[0.07]">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      Online · {users.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsMobileMembersOpen(false)}
                      className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pt-3 pr-1">
                    {users.map((u: any) => {
                      const rel = getRelationWithUser(u.id);
                      return (
                        <div
                          key={u.id}
                          onClick={() => {
                            if (u.id !== currentUser.id) {
                              handleChannelSelect(getDmChannelId(currentUser.id, u.id));
                              setIsMobileMembersOpen(false);
                            }
                          }}
                          className={`flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors ${
                            u.id !== currentUser.id ? 'cursor-pointer' : ''
                          }`}
                        >
                          <div className="relative shrink-0">
                            {renderAvatar(u, 'w-8 h-8 text-xs')}
                            <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0e1015]" />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900 dark:text-white text-[13px] truncate">
                                {u.username}
                              </span>
                              {renderUserRank(u.username, u.id)}
                              {u.is_hand_raised && <Hand className="w-3 h-3 text-amber-500 shrink-0" />}
                              {u.id === currentUser.id && (
                                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-normal shrink-0">
                                  you
                                </span>
                              )}
                            </div>
                            {renderUserActivity(u)}
                          </div>

                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (rel.kind === 'none') {
                                  void handleAddFriendAction({
                                    id: u.id,
                                    username: u.username,
                                    avatarColor: u.avatar_color,
                                    avatarUrl: u.avatar_url,
                                  });
                                } else if (rel.kind === 'incoming') {
                                  void acceptFriendRequest(rel.request);
                                } else if (rel.kind === 'outgoing') {
                                  void removeFriendRequest(rel.request.id);
                                } else if (rel.kind === 'friend') {
                                  handleChannelSelect(getDmChannelId(currentUser.id, u.id));
                                  setIsMobileMembersOpen(false);
                                }
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[var(--brand-blue)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] shrink-0 cursor-pointer"
                              title={rel.kind === 'friend' ? 'Message' : rel.kind === 'incoming' ? 'Accept' : rel.kind === 'outgoing' ? 'Requested' : 'Add friend'}
                            >
                              {rel.kind === 'friend' ? (
                                <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                              ) : rel.kind === 'incoming' ? (
                                <Check className="w-3.5 h-3.5 text-amber-500" />
                              ) : rel.kind === 'outgoing' ? (
                                <Clock className="w-3.5 h-3.5" />
                              ) : (
                                <UserPlus className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </aside>
              </div>
            )}

          </div>
        )}

        {/* VOICE & CALL ROOM VIEW */}
        {activeChannel === 'video-general' && (
          <div className="flex-1 min-h-0 flex overflow-hidden">
            
            {/* Main Stage Area — Google Meet + Discord Frosted Room */}
            <div className="flex-1 min-h-0 flex flex-col bg-[radial-gradient(ellipse_at_50%_0%,rgba(59,130,246,0.08),transparent_58%)] dark:bg-[radial-gradient(ellipse_at_50%_0%,rgba(16,185,129,0.08),transparent_55%)] relative overflow-hidden transition-colors">
              
              {/* Frosted Top Header */}
              <div className="h-14 px-3 sm:px-6 frost-bar border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between shrink-0 gap-2 transition-colors">
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Mobile Channels button */}
                  <button
                    type="button"
                    onClick={() => setIsMobileChannelsOpen(true)}
                    className="md:hidden p-2 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
                    title="Open Channels"
                  >
                    <Menu className="w-5 h-5" />
                  </button>

                  <div className="w-8 h-8 rounded-full bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                    <Mic className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="font-semibold text-zinc-950 dark:text-white text-sm sm:text-[15px] truncate">General Voice</span>
                    <span className="frost-control hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium text-zinc-600 dark:text-zinc-300 tabular-nums shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <AnimatedShinyText className="font-semibold">Live</AnimatedShinyText>
                      <span className="text-zinc-400">·</span>
                      <NumberTicker value={voiceUsers.length + (isInVideo ? 1 : 0)} />
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    onClick={toggleScreenShare}
                    className={`press px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isScreenSharing
                        ? 'bg-[var(--brand-blue)] text-white shadow-sm'
                        : 'frost-control text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{isScreenSharing ? 'Stop sharing' : 'Share screen'}</span>
                  </button>

                  {/* Mobile / Tablet Members drawer toggle button */}
                  <button
                    type="button"
                    onClick={() => setIsMobileMembersOpen(true)}
                    className="lg:hidden p-2 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer flex items-center gap-1 text-xs font-medium tabular-nums"
                    title="View members"
                  >
                    <Users className="w-4 h-4" />
                    <span className="hidden sm:inline">{voiceUsers.length + (isInVideo ? 1 : 0)}</span>
                  </button>
                </div>
              </div>

              {(micError || cameraError || screenShareError) && (
                <div className="mx-3 sm:mx-6 mt-3 p-3 bg-amber-500/15 border border-amber-500/30 rounded-2xl flex items-start justify-between gap-3 text-xs text-amber-700 dark:text-amber-200 shrink-0">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-1">
                      {micError && <span>Microphone: {micError}</span>}
                      {cameraError && <span>Camera: {cameraError}</span>}
                      {screenShareError && <span>Screen share: {screenShareError}</span>}
                      {micError && (
                        <button type="button" onClick={() => void requestMicrophonePermission()} className="mt-1 w-fit underline font-bold cursor-pointer">
                          Retry microphone access
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setMicError(null); setCameraError(null); setScreenShareError(null); }}
                    aria-label="Dismiss media warning"
                    className="p-1 text-slate-400 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Voice / Video Stage Grid */}
              <div className="flex-1 min-h-0 p-3 sm:p-6 pb-[calc(7.5rem+env(safe-area-inset-bottom))] lg:pb-28 flex flex-col items-center justify-start sm:justify-center overflow-y-auto">
                
                {isInVideo ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center justify-center gap-3 sm:gap-6 w-full max-w-6xl my-auto p-1 sm:p-2">
                    
                    {/* Local Camera Tile & Local Avatar Tile */}
                    {(() => {
                      const isLocalCameraActive = Boolean(
                        isVideoEnabled && 
                        cameraStream && 
                        cameraStream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled)
                      );
                      const isLocalDisplayingVideo = isLocalCameraActive && !localCameraBlack;

                      return (
                        <>
                          {isLocalCameraActive && (
                            <div className={`relative mx-auto rounded-3xl overflow-hidden bg-zinc-900 border transition-[border-color,box-shadow] duration-150 flex flex-col items-center justify-center shadow-xl ${
                              isLocalDisplayingVideo && localIsVertical 
                                ? 'aspect-[9/16] w-full max-w-[260px] sm:max-w-[320px] max-h-[520px]' 
                                : 'aspect-video w-full max-w-[540px]'
                            } ${
                              isUserSpeaking(currentUser.id) ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_28px_rgba(16,185,129,0.28)]' : 'border-white/[0.12]'
                            }`}>
                              <LocalVideoPlayer 
                                stream={cameraStream} 
                                user={currentUser}
                                renderAvatar={renderAvatar}
                                onOrientationChange={setLocalIsVertical}
                                onBlackStateChange={setLocalCameraBlack}
                                isMirrored={true}
                                isSpeaking={isUserSpeaking(currentUser.id)}
                              />

                              {/* Orientation Badge */}
                              {isLocalDisplayingVideo && (
                                <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-white/90 text-[11px] font-medium flex items-center gap-1.5 z-20 pointer-events-none">
                                  {localIsVertical ? (
                                    <>
                                      <Smartphone className="w-3 h-3" />
                                      <span>Portrait</span>
                                    </>
                                  ) : (
                                    <>
                                      <Monitor className="w-3 h-3" />
                                      <span>Landscape</span>
                                    </>
                                  )}
                                </div>
                              )}

                              {/* Hand Raised Indicator */}
                              {currentUser.is_hand_raised && (
                                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-amber-400 text-zinc-950 text-[11px] font-semibold flex items-center gap-1.5 z-20 pointer-events-none shadow-md">
                                  <Hand className="w-3.5 h-3.5" />
                                  <span>Hand raised</span>
                                </div>
                              )}

                              {/* Google Meet-style bottom-left frosted name pill */}
                              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5 flex items-center justify-between gap-2 z-20 pointer-events-none">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-xs font-semibold text-white truncate">
                                  {isUserSpeaking(currentUser.id) && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                  )}
                                  <span className="truncate">{currentUser.username} <span className="text-white/65 font-normal">· You</span></span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isMuted && (
                                    <span className="w-7 h-7 rounded-full bg-rose-500/90 text-white flex items-center justify-center shadow-sm">
                                      <MicOff className="w-3.5 h-3.5" aria-label="Muted" />
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Avatar Tile (shown when camera is off) — Discord/Meet calm frosted stage card */}
                          {!isLocalCameraActive && (
                            <div className={`relative mx-auto rounded-3xl overflow-hidden bg-gradient-to-b from-white to-zinc-100/90 dark:from-[#181b24] dark:to-[#11131a] border transition-[border-color,box-shadow] duration-150 flex flex-col items-center justify-center gap-3.5 aspect-video w-full max-w-[540px] shadow-lg ${
                              isUserSpeaking(currentUser.id) ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_28px_rgba(16,185,129,0.22)]' : 'border-black/[0.07] dark:border-white/[0.09]'
                            }`}>
                              <div className={`transition-shadow duration-150 rounded-full ${isUserSpeaking(currentUser.id) ? 'ring-4 ring-emerald-400/60 ring-offset-4 ring-offset-white dark:ring-offset-[#151821]' : ''}`}>
                                {renderAvatar(currentUser, 'w-20 h-20 sm:w-24 sm:h-24 text-2xl sm:text-3xl shadow-md')}
                              </div>

                              {/* Hand Raised Indicator */}
                              {currentUser.is_hand_raised && (
                                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-amber-400 text-zinc-950 text-[11px] font-semibold flex items-center gap-1.5 z-20 pointer-events-none shadow-md">
                                  <Hand className="w-3.5 h-3.5" />
                                  <span>Hand raised</span>
                                </div>
                              )}
                              {/* Meet-style Name Pill */}
                              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5 flex items-center justify-between gap-2 z-20 pointer-events-none">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-xs font-semibold text-white truncate">
                                  {isUserSpeaking(currentUser.id) && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                  )}
                                  <span className="truncate">{currentUser.username} <span className="text-white/65 font-normal">· You</span></span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="w-7 h-7 rounded-full bg-black/45 backdrop-blur-md text-white/80 flex items-center justify-center">
                                    <VideoOff className="w-3.5 h-3.5" aria-label="Camera off" />
                                  </span>
                                  {isMuted && (
                                    <span className="w-7 h-7 rounded-full bg-rose-500/90 text-white flex items-center justify-center shadow-sm">
                                      <MicOff className="w-3.5 h-3.5" aria-label="Muted" />
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}

                    {/* Local Screen Share Tile */}
                    {isScreenSharing && (
                      <div className="relative mx-auto rounded-3xl overflow-hidden bg-gradient-to-b from-white to-zinc-100/90 dark:from-[#181b24] dark:to-[#11131a] border border-[var(--brand-blue)]/40 ring-2 ring-[var(--brand-blue)]/20 transition-[border-color,box-shadow] duration-200 flex flex-col items-center justify-center shadow-xl aspect-video w-full max-w-[540px]">
                        <div className="flex flex-col items-center justify-center gap-3.5 text-[var(--brand-blue)]">
                          <div className="w-16 h-16 rounded-2xl bg-[var(--brand-blue)]/10 border border-[var(--brand-blue)]/20 flex items-center justify-center shadow-sm">
                            <Monitor className="w-8 h-8" />
                          </div>
                          <div className="text-center px-4">
                            <span className="text-base font-semibold text-zinc-900 dark:text-white block">Sharing your screen</span>
                            <span className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 block">Visible to everyone in the room</span>
                          </div>
                        </div>

                        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5 flex items-center justify-between gap-2 z-20 pointer-events-auto">
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-xs font-semibold text-white">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-blue)] animate-pulse shrink-0" />
                            <Monitor className="w-3.5 h-3.5 text-white/80 shrink-0" />
                            <span>Your screen</span>
                          </div>
                          <button
                            type="button"
                            onClick={toggleScreenShare}
                            className="px-3.5 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs transition-colors shadow-md cursor-pointer"
                          >
                            Stop sharing
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Remote Peers Tiles */}
                    {voiceUsers.map((u: any) => {
                      const isPeerSpeaking = remoteSpeaking[u.id] || u.is_speaking;
                      const camStream = remoteCameraStreams[u.id];
                      const scrStream = remoteScreenStreams[u.id];

                      const hasCamera = Boolean(
                        u.has_video !== false &&
                        camStream &&
                        camStream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted)
                      );
                      const hasScreen = Boolean(
                        u.is_screen_sharing !== false &&
                        scrStream &&
                        scrStream.getVideoTracks().some((t: MediaStreamTrack) => t.readyState === 'live' && t.enabled && !t.muted)
                      );
                      const isPeerCameraVertical = Boolean(peerOrientations[`${u.id}-camera`] || (globalChat as any)?.peerOrientations?.[`${u.id}-camera`]);
                      const isPeerCameraBlack = Boolean(peerCameraBlack[u.id]);
                      const isPeerDisplayingVideo = hasCamera && !isPeerCameraBlack;

                      return (
                        <React.Fragment key={u.id}>
                          {/* Dedicated Remote Camera Tile (only mounted when camera is genuinely live and unmuted) */}
                          {hasCamera && (
                            <div 
                              onDoubleClick={isPeerDisplayingVideo ? () => handleEnterFullscreen(`remote-cam:${u.id}`) : undefined}
                              className={`relative mx-auto rounded-3xl overflow-hidden bg-zinc-900 border transition-[border-color,box-shadow] duration-150 flex flex-col items-center justify-center shadow-xl ${
                              isPeerDisplayingVideo ? 'cursor-pointer' : ''
                            } ${
                              isPeerDisplayingVideo && isPeerCameraVertical 
                                ? 'aspect-[9/16] w-full max-w-[260px] sm:max-w-[320px] max-h-[520px]' 
                                : 'aspect-video w-full max-w-[540px]'
                            } ${
                              isPeerSpeaking ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_28px_rgba(16,185,129,0.28)]' : 'border-white/[0.12]'
                            }`}>
                              <RemoteVideoPlayer 
                                stream={camStream} 
                                username={u.username}
                                avatarColor={u.avatar_color}
                                user={u}
                                renderAvatar={renderAvatar}
                                onOrientationChange={(vert) => setPeerOrientations((prev) => (prev[`${u.id}-camera`] === vert ? prev : { ...prev, [`${u.id}-camera`]: vert }))}
                                onBlackStateChange={(isBlack) => setPeerCameraBlack((prev) => (prev[u.id] === isBlack ? prev : { ...prev, [u.id]: isBlack }))}
                                onToggleFullscreen={isPeerDisplayingVideo ? () => handleEnterFullscreen(`remote-cam:${u.id}`) : undefined}
                                isScreen={false}
                                isSpeaking={isPeerSpeaking}
                              />

                              {/* Orientation Badge (shifted left of fullscreen button) */}
                              {isPeerDisplayingVideo && (
                                <div className="absolute top-3 right-13 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-white/90 text-[11px] font-medium flex items-center gap-1.5 z-20 pointer-events-none">
                                  {isPeerCameraVertical ? (
                                    <>
                                      <Smartphone className="w-3 h-3" />
                                      <span>Portrait</span>
                                    </>
                                  ) : (
                                    <>
                                      <Monitor className="w-3 h-3" />
                                      <span>Landscape</span>
                                    </>
                                  )}
                                </div>
                              )}

                              {/* Hand Raised Indicator */}
                              {u.is_hand_raised && (
                                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-amber-400 text-zinc-950 text-[11px] font-semibold flex items-center gap-1.5 z-20 pointer-events-none shadow-md">
                                  <Hand className="w-3.5 h-3.5" />
                                  <span>Hand raised</span>
                                </div>
                              )}

                              {/* Google Meet-style bottom-left frosted name pill */}
                              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5 flex items-center justify-between gap-2 z-20 pointer-events-none">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-xs font-semibold text-white truncate">
                                  {isPeerSpeaking && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                  )}
                                  <span className="truncate">{u.username}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {!isPeerDisplayingVideo && (
                                    <span className="w-7 h-7 rounded-full bg-black/45 backdrop-blur-md text-white/80 flex items-center justify-center">
                                      <VideoOff className="w-3.5 h-3.5" aria-label="Camera off" />
                                    </span>
                                  )}
                                  {u.is_muted && (
                                    <span className="w-7 h-7 rounded-full bg-rose-500/90 text-white flex items-center justify-center shadow-sm">
                                      <MicOff className="w-3.5 h-3.5" aria-label="Muted" />
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Dedicated Remote Screen Share Tile (when screen share is on) */}
                          {hasScreen && (
                            <div 
                              data-screen-tile 
                              onDoubleClick={() => handleEnterFullscreen(`remote-screen:${u.id}`)}
                              className="relative mx-auto rounded-3xl overflow-hidden bg-zinc-900 border border-[var(--brand-blue)]/45 ring-1 ring-[var(--brand-blue)]/25 transition-[border-color,box-shadow] duration-150 flex flex-col items-center justify-center aspect-video w-full max-w-[540px] shadow-xl cursor-pointer"
                            >
                              <RemoteVideoPlayer 
                                stream={scrStream} 
                                username={`${u.username}'s Screen`}
                                avatarColor={u.avatar_color}
                                onOrientationChange={(vert) => setPeerOrientations((prev) => (prev[`${u.id}-screen`] === vert ? prev : { ...prev, [`${u.id}-screen`]: vert }))}
                                onToggleFullscreen={() => handleEnterFullscreen(`remote-screen:${u.id}`)}
                                isScreen={true}
                              />
                              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5 flex items-center justify-between gap-2 z-20 pointer-events-none">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-xs font-semibold text-white truncate">
                                  <Monitor className="w-3.5 h-3.5 text-white/80 shrink-0" />
                                  <span className="truncate">{u.username}&apos;s screen</span>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Dedicated Remote Avatar Tile (shown when camera is off so peer is ALWAYS clearly marked) */}
                          {!hasCamera && (
                            <div className={`relative mx-auto rounded-3xl overflow-hidden bg-gradient-to-b from-white to-zinc-100/90 dark:from-[#181b24] dark:to-[#11131a] border transition-[border-color,box-shadow] duration-150 flex flex-col items-center justify-center gap-3.5 aspect-video w-full max-w-[540px] shadow-lg ${
                              isPeerSpeaking ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_28px_rgba(16,185,129,0.22)]' : 'border-black/[0.07] dark:border-white/[0.09]'
                            }`}>
                              <div className={`transition-shadow duration-150 rounded-full ${isPeerSpeaking ? 'ring-4 ring-emerald-400/60 ring-offset-4 ring-offset-white dark:ring-offset-[#151821]' : ''}`}>
                                {renderAvatar(u, 'w-20 h-20 sm:w-24 sm:h-24 text-2xl sm:text-3xl shadow-md')}
                              </div>

                              {/* Hand Raised Indicator */}
                              {u.is_hand_raised && (
                                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-amber-400 text-zinc-950 text-[11px] font-semibold flex items-center gap-1.5 z-20 pointer-events-none shadow-md">
                                  <Hand className="w-3.5 h-3.5" />
                                  <span>Hand raised</span>
                                </div>
                              )}
                              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5 flex items-center justify-between gap-2 z-20 pointer-events-none">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-xs font-semibold text-white truncate">
                                  {isPeerSpeaking && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                  )}
                                  <span className="truncate">{u.username}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="w-7 h-7 rounded-full bg-black/45 backdrop-blur-md text-white/80 flex items-center justify-center">
                                    <VideoOff className="w-3.5 h-3.5" aria-label="Camera off" />
                                  </span>
                                  {u.is_muted && (
                                    <span className="w-7 h-7 rounded-full bg-rose-500/90 text-white flex items-center justify-center shadow-sm">
                                      <MicOff className="w-3.5 h-3.5" aria-label="Muted" />
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}

                  </div>
                ) : (
                  /* Connecting State while auto-joining */
                  <div className="frost-modal relative my-auto text-center space-y-4 max-w-sm p-7 sm:p-8 mx-2 rounded-3xl overflow-hidden">
                    <BorderBeam size={140} duration={10} borderWidth={1.2} />
                    <div className="relative w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto ring-8 ring-emerald-500/10">
                      <Mic className="w-7 h-7 animate-pulse" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-white">Joining General Voice</h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">Allow microphone access when prompted so everyone can hear you.</p>
                    </div>
                  </div>
                )}

              </div>

              {/* Floating Bottom In-Call Control Dock — Google Meet + Discord capsule */}
              {isInVideo && (
                <div className="absolute bottom-4 sm:bottom-6 inset-x-0 flex items-center justify-center z-30 px-2 sm:px-3 pointer-events-auto">
                  <motion.div
                    initial={{ opacity: 0, y: 18, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={snappySpring}
                    className="relative frost-modal overflow-hidden flex items-center gap-2 sm:gap-2.5 px-3 py-2 rounded-full max-w-[calc(100vw-1rem)]"
                  >
                    <BorderBeam size={130} duration={12} borderWidth={1.1} />

                    {/* Mic Button */}
                    <button 
                      onClick={toggleMute}
                      className={`press w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        isMuted
                          ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-sm'
                          : 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 hover:opacity-90'
                      }`}
                      title={isMuted ? 'Unmute mic' : 'Mute mic'}
                    >
                      {isMuted ? <MicOff className="w-[18px] h-[18px]" /> : <Mic className="w-[18px] h-[18px]" />}
                    </button>

                    {/* Camera Toggle Button */}
                    <button 
                      onClick={() => toggleCamera()}
                      className={`press w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        isVideoEnabled 
                          ? 'bg-[var(--brand-blue)] text-white shadow-sm' 
                          : 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.1] dark:hover:bg-white/[0.15]'
                      }`}
                      title={isVideoEnabled ? 'Turn off camera' : 'Turn on camera'}
                    >
                      {isVideoEnabled ? <Video className="w-[18px] h-[18px]" /> : <VideoOff className="w-[18px] h-[18px]" />}
                    </button>

                    {/* Screen Share Button */}
                    <button 
                      onClick={toggleScreenShare}
                      className={`press w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        isScreenSharing 
                          ? 'bg-[var(--brand-blue)] text-white shadow-sm' 
                          : 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.1] dark:hover:bg-white/[0.15]'
                      }`}
                      title={isScreenSharing ? 'Stop screen share' : 'Share screen'}
                    >
                      <Monitor className="w-[18px] h-[18px]" />
                    </button>

                    {/* Raise Hand Button */}
                    <button 
                      onClick={toggleHandRaise}
                      className={`press w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        currentUser.is_hand_raised 
                          ? 'bg-amber-400 text-zinc-950 shadow-sm' 
                          : 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.1] dark:hover:bg-white/[0.15]'
                      }`}
                      title={currentUser.is_hand_raised ? 'Lower hand' : 'Raise hand'}
                    >
                      <Hand className="w-[18px] h-[18px]" />
                    </button>

                    <div className="w-px h-6 bg-black/[0.09] dark:bg-white/[0.12] mx-0.5 shrink-0" />

                    {/* Disconnect Pill Button */}
                    <button 
                      onClick={handleStopVoice}
                      className="press h-11 px-4 sm:px-5 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer shrink-0 shadow-sm"
                      title="Leave call"
                    >
                      <PhoneOff className="w-[17px] h-[17px]" />
                      <span className="hidden sm:inline">Leave</span>
                    </button>
                  </motion.div>
                </div>
              )}

            </div>

            {/* Right Sidebar in Voice Channel - Desktop */}
            <aside className="hidden lg:flex w-60 frost-glass border-l border-black/[0.06] dark:border-white/[0.07] p-4 flex-col shrink-0 overflow-hidden">
              
              {/* Voice Users Header */}
              <div className="shrink-0 pb-3 border-b border-black/[0.06] dark:border-white/[0.07]">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>In voice · <NumberTicker value={voiceUsers.length + (isInVideo ? 1 : 0)} /></span>
                </div>
              </div>

              {/* Scrollable Online & Voice Members */}
              <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pt-3 pr-1">
                <div className="space-y-1.5">
                  {isInVideo && (
                    <div className={`p-2 rounded-2xl border flex items-center justify-between gap-2 transition-colors ${
                      isUserSpeaking(currentUser.id)
                        ? 'bg-emerald-500/10 border-emerald-400/50'
                        : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.07]'
                    }`}>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          {renderAvatar(currentUser, 'w-8 h-8 text-xs')}
                        </div>
                        <div className="min-w-0 leading-tight">
                          <div className="flex items-center gap-1">
                            <span className="font-semibold text-zinc-900 dark:text-white text-[13px] truncate">{currentUser.username}</span>
                            <span className="text-[10.5px] text-zinc-400 dark:text-zinc-500">you</span>
                          </div>
                          {renderUserActivity(currentUser)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isVideoEnabled && <VideoOff className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" aria-label="Camera off" />}
                        {isMuted ? (
                          <MicOff className="w-3.5 h-3.5 text-rose-500" aria-label="Muted" />
                        ) : (
                          <Mic className={`w-3.5 h-3.5 ${isUserSpeaking(currentUser.id) ? 'text-emerald-500' : 'text-zinc-400 dark:text-zinc-500'}`} />
                        )}
                      </div>
                    </div>
                  )}

                  {voiceUsers.map((u: any) => {
                    const speaking = Boolean(remoteSpeaking[u.id] || u.is_speaking);
                    return (
                      <div key={u.id} className={`p-2 rounded-2xl border flex items-center justify-between gap-2 transition-colors ${
                        speaking
                          ? 'bg-emerald-500/10 border-emerald-400/50'
                          : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.07]'
                      }`}>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            {renderAvatar(u, 'w-8 h-8 text-xs')}
                          </div>
                          <div className="min-w-0 leading-tight">
                            <span className="font-semibold text-zinc-900 dark:text-white text-[13px] truncate block">{u.username}</span>
                            {renderUserActivity(u)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {u.has_video === false && <VideoOff className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" aria-label="Camera off" />}
                          {u.is_muted ? (
                            <MicOff className="w-3.5 h-3.5 text-rose-500" aria-label="Muted" />
                          ) : (
                            <Mic className={`w-3.5 h-3.5 ${speaking ? 'text-emerald-500' : 'text-zinc-400 dark:text-zinc-500'}`} />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Other Online Members */}
                <div className="space-y-1.5 pt-3 border-t border-slate-200/70 dark:border-white/[0.07]">
                  <div className="text-xs font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                    Online · {Math.max(0, users.length - (voiceUsers.length + (isInVideo ? 1 : 0)))}
                  </div>
                  {users.filter((u: any) => u.id !== currentUser.id && !voiceUsers.some((vu: any) => vu.id === u.id)).map((u: any) => (
                    <div key={u.id} className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-slate-200/50 dark:hover:bg-white/[0.05] transition-colors group">
                      <div className="relative shrink-0">
                        {renderAvatar(u, 'w-7 h-7 text-[10px]')}
                        <div className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-slate-50 dark:ring-[#0e1015]" />
                      </div>
                      <div className="min-w-0 flex-1 leading-tight">
                        <span className="font-medium text-slate-700 dark:text-slate-200 text-xs truncate block">{u.username}</span>
                        {renderUserActivity(u)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </aside>

            {/* Mobile / Tablet Members Drawer Overlay for Voice Channel */}
            {isMobileMembersOpen && (
              <div className="fixed inset-0 z-[250] lg:hidden flex justify-end animate-in fade-in duration-200">
                <div 
                  className="fixed inset-0 bg-black/65"
                  onClick={() => setIsMobileMembersOpen(false)}
                />
                <aside className="relative w-72 max-w-[85vw] h-full bg-white dark:bg-[#0e1015] border-l border-slate-200/80 dark:border-white/[0.08] p-4 flex flex-col z-10 shadow-2xl animate-in slide-in-from-right duration-200">
                  <div className="shrink-0 pb-3 flex items-center justify-between border-b border-slate-200/70 dark:border-white/[0.07]">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                      <Mic className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                      <span>In voice · {voiceUsers.length + (isInVideo ? 1 : 0)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsMobileMembersOpen(false)}
                      className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pt-3 pr-1">
                    <div className="space-y-1.5">
                      {isInVideo && (
                        <div className="p-2 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              {renderAvatar(currentUser, 'w-8 h-8 text-xs')}
                              <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0e1015]" />
                            </div>
                            <div className="min-w-0 leading-tight">
                              <div className="flex items-center gap-1">
                                <span className="font-semibold text-slate-900 dark:text-white text-[13px] truncate">{currentUser.username}</span>
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">you</span>
                              </div>
                              {renderUserActivity(currentUser)}
                            </div>
                          </div>
                          <Mic className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />
                        </div>
                      )}

                      {voiceUsers.map((u: any) => (
                        <div key={u.id} className="p-2 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              {renderAvatar(u, 'w-8 h-8 text-xs')}
                              <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0e1015]" />
                            </div>
                            <div className="min-w-0 leading-tight">
                              <span className="font-semibold text-slate-900 dark:text-white text-[13px] truncate block">{u.username}</span>
                              {renderUserActivity(u)}
                            </div>
                          </div>
                          <Mic className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1.5 pt-3 border-t border-slate-200/70 dark:border-white/[0.07]">
                      <div className="text-xs font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                        Online · {Math.max(0, users.length - (voiceUsers.length + (isInVideo ? 1 : 0)))}
                      </div>
                      {users.filter((u: any) => u.id !== currentUser.id && !voiceUsers.some((vu: any) => vu.id === u.id)).map((u: any) => (
                        <div key={u.id} className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors group">
                          <div className="relative shrink-0">
                            {renderAvatar(u, 'w-7 h-7 text-[10px]')}
                            <div className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0e1015]" />
                          </div>
                          <div className="min-w-0 flex-1 leading-tight">
                            <span className="font-medium text-slate-700 dark:text-slate-200 text-xs truncate block">{u.username}</span>
                            {renderUserActivity(u)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </aside>
              </div>
            )}

          </div>
        )}

        {/* FRIENDS & DIRECT MESSAGES HUB */}
        {activeChannel === 'friends' && (
          <div className="flex-1 min-h-0 flex flex-col bg-white/55 dark:bg-[#09090b]/55 overflow-hidden">
            <header className="h-14 px-4 sm:px-6 frost-bar border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between shrink-0 gap-3 overflow-x-auto scrollbar-none">
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsMobileChannelsOpen(true)}
                  className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-full text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                  title="Open Channels"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="w-7 h-7 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] flex items-center justify-center text-zinc-600 dark:text-zinc-300 shrink-0">
                  <Users className="w-3.5 h-3.5" />
                </div>
                <span className="font-semibold text-zinc-950 dark:text-white text-sm sm:text-[15px]">
                  Friends
                </span>
              </div>

              <GooeyTabs
                activeIndex={(['online', 'all', 'pending', 'add'] as const).indexOf(friendsTab)}
                onActiveIndexChange={(idx) => {
                  const next = (['online', 'all', 'pending', 'add'] as const)[idx];
                  if (next) {
                    setFriendsTab(next);
                  }
                }}
                className="overflow-x-auto pb-1"
              >
                <GooeyTabs.List aria-label="Friends tabs">
                  <GooeyTabs.Tab
                    color="bg-emerald-600"
                    badge={resolvedFriends.filter((f) => f.isOnline).length}
                  >
                    <GooeyTabs.Icon>
                      <UserCheck />
                    </GooeyTabs.Icon>
                    <GooeyTabs.Label>Online</GooeyTabs.Label>
                  </GooeyTabs.Tab>
                  <GooeyTabs.Tab color="bg-blue-600" badge={resolvedFriends.length}>
                    <GooeyTabs.Icon>
                      <Users />
                    </GooeyTabs.Icon>
                    <GooeyTabs.Label>All</GooeyTabs.Label>
                  </GooeyTabs.Tab>
                  <GooeyTabs.Tab
                    color="bg-amber-600"
                    badge={incomingRequests.length + outgoingRequests.length}
                  >
                    <GooeyTabs.Icon>
                      <Clock />
                    </GooeyTabs.Icon>
                    <GooeyTabs.Label>Pending</GooeyTabs.Label>
                  </GooeyTabs.Tab>
                  <GooeyTabs.Tab color="bg-pink-600">
                    <GooeyTabs.Icon>
                      <UserPlus />
                    </GooeyTabs.Icon>
                    <GooeyTabs.Label>Add Friend</GooeyTabs.Label>
                  </GooeyTabs.Tab>
                </GooeyTabs.List>
              </GooeyTabs>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-6">
              <div className="max-w-3xl mx-auto space-y-4">
                {friendActionFeedback && (
                  <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                    {friendActionFeedback}
                  </div>
                )}

                {/* Search Input */}
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={friendSearchQuery}
                    onChange={(e) => setFriendSearchQuery(e.target.value)}
                    placeholder={
                      friendsTab === 'add'
                        ? 'Search players by username to add...'
                        : 'Filter friends...'
                    }
                    className="w-full frost-control rounded-2xl pl-10 pr-4 py-2.5 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-[var(--brand-blue)]/60"
                  />
                </div>

                {/* ONLINE / ALL FRIENDS TAB */}
                {(friendsTab === 'online' || friendsTab === 'all') && (() => {
                  const q = friendSearchQuery.trim().toLowerCase();
                  const list = resolvedFriends.filter((f) => {
                    if (friendsTab === 'online' && !f.isOnline) return false;
                    if (q && !f.username.toLowerCase().includes(q)) return false;
                    return true;
                  });

                  if (list.length === 0) {
                    return (
                      <div className="frost-card rounded-3xl p-8 text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center mx-auto text-zinc-400">
                          <Users className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                            {friendsTab === 'online' ? 'No friends online right now' : 'No friends added yet'}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Find players under Add Friend or click anyone in the online list.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFriendsTab('add')}
                          className="press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand-blue)] text-white text-xs font-semibold cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Add Friend</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2">
                      {list.map((friend) => (
                        <div
                          key={friend.id}
                          className="frost-card rounded-2xl p-3 sm:px-4 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative shrink-0">
                              {renderAvatar(friend, 'w-10 h-10 text-xs')}
                              <div
                                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-[#111319] ${
                                  friend.isOnline ? 'bg-emerald-500' : 'bg-zinc-400'
                                }`}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                                {friend.username}
                              </div>
                              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                {friend.liveUser ? renderUserActivity(friend.liveUser) : 'Offline'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleChannelSelect(getDmChannelId(currentUser.id, friend.id))}
                              className="press px-3.5 py-2 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Message</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeFriendship(currentUser.id, friend.id)}
                              title="Remove friend"
                              className="p-2 rounded-full frost-control text-zinc-500 hover:text-rose-500 transition-colors cursor-pointer"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {/* PENDING REQUESTS TAB */}
                {friendsTab === 'pending' && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 px-1">
                        Incoming · {incomingRequests.length}
                      </div>
                      {incomingRequests.length === 0 ? (
                        <div className="frost-card rounded-2xl p-5 text-xs text-zinc-500 dark:text-zinc-400">
                          No incoming friend requests.
                        </div>
                      ) : (
                        incomingRequests.map((req) => (
                          <div
                            key={req.id}
                            className="frost-card rounded-2xl p-3 sm:px-4 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {renderAvatar(
                                {
                                  username: req.fromName,
                                  avatar_color: req.fromAvatarColor,
                                  avatar_url: req.fromAvatarUrl,
                                },
                                'w-10 h-10 text-xs'
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                                  {req.fromName}
                                </div>
                                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                  Incoming friend request
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void acceptFriendRequest(req)}
                                className="press px-3.5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Accept</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void removeFriendRequest(req.id)}
                                className="press p-2 rounded-full frost-control text-zinc-500 hover:text-rose-500 cursor-pointer"
                                title="Decline"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 px-1">
                        Sent · {outgoingRequests.length}
                      </div>
                      {outgoingRequests.length === 0 ? (
                        <div className="frost-card rounded-2xl p-5 text-xs text-zinc-500 dark:text-zinc-400">
                          No outgoing friend requests.
                        </div>
                      ) : (
                        outgoingRequests.map((req) => (
                          <div
                            key={req.id}
                            className="frost-card rounded-2xl p-3 sm:px-4 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {renderAvatar(
                                {
                                  username: req.toName,
                                  avatar_color: req.toAvatarColor,
                                  avatar_url: req.toAvatarUrl,
                                },
                                'w-10 h-10 text-xs'
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                                  {req.toName}
                                </div>
                                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                  Waiting for response
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void removeFriendRequest(req.id)}
                              className="press px-3 py-1.5 rounded-full frost-control text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-rose-500 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* ADD FRIEND / USER DISCOVERY TAB */}
                {friendsTab === 'add' && (
                  <div className="space-y-2">
                    {isSearchingFriends ? (
                      <div className="frost-card rounded-2xl p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                        Searching players...
                      </div>
                    ) : discoverUsers.length === 0 ? (
                      <div className="frost-card rounded-2xl p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                        No matching players found.
                      </div>
                    ) : (
                      discoverUsers.map((player) => {
                        const rel = getRelationWithUser(player.id);
                        const isOnline = users.some((u: any) => u.id === player.id);
                        return (
                          <div
                            key={player.id}
                            className="frost-card rounded-2xl p-3 sm:px-4 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative shrink-0">
                                {renderAvatar(
                                  {
                                    username: player.username,
                                    avatar_color: player.avatarColor,
                                    avatar_url: player.avatarUrl,
                                  },
                                  'w-10 h-10 text-xs'
                                )}
                                <div
                                  className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-[#111319] ${
                                    isOnline ? 'bg-emerald-500' : 'bg-zinc-400'
                                  }`}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                                  {player.username}
                                </div>
                                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                  {isOnline ? 'Online now' : 'Frosted member'}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {rel.kind === 'friend' && (
                                <button
                                  type="button"
                                  onClick={() => handleChannelSelect(getDmChannelId(currentUser.id, player.id))}
                                  className="press px-3.5 py-2 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>Message</span>
                                </button>
                              )}
                              {rel.kind === 'incoming' && (
                                <button
                                  type="button"
                                  onClick={() => void acceptFriendRequest(rel.request)}
                                  className="press px-3.5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Accept</span>
                                </button>
                              )}
                              {rel.kind === 'outgoing' && (
                                <button
                                  type="button"
                                  onClick={() => void removeFriendRequest(rel.request.id)}
                                  className="px-3.5 py-2 rounded-full frost-control text-xs font-medium text-zinc-500 dark:text-zinc-400 cursor-pointer"
                                >
                                  Requested
                                </button>
                              )}
                              {rel.kind === 'none' && (
                                <FoldSend
                                  onSend={() => handleAddFriendAction(player).then(() => undefined)}
                                  label="Add friend"
                                  pendingLabel="Sending"
                                  successLabel="Sent"
                                  retryLabel="Retry"
                                  background="var(--brand-blue)"
                                  color="#ffffff"
                                  width={122}
                                  height={36}
                                  radius={18}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

      </main>

      {/* MOBILE CHANNELS DRAWER OVERLAY */}
      <AnimatePresence>
        {isMobileChannelsOpen && (
          <div className="fixed inset-0 z-[250] md:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-0 bg-black/65"
              onClick={() => setIsMobileChannelsOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="frost-modal relative w-72 max-w-[85vw] h-full border-r border-black/[0.08] dark:border-white/[0.08] p-5 flex flex-col z-10 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between pb-4 border-b border-slate-200/70 dark:border-white/[0.07] shrink-0">
                <FrostHubLogo variant="community" size="md" />
                <button
                  type="button"
                  onClick={() => setIsMobileChannelsOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-5 space-y-5 flex-1 min-h-0 overflow-y-auto pr-1">
                {/* Friends Button */}
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => handleChannelSelect('friends')}
                    className={`press w-full px-3 py-2.5 rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                      activeChannel === 'friends'
                        ? 'bg-slate-900/[0.08] dark:bg-white/[0.1] text-slate-950 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Users className={`w-4 h-4 ${activeChannel === 'friends' ? 'text-[var(--brand-blue)]' : 'opacity-60'}`} />
                      <span className="text-sm">Friends</span>
                    </div>
                    {incomingRequests.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                        {incomingRequests.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Text Channels Section */}
                <div className="space-y-1">
                  <div className="px-3 text-xs font-medium text-slate-400 dark:text-slate-500">
                    Text
                  </div>
                  
                  <button
                    type="button"
                    onClick={() => handleChannelSelect('text-general')}
                    className={`press w-full px-3 py-2.5 rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                      activeChannel === 'text-general'
                        ? 'bg-slate-900/[0.08] dark:bg-white/[0.1] text-slate-950 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Hash className={`w-4 h-4 ${activeChannel === 'text-general' ? 'text-[var(--brand-blue)]' : 'opacity-60'}`} />
                      <span className="text-sm">general</span>
                    </div>
                  </button>
                </div>

                {/* Voice Channels Section */}
                <div className="space-y-1">
                  <div className="px-3 text-xs font-medium text-slate-400 dark:text-slate-500">
                    Voice
                  </div>
                  <button
                    type="button"
                    onClick={() => handleChannelSelect('video-general')}
                    className={`press w-full px-3 py-2.5 rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                      activeChannel === 'video-general'
                        ? 'bg-slate-900/[0.08] dark:bg-white/[0.1] text-slate-950 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Mic className={`w-4 h-4 ${activeChannel === 'video-general' ? 'text-[var(--brand-blue)]' : 'opacity-60'}`} />
                      <span className="text-sm">General Voice</span>
                    </div>
                  </button>
                </div>

                {/* Direct Messages */}
                <div className="space-y-1">
                  <div className="px-3 text-xs font-medium text-slate-400 dark:text-slate-500">
                    Direct Messages
                  </div>
                  {dmConversations.map((conv) => (
                    <button
                      key={conv.channelId}
                      type="button"
                      onClick={() => handleChannelSelect(conv.channelId)}
                      className={`press w-full px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activeChannel === conv.channelId
                          ? 'bg-slate-900/[0.08] dark:bg-white/[0.1] text-slate-950 dark:text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="relative shrink-0">
                        {renderAvatar({ username: conv.username, avatar_color: conv.avatar_color, avatar_url: conv.avatar_url }, 'w-7 h-7 text-[10px]')}
                        <div className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-white dark:ring-[#111319] ${conv.isOnline ? 'bg-emerald-500' : 'bg-zinc-400'}`} />
                      </div>
                      <span className="text-sm truncate">{conv.username}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile User Footer */}
              <div className="mt-auto pt-3 border-t border-slate-200/70 dark:border-white/[0.07] shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileChannelsOpen(false);
                      setIsProfileModalOpen(true);
                    }}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                  >
                    {renderAvatar(currentUser, 'w-9 h-9 text-xs')}
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white text-[13px] truncate">{currentUser.username}</div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                        Edit profile
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className={`p-2 rounded-xl shrink-0 cursor-pointer ${isMuted ? 'bg-red-500/10 text-red-500' : 'bg-slate-100 dark:bg-white/[0.06] text-slate-500'}`}
                  >
                    {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* PROFILE EDIT MODAL */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/75 p-4 animate-in fade-in duration-150">
          <div className="frost-modal p-5 sm:p-6 rounded-3xl w-full max-w-lg max-h-[90dvh] overflow-y-auto custom-scrollbar space-y-5">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200/70 dark:border-white/[0.07]">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Profile settings
              </h3>
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Avatar Preview & Upload */}
            <div className="flex flex-col items-center gap-3">
              <input
                type="file"
                ref={profileAvatarInputRef}
                onChange={handleProfileAvatarFileSelect}
                accept="image/*"
                className="hidden"
              />
              <div 
                onClick={() => !isAvatarProcessing && profileAvatarInputRef.current?.click()}
                className="relative cursor-pointer group"
                title="Click to upload custom avatar image"
              >
                {renderAvatar({ username: editName || 'P', avatar_color: editColor, avatar_url: editAvatarUrl }, 'w-20 h-20 text-xl')}
                <div className="absolute inset-0 rounded-2xl bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-medium transition-opacity">
                  {isAvatarProcessing ? 'Optimizing...' : (editAvatarUrl ? 'Change' : 'Upload')}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={isAvatarProcessing}
                  onClick={() => profileAvatarInputRef.current?.click()}
                  className="text-xs font-semibold text-[var(--brand-blue)] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {isAvatarProcessing ? 'Processing image...' : (editAvatarUrl ? 'Change avatar' : 'Upload avatar')}
                </button>
                {editAvatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditAvatarUrl('');
                      setAvatarUploadError(null);
                    }}
                    className="text-xs font-semibold text-rose-500 hover:text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              {avatarUploadError && (
                <p className="text-xs text-rose-500 font-medium text-center max-w-xs">{avatarUploadError}</p>
              )}
            </div>

            {/* Display Name Input */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Display name
              </label>
              <input
                type="text"
                maxLength={32}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isAvatarProcessing) saveProfile();
                }}
                placeholder="Enter username..."
                className="w-full bg-slate-50 dark:bg-white/[0.04] border border-slate-200/90 dark:border-white/[0.1] text-base md:text-sm text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-[var(--brand-blue)]/70 transition-colors font-medium"
              />
            </div>

            {/* Avatar Color Picker */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Avatar color
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {['var(--vibrant-cyan)', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444'].map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setEditColor(color)}
                    className={`w-8 h-8 rounded-full border-2 transition-[transform,opacity,border-color] duration-150 cursor-pointer ${
                      editColor === color ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {/* App Typography & Custom Font Settings */}
            <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.07]">
              <FontSettingsSection />
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200/70 dark:border-white/[0.07]">
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveProfile}
                className="px-5 py-2 rounded-xl bg-[var(--brand-blue)] hover:opacity-90 text-white text-xs font-semibold transition-opacity cursor-pointer"
              >
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Stage (Camera / Myself / Peer / Screen Share) Portal */}
      {activeFullscreenMedia && (
        <FullscreenStageOverlay
          media={activeFullscreenMedia}
          renderAvatar={renderAvatar}
          onClose={() => setFullscreenKey(null)}
          toggleMute={() => {
            const hasLiveMic = globalChat.localAudioStream?.getAudioTracks().some((track: MediaStreamTrack) => track.readyState === 'live');
            if (!hasLiveMic) void globalChat.requestMicrophonePermission();
            else globalChat.setIsMuted(!globalChat.isMuted);
          }}
          toggleCamera={() => void globalChat.toggleCamera()}
          isMuted={isMuted}
          isVideoEnabled={isVideoEnabled}
          toggleHandRaise={toggleHandRaise}
          isHandRaised={Boolean(currentUser.is_hand_raised)}
        />
      )}

      {/* Unified File Picker Modal (Frosted File Explorer + Real Device Explorer) */}
      <FilePickerModal
        isOpen={isChatFilePickerOpen}
        onClose={() => setIsChatFilePickerOpen(false)}
        onSelectFiles={(files) => {
          if (files[0]) {
            processSelectedFile(files[0]);
          }
        }}
        multiple={false}
        title="Attach File to Chat"
        subtitle="Pick a file from Frosted File Explorer or upload from your device"
      />

      <WindowsContextMenu menu={chatCtxMenu} onClose={() => setChatCtxMenu(null)} />
    </div>
  );
});
