import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Gamepad2, Film, Music, Tv, MessageSquare, MessageCircle, Check, Sliders } from 'lucide-react';
import type { AppTab } from './AppSidebar';
import { modalBackdropVariants, modalPanelVariants, popSpring } from '../utils/animations';
import { Switch } from './ui/switch';
import { Separator } from './ui/separator';
import { Button } from './ui/button';
import { BorderBeam } from './magicui/border-beam';

interface StartupTabConfigModalProps {
  isOpen: boolean;
  onComplete: (defaultTab: AppTab, disabledTabs: AppTab[]) => void;
  initialDefaultTab?: AppTab;
  initialDisabledTabs?: AppTab[];
}

const ALL_TABS: { id: AppTab; label: string; icon: any; description: string }[] = [
  { id: 'games', label: 'Games', icon: Gamepad2, description: 'Playable web and arcade games' },
  { id: 'movies', label: 'Movies', icon: Film, description: 'Movies and TV series' },
  { id: 'music', label: 'Music', icon: Music, description: 'Songs, albums, and lyrics' },
  { id: 'tv', label: 'Live TV', icon: Tv, description: 'Live channels and guide' },
  { id: 'chat', label: 'Community', icon: MessageSquare, description: 'Chat rooms and voice channels' },
  { id: 'assistant', label: 'Assistant', icon: MessageCircle, description: 'Your personal AI chat and helper' },
];

export const StartupTabConfigModal: React.FC<StartupTabConfigModalProps> = ({
  isOpen,
  onComplete,
  initialDefaultTab = 'games',
  initialDisabledTabs = [],
}) => {
  const [defaultTab, setDefaultTab] = useState<AppTab>(initialDefaultTab);
  const [disabledTabs, setDisabledTabs] = useState<AppTab[]>(initialDisabledTabs);

  const toggleTabFilter = (tabId: AppTab) => {
    setDisabledTabs((prev) => {
      const isCurrentlyDisabled = prev.includes(tabId);
      if (isCurrentlyDisabled) {
        return prev.filter((t) => t !== tabId);
      } else {
        if (prev.length >= ALL_TABS.length - 1) return prev;
        return [...prev, tabId];
      }
    });
  };

  const handleLaunch = () => {
    let finalDefault = defaultTab;
    let finalDisabled = disabledTabs;
    if (finalDisabled.includes(finalDefault)) {
      finalDisabled = finalDisabled.filter((t) => t !== finalDefault);
    }
    onComplete(finalDefault, finalDisabled);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="startup-modal-backdrop"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm select-none"
        >
          <motion.div
            key="startup-modal-panel"
            variants={modalPanelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="frost-modal relative w-full max-w-lg rounded-3xl p-6 text-[var(--foreground)] overflow-hidden flex flex-col max-h-[90vh]"
          >
            <BorderBeam size={130} duration={12} borderWidth={1.2} />

            <div className="flex items-center gap-3 pb-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent)] border border-[var(--brand-blue)]/25 flex items-center justify-center text-[var(--brand-blue)] shrink-0">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">Preferences</h2>
                <p className="text-xs text-[var(--muted-foreground)]">Choose your default tab and visible sections.</p>
              </div>
            </div>

            <Separator className="mb-5" />

            <div className="flex-1 overflow-y-auto space-y-6 pr-1 custom-scrollbar">
              {/* Default Startup Tab Section */}
              <div>
                <label className="block text-sm font-semibold text-[var(--foreground)] mb-2.5">
                  Start on
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_TABS.map(({ id, label, icon: Icon }) => {
                    const isSelected = defaultTab === id;
                    const isDisabled = disabledTabs.includes(id);
                    return (
                      <button
                        key={`default-${id}`}
                        type="button"
                        onClick={() => {
                          setDefaultTab(id);
                          if (isDisabled) {
                            setDisabledTabs((prev) => prev.filter((t) => t !== id));
                          }
                        }}
                        className={`press flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--accent)] border-[var(--brand-blue)]/55 text-[var(--foreground)] font-semibold'
                            : 'frost-control text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[var(--brand-blue)]' : 'text-zinc-400'}`} />
                        <span className="text-[13px] font-medium truncate">{label}</span>
                        {isSelected && (
                          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={popSpring} className="ml-auto shrink-0">
                            <Check className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                          </motion.span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visible Sections */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <label className="block text-sm font-semibold text-[var(--foreground)]">
                    Visible tabs
                  </label>
                  <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
                    {ALL_TABS.length - disabledTabs.length} of {ALL_TABS.length} shown
                  </span>
                </div>
                <div className="space-y-1.5">
                  {ALL_TABS.map(({ id, label, icon: Icon, description }) => {
                    const isEnabled = !disabledTabs.includes(id);
                    const isDefault = defaultTab === id;
                    return (
                      <div
                        key={`filter-${id}`}
                        onClick={() => !isDefault && toggleTabFilter(id)}
                        className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${
                          isDefault
                            ? 'bg-black/[0.03] dark:bg-white/[0.04] border-[var(--border)] cursor-default'
                            : isEnabled
                              ? 'border-[var(--border)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer'
                              : 'border-[var(--border)] opacity-55 hover:opacity-80 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-black/[0.05] dark:bg-white/[0.06] text-[var(--foreground)] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--foreground)] flex items-center gap-2">
                              <span>{label}</span>
                              {isDefault && (
                                <span className="text-[11px] font-medium text-[var(--brand-blue)]">
                                  · Default
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[var(--muted-foreground)] truncate">{description}</div>
                          </div>
                        </div>
                        <div className="shrink-0 ml-3" onClick={(e) => e.stopPropagation()}>
                          <Switch
                            checked={isEnabled}
                            disabled={isDefault}
                            onCheckedChange={() => toggleTabFilter(id)}
                            aria-label={`Toggle ${label} tab`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <Separator className="mt-6 mb-4" />
            <div className="flex items-center justify-end">
              <Button type="button" onClick={handleLaunch} className="px-5">
                Save preferences
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
