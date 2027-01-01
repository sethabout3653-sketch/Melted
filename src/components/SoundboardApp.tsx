import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AudioWaveform,
  Clock,
  Download,
  Film,
  Flame,
  Gamepad2,
  Heart,
  Landmark,
  Laugh,
  Loader2,
  Medal,
  MessageSquareQuote,
  Music2,
  Phone,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Square,
  TrendingUp,
  Trophy,
  Tv,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { Switch } from './ui/switch';
import { Slider } from './animate-ui/slider';
import { Magnetic, ShimmeringText } from './animate-ui';
import { cn } from '../lib/utils';

export interface SoundboardItem {
  id: string;
  title: string;
  audioPath: string;
  playUrl: string;
  color: string;
}

interface BrowsePayload {
  items: SoundboardItem[];
  page: number;
  hasMore: boolean;
  category: string;
  query: string;
}

interface SoundboardAppProps {
  reloadNonce?: number;
}

interface CategoryDef {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  activeBg: string;
}

const BUTTON_LOGO_SRC = '/assets/myinstants-button-logo.png';
const FAVORITES_STORAGE_KEY = 'frosthub_soundboard_favorites_v1';
const VOLUME_STORAGE_KEY = 'frosthub_soundboard_volume_v1';
const OVERLAP_STORAGE_KEY = 'frosthub_soundboard_overlap_v1';
const MAX_DECODED_BUFFERS = 250;

let sharedSoundboardCtx: AudioContext | null = null;
const soundBufferCache = new Map<string, AudioBuffer>();
const soundBlobUrlCache = new Map<string, string>();
const soundBufferInflight = new Map<string, Promise<AudioBuffer | null>>();

function getSoundboardAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedSoundboardCtx || sharedSoundboardCtx.state === 'closed') {
    sharedSoundboardCtx = new AudioCtx();
  }
  if (sharedSoundboardCtx.state === 'suspended') {
    sharedSoundboardCtx.resume().catch(() => {});
  }
  return sharedSoundboardCtx;
}

function setCachedBlobUrl(audioPath: string, blobUrl: string): void {
  if (soundBlobUrlCache.has(audioPath)) return;
  soundBlobUrlCache.set(audioPath, blobUrl);
  while (soundBlobUrlCache.size > MAX_DECODED_BUFFERS) {
    const oldest = soundBlobUrlCache.keys().next().value;
    if (oldest === undefined) break;
    const oldUrl = soundBlobUrlCache.get(oldest);
    soundBlobUrlCache.delete(oldest);
    if (oldUrl) {
      try { URL.revokeObjectURL(oldUrl); } catch {}
    }
  }
}

function setCachedSoundBuffer(audioPath: string, buffer: AudioBuffer): void {
  if (soundBufferCache.has(audioPath)) soundBufferCache.delete(audioPath);
  soundBufferCache.set(audioPath, buffer);
  while (soundBufferCache.size > MAX_DECODED_BUFFERS) {
    const oldest = soundBufferCache.keys().next().value;
    if (oldest === undefined) break;
    soundBufferCache.delete(oldest);
  }
}

