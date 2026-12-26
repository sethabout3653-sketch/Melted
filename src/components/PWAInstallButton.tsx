import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, X, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { modalBackdropVariants, modalPanelVariants } from '../utils/animations';
import { BorderBeam } from './magicui/border-beam';
import { Button } from './ui/button';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="press flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
        title="Install Frosted on your device"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="press flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.1] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          title="Install on iPhone or iPad"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Install</span>
        </button>

        <AnimatePresence>
          {showIOSGuide && (
            <motion.div
              variants={modalBackdropVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={(e) => {
                if (e.target === e.currentTarget) setShowIOSGuide(false);
              }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            >
              <motion.div
                variants={modalPanelVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                role="dialog"
                aria-modal="true"
                aria-label="Install on iPhone or iPad"
                className="frost-modal relative w-full max-w-sm rounded-3xl p-6 text-left overflow-hidden"
              >
                <BorderBeam size={120} duration={12} borderWidth={1.1} />
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Add to Home Screen
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label="Close guide"
                    className="press p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <ol className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="text-xs font-semibold text-slate-400 tabular-nums mt-0.5 w-4 shrink-0">1.</span>
                    <span>
                      Tap <strong className="text-slate-900 dark:text-white inline-flex items-center gap-1"><Share className="w-3.5 h-3.5" /> Share</strong> in Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-xs font-semibold text-slate-400 tabular-nums mt-0.5 w-4 shrink-0">2.</span>
                    <span>
                      Scroll down and pick <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-xs font-semibold text-slate-400 tabular-nums mt-0.5 w-4 shrink-0">3.</span>
                    <span>Open Frosted right from your home screen anytime.</span>
                  </li>
                </ol>
                <Button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="mt-6 w-full rounded-xl h-10 text-xs"
                >
                  Done
                </Button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return null;
};
