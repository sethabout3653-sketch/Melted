import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, X, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { modalBackdropVariants, modalPanelVariants } from '../utils/animations';
import { Button } from './ui/button';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button
        type="button"
        size="sm"
        onClick={install}
        className="h-9 rounded-lg px-3 text-xs whitespace-nowrap"
        title="Install Frosted on your device"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Install app</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowIOSGuide(true)}
          className="h-9 rounded-lg px-3 text-xs whitespace-nowrap"
          title="Install on iPhone or iPad"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Install</span>
        </Button>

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
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            >
              <motion.div
                variants={modalPanelVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                role="dialog"
                aria-modal="true"
                aria-label="Install on iPhone or iPad"
                className="relative w-full max-w-sm rounded-xl border border-[var(--border)] bg-[var(--background)] shadow-2xl p-6 text-left text-[var(--foreground)] overflow-hidden"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-semibold text-[var(--foreground)]">
                    Add to Home Screen
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label="Close guide"
                    className="p-1.5 text-[var(--muted-foreground)] hover:text-[var(--foreground)] rounded-lg hover:bg-[var(--secondary)] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <ol className="space-y-3 text-sm text-[var(--muted-foreground)] leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="text-xs font-semibold tabular-nums mt-0.5 w-4 shrink-0">1.</span>
                    <span>
                      Tap <strong className="text-[var(--foreground)] inline-flex items-center gap-1"><Share className="w-3.5 h-3.5" /> Share</strong> in Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-xs font-semibold tabular-nums mt-0.5 w-4 shrink-0">2.</span>
                    <span>
                      Scroll down and pick <strong className="text-[var(--foreground)]">Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-xs font-semibold tabular-nums mt-0.5 w-4 shrink-0">3.</span>
                    <span>Open Frosted right from your home screen anytime.</span>
                  </li>
                </ol>
                <Button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="mt-6 w-full rounded-lg h-9 text-xs"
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
