import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Gamepad2, Film, Music, Tv, MessageSquare, Check, Power, Sliders } from 'lucide-react';
import type { AppTab } from './AppSidebar';

interface StartupTabConfigModalProps {
  isOpen: boolean;
  onComplete: (defaultTab: AppTab, disabledTabs: AppTab[]) => void;
  initialDefaultTab?: AppTab;
  initialDisabledTabs?: AppTab[];
}

const ALL_TABS: { id: AppTab; label: string; icon: any; description: string }[] = [
  { id: 'games', label: 'Games', icon: Gamepad2, description: 'Retro & web arcade game catalogue' },
  { id: 'movies', label: 'Movies', icon: Film, description: 'Stream films & video media' },
  { id: 'music', label: 'Music', icon: Music, description: 'Audio player & tracks' },
  { id: 'tv', label: 'Live TV', icon: Tv, description: 'Live broadcast channels & EPG' },
  { id: 'chat', label: 'Community', icon: MessageSquare, description: 'Global chat & user channels' },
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
        // Prevent disabling all tabs (keep at least defaultTab or games)
        if (prev.length >= ALL_TABS.length - 1) return prev;
        return [...prev, tabId];
      }
    });
  };

  const handleLaunch = () => {
    // If defaultTab was disabled, re-enable it automatically
    let finalDefault = defaultTab;
    let finalDisabled = disabledTabs;
    if (finalDisabled.includes(finalDefault)) {
      finalDisabled = finalDisabled.filter((t) => t !== finalDefault);
    }
    onComplete(finalDefault, finalDisabled);
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md select-none">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: 'spring', stiffness: 350, damping: 30 }}
        className="w-full max-w-xl rounded-2xl bg-[#0f1117] border border-slate-800 p-6 shadow-2xl text-white overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center gap-3 mb-5 pb-4 border-b border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-[var(--brand-blue)]/20 border border-[var(--brand-blue)]/40 flex items-center justify-center text-[var(--brand-blue)]">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white tracking-wide">Startup & Tab Preferences</h2>
            <p className="text-xs text-slate-400">Choose your default startup tab and filter out tabs you won't use.</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-6 pr-1 custom-scrollbar">
          {/* Default Startup Tab Section */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Default Startup Tab (Opens First)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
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
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--brand-blue)]/15 border-[var(--brand-blue)] text-white shadow-sm'
                        : 'bg-white/[0.03] border-slate-800/80 hover:border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[var(--brand-blue)]' : 'text-slate-400'}`} />
                    <span className="text-xs font-semibold truncate">{label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 ml-auto text-[var(--brand-blue)]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter / Disable Tabs Section */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Filter Tabs (Uncheck to Hide / Disable)
              </label>
              <span className="text-[11px] text-slate-500">
                {ALL_TABS.length - disabledTabs.length} of {ALL_TABS.length} enabled
              </span>
            </div>
            <div className="space-y-2">
              {ALL_TABS.map(({ id, label, icon: Icon, description }) => {
                const isEnabled = !disabledTabs.includes(id);
                const isDefault = defaultTab === id;
                return (
                  <div
                    key={`filter-${id}`}
                    onClick={() => !isDefault && toggleTabFilter(id)}
                    className={`flex items-center justify-between p-3 rounded-xl border transition ${
                      isDefault
                        ? 'bg-white/[0.04] border-slate-700 cursor-not-allowed opacity-90'
                        : isEnabled
                        ? 'bg-white/[0.02] border-slate-800 hover:border-slate-700 cursor-pointer'
                        : 'bg-rose-950/20 border-rose-950/40 opacity-60 hover:opacity-85 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isEnabled ? 'bg-white/10 text-white' : 'bg-rose-500/10 text-rose-400'}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white flex items-center gap-2">
                          {label}
                          {isDefault && (
                            <span className="text-[10px] bg-[var(--brand-blue)]/20 text-[var(--brand-blue)] border border-[var(--brand-blue)]/30 px-1.5 py-0.5 rounded font-semibold">
                              Startup Default
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 truncate">{description}</div>
                      </div>
                    </div>
                    <div className="shrink-0 ml-3">
                      <div className={`w-5 h-5 rounded flex items-center justify-center transition border ${
                        isEnabled
                          ? 'bg-[var(--brand-blue)] border-[var(--brand-blue)] text-slate-950'
                          : 'bg-transparent border-slate-700 text-transparent'
                      }`}>
                        {isEnabled && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Note: The startup default tab cannot be filtered out. You can change these preferences anytime from settings.
            </p>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-end">
          <button
            type="button"
            onClick={handleLaunch}
            className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-slate-950 font-bold text-sm shadow-lg transition active:scale-[0.98] cursor-pointer"
          >
            <Power className="w-4 h-4" />
            <span>Launch App</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
