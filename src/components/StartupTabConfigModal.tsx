import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Gamepad2, Film, Music, Tv, MessageSquare, MessageCircle, Check, Sliders } from 'lucide-react';
import type { AppTab } from './AppSidebar';
import { modalBackdropVariants, modalPanelVariants, popSpring } from '../utils/animations';
import { Switch } from './ui/switch';
import { Separator } from './ui/separator';
import { GooeyTabs } from './animata';
import { BorderBeam } from './magicui/border-beam';
import { GlowingEffect, HoverBorderGradient, SpotlightCard } from './aceternity';

interface StartupTabConfigModalProps {
  isOpen: boolean;
  onComplete: (defaultTab: AppTab, disabledTabs: AppTab[]) => void;
  initialDefaultTab?: AppTab;
  initialDisabledTabs?: AppTab[];
}

const ALL_TABS: { id: AppTab; label: string; icon: any; description: string }[] = [
  { id: 'games', label: 'Games', icon: Gamepad2, description: 'Playable web and arcade games' },
  { id: 'movies', label: 'Movies & TV', icon: Film, description: 'Movies, TV series, and Live TV' },
  { id: 'music', label: 'Music', icon: Music, description: 'Songs, albums, and lyrics' },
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
          className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/75 select-none"
        >
          <motion.div
            key="startup-modal-panel"
            variants={modalPanelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--background)] shadow-2xl p-6 text-[var(--foreground)] overflow-hidden flex flex-col max-h-[90vh]"
          >
            <GlowingEffect spread={48} proximity={72} borderWidth={1.5} />
            <BorderBeam size={140} duration={8} borderWidth={1.25} />
            <div className="flex items-center gap-3 pb-4">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent)] border border-[var(--brand-blue)]/25 flex items-center justify-center text-[var(--brand-blue)] shrink-0">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">Make Frosted yours</h2>
                <p className="text-xs text-[var(--muted-foreground)]">Pick where you land and keep your sidebar calm and uncluttered.</p>
              </div>
            </div>

            <Separator className="mb-5" />

            <div className="flex-1 overflow-y-auto space-y-6 pr-1 custom-scrollbar">
              {/* Default Startup Tab Section */}
              <div>
                <label className="block text-sm font-semibold text-[var(--foreground)] mb-2.5">
                  Where should we start?
                </label>
                <GooeyTabs
                  activeIndex={ALL_TABS.findIndex((t) => t.id === defaultTab)}
                  onActiveIndexChange={(idx) => {
                    const tab = ALL_TABS[idx];
                    if (tab) {
                      setDefaultTab(tab.id);
                      setDisabledTabs((prev) => prev.filter((t) => t !== tab.id));
                    }
                  }}
                  className="w-full overflow-x-auto pb-1"
                >
                  <GooeyTabs.List aria-label="Default startup tab">
                    {ALL_TABS.map(({ id, label, icon: Icon }, idx) => {
                      const colors = [
                        'bg-blue-600',
                        'bg-purple-600',
                        'bg-pink-600',
                        'bg-sky-600',
                        'bg-emerald-600',
                        'bg-amber-600',
                      ];
                      return (
                        <GooeyTabs.Tab key={`default-${id}`} color={colors[idx % colors.length]}>
                          <GooeyTabs.Icon>
                            <Icon />
                          </GooeyTabs.Icon>
                          <GooeyTabs.Label>{label}</GooeyTabs.Label>
                        </GooeyTabs.Tab>
                      );
                    })}
                  </GooeyTabs.List>
                </GooeyTabs>
              </div>

              {/* Visible Sections */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <label className="block text-sm font-semibold text-[var(--foreground)]">
                    In your sidebar
                  </label>
                  <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
                    {ALL_TABS.length - disabledTabs.length} of {ALL_TABS.length} shown
                  </span>
                </div>
                <SpotlightCard className="rounded-xl border border-[var(--border)] bg-transparent p-0 divide-y divide-[var(--border)] overflow-hidden">
                  {ALL_TABS.map(({ id, label, icon: Icon, description }) => {
                    const isEnabled = !disabledTabs.includes(id);
                    const isDefault = defaultTab === id;
                    return (
                      <motion.div
                        key={`filter-${id}`}
                        onClick={() => !isDefault && toggleTabFilter(id)}
                        className={`flex items-center justify-between px-3.5 py-3 transition-colors ${
                          isDefault
                            ? 'bg-[var(--secondary)]/45 cursor-default'
                            : isEnabled
                              ? 'hover:bg-[var(--secondary)]/55 cursor-pointer'
                              : 'opacity-55 hover:opacity-80 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <motion.div
                            animate={{
                              scale: isEnabled ? 1 : 0.92,
                              opacity: isEnabled ? 1 : 0.6,
                            }}
                            transition={popSpring}
                            className="w-8 h-8 rounded-lg bg-[var(--secondary)] text-[var(--foreground)] flex items-center justify-center shrink-0"
                          >
                            <Icon className="w-4 h-4" />
                          </motion.div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--foreground)] flex items-center gap-2">
                              <span>{label}</span>
                              {isDefault && (
                                <span className="text-[11px] font-medium text-[var(--brand-blue)]">
                                  · Home tab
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
                      </motion.div>
                    );
                  })}
                </SpotlightCard>
              </div>
            </div>

            <Separator className="mt-6 mb-4" />
            <div className="flex items-center justify-end">
              <HoverBorderGradient
                type="button"
                onClick={handleLaunch}
                className="px-5 py-2 text-sm font-medium"
              >
                Looks good
              </HoverBorderGradient>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
