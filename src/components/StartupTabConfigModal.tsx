import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Gamepad2, Film, Music, Tv, MessageSquare, Sparkles, Check, Sliders } from 'lucide-react';
import type { AppTab } from './AppSidebar';
import { gentleSpring, smoothEase } from '../utils/animations';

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
  { id: 'assistant', label: 'Assistant', icon: Sparkles, description: 'Your personal local Q&A and tools assistant' },
];

export const StartupTabConfigModal: React.FC<StartupTabConfigModalProps> = ({
  isOpen,
  onComplete,
  initialDefaultTab = 'games',
  initialDisabledTabs = [],
}) => {
  const [defaultTab, setDefaultTab] = useState<AppTab>(initialDefaultTab);
  const [disabledTabs, setDisabledTabs] = useState<AppTab[]>(initialDisabledTabs);

  if (!isOpen) return null;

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
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, ease: smoothEase }}
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md select-none"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={gentleSpring}
        className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#13161e] border border-slate-200/80 dark:border-white/[0.08] p-6 shadow-2xl text-slate-900 dark:text-white overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center gap-3 pb-4 mb-5 border-b border-slate-200/70 dark:border-white/[0.07]">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.07] flex items-center justify-center text-[var(--brand-blue)] shrink-0">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">Preferences</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Pick where Frosted opens and which sections to show.</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-6 pr-1 custom-scrollbar">
          {/* Default Startup Tab Section */}
          <div>
            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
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
                        ? 'bg-slate-900/[0.06] dark:bg-white/[0.1] border-[var(--brand-blue)] text-slate-950 dark:text-white'
                        : 'bg-transparent border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[var(--brand-blue)]' : 'text-slate-400'}`} />
                    <span className="text-[13px] font-medium truncate">{label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 ml-auto text-[var(--brand-blue)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visible Sections */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                Visible tabs
              </label>
              <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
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
                        ? 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/[0.08] cursor-default'
                        : isEnabled
                        ? 'bg-transparent border-slate-200/70 dark:border-white/[0.07] hover:bg-slate-50 dark:hover:bg-white/[0.04] cursor-pointer'
                        : 'bg-transparent border-slate-200/50 dark:border-white/[0.04] opacity-55 hover:opacity-80 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{label}</span>
                          {isDefault && (
                            <span className="text-[11px] font-medium text-[var(--brand-blue)]">
                              · Default
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{description}</div>
                      </div>
                    </div>
                    <div className="shrink-0 ml-3">
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors border ${
                          isEnabled
                            ? 'bg-[var(--brand-blue)] border-[var(--brand-blue)] text-white'
                            : 'bg-transparent border-slate-300 dark:border-white/20 text-transparent'
                        }`}
                      >
                        {isEnabled && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-end">
          <button
            type="button"
            onClick={handleLaunch}
            className="press inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
          >
            <span>Save preferences</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
