import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Flame,
  Gamepad2,
  Loader2,
  Music,
  Newspaper,
  Play,
  Radio,
  Search,
  Sparkles,
  X,
  Youtube,
} from 'lucide-react';
import {
  YoutubeShortsPlayer,
  YoutubeVideoPlayer,
  type YoutubePlayableVideo,
} from './YoutubeCustomPlayer';

interface YoutubeVideoItem {
  id: string;
  title: string;
  author: string;
  thumbnail: string;
  duration: number;
  durationText: string;
  views: string;
  published: string;
  isLive: boolean;
  isShort: boolean;
}

type FeedMode = 'videos' | 'shorts';

interface CategoryChip {
  label: string;
  query: string;
  icon: React.ComponentType<{ className?: string }>;
}

const VIDEO_CATEGORIES: CategoryChip[] = [
  { label: 'All', query: '', icon: Sparkles },
  { label: 'Trending', query: 'trending', icon: Flame },
  { label: 'Music', query: 'music videos', icon: Music },
  { label: 'Gaming', query: 'gaming', icon: Gamepad2 },
  { label: 'News', query: 'news', icon: Newspaper },
  { label: 'Live', query: 'live stream', icon: Radio },
];

const SHORT_CATEGORIES: CategoryChip[] = [
  { label: 'All', query: '', icon: Sparkles },
  { label: 'Trending', query: 'trending #shorts', icon: Flame },
  { label: 'Comedy', query: 'comedy #shorts', icon: Sparkles },
  { label: 'Music', query: 'music #shorts', icon: Music },
  { label: 'Gaming', query: 'gaming #shorts', icon: Gamepad2 },
  { label: 'Sports', query: 'sports #shorts', icon: Flame },
  { label: 'Food', query: 'food #shorts', icon: Sparkles },
];

/* -------------------------------------------------------------------------- */
/*                              Data loading hook                             */
/* -------------------------------------------------------------------------- */

function useYoutubeFeed(kind: 'video' | 'shorts', enabled: boolean) {
  const [items, setItems] = useState<YoutubeVideoItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const startedRef = useRef(false);
  const queryRef = useRef('');

  const fetchPage = useCallback(
    async (query: string, nextCursor: string | null, append: boolean) => {
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      if (append) setLoadingMore(true);
      else setLoading(true);
      if (!append) setError(null);

      try {
        const params = new URLSearchParams({ type: kind, limit: '30' });
        if (query) params.set('q', query);
        if (nextCursor) params.set('cursor', nextCursor);
        const response = await fetch(`/api/yt-browse?${params.toString()}`);
        if (!response.ok) {
          throw new Error(`YouTube request failed (${response.status})`);
        }
        const data = await response.json();
        if (requestRef.current !== requestId) return;
        if (data && typeof data.error === 'string' && data.error) {
          throw new Error(data.error);
        }

        const incoming: YoutubeVideoItem[] = Array.isArray(data.items) ? data.items : [];
        if (append) {
          setItems((prev) => {
            const seen = new Set(prev.map((item) => item.id));
            return [...prev, ...incoming.filter((item) => !seen.has(item.id))];
          });
        } else {
          setItems(incoming);
        }
        setCursor(typeof data.continuation === 'string' ? data.continuation : null);
      } catch (err: any) {
        if (requestRef.current !== requestId) return;
        if (!append) setItems([]);
        setError(String(err?.message || 'Unable to load videos'));
        setCursor(null);
      } finally {
        if (requestRef.current === requestId) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [kind]
  );

  const load = useCallback(
    (query: string) => {
      queryRef.current = query;
      startedRef.current = true;
      void fetchPage(query, null, false);
    },
    [fetchPage]
  );

  const loadMore = useCallback(() => {
    if (loading || loadingMore || !cursor) return;
    void fetchPage(queryRef.current, cursor, true);
  }, [cursor, fetchPage, loading, loadingMore]);

  useEffect(() => {
    if (!enabled || startedRef.current) return;
    startedRef.current = true;
    void fetchPage('', null, false);
  }, [enabled, fetchPage]);

  return { items, cursor, loading, loadingMore, error, load, loadMore };
}

/* -------------------------------------------------------------------------- */
/*                               Small pieces                                 */
/* -------------------------------------------------------------------------- */

const VideoCard: React.FC<{
  video: YoutubeVideoItem;
  onPlay: (video: YoutubeVideoItem) => void;
}> = ({ video, onPlay }) => (
  <button
    type="button"
    onClick={() => onPlay(video)}
    className="group flex cursor-pointer flex-col text-left"
  >
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 shadow-sm dark:border-white/10 dark:bg-white/[0.06]">
      <img
        src={video.thumbnail}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
      />
      <div className="absolute inset-0 bg-black/25 opacity-0 transition-opacity group-hover:opacity-100" />
      <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-blue)] text-white shadow-xl">
          <Play className="ml-0.5 h-6 w-6 fill-current" />
        </span>
      </div>
      {(video.isLive || video.durationText) && (
        <span
          className={`absolute bottom-2 right-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white ${
            video.isLive ? 'bg-red-600' : 'bg-black/80'
          }`}
        >
          {video.isLive ? 'LIVE' : video.durationText}
        </span>
      )}
    </div>
    <div className="mt-2 min-w-0">
      <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 transition-colors group-hover:text-[var(--brand-blue)] dark:text-white">
        {video.title}
      </h3>
      <p className="mt-1 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
        {video.author || 'YouTube'}
      </p>
      <p className="line-clamp-1 text-[11px] text-slate-400 dark:text-slate-500">
        {[video.views, video.published].filter(Boolean).join(' · ')}
      </p>
    </div>
  </button>
);

