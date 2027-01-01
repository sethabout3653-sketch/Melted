import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { gentleSpring, snappySpring, smoothEase } from '../utils/animations';
import { BorderBeam } from './magicui/border-beam';
import { ContainerTextFlip, GlowingEffect, SpotlightCard, WobbleCard } from './aceternity';
import { Magnetic, ShimmeringText } from './animate-ui';
import { GooeyTabs } from './animata';
import { GooeyInput } from './ui/gooey-input';
import {
  ChevronLeft,
  Compass,
  Disc3,
  Heart,
  Home,
  Languages,
  Library,
  ListMusic,
  Loader2,
  Mic2,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import Hls from 'hls.js';
import { getYouTubePoContextForVideo, warmYouTubeBotguard } from '../services/ytBotguardService';

export interface MusicArtistRef {
  id?: number | string;
  name: string;
}

export interface MusicTrack {
  id: string;
  ytmId?: string;
  scId?: string;
  title: string;
  artist: string;
  artists: MusicArtistRef[];
  album?: { id?: number | string; title: string; cover?: string | null };
  duration: number;
  explicit: boolean;
  cover?: string | null;
  source: 'ytm' | 'soundcloud';
  trackNumber?: number;
}

export interface MusicAlbum {
  id: number | string;
  title: string;
  artist: string;
  artistId?: number | string;
  cover?: string | null;
  releaseDate?: string;
  numberOfTracks?: number;
  type?: string;
  explicit?: boolean;
}

export interface MusicArtist {
  id: number | string;
  name: string;
  picture?: string | null;
  popularity?: number;
}

interface BrowseShelf {
  key: string;
  title: string;
  tracks: MusicTrack[];
}

interface LyricSyllable {
  text: string;
  romanized?: string;
  startMs: number;
  endMs: number;
}

interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
  spaceAfter?: boolean;
  syllables?: LyricSyllable[];
}

interface LyricLine {
  text: string;
  startMs: number;
  endMs: number;
  words: LyricWord[];
  romanization?: string;
  translation?: string;
}

interface LyricsPayload {
  ok: boolean;
  found: boolean;
  syncType: 'syllable' | 'word' | 'line' | 'plain' | 'none';
  trackName?: string;
  artistName?: string;
  albumName?: string;
  source?: string;
  language?: string;
  hasRomanization?: boolean;
  hasTranslation?: boolean;
  instrumental?: boolean;
  lines: LyricLine[];
  plainLyrics?: string;
  adaptedToDuration?: boolean;
}

type NavPage =
  | { kind: 'home' }
  | { kind: 'library' }
  | { kind: 'album'; albumId: number | string; preview?: MusicAlbum }
  | { kind: 'artist'; artistId: number | string; preview?: MusicArtist };

interface MusicViewProps {
  isActive: boolean;
  onReturnToMusic?: () => void;
  onActiveTrackChange?: (track: { title: string; artist: string; cover?: string | null } | null) => void;
  requestedSection?: { section: 'discover' | 'library'; nonce: number } | null;
  onSectionChange?: (
    section: 'discover' | 'library' | 'album' | 'artist' | 'search',
    label?: string
  ) => void;
}

const LIKED_STORAGE_KEY = 'frosthub_music_liked_v1';
const RECENT_STORAGE_KEY = 'frosthub_music_recent_v1';
const VOLUME_STORAGE_KEY = 'frosthub_music_volume_v2';

