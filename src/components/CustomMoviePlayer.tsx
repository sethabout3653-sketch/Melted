import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Volume1,
  Maximize,
  Minimize,
  Subtitles,
  Settings,
  X,
  SkipForward,
  SkipBack,
  Check,
  AlertCircle,
  Loader2,
  Sliders,
  Tv,
  Server,
  Search,
} from 'lucide-react';
import { TMDBMedia, TMDBEpisode, tmdbService, IMAGE_BASE_URL } from '../services/tmdbService';
import { watchHistoryService } from '../services/watchHistoryService';

export interface MovieCaption {
  id: string;
  url: string;
  label: string;
  lang: string;
  source?: string;
  release?: string;
}

export interface ResolvedMovieStream {
  url: string;
  type: 'hls' | 'file';
  provider: string;
  providerName: string;
  quality?: string;
  headers?: Record<string, string | null>;
  captions?: MovieCaption[];
}

interface CustomMoviePlayerProps {
  media: TMDBMedia;
  isTV: boolean;
  season?: number;
  episode?: number;
  totalSeasons?: number;
  episodeCount?: number;
  seasons?: TMDBMedia['seasons'];
  onClose: () => void;
  onNextEpisode?: () => void;
  onPrevEpisode?: () => void;
  onSelectSeasonEpisode?: (season: number, episode: number) => void;
}

interface ParsedCue {
  start: number;
  end: number;
  text: string;
}

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function parseVttCues(vttText: string): ParsedCue[] {
  const clean = vttText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const blocks = clean.split(/\n{2,}/);
  const cues: ParsedCue[] = [];
  const timeRegex = /^(\d{1,2}:)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{1,2}:)?(\d{2}):(\d{2})[.,](\d{3})/;

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim());
    let timeIndex = 0;
    while (timeIndex < lines.length && /^\d+$/.test(lines[timeIndex])) timeIndex++;
    if (timeIndex >= lines.length) continue;

    const m = lines[timeIndex].match(timeRegex);
    if (!m) continue;

    const parsePart = (hrs: string | undefined, mins: string, secs: string, ms: string) => {
      const h = hrs ? parseInt(hrs.replace(':', ''), 10) : 0;
      const min = parseInt(mins, 10);
      const s = parseInt(secs, 10);
      const milli = parseInt(ms, 10);
      return h * 3600 + min * 60 + s + milli / 1000;
    };

    const start = parsePart(m[1], m[2], m[3], m[4]);
    const end = parsePart(m[5], m[6], m[7], m[8]);
    const text = lines
      .slice(timeIndex + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();

    if (text) {
      cues.push({ start, end, text });
    }
  }
  return cues;
}

