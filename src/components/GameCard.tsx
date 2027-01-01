import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Play, Heart, Gamepad2 } from 'lucide-react';
import { GameItem } from '../types/game';
import { requestSteamCover, subscribeSteamCovers, getCachedSteamCover } from '../services/steamCoverService';
import { GlareCard } from './aceternity';

interface GameCardProps {
  game: GameItem;
  index?: number;
  onPlay: (game: GameItem) => void;
  onToggleFavorite: (id: number) => void;
  isFavorite: boolean;
  variant?: 'standard' | 'large';
  onContextMenu?: (e: React.MouseEvent, game: GameItem) => void;
}

/**
 * 60 FPS tactile GameCard: pure GPU transform hover lift, springy play-button pop,
 * heart tap bounce, and zero per-card rating subscriptions or backdrop-blur.
 */
export const GameCard: React.FC<GameCardProps> = React.memo(({
  game,
  index = 0,
  onPlay,
  onToggleFavorite,
  isFavorite,
  variant = 'standard',
  onContextMenu,
}) => {
  const [imageError, setImageError] = useState(false);

  const primaryCover = game.resolvedCover || game.cover || '';
  const [currentCover, setCurrentCover] = useState<string>(primaryCover);
  const [fallbackLevel, setFallbackLevel] = useState<number>(0);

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

  useEffect(() => {
    const needsCover =
      !primaryCover || primaryCover.startsWith('data:image/svg') || primaryCover.includes('placeholder');
    if (!needsCover) return;
    const cached = getCachedSteamCover(game.name);
    if (cached) {
      setCurrentCover(cached);
      setImageError(false);
      setFallbackLevel(2);
      return;
    }
    const sync = () => {
      const c = getCachedSteamCover(game.name);
      if (c) {
        setCurrentCover(c);
        setImageError(false);
        setFallbackLevel(2);
      }
    };
    requestSteamCover(game.name);
    return subscribeSteamCovers(sync);
  }, [game.name, primaryCover]);

  const isEagerImg = index < 6;
  const isLogoArt =
    game.source === 'scramjet' ||
    currentCover.endsWith('.svg') ||
    currentCover.includes('duckduckgo') ||
    currentCover.includes('youtube') ||
    currentCover.includes('google') ||
    currentCover.includes('gemini') ||
    currentCover.includes('soundboard');

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{
        duration: 0.26,
        delay: Math.min(index % 12, 10) * 0.022,
        ease: [0.22, 1, 0.36, 1],
        y: { type: 'spring', stiffness: 420, damping: 28, mass: 0.55 },
      }}
      onClick={() => onPlay(game)}
      onContextMenu={(e) => {
        if (onContextMenu) {
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(e, game);
        }
      }}
      className={`group relative flex flex-col cursor-pointer perf-card-cv ${
        variant === 'large' ? 'md:col-span-2 md:row-span-2' : ''
      }`}
    >
      <GlareCard
        maxTilt={5}
        glareOpacity={0.2}
        className="w-full aspect-[16/10] rounded-lg bg-[var(--secondary)] border border-[var(--border)] group-hover:border-[var(--brand-blue)]/55 group-hover:shadow-[0_14px_30px_-12px_rgba(10,132,255,0.38)] group-active:scale-[0.985]"
      >
        {imageError || !currentCover ? (
          <div className="absolute inset-0 bg-[var(--secondary)] flex flex-col items-center justify-center p-3 text-center select-none">
            <Gamepad2 className="w-5 h-5 text-[var(--muted-foreground)]/60 mb-1.5" />
            <span className="text-xs font-medium text-[var(--foreground)]/80 px-2 line-clamp-1">
              {game.name}
            </span>
          </div>
        ) : isLogoArt ? (
          <div className="w-full h-full flex items-center justify-center p-5 bg-zinc-900">
            <img
              src={currentCover}
              alt={game.name}
              referrerPolicy="no-referrer"
              loading={isEagerImg ? 'eager' : 'lazy'}
              decoding="async"
              onError={handleImageError}
              className="max-w-[58%] max-h-[58%] w-auto h-auto object-contain transition-transform duration-200 ease-out group-hover:scale-[1.06]"
            />
          </div>
        ) : (
          <img
            src={currentCover}
            alt={game.name}
            referrerPolicy="no-referrer"
            loading={isEagerImg ? 'eager' : 'lazy'}
            decoding="async"
            onError={handleImageError}
            className="w-full h-full object-cover transition-transform duration-250 ease-out group-hover:scale-[1.045]"
          />
        )}

        {/* Favorite toggle with tactile spring bounce */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.78 }}
          animate={isFavorite ? { scale: [1, 1.24, 0.94, 1] } : { scale: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 22, mass: 0.45 }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(game.id);
          }}
          aria-label={isFavorite ? `Remove ${game.name} from saved` : `Save ${game.name}`}
          className={`absolute top-1.5 right-1.5 w-7 h-7 flex items-center justify-center rounded-md transition-[opacity,background-color,transform] duration-150 cursor-pointer z-10 focus-visible:opacity-100 ${
            isFavorite
              ? 'bg-rose-500 text-white opacity-100 shadow-sm'
              : 'bg-black/65 text-white/90 hover:bg-black/85 opacity-0 sm:group-hover:opacity-100'
          }`}
          title={isFavorite ? 'Remove from saved' : 'Save game'}
        >
          <Heart className={`w-3.5 h-3.5 transition-colors duration-150 ${isFavorite ? 'fill-current' : ''}`} />
        </motion.button>

        {/* Smooth hover play overlay with springy center pop */}
        <div className="absolute inset-0 bg-black/28 opacity-0 group-hover:opacity-100 transition-opacity duration-200 ease-out flex items-center justify-center pointer-events-none">
          <div className="w-9 h-9 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-lg scale-75 group-hover:scale-100 transition-transform duration-220 ease-[cubic-bezier(0.22,1.4,0.36,1)]">
            <Play className="w-3.5 h-3.5 fill-current translate-x-0.5" />
          </div>
        </div>
      </GlareCard>

      <div className="pt-2 px-0.5 min-w-0">
        <h3
          className="font-medium tracking-tight text-[var(--foreground)] text-[13px] group-hover:text-[var(--brand-blue)] transition-colors duration-150 leading-snug truncate"
          title={game.name}
        >
          {game.name}
        </h3>
        <p className="text-[11.5px] text-[var(--muted-foreground)] truncate mt-0.5">
          {game.category && game.author
            ? `${game.category} · ${game.author}`
            : game.category || game.author || 'Ready to play'}
        </p>
      </div>
    </motion.article>
  );
});
