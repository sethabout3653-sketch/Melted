import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Monitor, Smartphone, X } from 'lucide-react';
import { snappySpring } from '../utils/animations';

interface MobileModePromptProps {
  open: boolean;
  onSwitchToMobile: () => void;
  onStayDesktop: () => void;
}

export const MobileModePrompt: React.FC<MobileModePromptProps> = ({
  open,
  onSwitchToMobile,
  onStayDesktop,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="mobile-mode-prompt"
          initial={{ opacity: 0, y: 36, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 28, scale: 0.96 }}
          transition={snappySpring}
          role="dialog"
          aria-live="polite"
          aria-label="Mobile mode available"
          className="fixed inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-[max(1rem,env(safe-area-inset-bottom))] sm:w-[400px] z-[99990] rounded-2xl border border-zinc-200/90 dark:border-white/[0.12] bg-white/95 dark:bg-[#14151c]/95 backdrop-blur-2xl shadow-[0_24px_60px_-16px_rgba(0,0,0,0.45)] p-4 text-zinc-900 dark:text-white select-none"
        >
          <button
            type="button"
            onClick={onStayDesktop}
            aria-label="Dismiss"
            className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center rounded-full text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3.5 pr-7">
            <div className="w-11 h-11 rounded-2xl bg-[var(--brand-blue)]/12 text-[var(--brand-blue)] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h3 className="text-[15px] font-semibold leading-snug">
                Switch to mobile mode?
              </h3>
              <p className="text-[12.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                Looks like you&rsquo;re on a phone or touch device. Switch to a cleaner full-screen layout with a bottom tab dock.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 mt-4">
            <button
              type="button"
              onClick={onStayDesktop}
              className="flex-1 h-10 px-3.5 rounded-xl bg-zinc-100 dark:bg-white/[0.08] hover:bg-zinc-200/80 dark:hover:bg-white/[0.13] text-zinc-700 dark:text-zinc-200 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-[0.98]"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Keep desktop</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToMobile}
              className="flex-1 h-10 px-3.5 rounded-xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer active:scale-[0.98]"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile mode</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
