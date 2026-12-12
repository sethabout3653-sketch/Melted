import React, { useState, useEffect, useRef } from 'react';
import { Search, Play, ArrowLeft, Loader2, Youtube, Flame, Music, Gamepad2, Compass } from 'lucide-react';

interface YoutubeVideoItem {
  id: string;
  title: string;
  author: string;
  thumbnail: string;
  views?: string;
  duration?: string;
}

const DEFAULT_TRENDING_VIDEOS: YoutubeVideoItem[] = [
  { id: 'jfKfPfyJRdk', title: 'Lofi Girl - lofi hip hop radio - beats to study/relax to', author: 'Lofi Girl', thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg' },
  { id: '5qap5aO4i9A', title: 'lofi hip hop radio - beats to sleep/chill to', author: 'Lofi Girl', thumbnail: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg' },
  { id: 'DWcJFNfaw9c', title: 'ChilledCow Live Stream Archive', author: 'ChilledCow', thumbnail: 'https://i.ytimg.com/vi/DWcJFNfaw9c/hqdefault.jpg' },
  { id: 'L_LUpnjgPso', title: 'Minecraft OST - Alpha & Beta Remastered', author: 'C418', thumbnail: 'https://i.ytimg.com/vi/L_LUpnjgPso/hqdefault.jpg' },
  { id: '9Xvj7uOKVbU', title: 'Synthwave Radio - Chill Synth / Retro Beats', author: 'Lofi Girl Synthwave', thumbnail: 'https://i.ytimg.com/vi/9Xvj7uOKVbU/hqdefault.jpg' },
  { id: 'V1Pl8CzNzCw', title: 'Relaxing Piano Music - Peaceful Study Music', author: 'The Relaxed Guy', thumbnail: 'https://i.ytimg.com/vi/V1Pl8CzNzCw/hqdefault.jpg' },
];

interface YouTubePlayerAppProps {
  onClose: () => void;
}

export const YouTubePlayerApp: React.FC<YouTubePlayerAppProps> = ({ onClose }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [videos, setVideos] = useState<YoutubeVideoItem[]>(DEFAULT_TRENDING_VIDEOS);
  const [selectedVideo, setSelectedVideo] = useState<YoutubeVideoItem | null>(DEFAULT_TRENDING_VIDEOS[0]);
  const [streamFailedId, setStreamFailedId] = useState<string | null>(null);
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/yt-innertube/home');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.items) && data.items.length > 0) {
            setVideos(data.items);
            setSelectedVideo(data.items[0]);
          }
        }
      } catch {}
    })();
  }, []);

  // Playback src: try Invidious extraction first (invidious.tiekoetter.com
  // via /api/yt-invidious), fall back to the Innertube yt-stream proxy.
  // Never a direct YouTube iframe embed.
  useEffect(() => {
    setResolvedSrc(null);
    setStreamFailedId(null);
    if (!selectedVideo?.id) return;
    let cancelled = false;
    const fallback = `/api/yt-stream?v=${encodeURIComponent(selectedVideo.id)}`;
    void (async () => {
      let url = fallback;
      try {
        const res = await fetch(`/api/yt-invidious?v=${encodeURIComponent(selectedVideo.id)}`, {
          signal: AbortSignal.timeout(3500),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.url) url = String(data.url);
        }
      } catch {}
      if (!cancelled) setResolvedSrc(url);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedVideo?.id]);

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      try {
        const res = await fetch('/api/yt-innertube/home');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.items) && data.items.length > 0) {
            setVideos(data.items);
          }
        }
      } catch {
        setVideos(DEFAULT_TRENDING_VIDEOS);
      }
      return;
    }

    setIsSearching(true);
    try {
      const res = await fetch(`/api/yt-innertube/search?q=${encodeURIComponent(q)}&filter=videos`);
      if (res.ok) {
        const data = await res.json();
        const items = (data.items || []).map((item: any) => ({
          id: item.id || (item.url || '').split('v=')[1] || item.videoId || '',
          title: item.title || 'YouTube Video',
          author: item.author || item.uploaderName || 'YouTube Creator',
          thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
          views: item.views,
        })).filter((v: YoutubeVideoItem) => v.id);
        if (items.length > 0) {
          setVideos(items);
        }
      }
    } catch {
      // Fallback search
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="flex flex-col w-full h-full bg-[#0f0f0f] text-white select-none overflow-hidden font-sans">
      
      {/* YouTube Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#0f0f0f] border-b border-white/10 shrink-0 gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 cursor-pointer" onClick={() => setSelectedVideo(null)}>
            <div className="w-8 h-8 rounded-lg bg-[#FF0000] flex items-center justify-center text-white shadow-md">
              <Youtube className="w-5 h-5 fill-white" />
            </div>
            <span className="font-black text-lg tracking-tight font-heading">YouTube</span>
          </div>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="flex-1 max-w-xl flex items-center">
          <div className="flex items-center w-full bg-[#121212] border border-white/20 rounded-full overflow-hidden focus-within:border-[var(--brand-blue)] transition-colors">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search videos, music, games..."
              className="w-full px-5 py-2 bg-transparent text-sm text-white placeholder-white/40 outline-none"
            />
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#222222] hover:bg-[#333333] text-white transition-colors cursor-pointer flex items-center justify-center border-l border-white/10"
            >
              {isSearching ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Search className="w-4 h-4 text-white/80" />}
            </button>
          </div>
        </form>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        
        {/* If video selected: Player View */}
        {selectedVideo ? (
          <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto">
            <div className="flex-1 flex flex-col p-4 sm:p-6 lg:p-8 space-y-4">
              <button
                type="button"
                onClick={() => setSelectedVideo(null)}
                className="self-start flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Feed</span>
              </button>

              <div className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl border border-white/10 flex items-center justify-center">
                {streamFailedId === selectedVideo.id ? (
                  <div className="p-6 text-center space-y-3">
                    <p className="text-sm font-semibold text-white/90">
                      Stream temporarily unreachable on this channel
                    </p>
                    <p className="text-xs text-white/60">
                      Direct proxy streaming is active (no restricted iframe embeds).
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setStreamFailedId(null);
                        setResolvedSrc(`/api/yt-stream?v=${encodeURIComponent(selectedVideo.id)}&refresh=1`);
                      }}
                      className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      Retry Direct Stream
                    </button>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    controls
                    autoPlay
                    playsInline
                    src={resolvedSrc || undefined}
                    poster={selectedVideo.thumbnail}
                    onError={() => setStreamFailedId(selectedVideo.id)}
                    className="w-full h-full object-contain"
                  />
                )}
              </div>

              <div className="space-y-2">
                <h1 className="text-lg sm:text-xl font-extrabold text-white leading-snug">
                  {selectedVideo.title}
                </h1>
                <div className="flex items-center justify-between text-xs sm:text-sm text-white/70">
                  <span className="font-bold text-white">{selectedVideo.author}</span>
                  <span>{selectedVideo.views || 'HD Streaming'}</span>
                </div>
              </div>
            </div>

            {/* Sidebar Recommendations */}
            <div className="w-full lg:w-96 p-4 border-t lg:border-t-0 lg:border-l border-white/10 overflow-y-auto space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-white/50 px-1">Up Next</h3>
              {videos.map((vid) => (
                <div
                  key={vid.id}
                  onClick={() => setSelectedVideo(vid)}
                  className={`flex gap-3 p-2 rounded-xl cursor-pointer transition-colors ${
                    selectedVideo.id === vid.id ? 'bg-white/15' : 'hover:bg-white/10'
                  }`}
                >
                  <div className="w-32 aspect-video rounded-lg overflow-hidden bg-white/5 shrink-0 relative">
                    <img src={vid.thumbnail} alt={vid.title} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 hover:opacity-100 transition-opacity">
                      <Play className="w-6 h-6 fill-white text-white" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col justify-center">
                    <h4 className="text-xs font-bold text-white line-clamp-2 leading-snug">{vid.title}</h4>
                    <span className="text-[11px] text-white/60 mt-1">{vid.author}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Feed Grid */
          <div className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto space-y-6">
            
            {/* Categories */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
              <button onClick={() => { setSearchQuery(''); setVideos(DEFAULT_TRENDING_VIDEOS); }} className="px-4 py-2 rounded-xl bg-white text-black text-xs font-extrabold shrink-0 cursor-pointer">All</button>
              <button onClick={() => { setSearchQuery('Lofi Music'); void handleSearch(); }} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold shrink-0 cursor-pointer flex items-center gap-1.5"><Music className="w-3.5 h-3.5 text-red-500" /> Music</button>
              <button onClick={() => { setSearchQuery('Gaming Highlights'); void handleSearch(); }} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold shrink-0 cursor-pointer flex items-center gap-1.5"><Gamepad2 className="w-3.5 h-3.5 text-[var(--brand-blue)]" /> Gaming</button>
              <button onClick={() => { setSearchQuery('Live Streams'); void handleSearch(); }} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold shrink-0 cursor-pointer flex items-center gap-1.5"><Flame className="w-3.5 h-3.5 text-amber-500" /> Trending</button>
            </div>

            {/* Video Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {videos.map((vid) => (
                <div
                  key={vid.id}
                  onClick={() => setSelectedVideo(vid)}
                  className="group flex flex-col gap-2.5 cursor-pointer"
                >
                  <div className="relative w-full aspect-video bg-[#1a1a1a] rounded-2xl overflow-hidden border border-white/10 shadow-lg group-hover:scale-[1.02] transition-transform duration-200">
                    <img src={vid.thumbnail} alt={vid.title} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-[#FF0000] flex items-center justify-center shadow-xl text-white">
                        <Play className="w-6 h-6 fill-white ml-0.5" />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-white line-clamp-2 leading-snug group-hover:text-[var(--brand-blue)] transition-colors">
                      {vid.title}
                    </h3>
                    <p className="text-xs text-white/60 font-medium">{vid.author}</p>
                  </div>
                </div>
              ))}
            </div>

          </div>
        )}

      </div>
    </div>
  );
};
