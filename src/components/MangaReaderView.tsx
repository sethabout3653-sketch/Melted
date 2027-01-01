import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Search,
  BookOpen,
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  RotateCcw,
  Loader2,
  Heart,
  ScrollText,
  Columns2,
  X,
  Trash2,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { smoothEase } from '../utils/animations';

type ReaderLayout = 'vertical' | 'paged';
type FitMode = 'width' | 'screen' | 'original';

interface MangaListItem {
  id: string;
  title: string;
  cover: string;
}

interface MangaChapter {
  id: string;
  chapter: string;
  title: string;
}

interface SavedMangaEntry {
  id: string;
  title: string;
  cover: string;
}

interface MangaReadingProgress {
  mangaId: string;
  title: string;
  cover: string;
  chapterId: string;
  chapterLabel: string;
  page: number;
  updatedAt: number;
}

const LS_BOOKMARKS_KEY = 'frosted_mangapill_bookmarks_v1';
const LS_PROGRESS_KEY = 'frosted_mangapill_progress_v1';
const SS_HOME_CACHE_KEY = 'frosted_mangapill_home_v1';

function encodeSegments(id: string): string {
  return id
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

const MangaPageImage: React.FC<{
  src: string;
  pageNumber: number;
  fitMode: FitMode;
  eager?: boolean;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}> = ({ src, pageNumber, fitMode, eager = false, onClick }) => {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setStatus('loading');
  }, [src]);

  const effectiveSrc = retryCount > 0 ? `${src}${src.includes('?') ? '&' : '?'}r=${retryCount}` : src;

  const sizeClass =
    fitMode === 'screen'
      ? 'max-h-[calc(100vh-110px)] w-auto max-w-full object-contain'
      : fitMode === 'original'
        ? 'w-auto max-w-none h-auto'
        : 'w-full h-auto max-w-full object-contain';

  return (
    <div
      onClick={onClick}
      data-page-number={pageNumber}
      className={`relative flex flex-col items-center justify-center bg-[#0d0d11] ${
        fitMode === 'width' ? 'w-full' : 'w-auto'
      }`}
    >
      {status === 'loading' && (
        <div className="w-full min-h-[240px] flex flex-col items-center justify-center gap-2 text-zinc-500">
          <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />
          <span className="text-xs tabular-nums">Loading page {pageNumber}...</span>
        </div>
      )}
      {status === 'error' ? (
        <div className="w-full min-h-[220px] flex flex-col items-center justify-center gap-3 px-6 py-10 border border-white/[0.06] rounded-lg bg-[#121216]">
          <span className="text-xs text-zinc-400">Page {pageNumber} failed to load</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setStatus('loading');
              setRetryCount((c) => c + 1);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry page
          </button>
        </div>
      ) : (
        <img
          src={effectiveSrc}
          alt={`Page ${pageNumber}`}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={`${sizeClass} select-none ${status === 'loading' ? 'sr-only' : ''}`}
        />
      )}
    </div>
  );
};

