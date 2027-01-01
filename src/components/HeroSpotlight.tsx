import React, { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { GameItem } from '../types/game';
import { ShimmerButton } from './magicui/shimmer-button';
import { BorderBeam } from './magicui/border-beam';
import { BackgroundBeams, BackgroundBoxes, CardContainer, ContainerTextFlip, GlowingEffect } from './aceternity';

interface HeroSpotlightProps {
  featuredGames: GameItem[];
  onPlay: (game: GameItem) => void;
}

const ROTATE_MS = 8500;

const getGameCover = (game: GameItem) =>
  game.resolvedCover || game.fallbackCover || game.localCover || game.cover || undefined;

function getSpotlightLabels(): string[] {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return ['Morning pick', 'Worth a spin', 'Top pick'];
  if (hour >= 12 && hour < 17) return ['Afternoon spotlight', 'Fresh find', 'Fan favorite'];
  if (hour >= 17 && hour < 22) return ['Picked for tonight', 'Top pick', 'Crowd favorite'];
  return ['Late-night pick', 'Chill pick', 'Hidden gem'];
}

/**
 * Single-banner Hero Spotlight with smooth 60 FPS compositor animations:
 * - Crossfade + gentle scale-settle on slide changes
 * - Staggered headline/meta rise (transform + opacity only)
 * - Live slide progress bar inside the active selector button (scaleX transform)
 * - Delicate top-edge BorderBeam accent + hover ShimmerButton CTA
 */
export const HeroSpotlight: React.FC<HeroSpotlightProps> = React.memo(({
  featuredGames,
  onPlay,
}) => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = Math.min(featuredGames.length, 5);
  const safeIndex = count > 0 ? index % count : 0;

  const goTo = useCallback(
    (nextIdx: number) => {
      if (count <= 1) return;
      setIndex((nextIdx + count) % count);
    },
    [count]
  );

  useEffect(() => {
    if (count <= 1 || paused) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [count, paused]);

  if (!featuredGames.length) return null;

  const showcaseGames = featuredGames.slice(0, count);
  const activeGame = showcaseGames[safeIndex] || featuredGames[0];
  const coverSrc = getGameCover(activeGame);

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative mb-7 space-y-2.5"
    >
      <BackgroundBoxes rows={6} cols={10} className="rounded-2xl -inset-x-2 -inset-y-2 opacity-50" />
      <CardContainer maxTilt={2.5}>
      <div
        onClick={() => onPlay(activeGame)}
        className="relative h-[220px] sm:h-[270px] lg:h-[296px] w-full overflow-hidden rounded-xl border border-[var(--border)] bg-zinc-950 cursor-pointer group transition-colors duration-200 hover:border-[var(--brand-blue)]/40"
      >
        <GlowingEffect spread={46} proximity={80} borderWidth={1.5} />
        <BorderBeam size={160} duration={7} borderWidth={1.5} />

        {/* Crossfade + gentle scale-settle artwork */}
        <AnimatePresence mode="sync" initial={false}>
          {coverSrc && (
            <motion.img
              key={activeGame.id}
              src={coverSrc}
              alt={activeGame.name}
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              fetchPriority="high"
              initial={{ opacity: 0, scale: 1.045 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{
                opacity: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
                scale: { duration: 0.7, ease: [0.22, 1, 0.36, 1] },
              }}
              onError={(e) => {
                const target = e.currentTarget;
                if (activeGame.fallbackCover && target.src !== activeGame.fallbackCover) {
                  target.src = activeGame.fallbackCover;
                } else if (activeGame.localCover && target.src !== activeGame.localCover) {
                  target.src = activeGame.localCover;
                }
              }}
              className="absolute inset-0 w-full h-full object-cover object-center will-change-transform group-hover:scale-[1.02] transition-transform duration-500 ease-out"
            />
          )}
        </AnimatePresence>

        {/* Subtle Aceternity ambient beams + measured contrast scrims */}
        <BackgroundBeams className="z-[1] opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/35 to-transparent pointer-events-none z-[1]" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent pointer-events-none z-[1]" />

        {/* Content with smooth staggered entrance */}
        <div className="relative z-10 h-full flex flex-col justify-end p-5 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`copy-${activeGame.id}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-1.5 max-w-xl will-change-transform"
              >
                <p className="text-xs font-medium text-white/85 flex items-center flex-wrap gap-1.5">
                  <ContainerTextFlip
                    words={getSpotlightLabels()}
                    interval={3200}
                    className="bg-white/12 border-white/20 text-white text-[11px] px-2 py-0.5 rounded-md"
                  />
                  {activeGame.category ? `· ${activeGame.category}` : ''}
                  {activeGame.author ? `· ${activeGame.author}` : ''}
                </p>
                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-semibold text-white tracking-tight leading-[1.1] [text-wrap:balance] line-clamp-2">
                  {activeGame.name}
                </h2>
              </motion.div>
            </AnimatePresence>

            <div
              className="flex items-center gap-2 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {count > 1 && (
                <div className="hidden sm:flex items-center gap-1 mr-1">
                  <button
                    type="button"
                    aria-label="Previous featured game"
                    onClick={() => goTo(safeIndex - 1)}
                    className="w-9 h-9 rounded-lg bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center transition-[background-color,transform] duration-150 active:scale-95 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next featured game"
                    onClick={() => goTo(safeIndex + 1)}
                    className="w-9 h-9 rounded-lg bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center transition-[background-color,transform] duration-150 active:scale-95 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <ShimmerButton
                type="button"
                shimmerColor="rgba(10, 132, 255, 0.25)"
                onClick={() => onPlay(activeGame)}
                className="bg-white hover:bg-white/95 text-zinc-950 h-9 px-4 rounded-lg font-medium shadow-sm"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Jump in</span>
              </ShimmerButton>
            </div>
          </div>
        </div>
      </div>
      </CardContainer>

      {/* Slim interactive slide selector strip with live scaleX progress bar */}
      {count > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {showcaseGames.map((game, idx) => {
            const isSelected = safeIndex === idx;
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => goTo(idx)}
                className={`relative overflow-hidden h-8 px-3 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer ${
                  isSelected
                    ? 'border-[var(--brand-blue)]/50 bg-[var(--accent)] text-[var(--foreground)]'
                    : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)]/60'
                }`}
              >
                <span className="relative z-10">{game.name}</span>
                {isSelected && !paused && (
                  <motion.span
                    key={`progress-${activeGame.id}-${paused}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: ROTATE_MS / 1000, ease: 'linear' }}
                    style={{ transformOrigin: 'left center' }}
                    aria-hidden="true"
                    className="absolute bottom-0 inset-x-0 h-[2px] bg-[var(--brand-blue)] will-change-transform"
                  />
                )}
                {isSelected && paused && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 inset-x-0 h-[2px] bg-[var(--brand-blue)]/65"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
});
