import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, ThumbsUp, MessageSquare, Share2, Sparkles, Loader2, ArrowUp, ArrowDown } from 'lucide-react';

interface ShortItem {
  id: string;
  title: string;
  author: string;
  thumbnail: string;
  views?: string;
}

export const ShortsView: React.FC = () => {
  const [shorts, setShorts] = useState<ShortItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/yt-innertube/shorts');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.items) && data.items.length > 0) {
            setShorts(data.items);
          }
        }
      } catch {} finally {
        setLoading(false);
      }
    })();
  }, []);

  const currentShort = shorts[currentIndex];

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      if (isPlaying) {
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [currentIndex, currentShort]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#0f0f0f] text-white">
        <Loader2 className="w-8 h-8 animate-spin text-red-600" />
      </div>
    );
  }

  if (shorts.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#0f0f0f] text-white p-6 space-y-4">
        <Sparkles className="w-12 h-12 text-red-600 animate-bounce" />
        <p className="text-base font-bold">Loading Shorts Feed...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex items-center justify-center bg-[#0f0f0f] text-white select-none overflow-hidden relative p-4">
      
      <div className="relative w-full max-w-sm aspect-[9/16] bg-black rounded-3xl overflow-hidden shadow-2xl border border-white/10 flex flex-col items-center justify-center group">
        
        <video
          ref={videoRef}
          loop
          playsInline
          autoPlay
          src={`/api/yt-stream?v=${encodeURIComponent(currentShort.id)}`}
          poster={currentShort.thumbnail}
          onClick={() => {
            if (videoRef.current) {
              if (isPlaying) {
                videoRef.current.pause();
                setIsPlaying(false);
              } else {
                void videoRef.current.play();
                setIsPlaying(true);
              }
            }
          }}
          className="w-full h-full object-cover cursor-pointer"
        />

        {/* Overlay Info */}
        <div className="absolute bottom-6 left-4 right-16 z-10 flex flex-col space-y-2 pointer-events-none">
          <span className="text-xs font-extrabold bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-full self-start text-white/90">
            @{currentShort.author}
          </span>
          <p className="text-sm font-bold text-white line-clamp-2 drop-shadow-md">
            {currentShort.title}
          </p>
        </div>

        {/* Action Buttons Right */}
        <div className="absolute bottom-6 right-3 z-10 flex flex-col items-center space-y-4">
          <button
            type="button"
            className="w-11 h-11 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md flex items-center justify-center transition-transform hover:scale-110 cursor-pointer text-white"
          >
            <ThumbsUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            className="w-11 h-11 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md flex items-center justify-center transition-transform hover:scale-110 cursor-pointer text-white"
          >
            <MessageSquare className="w-5 h-5" />
          </button>
          <button
            type="button"
            className="w-11 h-11 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md flex items-center justify-center transition-transform hover:scale-110 cursor-pointer text-white"
          >
            <Share2 className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Arrows */}
        <div className="absolute right-3 top-1/2 -translate-y-1/2 z-10 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setCurrentIndex((prev) => (prev > 0 ? prev - 1 : shorts.length - 1))}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-colors cursor-pointer"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentIndex((prev) => (prev < shorts.length - 1 ? prev + 1 : 0))}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-colors cursor-pointer"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
        </div>

      </div>

    </div>
  );
};
