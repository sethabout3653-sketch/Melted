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

  useEffect(() => {
    const sync = () => {
      const next = game.rating || getCachedGameRating(game.name);
      setEsrbRating(next);
    };
    sync();
    if (!game.rating && !getCachedGameRating(game.name)) {
      requestEsrbRating(game.name);
    }
    return subscribeToGameRatings(sync);
  }, [game.id, game.name, game.rating]);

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
    const sync = () => {
      const c = getCachedSteamCover(game.name);
      if (c) setSteamCover(c);
    };
    sync();
    const needsCover =
      !primaryCover || primaryCover.startsWith('data:image/svg') || primaryCover.includes('placeholder');
    if (needsCover) requestSteamCover(game.name);
    return subscribeSteamCovers(sync);
  }, [game.name, primaryCover]);
  useEffect(() => {
    if (steamCover) {
      setCurrentCover(steamCover);
      setImageError(false);
      setFallbackLevel(2);
    }
  }, [steamCover]);

  const entryDelayMs = index < 12 ? index * 14 : 0;

  return (
    <article
      style={entryDelayMs > 0 ? { animationDelay: `${entryDelayMs}ms` } : undefined}
      className={`group relative flex flex-col card-smooth-in card-smooth-hover [contain:layout_style] ${
        variant === 'large' ? 'md:col-span-2 md:row-span-2' : ''
      }`}
    >
      {/* Artwork Frame */}
      <div
        onClick={() => onPlay(game)}
        className="relative w-full aspect-[16/10] sm:aspect-[4/3] rounded-2xl overflow-hidden bg-slate-200/70 dark:bg-[#151821] cursor-pointer ring-1 ring-black/[0.06] dark:ring-white/[0.08] shadow-xs group-hover:shadow-xl group-hover:shadow-black/15 dark:group-hover:shadow-black/40 group-hover:ring-[var(--brand-blue)]/45 transition-[box-shadow,border-color] duration-200"
      >
        {imageError || !currentCover ? (
          <div className="absolute inset-0 bg-slate-100 dark:bg-[#151821] flex flex-col items-center justify-center p-3 text-center select-none">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-[var(--brand-blue)] mb-2">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 px-2 line-clamp-1">
              {game.name}
            </span>
          </div>
        ) : game.source === 'scramjet' || currentCover.endsWith('.svg') || currentCover.includes('duckduckgo') || currentCover.includes('youtube') || currentCover.includes('google') || currentCover.includes('gemini') || currentCover.includes('soundboard') ? (
          <div className="w-full h-full flex items-center justify-center p-4 bg-slate-900/95 dark:bg-[#11131a]">
            <img
              src={currentCover}
              alt={game.name}
              referrerPolicy="no-referrer"
              loading={index < 18 ? 'eager' : 'lazy'}
              decoding={index < 6 ? 'sync' : 'async'}
              fetchPriority={index < 12 ? 'high' : 'auto'}
              onError={handleImageError}
              className="max-w-[65%] max-h-[65%] w-auto h-auto object-contain transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
            />
          </div>
        ) : (
          <img
            src={currentCover}
            alt={game.name}
            referrerPolicy="no-referrer"
            loading={index < 18 ? 'eager' : 'lazy'}
            decoding={index < 6 ? 'sync' : 'async'}
            fetchPriority={index < 12 ? 'high' : 'auto'}
            onError={handleImageError}
            className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.045]"
          />
        )}

        {/* Subtle bottom scrim for ESRB legibility */}
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/35 via-black/10 to-transparent pointer-events-none" />

        {/* Favorite Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(game.id);
          }}
          aria-label={isFavorite ? `Remove ${game.name} from saved` : `Save ${game.name}`}
          className={`press absolute top-2 right-2 w-8 h-8 flex items-center justify-center rounded-full backdrop-blur-md transition-all duration-200 cursor-pointer z-10 ${
            isFavorite
              ? 'bg-rose-500 text-white shadow-md opacity-100'
              : 'bg-black/45 text-white/85 hover:bg-black/65 hover:text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
          }`}
          title={isFavorite ? 'Remove from saved' : 'Save game'}
        >
          <Heart className={`w-3.5 h-3.5 transition-transform duration-200 ${isFavorite ? 'fill-current scale-105' : ''}`} />
        </button>

        {/* Official ESRB badge */}
        <EsrbBadge
          rating={esrbRating || estimatedRatingForGame(game.name, game.category)}
          className="absolute bottom-2 left-2 z-10 w-[28px] sm:w-[34px]"
        />

        {/* Hover Play Overlay */}
        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center pointer-events-none">
          <div className="w-11 h-11 rounded-full bg-white/95 text-slate-950 flex items-center justify-center shadow-lg transform scale-90 group-hover:scale-100 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]">
            <Play className="w-4 h-4 fill-current translate-x-0.5" />
          </div>
        </div>
      </div>

      {/* Unboxed Title & Metadata */}
      <div className="pt-2.5 px-0.5 space-y-0.5">
        <h3
          onClick={() => onPlay(game)}
          className="font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-[13.5px] group-hover:text-[var(--brand-blue)] transition-colors leading-snug line-clamp-1 cursor-pointer"
          title={game.name}
        >
          {game.name}
        </h3>
        <p className="text-[11.5px] text-slate-500 dark:text-slate-400 font-normal truncate">
          {game.author || game.category || 'Play now'}
          {esrbRating?.descriptors ? ` · ${esrbRating.descriptors.split(',')[0].trim()}` : ''}
        </p>
      </div>
    </article>
  );
});
