import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Play, Sparkles } from 'lucide-react';
import { motion, AnimatePresence, LayoutGroup } from 'motion/react';
import { GameItem } from '../types/game';
import {
  snappySpring,
  heroSlideImageVariants,
  heroSlideTextVariants,
} from '../utils/animations';
import { BorderBeam } from './magicui/border-beam';
import { MagicCard } from './magicui/magic-card';
import { ShimmerButton } from './magicui/shimmer-button';

interface HeroSpotlightProps {
  featuredGames: GameItem[];
  onPlay: (game: GameItem) => void;
}

const ROTATE_MS = 7500;

const getGameCover = (game: GameItem) =>
  game.resolvedCover || game.fallbackCover || game.localCover || game.cover || undefined;

export const HeroSpotlight: React.FC<HeroSpotlightProps> = React.memo(({
  featuredGames,
  onPlay,
}) => {
  const [state, setState] = useState<{ index: number; direction: number }>({
    index: 0,
    direction: 1,
  });
  const [paused, setPaused] = useState(false);

  const count = Math.min(featuredGames.length, 4);
  const safeIndex = count > 0 ? state.index % count : 0;

  const goTo = useCallback(
    (nextIdx: number, dir?: number) => {
      if (count <= 1) return;
      const wrapped = (nextIdx + count) % count;
      setState((prev) => ({
        index: wrapped,
        direction: dir ?? (wrapped >= prev.index ? 1 : -1),
      }));
    },
    [count]
  );

  useEffect(() => {
    if (count <= 1 || paused) return;
    const id = window.setInterval(() => {
      setState((prev) => ({
        index: (prev.index + 1) % count,
        direction: 1,
      }));
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [count, paused, safeIndex]);

  if (!featuredGames.length) return null;

  const showcaseGames = featuredGames.slice(0, count);
  const activeGame = showcaseGames[safeIndex] || featuredGames[0];
  const coverSrc = getGameCover(activeGame);

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="mb-10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
    >
      {/* Primary Bento Spotlight Stage */}
      <div
        onClick={() => onPlay(activeGame)}
        className={`frost-sheen relative aspect-[16/9] sm:aspect-[21/9] lg:aspect-auto lg:h-[388px] w-full overflow-hidden rounded-[28px] bg-zinc-900 border border-black/[0.08] dark:border-white/[0.12] shadow-[0_24px_60px_-22px_rgba(15,23,42,0.28)] dark:shadow-[0_28px_72px_-20px_rgba(0,0,0,0.72)] cursor-pointer group ${
          count > 1 ? 'lg:col-span-8' : 'lg:col-span-12'
        }`}
      >
        <BorderBeam size={190} duration={10} borderWidth={1.5} />

        <AnimatePresence mode="wait" initial={false} custom={state.direction}>
          {coverSrc && (
            <motion.img
              key={activeGame.id}
              custom={state.direction}
              variants={heroSlideImageVariants}
              initial="enter"
              animate="center"
              exit="exit"
              src={coverSrc}
              alt={activeGame.name}
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              onError={(e) => {
                const target = e.currentTarget;
                if (activeGame.fallbackCover && target.src !== activeGame.fallbackCover) {
                  target.src = activeGame.fallbackCover;
                } else if (activeGame.localCover && target.src !== activeGame.localCover) {
                  target.src = activeGame.localCover;
                }
              }}
              className="frost-ken-burns absolute inset-0 w-full h-full object-cover"
            />
          )}
        </AnimatePresence>

        {/* Cinematic scrims */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/32 to-black/10 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/72 via-black/22 to-transparent pointer-events-none" />

        {/* Subtle frosted spotlight kicker top-left */}
        <div className="absolute top-5 left-5 sm:top-6 sm:left-6 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/42 border border-white/18 backdrop-blur-md px-3 py-1 text-[11.5px] font-medium text-white/90 pointer-events-none">
          <Sparkles className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
          <span>Spotlight</span>
        </div>

        {/* Frosted prev/next arrows on hover */}
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous featured game"
              onClick={(e) => {
                e.stopPropagation();
                goTo(safeIndex - 1, -1);
              }}
              className="press hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/42 hover:bg-black/70 border border-white/18 backdrop-blur-md text-white/85 hover:text-white items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next featured game"
              onClick={(e) => {
                e.stopPropagation();
                goTo(safeIndex + 1, 1);
              }}
              className="press hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/42 hover:bg-black/70 border border-white/18 backdrop-blur-md text-white/85 hover:text-white items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        <div className="relative z-10 h-full flex flex-col justify-end p-5 sm:p-7 lg:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <AnimatePresence mode="wait" initial={false} custom={state.direction}>
              <motion.div
                key={activeGame.id}
                custom={state.direction}
                variants={heroSlideTextVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="space-y-1.5 max-w-lg"
              >
                <p className="text-xs font-medium text-white/75 tracking-wide">
                  {activeGame.category || 'Featured'}
                  {activeGame.author ? ` · ${activeGame.author}` : ''}
                </p>
                <h2 className="text-2xl sm:text-4xl font-semibold text-white tracking-tight leading-[1.06] [text-wrap:balance]">
                  {activeGame.name}
                </h2>
              </motion.div>
            </AnimatePresence>

            <div
              className="flex items-center gap-3.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Mobile/tablet progress dots */}
              {count > 1 && (
                <LayoutGroup id="hero-spotlight-dots">
                  <div className="flex lg:hidden items-center gap-1.5">
                    {showcaseGames.map((game, idx) => {
                      const isSelected = safeIndex === idx;
                      return (
                        <button
                          key={game.id}
                          type="button"
                          onClick={() => goTo(idx)}
                          aria-label={`Show ${game.name}`}
                          className="relative h-5 flex items-center justify-center cursor-pointer px-0.5"
                        >
                          <span
                            className={`relative block h-1.5 rounded-full overflow-hidden transition-[width,background-color] duration-250 ${
                              isSelected ? 'w-7 bg-white/30' : 'w-1.5 bg-white/40 hover:bg-white/65'
                            }`}
                          >
                            {isSelected && (
                              <motion.span
                                key={`mob-progress-${safeIndex}-${paused}`}
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: paused ? 0.35 : 1 }}
                                transition={{ duration: paused ? 0.3 : ROTATE_MS / 1000, ease: 'linear' }}
                                className="absolute inset-0 origin-left bg-white rounded-full"
                              />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>
              )}

              <ShimmerButton
                type="button"
                onClick={() => onPlay(activeGame)}
                className="px-6 h-11 bg-white hover:bg-white/95 text-zinc-950 shadow-[0_12px_30px_-8px_rgba(0,0,0,0.55)] font-semibold"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play now</span>
              </ShimmerButton>
            </div>
          </div>
        </div>
      </div>

      {/* Right Bento Preview Stack (Desktop) */}
      {count > 1 && (
        <div className="hidden lg:flex lg:col-span-4 flex-col gap-2.5 h-[388px]">
          <div className="flex items-center justify-between px-1.5 pb-0.5">
            <span className="text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">
              Up next
            </span>
            <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
              {safeIndex + 1} / {count}
            </span>
          </div>

          <div className="flex-1 flex flex-col gap-2.5 min-h-0">
            {showcaseGames.map((game, idx) => {
              const isSelected = safeIndex === idx;
              const thumb = getGameCover(game);
              return (
                <MagicCard
                  key={game.id}
                  gradientColor="var(--brand-blue)"
                  gradientOpacity={isSelected ? 0.14 : 0.09}
                  className={`relative flex-1 min-h-0 rounded-2xl transition-[border-color,background-color] duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-white/92 dark:bg-white/[0.1] border-zinc-900/18 dark:border-white/24 shadow-sm'
                      : 'bg-white/68 dark:bg-white/[0.038] hover:bg-white/88 dark:hover:bg-white/[0.07] border-black/[0.06] dark:border-white/[0.08]'
                  }`}
                  onClick={() => goTo(idx)}
                >
                  <div className="h-full w-full flex items-center gap-3 p-2.5 pr-3">
                    <div className="relative h-full aspect-[4/3] shrink-0 overflow-hidden rounded-xl bg-zinc-900 border border-black/[0.06] dark:border-white/[0.08]">
                      {thumb && (
                        <img
                          src={thumb}
                          alt={game.name}
                          referrerPolicy="no-referrer"
                          loading="eager"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (game.fallbackCover && target.src !== game.fallbackCover) {
                              target.src = game.fallbackCover;
                            } else if (game.localCover && target.src !== game.localCover) {
                              target.src = game.localCover;
                            }
                          }}
                          className={`w-full h-full object-cover transition-transform duration-500 ${
                            isSelected ? 'scale-105' : 'group-hover/card:scale-105'
                          }`}
                        />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 py-0.5">
                      <p
                        className={`text-[13.5px] font-semibold tracking-tight truncate transition-colors ${
                          isSelected
                            ? 'text-zinc-950 dark:text-white'
                            : 'text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        {game.name}
                      </p>
                      <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {game.category || 'Featured'}
                      </p>

                      {isSelected && (
                        <div className="mt-2 h-[3px] w-full rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
                          <motion.div
                            key={`deck-progress-${safeIndex}-${paused}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: paused ? 0.35 : 1 }}
                            transition={{
                              duration: paused ? 0.3 : ROTATE_MS / 1000,
                              ease: 'linear',
                            }}
                            className="h-full origin-left rounded-full bg-[var(--brand-blue)]"
                          />
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlay(game);
                      }}
                      aria-label={`Play ${game.name}`}
                      className={`press shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-[background-color,color,transform] duration-200 cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--brand-blue)] text-white shadow-[0_6px_16px_-4px_var(--brand-blue-glow)]'
                          : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300 hover:bg-[var(--brand-blue)] hover:text-white'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
                    </button>
                  </div>
                  {isSelected && (
                    <motion.span
                      layoutId="hero-deck-active-outline"
                      transition={snappySpring}
                      className="sr-only"
                    />
                  )}
                </MagicCard>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
});
