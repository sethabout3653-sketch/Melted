import React from 'react';
import { GameControlMapping } from '../services/gameControlsService';
import { X, Keyboard, Command, Info } from 'lucide-react';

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
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-lg bg-white dark:bg-[#13161e] border border-slate-200/80 dark:border-white/10 rounded-2xl shadow-xl overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.07] text-[var(--brand-blue)] flex items-center justify-center">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base font-heading">
                Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {gameName} · {controls.category}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          
          {/* Description */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.07] flex items-start gap-3">
            <Info className="w-4 h-4 text-[var(--brand-blue)] shrink-0 mt-0.5" />
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {controls.keybinds.description}
            </p>
          </div>

          {/* Keybinds Table / List */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Keyboard &amp; mouse
            </h4>
            <div className="grid grid-cols-1 gap-2">
              {Object.entries(controls.keybinds).map(([key, val]) => {
                if (key === 'description') return null;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07]"
                  >
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 capitalize">
                      {key}
                    </span>
                    <span className="text-xs font-semibold text-[var(--brand-blue)] bg-[var(--brand-blue)]/10 px-2.5 py-1 rounded-lg font-mono">
                      {val}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mobile vs PC Info */}
          <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-white/[0.03] p-3 rounded-xl border border-slate-200/70 dark:border-white/[0.07] flex items-center gap-2.5">
            <Command className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              Touch controls show up automatically on phones and tablets.
            </span>
          </div>

        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Back to game
          </button>
        </div>

      </div>
    </div>
  );
};
