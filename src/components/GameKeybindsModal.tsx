import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { GameControlMapping } from '../services/gameControlsService';
import { X, Keyboard, Info } from 'lucide-react';
import { modalBackdropVariants, modalPanelVariants } from '../utils/animations';
import { BorderBeam } from './magicui/border-beam';
import { Button } from './ui/button';

interface GameKeybindsModalProps {
  controls: GameControlMapping;
  gameName: string;
  onClose: () => void;
}

export const GameKeybindsModal: React.FC<GameKeybindsModalProps> = ({
  controls,
  gameName,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70"
    >
      <motion.div
        variants={modalPanelVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        role="dialog"
        aria-modal="true"
        aria-label={`${gameName} controls`}
        className="frost-modal relative w-full max-w-lg rounded-3xl overflow-hidden"
      >
        <BorderBeam size={150} duration={12} borderWidth={1.1} />
        <div className="flex items-center justify-between px-5 py-4 border-b border-black/[0.07] dark:border-white/[0.07]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
              <Keyboard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-900 dark:text-white text-base leading-tight">
                Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {gameName} · {controls.category}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close controls"
            className="press w-8 h-8 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.07] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] flex items-start gap-2.5">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {controls.keybinds.description}
            </p>
          </div>

          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {Object.entries(controls.keybinds)
              .filter(([key]) => key !== 'description')
              .map(([key, val], idx) => (
                <div
                  key={key}
                  style={{ animationDelay: `${Math.min(idx * 24, 140)}ms` }}
                  className="frost-float-in flex items-center justify-between py-2.5 px-1"
                >
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 capitalize">
                    {key}
                  </span>
                  <kbd className="text-xs font-medium text-slate-900 dark:text-white bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-1 rounded-lg font-mono">
                    {val}
                  </kbd>
                </div>
              ))}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Touch controls show up automatically on phones and tablets.
          </p>
        </div>

        <div className="px-5 py-3.5 border-t border-black/[0.07] dark:border-white/[0.07] flex justify-end">
          <Button type="button" onClick={onClose} className="rounded-xl px-4 h-9 text-xs">
            Back to game
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
};