function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const secs = Math.floor(totalSeconds);
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function formatDuration(durationMs: number): string {
  if (!durationMs || durationMs <= 0) return '—';
  const totalSecs = Math.floor(durationMs / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function loadStoredTracks(key: string): MusicTrack[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredTracks(key: string, list: MusicTrack[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {}
}

async function fetchMusicJson<T = any>(url: string, signal?: AbortSignal): Promise<T> {
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const resp = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    const raw = await resp.text();
    const trimmed = raw.trim();
    const looksHtml = trimmed.startsWith('<!') || trimmed.startsWith('<html') || trimmed.startsWith('<HTML');
    if (looksHtml) {
      lastErr = new Error('Music service returned HTML instead of JSON. Retrying...');
      if (attempt === 0 && !signal?.aborted) {
        await new Promise((r) => setTimeout(r, 850));
        continue;
      }
      throw new Error('Music API is currently restarting. Please try again.');
    }
    let parsed: any;
    try {
      parsed = trimmed ? JSON.parse(trimmed) : {};
    } catch {
      throw new Error('Music API returned an invalid response.');
    }
    if (!resp.ok) {
      throw new Error(parsed?.error || `Music API error (${resp.status})`);
    }
    return parsed as T;
  }
  throw lastErr || new Error('Music API unavailable');
}

function getArtistImageUrl(name?: string, rawPicture?: string | null): string | null {
  if (rawPicture && rawPicture.trim() && !rawPicture.includes('default') && !rawPicture.includes('placeholder')) {
    return rawPicture;
  }
  return null;
}

const CoverImage: React.FC<{
  src?: string | null;
  alt: string;
  className?: string;
  rounded?: string;
}> = ({ src, alt, className = 'w-12 h-12', rounded = 'rounded-lg' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} ${rounded} bg-slate-200 dark:bg-white/[0.07] text-slate-400 dark:text-slate-500 flex items-center justify-center shrink-0 select-none`}
      >
        <Music className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="eager"
      decoding="async"
      onError={() => setFailed(true)}
      className={`${className} ${rounded} object-cover bg-slate-200 dark:bg-slate-800 shrink-0 select-none`}
    />
  );
};

export const MusicView: React.FC<MusicViewProps> = React.memo(({
  isActive,
  onReturnToMusic,
  onActiveTrackChange,
  requestedSection,
  onSectionChange,
}) => {
  const [navStack, setNavStack] = useState<NavPage[]>(() => [
    { kind: requestedSection?.section === 'library' ? 'library' : 'home' },
  ]);
  const currentPage = navStack[navStack.length - 1];

  const [shelves, setShelves] = useState<BrowseShelf[]>([]);
  const [newAlbums, setNewAlbums] = useState<MusicAlbum[]>([]);
  const [browseLoading, setBrowseLoading] = useState(true);
  const [browseError, setBrowseError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchRetryNonce, setSearchRetryNonce] = useState(0);
  // Query that the current results/error actually belong to. While this differs from the
  // typed query we show the skeleton so stale results never flash for a frame.
  const [searchSettledQuery, setSearchSettledQuery] = useState('');
  const [searchErrorQuery, setSearchErrorQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    tracks: MusicTrack[];
    albums: MusicAlbum[];
    artists: MusicArtist[];
  } | null>(null);

  const [albumDetail, setAlbumDetail] = useState<{
    album: MusicAlbum;
    tracks: MusicTrack[];
    similar: MusicAlbum[];
  } | null>(null);
  const [artistDetail, setArtistDetail] = useState<{
    artist: MusicArtist;
    topTracks: MusicTrack[];
    albums: MusicAlbum[];
    epsAndSingles: MusicAlbum[];
    similar: MusicArtist[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [likedTracks, setLikedTracks] = useState<MusicTrack[]>(() => loadStoredTracks(LIKED_STORAGE_KEY));
  const [recentTracks, setRecentTracks] = useState<MusicTrack[]>(() => loadStoredTracks(RECENT_STORAGE_KEY));

  // Playback state (100% same-origin proxied HTML5 <audio> + hls.js; never uses YouTube iframe embeds)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const fallbackChainRef = useRef<Array<{ url: string; isHls?: boolean; ytmId?: string }>>([]);
  const fallbackCursorRef = useRef(0);
  const fallbackLookupTriedRef = useRef(false);
  const currentTrackRef = useRef<MusicTrack | null>(null);
  const volumeRef = useRef(0.85);
  const isMutedRef = useRef(false);
  const handleNextRef = useRef<() => void>(() => {});
  const audioUnlockedRef = useRef(false);
  const ignoreAudioEventsRef = useRef(false);
  const shouldBePlayingRef = useRef(false);
  const lastKnownTimeRef = useRef(0);
  const pendingResumeTimeRef = useRef(0);
  const midSongRetryCountRef = useRef(0);
  const activeSourceRef = useRef<{ src: string; isHls: boolean; cursorIdx: number }>({
    src: '',
    isHls: false,
    cursorIdx: 0,
  });
  const stallWatchdogRef = useRef<number | null>(null);

  const [queue, setQueue] = useState<MusicTrack[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isTrackLoading, setIsTrackLoading] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [actualAudioDuration, setActualAudioDuration] = useState(0);
  const [preciseMs, setPreciseMs] = useState(0);
  const [shuffleOn, setShuffleOn] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');
  const [volume, setVolume] = useState<number>(() => {
    try {
      try { localStorage.removeItem('frosthub_music_volume_v1'); } catch {}
      const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
      if (raw === null || raw.trim() === '') return 0.85;
      const saved = Number(raw);
      return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 0.85;
    } catch {
      return 0.85;
    }
  });
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Panels: Queue drawer & Real-Time Synced Lyrics Theater
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isLyricsOpen, setIsLyricsOpen] = useState(false);
  const [lyricsData, setLyricsData] = useState<LyricsPayload | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsRetryNonce, setLyricsRetryNonce] = useState(0);
  const [manualLyricsScroll, setManualLyricsScroll] = useState(false);
  const [showRomanization, setShowRomanization] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);
  const [syncOffsetMs, setSyncOffsetMs] = useState(0);

  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const autoScrollTimerRef = useRef<number | null>(null);
  const playRequestIdRef = useRef(0);
  const lastLyricsQueryKeyRef = useRef('');
  const lastLyricsFetchedDurRef = useRef<number>(0);

  const retryLyricsFetch = useCallback(() => {
    lastLyricsQueryKeyRef.current = '';
    setLyricsLoading(true);
    setLyricsRetryNonce((n) => n + 1);
  }, []);

  const stopPlayback = useCallback(() => {
    const audio = audioRef.current;
    shouldBePlayingRef.current = false;
    destroyHls();
    if (audio) {
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {}
    }
    setQueue([]);
    setQueueIndex(-1);
    setIsPlaying(false);
    setIsTrackLoading(false);
    setPlaybackError(null);
    setIsLyricsOpen(false);
    setIsQueueOpen(false);
  }, []);

  const currentTrack = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;
  // Lyrics waiting indicator only applies when lyrics data is actively loading for the first time
  const isLyricsWaitingForData = !currentTrack || (lyricsLoading && (!lyricsData || !lyricsData.lines?.length));
  const isLyricsScrollLocked = !currentTrack || (!lyricsData?.lines?.length && !lyricsData?.plainLyrics);

  const linePointerDownRef = useRef<{ x: number; y: number; time: number } | null>(null);

  useEffect(() => {
    onActiveTrackChange?.(
      currentTrack
        ? { title: currentTrack.title, artist: currentTrack.artist, cover: currentTrack.cover }
        : null
    );
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, currentTrack?.cover, onActiveTrackChange]);

  // Guarantee complete audio/stream teardown whenever the Music window closes/unmounts
  useEffect(() => {
    return () => {
      playRequestIdRef.current += 1;
      shouldBePlayingRef.current = false;
      if (stallWatchdogRef.current !== null) {
        window.clearTimeout(stallWatchdogRef.current);
        stallWatchdogRef.current = null;
      }
      if (hlsRef.current) {
        try {
          hlsRef.current.destroy();
        } catch {}
        hlsRef.current = null;
      }
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.muted = true;
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        } catch {}
      }
      onActiveTrackChange?.(null);
    };
  }, [onActiveTrackChange]);

  // Honor external OS navigation requests (e.g., opening Music · Library or Music · Discover from Dock/Menu/Desktop)
  const lastReqNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!requestedSection) return;
    if (lastReqNonceRef.current === requestedSection.nonce) return;
    lastReqNonceRef.current = requestedSection.nonce;
    setSearchQuery('');
    setNavStack([{ kind: requestedSection.section === 'library' ? 'library' : 'home' }]);
  }, [requestedSection]);

  // Report active Music sub-section back to the OS shell so window title & tab label stay accurate
  useEffect(() => {
    if (!onSectionChange) return;
    if (searchQuery.trim()) {
      onSectionChange('search', 'Search');
    } else if (currentPage.kind === 'library') {
      onSectionChange('library', 'Library');
    } else if (currentPage.kind === 'album') {
      onSectionChange('album', albumDetail?.album.title || currentPage.preview?.title || 'Album');
    } else if (currentPage.kind === 'artist') {
      onSectionChange('artist', artistDetail?.artist.name || currentPage.preview?.name || 'Artist');
    } else {
      onSectionChange('discover', 'Discover');
    }
  }, [
    onSectionChange,
    searchQuery,
    currentPage,
    albumDetail?.album.title,
    artistDetail?.artist.name,
  ]);

  // Initial Browse Load
  const loadBrowse = useCallback(async () => {
    setBrowseLoading(true);
    setBrowseError(null);
    try {
      const data = await fetchMusicJson<{ shelves?: BrowseShelf[]; albums?: MusicAlbum[] }>('/api/music/browse');
      setShelves(Array.isArray(data?.shelves) ? data.shelves : []);
      setNewAlbums(Array.isArray(data?.albums) ? data.albums : []);
    } catch (err: any) {
      setBrowseError(err?.message || 'Unable to load music right now.');
    } finally {
      setBrowseLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBrowse();
    warmYouTubeBotguard();
  }, [loadBrowse]);

  // Unified Search (SoundCloud + YouTube Music + fallback catalogs)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      setSearchError(null);
      setSearchSettledQuery('');
      setSearchErrorQuery('');
      setSearchLoading(false);
      return;
    }

    const ctrl = new AbortController();
    setSearchLoading(true);
    setSearchError(null);
    setSearchErrorQuery('');
    setSearchResults(null);
    const timer = window.setTimeout(async () => {
      try {
        let data: { tracks?: MusicTrack[]; albums?: MusicAlbum[]; artists?: MusicArtist[] } | null = null;
        let lastErr: any = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            data = await fetchMusicJson<{ tracks?: MusicTrack[]; albums?: MusicAlbum[]; artists?: MusicArtist[] }>(
              `/api/music/search?q=${encodeURIComponent(trimmed)}&limit=28`,
              ctrl.signal
            );
            lastErr = null;
            break;
          } catch (err: any) {
            if (err?.name === 'AbortError') throw err;
            lastErr = err;
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 450));
            }
          }
        }
        if (lastErr) throw lastErr;
        if (ctrl.signal.aborted) return;
        setSearchResults({
          tracks: Array.isArray(data?.tracks) ? data.tracks : [],
          albums: Array.isArray(data?.albums) ? data.albums : [],
          artists: Array.isArray(data?.artists) ? data.artists : [],
        });
        setSearchSettledQuery(trimmed);
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !ctrl.signal.aborted) {
          setSearchError(err?.message || 'Unable to load search results right now.');
          setSearchErrorQuery(trimmed);
          setSearchSettledQuery(trimmed);
          setSearchResults(null);
        }
      } finally {
        if (!ctrl.signal.aborted) {
          setSearchLoading(false);
        }
      }
    }, 200);

    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [searchQuery, searchRetryNonce]);

  // Load Album / Artist Details when navigated
  useEffect(() => {
    if (currentPage.kind === 'album') {
      let cancelled = false;
      setDetailLoading(true);
      Promise.all([
        fetchMusicJson<any>(`/api/music/album/${currentPage.albumId}`).catch(() => null),
        fetchMusicJson<any>(`/api/music/album/${currentPage.albumId}/similar`).catch(() => ({ albums: [] })),
      ])
        .then(([detail, sim]) => {
          if (cancelled || !detail) return;
          setAlbumDetail({
            album: detail.album,
            tracks: Array.isArray(detail.tracks) ? detail.tracks : [],
            similar: Array.isArray(sim?.albums) ? sim.albums : [],
          });
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setDetailLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    if (currentPage.kind === 'artist') {
      let cancelled = false;
      const rawId = String(currentPage.artistId ?? '').trim();
      const previewName = String(currentPage.preview?.name || '').trim();
      const hasValidId = rawId !== '' && rawId !== 'undefined' && rawId !== 'null' && rawId !== '0';
      const idForFetch = hasValidId ? rawId : previewName ? encodeURIComponent(previewName) : '';
      setArtistDetail(null);
      if (!idForFetch) {
        setDetailLoading(false);
        return;
      }
      setDetailLoading(true);
      Promise.all([
        fetchMusicJson<any>(`/api/music/artist/${idForFetch}`).catch(() => null),
        fetchMusicJson<any>(`/api/music/artist/${idForFetch}/similar`).catch(() => ({ artists: [] })),
      ])
        .then(([detail, sim]) => {
          if (cancelled) return;
          if (detail && detail.artist && detail.artist.name) {
            setArtistDetail({
              artist: {
                ...detail.artist,
                id: detail.artist.id ?? idForFetch,
                picture: detail.artist.picture ?? currentPage.preview?.picture ?? null,
              },
              topTracks: Array.isArray(detail.topTracks) ? detail.topTracks : [],
              albums: Array.isArray(detail.albums) ? detail.albums : [],
              epsAndSingles: Array.isArray(detail.epsAndSingles) ? detail.epsAndSingles : [],
              similar: Array.isArray(sim?.artists) ? sim.artists : [],
            });
          } else if (previewName) {
            // API lookup failed or returned an unexpected shape: never render "undefined".
            setArtistDetail({
              artist: {
                id: idForFetch,
                name: previewName,
                picture: currentPage.preview?.picture ?? null,
              },
              topTracks: [],
              albums: [],
              epsAndSingles: [],
              similar: [],
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setDetailLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [currentPage]);

  // Navigation Helpers
  const pushPage = useCallback((page: NavPage) => {
    setSearchQuery('');
    setNavStack((prev) => [...prev, page]);
  }, []);

  const goBack = useCallback(() => {
    setNavStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, []);

  const openAlbumByRef = useCallback(
    async (albumRef?: { id?: number | string; title: string }, artistName?: string, preview?: MusicAlbum) => {
      if (!albumRef) return;
      if (albumRef.id !== undefined && albumRef.id !== null && String(albumRef.id).trim() !== '' && albumRef.id !== 0) {
        pushPage({ kind: 'album', albumId: albumRef.id, preview });
        return;
      }
      if (albumRef.title) {
        const slug = `${artistName ? `${artistName} - ` : ''}${albumRef.title}`.trim();
        try {
          const d = await fetchMusicJson<{ id?: number | string }>(
            `/api/music/lookup/album?artist=${encodeURIComponent(artistName || '')}&title=${encodeURIComponent(albumRef.title)}`
          );
          if (d?.id) {
            pushPage({ kind: 'album', albumId: d.id, preview });
            return;
          }
        } catch {}
        pushPage({ kind: 'album', albumId: encodeURIComponent(slug), preview });
      }
    },
    [pushPage]
  );

  const openArtistByRef = useCallback(
    async (artistRef: MusicArtistRef, preview?: MusicArtist) => {
      if (!artistRef) return;
      const rawId = artistRef.id;
      const hasValidId =
        rawId !== undefined &&
        rawId !== null &&
        String(rawId).trim() !== '' &&
        String(rawId) !== '0' &&
        String(rawId) !== 'undefined' &&
        String(rawId) !== 'null';
      const name = String(artistRef.name || '').trim();
      const safePreview: MusicArtist = {
        id: hasValidId ? (rawId as number | string) : encodeURIComponent(name),
        name: preview?.name || name || 'Artist',
        picture: preview?.picture ?? null,
      };
      if (hasValidId) {
        pushPage({ kind: 'artist', artistId: rawId as number | string, preview: safePreview });
        return;
      }
      if (!name) return;
      try {
        const d = await fetchMusicJson<{ id?: number | string }>(`/api/music/lookup/artist?name=${encodeURIComponent(name)}`);
        if (d?.id && String(d.id) !== 'undefined' && String(d.id) !== 'null') {
          pushPage({ kind: 'artist', artistId: d.id, preview: safePreview });
          return;
        }
      } catch {}
      // Lookup failed: fall back to the encoded artist name so navigation never lands on "undefined".
      pushPage({ kind: 'artist', artistId: encodeURIComponent(name), preview: safePreview });
    },
    [pushPage]
  );

  // Sync audio volume & mute
  useEffect(() => {
    volumeRef.current = volume;
    isMutedRef.current = isMuted;
    const audio = audioRef.current;
    if (audio) {
      audio.muted = isMuted;
      audio.volume = isMuted ? 0 : volume;
    }
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
    } catch {}
  }, [volume, isMuted]);

  const prevLyricsTrackIdRef = useRef<string>('');
  const lyricsReqIdRef = useRef<number>(0);

  // Fetch Lyrics using actual resolved audio duration first (+ catalogDuration for auto intro-offset shift)
  useEffect(() => {
    if (!currentTrack) {
      lyricsReqIdRef.current += 1;
      prevLyricsTrackIdRef.current = '';
      setLyricsData(null);
      setLyricsLoading(false);
      lastLyricsQueryKeyRef.current = '';
      lastLyricsFetchedDurRef.current = 0;
      return;
    }

    const isNewTrack = prevLyricsTrackIdRef.current !== currentTrack.id;
    const effectiveDuration = Math.round(actualAudioDuration > 0 ? actualAudioDuration : currentTrack.duration || 0);
    const catalogDuration = Math.round(currentTrack.duration || 0);

    if (isNewTrack) {
      prevLyricsTrackIdRef.current = currentTrack.id;
      lastLyricsQueryKeyRef.current = '';
      lastLyricsFetchedDurRef.current = 0;
      setLyricsData(null);
      setLyricsLoading(true);
      setManualLyricsScroll(false);
      setSyncOffsetMs(0);
    } else if (
      lastLyricsFetchedDurRef.current > 0 &&
      effectiveDuration > 0 &&
      Math.abs(effectiveDuration - lastLyricsFetchedDurRef.current) <= 3 &&
      lastLyricsQueryKeyRef.current.endsWith(`::t${showTranslation ? 1 : 0}:r${showRomanization ? 1 : 0}`)
    ) {
      setLyricsLoading(false);
      return;
    }

    const queryKey = `${currentTrack.id}::${effectiveDuration}::t${showTranslation ? 1 : 0}:r${showRomanization ? 1 : 0}`;
    if (queryKey === lastLyricsQueryKeyRef.current) {
      setLyricsLoading(false);
      return;
    }

    const myReqId = ++lyricsReqIdRef.current;
    const ctrl = new AbortController();
    const timeoutId = window.setTimeout(() => ctrl.abort(), 9500);
    if (isNewTrack) {
      setLyricsLoading(true);
    }

    const qs = new URLSearchParams({
      title: currentTrack.title,
      artist: currentTrack.artist,
    });
    if (currentTrack.album?.title) qs.set('album', currentTrack.album.title);
    if (effectiveDuration > 0) {
      qs.set('duration', String(effectiveDuration));
      qs.set('audioDuration', String(effectiveDuration));
    }
    if (catalogDuration > 0) {
      qs.set('catalogDuration', String(catalogDuration));
    }
    if (showTranslation) qs.set('translate', '1');
    if (showRomanization) qs.set('romanize', '1');

    fetchMusicJson<LyricsPayload>(`/api/music/lyrics?${qs}`, ctrl.signal)
      .then((data: LyricsPayload) => {
        if (lyricsReqIdRef.current !== myReqId) return;
        lastLyricsQueryKeyRef.current = queryKey;
        lastLyricsFetchedDurRef.current = effectiveDuration;
        setLyricsData((prev) => {
          if (data?.found && (data.lines?.length > 0 || data.plainLyrics || data.instrumental)) {
            return data;
          }
          if (!isNewTrack && prev?.found && (prev.lines?.length > 0 || prev.plainLyrics || prev.instrumental)) {
            return prev;
          }
          return data;
        });
        setLyricsLoading(false);
      })
      .catch(() => {
        if (lyricsReqIdRef.current !== myReqId) return;
        lastLyricsQueryKeyRef.current = queryKey;
        setLyricsData((prev) => {
          if (prev?.found && (prev.lines?.length > 0 || prev.plainLyrics || prev.instrumental)) {
            return prev;
          }
          return { ok: false, found: false, syncType: 'none', lines: [] };
        });
        setLyricsLoading(false);
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
      });

    return () => {
      window.clearTimeout(timeoutId);
      ctrl.abort();
    };
  }, [currentTrack?.id, actualAudioDuration, showTranslation, showRomanization, lyricsRetryNonce]);

  const streamLoadTimerRef = useRef<number | null>(null);

  const clearStallWatchdog = useCallback(() => {
    if (stallWatchdogRef.current !== null) {
      window.clearTimeout(stallWatchdogRef.current);
      stallWatchdogRef.current = null;
    }
  }, []);

  const clearStreamLoadTimer = useCallback(() => {
    clearStallWatchdog();
    if (streamLoadTimerRef.current !== null) {
      window.clearTimeout(streamLoadTimerRef.current);
      streamLoadTimerRef.current = null;
    }
  }, [clearStallWatchdog]);

  const destroyHls = useCallback(() => {
    clearStreamLoadTimer();
    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {}
      hlsRef.current = null;
    }
  }, [clearStreamLoadTimer]);

  // Synchronous user-gesture unlock for iOS Safari / Android Chrome / iPadOS HTML5 Audio
  const unlockAudioElement = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audioUnlockedRef.current) return;
    const curSrc = audio.getAttribute('src') || '';
    if (curSrc && !curSrc.startsWith('data:')) {
      audioUnlockedRef.current = true;
      return;
    }
    try {
      ignoreAudioEventsRef.current = true;
      audio.muted = true;
      audio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            audioUnlockedRef.current = true;
            try { audio.pause(); } catch {}
            audio.muted = isMutedRef.current;
            ignoreAudioEventsRef.current = false;
          })
          .catch(() => {
            audio.muted = isMutedRef.current;
            ignoreAudioEventsRef.current = false;
          });
      } else {
        audioUnlockedRef.current = true;
        audio.muted = isMutedRef.current;
        ignoreAudioEventsRef.current = false;
      }
    } catch {
      ignoreAudioEventsRef.current = false;
    }
  }, []);

  const advanceFallbackRef = useRef<(reqId: number, fromCursor?: number, resumeAtSec?: number) => Promise<void>>(
    async () => {}
  );

  const loadHtmlAudioSource = useCallback(
    async (src: string, isHlsHint: boolean, reqId: number, cursorIdx: number, resumeAtSec = 0) => {
      const audio = audioRef.current;
      if (!audio || reqId !== playRequestIdRef.current || !src) return;

      ignoreAudioEventsRef.current = false;
      activeSourceRef.current = { src, isHls: isHlsHint, cursorIdx };
      pendingResumeTimeRef.current = resumeAtSec > 1 ? resumeAtSec : 0;

      destroyHls();
      audio.pause();
      audio.removeAttribute('src');
      audio.playbackRate = 1;
      audio.muted = isMutedRef.current;
      audio.volume = isMutedRef.current ? 0 : volumeRef.current;

      const armLoadTimeout = () => {
        clearStreamLoadTimer();
        streamLoadTimerRef.current = window.setTimeout(() => {
          if (reqId !== playRequestIdRef.current) return;
          if (audio.readyState < 2) {
            destroyHls();
            void advanceFallbackRef.current(reqId, cursorIdx, pendingResumeTimeRef.current);
          }
        }, 12000);
      };

      const onReady = () => {
        clearStreamLoadTimer();
        audio.removeEventListener('canplay', onReady);
        audio.removeEventListener('playing', onReady);
      };
      audio.addEventListener('canplay', onReady, { once: true });
      audio.addEventListener('playing', onReady, { once: true });
      armLoadTimeout();

      const looksHls = isHlsHint || /\.m3u8(\?|$)/i.test(src);
      if (looksHls && Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          maxBufferLength: 60,
          maxMaxBufferLength: 120,
          ...(resumeAtSec > 1 ? { startPosition: resumeAtSec } : {}),
        });
        hlsRef.current = hls;
        let recoveredMedia = false;
        let recoveredNet = false;
        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (reqId !== playRequestIdRef.current) return;
          if (data?.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !recoveredNet) {
              recoveredNet = true;
              hls.startLoad();
              return;
            }
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMedia) {
              recoveredMedia = true;
              hls.recoverMediaError();
              return;
            }
            const resumeTime = Math.max(lastKnownTimeRef.current, audio.currentTime || 0);
            destroyHls();
            void advanceFallbackRef.current(reqId, cursorIdx, resumeTime);
          }
        });
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (reqId !== playRequestIdRef.current) return;
          void audio.play().catch((err: any) => {
            if (reqId !== playRequestIdRef.current) return;
            if (err?.name === 'NotAllowedError') {
              clearStreamLoadTimer();
              setIsTrackLoading(false);
              setIsPlaying(false);
              setPlaybackError('Tap Play to start audio');
              return;
            }
            const resumeTime = Math.max(lastKnownTimeRef.current, audio.currentTime || 0);
            destroyHls();
            void advanceFallbackRef.current(reqId, cursorIdx, resumeTime);
          });
        });
        hls.loadSource(src);
        hls.attachMedia(audio);
        return;
      }

      audio.src = src;
      audio.playbackRate = 1;
      try {
        audio.load();
      } catch {}
      try {
        await audio.play();
      } catch (err: any) {
        if (reqId !== playRequestIdRef.current) return;
        if (err?.name === 'NotAllowedError') {
          clearStreamLoadTimer();
          setIsTrackLoading(false);
          setIsPlaying(false);
          setPlaybackError('Tap Play to start audio');
          return;
        }
        if (err?.name === 'AbortError') return;
        clearStreamLoadTimer();
        await advanceFallbackRef.current(reqId, cursorIdx, pendingResumeTimeRef.current);
      }
    },
    [clearStreamLoadTimer, destroyHls]
  );

  const buildYtStreamUrl = useCallback(async (videoId: string): Promise<string> => {
    const po = await getYouTubePoContextForVideo(videoId).catch(() => null);
    const qs = new URLSearchParams({ v: videoId, audio: '1' });
    const active = currentTrackRef.current;
    if (active?.title) qs.set('title', active.title);
    if (active?.artist) qs.set('artist', active.artist);
    if (active?.duration && active.duration > 0) qs.set('duration', String(Math.round(active.duration)));
    if (po?.poToken) qs.set('pot', po.poToken);
    if (po?.visitorData) qs.set('vd', po.visitorData);
    return `/api/yt-stream?${qs.toString()}`;
  }, []);

  const advanceFallbackOrFail = useCallback(
    async (reqId: number, fromCursor?: number, resumeAtSec = 0) => {
      if (reqId !== playRequestIdRef.current) return;
      if (fromCursor !== undefined && fromCursor !== fallbackCursorRef.current) return;

      const nextIdx = fallbackCursorRef.current + 1;
      if (nextIdx < fallbackChainRef.current.length) {
        fallbackCursorRef.current = nextIdx;
        const candidate = fallbackChainRef.current[nextIdx];
        const nextUrl = candidate.ytmId
          ? await buildYtStreamUrl(candidate.ytmId)
          : candidate.url;
        if (reqId !== playRequestIdRef.current) return;
        await loadHtmlAudioSource(nextUrl, Boolean(candidate.isHls), reqId, nextIdx, resumeAtSec);
        return;
      }

      const track = currentTrackRef.current;
      if (!fallbackLookupTriedRef.current && track) {
        fallbackLookupTriedRef.current = true;
        fallbackCursorRef.current = nextIdx;
        try {
          const qs = new URLSearchParams({
            title: track.title,
            artist: track.artist,
          });
          if (track.duration > 0) qs.set('duration', String(Math.round(track.duration)));
          const fb = await fetchMusicJson<{
            ok?: boolean;
            streamUrl?: string;
            isHls?: boolean;
            matchedDuration?: number;
          }>(`/api/music/fallback?${qs.toString()}`);
          if (reqId !== playRequestIdRef.current) return;
          if (fb?.ok && fb?.streamUrl) {
            if (fb.matchedDuration && fb.matchedDuration > 10) {
              setActualAudioDuration(fb.matchedDuration);
            }
            await loadHtmlAudioSource(fb.streamUrl, Boolean(fb.isHls), reqId, nextIdx, resumeAtSec);
            return;
          }
        } catch {}
      }

      if (reqId === playRequestIdRef.current) {
        clearStreamLoadTimer();
        shouldBePlayingRef.current = false;
        setIsTrackLoading(false);
        setIsPlaying(false);
        setPlaybackError('Connection lost — tap Play to reconnect.');
      }
    },
    [buildYtStreamUrl, clearStreamLoadTimer, loadHtmlAudioSource]
  );

  const armStallRecovery = useCallback(() => {
    clearStallWatchdog();
    const audio = audioRef.current;
    if (!audio || !shouldBePlayingRef.current) return;
    const reqId = playRequestIdRef.current;
    const snapTime = audio.currentTime;
    const cursorIdx = fallbackCursorRef.current;
    stallWatchdogRef.current = window.setTimeout(() => {
      if (reqId !== playRequestIdRef.current || !shouldBePlayingRef.current) return;
      const el = audioRef.current;
      if (!el || el.paused) return;
      if (el.currentTime <= snapTime + 0.05 && (el.readyState < 3 || el.networkState === 2)) {
        const resumeSec = Math.max(lastKnownTimeRef.current, el.currentTime || 0);
        // yt-stream upstreams throttle to a trickle after the first chunk;
        // reloading the same URL never recovers — advance to the next
        // fallback source immediately instead of burning a retry cycle.
        const isThrottledYtStream = activeSourceRef.current.src.includes('/api/yt-stream');
        if (midSongRetryCountRef.current < 1 && activeSourceRef.current.src && !isThrottledYtStream) {
          midSongRetryCountRef.current += 1;
          void loadHtmlAudioSource(
            activeSourceRef.current.src,
            activeSourceRef.current.isHls,
            reqId,
            cursorIdx,
            resumeSec
          );
        } else {
          void advanceFallbackOrFail(reqId, cursorIdx, resumeSec);
        }
      }
    }, 8500);
  }, [advanceFallbackOrFail, clearStallWatchdog, loadHtmlAudioSource]);

  useEffect(() => {
    advanceFallbackRef.current = advanceFallbackOrFail;
  }, [advanceFallbackOrFail]);

  // Auto-resume on network restore or mobile wake / tab return when user was actively listening
  useEffect(() => {
    const resumeIfNeeded = () => {
      const audio = audioRef.current;
      if (!audio || !currentTrackRef.current || !shouldBePlayingRef.current) return;
      const src = audio.getAttribute('src') || '';
      if (!src || src.startsWith('data:')) return;
      if (audio.error || audio.readyState === 0) {
        const resumeSec = Math.max(lastKnownTimeRef.current, audio.currentTime || 0);
        if (activeSourceRef.current.src) {
          void loadHtmlAudioSource(
            activeSourceRef.current.src,
            activeSourceRef.current.isHls,
            playRequestIdRef.current,
            activeSourceRef.current.cursorIdx,
            resumeSec
          );
        }
      } else if (audio.paused) {
        void audio.play().catch(() => {});
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') resumeIfNeeded();
    };
    window.addEventListener('online', resumeIfNeeded);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', resumeIfNeeded);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadHtmlAudioSource]);

  // Load & Play currentTrack strictly via same-origin proxied HTML5 Audio (zero YouTube embeds)
  useEffect(() => {
    const track = currentTrack;
    const audio = audioRef.current;
    currentTrackRef.current = track;
    if (!track || !audio) return;

    const reqId = ++playRequestIdRef.current;
    shouldBePlayingRef.current = true;
    lastKnownTimeRef.current = 0;
    pendingResumeTimeRef.current = 0;
    midSongRetryCountRef.current = 0;
    activeSourceRef.current = { src: '', isHls: false, cursorIdx: 0 };

    destroyHls();
    ignoreAudioEventsRef.current = true;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    ignoreAudioEventsRef.current = false;

    fallbackChainRef.current = [];
    fallbackCursorRef.current = 0;
    fallbackLookupTriedRef.current = false;

    setIsTrackLoading(true);
    setPlaybackError(null);
    setCurrentTime(0);
    setPreciseMs(0);
    setDuration(track.duration || 0);
    setActualAudioDuration(0);

    // Record in Recently Played
    setRecentTracks((prev) => {
      const next = [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 30);
      saveStoredTracks(RECENT_STORAGE_KEY, next);
      return next;
    });

    (async () => {
      try {
        const qs = new URLSearchParams({
          id: track.id,
          title: track.title,
          artist: track.artist,
        });
        if (track.scId) qs.set('scId', String(track.scId));
        if (track.ytmId) qs.set('ytmId', track.ytmId);
        if (track.duration > 0) qs.set('duration', String(Math.round(track.duration)));

        const data = await fetchMusicJson<{
          ok?: boolean;
          streamUrl?: string;
          isHls?: boolean;
          kind?: string;
          ytmId?: string;
          altYtmIds?: string[];
          fallbackStreams?: Array<{ url: string; isHls?: boolean; source?: string; matchedDuration?: number }>;
          matchedDuration?: number;
          error?: string;
        }>(`/api/music/resolve?${qs}`);
        if (reqId !== playRequestIdRef.current) return;

        if (data?.matchedDuration && data.matchedDuration > 10) {
          setActualAudioDuration(data.matchedDuration);
        }

        const chain: Array<{ url: string; isHls?: boolean; ytmId?: string }> = [];
        const queuedYtmIds = new Set<string>();

        if (data?.kind === 'ytm' && data?.ytmId) {
          chain.push({ url: '', ytmId: data.ytmId, isHls: false });
          queuedYtmIds.add(data.ytmId);
        } else if (data?.streamUrl) {
          chain.push({ url: data.streamUrl, isHls: Boolean(data.isHls) });
        }

        if (Array.isArray(data?.fallbackStreams)) {
          for (const fb of data.fallbackStreams) {
            if (!fb?.url) continue;
            if (fb.url.startsWith('/api/yt-stream')) {
              const m = fb.url.match(/[?&]v=([^&]+)/);
              const vid = m ? decodeURIComponent(m[1]) : '';
              if (vid && !queuedYtmIds.has(vid)) {
                queuedYtmIds.add(vid);
                chain.push({ url: '', ytmId: vid, isHls: false });
                continue;
              }
            }
            if (!chain.some((c) => c.url === fb.url)) {
              chain.push({ url: fb.url, isHls: Boolean(fb.isHls) });
            }
          }
        }

        const altIds = [
          ...(data?.kind !== 'ytm' && data?.ytmId ? [data.ytmId] : []),
          ...(Array.isArray(data?.altYtmIds) ? data.altYtmIds : []),
        ];
        for (const vid of altIds) {
          if (vid && !queuedYtmIds.has(vid)) {
            queuedYtmIds.add(vid);
            chain.push({ url: '', ytmId: vid, isHls: false });
          }
        }

        if (chain.length === 0) {
          fallbackChainRef.current = [];
          fallbackCursorRef.current = 0;
          await advanceFallbackOrFail(reqId);
          return;
        }

        fallbackChainRef.current = chain;
        fallbackCursorRef.current = 0;
        const first = chain[0];
        const firstUrl = first.ytmId ? await buildYtStreamUrl(first.ytmId) : first.url;
        if (reqId !== playRequestIdRef.current) return;
        await loadHtmlAudioSource(firstUrl, Boolean(first.isHls), reqId, 0);
      } catch {
        if (reqId === playRequestIdRef.current) {
          fallbackChainRef.current = [];
          fallbackCursorRef.current = -1;
          await advanceFallbackOrFail(reqId);
        }
      }
    })();

    return () => {
      destroyHls();
    };
  }, [currentTrack?.id, advanceFallbackOrFail, buildYtStreamUrl, destroyHls, loadHtmlAudioSource]);

  // Run high-resolution lyric sync loop ONLY while Music tab + Lyrics stage are actively visible.
  // When lyrics are closed, native audio `onTimeUpdate` keeps progress bars in sync with zero 60fps CPU overhead.
  useEffect(() => {
    if (!isPlaying || !isActive || !isLyricsOpen) return;
    const isPerfLite =
      typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
    const minIntervalMs = isPerfLite ? 50 : 16;
    let rafId = 0;
    let lastTickAt = 0;
    let stopped = false;

    const tick = (now: number) => {
      if (stopped || (typeof document !== 'undefined' && document.hidden)) return;
      if (now - lastTickAt >= minIntervalMs) {
        lastTickAt = now;
        const audio = audioRef.current;
        if (audio && !ignoreAudioEventsRef.current) {
          setPreciseMs(audio.currentTime * 1000);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (stopped) return;
      window.cancelAnimationFrame(rafId);
      if (!document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (typeof document === 'undefined' || !document.hidden) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      stopped = true;
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isPlaying, isActive, isLyricsOpen]);

  // Track actions
  const playTrackFromList = useCallback((track: MusicTrack, list?: MusicTrack[]) => {
    unlockAudioElement();
    shouldBePlayingRef.current = true;
    const sourceList = list && list.length > 0 ? list : [track];
    const idx = sourceList.findIndex((t) => t.id === track.id);
    if (idx === -1) {
      setQueue([track, ...sourceList]);
      setQueueIndex(0);
    } else {
      setQueue(sourceList);
      setQueueIndex(idx);
    }
  }, [unlockAudioElement]);

  const addToQueue = useCallback((track: MusicTrack) => {
    setQueue((prev) => {
      if (prev.length === 0) {
        unlockAudioElement();
        shouldBePlayingRef.current = true;
        setQueueIndex(0);
        return [track];
      }
      return [...prev, track];
    });
  }, [unlockAudioElement]);

  const togglePlayPause = useCallback(() => {
    if (!currentTrack) return;
    unlockAudioElement();
    const audio = audioRef.current;
    if (!audio) return;
    const curSrc = audio.getAttribute('src') || '';

    if (playbackError === 'Tap Play to start audio' && curSrc && !curSrc.startsWith('data:')) {
      setPlaybackError(null);
      shouldBePlayingRef.current = true;
      void audio.play().catch(() => {
        setPlaybackError('Tap Play to start audio');
      });
      return;
    }

    if (playbackError) {
      setPlaybackError(null);
      shouldBePlayingRef.current = true;
      const resumeSec = Math.max(lastKnownTimeRef.current, audio.currentTime || 0);
      if (fallbackCursorRef.current >= fallbackChainRef.current.length) {
        fallbackCursorRef.current = -1;
        fallbackLookupTriedRef.current = false;
      }
      void advanceFallbackOrFail(playRequestIdRef.current, undefined, resumeSec);
      return;
    }

    if (audio.paused) {
      shouldBePlayingRef.current = true;
      if ((!curSrc || curSrc.startsWith('data:')) && activeSourceRef.current.src) {
        const resumeSec = Math.max(lastKnownTimeRef.current, audio.currentTime || 0);
        void loadHtmlAudioSource(
          activeSourceRef.current.src,
          activeSourceRef.current.isHls,
          playRequestIdRef.current,
          activeSourceRef.current.cursorIdx,
          resumeSec
        );
      } else {
        void audio.play().catch(() => {});
      }
    } else {
      shouldBePlayingRef.current = false;
      clearStallWatchdog();
      audio.pause();
    }
  }, [currentTrack, playbackError, advanceFallbackOrFail, clearStallWatchdog, loadHtmlAudioSource, unlockAudioElement]);

  const handleNext = useCallback(() => {
    unlockAudioElement();
    if (queue.length === 0) return;
    if (repeatMode === 'one' && audioRef.current) {
      shouldBePlayingRef.current = true;
      audioRef.current.currentTime = 0;
      void audioRef.current.play().catch(() => {});
      return;
    }
    if (shuffleOn && queue.length > 1) {
      let nextIdx = queueIndex;
      while (nextIdx === queueIndex) {
        nextIdx = Math.floor(Math.random() * queue.length);
      }
      setQueueIndex(nextIdx);
      return;
    }
    if (queueIndex < queue.length - 1) {
      setQueueIndex(queueIndex + 1);
    } else if (repeatMode === 'all') {
      setQueueIndex(0);
    } else {
      shouldBePlayingRef.current = false;
      setIsPlaying(false);
    }
  }, [queue.length, queueIndex, repeatMode, shuffleOn, unlockAudioElement]);

  useEffect(() => {
    handleNextRef.current = handleNext;
  }, [handleNext]);

  const handlePrev = useCallback(() => {
    unlockAudioElement();
    const activeSec = Number(audioRef.current?.currentTime || 0);
    if (activeSec > 3) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      lastKnownTimeRef.current = 0;
      setCurrentTime(0);
      setPreciseMs(0);
      return;
    }
    if (queueIndex > 0) {
      setQueueIndex(queueIndex - 1);
    } else if (repeatMode === 'all' && queue.length > 0) {
      setQueueIndex(queue.length - 1);
    }
  }, [queueIndex, queue.length, repeatMode, unlockAudioElement]);

  const seekToMs = useCallback((ms: number) => {
    if (!currentTrack) return;
    const trackDur = duration || currentTrack.duration || 300;
    // Safety clamp: never seek past (trackDur - 2.5s) to prevent accidentally triggering onEnded and switching songs
    const maxSafeSec = Math.max(0, trackDur - 2.5);
    const targetSec = Math.min(Math.max(0, ms / 1000), maxSafeSec);
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.currentTime = targetSec;
    } catch {}
    setCurrentTime(targetSec);
    setPreciseMs(targetSec * 1000);
    if (audio.paused) {
      void audio.play().catch(() => {});
    }
  }, [currentTrack, duration]);

  const toggleLikeTrack = useCallback((track: MusicTrack) => {
    setLikedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      const next = exists ? prev.filter((t) => t.id !== track.id) : [track, ...prev];
      saveStoredTracks(LIKED_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const likedIdSet = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);

  const syncMs = Math.max(0, preciseMs + syncOffsetMs);

  // Determine active lyric line index cleanly on beat (never falsely highlights first line during long intros)
  const activeLineIndex = useMemo(() => {
    const lines = lyricsData?.lines || [];
    if (lines.length === 0) return -1;
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      if (syncMs >= line.startMs - 80) {
        if (line.endMs > 0 && syncMs > line.endMs + 2500) {
          const nextLine = lines[i + 1];
          if (nextLine && syncMs < nextLine.startMs - 80) {
            return -1;
          }
        }
        return i;
      }
    }
    return -1;
  }, [lyricsData?.lines, syncMs]);

  // Smooth auto-scroll synced lyric stage unless user scrolled manually or music/lyrics are still loading
  useEffect(() => {
    if (!isLyricsOpen || isLyricsScrollLocked || manualLyricsScroll || activeLineIndex < 0) return;
    const container = lyricsContainerRef.current;
    const lineEl = activeLineRef.current;
    if (!container || !lineEl) return;
    const targetTop =
      lineEl.offsetTop - container.clientHeight * 0.36 + lineEl.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  }, [activeLineIndex, isLyricsOpen, isLyricsScrollLocked, manualLyricsScroll]);

  const handleLyricsUserScroll = () => {
    if (isLyricsScrollLocked) return;
    setManualLyricsScroll(true);
    if (autoScrollTimerRef.current) window.clearTimeout(autoScrollTimerRef.current);
    autoScrollTimerRef.current = window.setTimeout(() => {
      setManualLyricsScroll(false);
    }, 6000);
  };

  // Spotlight track for Home Hero
  const spotlightTrack = useMemo(() => {
    return shelves[0]?.tracks?.[0] || null;
  }, [shelves]);

  // Reusable Track Row
  const renderTrackRow = (track: MusicTrack, list: MusicTrack[], index: number, showAlbumCol = true) => {
    const active = currentTrack?.id === track.id;
    const liked = likedIdSet.has(track.id);

    return (
      <div
        key={track.id}
        onClick={() => playTrackFromList(track, list)}
        className={`group flex items-center gap-2.5 @md:gap-3 @xl:gap-4 px-2.5 @md:px-3.5 py-2.5 min-h-[58px] rounded-xl cursor-pointer transition-colors duration-150 overflow-hidden ${
          active
            ? 'bg-[var(--brand-blue)]/[0.09] text-[var(--brand-blue)] dark:bg-white/[0.08] dark:text-white'
            : 'hover:bg-slate-100/80 dark:hover:bg-white/[0.045]'
        }`}
      >
        <div className="w-5 @md:w-6 text-center text-xs font-medium text-slate-400 tabular-nums shrink-0">
          {active && isPlaying ? (
            <span className="inline-flex items-end gap-[2px] h-3.5 justify-center" aria-hidden="true">
              {[0, 0.16, 0.32].map((delay, idx) => (
                <motion.span
                  key={idx}
                  className="w-[2.5px] h-3.5 rounded-full bg-[var(--brand-blue)] origin-bottom"
                  animate={{ scaleY: [0.3, 1, 0.45, 0.85, 0.3] }}
                  transition={{ duration: 0.9, repeat: Infinity, delay, ease: 'easeInOut' }}
                />
              ))}
            </span>
          ) : (
            <>
              <span className="group-hover:hidden">{track.trackNumber || index + 1}</span>
              <Play className="w-3.5 h-3.5 hidden group-hover:inline-block text-slate-800 dark:text-white fill-current" />
            </>
          )}
        </div>

        <CoverImage src={track.cover || track.album?.cover} alt={track.title} className="w-10 h-10 @md:w-11 @md:h-11 shrink-0" />

        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`text-sm font-medium truncate ${
                active ? 'text-[var(--brand-blue)] dark:text-[var(--brand-accent-tint)]' : 'text-slate-900 dark:text-white'
              }`}
            >
              {track.title}
            </span>
            {track.explicit && (
              <span
                title="Explicit"
                className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] bg-slate-200 dark:bg-white/15 text-[9px] font-bold text-slate-600 dark:text-slate-300 shrink-0"
              >
                E
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate min-w-0">
            {track.artists.map((art, aIdx) => (
              <React.Fragment key={`${art.name}-${aIdx}`}>
                {aIdx > 0 && ', '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void openArtistByRef(art);
                  }}
                  className="hover:underline hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  {art.name}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>

        {showAlbumCol && track.album?.title && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void openAlbumByRef(track.album, track.artist);
            }}
            className="hidden @4xl:block w-32 @6xl:w-44 shrink-0 text-left text-xs text-slate-500 dark:text-slate-400 truncate hover:underline hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            {track.album.title}
          </button>
        )}

        <div className="flex items-center gap-0.5 @md:gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => toggleLikeTrack(track)}
            aria-label={liked ? 'Remove from liked songs' : 'Like song'}
            className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
              liked
                ? 'text-rose-500'
                : 'text-slate-400 opacity-75 @md:opacity-60 group-hover:opacity-100 hover:text-rose-500'
            }`}
          >
            <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => addToQueue(track)}
            title="Add to queue"
            aria-label="Add to queue"
            className="press hidden @lg:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-slate-400 @md:opacity-0 group-hover:opacity-100 hover:text-slate-800 dark:hover:text-white transition-[opacity,color] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <span className="hidden @md:inline-block w-10 shrink-0 text-right text-xs text-slate-400 tabular-nums">
            {track.duration > 0 ? formatTime(track.duration) : '—'}
          </span>
        </div>
      </div>
    );
  };

  const trimmedSearchQuery = searchQuery.trim();
  const searchPending =
    trimmedSearchQuery !== '' &&
    (searchLoading || searchSettledQuery !== trimmedSearchQuery);
  const searchFailedForCurrentQuery =
    searchError !== null && searchErrorQuery === trimmedSearchQuery;

  return (
    <>
      {/* Persistent Proxied HTML5 Audio Engine (never unmounted when switching Frosted tabs; zero embeds) */}
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onPlay={(e) => {
          const src = e.currentTarget.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          clearStallWatchdog();
          setIsPlaying(true);
          setIsTrackLoading(false);
        }}
        onPause={(e) => {
          const src = e.currentTarget.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          setIsPlaying(false);
        }}
        onPlaying={(e) => {
          const src = e.currentTarget.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          clearStallWatchdog();
          setIsPlaying(true);
          setIsTrackLoading(false);
          setPlaybackError(null);
        }}
        onWaiting={(e) => {
          const src = e.currentTarget.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          setIsTrackLoading(true);
          armStallRecovery();
        }}
        onStalled={(e) => {
          const src = e.currentTarget.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          armStallRecovery();
        }}
        onCanPlay={(e) => {
          const el = e.currentTarget;
          const src = el.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          clearStallWatchdog();
          if (pendingResumeTimeRef.current > 1 && el.currentTime < 1) {
            const target = pendingResumeTimeRef.current;
            pendingResumeTimeRef.current = 0;
            try {
              el.currentTime = target;
            } catch {}
          }
          setIsTrackLoading(false);
        }}
        onLoadedData={(e) => {
          const src = e.currentTarget.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          setIsTrackLoading(false);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const src = el.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          clearStallWatchdog();
          if (el.currentTime > 0) lastKnownTimeRef.current = el.currentTime;
          setCurrentTime(el.currentTime);
          setPreciseMs(el.currentTime * 1000);
        }}
        onSeeked={(e) => {
          const el = e.currentTarget;
          const src = el.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          lastKnownTimeRef.current = el.currentTime;
          setCurrentTime(el.currentTime);
          setPreciseMs(el.currentTime * 1000);
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          const src = el.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          el.playbackRate = playbackRate;
          const d = el.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
            if (d > 10) setActualAudioDuration(Math.round(d));
          }
          if (pendingResumeTimeRef.current > 1) {
            const target =
              Number.isFinite(d) && d > 3 ? Math.min(pendingResumeTimeRef.current, d - 1.5) : pendingResumeTimeRef.current;
            pendingResumeTimeRef.current = 0;
            try {
              el.currentTime = Math.max(0, target);
            } catch {}
          }
        }}
        onEnded={(e) => {
          const src = e.currentTarget.getAttribute('src') || '';
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          clearStallWatchdog();
          handleNext();
        }}
        onError={(e) => {
          const el = e.currentTarget;
          const src = el.getAttribute('src') || '';
          if (hlsRef.current) return;
          if (ignoreAudioEventsRef.current || !src || src.startsWith('data:')) return;
          clearStreamLoadTimer();
          const resumeSec = Math.max(lastKnownTimeRef.current, el.currentTime || 0);
          if (resumeSec > 2 && midSongRetryCountRef.current < 1 && activeSourceRef.current.src) {
            midSongRetryCountRef.current += 1;
            void loadHtmlAudioSource(
              activeSourceRef.current.src,
              activeSourceRef.current.isHls,
              playRequestIdRef.current,
              fallbackCursorRef.current,
              resumeSec
            );
            return;
          }
          void advanceFallbackOrFail(playRequestIdRef.current, fallbackCursorRef.current, resumeSec);
        }}
      />

      {/* Slim Docked Mini-Player when User Switches to Another Frosted Tab While Music Plays */}
      {!isActive && currentTrack && (
        <div className="frost-toast fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-5 right-4 left-4 sm:left-auto z-[90] flex items-center gap-3 sm:max-w-sm max-w-md px-3.5 py-2.5 rounded-2xl transition-colors">
          <button
            type="button"
            onClick={() => onReturnToMusic?.()}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            <CoverImage src={currentTrack.cover} alt={currentTrack.title} className="w-10 h-10" />
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate leading-snug">
                {currentTrack.title}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {currentTrack.artist}
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next track"
            className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={stopPlayback}
            aria-label="Stop music"
            title="Stop music"
            className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Music Workspace */}
      <div className={`${isActive ? 'flex' : 'hidden'} @container flex-1 flex-col min-h-0 h-full w-full overflow-hidden`}>
        {/* Frosted Glass Header & Search Bar */}
        <header className="shrink-0 px-4 @md:px-6 @3xl:px-10 pt-4 pb-3 frost-bar space-y-3">
          <div className="max-w-[1440px] mx-auto flex flex-col @2xl:flex-row @2xl:items-center gap-3 @2xl:gap-5">
            <div className="flex items-center justify-between @2xl:justify-start gap-2 min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                {navStack.length > 1 && !searchQuery && (
                  <button
                    type="button"
                    onClick={goBack}
                    aria-label="Go back"
                    className="frost-control press min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                <div className="relative rounded-xl overflow-hidden shrink-0">
                  <BorderBeam size={80} duration={14} borderWidth={1} />
                  <GooeyTabs
                    activeIndex={
                      !searchQuery && currentPage.kind === 'library' ? 1 : 0
                    }
                    onActiveIndexChange={(idx) => {
                      if (idx === 0) {
                        setSearchQuery('');
                        setNavStack([{ kind: 'home' }]);
                        return;
                      }
                      setSearchQuery('');
                      setNavStack([{ kind: 'library' }]);
                    }}
                    className="rounded-xl pb-1"
                  >
                    <GooeyTabs.List aria-label="Music navigation">
                      <GooeyTabs.Tab color="bg-blue-600">
                        <GooeyTabs.Icon>
                          <Compass />
                        </GooeyTabs.Icon>
                        <GooeyTabs.Label>Discover</GooeyTabs.Label>
                      </GooeyTabs.Tab>
                      <GooeyTabs.Tab
                        color="bg-purple-600"
                        badge={likedTracks.length > 0 ? likedTracks.length : undefined}
                      >
                        <GooeyTabs.Icon>
                          <Library />
                        </GooeyTabs.Icon>
                        <GooeyTabs.Label>Library</GooeyTabs.Label>
                      </GooeyTabs.Tab>
                    </GooeyTabs.List>
                  </GooeyTabs>
                </div>
              </div>

              {currentTrack && (
                <button
                  type="button"
                  onClick={() => setIsLyricsOpen(true)}
                  className="frost-control press @2xl:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-zinc-700 dark:text-white cursor-pointer shrink-0"
                >
                  <Mic2 className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                  <span>Lyrics</span>
                </button>
              )}
            </div>

            <motion.div
              layout
              transition={{ type: 'spring', stiffness: 320, damping: 34, mass: 0.7 }}
              className="flex w-full @2xl:w-auto items-center justify-end @2xl:ml-auto shrink-0"
            >
              <GooeyInput
                placeholder="Search music..."
                value={searchQuery}
                onValueChange={setSearchQuery}
                collapsedWidth={138}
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
            </motion.div>
          </div>

          {/* Frosted Mood / Genre Pills — smoothly collapse while searching */}
          <AnimatePresence initial={false}>
            {currentPage.kind === 'home' && !searchQuery && (
              <motion.div
                key="music-mood-pills"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: smoothEase }}
                className="max-w-[1440px] mx-auto overflow-hidden"
              >
                <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pt-0.5 pb-0.5">
                  {['Top Hits', 'Hip-Hop', 'R&B', 'Pop', 'Lo-Fi Beats', 'Electronic', 'Rock', 'Late Night Chill'].map(
                    (mood) => (
                      <button
                        key={mood}
                        type="button"
                        onClick={() => setSearchQuery(mood)}
                        className="frost-control press rounded-full px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-200 dark:hover:text-white hover:border-[var(--brand-blue)]/45 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        {mood}
                      </button>
                    )
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        {/* Scrollable Content Region (always freely scrollable) */}
        <div className="flex-1 min-h-0 px-4 @md:px-6 @3xl:px-10 py-6 overflow-y-auto overflow-x-hidden">
          <div className="max-w-[1440px] mx-auto space-y-8 @xl:space-y-10 pb-16">
            {/* Search Results */}
            {trimmedSearchQuery ? (
              searchPending ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 7 }).map((_, i) => (
                    <div key={i} className="h-14 rounded-xl bg-slate-200/70 dark:bg-white/[0.06]" />
                  ))}
                </div>
              ) : searchFailedForCurrentQuery ? (
                <div className="py-16 text-center space-y-3">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{searchError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchLoading(true);
                      setSearchRetryNonce((n) => n + 1);
                    }}
                    className="px-4 py-2 rounded-xl bg-[var(--brand-blue)] text-white text-sm font-medium cursor-pointer"
                  >
                    Try again
                  </button>
                </div>
              ) : searchResults ? (
                <motion.div
                  key={`music-search-${searchSettledQuery}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: smoothEase }}
                  className="space-y-8"
                >

                  {searchResults.artists.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Artists</h2>
                      <div className="grid grid-cols-2 @md:grid-cols-4 @2xl:grid-cols-6 gap-3 @md:gap-4">
                        {searchResults.artists.slice(0, 6).map((artist) => (
                          <button
                            key={`${artist.id ?? artist.name}`}
                            type="button"
                            onClick={() => void openArtistByRef({ id: artist.id, name: artist.name }, artist)}
                            className="group text-center p-3 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-white/[0.05] transition-colors cursor-pointer min-w-0"
                          >
                            <CoverImage
                              src={getArtistImageUrl(artist.name, artist.picture)}
                              alt={artist.name}
                              className="w-24 h-24 mx-auto shadow-md"
                              rounded="rounded-full"
                            />
                            <div className="mt-2.5 text-sm font-medium text-slate-900 dark:text-white truncate">
                              {artist.name}
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {searchResults.tracks.length > 0 && (
                    <section className="space-y-2">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Songs</h2>
                      <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                        {searchResults.tracks.map((track, idx) =>
                          renderTrackRow(track, searchResults.tracks, idx)
                        )}
                      </div>
                    </section>
                  )}

                  {searchResults.albums.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Albums</h2>
                      <div className="grid grid-cols-2 @md:grid-cols-3 @2xl:grid-cols-5 @4xl:grid-cols-6 gap-3 @md:gap-4">
                        {searchResults.albums.slice(0, 12).map((album) => (
                          <button
                            key={album.id}
                            type="button"
                            onClick={() => pushPage({ kind: 'album', albumId: album.id, preview: album })}
                            className="group text-left p-2.5 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                          >
                            <CoverImage
                              src={album.cover}
                              alt={album.title}
                              className="w-full aspect-square shadow-sm"
                              rounded="rounded-xl"
                            />
                            <div className="mt-2 text-sm font-medium text-slate-900 dark:text-white truncate">
                              {album.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {album.artist}
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {searchResults.tracks.length === 0 &&
                    searchResults.albums.length === 0 &&
                    searchResults.artists.length === 0 && (
                      <div className="py-16 text-center text-slate-500 dark:text-slate-400 text-sm">
                        No songs, albums, or artists matched "{searchQuery}".
                      </div>
                    )}
                </motion.div>
              ) : null
            ) : currentPage.kind === 'library' ? (
              /* Library View: Liked Songs & Recently Played */
              <motion.div
                key="music-library-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: smoothEase }}
                className="space-y-8"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                      Library
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      Your saved songs and recent listening history
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 @2xl:grid-cols-2 gap-4">
                  <SpotlightCard className="p-5 rounded-2xl">
                    <div className="flex items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs font-medium text-rose-500">
                          <Heart className="w-3.5 h-3.5 fill-current" />
                          <span>Liked Songs</span>
                        </div>
                        <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {likedTracks.length}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {likedTracks.length === 1 ? 'Saved track ready to play' : 'Saved tracks ready to play'}
                        </p>
                      </div>
                      {likedTracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => playTrackFromList(likedTracks[0], likedTracks)}
                          className="press inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Play All</span>
                        </button>
                      )}
                    </div>
                  </SpotlightCard>

                  <SpotlightCard className="p-5 rounded-2xl">
                    <div className="flex items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs font-medium text-[var(--brand-blue)]">
                          <Disc3 className="w-3.5 h-3.5" />
                          <span>Recently Played</span>
                        </div>
                        <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {recentTracks.length}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Quick access to tracks you played
                        </p>
                      </div>
                      {recentTracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => playTrackFromList(recentTracks[0], recentTracks)}
                          className="press inline-flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Resume</span>
                        </button>
                      )}
                    </div>
                  </SpotlightCard>
                </div>

                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                      Liked Songs
                    </h2>
                    {likedTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => playTrackFromList(likedTracks[0], likedTracks)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--brand-blue)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play All</span>
                      </button>
                    )}
                  </div>
                  {likedTracks.length === 0 ? (
                    <div className="py-12 px-4 rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-center space-y-3">
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Tap the heart next to any song to save it here.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setNavStack([{ kind: 'home' }]);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer hover:opacity-90"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>Explore Discover</span>
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                      {likedTracks.map((t, i) => renderTrackRow(t, likedTracks, i))}
                    </div>
                  )}
                </section>

                {recentTracks.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                        Recently Played
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setRecentTracks([]);
                          saveStoredTracks(RECENT_STORAGE_KEY, []);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear history</span>
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                      {recentTracks.map((t, i) => renderTrackRow(t, recentTracks, i))}
                    </div>
                  </section>
                )}
              </motion.div>
            ) : currentPage.kind === 'album' ? (
              /* Album Detail Page */
              detailLoading && (!albumDetail || albumDetail.album.id !== currentPage.albumId) ? (
                <div className="py-24 flex justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--brand-blue)]" />
                </div>
              ) : albumDetail ? (
                <div className="space-y-8">
                  <div className="flex flex-col @2xl:flex-row items-center @2xl:items-end gap-6">
                    <CoverImage
                      src={albumDetail.album.cover}
                      alt={albumDetail.album.title}
                      className="w-36 h-36 @2xl:w-52 @2xl:h-52 shadow-2xl shrink-0"
                      rounded="rounded-2xl"
                    />
                    <div className="text-center @2xl:text-left space-y-2 min-w-0 max-w-full">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Album{albumDetail.album.releaseDate ? ` · ${albumDetail.album.releaseDate.slice(0, 4)}` : ''}
                      </div>
                      <h1 className="text-2xl @2xl:text-4xl font-bold text-slate-900 dark:text-white tracking-tight [text-wrap:balance] break-words">
                        {albumDetail.album.title}
                      </h1>
                      <div className="flex flex-wrap items-center justify-center @2xl:justify-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                        <button
                          type="button"
                          onClick={() =>
                            void openArtistByRef({
                              id: albumDetail.album.artistId,
                              name: albumDetail.album.artist,
                            })
                          }
                          className="font-semibold hover:underline cursor-pointer"
                        >
                          {albumDetail.album.artist}
                        </button>
                        {albumDetail.album.releaseDate && (
                          <span className="text-slate-400 tabular-nums">
                            {albumDetail.album.releaseDate.slice(0, 4)}
                          </span>
                        )}
                      </div>
                      <div className="pt-2 flex flex-wrap items-center justify-center @2xl:justify-start gap-2.5">
                        {albumDetail.tracks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => playTrackFromList(albumDetail.tracks[0], albumDetail.tracks)}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--brand-blue)] text-white text-sm font-semibold hover:opacity-90 cursor-pointer"
                          >
                            <Play className="w-4 h-4 fill-current" />
                            <span>Play Album</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                    {albumDetail.tracks.map((t, i) => renderTrackRow(t, albumDetail.tracks, i, false))}
                  </div>

                  {albumDetail.similar.length > 0 && (
                    <section className="space-y-3 pt-4">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                        More Like This
                      </h2>
                      <div className="grid grid-cols-2 @md:grid-cols-3 @2xl:grid-cols-6 gap-3 @md:gap-4">
                        {albumDetail.similar.slice(0, 6).map((sim) => (
                          <button
                            key={sim.id}
                            type="button"
                            onClick={() => pushPage({ kind: 'album', albumId: sim.id, preview: sim })}
                            className="text-left p-2 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-white/[0.05] cursor-pointer"
                          >
                            <CoverImage src={sim.cover} alt={sim.title} className="w-full aspect-square" rounded="rounded-xl" />
                            <div className="mt-2 text-sm font-medium text-slate-900 dark:text-white truncate">{sim.title}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{sim.artist}</div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              ) : null
            ) : currentPage.kind === 'artist' ? (
              /* Artist Detail Page */
              detailLoading && !artistDetail?.artist?.name ? (
                <div className="py-24 flex justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--brand-blue)]" />
                </div>
              ) : artistDetail?.artist?.name ? (
                <div className="space-y-8">
                  <div className="flex flex-col @2xl:flex-row items-center gap-6">
                    <CoverImage
                      src={getArtistImageUrl(artistDetail.artist.name, artistDetail.artist.picture)}
                      alt={artistDetail.artist.name}
                      className="w-32 h-32 @2xl:w-44 @2xl:h-44 shadow-2xl shrink-0"
                      rounded="rounded-full"
                    />
                    <div className="text-center @2xl:text-left space-y-2 min-w-0 max-w-full">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Artist
                      </div>
                      <h1 className="text-2xl @2xl:text-5xl font-bold text-slate-900 dark:text-white tracking-tight [text-wrap:balance] break-words">
                        {artistDetail.artist.name}
                      </h1>
                      {artistDetail.topTracks.length > 0 && (
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => playTrackFromList(artistDetail.topTracks[0], artistDetail.topTracks)}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--brand-blue)] text-white text-sm font-semibold hover:opacity-90 cursor-pointer"
                          >
                            <Play className="w-4 h-4 fill-current" />
                            <span>Play Top Songs</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {artistDetail.topTracks.length > 0 && (
                    <section className="space-y-2">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Popular Songs</h2>
                      <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                        {artistDetail.topTracks.slice(0, 10).map((t, i) =>
                          renderTrackRow(t, artistDetail.topTracks, i)
                        )}
                      </div>
                    </section>
                  )}

                  {artistDetail.albums.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Albums</h2>
                      <div className="grid grid-cols-2 @md:grid-cols-3 @2xl:grid-cols-6 gap-3 @md:gap-4">
                        {artistDetail.albums.slice(0, 12).map((album) => (
                          <button
                            key={album.id}
                            type="button"
                            onClick={() => pushPage({ kind: 'album', albumId: album.id, preview: album })}
                            className="text-left p-2 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-white/[0.05] cursor-pointer"
                          >
                            <CoverImage src={album.cover} alt={album.title} className="w-full aspect-square" rounded="rounded-xl" />
                            <div className="mt-2 text-sm font-medium text-slate-900 dark:text-white truncate">{album.title}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{album.releaseDate?.slice(0, 4) || ''}</div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {artistDetail.epsAndSingles.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Singles & EPs</h2>
                      <div className="grid grid-cols-2 @md:grid-cols-3 @2xl:grid-cols-6 gap-3 @md:gap-4">
                        {artistDetail.epsAndSingles.slice(0, 12).map((ep) => (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => pushPage({ kind: 'album', albumId: ep.id, preview: ep })}
                            className="text-left p-2 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-white/[0.05] cursor-pointer"
                          >
                            <CoverImage src={ep.cover} alt={ep.title} className="w-full aspect-square" rounded="rounded-xl" />
                            <div className="mt-2 text-sm font-medium text-slate-900 dark:text-white truncate">{ep.title}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{ep.releaseDate?.slice(0, 4) || ''}</div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {artistDetail.similar.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Fans Also Like</h2>
                      <div className="grid grid-cols-2 @md:grid-cols-4 @2xl:grid-cols-6 gap-3 @md:gap-4">
                        {artistDetail.similar.slice(0, 6).map((sim) => (
                          <button
                            key={`${sim.id ?? sim.name}`}
                            type="button"
                            onClick={() => void openArtistByRef({ id: sim.id, name: sim.name }, sim)}
                            className="text-center p-2.5 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-white/[0.05] cursor-pointer min-w-0"
                          >
                            <CoverImage src={getArtistImageUrl(sim.name, sim.picture)} alt={sim.name} className="w-24 h-24 mx-auto" rounded="rounded-full" />
                            <div className="mt-2 text-sm font-medium text-slate-900 dark:text-white truncate">{sim.name}</div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              ) : null
            ) : browseLoading ? (
              /* Responsive Browse Skeleton */
              <div className="space-y-8">
                <div className="h-52 rounded-2xl bg-slate-200/70 dark:bg-white/[0.06]" />
                <div className="grid grid-cols-2 @md:grid-cols-3 @2xl:grid-cols-5 gap-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="space-y-2">
                      <div className="aspect-square rounded-2xl bg-slate-200/70 dark:bg-white/[0.06]" />
                      <div className="h-3.5 w-3/4 rounded-md bg-slate-200/70 dark:bg-white/[0.06]" />
                    </div>
                  ))}
                </div>
              </div>
            ) : browseError ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">{browseError}</p>
                <button
                  type="button"
                  onClick={() => void loadBrowse()}
                  className="px-4 py-2 rounded-xl bg-[var(--brand-blue)] text-white text-sm font-medium cursor-pointer"
                >
                  Try again
                </button>
              </div>
            ) : (
              /* Browse Discover Shelves */
              <motion.div
                key="music-discover-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: smoothEase }}
                className="space-y-10 sm:space-y-12"
              >
                {spotlightTrack && (
                  <WobbleCard
                    containerClassName="relative bg-zinc-900 text-white shadow-[0_24px_60px_-24px_rgba(0,0,0,0.65)]"
                    className="p-5 @xl:p-8 @3xl:p-10 flex flex-col @2xl:flex-row items-center gap-5 @2xl:gap-7"
                  >
                    <GlowingEffect spread={52} proximity={80} borderWidth={1.5} />
                    {spotlightTrack.cover && (typeof document === 'undefined' || !document.documentElement.classList.contains('perf-lite')) && (
                      <>
                        <img
                          src={spotlightTrack.cover}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover opacity-35 blur-3xl scale-125 pointer-events-none"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/30 to-black/15 pointer-events-none" />
                      </>
                    )}
                    <CoverImage
                      src={spotlightTrack.cover}
                      alt={spotlightTrack.title}
                      className="relative z-10 w-32 h-32 @xl:w-40 @xl:h-40 @3xl:w-44 @3xl:h-44 shadow-2xl shrink-0"
                      rounded="rounded-2xl"
                    />
                    <div className="relative z-10 flex-1 w-full text-center @2xl:text-left space-y-2 min-w-0">
                      <div className="text-xs font-medium text-white/75 flex items-center justify-center @2xl:justify-start gap-1.5 flex-wrap">
                        <ShimmeringText text="Discover" duration={2.9} className="text-white/90" />
                        <ContainerTextFlip
                          words={['Picked for you', 'Fresh vibe', 'On repeat', 'Late night']}
                          interval={3400}
                          className="bg-white/12 border-white/20 text-white text-[11px] px-2 py-0.5 rounded-md"
                        />
                      </div>
                      <h1 className="text-xl @xl:text-2xl @3xl:text-4xl font-semibold tracking-tight line-clamp-2 break-words [text-wrap:balance]">
                        {spotlightTrack.title}
                      </h1>
                      <p className="text-sm @xl:text-base text-white/75 truncate">{spotlightTrack.artist}</p>
                      <div className="pt-3 flex flex-wrap items-center justify-center @2xl:justify-start gap-3">
                        <Magnetic strength={0.22} range={64}>
                        <button
                          type="button"
                          onClick={() => playTrackFromList(spotlightTrack, shelves[0]?.tracks)}
                          className="press inline-flex items-center gap-2 min-h-[42px] px-6 py-2 rounded-full bg-white text-zinc-950 text-sm font-semibold hover:bg-white/90 transition-colors cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Play</span>
                        </button>
                        </Magnetic>
                        {shelves[0] && (
                          <button
                            type="button"
                            onClick={() => {
                              playTrackFromList(spotlightTrack, shelves[0].tracks);
                              setIsLyricsOpen(true);
                            }}
                            className="press inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-sm font-medium transition-colors cursor-pointer"
                          >
                            <Mic2 className="w-4 h-4" />
                            <span>Lyrics</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </WobbleCard>
                )}

                {newAlbums.length > 0 && (
                  <section className="space-y-3.5">
                    <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">New releases</h2>
                    <div className="flex gap-3 sm:gap-4 pb-2 overflow-x-auto snap-x snap-mandatory scrollbar-none">
                      {newAlbums.slice(0, 16).map((album) => (
                        <motion.button
                          key={album.id}
                          type="button"
                          whileHover={{ y: -3 }}
                          whileTap={{ scale: 0.98 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.55 }}
                          onClick={() => pushPage({ kind: 'album', albumId: album.id, preview: album })}
                          className="group w-32 @xl:w-40 @3xl:w-44 shrink-0 snap-start text-left cursor-pointer"
                        >
                          <div className="frost-sheen rounded-2xl">
                            <CoverImage
                              src={album.cover}
                              alt={album.title}
                              className="w-32 h-32 @xl:w-40 @xl:h-40 @3xl:w-44 @3xl:h-44 shadow-sm group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                              rounded="rounded-2xl"
                            />
                          </div>
                          <div className="mt-2 text-xs @xl:text-sm font-medium text-slate-900 dark:text-white truncate">
                            {album.title}
                          </div>
                          <div className="text-[11px] @xl:text-xs text-slate-500 dark:text-slate-400 truncate">
                            {album.artist}
                          </div>
                        </motion.button>
                      ))}
                    </div>
                  </section>
                )}

                {shelves.map((shelf) => (
                  <section key={shelf.key} className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white truncate">{shelf.title}</h2>
                      {shelf.tracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => playTrackFromList(shelf.tracks[0], shelf.tracks)}
                          className="text-xs font-semibold text-[var(--brand-blue)] hover:underline shrink-0 cursor-pointer"
                        >
                          Play All
                        </button>
                      )}
                    </div>
                    <div className="flex gap-3 sm:gap-4 pb-2 overflow-x-auto snap-x snap-mandatory scrollbar-none">
                      {shelf.tracks.slice(0, 18).map((track) => {
                        const playingThis = currentTrack?.id === track.id;
                        return (
                          <motion.div
                            key={`${shelf.key}-${track.id}`}
                            whileHover={{ y: -3 }}
                            whileTap={{ scale: 0.98 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.55 }}
                            onClick={() => playTrackFromList(track, shelf.tracks)}
                            className="group w-32 @xl:w-40 @3xl:w-44 shrink-0 snap-start cursor-pointer"
                          >
                            <div className="relative frost-sheen rounded-2xl">
                              <CoverImage
                                src={track.cover}
                                alt={track.title}
                                className="w-32 h-32 @xl:w-40 @xl:h-40 @3xl:w-44 @3xl:h-44 shadow-sm group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                                rounded="rounded-2xl"
                              />
                              <div
                                className={`press absolute right-2 bottom-2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center shadow-lg transition-[opacity,transform] duration-150 ${
                                  playingThis
                                    ? 'opacity-100 translate-y-0'
                                    : 'opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0'
                                }`}
                              >
                                {playingThis && isPlaying ? (
                                  <Pause className="w-4 h-4 fill-current" />
                                ) : (
                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                )}
                              </div>
                            </div>
                            <div className="mt-2 flex items-center gap-1 min-w-0">
                              <span
                                className={`text-xs @xl:text-sm font-medium truncate ${
                                  playingThis ? 'text-[var(--brand-blue)]' : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {track.title}
                              </span>
                              {track.explicit && (
                                <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] bg-slate-200 dark:bg-white/15 text-[9px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                                  E
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] @xl:text-xs text-slate-500 dark:text-slate-400 truncate">
                              {track.artist}
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </motion.div>
            )}
          </div>
        </div>

        {/* Responsive Bottom Docked Now Playing Bar */}
        {currentTrack && (
          <footer className="shrink-0 bg-[#f4f4f6] dark:bg-[#0e0e10] mb-[calc(56px+env(safe-area-inset-bottom))] lg:mb-0">
            {/* Compact top thin interactive progress bar */}
            <div className="@4xl:hidden px-3 pt-2 flex items-center gap-2">
              <span className="text-[10px] text-slate-400 tabular-nums shrink-0">{formatTime(currentTime)}</span>
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                step={0.1}
                disabled={!currentTrack || isTrackLoading}
                value={Math.min(currentTime, Math.max(1, duration))}
                onChange={(e) => seekToMs(Number(e.target.value) * 1000)}
                aria-label="Seek track"
                className="flex-1 h-1 accent-[var(--brand-blue)] cursor-pointer"
              />
              <span className="text-[10px] text-slate-400 tabular-nums shrink-0">{formatTime(duration)}</span>
            </div>

            {playbackError && (
              <div className="max-w-7xl mx-auto px-3 pt-1 text-xs text-rose-500 text-center">
                {playbackError}
              </div>
            )}

            <div className="max-w-[1440px] mx-auto px-3 @md:px-6 @3xl:px-10 py-2 @4xl:py-2.5 flex @4xl:grid @4xl:grid-cols-[minmax(160px,1fr)_minmax(240px,1.6fr)_minmax(150px,1fr)] items-center justify-between gap-2.5 @4xl:gap-4 overflow-hidden">
              {/* Left: Track Info */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1 @4xl:flex-none">
                <button
                  type="button"
                  onClick={() => setIsLyricsOpen(true)}
                  className="shrink-0 cursor-pointer"
                  title="Open synced lyrics"
                >
                  <CoverImage src={currentTrack.cover} alt={currentTrack.title} className="w-11 h-11 shadow" />
                </button>
                <div className="min-w-0 flex-1">
                  <div
                    onClick={() => setIsLyricsOpen(true)}
                    className="text-xs @xl:text-sm font-semibold text-slate-900 dark:text-white truncate cursor-pointer"
                  >
                    {currentTrack.title}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentTrack.artists[0]) void openArtistByRef(currentTrack.artists[0]);
                    }}
                    className="text-[11px] @xl:text-xs text-slate-500 dark:text-slate-400 hover:underline truncate block max-w-full cursor-pointer text-left"
                  >
                    {currentTrack.artist}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => toggleLikeTrack(currentTrack)}
                  aria-label="Toggle favorite"
                  className={`hidden @4xl:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg cursor-pointer shrink-0 ${
                    likedIdSet.has(currentTrack.id)
                      ? 'text-rose-500'
                      : 'text-slate-400 hover:text-rose-500'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${likedIdSet.has(currentTrack.id) ? 'fill-current' : ''}`} />
                </button>
              </div>

              {/* Center: Controls & Desktop Scrubber */}
              <div className="flex flex-col items-center gap-1 min-w-0 shrink-0 @4xl:shrink">
                <div className="flex items-center gap-1 @md:gap-1.5 @4xl:gap-3.5">
                  <button
                    type="button"
                    onClick={() => setShuffleOn((s) => !s)}
                    aria-label="Shuffle"
                    className={`hidden @4xl:inline-flex min-w-[34px] min-h-[34px] items-center justify-center rounded-lg cursor-pointer transition-colors ${
                      shuffleOn ? 'text-[var(--brand-blue)]' : 'text-slate-400 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <Shuffle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous track"
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-[var(--brand-blue)] cursor-pointer"
                  >
                    <SkipBack className="w-4 h-4 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-10 h-10 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
                  >
                    {isTrackLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next track"
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-[var(--brand-blue)] cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
                    }
                    aria-label="Repeat mode"
                    className={`hidden @4xl:inline-flex min-w-[34px] min-h-[34px] items-center justify-center rounded-lg cursor-pointer transition-colors ${
                      repeatMode !== 'off'
                        ? 'text-[var(--brand-blue)]'
                        : 'text-slate-400 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                  </button>
                </div>

                <div className="hidden @4xl:flex w-full max-w-md items-center gap-2">
                  <span className="text-[11px] text-slate-400 tabular-nums w-9 shrink-0 text-right">
                    {formatTime(currentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, duration)}
                    step={0.1}
                    disabled={!currentTrack || isTrackLoading}
                    value={Math.min(currentTime, Math.max(1, duration))}
                    onChange={(e) => seekToMs(Number(e.target.value) * 1000)}
                    aria-label="Seek track"
                    className={`flex-1 h-1 accent-[var(--brand-blue)] ${
                      !currentTrack || isTrackLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  />
                  <span className="text-[11px] text-slate-400 tabular-nums w-9 shrink-0">
                    {formatTime(duration)}
                  </span>
                </div>
              </div>

              {/* Right: Lyrics, Queue, Volume */}
              <div className="flex items-center justify-end gap-1 @md:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsLyricsOpen((v) => !v)}
                  title="Real-time synced lyrics"
                  aria-label="Lyrics"
                  className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    isLyricsOpen
                      ? 'bg-[var(--brand-blue)] text-white'
                      : 'text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10'
                  }`}
                >
                  <Mic2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsQueueOpen((v) => !v)}
                  title="Play queue"
                  aria-label="Queue"
                  className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    isQueueOpen
                      ? 'bg-[var(--brand-blue)] text-white'
                      : 'text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10'
                  }`}
                >
                  <ListMusic className="w-4 h-4" />
                </button>
                <div className="hidden @2xl:flex items-center px-1">
                  <select
                    value={playbackRate}
                    onChange={(e) => setPlaybackRate(Number(e.target.value))}
                    aria-label="Playback speed"
                    title="Playback speed"
                    className="bg-black/[0.05] dark:bg-white/[0.07] text-xs font-medium text-zinc-700 dark:text-zinc-200 px-2.5 py-1.5 rounded-full outline-none cursor-pointer hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors"
                  >
                    <option value="0.5" className="bg-white dark:bg-slate-900 text-black dark:text-white">0.5x</option>
                    <option value="0.75" className="bg-white dark:bg-slate-900 text-black dark:text-white">0.75x</option>
                    <option value="1" className="bg-white dark:bg-slate-900 text-black dark:text-white">1.0x</option>
                    <option value="1.25" className="bg-white dark:bg-slate-900 text-black dark:text-white">1.25x</option>
                    <option value="1.5" className="bg-white dark:bg-slate-900 text-black dark:text-white">1.5x</option>
                    <option value="2" className="bg-white dark:bg-slate-900 text-black dark:text-white">2.0x</option>
                  </select>
                </div>
                <div className="hidden @4xl:flex items-center gap-1.5 pl-1">
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
                  >
                    {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setVolume(val);
                      if (val > 0 && isMuted) setIsMuted(false);
                    }}
                    aria-label="Volume"
                    className="w-20 h-1 accent-[var(--brand-blue)] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </footer>
        )}
      </div>

      {/* Queue Slide-Over Drawer with Backdrop */}
      <AnimatePresence>
        {isQueueOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: smoothEase }}
            className="fixed inset-0 z-[140] flex justify-end"
          >
            <div
              aria-hidden="true"
              onClick={() => setIsQueueOpen(false)}
              className="absolute inset-0 bg-black/55"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={gentleSpring}
              className="frost-modal relative z-10 w-80 max-w-[90vw] h-full flex flex-col"
            >
              <div className="px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                  <ListMusic className="w-4 h-4 text-[var(--brand-blue)]" />
                  <span>Up next · {queue.length}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsQueueOpen(false)}
                  aria-label="Close queue"
                  className="press min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 p-2 space-y-1 overflow-y-auto">
                {queue.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">Queue is empty</div>
                ) : (
                  queue.map((item, idx) => {
                    const isCur = idx === queueIndex;
                    return (
                      <button
                        key={`${item.id}-${idx}`}
                        type="button"
                        onClick={() => {
                          unlockAudioElement();
                          shouldBePlayingRef.current = true;
                          setQueueIndex(idx);
                        }}
                        className={`press w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-colors cursor-pointer ${
                          isCur
                            ? 'bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] dark:text-white'
                            : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <CoverImage src={item.cover} alt={item.title} className="w-10 h-10" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-semibold truncate">{item.title}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.artist}</div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Responsive Real-Time Word-Synced Lyrics Stage */}
      <AnimatePresence>
      {isLyricsOpen && currentTrack && (
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 14 }}
          transition={{ duration: 0.22, ease: smoothEase }}
          className="fixed inset-0 z-[150] bg-[#070b14] text-white flex flex-col overflow-hidden"
        >
          {currentTrack.cover && (typeof document === 'undefined' || !document.documentElement.classList.contains('perf-lite')) && (
            <img
              src={currentTrack.cover}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-30 blur-[90px] scale-125 pointer-events-none select-none"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#060911]/90 via-[#090e1c]/75 to-[#06080f]/95 pointer-events-none"
          />

          {/* Top Bar */}
          <div className="relative z-10 px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between border-b border-white/10 shrink-0 gap-3">
            <div className="flex items-center gap-2.5 text-sm font-medium text-white/80 min-w-0">
              <Mic2 className="w-4 h-4 text-[var(--brand-blue)] shrink-0" />
              <span>Lyrics</span>
              {lyricsData?.syncType === 'syllable' && (
                <span className="hidden xs:inline text-[11px] text-white/55">Syllable Sync</span>
              )}
              {lyricsData?.syncType === 'word' && (
                <span className="hidden xs:inline text-[11px] text-white/55">Word Sync</span>
              )}
              {lyricsData?.syncType === 'line' && (
                <span className="hidden xs:inline text-[11px] text-white/55">Line Sync</span>
              )}
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {!isLyricsScrollLocked && (lyricsData?.lines?.length || 0) > 0 && (
                <div className="hidden sm:inline-flex items-center rounded-xl bg-white/10 text-xs text-white/80 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setSyncOffsetMs((v) => v - 500)}
                    title="Delay lyrics (-0.5s)"
                    className="px-2 py-1.5 hover:bg-white/15 cursor-pointer"
                  >
                    -0.5s
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyncOffsetMs(0)}
                    title="Reset lyric sync offset"
                    className="px-1.5 py-1.5 tabular-nums text-[11px] text-white/70 hover:text-white hover:bg-white/15 cursor-pointer border-x border-white/10"
                  >
                    {syncOffsetMs === 0 ? 'Sync' : `${syncOffsetMs > 0 ? '+' : ''}${(syncOffsetMs / 1000).toFixed(1)}s`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyncOffsetMs((v) => v + 500)}
                    title="Advance lyrics (+0.5s)"
                    className="px-2 py-1.5 hover:bg-white/15 cursor-pointer"
                  >
                    +0.5s
                  </button>
                </div>
              )}
              {(lyricsData?.hasRomanization || lyricsData?.lines?.some((l) => l.romanization)) && (
                <button
                  type="button"
                  disabled={isLyricsScrollLocked}
                  onClick={() => setShowRomanization((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                    isLyricsScrollLocked
                      ? 'opacity-45 cursor-not-allowed bg-white/5 text-white/60'
                      : showRomanization
                        ? 'bg-[var(--brand-blue)] text-white cursor-pointer'
                        : 'bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer'
                  }`}
                >
                  Romanized
                </button>
              )}
              <button
                type="button"
                disabled={isLyricsScrollLocked}
                onClick={() => setShowTranslation((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  isLyricsScrollLocked
                    ? 'opacity-45 cursor-not-allowed bg-white/5 text-white/60'
                    : showTranslation
                      ? 'bg-[var(--brand-blue)] text-white cursor-pointer'
                      : 'bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Translate</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLyricsOpen(false)}
                aria-label="Close lyrics"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Close</span>
              </button>
            </div>
          </div>

          {/* Mobile Compact Header inside Lyrics Stage (so lyrics stay 70%+ of height) */}
          <div className="lg:hidden relative z-10 px-4 py-3 border-b border-white/10 flex items-center gap-3 shrink-0 bg-black/20">
            <CoverImage src={currentTrack.cover} alt={currentTrack.title} className="w-12 h-12" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold truncate">{currentTrack.title}</div>
              <div className="text-xs text-white/65 truncate">{currentTrack.artist}</div>
            </div>
            <button
              type="button"
              onClick={handlePrev}
              className="p-2 text-white/75 hover:text-white cursor-pointer"
              aria-label="Previous"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-full bg-white text-slate-950 flex items-center justify-center shrink-0 cursor-pointer"
            >
              {isTrackLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="p-2 text-white/75 hover:text-white cursor-pointer"
              aria-label="Next"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>

          {/* Two-Column Desktop Split Layout / Full Scrollable Lyrics on Mobile */}
          <div className="relative z-10 flex-1 min-h-0 max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 px-4 sm:px-8 py-4 lg:py-6 overflow-hidden">
            {/* Desktop Left Stage Column: Album Showcase & Transport */}
            <div className="hidden lg:flex lg:col-span-5 flex-col justify-center items-start gap-5 shrink-0">
              <div className="relative w-72 h-72 rounded-3xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.6)] ring-1 ring-white/15">
                {currentTrack.cover ? (
                  <img src={currentTrack.cover} alt={currentTrack.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-white/5 flex items-center justify-center">
                    <Disc3 className="w-16 h-16 text-white/30" />
                  </div>
                )}
              </div>

              <div className="w-full max-w-xs text-left space-y-1">
                <h2 className="text-2xl font-bold tracking-tight truncate">{currentTrack.title}</h2>
                <p className="text-sm text-white/70 truncate">{currentTrack.artist}</p>
                {currentTrack.album?.title && (
                  <p className="text-xs text-white/45 truncate">{currentTrack.album.title}</p>
                )}
              </div>

              <div className="w-full max-w-xs space-y-3">
                <div className="space-y-1">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, duration)}
                    step={0.1}
                    disabled={isTrackLoading}
                    value={Math.min(currentTime, Math.max(1, duration))}
                    onChange={(e) => seekToMs(Number(e.target.value) * 1000)}
                    aria-label="Seek track"
                    className={`w-full h-1.5 accent-white ${
                      isTrackLoading ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  />
                  <div className="flex justify-between text-[11px] text-white/55 tabular-nums">
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-start gap-5">
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="p-2 text-white/75 hover:text-white cursor-pointer"
                    aria-label="Previous"
                  >
                    <SkipBack className="w-5 h-5 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-12 h-12 rounded-full bg-white text-slate-950 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shadow-lg"
                  >
                    {isTrackLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="p-2 text-white/75 hover:text-white cursor-pointer"
                    aria-label="Next"
                  >
                    <SkipForward className="w-5 h-5 fill-current" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Live Word/Syllable Synced Lyric Flow (locked until music & lyrics load) */}
            <div className="lg:col-span-7 relative min-h-0 flex flex-col">
              {!isLyricsScrollLocked && manualLyricsScroll && (lyricsData?.lines.length || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setManualLyricsScroll(false)}
                  className="absolute bottom-4 right-4 z-20 px-3.5 py-2 rounded-xl bg-white text-slate-950 text-xs font-semibold shadow-xl hover:bg-white/90 cursor-pointer"
                >
                  Re-sync line
                </button>
              )}

              <div
                ref={lyricsContainerRef}
                onWheel={() => handleLyricsUserScroll()}
                onTouchMove={() => handleLyricsUserScroll()}
                className="flex-1 min-h-0 pr-2 py-12 space-y-5 scrollbar-thin overflow-y-auto"
                style={{
                  maskImage: 'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
                }}
              >
                {isLyricsWaitingForData ? (
                  <div className="h-full flex items-center justify-center text-white/60 gap-2.5">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="text-sm">Loading synced lyrics...</span>
                  </div>
                ) : lyricsData?.lines && lyricsData.lines.length > 0 && lyricsData.syncType !== 'plain' ? (
                  lyricsData.lines.map((line, lineIdx) => {
                    const isActiveLine = lineIdx === activeLineIndex;
                    const isPastLine = activeLineIndex >= 0 && lineIdx < activeLineIndex;

                    return (
                      <div
                        key={`${line.startMs}-${lineIdx}`}
                        ref={isActiveLine ? activeLineRef : undefined}
                        role="button"
                        tabIndex={0}
                        onPointerDown={(e) => {
                          linePointerDownRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
                        }}
                        onPointerUp={(e) => {
                          const down = linePointerDownRef.current;
                          linePointerDownRef.current = null;
                          if (!down) return;
                          const dx = Math.abs(e.clientX - down.x);
                          const dy = Math.abs(e.clientY - down.y);
                          const dt = Date.now() - down.time;
                          // Only seek if user deliberately tapped without dragging or scrolling
                          if (dx < 7 && dy < 7 && dt < 400) {
                            setManualLyricsScroll(false);
                            seekToMs(line.startMs);
                          }
                        }}
                        className={`block w-full text-left rounded-2xl px-3 py-1.5 transition-[opacity,transform,color] duration-200 cursor-pointer select-none ${
                          isActiveLine
                            ? 'text-2xl sm:text-3xl font-bold tracking-tight scale-[1.01] origin-left'
                            : isPastLine
                              ? 'text-lg sm:text-xl font-medium text-white/35 hover:text-white/65'
                              : 'text-lg sm:text-xl font-medium text-white/55 hover:text-white/85'
                        }`}
                      >
                        <span className="inline-flex flex-wrap gap-y-1 leading-snug">
                          {line.words.map((word, wIdx) => {
                            const trailingSpace =
                              wIdx < line.words.length - 1 && word.spaceAfter !== false ? 'mr-[0.26em]' : '';

                            if (!isActiveLine) {
                              return (
                                <span
                                  key={wIdx}
                                  role="button"
                                  tabIndex={0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setManualLyricsScroll(false);
                                    seekToMs(word.startMs);
                                  }}
                                  className={`${trailingSpace} cursor-pointer hover:text-white transition-colors`}
                                  title="Jump to this word"
                                >
                                  {word.text}
                                </span>
                              );
                            }

                            const syllables = word.syllables && word.syllables.length >= 1 ? word.syllables : null;
                            if (syllables) {
                              return (
                                <span key={wIdx} className={`inline-flex ${trailingSpace}`}>
                                  {syllables.map((syl, sIdx) => {
                                    const nextSylStart = syllables[sIdx + 1]?.startMs;
                                    const sEnd =
                                      nextSylStart && nextSylStart > syl.startMs
                                        ? Math.min(syl.endMs, nextSylStart)
                                        : Math.max(syl.startMs + 40, syl.endMs);
                                    const sSpan = Math.max(1, sEnd - syl.startMs);
                                    const sProg =
                                      syncMs <= syl.startMs
                                        ? 0
                                        : syncMs >= sEnd
                                          ? 100
                                          : ((syncMs - syl.startMs) / sSpan) * 100;
                                    return (
                                      <span
                                        key={sIdx}
                                        role="button"
                                        tabIndex={0}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setManualLyricsScroll(false);
                                          seekToMs(syl.startMs);
                                        }}
                                        style={{
                                          backgroundImage: `linear-gradient(90deg, #ffffff ${sProg.toFixed(1)}%, rgba(255,255,255,0.34) ${sProg.toFixed(1)}%)`,
                                          WebkitBackgroundClip: 'text',
                                          backgroundClip: 'text',
                                          color: 'transparent',
                                          cursor: 'pointer',
                                        }}
                                        title="Jump to this syllable"
                                      >
                                        {syl.text}
                                      </span>
                                    );
                                  })}
                                </span>
                              );
                            }

                            const nextWordStart = line.words[wIdx + 1]?.startMs;
                            const effectiveEnd =
                              nextWordStart && nextWordStart > word.startMs
                                ? Math.min(word.endMs, nextWordStart)
                                : Math.max(word.startMs + 80, word.endMs);
                            const span = Math.max(1, effectiveEnd - word.startMs);
                            const progress =
                              syncMs <= word.startMs
                                ? 0
                                : syncMs >= effectiveEnd
                                  ? 100
                                  : ((syncMs - word.startMs) / span) * 100;

                            return (
                              <span
                                key={wIdx}
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setManualLyricsScroll(false);
                                  seekToMs(word.startMs);
                                }}
                                style={{
                                  backgroundImage: `linear-gradient(90deg, #ffffff ${progress.toFixed(1)}%, rgba(255,255,255,0.34) ${progress.toFixed(1)}%)`,
                                  WebkitBackgroundClip: 'text',
                                  backgroundClip: 'text',
                                  color: 'transparent',
                                  cursor: 'pointer',
                                }}
                                className={`${trailingSpace} hover:opacity-100 transition-opacity`}
                                title="Jump to this word"
                              >
                                {word.text}
                              </span>
                            );
                          })}
                        </span>
                        {showRomanization && line.romanization && (
                          <span
                            className={`block mt-1 font-normal tracking-normal ${
                              isActiveLine ? 'text-sm sm:text-base text-white/75' : 'text-xs sm:text-sm text-white/40'
                            }`}
                          >
                            {line.romanization}
                          </span>
                        )}
                        {showTranslation && line.translation && (
                          <span
                            className={`block mt-0.5 font-normal tracking-normal ${
                              isActiveLine ? 'text-sm sm:text-base text-sky-200/85' : 'text-xs sm:text-sm text-sky-200/45'
                            }`}
                          >
                            {line.translation}
                          </span>
                        )}
                      </div>
                    );
                  })
                ) : lyricsData?.plainLyrics ? (
                  <div className="space-y-4 text-left px-2">
                    <div className="text-xs font-medium text-white/60">Plain lyrics</div>
                    {lyricsData.lines && lyricsData.lines.length > 0 ? (
                      <div className="space-y-3">
                        {lyricsData.lines.map((line, i) => (
                          <div key={i} className="space-y-0.5">
                            <div className="text-lg sm:text-xl leading-relaxed text-white/85">{line.text}</div>
                            {showRomanization && line.romanization && (
                              <div className="text-xs sm:text-sm text-white/50">{line.romanization}</div>
                            )}
                            {showTranslation && line.translation && (
                              <div className="text-xs sm:text-sm text-sky-200/75">{line.translation}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <pre className="whitespace-pre-wrap font-sans text-lg sm:text-xl leading-relaxed text-white/85">
                        {lyricsData.plainLyrics}
                      </pre>
                    )}
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center text-white/50 space-y-3">
                    <Mic2 className="w-8 h-8 opacity-40" />
                    <p className="text-sm">No lyrics found for this track yet.</p>
                    <button
                      type="button"
                      onClick={retryLyricsFetch}
                      className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white/80 hover:text-white transition-colors cursor-pointer"
                    >
                      Search lyrics again
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </>
  );
});