const ShortCard: React.FC<{
  video: YoutubeVideoItem;
  onPlay: () => void;
}> = ({ video, onPlay }) => (
  <button
    type="button"
    onClick={onPlay}
    className="group relative aspect-[9/16] overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-sm dark:border-white/10"
  >
    <img
      src={video.thumbnail}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
    />
    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-black/25" />
    <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white ring-1 ring-white/40 backdrop-blur">
        <Play className="ml-0.5 h-6 w-6 fill-current" />
      </span>
    </div>
    <div className="absolute inset-x-0 bottom-0 p-2.5">
      <p className="line-clamp-2 text-xs font-bold leading-snug text-white">{video.title}</p>
      <p className="mt-0.5 line-clamp-1 text-[10px] text-white/70">
        {video.author || 'YouTube'}
      </p>
      {video.views && <p className="line-clamp-1 text-[10px] text-white/55">{video.views}</p>}
    </div>
  </button>
);

const CompactVideoRow: React.FC<{
  video: YoutubeVideoItem;
  onPlay: (video: YoutubeVideoItem) => void;
}> = ({ video, onPlay }) => (
  <button
    type="button"
    onClick={() => onPlay(video)}
    className="flex w-full cursor-pointer gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06]"
  >
    <div className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-white/10">
      <img
        src={video.thumbnail}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
      {video.durationText && (
        <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[9px] font-bold text-white">
          {video.durationText}
        </span>
      )}
    </div>
    <div className="min-w-0 flex-1 py-0.5">
      <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-900 dark:text-white">
        {video.title}
      </p>
      <p className="mt-1 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
        {video.author || 'YouTube'}
      </p>
    </div>
  </button>
);

const SkeletonGrid: React.FC<{ shorts?: boolean }> = ({ shorts = false }) => (
  <div
    className={
      shorts
        ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'
        : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
    }
  >
    {Array.from({ length: shorts ? 12 : 8 }).map((_, index) => (
      <div key={index} className="flex flex-col gap-2">
        <div
          className={`w-full animate-pulse rounded-2xl bg-slate-200 dark:bg-white/[0.07] ${
            shorts ? 'aspect-[9/16]' : 'aspect-video'
          }`}
        />
        <div className="h-3 w-11/12 animate-pulse rounded bg-slate-200 dark:bg-white/[0.07]" />
        <div className="h-3 w-7/12 animate-pulse rounded bg-slate-200 dark:bg-white/[0.07]" />
      </div>
    ))}
  </div>
);

/* -------------------------------------------------------------------------- */
/*                                 Videos tab                                 */
/* -------------------------------------------------------------------------- */

