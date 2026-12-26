import React, { useState, useEffect, useRef } from 'react';
import { Play, Heart, Gamepad2 } from 'lucide-react';
import { GameItem, GameRatingInfo } from '../types/game';
import { requestSteamCover, subscribeSteamCovers, getCachedSteamCover } from '../services/steamCoverService';
import {
  getCachedGameRating,
  requestEsrbRating,
  subscribeToGameRatings,
  estimatedRatingForGame,
} from '../services/gameRatingService';
import { EsrbBadge } from './EsrbBadge';

interface GameCardProps {
  game: GameItem;
  index?: number;
  onPlay: (game: GameItem) => void;
  onToggleFavorite: (id: number) => void;
  isFavorite: boolean;
}

export const GameCard: React.FC<GameCardProps & { variant?: 'standard' | 'large' }> = React.memo(({
  game,
  index = 0,
  onPlay,
  onToggleFavorite,
  isFavorite,
  variant = 'standard'
}) => {
  const [imageError, setImageError] = useState(false);

  const primaryCover = game.resolvedCover || game.cover || '';
  const [currentCover, setCurrentCover] = useState<string>(primaryCover);
  const [fallbackLevel, setFallbackLevel] = useState<number>(0);
  const [esrbRating, setEsrbRating] = useState<GameRatingInfo | undefined>(
    () => game.rating || getCachedGameRating(game.name)
  );
  const [heartPopKey, setHeartPopKey] = useState(0);

  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  useEffect(() => {
    const sync = () => {
      const next = game.rating || getCachedGameRating(game.name);
      setEsrbRating(next);
    };
    sync();
    if (isPerfLite) return;
    if (!game.rating && !getCachedGameRating(game.name)) {
      requestEsrbRating(game.name);
    }
    return subscribeToGameRatings(sync);
  }, [game.id, game.name, game.rating, isPerfLite]);

  const isFirstRunRef = useRef(true);
  useEffect(() => {
    if (isFirstRunRef.current) {
      isFirstRunRef.current = false;
      return;
    }
    setImageError(false);
    setFallbackLevel(0);
    setCurrentCover(primaryCover);
  }, [game.id, primaryCover]);

  const handleImageError = () => {
    const isFakeCover = (c?: string) => !c || c.startsWith('data:image/svg') || c.includes('placeholder');
    if (fallbackLevel === 0 && !isFakeCover(game.fallbackCover) && game.fallbackCover !== currentCover) {
      setFallbackLevel(1);
      setCurrentCover(game.fallbackCover);
    } else if (
      (fallbackLevel === 0 || fallbackLevel === 1) &&
      !isFakeCover(game.localCover) &&
      game.localCover !== currentCover
    ) {
      setFallbackLevel(2);
      setCurrentCover(game.localCover);
    } else {
      setImageError(true);
    }
  };

  const [steamCover, setSteamCover] = useState<string | null>(() => getCachedSteamCover(game.name));
  useEffect(() => {
    const needsCover =
      !primaryCover || primaryCover.startsWith('data:image/svg') || primaryCover.includes('placeholder');
    if (!needsCover) return;
    const sync = () => {
      const c = getCachedSteamCover(game.name);
      if (c) setSteamCover(c);
    };
    sync();
    requestSteamCover(game.name);
    return subscribeSteamCovers(sync);
  }, [game.name, primaryCover]);
  useEffect(() => {
    if (steamCover) {
      setCurrentCover(steamCover);
      setImageError(false);
      setFallbackLevel(2);
    }
  }, [steamCover]);

  const entryDelayMs = !isPerfLite && index < 12 ? index * 14 : 0;
  const isEagerImg = index < (isPerfLite ? 3 : 6);

  return (
    <article
      style={entryDelayMs > 0 ? { animationDelay: `${entryDelayMs}ms` } : undefined}
      onClick={() => onPlay(game)}
      className={`group relative flex flex-col cursor-pointer card-smooth-in card-smooth-hover perf-card-cv ${
        variant === 'large' ? 'md:col-span-2 md:row-span-2' : ''
      }`}
    >
      {/* Crisp Artwork Frame — zero per-card backdrop-blur for locked 60fps scrolling */}
      <div className="frost-sheen relative w-full aspect-[16/10] sm:aspect-[4/3] rounded-2xl overflow-hidden bg-zinc-100 dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] transition-[border-color] duration-150 group-hover:border-zinc-900/25 dark:group-hover:border-white/25">
        {imageError || !currentCover ? (
          <div className="absolute inset-0 bg-zinc-100 dark:bg-zinc-900 flex flex-col items-center justify-center p-3 text-center select-none">
            <Gamepad2 className="w-6 h-6 text-zinc-400 dark:text-zinc-600 mb-2" />
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300 px-2 line-clamp-1">
              {game.name}
            </span>
          </div>
        ) : game.source === 'scramjet' || currentCover.endsWith('.svg') || currentCover.includes('duckduckgo') || currentCover.includes('youtube') || currentCover.includes('google') || currentCover.includes('gemini') || currentCover.includes('soundboard') ? (
          <div className="w-full h-full flex items-center justify-center p-5 bg-zinc-900">
            <img
              src={currentCover}
              alt={game.name}
              referrerPolicy="no-referrer"
              loading={isEagerImg ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={isEagerImg ? 'high' : 'low'}
              onError={handleImageError}
              className="max-w-[60%] max-h-[60%] w-auto h-auto object-contain transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06]"
            />
          </div>
        ) : (
          <img
            src={currentCover}
            alt={game.name}
            referrerPolicy="no-referrer"
            loading={isEagerImg ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={isEagerImg ? 'high' : 'low'}
            onError={handleImageError}
            className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.045]"
          />
        )}

        {/* Favorite Button — crisp translucent pill without GPU backdrop-blur per tile */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setHeartPopKey((k) => k + 1);
            onToggleFavorite(game.id);
          }}
          aria-label={isFavorite ? `Remove ${game.name} from saved` : `Save ${game.name}`}
          className={`press absolute top-2 right-2 w-8 h-8 flex items-center justify-center rounded-full transition-[opacity,transform,background-color] duration-150 cursor-pointer z-10 ${
            isFavorite
              ? 'bg-rose-500 text-white opacity-100'
              : 'bg-black/58 border border-white/15 text-white/90 hover:bg-black/80 hover:text-white opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
          }`}
          title={isFavorite ? 'Remove from saved' : 'Save game'}
        >
          <Heart
            key={heartPopKey}
            className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''} ${heartPopKey > 0 ? 'frost-heart-pop' : ''}`}
          />
        </button>

        {/* Official ESRB badge */}
        <EsrbBadge
          rating={esrbRating || estimatedRatingForGame(game.name, game.category)}
          className="absolute bottom-2 left-2 z-10 w-[24px] sm:w-[26px] opacity-0 group-hover:opacity-95 transition-opacity duration-150"
        />

        {/* Hover Play Overlay */}
        <div className="absolute inset-0 bg-black/26 opacity-0 group-hover:opacity-100 transition-opacity duration-180 flex items-center justify-center pointer-events-none">
          <div className="w-11 h-11 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-lg transition-transform duration-220 ease-[cubic-bezier(0.22,1.3,0.36,1)] scale-80 group-hover:scale-100">
            <Play className="w-4 h-4 fill-current translate-x-0.5" />
          </div>
        </div>
      </div>

      {/* Clean, unboxed editorial metadata (no cloned play button per card) */}
      <div className="pt-2.5 px-0.5 space-y-0.5 min-w-0">
        <h3
          className="font-medium tracking-tight text-zinc-900 dark:text-zinc-100 text-[13.5px] group-hover:text-[var(--brand-blue)] transition-colors leading-snug line-clamp-1"
          title={game.name}
        >
          {game.name}
        </h3>
        <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 font-normal truncate">
          {game.category && game.author
            ? `${game.category} · ${game.author}`
            : game.category || game.author || 'Play'}
        </p>
      </div>
    </article>
  );
});
