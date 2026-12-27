import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { GameControlMapping } from '../services/gameControlsService';
import { X, Keyboard, Info } from 'lucide-react';
import { modalBackdropVariants, modalPanelVariants } from '../utils/animations';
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
        className="relative w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--background)] shadow-2xl overflow-hidden text-[var(--foreground)]"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--secondary)] text-[var(--foreground)] flex items-center justify-center shrink-0">
              <Keyboard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-[var(--foreground)] text-base leading-tight">
                Controls
              </h3>
              <p className="text-xs text-[var(--muted-foreground)] truncate mt-0.5">
                {gameName} · {controls.category}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close controls"
            className="w-8 h-8 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-xl bg-[var(--secondary)]/60 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[var(--muted-foreground)] shrink-0 mt-0.5" />
            <p className="text-xs text-[var(--foreground)]/85 leading-relaxed">
              {controls.keybinds.description}
            </p>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {Object.entries(controls.keybinds)
              .filter(([key]) => key !== 'description')
              .map(([key, val], idx) => (
                <div
                  key={key}
                  style={{ animationDelay: `${Math.min(idx * 24, 140)}ms` }}
                  className="frost-float-in flex items-center justify-between py-2.5 px-1"
                >
                  <span className="text-xs font-medium text-[var(--muted-foreground)] capitalize">
                    {key}
                  </span>
                  <kbd className="text-xs font-medium text-[var(--foreground)] border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-1 rounded-md font-mono shadow-xs">
                    {val}
                  </kbd>
                </div>
              ))}
          </div>

          <p className="text-xs text-[var(--muted-foreground)]">
            Touch controls show up automatically on phones and tablets.
          </p>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--secondary)]/30 flex justify-end">
          <Button type="button" onClick={onClose} className="rounded-lg px-4 h-9 text-xs">
            Back to game
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
};
