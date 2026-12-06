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
  Download,
  X,
  SkipForward,
  SkipBack,
  Check,
  AlertCircle,
  Loader2,
  Sliders,
  Tv,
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
  onClose,
  onNextEpisode,
  onPrevEpisode,
  onSelectSeasonEpisode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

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

  // Stream status & failover
  const [status, setStatus] = useState<'loading' | 'playing' | 'error'>('loading');
  const [statusMessage, setStatusMessage] = useState('Initializing movie stream...');
  const [selectedProvider, setSelectedProvider] = useState<string>('');
  const [streams, setStreams] = useState<ResolvedMovieStream[]>([]);
  const [currentStreamIndex, setCurrentStreamIndex] = useState(0);
  const [retryCount, setRetryCount] = useState(0);

  // Quality levels
  const [hlsLevels, setHlsLevels] = useState<Array<{ id: number; height: number; bitrate: number }>>([]);
  const [selectedQuality, setSelectedQuality] = useState<number | 'auto'>('auto');

  // Captions & Subtitles
  const [captionsList, setCaptionsList] = useState<MovieCaption[]>([]);
  const [selectedCaptionId, setSelectedCaptionId] = useState<string>('off');
  const [captionCues, setCaptionCues] = useState<ParsedCue[]>([]);
  const [activeCueText, setActiveCueText] = useState<string | null>(null);
  const [captionFontSize, setCaptionFontSize] = useState<'small' | 'medium' | 'large'>('medium');

  // Menus & Dialogs
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showCaptionsMenu, setShowCaptionsMenu] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [downloadToast, setDownloadToast] = useState<string | null>(null);

  // Scrubbing & Hover preview
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverPosition, setHoverPosition] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<number>(0);

  // Continue Watching toast
  const [resumeToast, setResumeToast] = useState<{ time: number } | null>(null);
  const initialResumeHandled = useRef(false);
  const lastSavedTime = useRef(0);

  const [seasonEpisodes, setSeasonEpisodes] = useState<TMDBEpisode[]>([]);
  const [modalSeason, setModalSeason] = useState<number>(season);
  const [loadingSeasonEpisodes, setLoadingSeasonEpisodes] = useState(false);
  const [showEpisodesModal, setShowEpisodesModal] = useState(false);

  useEffect(() => {
    setModalSeason(season);
  }, [season]);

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

  const title = media.title || media.name || 'Untitled';
  const currentStream = streams[currentStreamIndex];

  // ---------- Control visibility timer ----------
  const triggerActivity = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) {
      window.clearTimeout(controlsTimeoutRef.current);
    }
    if (isPlaying) {
      controlsTimeoutRef.current = window.setTimeout(() => {
        setShowControls(false);
        setShowSettingsMenu(false);
        setShowCaptionsMenu(false);
        setShowDownloadMenu(false);
      }, 2800);
    }
  }, [isPlaying]);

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
          if (showSettingsMenu || showCaptionsMenu || showDownloadMenu) {
            setShowSettingsMenu(false);
            setShowCaptionsMenu(false);
            setShowDownloadMenu(false);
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

  // ---------- Load Subtitles from Engine ----------
  useEffect(() => {
    let cancelled = false;
    const subUrl = isTV
      ? `/api/movie-server/subtitles/tv/${media.id}/${season}/${episode}`
      : `/api/movie-server/subtitles/movie/${media.id}`;

    fetch(subUrl)
      .then((r) => (r.ok ? r.json() : { captions: [] }))
      .then((data: { captions?: MovieCaption[] }) => {
        if (cancelled) return;
        const apiCaps = Array.isArray(data.captions) ? data.captions : [];
        setCaptionsList((prev) => {
          const knownUrls = new Set(apiCaps.map((c) => c.url));
          const streamCaps = prev.filter((c) => !knownUrls.has(c.url));
          return [...apiCaps, ...streamCaps];
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [media.id, isTV, season, episode]);

  // ---------- Stream Resolver & Auto-Failover ----------
  useEffect(() => {
    let cancelled = false;
    const abortCtrl = new AbortController();
    initialResumeHandled.current = false;
    setStatus('loading');

    const providers = [
      '500+ MegaMirrors',
      'CineSrc',
      'Hexa',
      'VidLink',
      'XPass',
      'VidSrc',
      'VidRock',
      'VidZee',
      '2Embed',
      'VidNest',
      'VixSrc',
      'VidSpark',
      'VidPrime',
      'VidFast',
      'VidCore',
      'VidUp',
    ];
    let pIdx = 0;
    setStatusMessage(`Initializing movie stream servers...`);
    const interval = window.setInterval(() => {
      if (cancelled) return;
      pIdx = (pIdx + 1) % providers.length;
      const provider = providers[pIdx];
      // Show provider name with quality indicator if available
      setStatusMessage(`Trying: ${provider} ${retryCount > 0 ? '(refresh)' : ''}`);
    }, 900);

    const streamUrl = isTV
      ? `/api/movie-server/stream/tv/${media.id}/${season}/${episode}${retryCount > 0 ? '?refresh=1' : ''}`
      : `/api/movie-server/stream/movie/${media.id}${retryCount > 0 ? '?refresh=1' : ''}`;

    fetch(streamUrl, { signal: abortCtrl.signal })
      .then((r) => {
        window.clearInterval(interval);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<{ streams?: ResolvedMovieStream[] }>;
      })
      .then((data) => {
        window.clearInterval(interval);
        if (cancelled) return;
        const list = Array.isArray(data.streams) ? data.streams : [];
        if (!list.length) {
          setStatus('error');
          setStatusMessage('Stream unavailable right now. Please try again.');
          return;
        }
        setStreams(list);
        setCurrentStreamIndex(0);

        // Harvest any provider-bundled caption tracks
        const extraCaps: MovieCaption[] = [];
        for (const s of list) {
          if (Array.isArray(s.captions)) {
            extraCaps.push(...s.captions);
          }
        }
        if (extraCaps.length) {
          setCaptionsList((prev) => {
            const seen = new Set(prev.map((c) => c.url));
            const fresh = extraCaps.filter((c) => !seen.has(c.url));
            return [...prev, ...fresh];
          });
        }
      })
      .catch((err) => {
        window.clearInterval(interval);
        if (cancelled || err?.name === 'AbortError') return;
        setStatus('error');
        setStatusMessage('Stream unavailable right now. Please try again.');
      });

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      abortCtrl.abort();
    };
  }, [media.id, isTV, season, episode, retryCount]);

  // ---------- Mount and Play Stream Index ----------
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !streams.length) return;

    let cancelled = false;
    let stallTimer: number | null = null;
    const stream = streams[currentStreamIndex];
    if (!stream) {
      setStatus('error');
      setStatusMessage('Stream unavailable right now. Please try again.');
      return;
    }

    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {}
      hlsRef.current = null;
    }
    video.pause();
    video.removeAttribute('src');
    video.load();

    setStatus('loading');
    const qualityBadge = stream.quality ? ` (${stream.quality})` : '';
    setStatusMessage(`Connecting to ${stream.providerName}${qualityBadge}...`);

    const failoverToNext = () => {
      if (cancelled) return;
      if (stallTimer) clearTimeout(stallTimer);
      const nextIdx = currentStreamIndex + 1;
      if (nextIdx < streams.length) {
        setCurrentStreamIndex(nextIdx);
      } else {
        setStatus('error');
        setStatusMessage('Stream unavailable right now. Please try again.');
      }
    };

    stallTimer = window.setTimeout(failoverToNext, 14000);

    const onPlaying = () => {
      if (cancelled) return;
      if (stallTimer) clearTimeout(stallTimer);
      setStatus('playing');
      setIsPlaying(true);

      // Check Saved Continue Watching Progress
      if (!initialResumeHandled.current) {
        initialResumeHandled.current = true;
        const saved = watchHistoryService.get(media.id, isTV ? 'tv' : 'movie', season, episode);
        if (saved && saved.currentTime > 5 && isFinite(saved.duration) && saved.currentTime < saved.duration - 15) {
          video.currentTime = saved.currentTime;
          setResumeToast({ time: saved.currentTime });
          setTimeout(() => setResumeToast(null), 5000);
        }
      }
    };

    const onError = () => {
      failoverToNext();
    };

    video.addEventListener('playing', onPlaying, { once: true });
    video.addEventListener('error', onError, { once: true });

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
        });
        hlsRef.current = hls;
        hls.loadSource(proxied);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, (_ev, data) => {
          if (cancelled) return;
          const levels = data.levels.map((lvl, idx) => ({
            id: idx,
            height: lvl.height,
            bitrate: lvl.bitrate,
          }));
          setHlsLevels(levels);
          void video.play().catch(() => {});
        });

        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_ev, data) => {
          if (cancelled || !Array.isArray(data.audioTracks) || data.audioTracks.length <= 1) return;
          const isBadLang = (lang?: string, name?: string) =>
            /^(zh|zho|chi|cmn|yue|es|spa|fr|fra|fre|de|deu|ger|hi|hin|ja|jpn|ko|kor|ru|rus|pt|por|ar|ara|it|ita|tr|tur|vi|vie)/i.test((lang || '').trim()) ||
            /\b(chinese|mandarin|cantonese|pinyin|taiwanese|spanish|french|german|hindi|japanese|korean|russian|portuguese|arabic|italian)\b/i.test((name || '').trim());
          const enIdx = data.audioTracks.findIndex(
            (t) => /^(en|eng|english)$/i.test((t.lang || '').trim()) || /\b(english|original)\b/i.test(t.name || '')
          );
          if (enIdx >= 0 && hls.audioTrack !== enIdx) {
            hls.audioTrack = enIdx;
          } else {
            const safeIdx = data.audioTracks.findIndex((t) => !isBadLang(t.lang, t.name));
            if (safeIdx >= 0 && hls.audioTrack !== safeIdx && isBadLang(data.audioTracks[hls.audioTrack]?.lang, data.audioTracks[hls.audioTrack]?.name)) {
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
          if (data.fatal) {
            failoverToNext();
          }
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
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('error', onError);
    };
  }, [currentStreamIndex, streams, media.id, isTV, season, episode]);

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

    const cur = video.currentTime;
    setCurrentTime(cur);

    // Sync active subtitle cue
    if (captionCues.length > 0) {
      const active = captionCues.find((c) => cur >= c.start && cur <= c.end);
      setActiveCueText(active ? active.text : null);
    } else if (activeCueText) {
      setActiveCueText(null);
    }

    // Save Progress every 2.5 seconds
    if (video.duration && isFinite(video.duration) && Math.abs(cur - lastSavedTime.current) > 2.5) {
      lastSavedTime.current = cur;
      watchHistoryService.saveProgress(media, cur, video.duration, isTV, season, episode);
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
    if (isFinite(video.duration)) {
      setDuration(video.duration);
      if (!initialResumeHandled.current) {
        const saved = watchHistoryService.get(media.id, isTV ? 'tv' : 'movie', season, episode);
        if (saved && saved.currentTime > 5 && isFinite(saved.duration) && saved.currentTime < (video.duration || saved.duration) - 15) {
          initialResumeHandled.current = true;
          try {
            video.currentTime = saved.currentTime;
          } catch {}
          setResumeToast({ time: saved.currentTime });
          setTimeout(() => setResumeToast(null), 5000);
        }
      }
    }
  };

  // Save Progress on pause
  const handlePause = () => {
    setIsPlaying(false);
    const video = videoRef.current;
    if (video && video.duration && isFinite(video.duration)) {
      watchHistoryService.saveProgress(media, video.currentTime, video.duration, isTV, season, episode);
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
    video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + delta));
  };

  const changeVolume = (delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Math.max(0, Math.min(1, (video.muted ? 0 : video.volume) + delta));
    video.muted = false;
    video.volume = next;
    setVolume(next);
    setIsMuted(next === 0);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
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
    } else if (captionsList.length > 0) {
      setSelectedCaptionId(captionsList[0].id);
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
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelId === 'auto' ? -1 : levelId;
    }
    setSelectedQuality(levelId);
    setShowSettingsMenu(false);
  };

  // ---------- Download Handler ----------
  const triggerDownload = (quality?: string) => {
    if (!currentStream) return;
    const epTitle = isTV ? `${title}_S${season.toString().padStart(2, '0')}E${episode.toString().padStart(2, '0')}` : title;
    let dlUrl = `/api/movie-server/download?url=${encodeURIComponent(currentStream.url)}&type=${encodeURIComponent(currentStream.type || 'hls')}&title=${encodeURIComponent(epTitle)}`;
    if (quality && quality !== 'auto') {
      dlUrl += `&quality=${encodeURIComponent(quality)}`;
    }
    if (currentStream.headers && Object.keys(currentStream.headers).length > 0) {
      dlUrl += `&headers=${encodeURIComponent(JSON.stringify(currentStream.headers))}`;
    }
    const otherStreams = streams.filter((s) => s.url !== currentStream.url).slice(0, 4);
    if (otherStreams.length > 0) {
      dlUrl += `&altUrls=${encodeURIComponent(
        JSON.stringify(
          otherStreams.map((s) => ({
            url: s.url,
            type: s.type,
            headers: s.headers,
          }))
        )
      )}`;
    }

    setDownloadToast(`Starting ${quality ? quality.toUpperCase() : 'MP4'} download...`);
    setShowDownloadMenu(false);
    setTimeout(() => setDownloadToast(null), 4000);

    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = `${epTitle}.mp4`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // ---------- Timeline Scrubbing ----------
  const handleTimelineMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const target = pos * duration;
    if (videoRef.current) videoRef.current.currentTime = target;
    setCurrentTime(target);
    setIsScrubbing(true);

    const onMouseMove = (moveEvent: MouseEvent) => {
      const p = Math.max(0, Math.min(1, (moveEvent.clientX - rect.left) / rect.width));
      const t = p * duration;
      if (videoRef.current) videoRef.current.currentTime = t;
      setCurrentTime(t);
    };

    const onMouseUp = () => {
      setIsScrubbing(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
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
            onClick={onClose}
            aria-label="Back to browse"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-white truncate drop-shadow">{title}</h1>
            {isTV && (
              <p className="text-xs text-[var(--brand-blue)] font-semibold tabular-nums">
                Season {season} · Episode {episode}
              </p>
            )}
          </div>
        </div>

        {/* TV Episode Selector */}
        {isTV && (
          <div className="flex items-center gap-2 shrink-0">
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
              onClick={onPrevEpisode}
              disabled={season === 1 && episode === 1}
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
              {Array.from({ length: Math.max(1, totalSeasons) }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  S{i + 1}
                </option>
              ))}
            </select>

            <select
              value={episode}
              onChange={(e) => onSelectSeasonEpisode?.(season, Number(e.target.value))}
              className="bg-black/80 text-[var(--brand-blue)] border border-white/20 rounded-lg px-2 py-1.5 text-xs font-bold focus:outline-none"
            >
              {Array.from({ length: Math.max(1, episodeCount) }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  E{i + 1}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onNextEpisode}
              disabled={season === totalSeasons && episode === episodeCount}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer transition-all"
            >
              <span className="hidden sm:inline">Next</span>
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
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
          onPlay={() => setIsPlaying(true)}
          onPause={handlePause}
          className="w-full h-full object-contain pointer-events-none"
        />

        {/* Center Playback Indicator (when clicked) */}
        {!isPlaying && status === 'playing' && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-black/60 border border-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-2xl transition-transform transform scale-100">
              <Play className="w-8 h-8 sm:w-10 sm:h-10 fill-current translate-x-1" />
            </div>
          </div>
        )}

        {/* Loading Spinner & Status */}
        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 gap-3 pointer-events-none px-4 text-center z-20">
            <Loader2 className="w-10 h-10 text-[var(--brand-blue)] animate-spin" />
            <p className="text-sm font-semibold text-white/90 drop-shadow">{statusMessage}</p>
          </div>
        )}

        {/* Error Screen with Retry */}
        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 gap-4 px-6 text-center z-20">
            <AlertCircle className="w-12 h-12 text-rose-500" />
            <p className="text-sm sm:text-base font-semibold text-white/90 max-w-md">{statusMessage}</p>
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="press inline-flex items-center gap-2 rounded-xl bg-[var(--brand-blue)] px-6 py-2.5 text-xs font-bold text-white hover:bg-[var(--brand-blue-hover)] transition-all cursor-pointer shadow-lg"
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
                watchHistoryService.saveProgress(media, 0, duration, isTV, season, episode);
              }}
              className="text-[var(--brand-blue)] hover:underline font-bold"
            >
              Start over
            </button>
          </div>
        )}

        {/* Download Feedback Toast */}
        {downloadToast && (
          <div className="absolute top-16 right-6 z-40 bg-[var(--brand-blue)] text-white font-semibold rounded-xl px-4 py-2 text-xs shadow-xl flex items-center gap-2 animate-bounce">
            <Download className="w-4 h-4" />
            {downloadToast}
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
          className="relative w-full h-4 flex items-center cursor-pointer group"
          onMouseDown={handleTimelineMouseDown}
          onMouseMove={handleTimelineMouseMove}
          onMouseLeave={() => setHoverPosition(null)}
        >
          {/* Hover Time Tooltip */}
          {hoverPosition !== null && duration > 0 && (
            <div
              className="absolute -top-7 -translate-x-1/2 bg-black/90 border border-white/20 rounded px-1.5 py-0.5 text-[10px] font-mono font-bold text-white pointer-events-none tabular-nums shadow-lg"
              style={{ left: `${hoverPosition}%` }}
            >
              {formatTime(hoverTime)}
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

            {/* Volume */}
            <div className="flex items-center gap-1.5 group/vol">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="w-9 h-9 rounded-lg hover:bg-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : volume < 0.5 ? (
                  <Volume1 className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (videoRef.current) {
                    videoRef.current.muted = false;
                    videoRef.current.volume = val;
                  }
                  setVolume(val);
                  setIsMuted(val === 0);
                }}
                className="w-0 group-hover/vol:w-16 sm:group-hover/vol:w-20 transition-all duration-200 accent-[var(--brand-blue)] cursor-pointer h-1.5 bg-white/20 rounded-lg"
              />
            </div>

            {/* Time Indicator */}
            <div className="text-xs font-mono tabular-nums text-white/80 flex items-center gap-1">
              <span>{formatTime(currentTime)}</span>
              <span className="text-white/40">/</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Right: Captions, Settings, Download, Fullscreen */}
          <div className="flex items-center gap-1.5 sm:gap-2 relative">
            {/* Captions Button & Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowCaptionsMenu((v) => !v);
                  setShowSettingsMenu(false);
                  setShowDownloadMenu(false);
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

            {/* Offline Download Button & Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowDownloadMenu((v) => !v);
                  setShowSettingsMenu(false);
                  setShowCaptionsMenu(false);
                }}
                aria-label="Download offline stream"
                className="w-9 h-9 rounded-lg hover:bg-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>

              {/* Download Menu Dropdown */}
              {showDownloadMenu && (
                <div className="absolute bottom-12 right-0 w-64 bg-slate-900/95 border border-white/20 rounded-xl p-3 shadow-2xl backdrop-blur-md flex flex-col z-50 text-xs text-white">
                  <div className="pb-2 border-b border-white/10 font-bold flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                    <span>Download MP4 for Offline</span>
                  </div>
                  <div className="mt-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => triggerDownload('1080p')}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold">1080p FHD (High Quality)</span>
                      <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-white/70">MP4</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDownload('720p')}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold">720p HD (Balanced)</span>
                      <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-white/70">MP4</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDownload('480p')}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold">480p SD (Data Saver)</span>
                      <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-white/70">MP4</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDownload('auto')}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 transition-colors flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold">Original Stream / Best</span>
                      <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-white/70">MP4</span>
                    </button>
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
                  setShowDownloadMenu(false);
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

                  {/* Stream Servers Switcher */}
                  {streams.length > 0 && (
                    <div className="mt-3">
                      <p className="text-[10px] text-white/50 uppercase font-bold tracking-wider mb-1">Server ({streams.length})</p>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {streams.map((srv, idx) => (
                          <button
                            key={`${srv.provider}-${idx}`}
                            type="button"
                            onClick={() => {
                              setCurrentStreamIndex(idx);
                              setShowSettingsMenu(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between cursor-pointer ${
                              currentStreamIndex === idx ? 'bg-white/15 text-[var(--brand-blue)] font-bold' : 'hover:bg-white/10'
                            }`}
                          >
                            <span className="truncate pr-2">{srv.providerName}{srv.quality ? ` · ${srv.quality}` : ''}</span>
                            {currentStreamIndex === idx && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* HLS Stream Quality Level */}
                  {hlsLevels.length > 0 && (
                    <div className="mt-3">
                      <p className="text-[10px] text-white/50 uppercase font-bold tracking-wider mb-1">Resolution</p>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        <button
                          type="button"
                          onClick={() => handleQualityChange('auto')}
                          className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between cursor-pointer ${
                            selectedQuality === 'auto' ? 'bg-white/15 text-[var(--brand-blue)] font-bold' : 'hover:bg-white/10'
                          }`}
                        >
                          <span>Auto</span>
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
                            <span>{lvl.height}p</span>
                            {selectedQuality === lvl.id && <Check className="w-3.5 h-3.5" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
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
                  {Array.from({ length: Math.max(1, totalSeasons) }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      Season {i + 1}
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