function preloadSoundClip(audioPath: string, url: string): Promise<AudioBuffer | null> {
  const existing = soundBufferCache.get(audioPath);
  if (existing) return Promise.resolve(existing);
  const pending = soundBufferInflight.get(audioPath);
  if (pending) return pending;

  const task = (async (): Promise<AudioBuffer | null> => {
    try {
      let res = await fetch(url);
      if (!res.ok) {
        res = await fetch(url);
      }
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || 'audio/mpeg';
      const arr = await res.arrayBuffer();
      if (!arr || arr.byteLength === 0) return null;
      try {
        setCachedBlobUrl(audioPath, URL.createObjectURL(new Blob([arr], { type: contentType })));
      } catch {}
      const ctx = getSoundboardAudioCtx();
      if (!ctx) return null;
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      setCachedSoundBuffer(audioPath, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      soundBufferInflight.delete(audioPath);
    }
  })();

  soundBufferInflight.set(audioPath, task);
  return task;
}

const CATEGORIES: CategoryDef[] = [
  { id: 'trending', label: 'Trending', icon: Flame, activeBg: '#EF4444' },
  { id: 'favorites', label: 'Favorites', icon: Heart, activeBg: '#EC4899' },
  { id: 'best', label: 'All-time best', icon: Trophy, activeBg: '#F59E0B' },
  { id: 'recent', label: 'Newest', icon: Clock, activeBg: '#0EA5E9' },
  { id: 'memes', label: 'Memes', icon: Laugh, activeBg: '#8B5CF6' },
  { id: 'sound-effects', label: 'Sound effects', icon: AudioWaveform, activeBg: '#14B8A6' },
  { id: 'games', label: 'Games', icon: Gamepad2, activeBg: '#2563EB' },
  { id: 'movies', label: 'Movies', icon: Film, activeBg: '#475569' },
  { id: 'music', label: 'Music', icon: Music2, activeBg: '#6366F1' },
  { id: 'reactions', label: 'Reactions', icon: MessageSquareQuote, activeBg: '#F97316' },
  { id: 'anime', label: 'Anime', icon: Sparkles, activeBg: '#D946EF' },
  { id: 'tiktok', label: 'TikTok', icon: Video, activeBg: '#111827' },
  { id: 'viral', label: 'Viral', icon: TrendingUp, activeBg: '#E11D48' },
  { id: 'sports', label: 'Sports', icon: Medal, activeBg: '#16A34A' },
  { id: 'pranks', label: 'Pranks', icon: Zap, activeBg: '#EAB308' },
  { id: 'television', label: 'TV', icon: Tv, activeBg: '#0284C7' },
  { id: 'politics', label: 'Politics', icon: Landmark, activeBg: '#64748B' },
  { id: 'whatsapp', label: 'WhatsApp', icon: Phone, activeBg: '#22C55E' },
];

// Curated lively palette of hue-rotations relative to the red MyInstants button logo
interface ButtonColorPreset {
  hex: string;
  filter: string;
}

const RAINBOW_PRESETS: ButtonColorPreset[] = [
  { hex: '#EF4444', filter: 'hue-rotate(0deg) saturate(1.08) brightness(1)' },       // Red
  { hex: '#F97316', filter: 'hue-rotate(24deg) saturate(1.12) brightness(1.04)' },   // Orange
  { hex: '#EAB308', filter: 'hue-rotate(48deg) saturate(1.18) brightness(1.16)' },   // Yellow
  { hex: '#84CC16', filter: 'hue-rotate(84deg) saturate(1.05) brightness(1.05)' },   // Lime
  { hex: '#22C55E', filter: 'hue-rotate(122deg) saturate(0.96) brightness(0.98)' },  // Green
  { hex: '#14B8A6', filter: 'hue-rotate(168deg) saturate(0.98) brightness(0.98)' },  // Teal
  { hex: '#0EA5E9', filter: 'hue-rotate(196deg) saturate(1.08) brightness(1.04)' },  // Sky Blue
  { hex: '#3B82F6', filter: 'hue-rotate(218deg) saturate(1.12) brightness(1.02)' },  // Blue
  { hex: '#6366F1', filter: 'hue-rotate(246deg) saturate(1.06) brightness(1.02)' },  // Indigo
  { hex: '#A855F7', filter: 'hue-rotate(274deg) saturate(1.08) brightness(1.05)' },  // Purple
  { hex: '#EC4899', filter: 'hue-rotate(316deg) saturate(1.08) brightness(1.04)' },  // Hot Pink
];

function isValidHexColor(color: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(color);
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const safe = isValidHexColor(hex) ? hex : '#EF4444';
  const r = Number.parseInt(safe.slice(1, 3), 16) / 255;
  const g = Number.parseInt(safe.slice(3, 5), 16) / 255;
  const b = Number.parseInt(safe.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

function getButtonVisual(item: SoundboardItem, index: number): { hex: string; filter: string } {
  const preset = RAINBOW_PRESETS[(hashString(item.audioPath) + index) % RAINBOW_PRESETS.length];
  const raw = (item.color || '').toUpperCase();

  // Plain red duplicates & monochrome/too-pale colors get spread cleanly across vibrant hues
  if (
    !isValidHexColor(raw) ||
    raw === '#FF0000' ||
    raw === '#000000' ||
    raw === '#FFFFFF'
  ) {
    return preset;
  }

  const { h, s, l } = hexToHsl(raw);
  if (s < 0.28 || l < 0.14 || l > 0.88) {
    return preset;
  }

  // Keep vivid real MyInstants colors while shifting the red logo smoothly to match their hue
  const roundedHue = Math.round(h);
  const brightness = l > 0.62 ? 1.12 : l < 0.34 ? 0.92 : 1.02;
  const saturate = Math.max(0.9, Math.min(1.25, 0.8 + s * 0.45));
  return {
    hex: raw,
    filter: `hue-rotate(${roundedHue}deg) saturate(${saturate.toFixed(2)}) brightness(${brightness.toFixed(2)})`,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const safe = isValidHexColor(hex) ? hex : '#EF4444';
  const num = Number.parseInt(safe.slice(1), 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getSafePlayUrl(audioPath: string): string {
  return `/api/soundboard/audio?path=${encodeURIComponent(audioPath)}`;
}

function loadFavorites(): SoundboardItem[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: SoundboardItem[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const audioPath = typeof item.audioPath === 'string' ? item.audioPath.trim() : '';
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      if (!audioPath.startsWith('/media/sounds/') || !title || seen.has(audioPath)) continue;
      seen.add(audioPath);
      const color = typeof item.color === 'string' && isValidHexColor(item.color) ? item.color : '#EF4444';
      valid.push({
        id: typeof item.id === 'string' && item.id ? item.id : audioPath,
        title,
        audioPath,
        playUrl: getSafePlayUrl(audioPath),
        color,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

function loadInitialVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) return 85;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 85;
  } catch {
    return 85;
  }
}

function loadInitialOverlap(): boolean {
  try {
    const raw = localStorage.getItem(OVERLAP_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export const SoundboardApp: React.FC<SoundboardAppProps> = React.memo(({ reloadNonce = 0 }) => {
  const [activeCategory, setActiveCategory] = useState<string>('trending');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');

  const [items, setItems] = useState<SoundboardItem[]>([]);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const [favorites, setFavorites] = useState<SoundboardItem[]>(() => loadFavorites());
  const [overlap, setOverlap] = useState<boolean>(() => loadInitialOverlap());
  const [volume, setVolume] = useState<number>(() => loadInitialVolume());
  const [muted, setMuted] = useState<boolean>(false);

  const [playingCounts, setPlayingCounts] = useState<Record<string, number>>({});
  const [loadingPaths, setLoadingPaths] = useState<Record<string, number>>({});
  const [pressedMap, setPressedMap] = useState<Record<string, number>>({});
  const [lastPlayedTitle, setLastPlayedTitle] = useState<string>('');
  const [lastPlayedColor, setLastPlayedColor] = useState<string>('#EF4444');

  const activeAudioRef = useRef<
    Map<
      string,
      {
        audio?: HTMLAudioElement;
        source?: AudioBufferSourceNode;
        gain?: GainNode;
        audioPath: string;
      }
    >
  >(new Map());
  const playIdRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  const favoriteSet = useMemo(
    () => new Set(favorites.map((f) => f.audioPath)),
    [favorites]
  );

  const totalPlayingCount = useMemo(
    () => Object.values(playingCounts).reduce((sum, n) => sum + n, 0),
    [playingCounts]
  );

  const effectiveVolume = muted ? 0 : Math.max(0, Math.min(1, volume / 100));

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {}
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
    } catch {}
  }, [volume]);

  useEffect(() => {
    try {
      localStorage.setItem(OVERLAP_STORAGE_KEY, String(overlap));
    } catch {}
  }, [overlap]);

  useEffect(() => {
    activeAudioRef.current.forEach(({ audio, gain }) => {
      try {
        if (audio) audio.volume = effectiveVolume;
        if (gain) gain.gain.value = effectiveVolume;
      } catch {}
    });
  }, [effectiveVolume]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (reloadNonce > 0) {
      setRefreshTick((t) => t + 1);
    }
  }, [reloadNonce]);

  const stopAll = useCallback(() => {
    activeAudioRef.current.forEach(({ audio, source }) => {
      try {
        if (audio) {
          audio.pause();
          audio.currentTime = 0;
          audio.src = '';
        }
        if (source) {
          source.onended = null;
          source.stop();
          source.disconnect();
        }
      } catch {}
    });
    activeAudioRef.current.clear();
    setPlayingCounts({});
    setLoadingPaths({});
  }, []);

  useEffect(() => {
    return () => {
      stopAll();
      abortRef.current?.abort();
    };
  }, [stopAll]);

  const bumpMapCount = useCallback(
    (
      setter: React.Dispatch<React.SetStateAction<Record<string, number>>>,
      key: string,
      delta: number
    ) => {
      setter((prev) => {
        const nextVal = Math.max(0, (prev[key] || 0) + delta);
        if (nextVal === (prev[key] || 0)) return prev;
        const copy = { ...prev };
        if (nextVal === 0) {
          delete copy[key];
        } else {
          copy[key] = nextVal;
        }
        return copy;
      });
    },
    []
  );

  // Unlock shared Web Audio context on first interaction so clicks never wait for resume().
  useEffect(() => {
    const unlock = () => {
      const ctx = getSoundboardAudioCtx();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Pre-decode all visible items & favorites in prioritized batches so every click is instant.
  useEffect(() => {
    let cancelled = false;
    const allTargets = [...items, ...favorites];
    const seen = new Set<string>();
    const unique: SoundboardItem[] = [];
    for (const item of allTargets) {
      if (!item?.audioPath || seen.has(item.audioPath)) continue;
      seen.add(item.audioPath);
      unique.push(item);
    }
    if (unique.length === 0) return;

    void (async () => {
      const firstBatch = unique.slice(0, 24);
      await Promise.all(
        firstBatch.map((item) => preloadSoundClip(item.audioPath, getSafePlayUrl(item.audioPath)))
      );
      for (let i = 24; i < unique.length; i += 10) {
        if (cancelled) return;
        const batch = unique.slice(i, i + 10);
        await Promise.all(
          batch.map((item) => preloadSoundClip(item.audioPath, getSafePlayUrl(item.audioPath)))
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [items, favorites]);

  const playSound = useCallback(
    (item: SoundboardItem, visualHex: string) => {
      const currentlyPlaying = (playingCounts[item.audioPath] || 0) > 0;

      // Trigger a snappy bounce/press counter for visual feedback
      setPressedMap((prev) => ({ ...prev, [item.audioPath]: (prev[item.audioPath] || 0) + 1 }));

      if (!overlap) {
        if (currentlyPlaying) {
          stopAll();
          return;
        }
        stopAll();
      }

      const playId = `p_${++playIdRef.current}`;
      const url = getSafePlayUrl(item.audioPath);
      setLastPlayedTitle(item.title);
      setLastPlayedColor(visualHex);

      const playDecodedBuffer = (decoded: AudioBuffer): boolean => {
        const ctx = getSoundboardAudioCtx();
        if (!ctx) return false;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = decoded;
        gain.gain.value = effectiveVolume;
        source.connect(gain);
        gain.connect(ctx.destination);

        activeAudioRef.current.set(playId, { source, gain, audioPath: item.audioPath });
        bumpMapCount(setPlayingCounts, item.audioPath, 1);

        let cleanedUp = false;
        const finish = () => {
          if (cleanedUp) return;
          cleanedUp = true;
          try {
            source.disconnect();
            gain.disconnect();
          } catch {}
          if (activeAudioRef.current.has(playId)) {
            activeAudioRef.current.delete(playId);
            bumpMapCount(setPlayingCounts, item.audioPath, -1);
          }
        };

        source.onended = finish;
        try {
          source.start(0);
          return true;
        } catch {
          finish();
          return false;
        }
      };

      // Instant 0ms path: play directly from decoded Web Audio buffer when cached.
      const cachedBuffer = soundBufferCache.get(item.audioPath);
      if (cachedBuffer && playDecodedBuffer(cachedBuffer)) {
        return;
      }

      const playViaHtmlAudio = (srcUrl: string, canRetry: boolean) => {
        const audio = new Audio(srcUrl);
        audio.preload = 'auto';
        audio.volume = effectiveVolume;

        activeAudioRef.current.set(playId, { audio, audioPath: item.audioPath });
        if (srcUrl === url) {
          bumpMapCount(setLoadingPaths, item.audioPath, 1);
        }

        let loadingCleared = false;
        let cleanedUp = false;

        const clearLoading = () => {
          if (loadingCleared) return;
          loadingCleared = true;
          if (srcUrl === url) {
            bumpMapCount(setLoadingPaths, item.audioPath, -1);
          }
        };

        const finish = () => {
          if (cleanedUp) return;
          cleanedUp = true;
          clearLoading();
          if (activeAudioRef.current.has(playId)) {
            activeAudioRef.current.delete(playId);
            bumpMapCount(setPlayingCounts, item.audioPath, -1);
          }
        };

        const handleError = () => {
          finish();
          if (canRetry) {
            playViaHtmlAudio(url, false);
          }
        };

        audio.addEventListener('playing', clearLoading, { once: true });
        audio.addEventListener('ended', finish, { once: true });
        audio.addEventListener('error', handleError, { once: true });

        bumpMapCount(setPlayingCounts, item.audioPath, 1);
        audio.play().catch(handleError);
      };

      // Fast 0ms local blob URL fallback if bytes already downloaded before decode finished.
      const cachedBlobUrl = soundBlobUrlCache.get(item.audioPath);
      if (cachedBlobUrl) {
        void preloadSoundClip(item.audioPath, url);
        playViaHtmlAudio(cachedBlobUrl, true);
        return;
      }

      // Warm decoded buffer & play cleanly without duplicate HTTP requests if already inflight.
      const existingInflight = soundBufferInflight.get(item.audioPath);
      if (existingInflight) {
        bumpMapCount(setLoadingPaths, item.audioPath, 1);
        void existingInflight.then((decoded) => {
          bumpMapCount(setLoadingPaths, item.audioPath, -1);
          if (decoded && playDecodedBuffer(decoded)) return;
          const blob = soundBlobUrlCache.get(item.audioPath);
          playViaHtmlAudio(blob || url, true);
        });
        return;
      }

      void preloadSoundClip(item.audioPath, url);
      playViaHtmlAudio(url, true);
    },
    [bumpMapCount, effectiveVolume, overlap, playingCounts, stopAll]
  );

  const toggleFavorite = useCallback((item: SoundboardItem) => {
    setFavorites((prev) => {
      const exists = prev.some((f) => f.audioPath === item.audioPath);
      if (exists) {
        return prev.filter((f) => f.audioPath !== item.audioPath);
      }
      return [item, ...prev];
    });
  }, []);

  const handleDownload = useCallback((item: SoundboardItem) => {
    const url = `${getSafePlayUrl(item.audioPath)}&download=1&name=${encodeURIComponent(item.title)}`;
    const link = document.createElement('a');
    link.href = url;
    link.download = `${item.title}.mp3`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, []);

  useEffect(() => {
    if (activeCategory === 'favorites' && !debouncedQuery) {
      abortRef.current?.abort();
      setIsLoading(false);
      setIsLoadingMore(false);
      setErrorMsg('');
      setHasMore(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setErrorMsg('');
    setPage(1);
    setHasMore(false);

    const params = new URLSearchParams({
      category: activeCategory === 'favorites' ? 'trending' : activeCategory,
      page: '1',
    });
    if (debouncedQuery) params.set('q', debouncedQuery);

    const fetchBrowseWithRetry = async (): Promise<BrowsePayload> => {
      const target = `/api/soundboard/browse?${params.toString()}`;
      try {
        const res = await fetch(target, { signal: controller.signal });
        if (!res.ok) throw new Error('Request failed');
        return (await res.json()) as BrowsePayload;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || controller.signal.aborted) throw err;
        await new Promise((r) => setTimeout(r, 250));
        const res2 = await fetch(target, { signal: controller.signal });
        if (!res2.ok) throw new Error('Request failed');
        return (await res2.json()) as BrowsePayload;
      }
    };

    fetchBrowseWithRetry()
      .then((data) => {
        if (controller.signal.aborted) return;
        setItems(Array.isArray(data.items) ? data.items : []);
        setPage(data.page || 1);
        setHasMore(Boolean(data.hasMore));
        setIsLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setErrorMsg("Couldn't load sounds right now. Please try again.");
        setItems([]);
        setHasMore(false);
        setIsLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [activeCategory, debouncedQuery, refreshTick]);

  const loadMore = useCallback(async () => {
    if (isLoading || isLoadingMore || !hasMore) return;
    if (activeCategory === 'favorites' && !debouncedQuery) return;

    const nextPage = page + 1;
    setIsLoadingMore(true);
    setErrorMsg('');

    const params = new URLSearchParams({
      category: activeCategory === 'favorites' ? 'trending' : activeCategory,
      page: String(nextPage),
    });
    if (debouncedQuery) params.set('q', debouncedQuery);

    try {
      const res = await fetch(`/api/soundboard/browse?${params.toString()}`);
      if (!res.ok) throw new Error('Request failed');
      const data = (await res.json()) as BrowsePayload;
      const incoming = Array.isArray(data.items) ? data.items : [];

      let addedCount = 0;
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.audioPath));
        const merged = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.audioPath)) {
            seen.add(item.audioPath);
            merged.push(item);
            addedCount++;
          }
        }
        return merged;
      });
      setPage(nextPage);
      setHasMore(Boolean(data.hasMore) && addedCount > 0);
    } catch {
      setErrorMsg("Couldn't load more sounds right now.");
    } finally {
      setIsLoadingMore(false);
    }
  }, [activeCategory, debouncedQuery, hasMore, isLoading, isLoadingMore, page]);

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !root || !hasMore || isLoading || isLoadingMore) return;
    if (activeCategory === 'favorites' && !debouncedQuery) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      { root, rootMargin: '360px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeCategory, debouncedQuery, hasMore, isLoading, isLoadingMore, loadMore]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        e.stopPropagation();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === 'Escape') {
        if (searchInput.trim()) {
          e.preventDefault();
          e.stopPropagation();
          setSearchInput('');
          setDebouncedQuery('');
          searchInputRef.current?.blur();
        } else if (totalPlayingCount > 0) {
          e.preventDefault();
          e.stopPropagation();
          stopAll();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [searchInput, stopAll, totalPlayingCount]);

  const displayedItems = useMemo(() => {
    if (activeCategory === 'favorites' && !debouncedQuery) {
      return favorites;
    }
    return items;
  }, [activeCategory, debouncedQuery, favorites, items]);

  const handleSurprise = useCallback(() => {
    if (!displayedItems.length) return;
    const randomIndex = Math.floor(Math.random() * displayedItems.length);
    const chosen = displayedItems[randomIndex];
    const visual = getButtonVisual(chosen, randomIndex);
    playSound(chosen, visual.hex);
  }, [displayedItems, playSound]);

  const handleSelectCategory = useCallback((id: string) => {
    setActiveCategory(id);
    if (searchInput.trim()) {
      setSearchInput('');
      setDebouncedQuery('');
    }
  }, [searchInput]);

  const showingFavoritesEmpty =
    activeCategory === 'favorites' && !debouncedQuery && favorites.length === 0;
  const activeCategoryDef = CATEGORIES.find((c) => c.id === activeCategory) || CATEGORIES[0];

  return (
    <div className="relative flex h-full w-full flex-col bg-[#F7F8FC] dark:bg-[#070709] text-zinc-900 dark:text-zinc-100 overflow-hidden select-none transition-colors duration-200">
      {/* Cheerful MyInstants / SoundboardGuys Top Bar */}
      <header className="shrink-0 bg-white dark:bg-[#0E0F14] border-b border-zinc-200/80 dark:border-white/[0.08] shadow-[0_2px_10px_-6px_rgba(15,23,42,0.12)] dark:shadow-none px-4 sm:px-6 pt-3.5 pb-3 space-y-3 z-20 transition-colors duration-200">
        {/* Row 1: Brand + Search + Quick Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Brand mark */}
          <div className="flex items-center gap-2 shrink-0 pr-1">
            <Magnetic strength={0.28} range={54}>
              <img
                src={BUTTON_LOGO_SRC}
                alt=""
                draggable={false}
                className="w-8 h-8 object-contain drop-shadow-sm"
              />
            </Magnetic>
            <span className="text-[17px] font-extrabold tracking-tight text-zinc-900 dark:text-white">
              <ShimmeringText text="Soundboard" duration={2.8} />
            </span>
          </div>

          {/* Friendly pill search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDebouncedQuery(searchInput.trim());
            }}
            className="relative flex-1 min-w-[200px] max-w-xl"
          >
            <input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search any sound button..."
              aria-label="Search sounds"
              className="w-full h-10 pl-4 pr-20 rounded-full bg-zinc-100 dark:bg-white/[0.08] text-sm font-medium text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border-2 border-transparent focus:bg-white dark:focus:bg-[#171921] focus:border-blue-500 focus:outline-none transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-11 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              aria-label="Search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7.5 h-7.5 flex items-center justify-center rounded-full bg-blue-600 hover:bg-blue-700 active:scale-95 text-white shadow-sm transition cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          {/* Relaxed audio controls */}
          <div className="flex items-center gap-3 ml-auto flex-wrap">
            {/* Volume slider */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="w-8 h-8 flex items-center justify-center rounded-full text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4.5 h-4.5 text-rose-500" />
                ) : (
                  <Volume2 className="w-4.5 h-4.5" />
                )}
              </button>
              <Slider.Root
                value={muted ? 0 : volume}
                min={0}
                max={100}
                step={1}
                onValueChange={(val) => {
                  const next = Array.isArray(val) ? val[0] : val;
                  setVolume(next);
                  if (next > 0 && muted) setMuted(false);
                }}
                className="w-20"
                aria-label="Volume"
              >
                <Slider.Control>
                  <Slider.Track className="bg-zinc-200 dark:bg-white/[0.16] h-1.5">
                    <Slider.Indicator className="bg-blue-500" />
                  </Slider.Track>
                  <Slider.Thumb className="border-blue-500 bg-white w-3.5 h-3.5 shadow-sm" />
                </Slider.Control>
              </Slider.Root>
            </div>

            {/* Overlap toggle */}
            <label
              className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer hover:text-zinc-900 dark:hover:text-white transition-colors"
              title="Layer multiple sounds together"
            >
              <span>Overlap</span>
              <Switch
                checked={overlap}
                onCheckedChange={setOverlap}
                aria-label="Overlap sounds"
                className="data-[state=checked]:bg-blue-500 data-[state=unchecked]:bg-zinc-300 dark:data-[state=unchecked]:bg-white/[0.2]"
              />
            </label>

            {/* Random sound button */}
            <button
              type="button"
              onClick={handleSurprise}
              disabled={!displayedItems.length}
              className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-full bg-amber-400 hover:bg-amber-300 active:scale-95 text-zinc-950 text-xs font-bold shadow-sm transition disabled:opacity-40 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Random</span>
            </button>

            {/* Stop button */}
            <button
              type="button"
              onClick={stopAll}
              disabled={totalPlayingCount === 0}
              className={cn(
                'inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-full text-xs font-bold transition active:scale-95 cursor-pointer disabled:cursor-not-allowed',
                totalPlayingCount > 0
                  ? 'bg-red-500 hover:bg-red-600 text-white shadow-sm'
                  : 'bg-zinc-100 dark:bg-white/[0.08] text-zinc-400 dark:text-zinc-500'
              )}
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop{totalPlayingCount > 1 ? ` (${totalPlayingCount})` : ''}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Friendly Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = !debouncedQuery && activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                style={isSelected ? { backgroundColor: cat.activeBg } : undefined}
                className={cn(
                  'inline-flex items-center gap-1.5 shrink-0 h-8 px-3.5 rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
                  isSelected
                    ? 'text-white shadow-sm'
                    : 'bg-zinc-100 dark:bg-white/[0.07] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-white/[0.13] hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                <Icon
                  className={cn(
                    'w-3.5 h-3.5 shrink-0',
                    cat.id === 'favorites' && favorites.length > 0 && !isSelected && 'text-rose-500 fill-rose-500'
                  )}
                />
                <span>{cat.label}</span>
                {cat.id === 'favorites' && favorites.length > 0 && (
                  <span
                    className={cn(
                      'text-[11px] font-bold',
                      isSelected ? 'text-white/90' : 'text-zinc-500 dark:text-zinc-400'
                    )}
                  >
                    {favorites.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Open, Airy MyInstants-Style Soundboard Canvas */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-7 py-5"
      >
        {/* Simple human heading + subtle now-playing pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
            {debouncedQuery ? `Search: “${debouncedQuery}”` : activeCategoryDef.label}
          </h2>

          <AnimatePresence mode="wait">
            {totalPlayingCount > 0 && lastPlayedTitle && (
              <motion.div
                key={lastPlayedTitle}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white dark:bg-[#171921] shadow-sm border border-zinc-200/80 dark:border-white/[0.1] max-w-[260px]"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0"
                  style={{ backgroundColor: lastPlayedColor }}
                />
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 truncate">
                  {lastPlayedTitle}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Clean Loading Placeholder */}
        {isLoading && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-7">
            {Array.from({ length: 18 }).map((_, idx) => (
              <div key={idx} className="flex flex-col items-center gap-3 animate-pulse">
                <div className="w-24 h-24 rounded-full bg-zinc-200/90 dark:bg-white/[0.08]" />
                <div className="h-3.5 w-24 rounded-full bg-zinc-200/90 dark:bg-white/[0.08]" />
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!isLoading && errorMsg && displayedItems.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
            <img
              src={BUTTON_LOGO_SRC}
              alt=""
              draggable={false}
              className="w-20 h-20 object-contain opacity-65 grayscale"
            />
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-zinc-900 dark:text-white">Oops, couldn&rsquo;t load sounds</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xs">{errorMsg}</p>
            </div>
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition active:scale-95 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Try again</span>
            </button>
          </div>
        )}

        {/* Empty Favorites */}
        {!isLoading && showingFavoritesEmpty && (
          <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
            <img
              src={BUTTON_LOGO_SRC}
              alt=""
              draggable={false}
              className="w-20 h-20 object-contain drop-shadow-md"
              style={{ filter: 'hue-rotate(318deg) saturate(1.1) brightness(1.04)' }}
            />
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-zinc-900 dark:text-white">No saved sounds yet</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xs">
                Tap the heart under any button to keep your favorites right here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSelectCategory('trending')}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-red-500 hover:bg-red-600 text-white text-sm font-bold shadow-sm transition active:scale-95 cursor-pointer"
            >
              Check out trending
            </button>
          </div>
        )}

        {/* Empty Search */}
        {!isLoading && !errorMsg && !showingFavoritesEmpty && displayedItems.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
            <img
              src={BUTTON_LOGO_SRC}
              alt=""
              draggable={false}
              className="w-20 h-20 object-contain drop-shadow-md"
              style={{ filter: 'hue-rotate(205deg) saturate(1.05) brightness(1.04)' }}
            />
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-zinc-900 dark:text-white">No sounds matched</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xs">
                Try another word or hop back to trending buttons.
              </p>
            </div>
            {debouncedQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition active:scale-95 cursor-pointer"
              >
                Clear search
              </button>
            )}
          </div>
        )}

        {/* Authentic MyInstants / SoundboardGuys Button Grid */}
        {!isLoading && displayedItems.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-7">
            {displayedItems.map((item, index) => {
              const visual = getButtonVisual(item, index);
              const isFav = favoriteSet.has(item.audioPath);
              const isPlaying = (playingCounts[item.audioPath] || 0) > 0;
              const isClipLoading = (loadingPaths[item.audioPath] || 0) > 0;
              const pressCount = pressedMap[item.audioPath] || 0;

              return (
                <div
                  key={item.audioPath}
                  className="group flex flex-col items-center text-center"
                >
                  {/* Glossy 3D MyInstants Button Logo Image */}
                  <div className="relative flex items-center justify-center mb-2.5">
                    {/* Expanding sound wave ring when playing */}
                    {isPlaying && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full animate-ping opacity-35 pointer-events-none"
                        style={{ backgroundColor: visual.hex }}
                      />
                    )}

                    {/* Subtle soft halo underneath active button */}
                    {isPlaying && (
                      <span
                        aria-hidden="true"
                        className="absolute -inset-1.5 rounded-full opacity-40 pointer-events-none blur-sm"
                        style={{ backgroundColor: visual.hex }}
                      />
                    )}

                    <motion.button
                      type="button"
                      key={pressCount}
                      initial={pressCount > 0 ? { scale: 0.88, y: 4 } : false}
                      animate={{ scale: 1, y: 0 }}
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.9, y: 5 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.5 }}
                      onPointerEnter={() => void preloadSoundClip(item.audioPath, getSafePlayUrl(item.audioPath))}
                      onFocus={() => void preloadSoundClip(item.audioPath, getSafePlayUrl(item.audioPath))}
                      onTouchStart={() => void preloadSoundClip(item.audioPath, getSafePlayUrl(item.audioPath))}
                      onClick={() => playSound(item, visual.hex)}
                      aria-label={`Play ${item.title}`}
                      className="relative w-24 h-24 sm:w-[104px] sm:h-[104px] p-0 bg-transparent border-none outline-none cursor-pointer focus-visible:ring-4 focus-visible:ring-blue-400/50 rounded-full"
                    >
                      <img
                        src={BUTTON_LOGO_SRC}
                        alt=""
                        draggable={false}
                        className="w-full h-full object-contain pointer-events-none transition-[filter] duration-150"
                        style={{
                          filter: `${visual.filter} drop-shadow(0 8px 10px ${hexToRgba(visual.hex, 0.28)}) drop-shadow(0 3px 3px rgba(15,23,42,0.22))`,
                        }}
                      />

                      {/* Minimal spinner only while buffering first click */}
                      {isClipLoading && (
                        <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="w-9 h-9 rounded-full bg-black/35 backdrop-blur-[2px] flex items-center justify-center">
                            <Loader2 className="w-5 h-5 text-white animate-spin" />
                          </span>
                        </span>
                      )}
                    </motion.button>
                  </div>

                  {/* Sound Title */}
                  <button
                    type="button"
                    onClick={() => playSound(item, visual.hex)}
                    className="text-[13px] leading-snug font-bold text-zinc-800 dark:text-zinc-100 hover:text-blue-600 dark:hover:text-sky-400 transition-colors line-clamp-2 min-h-[2.45em] max-w-[160px] cursor-pointer"
                    title={item.title}
                  >
                    {item.title}
                  </button>

                  {/* Classic MyInstants tiny action row: Favorite + Download */}
                  <div className="flex items-center justify-center gap-1.5 mt-1.5">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(item)}
                      title={isFav ? 'Remove from favorites' : 'Save to favorites'}
                      aria-label={isFav ? `Remove ${item.title} from favorites` : `Save ${item.title} to favorites`}
                      className={cn(
                        'w-7 h-7 flex items-center justify-center rounded-full transition-colors cursor-pointer',
                        isFav
                          ? 'text-rose-500 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25'
                          : 'text-zinc-400 dark:text-zinc-500 hover:text-rose-500 hover:bg-zinc-200/70 dark:hover:bg-white/[0.1]'
                      )}
                    >
                      <Heart className={cn('w-3.5 h-3.5', isFav && 'fill-current')} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownload(item)}
                      title="Download MP3"
                      aria-label={`Download ${item.title}`}
                      className="w-7 h-7 flex items-center justify-center rounded-full text-zinc-400 dark:text-zinc-500 hover:text-blue-600 dark:hover:text-sky-400 hover:bg-zinc-200/70 dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Load More Button / Infinite Scroll Trigger */}
        {!isLoading && displayedItems.length > 0 && !(activeCategory === 'favorites' && !debouncedQuery) && (
          <div ref={loadMoreSentinelRef} className="mt-8 mb-4 flex flex-col items-center gap-2.5">
            {errorMsg && (
              <p className="text-xs font-medium text-rose-500">{errorMsg}</p>
            )}
            {hasMore ? (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={isLoadingMore}
                className="inline-flex items-center gap-2 h-11 px-7 rounded-full bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-sm font-bold shadow-md transition disabled:opacity-60 cursor-pointer"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading more sounds...</span>
                  </>
                ) : (
                  <span>Load more sounds</span>
                )}
              </button>
            ) : (
              <p className="text-xs font-medium text-zinc-400 dark:text-zinc-500 py-1">
                You reached the end of this list!
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