export const MangaReaderView: React.FC = () => {
  const [searchInput, setSearchInput] = useState('');
  const [committedQuery, setCommittedQuery] = useState('');

  const [catalogItems, setCatalogItems] = useState<MangaListItem[]>(() => {
    try {
      const raw = sessionStorage.getItem(SS_HOME_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [];
  });
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(() => catalogItems.length === 0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Direct Reader state (no info screen!)
  const [readingManga, setReadingManga] = useState<MangaListItem | null>(null);
  const [chapters, setChapters] = useState<MangaChapter[]>([]);
  const [activeChapter, setActiveChapter] = useState<MangaChapter | null>(null);
  const [chapterPages, setChapterPages] = useState<string[]>([]);
  const [isLoadingReader, setIsLoadingReader] = useState(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [readerLayout, setReaderLayout] = useState<ReaderLayout>('vertical');
  const [fitMode, setFitMode] = useState<FitMode>('width');

  const [bookmarks, setBookmarks] = useState<SavedMangaEntry[]>(() => {
    try {
      const raw = localStorage.getItem(LS_BOOKMARKS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [progressMap, setProgressMap] = useState<Record<string, MangaReadingProgress>>(() => {
    try {
      const raw = localStorage.getItem(LS_PROGRESS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  const readerScrollRef = useRef<HTMLDivElement>(null);
  const browseAbortRef = useRef<AbortController | null>(null);
  const readerAbortRef = useRef<AbortController | null>(null);

  // Fast search debounce
  useEffect(() => {
    const t = window.setTimeout(() => {
      setCommittedQuery(searchInput.trim());
    }, 240);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const fetchCatalog = useCallback(
    async (page: number, append: boolean) => {
      browseAbortRef.current?.abort();
      const ctrl = new AbortController();
      browseAbortRef.current = ctrl;

      if (append) {
        setIsLoadingMore(true);
      } else if (committedQuery || catalogItems.length === 0) {
        setIsLoadingCatalog(true);
      }
      setCatalogError(null);

      try {
        const qs = new URLSearchParams({ page: String(page) });
        if (committedQuery) qs.set('title', committedQuery);
        const res = await fetch(`/api/manga/pill/search?${qs.toString()}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || `Failed to load manga (${res.status})`);
        }
        const data = await res.json();
        const items: MangaListItem[] = (Array.isArray(data?.items) ? data.items : []).map((it: any) => ({
          id: String(it.id),
          title: String(it.title || 'Untitled'),
          cover: String(it.cover || ''),
        }));

        if (!committedQuery && page === 1 && items.length > 0) {
          try {
            sessionStorage.setItem(SS_HOME_CACHE_KEY, JSON.stringify(items));
          } catch {}
        }

        setCatalogItems((prev) => {
          if (!append) return items;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...items.filter((i) => !seen.has(i.id))];
        });
        setNextPage(typeof data?.next === 'number' ? data.next : null);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setCatalogError(err?.message || 'Unable to load manga right now.');
        if (!append) setCatalogItems([]);
      } finally {
        if (!ctrl.signal.aborted) {
          setIsLoadingCatalog(false);
          setIsLoadingMore(false);
        }
      }
    },
    [committedQuery]
  );

  useEffect(() => {
    void fetchCatalog(1, false);
    return () => browseAbortRef.current?.abort();
  }, [fetchCatalog]);

  const toggleBookmark = (manga: SavedMangaEntry) => {
    setBookmarks((prev) => {
      const exists = prev.some((m) => m.id === manga.id);
      const next = exists
        ? prev.filter((m) => m.id !== manga.id)
        : [{ id: manga.id, title: manga.title, cover: manga.cover }, ...prev].slice(0, 60);
      try {
        localStorage.setItem(LS_BOOKMARKS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const removeFromContinueReading = useCallback((mangaId: string) => {
    setProgressMap((prev) => {
      if (!(mangaId in prev)) return prev;
      const next = { ...prev };
      delete next[mangaId];
      try {
        localStorage.setItem(LS_PROGRESS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const recordProgress = useCallback(
    (manga: MangaListItem, chapter: MangaChapter, page: number) => {
      const entry: MangaReadingProgress = {
        mangaId: manga.id,
        title: manga.title,
        cover: manga.cover,
        chapterId: chapter.id,
        chapterLabel: chapter.chapter || '1',
        page,
        updatedAt: Date.now(),
      };
      setProgressMap((prev) => {
        const next = { ...prev, [manga.id]: entry };
        try {
          localStorage.setItem(LS_PROGRESS_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    []
  );

  // Immediately open reader on manga click (NO info screen, single roundtrip)
  const openMangaStraightToReading = useCallback(
    async (manga: MangaListItem) => {
      readerAbortRef.current?.abort();
      const ctrl = new AbortController();
      readerAbortRef.current = ctrl;

      setReadingManga(manga);
      setChapters([]);
      setActiveChapter(null);
      setChapterPages([]);
      setCurrentPage(1);
      setReaderError(null);
      setIsLoadingReader(true);

      const savedProg = progressMap[manga.id];
      const encId = encodeSegments(manga.id);
      const qs = savedProg?.chapterId ? `?chapterId=${encodeURIComponent(savedProg.chapterId)}` : '';

      try {
        const res = await fetch(`/api/manga/pill/quick/${encId}${qs}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || `Failed to open manga (${res.status})`);
        }
        const data = await res.json();
        const chList: MangaChapter[] = Array.isArray(data?.chapters) ? data.chapters : [];
        const activeCh: MangaChapter | null = data?.activeChapter || chList[0] || null;
        const pages: string[] = Array.isArray(data?.pages) ? data.pages : [];

        if (data?.title || data?.cover) {
          setReadingManga({
            id: manga.id,
            title: data.title || manga.title,
            cover: data.cover || manga.cover,
          });
        }
        setChapters(chList);
        setActiveChapter(activeCh);
        if (pages.length === 0) {
          throw new Error('No readable pages found for this manga.');
        }
        setChapterPages(pages);

        // Preload first few pages immediately
        pages.slice(0, 5).forEach((src) => {
          const img = new Image();
          img.referrerPolicy = 'no-referrer';
          img.src = src;
        });

        if (activeCh) {
          recordProgress(
            { id: manga.id, title: data.title || manga.title, cover: data.cover || manga.cover },
            activeCh,
            1
          );
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setReaderError(err?.message || 'Unable to load manga chapters.');
      } finally {
        if (!ctrl.signal.aborted) setIsLoadingReader(false);
      }
    },
    [progressMap, recordProgress]
  );

  // Switch chapter directly inside the reader bar
  const switchChapter = useCallback(
    async (chapter: MangaChapter) => {
      if (!readingManga) return;
      readerAbortRef.current?.abort();
      const ctrl = new AbortController();
      readerAbortRef.current = ctrl;

      setActiveChapter(chapter);
      setChapterPages([]);
      setCurrentPage(1);
      setReaderError(null);
      setIsLoadingReader(true);
      readerScrollRef.current?.scrollTo({ top: 0 });
      recordProgress(readingManga, chapter, 1);

      try {
        const res = await fetch(`/api/manga/pill/chapter/${encodeSegments(chapter.id)}/pages`, {
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error(`Unable to fetch chapter pages (${res.status})`);
        const data = await res.json();
        const pages: string[] = Array.isArray(data?.pages) ? data.pages : [];
        if (pages.length === 0) throw new Error('No readable pages found for this chapter.');
        setChapterPages(pages);
        pages.slice(0, 5).forEach((src) => {
          const img = new Image();
          img.referrerPolicy = 'no-referrer';
          img.src = src;
        });
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setReaderError(err?.message || 'Failed to load chapter pages.');
      } finally {
        if (!ctrl.signal.aborted) setIsLoadingReader(false);
      }
    },
    [readingManga, recordProgress]
  );

  // Keyboard navigation in reader view
  useEffect(() => {
    if (!readingManga) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        readerAbortRef.current?.abort();
        setReadingManga(null);
        return;
      }
      if (readerLayout === 'paged' && chapterPages.length > 0) {
        if (e.key === 'ArrowRight' || e.key === ' ') {
          e.preventDefault();
          setCurrentPage((p) => Math.min(chapterPages.length, p + 1));
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setCurrentPage((p) => Math.max(1, p - 1));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readingManga, readerLayout, chapterPages.length]);

  useEffect(() => {
    if (readingManga && activeChapter && currentPage > 0) {
      recordProgress(readingManga, activeChapter, currentPage);
    }
  }, [currentPage, readingManga, activeChapter, recordProgress]);

  useEffect(() => {
    if (!readingManga || readerLayout !== 'vertical' || chapterPages.length === 0) return;
    const root = readerScrollRef.current;
    if (!root) return;
    const pageEls = root.querySelectorAll<HTMLElement>('[data-page-number]');
    if (pageEls.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        let topMostPage: number | null = null;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const p = Number((entry.target as HTMLElement).dataset.pageNumber);
            if (p > 0 && (topMostPage === null || p < topMostPage)) {
              topMostPage = p;
            }
          }
        }
        if (topMostPage !== null) setCurrentPage(topMostPage);
      },
      { root, threshold: 0.35 }
    );
    pageEls.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [readingManga, readerLayout, chapterPages]);

  const activeChapterIdx = activeChapter
    ? chapters.findIndex((c) => c.id === activeChapter.id)
    : -1;
  const prevChapter = activeChapterIdx > 0 ? chapters[activeChapterIdx - 1] : null;
  const nextChapter =
    activeChapterIdx >= 0 && activeChapterIdx < chapters.length - 1
      ? chapters[activeChapterIdx + 1]
      : null;

  const recentProgressList = useMemo(() => {
    return Object.values(progressMap)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 12);
  }, [progressMap]);

  const favoriteIds = useMemo(() => new Set(bookmarks.map((m) => m.id)), [bookmarks]);

  const isReadingBookmarked = readingManga ? favoriteIds.has(readingManga.id) : false;

  // --- DIRECT MANGA READER STAGE (no info screen!) ---
  if (readingManga) {
    return (
      <div className="flex flex-col h-full w-full min-h-0 bg-[#070709] text-zinc-100 select-none">
        <header className="shrink-0 z-30 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-2.5 bg-[#0c0c10]/95 backdrop-blur-md border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                readerAbortRef.current?.abort();
                setReadingManga(null);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-white transition-colors cursor-pointer touch-manipulation"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <h2 className="text-xs sm:text-sm font-semibold text-white truncate max-w-[160px] sm:max-w-xs">
              {readingManga.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Prev / Chapter Picker / Next */}
            {chapters.length > 0 && (
              <div className="flex items-center rounded-lg bg-white/[0.06] border border-white/[0.08] p-0.5">
                <button
                  type="button"
                  disabled={!prevChapter}
                  onClick={() => prevChapter && void switchChapter(prevChapter)}
                  title="Previous chapter"
                  className="h-8 px-2 rounded-md text-xs font-medium text-zinc-300 hover:text-white disabled:opacity-35 disabled:pointer-events-none flex items-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <select
                  aria-label="Select chapter"
                  value={activeChapter?.id || ''}
                  onChange={(e) => {
                    const ch = chapters.find((c) => c.id === e.target.value);
                    if (ch) void switchChapter(ch);
                  }}
                  className="h-8 max-w-[130px] sm:max-w-[180px] bg-transparent px-1.5 text-xs font-medium text-white focus-visible:outline-none cursor-pointer"
                >
                  {chapters.map((ch) => (
                    <option key={ch.id} value={ch.id} className="bg-[#121216] text-white">
                      Ch. {ch.chapter || '?'}
                      {ch.title ? ` — ${ch.title}` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!nextChapter}
                  onClick={() => nextChapter && void switchChapter(nextChapter)}
                  title="Next chapter"
                  className="h-8 px-2 rounded-md text-xs font-medium text-zinc-300 hover:text-white disabled:opacity-35 disabled:pointer-events-none flex items-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {chapterPages.length > 0 && (
              <span className="text-[11px] text-zinc-400 tabular-nums px-1">
                {currentPage}/{chapterPages.length}
              </span>
            )}

            {/* Strip vs Single Page toggle */}
            <div className="flex items-center rounded-lg bg-white/[0.06] border border-white/[0.08] p-0.5">
              <button
                type="button"
                onClick={() => setReaderLayout('vertical')}
                title="Vertical Strip"
                className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                  readerLayout === 'vertical' ? 'bg-white text-zinc-950' : 'text-zinc-300 hover:text-white'
                }`}
              >
                <ScrollText className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setReaderLayout('paged')}
                title="Single Page"
                className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                  readerLayout === 'paged' ? 'bg-white text-zinc-950' : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Fit Mode */}
            <button
              type="button"
              onClick={() =>
                setFitMode((m) => (m === 'width' ? 'screen' : m === 'screen' ? 'original' : 'width'))
              }
              title={fitMode === 'width' ? 'Fit Width' : fitMode === 'screen' ? 'Fit Screen' : 'Original'}
              className="h-9 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-zinc-200 flex items-center cursor-pointer"
            >
              {fitMode === 'screen' ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            {/* Quick Favorite */}
            <button
              type="button"
              onClick={() => toggleBookmark(readingManga)}
              title={isReadingBookmarked ? 'Remove from Favorites' : 'Add to Favorites'}
              aria-label={isReadingBookmarked ? 'Remove from Favorites' : 'Add to Favorites'}
              className={`h-9 px-2.5 rounded-lg border flex items-center transition-colors cursor-pointer ${
                isReadingBookmarked
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-white/[0.08] bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isReadingBookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>
        </header>

        <div
          ref={readerScrollRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-auto flex flex-col items-center px-2 sm:px-6 py-4 pb-24"
        >
          {isLoadingReader ? (
            <div className="py-28 flex flex-col items-center justify-center gap-3 text-zinc-400">
              <Loader2 className="w-7 h-7 animate-spin text-white" />
              <span className="text-sm">Opening {readingManga.title}...</span>
            </div>
          ) : readerError ? (
            <div className="py-24 max-w-md text-center space-y-4">
              <p className="text-sm text-zinc-300">{readerError}</p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    activeChapter
                      ? void switchChapter(activeChapter)
                      : void openMangaStraightToReading(readingManga)
                  }
                  className="px-4 py-2 rounded-lg bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200 cursor-pointer"
                >
                  Try again
                </button>
                <button
                  type="button"
                  onClick={() => setReadingManga(null)}
                  className="px-4 py-2 rounded-lg bg-white/10 text-white text-xs font-medium hover:bg-white/20 cursor-pointer"
                >
                  Back
                </button>
              </div>
            </div>
          ) : readerLayout === 'vertical' ? (
            <div className="w-full max-w-3xl flex flex-col items-center gap-1">
              {chapterPages.map((pageUrl, idx) => (
                <MangaPageImage
                  key={`${activeChapter?.id || 'ch'}-p-${idx}`}
                  src={pageUrl}
                  pageNumber={idx + 1}
                  fitMode={fitMode}
                  eager={idx < 4}
                />
              ))}

              <div className="w-full mt-8 p-5 rounded-xl border border-white/[0.08] bg-[#111116] flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Chapter {activeChapter?.chapter || '?'}
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">{readingManga.title}</p>
                </div>
                <div className="flex items-center gap-2.5">
                  {prevChapter && (
                    <button
                      type="button"
                      onClick={() => void switchChapter(prevChapter)}
                      className="h-10 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-white cursor-pointer"
                    >
                      Previous
                    </button>
                  )}
                  {nextChapter ? (
                    <button
                      type="button"
                      onClick={() => void switchChapter(nextChapter)}
                      className="h-10 px-5 rounded-lg bg-white hover:bg-zinc-200 text-xs font-semibold text-zinc-950 flex items-center gap-1.5 cursor-pointer"
                    >
                      Next Chapter ({nextChapter.chapter || '?'})
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReadingManga(null)}
                      className="h-10 px-5 rounded-lg bg-white hover:bg-zinc-200 text-xs font-semibold text-zinc-950 cursor-pointer"
                    >
                      Back to Manga
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-4xl flex flex-col items-center gap-4">
              {chapterPages[currentPage - 1] && (
                <MangaPageImage
                  key={`${activeChapter?.id || 'ch'}-paged-${currentPage}`}
                  src={chapterPages[currentPage - 1]}
                  pageNumber={currentPage}
                  fitMode={fitMode}
                  eager={true}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = e.clientX - rect.left;
                    if (x < rect.width * 0.35) {
                      setCurrentPage((p) => Math.max(1, p - 1));
                    } else if (currentPage < chapterPages.length) {
                      setCurrentPage((p) => p + 1);
                    } else if (nextChapter) {
                      void switchChapter(nextChapter);
                    }
                  }}
                />
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-10 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-35 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Prev
                </button>
                <span className="text-xs text-zinc-400 tabular-nums px-2">
                  {currentPage} / {chapterPages.length}
                </span>
                {currentPage < chapterPages.length ? (
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(chapterPages.length, p + 1))}
                    className="h-10 px-4 rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : nextChapter ? (
                  <button
                    type="button"
                    onClick={() => void switchChapter(nextChapter)}
                    className="h-10 px-4 rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    Next Ch.
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- CLEAN MANGA BROWSE VIEW (NO source toggle menu, NO info pages) ---
  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-[#0a0a0c] text-zinc-100 px-4 sm:px-8 lg:px-10 py-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:pb-16">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-zinc-200" />
            Manga
          </h1>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search manga..."
              className="w-full h-10 pl-9 pr-8 rounded-lg bg-[#141418] border border-white/[0.1] text-xs sm:text-sm text-white placeholder:text-zinc-500 focus-visible:outline-none focus-visible:border-white/30"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setCommittedQuery('');
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Continue Reading Shelf */}
        {!committedQuery && recentProgressList.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Continue Reading</h2>
            <div className="flex items-start gap-3.5 overflow-x-auto pb-2 cinema-rail-scroll">
              {recentProgressList.map((prog) => {
                const isFav = favoriteIds.has(prog.mangaId);
                return (
                  <div
                    key={`prog-${prog.mangaId}`}
                    className="group relative shrink-0 w-[136px] sm:w-[152px]"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        void openMangaStraightToReading({
                          id: prog.mangaId,
                          title: prog.title,
                          cover: prog.cover,
                        })
                      }
                      className="w-full text-left cursor-pointer space-y-2 focus-visible:outline-none"
                    >
                      <div className="relative aspect-[2/3] w-full rounded-lg overflow-hidden border border-white/[0.08] bg-[#141418] group-hover:border-white/30 transition-colors">
                        {prog.cover ? (
                          <img
                            src={prog.cover}
                            alt={prog.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">{prog.title}</p>
                        <p className="text-[11px] text-zinc-400 truncate tabular-nums">
                          Ch. {prog.chapterLabel} · Page {prog.page}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleBookmark({ id: prog.mangaId, title: prog.title, cover: prog.cover });
                      }}
                      title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                      aria-label={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                      className={`absolute top-2 left-2 z-10 w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md transition-all cursor-pointer ${
                        isFav
                          ? 'bg-rose-500/85 text-white opacity-100'
                          : 'bg-black/65 text-zinc-200 hover:bg-black/85 hover:text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFromContinueReading(prog.mangaId);
                      }}
                      title="Delete from Continue Reading"
                      aria-label={`Delete ${prog.title} from Continue Reading`}
                      className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-black/70 hover:bg-red-500 text-zinc-200 hover:text-white flex items-center justify-center backdrop-blur-md transition-all opacity-85 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Favorites Shelf */}
        {!committedQuery && bookmarks.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-rose-400 fill-current" />
              Favorites
            </h2>
            <div className="flex items-start gap-3.5 overflow-x-auto pb-2 cinema-rail-scroll">
              {bookmarks.map((bm) => (
                <div
                  key={`bm-${bm.id}`}
                  className="group relative shrink-0 w-[136px] sm:w-[152px]"
                >
                  <button
                    type="button"
                    onClick={() => void openMangaStraightToReading(bm)}
                    className="w-full text-left cursor-pointer space-y-2 focus-visible:outline-none"
                  >
                    <div className="aspect-[2/3] w-full rounded-lg overflow-hidden border border-white/[0.08] bg-[#141418] group-hover:border-white/30 transition-colors">
                      {bm.cover ? (
                        <img
                          src={bm.cover}
                          alt={bm.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      ) : null}
                    </div>
                    <p className="text-xs font-medium text-white truncate">{bm.title}</p>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleBookmark(bm);
                    }}
                    title="Remove from Favorites"
                    aria-label={`Remove ${bm.title} from Favorites`}
                    className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-rose-500/85 hover:bg-rose-600 text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Manga Catalog */}
        <section className="space-y-4">
          <h2 className="text-sm sm:text-base font-semibold text-white">
            {committedQuery ? `Results for "${committedQuery}"` : 'Popular & Latest Manga'}
          </h2>

          {isLoadingCatalog ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {Array.from({ length: 12 }).map((_, idx) => (
                <div key={idx} className="space-y-2 animate-pulse">
                  <div className="aspect-[2/3] rounded-lg bg-white/[0.05]" />
                  <div className="h-3 w-3/4 rounded bg-white/[0.05]" />
                </div>
              ))}
            </div>
          ) : catalogError ? (
            <div className="py-16 px-6 text-center rounded-xl border border-dashed border-white/[0.1] bg-[#121216] space-y-3">
              <p className="text-sm text-zinc-200">{catalogError}</p>
              <button
                type="button"
                onClick={() => void fetchCatalog(1, false)}
                className="px-4 py-2 rounded-lg bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200 cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : catalogItems.length > 0 ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {catalogItems.map((manga) => {
                  const isFav = favoriteIds.has(manga.id);
                  return (
                    <motion.div
                      key={manga.id}
                      whileHover={{ y: -3 }}
                      transition={{ duration: 0.18, ease: smoothEase }}
                      className="group relative flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => void openMangaStraightToReading(manga)}
                        className="flex flex-col gap-2 text-left cursor-pointer focus-visible:outline-none"
                      >
                        <div className="relative aspect-[2/3] w-full rounded-lg overflow-hidden border border-white/[0.08] bg-[#141418] group-hover:border-white/30 transition-colors">
                          {manga.cover ? (
                            <img
                              src={manga.cover}
                              alt={manga.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-200"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-zinc-600 text-xs px-2 text-center">
                              {manga.title}
                            </div>
                          )}
                        </div>
                        <h3 className="text-xs font-medium text-zinc-100 truncate group-hover:text-white">
                          {manga.title}
                        </h3>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleBookmark(manga);
                        }}
                        title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                        aria-label={isFav ? `Remove ${manga.title} from Favorites` : `Add ${manga.title} to Favorites`}
                        className={`absolute top-2 right-2 z-10 w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md transition-all cursor-pointer ${
                          isFav
                            ? 'bg-rose-500/85 hover:bg-rose-600 text-white opacity-100'
                            : 'bg-black/65 hover:bg-black/85 text-zinc-200 hover:text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                    </motion.div>
                  );
                })}
              </div>

              {nextPage !== null && (
                <div className="pt-4 flex justify-center">
                  <button
                    type="button"
                    disabled={isLoadingMore}
                    onClick={() => void fetchCatalog(nextPage, true)}
                    className="h-10 px-6 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.1] text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {isLoadingMore ? 'Loading more...' : 'Load more manga'}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="py-16 px-6 text-center rounded-xl border border-dashed border-white/[0.1] bg-[#121216] text-xs text-zinc-400">
              No matching manga found.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default MangaReaderView;