export const VideosView: React.FC = () => {
  const [mode, setMode] = useState<FeedMode>('videos');
  const [searchTerms, setSearchTerms] = useState<Record<FeedMode, string>>({
    videos: '',
    shorts: '',
  });
  const [selectedVideo, setSelectedVideo] = useState<YoutubeVideoItem | null>(null);
  const [shortsOpen, setShortsOpen] = useState(false);
  const [shortsStart, setShortsStart] = useState(0);
  const [shortsIndex, setShortsIndex] = useState(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const videoFeed = useYoutubeFeed('video', mode === 'videos');
  const shortFeed = useYoutubeFeed('shorts', mode === 'shorts');
  const feed = mode === 'videos' ? videoFeed : shortFeed;
  const query = searchTerms[mode];
  const categories = mode === 'videos' ? VIDEO_CATEGORIES : SHORT_CATEGORIES;

  const runSearch = useCallback(
    (term: string) => {
      setSearchTerms((prev) => ({ ...prev, [mode]: term }));
      setSelectedVideo(null);
      setShortsOpen(false);
      if (mode === 'videos') videoFeed.load(term);
      else shortFeed.load(term);
    },
    [mode, shortFeed, videoFeed]
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    runSearch(query.trim());
  };

  const switchMode = (next: FeedMode) => {
    if (next === mode) return;
    setSelectedVideo(null);
    setShortsOpen(false);
    setMode(next);
  };

  // Infinite scroll for the active grid.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !feed.cursor) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) feed.loadMore();
      },
      { rootMargin: '700px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [feed.cursor, feed.loadMore]);

  // Prefetch more Shorts as the vertical player advances.
  useEffect(() => {
    if (!shortsOpen) return;
    if (shortsIndex >= shortFeed.items.length - 2) shortFeed.loadMore();
  }, [shortsOpen, shortsIndex, shortFeed.items.length, shortFeed.loadMore]);

  const upNext = useMemo(
    () => videoFeed.items.filter((video) => video.id !== selectedVideo?.id),
    [selectedVideo?.id, videoFeed.items]
  );

  const playNext = useCallback(() => {
    if (!selectedVideo || videoFeed.items.length === 0) return;
    const currentIndex = videoFeed.items.findIndex((item) => item.id === selectedVideo.id);
    const next = videoFeed.items[(currentIndex + 1) % videoFeed.items.length];
    if (next) setSelectedVideo(next);
  }, [selectedVideo, videoFeed.items]);

  const playPrev = useCallback(() => {
    if (!selectedVideo || videoFeed.items.length === 0) return;
    const currentIndex = videoFeed.items.findIndex((item) => item.id === selectedVideo.id);
    const prev =
      videoFeed.items[
        ((currentIndex <= 0 ? videoFeed.items.length : currentIndex) - 1) %
          videoFeed.items.length
      ];
    if (prev) setSelectedVideo(prev);
  }, [selectedVideo, videoFeed.items]);

  const openShorts = (index: number) => {
    setShortsStart(index);
    setShortsIndex(index);
    setShortsOpen(true);
  };

  const playableShorts: YoutubePlayableVideo[] = shortFeed.items;

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-[#070b14]">
      {/* Header */}
      <div className="shrink-0 border-b border-slate-200/70 bg-white/95 px-3 py-3 dark:border-white/10 dark:bg-[#070d1a]/95 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff0033] text-white shadow-sm">
                <Youtube className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-lg font-black leading-none tracking-tight text-slate-900 dark:text-white">
                  Videos
                </h1>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Streamed directly through Innertube
                </p>
              </div>
            </div>

            <div className="ml-auto flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-white/[0.05]">
              <button
                type="button"
                onClick={() => switchMode('videos')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'videos'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Videos
              </button>
              <button
                type="button"
                onClick={() => switchMode('shorts')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'shorts'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Shorts
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-blue)]" />
              <input
                type="text"
                value={query}
                onChange={(event) =>
                  setSearchTerms((prev) => ({ ...prev, [mode]: event.target.value }))
                }
                placeholder={
                  mode === 'videos' ? 'Search YouTube videos...' : 'Search YouTube Shorts...'
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-100 py-2.5 pl-10 pr-10 text-sm text-slate-900 shadow-inner outline-none transition-colors placeholder:text-slate-400 focus:border-[var(--brand-blue)] focus:bg-white focus:ring-1 focus:ring-[var(--brand-blue)] dark:border-[#2a2a3c] dark:bg-[#181824] dark:text-white dark:focus:bg-[#13131c]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => runSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-[var(--brand-blue)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
            >
              Search
            </button>
          </form>

          <div className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-0.5">
            {categories.map(({ label, query: categoryQuery, icon: Icon }) => {
              const active = query.trim() === categoryQuery;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => runSearch(categoryQuery)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-transparent bg-[var(--brand-blue)] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-[var(--brand-blue)]/40 hover:text-slate-900 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {selectedVideo ? (
          <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6">
            <button
              type="button"
              onClick={() => setSelectedVideo(null)}
              className="mb-3 inline-flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 dark:bg-white/[0.06] dark:text-slate-200 dark:ring-white/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to videos
            </button>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="min-w-0">
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-2xl dark:border-white/10">
                  <div className="aspect-video">
                    <YoutubeVideoPlayer
                      key={selectedVideo.id}
                      videoId={selectedVideo.id}
                      title={selectedVideo.title}
                      author={selectedVideo.author}
                      poster={selectedVideo.thumbnail}
                      onEnded={playNext}
                      onNext={playNext}
                      onPrev={playPrev}
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <h2 className="text-base font-extrabold leading-snug text-slate-900 dark:text-white sm:text-xl">
                    {selectedVideo.title}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {selectedVideo.author || 'YouTube'}
                    </span>
                    {selectedVideo.views && <span>{selectedVideo.views}</span>}
                    {selectedVideo.published && <span>{selectedVideo.published}</span>}
                    {selectedVideo.durationText && !selectedVideo.isLive && (
                      <span>{selectedVideo.durationText}</span>
                    )}
                    {selectedVideo.isLive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        LIVE
                      </span>
                    )}
                  </div>

                  {selectedVideo.author && (
                    <button
                      type="button"
                      onClick={() => runSearch(selectedVideo.author)}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--brand-blue)]/40 hover:text-slate-900 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:text-white cursor-pointer"
                    >
                      <Search className="h-3.5 w-3.5" />
                      More from {selectedVideo.author}
                    </button>
                  )}
                </div>
              </div>

              <aside className="min-w-0">
                <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Up next
                </h3>
                <div className="space-y-2">
                  {upNext.length > 0 ? (
                    upNext
                      .slice(0, 14)
                      .map((video) => (
                        <CompactVideoRow key={video.id} video={video} onPlay={setSelectedVideo} />
                      ))
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No related videos in this feed yet.
                    </p>
                  )}
                </div>
              </aside>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
            {feed.error && (
              <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300 sm:text-sm">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">{feed.error}</span>
                <button
                  type="button"
                  onClick={() => runSearch(query)}
                  className="rounded-full bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {feed.loading && feed.items.length === 0 ? (
              <SkeletonGrid shorts={mode === 'shorts'} />
            ) : feed.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-white/[0.06] dark:text-slate-500">
                  <Youtube className="h-7 w-7" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  No {mode === 'shorts' ? 'Shorts' : 'videos'} found
                </h3>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  Try a different search or pick another category.
                </p>
                <button
                  type="button"
                  onClick={() => runSearch('')}
                  className="mt-3 rounded-full bg-[var(--brand-blue)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                >
                  Reset feed
                </button>
              </div>
            ) : mode === 'videos' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {feed.items.map((video) => (
                  <VideoCard key={video.id} video={video} onPlay={setSelectedVideo} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {feed.items.map((video, index) => (
                  <ShortCard
                    key={video.id}
                    video={video}
                    onPlay={() => openShorts(index)}
                  />
                ))}
              </div>
            )}

            <div ref={sentinelRef} className="h-10" />

            {feed.loadingMore && (
              <div className="flex items-center justify-center gap-2 py-4 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading more...
              </div>
            )}
          </div>
        )}
      </div>

      {shortsOpen && playableShorts.length > 0 && (
        <YoutubeShortsPlayer
          shorts={playableShorts}
          startIndex={shortsStart}
          onClose={() => setShortsOpen(false)}
          onIndexChange={setShortsIndex}
        />
      )}
    </div>
  );
};
