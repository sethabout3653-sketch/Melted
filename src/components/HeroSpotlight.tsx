import React, { useState } from 'react';
import { Play } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GameItem } from '../types/game';
import { smoothEase } from '../utils/animations';

interface HeroSpotlightProps {
  featuredGames: GameItem[];
  onPlay: (game: GameItem) => void;
}

export const HeroSpotlight: React.FC<HeroSpotlightProps> = React.memo(({
  featuredGames,
  onPlay,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (!featuredGames.length) return null;

  const activeGame = featuredGames[selectedIndex] || featuredGames[0];

  return (
    <section className="relative mb-12 overflow-hidden rounded-3xl bg-white dark:bg-[#14171f] border border-slate-200/80 dark:border-white/[0.08] p-6 sm:p-8 lg:p-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left Column: Content */}
        <div className="lg:col-span-6 space-y-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeGame.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: smoothEase }}
              className="space-y-3"
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Editor's pick{activeGame.category ? ` · ${activeGame.category}` : ''}
              </p>

              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold text-slate-900 dark:text-white tracking-tight leading-[1.1] [text-wrap:balance]">
                {activeGame.name}
              </h2>

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-lg leading-relaxed">
                Jump right in — loads fast in your browser with full keyboard and controller support.
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => onPlay(activeGame)}
              className="press inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play now</span>
            </button>

            {featuredGames.length > 1 && (
              <div className="flex items-center gap-2">
                {featuredGames.slice(0, 5).map((game, idx) => {
                  const isSelected = selectedIndex === idx;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      aria-label={`Show ${game.name}`}
                      className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? 'w-7 bg-[var(--brand-blue)]'
                          : 'w-2 bg-slate-300 dark:bg-white/20 hover:bg-slate-400 dark:hover:bg-white/35'
                      }`}
                      title={game.name}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Artwork */}
        <div className="lg:col-span-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeGame.id}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.24, ease: smoothEase }}
              className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-slate-100 dark:bg-[#0d1017] border border-slate-200/70 dark:border-white/[0.08] group cursor-pointer"
              onClick={() => onPlay(activeGame)}
            >
              <img
                src={activeGame.resolvedCover || activeGame.fallbackCover || activeGame.localCover || undefined}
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
                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end p-6">
                <div className="text-white">
                  <div className="text-lg font-semibold leading-tight">{activeGame.name}</div>
                  <div className="text-xs text-white/80 mt-0.5">Click to play</div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
});