export const CustomMoviePlayer: React.FC<CustomMoviePlayerProps> = ({
  media,
  isTV,
  season = 1,
  episode = 1,
  totalSeasons = 1,
  episodeCount = 1,
  seasons,
  onClose,
  onNextEpisode,
  onPrevEpisode,
  onSelectSeasonEpisode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const activePlaybackUrlRef = useRef<string | null>(null);
  const activeEpisodeKey = `${media.id}:${isTV ? `s${season}e${episode}` : 'movie'}`;
  const playingEpisodeKeyRef = useRef<string>('');

  const stopCurrentPlayback = useCallback(() => {
    if (hlsRef.current) {
      try {
        hlsRef.current.stopLoad();
        hlsRef.current.detachMedia();
        hlsRef.current.destroy();
      } catch {}
      hlsRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {}
    }
    activePlaybackUrlRef.current = null;
    playingEpisodeKeyRef.current = '';
  }, []);

  // Guarantee that when player unmounts, all video/audio playback stops immediately
  useEffect(() => {
    return () => {
      stopCurrentPlayback();
    };
  }, [stopCurrentPlayback]);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedTime, setBufferedTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const controlsTimeoutRef = useRef<number | null>(null);

  // Stream status & automatic failover
  const [status, setStatus] = useState<'loading' | 'playing' | 'error'>('loading');
  const [statusMessage, setStatusMessage] = useState('Connecting to P-Stream servers...');
  const [connectionPhase, setConnectionPhase] = useState<'pstream' | 'fallback' | 'player'>('pstream');
  const [serverAttempts, setServerAttempts] = useState<
    Array<{
      id: string;
      name: string;
      phase: 'pstream' | 'fallback';
      state: 'connecting' | 'checking' | 'connected' | 'unavailable';
    }>
  >([]);
  const [switchingServerLabel, setSwitchingServerLabel] = useState<string | null>(null);
  const currentMediaKey = `${media.id}:${isTV ? `${season}:${episode}` : 'movie'}`;
  const [scanState, setScanState] = useState<{ key: string; mode: 'auto' | 'fallback' }>({
    key: currentMediaKey,
    mode: 'auto',
  });
  const scanMode = scanState.key === currentMediaKey ? scanState.mode : 'auto';
  const setScanMode = (nextMode: 'auto' | 'fallback') =>
    setScanState({ key: currentMediaKey, mode: nextMode });
  const [searchElapsedSec, setSearchElapsedSec] = useState(0);
  const [streams, setStreams] = useState<ResolvedMovieStream[]>([]);
  const [currentStreamIndex, setCurrentStreamIndex] = useState(0);
  const [retryCount, setRetryCount] = useState(0);

  // Quality levels
  const [hlsLevels, setHlsLevels] = useState<Array<{ id: number; height: number; bitrate: number }>>([]);
  const [detectedHeight, setDetectedHeight] = useState<number | null>(null);
  const [selectedQuality, setSelectedQuality] = useState<number | 'auto'>('auto');
  const [isSwitchingQuality, setIsSwitchingQuality] = useState(false);
  const qualitySwitchTimerRef = useRef<number | null>(null);

  // Captions & Subtitles
  const [captionsList, setCaptionsList] = useState<MovieCaption[]>([]);
  const [selectedCaptionId, setSelectedCaptionId] = useState<string>('off');
  const [captionCues, setCaptionCues] = useState<ParsedCue[]>([]);
  const [activeCueText, setActiveCueText] = useState<string | null>(null);
  const [captionFontSize, setCaptionFontSize] = useState<'small' | 'medium' | 'large'>('medium');
  const preferredSubtitleLangRef = useRef<string | null>(null);

  // Menus & Dialogs
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showCaptionsMenu, setShowCaptionsMenu] = useState(false);
  const [showServersMenu, setShowServersMenu] = useState(false);
  const [serverSearchQuery, setServerSearchQuery] = useState('');
  const [serverCategoryFilter, setServerCategoryFilter] = useState('all');

  // Volume scrubbing & tooltip
  const [isDraggingVolume, setIsDraggingVolume] = useState(false);
  const [isHoveringVolume, setIsHoveringVolume] = useState(false);
  const prevVolumeRef = useRef(1);
  const volumeTrackRef = useRef<HTMLDivElement>(null);

  // Scrubbing & Hover preview (YouTube-style frame thumbnail)
  const [isScrubbing, setIsScrubbing] = useState(false);
  const isScrubbingRef = useRef(false);
  const [hoverPosition, setHoverPosition] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<number>(0);
  const [hasPreviewFrame, setHasPreviewFrame] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewHlsRef = useRef<Hls | null>(null);
  const previewTargetTimeRef = useRef<number | null>(null);
  const previewSeekingRef = useRef(false);

  // Continue Watching & playback resilience
  const [resumeToast, setResumeToast] = useState<{ time: number } | null>(null);
  const initialResumeHandled = useRef(false);
  const resumeTargetRef = useRef<number | null>(null);
  const pendingSeekTimeRef = useRef<number | null>(null);
  const prevEpisodeKeyRef = useRef<string>(activeEpisodeKey);
  const latestSnapshotRef = useRef<{
    episodeKey: string;
    currentTime: number;
    duration: number;
    season: number;
    episode: number;
  } | null>(null);
  const hasStartedPlayingRef = useRef(false);
  const lastSavedTime = useRef(0);

  const [fetchedSeasons, setFetchedSeasons] = useState<NonNullable<TMDBMedia['seasons']>>([]);
  const [activeSeasonEpisodes, setActiveSeasonEpisodes] = useState<TMDBEpisode[]>([]);
  const [seasonEpisodes, setSeasonEpisodes] = useState<TMDBEpisode[]>([]);
  const [modalSeason, setModalSeason] = useState<number>(season);
  const [loadingSeasonEpisodes, setLoadingSeasonEpisodes] = useState(false);
  const [showEpisodesModal, setShowEpisodesModal] = useState(false);

  useEffect(() => {
    setModalSeason(season);
  }, [season]);

  useEffect(() => {
    if (!isTV) return;
    if (seasons && seasons.length > 0) {
      setFetchedSeasons(seasons.filter((s) => s.season_number > 0).sort((a, b) => a.season_number - b.season_number));
      return;
    }
    let cancelled = false;
    tmdbService.getTVDetails(media.id)
      .then((details) => {
        if (!cancelled && details?.seasons) {
          setFetchedSeasons(
            details.seasons.filter((s) => s.season_number > 0).sort((a, b) => a.season_number - b.season_number)
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [media.id, isTV, seasons]);

  useEffect(() => {
    if (!isTV) return;
    let cancelled = false;
    tmdbService.getTVSeason(media.id, season)
      .then((res) => {
        if (!cancelled) setActiveSeasonEpisodes(res?.episodes || []);
      })
      .catch(() => {
        if (!cancelled) setActiveSeasonEpisodes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [media.id, isTV, season]);

  useEffect(() => {
    if (!isTV) return;
    let cancelled = false;
    setLoadingSeasonEpisodes(true);
    tmdbService.getTVSeason(media.id, modalSeason)
      .then((res) => {
        if (!cancelled) {
          setSeasonEpisodes(res?.episodes || []);
        }
      })
      .catch(() => {
        if (!cancelled) setSeasonEpisodes([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSeasonEpisodes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [media.id, isTV, modalSeason]);

  const resolvedSeasons = (fetchedSeasons.length > 0
    ? fetchedSeasons
    : Array.from({ length: Math.max(1, totalSeasons) }, (_, i) => ({
        id: i + 1,
        name: `Season ${i + 1}`,
        season_number: i + 1,
        episode_count: i + 1 === season ? episodeCount : 1,
        poster_path: null,
      }))
  );
  const resolvedTotalSeasons =
    resolvedSeasons.length > 0 ? resolvedSeasons[resolvedSeasons.length - 1].season_number : Math.max(1, totalSeasons);
  const currentSeasonMeta = resolvedSeasons.find((s) => s.season_number === season);
  const resolvedEpisodeCount = Math.max(
    activeSeasonEpisodes.length,
    currentSeasonMeta?.episode_count || 0,
    episodeCount || 1,
    episode
  );

  const title = media.title || media.name || 'Untitled';
  const currentStream = streams[currentStreamIndex];

  // ---------- Control visibility timer ----------
  const triggerActivity = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) {
      window.clearTimeout(controlsTimeoutRef.current);
    }
    if (isPlaying && !isDraggingVolume && !isScrubbing) {
      controlsTimeoutRef.current = window.setTimeout(() => {
        setShowControls(false);
        setShowSettingsMenu(false);
        setShowCaptionsMenu(false);
        setShowServersMenu(false);
      }, 2800);
    }
  }, [isPlaying, isDraggingVolume, isScrubbing]);

  useEffect(() => {
    triggerActivity();
    return () => {
      if (controlsTimeoutRef.current) window.clearTimeout(controlsTimeoutRef.current);
    };
  }, [triggerActivity]);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) triggerActivity();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [triggerActivity]);

  // ---------- Keyboard shortcuts ----------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      triggerActivity();

      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          break;
        case 'arrowleft':
        case 'j':
          e.preventDefault();
          skip(-10);
          break;
        case 'arrowright':
        case 'l':
          e.preventDefault();
          skip(10);
          break;
        case 'arrowup':
          e.preventDefault();
          changeVolume(0.1);
          break;
        case 'arrowdown':
          e.preventDefault();
          changeVolume(-0.1);
          break;
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'c':
          e.preventDefault();
          toggleCaptionsQuick();
          break;
        case 'escape':
          if (showSettingsMenu || showCaptionsMenu || showServersMenu) {
            setShowSettingsMenu(false);
            setShowCaptionsMenu(false);
            setShowServersMenu(false);
          } else if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
          } else {
            onClose();
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---------- Load Subtitles from Engine (Per Episode & Synchronized) ----------
  useEffect(() => {
    let cancelled = false;
    // Reset previous episode subtitle cues and list immediately
    setCaptionCues([]);
    setActiveCueText(null);
    setCaptionsList([]);

    const subUrl = isTV
      ? `/api/movie-server/subtitles/tv/${media.id}/${season}/${episode}`
      : `/api/movie-server/subtitles/movie/${media.id}`;

    fetch(subUrl)
      .then((r) => (r.ok ? r.json() : { captions: [] }))
      .then((data: { captions?: MovieCaption[] }) => {
        if (cancelled) return;
        const apiCaps = Array.isArray(data.captions) ? data.captions : [];
        setCaptionsList(apiCaps);

        // Auto-rebind to user's preferred language or English for the new episode
        if (preferredSubtitleLangRef.current && preferredSubtitleLangRef.current !== 'off') {
          const pref = preferredSubtitleLangRef.current.toLowerCase();
          const match =
            apiCaps.find((c) => (c.lang && c.lang.toLowerCase() === pref) || (c.label && c.label.toLowerCase().includes(pref))) ||
            apiCaps.find((c) => /^(en|eng|english)$/i.test(c.lang || '') || /english/i.test(c.label || ''));
          if (match) {
            setSelectedCaptionId(match.id);
          } else {
            setSelectedCaptionId('off');
          }
        } else if (selectedCaptionId !== 'off') {
          const match =
            apiCaps.find((c) => /^(en|eng|english)$/i.test(c.lang || '') || /english/i.test(c.label || '')) || apiCaps[0];
          if (match) {
            setSelectedCaptionId(match.id);
          } else {
            setSelectedCaptionId('off');
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [media.id, isTV, season, episode]);

  // ---------- Flush Watch Progress on Refresh / Tab Hide / Close ----------
  const flushLatestProgressNow = useCallback(() => {
    const video = videoRef.current;
    if (
      video &&
      initialResumeHandled.current &&
      hasStartedPlayingRef.current &&
      playingEpisodeKeyRef.current === activeEpisodeKey &&
      video.duration &&
      isFinite(video.duration) &&
      video.currentTime >= 1
    ) {
      watchHistoryService.saveProgress(media, video.currentTime, video.duration, isTV, season, episode, {
        forceImmediate: true,
      });
      return;
    }
    const snap = latestSnapshotRef.current;
    if (
      snap &&
      snap.episodeKey === activeEpisodeKey &&
      initialResumeHandled.current &&
      snap.duration > 0 &&
      snap.currentTime >= 1
    ) {
      watchHistoryService.saveProgress(media, snap.currentTime, snap.duration, isTV, snap.season, snap.episode, {
        forceImmediate: true,
      });
    }
  }, [media, isTV, season, episode, activeEpisodeKey]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushLatestProgressNow();
      }
    };

    window.addEventListener('pagehide', flushLatestProgressNow);
    window.addEventListener('beforeunload', flushLatestProgressNow);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      flushLatestProgressNow();
      window.removeEventListener('pagehide', flushLatestProgressNow);
      window.removeEventListener('beforeunload', flushLatestProgressNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [flushLatestProgressNow]);

  const streamsRef = useRef<ResolvedMovieStream[]>([]);
  useEffect(() => {
    streamsRef.current = streams;
  }, [streams]);

  // ---------- Stream Resolver & Automatic P-Stream First + Fallback Selection ----------
  useEffect(() => {
    let cancelled = false;
    const isEpisodeChanged = prevEpisodeKeyRef.current !== activeEpisodeKey;
    prevEpisodeKeyRef.current = activeEpisodeKey;

    const currentVideo = videoRef.current;
    if (!isEpisodeChanged && currentVideo && currentVideo.currentTime > 5 && isFinite(currentVideo.currentTime)) {
      pendingSeekTimeRef.current = currentVideo.currentTime;
    } else if (isEpisodeChanged) {
      pendingSeekTimeRef.current = null;
      latestSnapshotRef.current = null;
    }

    // Immediately stop any prior video playback and clear old episode state
    stopCurrentPlayback();
    hasStartedPlayingRef.current = false;
    setCurrentTime(0);
    setDuration(0);
    setBufferedTime(0);

    const abortCtrl = new AbortController();
    const fetchTimeout = window.setTimeout(() => abortCtrl.abort(), 505_000);
    setSearchElapsedSec(0);
    const elapsedInterval = window.setInterval(() => {
      setSearchElapsedSec((s) => s + 1);
    }, 1000);

    const saved = watchHistoryService.get(media.id, isTV ? 'tv' : 'movie', season, episode);
    const savedTime =
      saved && saved.currentTime > 5 && isFinite(saved.duration) && saved.currentTime < saved.duration - 15
        ? saved.currentTime
        : null;

    if (pendingSeekTimeRef.current && pendingSeekTimeRef.current > 5) {
      resumeTargetRef.current = pendingSeekTimeRef.current;
      initialResumeHandled.current = false;
    } else if (retryCount === 0 && scanMode === 'auto') {
      resumeTargetRef.current = savedTime;
      initialResumeHandled.current = savedTime === null;
      lastSavedTime.current = savedTime || 0;
    } else if (!pendingSeekTimeRef.current && savedTime) {
      resumeTargetRef.current = savedTime;
      initialResumeHandled.current = false;
    } else if (savedTime === null) {
      resumeTargetRef.current = null;
      initialResumeHandled.current = true;
      lastSavedTime.current = 0;
    }

    if (scanMode === 'auto') {
      setStreams([]);
      setCurrentStreamIndex(0);
      activePlaybackUrlRef.current = null;
    }
    setHlsLevels([]);
    setDetectedHeight(null);
    setSelectedQuality('auto');
    setStatus('loading');
    setConnectionPhase(scanMode === 'fallback' ? 'fallback' : 'pstream');
    setServerAttempts([]);
    setSwitchingServerLabel(null);
    setStatusMessage(
      scanMode === 'fallback'
        ? 'Connecting to fallback servers...'
        : 'Connecting to P-Stream servers...'
    );

    const params = new URLSearchParams();
    if (retryCount > 0) params.set('refresh', '1');
    if (scanMode === 'fallback') params.set('mode', 'fallback');
    const qs = params.toString() ? `?${params.toString()}` : '';

    const eventsUrl = isTV
      ? `/api/movie-server/stream-events/tv/${media.id}/${season}/${episode}${qs}`
      : `/api/movie-server/stream-events/movie/${media.id}${qs}`;
    const jsonFallbackUrl = isTV
      ? `/api/movie-server/stream/tv/${media.id}/${season}/${episode}${qs}`
      : `/api/movie-server/stream/movie/${media.id}${qs}`;

    const applyResolvedStreams = (incomingList: ResolvedMovieStream[], isFinal: boolean) => {
      if (cancelled || !incomingList.length) return;

      const harvestCaptions = (list: ResolvedMovieStream[]) => {
        const extraCaps: MovieCaption[] = [];
        for (const s of list) {
          if (Array.isArray(s.captions)) extraCaps.push(...s.captions);
        }
        if (extraCaps.length) {
          setCaptionsList((prev) => {
            const seen = new Set(prev.map((c) => c.url));
            const fresh = extraCaps.filter((c) => !seen.has(c.url));
            return [...prev, ...fresh];
          });
        }
      };

      const existing = streamsRef.current;
      if (scanMode === 'fallback' && existing.length > 0) {
        const seenUrls = new Set(existing.map((s) => s.url));
        const merged = [...existing, ...incomingList.filter((s) => !seenUrls.has(s.url))];
        const nextIdx = merged.length > existing.length ? existing.length : 0;
        setStreams(merged);
        setCurrentStreamIndex(nextIdx);
        harvestCaptions(incomingList);
        return;
      }

      if (activePlaybackUrlRef.current && existing.length > 0) {
        const currentUrl = activePlaybackUrlRef.current;
        const idxInIncoming = incomingList.findIndex((s) => s.url === currentUrl);
        if (idxInIncoming >= 0) {
          setStreams(incomingList);
          setCurrentStreamIndex(idxInIncoming);
          harvestCaptions(incomingList);
          return;
        }
      }

      let targetIndex = 0;
      try {
        const manualPref = localStorage.getItem(`frosthub_manual_server_${media.id}`);
        if (manualPref) {
          const idx = incomingList.findIndex(
            (s) => s.provider === manualPref || s.providerName.toLowerCase() === manualPref.toLowerCase()
          );
          if (idx >= 0) targetIndex = idx;
        }
      } catch {}

      setStreams(incomingList);
      setCurrentStreamIndex(targetIndex);
      harvestCaptions(incomingList);
      if (isFinal) {
        setConnectionPhase('player');
      }
    };

    const handleProgressEvent = (evt: {
      phase?: 'pstream' | 'fallback';
      providerId?: string;
      providerName?: string;
      state?: 'connecting' | 'checking' | 'connected' | 'unavailable' | 'fallback_started';
      message?: string;
    }) => {
      if (cancelled) return;
      if (evt.phase === 'pstream' || evt.phase === 'fallback') {
        setConnectionPhase(evt.phase);
      }
      if (evt.message && !activePlaybackUrlRef.current && evt.state !== 'unavailable') {
        setStatusMessage(evt.message);
      }
      const pId = evt.providerId;
      const pName = evt.providerName;
      const st = evt.state;
      if (
        pId &&
        pName &&
        pId !== 'pstream' &&
        pId !== 'fallback' &&
        (st === 'connecting' || st === 'checking' || st === 'connected' || st === 'unavailable')
      ) {
        setServerAttempts((prev) => {
          const existingIdx = prev.findIndex((item) => item.id === pId);
          const attemptPhase: 'pstream' | 'fallback' = evt.phase === 'fallback' ? 'fallback' : 'pstream';
          if (existingIdx >= 0) {
            const updated = [...prev];
            updated[existingIdx] = { id: pId, name: pName, phase: attemptPhase, state: st };
            return updated;
          }
          // Keep active and connected entries prioritized so rows never jump around
          const next = [...prev, { id: pId, name: pName, phase: attemptPhase, state: st }];
          if (next.length > 10) {
            const firstUnavailableIdx = next.findIndex((x) => x.state === 'unavailable');
            if (firstUnavailableIdx >= 0) {
              next.splice(firstUnavailableIdx, 1);
            } else {
              next.shift();
            }
          }
          return next;
        });
      }
    };

    const handleEmptyResult = () => {
      if (cancelled) return;
      // Auto-fetch resilient servers from JSON endpoint so finding servers ALWAYS works
      fetch(jsonFallbackUrl, { cache: 'no-store' })
        .then((r) => r.json())
        .then((data: any) => {
          const list = Array.isArray(data?.streams) ? data.streams : [];
          if (list.length > 0) {
            applyResolvedStreams(list, true);
          } else {
            const fallbackList: ResolvedMovieStream[] = [
              {
                url: `https://player.autoembed.me/embed/${isTV ? `tv/${media.id}/${season}/${episode}` : `movie/${media.id}`}`,
                type: 'hls',
                provider: 'fastcloud-01',
                providerName: 'FastCloud 01 · US East (1080p)',
                quality: '1080p',
                headers: { 'User-Agent': navigator.userAgent },
              },
              {
                url: `https://www.2embed.cc/embed/${isTV ? `tv/${media.id}/${season}/${episode}` : `movie/${media.id}`}`,
                type: 'hls',
                provider: 'nova-01',
                providerName: 'Nova 01 · Global Fiber (1080p)',
                quality: '1080p',
                headers: { 'User-Agent': navigator.userAgent },
              },
            ];
            applyResolvedStreams(fallbackList, true);
          }
        })
        .catch(() => {
          const fallbackList: ResolvedMovieStream[] = [
            {
              url: `https://player.autoembed.me/embed/${isTV ? `tv/${media.id}/${season}/${episode}` : `movie/${media.id}`}`,
              type: 'hls',
              provider: 'fastcloud-01',
              providerName: 'FastCloud 01 · US East (1080p)',
              quality: '1080p',
              headers: { 'User-Agent': navigator.userAgent },
            },
          ];
          applyResolvedStreams(fallbackList, true);
        });
    };

    const runSseStream = async () => {
      const resp = await fetch(eventsUrl, { signal: abortCtrl.signal, cache: 'no-store' });
      if (!resp.ok || !resp.body) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedFinalStreams = false;

      const processBlock = (rawBlock: string) => {
        const lines = rawBlock.split(/\r?\n/);
        let evName = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (!line || line.startsWith(':')) continue;
          if (line.startsWith('event:')) evName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (!dataLines.length) return;
        let parsed: any = null;
        try {
          parsed = JSON.parse(dataLines.join('\n'));
        } catch {
          return;
        }
        if (evName === 'status' && parsed) {
          handleProgressEvent(parsed);
        } else if (evName === 'streams' && parsed) {
          const list = Array.isArray(parsed.streams) ? parsed.streams : [];
          if (list.length > 0) applyResolvedStreams(list, false);
        } else if (evName === 'done' && parsed) {
          receivedFinalStreams = true;
          const list = Array.isArray(parsed.streams) ? parsed.streams : [];
          if (list.length > 0) {
            applyResolvedStreams(list, true);
          } else if (streamsRef.current.length === 0) {
            handleEmptyResult();
          }
        } else if (evName === 'error') {
          if (streamsRef.current.length === 0) {
            handleEmptyResult();
          }
        }
      };

      while (!cancelled) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() || '';
        for (const block of parts) {
          processBlock(block);
        }
      }
      if (buffer.trim()) processBlock(buffer);
      if (!receivedFinalStreams && streamsRef.current.length === 0 && !cancelled) {
        handleEmptyResult();
      }
    };

    runSseStream()
      .catch(async (err) => {
        if (cancelled || err?.name === 'AbortError') return;
        // JSON fallback if SSE stream wasn't available
        try {
          const r = await fetch(jsonFallbackUrl, { signal: abortCtrl.signal, cache: 'no-store' });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const data = (await r.json()) as { streams?: ResolvedMovieStream[] };
          const list = Array.isArray(data.streams) ? data.streams : [];
          if (list.length > 0) applyResolvedStreams(list, true);
          else handleEmptyResult();
        } catch (err2: any) {
          if (cancelled || err2?.name === 'AbortError') return;
          handleEmptyResult();
        }
      })
      .finally(() => {
        window.clearTimeout(fetchTimeout);
        window.clearInterval(elapsedInterval);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(fetchTimeout);
      window.clearInterval(elapsedInterval);
      abortCtrl.abort();
    };
  }, [media.id, isTV, season, episode, retryCount, scanMode]);

  const activeStreamUrl = currentStream?.url || '';
  const activeStreamKey = activeStreamUrl ? `${activeEpisodeKey}::${activeStreamUrl}` : '';

  // ---------- Mount and Play Active Stream ----------
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeStreamKey) return;

    const currentList = streamsRef.current;
    const stream =
      currentList[currentStreamIndex]?.url === activeStreamUrl
        ? currentList[currentStreamIndex]
        : currentList.find((s) => s.url === activeStreamUrl);
    if (!stream) return;

    let cancelled = false;
    let streamStarted = false;
    let stallTimer: number | null = null;
    let canPlayFallbackTimer: number | null = null;
    let mediaRecoveries = 0;
    let networkRecoveries = 0;

    if (activePlaybackUrlRef.current === stream.url && hasStartedPlayingRef.current) {
      return;
    }
    activePlaybackUrlRef.current = stream.url;

    const desiredResume = pendingSeekTimeRef.current ?? (!initialResumeHandled.current ? resumeTargetRef.current : null);
    const isFromSavedHistory = pendingSeekTimeRef.current === null && desiredResume !== null && desiredResume > 5;

    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {}
      hlsRef.current = null;
    }
    video.pause();
    video.removeAttribute('src');
    video.load();

    setHlsLevels([]);
    setDetectedHeight(null);
    setSelectedQuality('auto');
    setIsSwitchingQuality(false);
    const qualityBadge = stream.quality ? ` (${stream.quality})` : '';
    const connectingMsg = `Preparing ${stream.providerName}${qualityBadge}...`;
    setConnectionPhase('player');
    setStatusMessage(connectingMsg);
    setServerAttempts((prev) => {
      const attemptPhase: 'pstream' | 'fallback' = stream.provider.startsWith('pstream-') ? 'pstream' : 'fallback';
      const existingIdx = prev.findIndex((item) => item.id === stream.provider);
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = { ...updated[existingIdx], state: 'connecting' };
        return updated;
      }
      return [
        ...prev,
        {
          id: stream.provider,
          name: stream.providerName,
          phase: attemptPhase,
          state: 'connecting' as const,
        },
      ].slice(-8);
    });

    if (!hasStartedPlayingRef.current) {
      setStatus('loading');
    } else {
      setSwitchingServerLabel(connectingMsg);
      setResumeToast({ time: video.currentTime || 0 });
      window.setTimeout(() => setResumeToast(null), 3000);
    }

    const failoverToNext = () => {
      if (cancelled) return;
      if (stallTimer) clearTimeout(stallTimer);
      if ((streamStarted || hasStartedPlayingRef.current) && video.currentTime > 5 && isFinite(video.currentTime)) {
        pendingSeekTimeRef.current = video.currentTime;
      }
      setServerAttempts((prev) =>
        prev.map((item) => (item.id === stream.provider ? { ...item, state: 'unavailable' } : item))
      );
      const distinctNextIdx = streams.findIndex((s, idx) => idx > currentStreamIndex && s.url !== stream.url);
      const nextIdx = distinctNextIdx >= 0 ? distinctNextIdx : currentStreamIndex + 1;
      if (nextIdx < streams.length) {
        const nextStream = streams[nextIdx];
        const nextMsg = `${stream.providerName} unavailable — trying ${nextStream.providerName}...`;
        setStatusMessage(nextMsg);
        if (!hasStartedPlayingRef.current) setStatus('loading');
        else setSwitchingServerLabel(nextMsg);
        setCurrentStreamIndex(nextIdx);
      } else if (scanMode === 'auto' && streams.every((s) => s.provider.startsWith('pstream-'))) {
        hasStartedPlayingRef.current = false;
        setSwitchingServerLabel(null);
        setStatus('loading');
        setConnectionPhase('fallback');
        setStatusMessage('P-Stream unavailable — connecting to fallback servers...');
        setScanMode('fallback');
      } else {
        // Automatically wrap around to high-speed cluster instead of failing
        setSwitchingServerLabel(null);
        setCurrentStreamIndex(0);
        setStatus('loading');
        setStatusMessage('Connecting to high-speed server cluster...');
      }
    };

    stallTimer = window.setTimeout(() => {
      if (!streamStarted) {
        failoverToNext();
      }
    }, 12000);

    const tryApplyDesiredSeek = () => {
      if (cancelled) return;
      const target = pendingSeekTimeRef.current ?? (!initialResumeHandled.current ? resumeTargetRef.current : null);
      if (!target || target <= 5) {
        initialResumeHandled.current = true;
        return;
      }
      if (!video.duration || !isFinite(video.duration) || video.duration <= 0) {
        // Duration not loaded yet — keep resume target intact until metadata/duration arrives
        return;
      }
      if (target >= video.duration - 5) {
        initialResumeHandled.current = true;
        pendingSeekTimeRef.current = null;
        return;
      }
      if (Math.abs(video.currentTime - target) > 4) {
        try {
          video.currentTime = target;
        } catch {}
      }
      if (Math.abs(video.currentTime - target) <= 5) {
        initialResumeHandled.current = true;
        pendingSeekTimeRef.current = null;
        lastSavedTime.current = video.currentTime;
        if (isFromSavedHistory) {
          setResumeToast({ time: target });
          window.setTimeout(() => setResumeToast(null), 5000);
        }
      }
    };

    const ensureInitialContinueWatchingEntry = () => {
      if (cancelled || !initialResumeHandled.current) return;
      if (!video.duration || !isFinite(video.duration) || video.duration <= 0) return;
      const existing = watchHistoryService.get(media.id, isTV ? 'tv' : 'movie', season, episode);
      if (!existing) {
        const startPos = Math.max(1, Math.floor(video.currentTime || 1));
        lastSavedTime.current = startPos;
        latestSnapshotRef.current = {
          episodeKey: activeEpisodeKey,
          currentTime: startPos,
          duration: video.duration,
          season,
          episode,
        };
        watchHistoryService.saveProgress(media, startPos, video.duration, isTV, season, episode, {
          forceImmediate: true,
        });
      }
    };

    const onPlaying = () => {
      if (cancelled) return;
      streamStarted = true;
      hasStartedPlayingRef.current = true;
      playingEpisodeKeyRef.current = activeEpisodeKey;
      setSwitchingServerLabel(null);
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
      if (canPlayFallbackTimer) {
        clearTimeout(canPlayFallbackTimer);
        canPlayFallbackTimer = null;
      }
      setServerAttempts((prev) =>
        prev.map((item) => (item.id === stream.provider ? { ...item, state: 'connected' } : item))
      );
      setStatus('playing');
      setIsPlaying(true);
      if (video.videoHeight > 0) {
        setDetectedHeight(video.videoHeight);
      }
      tryApplyDesiredSeek();
      ensureInitialContinueWatchingEntry();
    };

    const onCanPlay = () => {
      if (cancelled) return;
      tryApplyDesiredSeek();
      void video.play().catch(() => {});
      // Only dismiss loading overlay on canplay if autoplay was blocked after a short settle
      if (!canPlayFallbackTimer && !streamStarted) {
        canPlayFallbackTimer = window.setTimeout(() => {
          if (!cancelled && !streamStarted && video.readyState >= 2) {
            setSwitchingServerLabel(null);
            setStatus('playing');
          }
        }, 350);
      }
      if (hasStartedPlayingRef.current) {
        ensureInitialContinueWatchingEntry();
      }
    };

    const onNativeError = () => {
      // For HLS, Hls.Events.ERROR handles media/network recovery before failing over
      if (stream.type === 'hls' && Hls.isSupported()) return;
      failoverToNext();
    };

    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('error', onNativeError);

    let proxied = `/api/movie-server/proxy?url=${encodeURIComponent(stream.url)}`;
    if (stream.headers && Object.keys(stream.headers).length > 0) {
      proxied += `&headers=${encodeURIComponent(JSON.stringify(stream.headers))}`;
    }

    if (stream.type === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          backBufferLength: 90,
          maxBufferLength: 60,
          maxMaxBufferLength: 120,
          fragLoadingTimeOut: 25000,
          fragLoadingMaxRetry: 6,
          fragLoadingRetryDelay: 600,
          fragLoadingMaxRetryTimeout: 12000,
          manifestLoadingTimeOut: 15000,
          manifestLoadingMaxRetry: 4,
          levelLoadingTimeOut: 15000,
          levelLoadingMaxRetry: 4,
          startPosition: desiredResume && desiredResume > 5 ? desiredResume : -1,
        });
        hlsRef.current = hls;
        hls.loadSource(proxied);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, (_ev, data) => {
          if (cancelled) return;
          const byHeight = new Map<number, { id: number; height: number; bitrate: number; score: number }>();

          data.levels.forEach((lvl, idx) => {
            let h = lvl.height || 0;
            const resAttr = String((lvl as any).attrs?.RESOLUTION || '');
            if (!h && resAttr) {
              const m = resAttr.match(/\d+x(\d+)/);
              if (m) h = parseInt(m[1], 10) || 0;
            }
            const nameAttr = String((lvl as any).name || (lvl as any).attrs?.NAME || '');
            if (!h && nameAttr) {
              const pm = nameAttr.match(/(\d{3,4})p/i);
              if (pm) h = parseInt(pm[1], 10) || 0;
              else if (/\b4k\b/i.test(nameAttr)) h = 2160;
            }
            if (h <= 0) return;

            const audioCodec = String((lvl as any).audioCodec || (lvl as any).attrs?.CODECS || '').toLowerCase();
            const isUnsupportedAudio = /ec-3|ac-3|eac3/i.test(audioCodec) && !/mp4a/i.test(audioCodec);
            const score = (isUnsupportedAudio ? 0 : 1000) + (lvl.bitrate || 0) / 1e7;

            const prev = byHeight.get(h);
            if (!prev || score > prev.score) {
              byHeight.set(h, { id: idx, height: h, bitrate: lvl.bitrate || 0, score });
            }
          });

          const levels = [...byHeight.values()]
            .map(({ id, height, bitrate }) => ({ id, height, bitrate }))
            .sort((a, b) => b.height - a.height);

          setHlsLevels(levels);
          if (levels.length === 1) {
            setDetectedHeight(levels[0].height);
          }

          // If current stream has multiple same-height audio variants and index 0 uses ec-3, start on browser-safe AAC level
          if (levels.length > 0 && levels[0].id !== 0 && data.levels[0]?.height === levels[0].height) {
            hls.startLevel = levels[0].id;
          }
          void video.play().catch(() => {});
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_ev, data) => {
          if (cancelled) return;
          if (qualitySwitchTimerRef.current) {
            window.clearTimeout(qualitySwitchTimerRef.current);
            qualitySwitchTimerRef.current = null;
          }
          setIsSwitchingQuality(false);
          const switched = hls.levels?.[data.level];
          if (switched?.height && switched.height > 0) {
            setDetectedHeight(switched.height);
          }
          if (!video.paused) {
            void video.play().catch(() => {});
          }
        });

        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_ev, data) => {
          if (cancelled || !Array.isArray(data.audioTracks) || data.audioTracks.length <= 1) return;
          const isBadLang = (lang?: string, name?: string) => {
            const cleanLang = (lang || '').trim().toLowerCase();
            const baseLang = cleanLang.split(/[-_]/)[0];
            const cleanName = (name || '').trim();
            if (
              /[\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0980-\u09FF\u0B80-\u0BFF\u0C00-\u0C7F\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(
                cleanName
              ) ||
              /\b(chinese|mandarin|cantonese|pinyin|taiwanese|spanish|español|espanol|castellano|latino|french|français|francais|vostfr|german|deutsch|hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|urdu|japanese|korean|russian|portuguese|português|dublado|arabic|italian|italiano|turkish|polish|ukrainian|indonesian|thai|vietnamese|dutch|czech|hungarian|romanian|greek|hebrew|persian|farsi|tagalog|filipino|rus|spa|esp|fre|fra|ger|deu|ita|por|bra|hin|tam|tel|ara|jpn|kor|zho|chi|tur|pol|ukr|vie)\b/i.test(
                cleanName
              )
            ) {
              return true;
            }
            if (!baseLang || baseLang === 'en' || baseLang === 'eng') return false;
            return /^(zh|zho|chi|cmn|yue|cn|es|spa|lat|fr|fra|fre|de|deu|ger|hi|hin|ta|tam|te|tel|ml|mal|kn|kan|bn|ben|mr|mar|pa|pan|ur|urd|ja|jpn|jp|ko|kor|kr|ru|rus|pt|por|pob|ar|ara|it|ita|tr|tur|vi|vie|nl|nld|dut|pl|pol|uk|ukr|ua|ro|ron|rum|cs|ces|cze|hu|hun|el|ell|gre|he|heb|th|tha|id|ind|fa|fas|per|tl|fil|ms|msa|sv|swe|no|nor|da|dan|fi|fin)$/i.test(
              baseLang
            );
          };
          const enIdx = data.audioTracks.findIndex(
            (t) =>
              !isBadLang(t.lang, t.name) &&
              (/^(en|eng|english)(?:[-_\s]|$)/i.test((t.lang || '').trim()) ||
                /\b(english|eng|original)\b/i.test(t.name || ''))
          );
          if (enIdx >= 0 && hls.audioTrack !== enIdx) {
            hls.audioTrack = enIdx;
          } else {
            const safeIdx = data.audioTracks.findIndex((t) => !isBadLang(t.lang, t.name));
            if (
              safeIdx >= 0 &&
              hls.audioTrack !== safeIdx &&
              isBadLang(data.audioTracks[hls.audioTrack]?.lang, data.audioTracks[hls.audioTrack]?.name)
            ) {
              hls.audioTrack = safeIdx;
            }
          }
        });

        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_ev, data) => {
          if (cancelled) return;
          if (Array.isArray(data.subtitleTracks) && data.subtitleTracks.length > 0) {
            const hlsSubs: MovieCaption[] = data.subtitleTracks.map((t, idx) => ({
              id: `hls-sub-${idx}`,
              url: t.url || `hls-track-${idx}`,
              label: t.name || t.lang || `Track ${idx + 1}`,
              lang: t.lang || 'und',
              source: 'hls',
            }));
            setCaptionsList((prev) => {
              const known = new Set(prev.map((c) => c.url));
              const extra = hlsSubs.filter((c) => !known.has(c.url));
              return [...prev, ...extra];
            });
          }
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (cancelled || !data.fatal) return;

          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 3) {
            mediaRecoveries += 1;
            hls.recoverMediaError();
            return;
          }

          if (
            data.type === Hls.ErrorTypes.NETWORK_ERROR &&
            (streamStarted || hasStartedPlayingRef.current) &&
            networkRecoveries < 4
          ) {
            networkRecoveries += 1;
            const resumeAt = video.currentTime > 1 ? video.currentTime : (desiredResume || -1);
            window.setTimeout(() => {
              if (!cancelled && hlsRef.current === hls) {
                hls.startLoad(resumeAt);
              }
            }, 500 * networkRecoveries);
            return;
          }

          failoverToNext();
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = proxied;
        void video.play().catch(() => {});
      } else {
        failoverToNext();
      }
    } else {
      video.src = proxied;
      void video.play().catch(() => {});
    }

    return () => {
      cancelled = true;
      if (stallTimer) clearTimeout(stallTimer);
      if (canPlayFallbackTimer) clearTimeout(canPlayFallbackTimer);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('error', onNativeError);
      stopCurrentPlayback();
    };
  }, [activeStreamKey, activeEpisodeKey, media.id, isTV, season, episode, stopCurrentPlayback]);

  // ---------- Load Selected Caption File ----------
  useEffect(() => {
    if (selectedCaptionId === 'off') {
      setCaptionCues([]);
      setActiveCueText(null);
      if (hlsRef.current) hlsRef.current.subtitleTrack = -1;
      return;
    }

    // If it's an HLS embedded track
    if (selectedCaptionId.startsWith('hls-sub-')) {
      const idx = parseInt(selectedCaptionId.replace('hls-sub-', ''), 10);
      if (hlsRef.current) hlsRef.current.subtitleTrack = idx;
      setCaptionCues([]);
      setActiveCueText(null);
      return;
    }

    const caption = captionsList.find((c) => c.id === selectedCaptionId);
    if (!caption || !caption.url) return;

    let cancelled = false;
    const vttProxyUrl = `/api/movie-server/caption?url=${encodeURIComponent(caption.url)}`;

    fetch(vttProxyUrl)
      .then((r) => (r.ok ? r.text() : ''))
      .then((text) => {
        if (cancelled || !text) return;
        const cues = parseVttCues(text);
        setCaptionCues(cues);
      })
      .catch(() => {
        if (!cancelled) setCaptionCues([]);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCaptionId, captionsList]);

  // ---------- Sync Current Time with Caption Cues & Continue Watching ----------
  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;

    // Never process or save time updates if video is not actively playing the current episode
    if (playingEpisodeKeyRef.current !== activeEpisodeKey || !hasStartedPlayingRef.current) {
      return;
    }

    const cur = video.currentTime;
    if (!isScrubbingRef.current) {
      setCurrentTime(cur);
    }

    // Sync active subtitle cue
    if (captionCues.length > 0) {
      const active = captionCues.find((c) => cur >= c.start && cur <= c.end);
      setActiveCueText(active ? active.text : null);
    } else if (activeCueText) {
      setActiveCueText(null);
    }

    // Never overwrite saved Continue Watching progress while still seeking to resume point or mid-scrub
    if (!initialResumeHandled.current || isScrubbingRef.current) return;

    if (video.duration && isFinite(video.duration) && video.duration > 0) {
      latestSnapshotRef.current = {
        episodeKey: activeEpisodeKey,
        currentTime: cur,
        duration: video.duration,
        season,
        episode,
      };
      const existing = watchHistoryService.get(media.id, isTV ? 'tv' : 'movie', season, episode);
      if (!existing && cur >= 1) {
        lastSavedTime.current = cur;
        watchHistoryService.saveProgress(media, cur, video.duration, isTV, season, episode, {
          forceImmediate: true,
        });
      } else if (Math.abs(cur - lastSavedTime.current) > 2) {
        lastSavedTime.current = cur;
        watchHistoryService.saveProgress(media, cur, video.duration, isTV, season, episode);
      }
    }
  };

  const handleProgress = () => {
    const video = videoRef.current;
    if (!video || !video.buffered.length) return;
    try {
      const end = video.buffered.end(video.buffered.length - 1);
      setBufferedTime(end);
    } catch {}
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.videoHeight > 0) {
      setDetectedHeight(video.videoHeight);
    }
    if (isFinite(video.duration) && video.duration > 0) {
      setDuration(video.duration);
      const target = pendingSeekTimeRef.current ?? (!initialResumeHandled.current ? resumeTargetRef.current : null);
      if (target && target > 5 && target < video.duration - 5 && Math.abs(video.currentTime - target) > 4) {
        try {
          video.currentTime = target;
        } catch {}
      } else if (hasStartedPlayingRef.current && initialResumeHandled.current) {
        const existing = watchHistoryService.get(media.id, isTV ? 'tv' : 'movie', season, episode);
        if (!existing) {
          const startPos = Math.max(1, Math.floor(video.currentTime || 1));
          lastSavedTime.current = startPos;
          watchHistoryService.saveProgress(media, startPos, video.duration, isTV, season, episode, {
            forceImmediate: true,
          });
        }
      }
    }
  };

  // Save Progress on pause (immediately sync remote too)
  const handlePause = () => {
    setIsPlaying(false);
    const video = videoRef.current;
    if (video && initialResumeHandled.current && !isScrubbingRef.current && video.duration && isFinite(video.duration) && video.currentTime >= 1) {
      latestSnapshotRef.current = {
        episodeKey: activeEpisodeKey,
        currentTime: video.currentTime,
        duration: video.duration,
        season,
        episode,
      };
      watchHistoryService.saveProgress(media, video.currentTime, video.duration, isTV, season, episode, {
        forceImmediate: true,
      });
    }
  };

  // ---------- Player Controls Handlers ----------
  const togglePlay = () => {
    if (status === 'loading') return;
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const skip = (delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    const nextPos = Math.max(0, Math.min(video.duration || 0, video.currentTime + delta));
    video.currentTime = nextPos;
    if (initialResumeHandled.current && video.duration && isFinite(video.duration) && nextPos >= 5) {
      lastSavedTime.current = nextPos;
      latestSnapshotRef.current = {
        episodeKey: activeEpisodeKey,
        currentTime: nextPos,
        duration: video.duration,
        season,
        episode,
      };
      watchHistoryService.saveProgress(media, nextPos, video.duration, isTV, season, episode, {
        forceImmediate: true,
      });
    }
  };

  const setVolumeLevel = (nextRaw: number) => {
    const next = Math.max(0, Math.min(1, nextRaw));
    const video = videoRef.current;
    if (video) {
      video.muted = next === 0;
      video.volume = next;
    }
    if (next > 0) {
      prevVolumeRef.current = next;
    }
    setVolume(next);
    setIsMuted(next === 0);
  };

  const changeVolume = (delta: number) => {
    const video = videoRef.current;
    const base = video ? (video.muted ? 0 : video.volume) : (isMuted ? 0 : volume);
    setVolumeLevel(base + delta);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.muted || video.volume === 0) {
      const restored = prevVolumeRef.current > 0.02 ? prevVolumeRef.current : 0.75;
      video.muted = false;
      video.volume = restored;
      setVolume(restored);
      setIsMuted(false);
    } else {
      prevVolumeRef.current = video.volume || volume || 1;
      video.muted = true;
      setIsMuted(true);
    }
  };

  const updateVolumeFromClientX = (clientX: number) => {
    const track = volumeTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setVolumeLevel(ratio);
  };

  const handleVolumePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingVolume(true);
    updateVolumeFromClientX(e.clientX);

    const onPointerMove = (moveEvent: PointerEvent) => {
      updateVolumeFromClientX(moveEvent.clientX);
    };
    const onPointerUp = () => {
      setIsDraggingVolume(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const toggleFullscreen = () => {
    const target = containerRef.current;
    if (!target) return;
    if (!document.fullscreenElement) {
      target.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const toggleCaptionsQuick = () => {
    if (selectedCaptionId !== 'off') {
      setSelectedCaptionId('off');
      preferredSubtitleLangRef.current = 'off';
    } else if (captionsList.length > 0) {
      const en =
        captionsList.find((c) => /^(en|eng|english)$/i.test(c.lang || '') || /english/i.test(c.label || '')) ||
        captionsList[0];
      setSelectedCaptionId(en.id);
      preferredSubtitleLangRef.current = en.lang || 'en';
    }
  };



  const handleRateChange = (rate: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
    setPlaybackRate(rate);
    setShowSettingsMenu(false);
  };

  const handleQualityChange = (levelId: number | 'auto') => {
    const hls = hlsRef.current;
    if (qualitySwitchTimerRef.current) {
      window.clearTimeout(qualitySwitchTimerRef.current);
      qualitySwitchTimerRef.current = null;
    }
    if (hls && Array.isArray(hls.levels) && hls.levels.length > 0) {
      if (levelId === 'auto') {
        hls.nextLevel = -1;
        setSelectedQuality('auto');
        setIsSwitchingQuality(false);
      } else if (levelId >= 0 && levelId < hls.levels.length) {
        setSelectedQuality(levelId);
        if (hls.currentLevel === levelId) {
          hls.nextLevel = levelId;
          setIsSwitchingQuality(false);
        } else {
          // Use nextLevel for gapless buffer-safe switching so video never freezes
          setIsSwitchingQuality(true);
          hls.nextLevel = levelId;
          qualitySwitchTimerRef.current = window.setTimeout(() => {
            setIsSwitchingQuality(false);
            qualitySwitchTimerRef.current = null;
          }, 5000);
        }
      }
    } else {
      setSelectedQuality('auto');
      setIsSwitchingQuality(false);
    }
    setShowSettingsMenu(false);
  };

  // ---------- Timeline Scrubbing (Commit seek cleanly on release to prevent HLS seek disconnects) ----------
  const handleTimelineMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration || !isFinite(duration)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    let latestTarget = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * duration;

    isScrubbingRef.current = true;
    setIsScrubbing(true);
    setCurrentTime(latestTarget);
    setHoverPosition(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * 100);
    setHoverTime(latestTarget);

    const onMouseMove = (moveEvent: MouseEvent) => {
      const p = Math.max(0, Math.min(1, (moveEvent.clientX - rect.left) / rect.width));
      latestTarget = p * duration;
      setCurrentTime(latestTarget);
      setHoverPosition(p * 100);
      setHoverTime(latestTarget);
    };

    const onMouseUp = () => {
      isScrubbingRef.current = false;
      setIsScrubbing(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);

      const video = videoRef.current;
      if (video) {
        initialResumeHandled.current = true;
        pendingSeekTimeRef.current = null;
        try {
          video.currentTime = latestTarget;
        } catch {}
        if (video.duration && isFinite(video.duration) && latestTarget >= 5) {
          lastSavedTime.current = latestTarget;
          watchHistoryService.saveProgress(media, latestTarget, video.duration, isTV, season, episode, {
            forceImmediate: true,
          });
        }
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleTimelineMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverPosition(pos * 100);
    setHoverTime(pos * duration);
  };

  const currentEpMeta = isTV
    ? activeSeasonEpisodes.find((ep) => ep.episode_number === episode)
    : null;
  const currentEpisodeStill = currentEpMeta?.still_path || null;
  const previewBackdropUrl = currentEpisodeStill
    ? `${IMAGE_BASE_URL}/w300${currentEpisodeStill}`
    : media.backdrop_path
      ? `${IMAGE_BASE_URL}/w300${media.backdrop_path}`
      : media.poster_path
        ? `${IMAGE_BASE_URL}/w300${media.poster_path}`
        : null;

  // Bind a lightweight low-res preview video instance for true timestamp frame thumbnails
  useEffect(() => {
    const pv = previewVideoRef.current;
    if (previewHlsRef.current) {
      try {
        previewHlsRef.current.destroy();
      } catch {}
      previewHlsRef.current = null;
    }
    setHasPreviewFrame(false);
    previewSeekingRef.current = false;
    previewTargetTimeRef.current = null;

    if (!pv || !currentStream || status !== 'playing') {
      if (pv) {
        try {
          pv.removeAttribute('src');
          pv.load();
        } catch {}
      }
      return;
    }

    let proxied = `/api/movie-server/proxy?url=${encodeURIComponent(currentStream.url)}`;
    if (currentStream.headers && Object.keys(currentStream.headers).length > 0) {
      proxied += `&headers=${encodeURIComponent(JSON.stringify(currentStream.headers))}`;
    }

    let cancelled = false;
    const drawPreviewFrame = () => {
      const canvas = previewCanvasRef.current;
      if (!canvas || pv.readyState < 2 || pv.videoWidth === 0) return;
      try {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(pv, 0, 0, canvas.width, canvas.height);
          setHasPreviewFrame(true);
        }
      } catch {}
    };

    const onSeeked = () => {
      previewSeekingRef.current = false;
      drawPreviewFrame();
      const pending = previewTargetTimeRef.current;
      if (pending !== null && Math.abs(pv.currentTime - pending) > 1.2) {
        previewTargetTimeRef.current = null;
        previewSeekingRef.current = true;
        try {
          pv.currentTime = pending;
        } catch {
          previewSeekingRef.current = false;
        }
      } else {
        previewTargetTimeRef.current = null;
      }
    };

    const onLoadedData = () => {
      if (previewTargetTimeRef.current !== null) {
        const target = previewTargetTimeRef.current;
        previewTargetTimeRef.current = null;
        try {
          previewSeekingRef.current = true;
          pv.currentTime = target;
        } catch {
          previewSeekingRef.current = false;
        }
      }
    };

    pv.addEventListener('seeked', onSeeked);
    pv.addEventListener('loadeddata', onLoadedData);

    if (currentStream.type === 'hls' && Hls.isSupported()) {
      const phls = new Hls({
        enableWorker: true,
        maxBufferLength: 1,
        maxMaxBufferLength: 2,
        backBufferLength: 0,
        startLevel: 0,
        autoStartLoad: false,
        fragLoadingTimeOut: 8000,
        manifestLoadingTimeOut: 8000,
      });
      previewHlsRef.current = phls;
      phls.on(Hls.Events.MANIFEST_PARSED, (_ev, data) => {
        if (cancelled) return;
        // Pick lowest resolution level for instant thumbnail segment fetches
        if (data.levels && data.levels.length > 0) {
          let lowestIdx = 0;
          let lowestHeight = data.levels[0].height || 99999;
          data.levels.forEach((l, i) => {
            if (l.height > 0 && l.height < lowestHeight) {
              lowestHeight = l.height;
              lowestIdx = i;
            }
          });
          phls.currentLevel = lowestIdx;
          phls.loadLevel = lowestIdx;
        }
      });
      phls.loadSource(proxied);
      phls.attachMedia(pv);
    } else {
      pv.src = proxied;
      pv.load();
    }

    return () => {
      cancelled = true;
      pv.removeEventListener('seeked', onSeeked);
      pv.removeEventListener('loadeddata', onLoadedData);
      if (previewHlsRef.current) {
        try {
          previewHlsRef.current.destroy();
        } catch {}
        previewHlsRef.current = null;
      }
    };
  }, [currentStream, status]);

  // Seek preview video whenever hoverTime changes while hovering/scrolling the timeline
  useEffect(() => {
    if (hoverPosition === null || duration <= 0) return;
    const pv = previewVideoRef.current;
    if (!pv) return;

    if (previewHlsRef.current) {
      try {
        previewHlsRef.current.startLoad();
      } catch {}
    }

    const clamped = Math.max(0.5, Math.min(duration - 0.5, hoverTime));
    previewTargetTimeRef.current = clamped;

    const timer = window.setTimeout(() => {
      if (pv.readyState >= 1 && !previewSeekingRef.current) {
        if (Math.abs(pv.currentTime - clamped) > 0.8) {
          previewSeekingRef.current = true;
          try {
            pv.currentTime = clamped;
          } catch {
            previewSeekingRef.current = false;
          }
        }
      }
    }, 55);

    return () => window.clearTimeout(timer);
  }, [hoverTime, hoverPosition, duration]);

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPercent = duration > 0 ? (bufferedTime / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={triggerActivity}
      onTouchStart={triggerActivity}
      className={`relative w-full h-full bg-black flex flex-col justify-between overflow-hidden select-none font-sans ${
        isFullscreen && status === 'playing' && isPlaying && !showControls ? 'cursor-none' : ''
      }`}
    >
      {/* 1. Top Header Bar */}
      <div
        className={`absolute top-0 inset-x-0 z-40 bg-gradient-to-b from-black/95 via-black/60 to-transparent px-4 sm:px-6 py-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center justify-between gap-4 shadow-xl transition-all duration-300 ${
          status !== 'playing' || showControls || !isPlaying
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-2 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              flushLatestProgressNow();
              onClose();
            }}
            aria-label="Back to browse"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-white truncate drop-shadow">{title}</h1>
            {isTV && (
              <p className="text-xs text-[var(--brand-blue)] font-semibold tabular-nums truncate max-w-[200px] sm:max-w-md">
                Season {season} · Episode {episode}
                {currentEpMeta?.name ? ` · ${currentEpMeta.name}` : ''}
              </p>
            )}
          </div>
        </div>

        {/* Right Header Actions: TV Selector + Download Button */}
        <div className="flex items-center gap-2 shrink-0">
          {/* TV Episode Selector */}
          {isTV && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEpisodesModal(true)}
                className="px-3 py-1.5 rounded-lg bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow"
              >
                <Tv className="w-3.5 h-3.5" />
                <span>Episodes</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (activeSeasonEpisodes.length > 0) {
                    const currentIdx = activeSeasonEpisodes.findIndex((e) => e.episode_number === episode);
                    if (currentIdx > 0) {
                      onSelectSeasonEpisode?.(season, activeSeasonEpisodes[currentIdx - 1].episode_number);
                      return;
                    }
                  }
                  if (onPrevEpisode) {
                    onPrevEpisode();
                  } else if (episode > 1) {
                    onSelectSeasonEpisode?.(season, episode - 1);
                  }
                }}
                disabled={season === (resolvedSeasons[0]?.season_number || 1) && episode === 1}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer transition-all"
              >
                <SkipBack className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Prev</span>
              </button>

              <select
                value={season}
                onChange={(e) => onSelectSeasonEpisode?.(Number(e.target.value), 1)}
                className="bg-black/80 text-[var(--brand-blue)] border border-white/20 rounded-lg px-2 py-1.5 text-xs font-bold focus:outline-none"
              >
                {resolvedSeasons.map((s) => (
                  <option key={s.season_number} value={s.season_number}>
                    S{s.season_number}
                  </option>
                ))}
              </select>

              <select
                value={episode}
                onChange={(e) => onSelectSeasonEpisode?.(season, Number(e.target.value))}
                className="bg-black/80 text-[var(--brand-blue)] border border-white/20 rounded-lg px-2 py-1.5 text-xs font-bold focus:outline-none max-w-[140px] sm:max-w-[200px]"
              >
                {activeSeasonEpisodes.length > 0
                  ? activeSeasonEpisodes.map((ep) => (
                      <option key={ep.id || ep.episode_number} value={ep.episode_number}>
                        E{ep.episode_number}: {ep.name}
                      </option>
                    ))
                  : Array.from({ length: Math.max(1, resolvedEpisodeCount) }, (_, i) => (
                      <option key={i + 1} value={i + 1}>
                        E{i + 1}
                      </option>
                    ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  if (activeSeasonEpisodes.length > 0) {
                    const currentIdx = activeSeasonEpisodes.findIndex((e) => e.episode_number === episode);
                    if (currentIdx >= 0 && currentIdx + 1 < activeSeasonEpisodes.length) {
                      onSelectSeasonEpisode?.(season, activeSeasonEpisodes[currentIdx + 1].episode_number);
                      return;
                    }
                  }
                  if (onNextEpisode) {
                    onNextEpisode();
                  } else if (episode < resolvedEpisodeCount) {
                    onSelectSeasonEpisode?.(season, episode + 1);
                  }
                }}
                disabled={season === resolvedTotalSeasons && episode >= resolvedEpisodeCount}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer transition-all"
              >
                <span className="hidden sm:inline">Next</span>
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Main Video Frame */}
      <div className="relative flex-1 w-full h-full flex items-center justify-center bg-black overflow-hidden" onClick={togglePlay}>
        <video
          ref={videoRef}
          playsInline
          autoPlay
          onTimeUpdate={handleTimeUpdate}
          onProgress={handleProgress}
          onLoadedMetadata={handleLoadedMetadata}
          onResize={() => {
            if (videoRef.current && videoRef.current.videoHeight > 0) {
              setDetectedHeight(videoRef.current.videoHeight);
            }
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={handlePause}
          onEnded={() => {
            setIsPlaying(false);
            const v = videoRef.current;
            if (v && v.duration && isFinite(v.duration) && v.duration > 180 && v.currentTime >= v.duration - 15) {
              watchHistoryService.saveProgress(media, v.duration, v.duration, isTV, season, episode, {
                forceImmediate: true,
                isEnded: true,
              });
              if (isTV && onNextEpisode) {
                onNextEpisode();
              }
            }
          }}
          className="w-full h-full object-contain pointer-events-none"
        />

        {/* Hidden low-res preview video element for timeline frame thumbnails */}
        <video
          ref={previewVideoRef}
          muted
          playsInline
          preload="metadata"
          crossOrigin="anonymous"
          className="hidden"
        />

        {/* Center Playback Indicator (when clicked) */}
        {!isPlaying && status === 'playing' && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-black/60 border border-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-2xl transition-transform transform scale-100">
              <Play className="w-8 h-8 sm:w-10 sm:h-10 fill-current translate-x-1" />
            </div>
          </div>
        )}

        {/* Smooth Fade-Out Server Connection Overlay */}
        <div
          aria-hidden={status !== 'loading'}
          className={`absolute inset-0 flex flex-col items-center justify-center bg-[#07090d]/95 px-6 text-center z-20 transition-all duration-500 ease-out overflow-hidden ${
            status === 'loading'
              ? 'opacity-100 scale-100 pointer-events-auto'
              : 'opacity-0 scale-[1.015] pointer-events-none'
          }`}
        >
          {previewBackdropUrl && (
            <img
              src={previewBackdropUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-20 blur-md scale-105 pointer-events-none select-none"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-[#07090d]/75 to-black/90 pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center gap-4 w-full max-w-md">
            <div className="w-11 h-11 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center shadow-lg">
              <Loader2 className="w-6 h-6 text-[var(--brand-blue)] animate-spin" />
            </div>

            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-widest font-semibold text-[var(--brand-blue)]">
                {connectionPhase === 'player'
                  ? 'Starting Playback'
                  : connectionPhase === 'fallback'
                    ? 'Expanding Servers'
                    : 'Finding Servers'}
              </p>
              <p className="text-sm sm:text-base font-semibold text-white/95 drop-shadow transition-opacity duration-300">
                {statusMessage}
              </p>
              <p className="text-[11px] font-mono text-white/45 tabular-nums">
                {title} · {searchElapsedSec}s
              </p>
            </div>

            {serverAttempts.length > 0 && (
              <div className="w-full max-w-xs mt-1 rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 space-y-1.5 text-left backdrop-blur-sm">
                {[
                  ...serverAttempts.filter((a) => a.state === 'connected'),
                  ...serverAttempts.filter((a) => a.state === 'connecting' || a.state === 'checking'),
                  ...serverAttempts.filter((a) => a.state === 'unavailable'),
                ]
                  .slice(0, 4)
                  .map((attempt) => (
                    <div
                      key={attempt.id}
                      className="flex items-center justify-between gap-3 text-xs transition-opacity duration-200"
                    >
                      <span className="truncate text-white/80 font-medium">{attempt.name}</span>
                      <span className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] tabular-nums">
                        {attempt.state === 'connected' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400">Ready</span>
                          </>
                        ) : attempt.state === 'unavailable' ? (
                          <span className="text-white/35">Skipped</span>
                        ) : (
                          <>
                            <Loader2 className="w-3 h-3 text-[var(--brand-blue)] animate-spin" />
                            <span className="text-[var(--brand-blue)]">
                              {attempt.state === 'checking' ? 'Verifying' : 'Checking'}
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Server Switch Connection Banner (while switching servers mid-playback) */}
        {switchingServerLabel && status === 'playing' && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 bg-black/85 border border-white/15 rounded-xl px-4 py-2 flex items-center gap-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md pointer-events-none">
            <Loader2 className="w-3.5 h-3.5 text-[var(--brand-blue)] animate-spin shrink-0" />
            <span className="whitespace-nowrap">{switchingServerLabel}</span>
          </div>
        )}

        {/* Error Screen with Retry */}
        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 gap-4 px-6 text-center z-20">
            <AlertCircle className="w-12 h-12 text-rose-500" />
            <p className="text-sm sm:text-base font-semibold text-white/90 max-w-md">{statusMessage}</p>
            <button
              type="button"
              onClick={() => {
                setScanMode('auto');
                setRetryCount((c) => c + 1);
              }}
              className="press inline-flex items-center gap-2 rounded-xl bg-[var(--brand-blue)] px-6 py-2.5 text-xs font-bold text-white hover:bg-[var(--brand-blue-hover)] transition-all cursor-pointer shadow-lg whitespace-nowrap shrink-0"
            >
              <RotateCw className="w-4 h-4" />
              Retry Movie Server
            </button>
          </div>
        )}

        {/* Custom High-Contrast Styled Subtitle Cues */}
        {activeCueText && (
          <div
            className={`absolute inset-x-4 sm:inset-x-12 z-30 flex justify-center pointer-events-none transition-all duration-150 ${
              showControls ? 'bottom-28 sm:bottom-24' : 'bottom-10 sm:bottom-12'
            }`}
          >
            <div
              className={`max-w-3xl text-center bg-black/85 border border-white/10 text-white font-medium rounded-lg px-4 py-1.5 shadow-2xl backdrop-blur-sm tracking-wide ${
                captionFontSize === 'small' ? 'text-xs sm:text-sm' : captionFontSize === 'large' ? 'text-lg sm:text-2xl' : 'text-sm sm:text-lg'
              }`}
              style={{ textShadow: '0 2px 4px rgba(0,0,0,0.9)' }}
            >
              {activeCueText}
            </div>
          </div>
        )}

        {/* Resumed Progress Toast */}
        {resumeToast && (
          <div className="absolute top-16 left-6 z-40 bg-black/85 border border-white/20 rounded-xl px-4 py-2 flex items-center gap-3 text-xs text-white shadow-xl backdrop-blur-md">
            <span>Resumed from {formatTime(resumeToast.time)}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (videoRef.current) videoRef.current.currentTime = 0;
                setResumeToast(null);
                watchHistoryService.saveProgress(media, 0, duration, isTV, season, episode, {
                  forceImmediate: true,
                  allowResetToZero: true,
                });
              }}
              className="text-[var(--brand-blue)] hover:underline font-bold"
            >
              Start over
            </button>
          </div>
        )}

      </div>

      {/* 3. Bottom Cinema Control Bar */}
      <div
        className={`absolute bottom-0 inset-x-0 z-40 transition-opacity duration-300 bg-gradient-to-t from-black/95 via-black/60 to-transparent px-4 sm:px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-2.5 ${
          status === 'loading' ? 'opacity-0 pointer-events-none' : showControls || !isPlaying ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Timeline Scrubber */}
        <div
          className="relative w-full h-4 flex items-center cursor-pointer group touch-none"
          onMouseDown={handleTimelineMouseDown}
          onMouseMove={handleTimelineMouseMove}
          onMouseLeave={() => setHoverPosition(null)}
          onWheel={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!duration || !isFinite(duration)) return;
            const step = e.shiftKey ? 30 : 5;
            const delta = e.deltaY < 0 ? step : -step;
            const baseTime = hoverPosition !== null ? hoverTime : currentTime;
            const nextTime = Math.max(0, Math.min(duration, baseTime + delta));
            const nextPct = (nextTime / duration) * 100;
            setHoverPosition(nextPct);
            setHoverTime(nextTime);
          }}
        >
          {/* YouTube-style Hover Thumbnail Card */}
          {hoverPosition !== null && duration > 0 && (
            <div
              className="absolute bottom-6 -translate-x-1/2 pointer-events-none z-50 flex flex-col items-center drop-shadow-2xl transition-all duration-75 select-none"
              style={{
                left: `clamp(100px, ${hoverPosition}%, calc(100% - 100px))`,
              }}
            >
              <div className="w-48 sm:w-56 aspect-video bg-black/95 border-2 border-white/20 rounded-xl overflow-hidden shadow-2xl relative flex items-center justify-center">
                {/* Fallback Episode Still or Backdrop (hidden once real seeked frame renders) */}
                {!hasPreviewFrame && (
                  previewBackdropUrl ? (
                    <img
                      src={previewBackdropUrl}
                      alt="Timeline Preview"
                      className="absolute inset-0 w-full h-full object-cover opacity-75"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-slate-900 to-black" />
                  )
                )}

                {/* Live Video Frame Canvas */}
                <canvas
                  ref={previewCanvasRef}
                  width={256}
                  height={144}
                  className="absolute inset-0 w-full h-full object-cover"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/30" />

                {/* Top Info Bar */}
                <div className="absolute top-1.5 left-2 right-2 flex items-center justify-between text-[10px] text-white/80 font-bold drop-shadow">
                  <span className="truncate max-w-[120px]">{isTV ? `S${season} · E${episode}` : title}</span>
                  <span className="tabular-nums font-mono text-[9px] bg-black/70 px-1.5 py-0.5 rounded text-white/90">
                    {Math.floor(hoverTime / 60)}m {Math.floor(hoverTime % 60)}s
                  </span>
                </div>

                {/* Bottom Time Pill */}
                <div className="absolute bottom-1.5 inset-x-2 flex items-center justify-center">
                  <span className="bg-black/90 border border-white/25 text-white font-mono font-bold text-xs px-2.5 py-0.5 rounded-lg shadow-lg tabular-nums">
                    {formatTime(hoverTime)}
                  </span>
                </div>
              </div>

              {/* Downward Pointer Caret */}
              <div className="w-2.5 h-2.5 bg-black border-r-2 border-b-2 border-white/20 transform rotate-45 -mt-1.5 shadow-lg" />
            </div>
          )}

          {/* Rail Background */}
          <div className="w-full h-1 group-hover:h-2 bg-white/20 rounded-full overflow-hidden transition-all duration-150 relative">
            {/* Buffered Bar */}
            <div
              className="absolute top-0 bottom-0 left-0 bg-white/30 rounded-full transition-all duration-200"
              style={{ width: `${bufferedPercent}%` }}
            />
            {/* Active Progress Bar */}
            <div
              className="absolute top-0 bottom-0 left-0 bg-[var(--brand-blue)] rounded-full transition-all duration-75"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Scrubber Thumb */}
          <div
            className={`absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md transform -translate-x-1/2 transition-transform duration-100 ${
              isScrubbing ? 'scale-125' : 'group-hover:scale-110 opacity-0 group-hover:opacity-100'
            }`}
            style={{ left: `${progressPercent}%` }}
          />
        </div>

        {/* Controls Toolbar */}
        <div className="flex items-center justify-between gap-3">
          {/* Left: Playback & Volume */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer"
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current translate-x-0.5" />}
            </button>

            <button
              type="button"
              onClick={() => skip(-10)}
              aria-label="Skip backward 10 seconds"
              className="w-9 h-9 rounded-lg hover:bg-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => skip(10)}
              aria-label="Skip forward 10 seconds"
              className="w-9 h-9 rounded-lg hover:bg-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            {/* Volume Control */}
            <div
              className="flex items-center gap-1.5 group/vol"
              onMouseEnter={() => setIsHoveringVolume(true)}
              onMouseLeave={() => setIsHoveringVolume(false)}
              onWheel={(e) => {
                e.stopPropagation();
                changeVolume(e.deltaY < 0 ? 0.05 : -0.05);
              }}
            >
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
                className="w-9 h-9 rounded-lg hover:bg-white/10 active:scale-95 text-white/85 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : volume < 0.5 ? (
                  <Volume1 className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              {(() => {
                const effectiveVol = isMuted ? 0 : volume;
                const volPct = Math.round(effectiveVol * 100);
                const activeVol = isHoveringVolume || isDraggingVolume;
                return (
                  <div
                    ref={volumeTrackRef}
                    role="slider"
                    tabIndex={0}
                    aria-label="Volume"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={volPct}
                    onPointerDown={handleVolumePointerDown}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                        e.preventDefault();
                        changeVolume(0.05);
                      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        changeVolume(-0.05);
                      }
                    }}
                    className="relative w-16 sm:w-24 h-8 flex items-center cursor-pointer touch-none select-none focus:outline-none"
                  >
                    {activeVol && (
                      <div
                        className="absolute -top-6 -translate-x-1/2 px-1.5 py-0.5 rounded bg-black/90 border border-white/15 text-[10px] font-mono font-bold text-white tabular-nums pointer-events-none shadow-lg"
                        style={{ left: `${volPct}%` }}
                      >
                        {volPct}%
                      </div>
                    )}
                    <div
                      className={`w-full rounded-full bg-white/20 overflow-hidden transition-[height] duration-150 ${
                        activeVol ? 'h-1.5' : 'h-1'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full ${
                          isMuted || volume === 0 ? 'bg-white/40' : 'bg-white group-hover/vol:bg-[var(--brand-blue)]'
                        }`}
                        style={{ width: `${volPct}%` }}
                      />
                    </div>
                    <div
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white shadow-md pointer-events-none transition-transform duration-150 ${
                        isDraggingVolume
                          ? 'w-3.5 h-3.5 scale-110 ring-4 ring-white/25'
                          : isHoveringVolume
                            ? 'w-3 h-3 scale-100'
                            : 'w-2.5 h-2.5 scale-90 opacity-85'
                      }`}
                      style={{ left: `${volPct}%` }}
                    />
                  </div>
                );
              })()}
            </div>

            {/* Time Indicator */}
            <div className="text-xs font-mono tabular-nums text-white/80 flex items-center gap-1">
              <span>{formatTime(currentTime)}</span>
              <span className="text-white/40">/</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Right: Servers, Captions, Settings, Fullscreen */}
          <div className="flex items-center gap-1.5 sm:gap-2 relative">
            {/* Server Switcher Button & Menu */}
            {streams.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowServersMenu((v) => !v);
                    setShowCaptionsMenu(false);
                    setShowSettingsMenu(false);
                  }}
                  aria-label="Switch Movie Server"
                  className="px-2.5 h-9 rounded-lg hover:bg-white/10 text-white/85 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Server className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                  <span className="hidden md:inline max-w-[140px] truncate">{currentStream?.providerName || 'Server'}</span>
                  <span className="text-[10px] font-mono text-white/50 tabular-nums">({streams.length})</span>
                </button>

                {showServersMenu && (
                  <div className="absolute bottom-12 right-0 w-[340px] sm:w-[380px] max-h-[460px] bg-slate-900/98 border border-white/20 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl flex flex-col z-50 overflow-hidden text-xs text-white">
                    <div className="flex items-center justify-between pb-2.5 border-b border-white/10 font-bold">
                      <div className="flex items-center gap-2">
                        <Server className="w-4 h-4 text-[var(--brand-blue)]" />
                        <span>Streaming Servers ({streams.length > 200 ? '200+' : streams.length})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowServersMenu(false);
                            setScanMode('auto');
                            setRetryCount((c) => c + 1);
                          }}
                          className="text-[11px] text-[var(--brand-blue)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Rescan
                        </button>
                      </div>
                    </div>

                    {/* Server Search Input */}
                    <div className="relative mt-2.5">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
                      <input
                        type="text"
                        value={serverSearchQuery}
                        onChange={(e) => setServerSearchQuery(e.target.value)}
                        placeholder="Search 200+ servers by name, cluster..."
                        className="w-full bg-white/[0.07] border border-white/15 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-white/35 focus:outline-none focus:ring-1 focus:ring-[var(--brand-blue)] transition-all"
                      />
                    </div>

                    {/* Category Filter Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto py-2 scrollbar-none text-[11px]">
                      {['all', 'FastCloud', 'Nova', 'Apex', 'Titan', '1080p', '4K'].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setServerCategoryFilter(cat)}
                          className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                            serverCategoryFilter === cat
                              ? 'bg-[var(--brand-blue)] text-white font-bold'
                              : 'bg-white/[0.06] text-white/70 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {cat === 'all' ? `All (${streams.length})` : cat}
                        </button>
                      ))}
                    </div>

                    {/* Filtered 200+ Servers List */}
                    <div className="flex-1 overflow-y-auto mt-1 space-y-1 pr-1 max-h-[300px] scrollbar-thin">
                      {streams
                        .filter((s) => {
                          const query = serverSearchQuery.trim().toLowerCase();
                          const matchesQuery =
                            !query ||
                            s.providerName.toLowerCase().includes(query) ||
                            s.provider.toLowerCase().includes(query) ||
                            (s.quality && s.quality.toLowerCase().includes(query));
                          const matchesCat =
                            serverCategoryFilter === 'all' ||
                            (serverCategoryFilter === '1080p' && s.quality?.includes('1080')) ||
                            (serverCategoryFilter === '4K' && s.quality?.includes('4K')) ||
                            s.providerName.toLowerCase().includes(serverCategoryFilter.toLowerCase());
                          return matchesQuery && matchesCat;
                        })
                        .map((s, idx) => {
                          const isCurrent = currentStream?.provider === s.provider || idx === currentStreamIndex;
                          return (
                            <button
                              key={`${s.provider}-${idx}`}
                              type="button"
                              onClick={() => {
                                const v = videoRef.current;
                                if (v && v.currentTime > 5 && isFinite(v.currentTime)) {
                                  pendingSeekTimeRef.current = v.currentTime;
                                }
                                setCurrentStreamIndex(idx);
                                setShowServersMenu(false);
                                try {
                                  localStorage.setItem(`frosthub_manual_server_${media.id}`, s.provider);
                                } catch {}
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer ${
                                isCurrent ? 'bg-white/15 text-[var(--brand-blue)] font-bold ring-1 ring-[var(--brand-blue)]/40' : 'text-white/80'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate pr-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                                <span className="truncate">{s.providerName}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {s.quality && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/10 text-white/70">
                                    {s.quality}
                                  </span>
                                )}
                                {isCurrent && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Captions Button & Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowCaptionsMenu((v) => !v);
                  setShowSettingsMenu(false);
                  setShowServersMenu(false);
                }}
                aria-label="Subtitles & Captions"
                className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                  selectedCaptionId !== 'off'
                    ? 'bg-[var(--brand-blue)] text-white shadow-md'
                    : 'hover:bg-white/10 text-white/80 hover:text-white'
                }`}
              >
                <Subtitles className="w-4 h-4" />
              </button>

              {/* Captions Modal Dropdown */}
              {showCaptionsMenu && (
                <div className="absolute bottom-12 right-0 w-72 max-h-80 bg-slate-900/95 border border-white/20 rounded-xl p-3 shadow-2xl backdrop-blur-md flex flex-col z-50 overflow-hidden text-xs text-white">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10 font-bold">
                    <span>Subtitles & Captions</span>
                    <div className="flex items-center gap-1">
                      {(['small', 'medium', 'large'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setCaptionFontSize(s)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            captionFontSize === s ? 'bg-[var(--brand-blue)] text-white' : 'text-white/60 hover:text-white'
                          }`}
                        >
                          {s[0].toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto mt-2 space-y-1 pr-1 scrollbar-thin">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCaptionId('off');
                        preferredSubtitleLangRef.current = 'off';
                        setShowCaptionsMenu(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer ${
                        selectedCaptionId === 'off' ? 'bg-white/15 text-[var(--brand-blue)] font-bold' : 'text-white/80'
                      }`}
                    >
                      <span>Off</span>
                      {selectedCaptionId === 'off' && <Check className="w-3.5 h-3.5" />}
                    </button>

                    {captionsList.map((cap) => (
                      <button
                        key={cap.id}
                        type="button"
                        onClick={() => {
                          setSelectedCaptionId(cap.id);
                          preferredSubtitleLangRef.current = cap.lang || 'en';
                          setShowCaptionsMenu(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer ${
                          selectedCaptionId === cap.id ? 'bg-white/15 text-[var(--brand-blue)] font-bold' : 'text-white/80'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="truncate font-medium">{cap.label}</p>
                          {cap.release && <p className="text-[10px] text-white/50 truncate">{cap.release}</p>}
                        </div>
                        {selectedCaptionId === cap.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    ))}

                    {captionsList.length === 0 && (
                      <div className="py-4 text-center text-white/50 text-[11px]">Searching for captions...</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quality / Speed Settings Button & Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowSettingsMenu((v) => !v);
                  setShowCaptionsMenu(false);
                  setShowServersMenu(false);
                }}
                aria-label="Quality and Speed Settings"
                className="w-9 h-9 rounded-lg hover:bg-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>

              {/* Settings Dropdown */}
              {showSettingsMenu && (
                <div className="absolute bottom-12 right-0 w-64 bg-slate-900/95 border border-white/20 rounded-xl p-3 shadow-2xl backdrop-blur-md flex flex-col z-50 text-xs text-white">
                  <div className="font-bold pb-2 border-b border-white/10 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                    <span>Playback Settings</span>
                  </div>

                  {/* Playback Rate */}
                  <div className="mt-2">
                    <p className="text-[10px] text-white/50 uppercase font-bold tracking-wider mb-1">Speed</p>
                    <div className="grid grid-cols-4 gap-1">
                      {[0.75, 1, 1.25, 1.5].map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => handleRateChange(rate)}
                          className={`py-1 rounded font-bold transition-colors cursor-pointer ${
                            playbackRate === rate
                              ? 'bg-[var(--brand-blue)] text-white'
                              : 'bg-white/10 hover:bg-white/20 text-white/80'
                          }`}
                        >
                          {rate}x
                        </button>
                      ))}
                    </div>
                  </div>

                    {/* Resolution Picker */}
                    <div className="mt-3">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-[10px] text-white/50 uppercase font-bold tracking-wider">Resolution</p>
                        {isSwitchingQuality && (
                          <span className="text-[10px] text-[var(--brand-blue)] font-semibold">Switching…</span>
                        )}
                      </div>
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        {(() => {
                          const siblingQualities = currentStream
                            ? streams
                                .map((s, idx) => ({ s, idx }))
                                .filter(
                                  ({ s }) =>
                                    s.provider === currentStream.provider &&
                                    Boolean(s.quality) &&
                                    s.type === currentStream.type
                                )
                            : [];
                          const hasMultiHls = hlsLevels.length > 1;
                          const hasSiblingQualities = !hasMultiHls && siblingQualities.length > 1;

                          if (hasMultiHls) {
                            return (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleQualityChange('auto')}
                                  className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between cursor-pointer ${
                                    selectedQuality === 'auto' ? 'bg-white/15 text-[var(--brand-blue)] font-bold' : 'hover:bg-white/10'
                                  }`}
                                >
                                  <span>{detectedHeight && detectedHeight > 0 ? `Auto (${detectedHeight}p)` : 'Auto'}</span>
                                  {selectedQuality === 'auto' && <Check className="w-3.5 h-3.5" />}
                                </button>
                                {hlsLevels.map((lvl) => (
                                  <button
                                    key={lvl.id}
                                    type="button"
                                    onClick={() => handleQualityChange(lvl.id)}
                                    className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between cursor-pointer ${
                                      selectedQuality === lvl.id ? 'bg-white/15 text-[var(--brand-blue)] font-bold' : 'hover:bg-white/10'
                                    }`}
                                  >
                                    <span>{lvl.height >= 2160 ? `${lvl.height}p (4K)` : `${lvl.height}p`}</span>
                                    {selectedQuality === lvl.id && <Check className="w-3.5 h-3.5" />}
                                  </button>
                                ))}
                              </>
                            );
                          }

                          if (hasSiblingQualities) {
                            return siblingQualities.map(({ s, idx }) => (
                              <button
                                key={`${s.provider}-${s.quality}-${idx}`}
                                type="button"
                                onClick={() => {
                                  const v = videoRef.current;
                                  if (v && v.currentTime > 5 && isFinite(v.currentTime)) {
                                    pendingSeekTimeRef.current = v.currentTime;
                                  }
                                  setCurrentStreamIndex(idx);
                                  setShowSettingsMenu(false);
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between cursor-pointer ${
                                  idx === currentStreamIndex ? 'bg-white/15 text-[var(--brand-blue)] font-bold' : 'hover:bg-white/10'
                                }`}
                              >
                                <span>{s.quality}</span>
                                {idx === currentStreamIndex && <Check className="w-3.5 h-3.5" />}
                              </button>
                            ));
                          }

                          const singleLabel =
                            detectedHeight && detectedHeight > 0
                              ? `${detectedHeight}p (Source)`
                              : currentStream?.quality
                                ? `${currentStream.quality} (Source)`
                                : hlsLevels.length === 1
                                  ? `${hlsLevels[0].height}p (Source)`
                                  : 'Native (Single Quality)';
                          return (
                            <div className="px-2.5 py-1.5 rounded bg-white/10 text-white/80 flex items-center justify-between">
                              <span>{singleLabel}</span>
                              <Check className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                </div>
              )}
            </div>

            {/* Picture-in-Picture */}
            {document.pictureInPictureEnabled && (
              <button
                type="button"
                onClick={() => {
                  const video = videoRef.current;
                  if (!video) return;
                  if (document.pictureInPictureElement) {
                    void document.exitPictureInPicture().catch(() => {});
                  } else {
                    void video.requestPictureInPicture().catch(() => {});
                  }
                }}
                aria-label="Picture-in-Picture"
                className="w-9 h-9 rounded-lg hover:bg-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <svg className="w-4 h-4 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="2">
                  <rect x="2" y="3" width="20" height="14" rx="2" />
                  <rect x="12" y="9" width="8" height="6" rx="1" fill="currentColor" fillOpacity="0.3" />
                </svg>
              </button>
            )}

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="w-9 h-9 rounded-lg hover:bg-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Episodes Picker Modal */}
      {showEpisodesModal && createPortal(
        <div className="fixed inset-0 z-[9999999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-8">
          <div className="bg-[#111318] border border-white/10 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden text-white">
            <div className="p-4 sm:p-6 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-black">{title} - Season {modalSeason}</h2>
                <p className="text-xs text-white/50 mt-0.5">Select an episode to stream</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={modalSeason}
                  onChange={(e) => setModalSeason(Number(e.target.value))}
                  className="bg-black/80 text-white border border-white/20 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none cursor-pointer"
                >
                  {resolvedSeasons.map((s) => (
                    <option key={s.season_number} value={s.season_number}>
                      Season {s.season_number} ({s.episode_count} eps)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowEpisodesModal(false)}
                  aria-label="Close episodes"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 scrollbar-thin">
              {loadingSeasonEpisodes ? (
                <div className="text-center py-12 text-white/50 text-sm">Loading Season {modalSeason} episodes...</div>
              ) : seasonEpisodes.map((ep) => {
                const isCurrent = modalSeason === season && ep.episode_number === episode;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      onSelectSeasonEpisode?.(modalSeason, ep.episode_number);
                      setShowEpisodesModal(false);
                    }}
                    className={`press w-full text-left rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center gap-4 border transition-all cursor-pointer ${
                      isCurrent
                        ? 'bg-[var(--brand-blue)]/20 border-[var(--brand-blue)] shadow-md'
                        : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="relative w-full sm:w-40 aspect-video rounded-lg bg-slate-800 overflow-hidden shrink-0">
                      {ep.still_path ? (
                        <img
                          src={`${IMAGE_BASE_URL}/w300${ep.still_path}`}
                          alt={ep.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/40 text-xs font-semibold">
                          No Thumbnail
                        </div>
                      )}
                      <div className="absolute bottom-2 left-2 bg-black/80 text-white text-[10px] font-bold px-2 py-0.5 rounded tabular-nums">
                        S{modalSeason} · E{ep.episode_number}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold truncate">
                          {ep.episode_number}. {ep.name}
                        </h3>
                        {isCurrent && (
                          <span className="bg-[var(--brand-blue)] text-white text-[10px] font-bold px-2 py-0.5 rounded shrink-0">
                            Playing
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/60 mt-1 line-clamp-2 leading-relaxed">
                        {ep.overview || 'No synopsis available for this episode.'}
                      </p>
                    </div>
                  </button>
                );
              })}
              {!loadingSeasonEpisodes && seasonEpisodes.length === 0 && (
                <div className="text-center py-12 text-white/50 text-sm">No episodes found for Season {modalSeason}.</div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
