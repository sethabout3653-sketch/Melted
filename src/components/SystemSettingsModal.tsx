import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Check,
  Film,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  MessageCircle,
  MessageSquare,
  Moon,
  Music,
  Palette,
  RotateCcw,
  Sliders,
  Sun,
  Tv,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type { AppTab } from './AppSidebar';
import {
  ThemeConfig,
  ACCENT_PRESETS,
  RADIUS_PRESETS,
  BG_SOLID_PRESETS,
  BG_GRADIENT_PRESETS,
  BG_IMAGE_PRESETS,
} from '../hooks/useThemeConfig';
import { FontSettingsSection } from './FontSettingsSection';
import { ColorWheelPicker } from './ColorWheelPicker';
import { Switch } from './ui/switch';
import { Button } from './ui/button';
import { AnimatedTabs } from './aceternity';
import { PlaceholdersAndVanishInput } from './ui/placeholders-and-vanish-input';

export type SettingsSectionId =
  | 'general'
  | 'appearance'
  | 'wallpaper'
  | 'typography'
  | 'cloaking';

interface SystemSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: SettingsSectionId;
  // Theme / Appearance
  config: ThemeConfig;
  onUpdateConfig: (partial: Partial<ThemeConfig>) => void;
  onResetTheme: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  cloak?: any;
  // General / Startup & Visible Dock Tabs
  currentTab: AppTab;
  disabledTabs: AppTab[];
  onSavePreferences: (defaultTab: AppTab, disabledTabs: AppTab[]) => void;
}

const SECTION_ITEMS: {
  id: SettingsSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeClass: string;
  keywords: string;
}[] = [
  {
    id: 'general',
    label: 'General',
    icon: Sliders,
    badgeClass: 'bg-zinc-600 text-white',
    keywords: 'general startup default dock tabs visible apps preferences',
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: Palette,
    badgeClass: 'bg-[var(--brand-blue)] text-white',
    keywords: 'appearance theme light dark accent color radius monochrome corners',
  },
  {
    id: 'wallpaper',
    label: 'Wallpaper',
    icon: ImageIcon,
    badgeClass: 'bg-indigo-500 text-white',
    keywords: 'wallpaper background solid gradient image picture blur dim',
  },
  {
    id: 'typography',
    label: 'Typography',
    icon: Type,
    badgeClass: 'bg-emerald-500 text-white',
    keywords: 'typography font text size style family',
  },
  {
    id: 'cloaking',
    label: 'Tab Cloaking',
    icon: Globe,
    badgeClass: 'bg-amber-500 text-white',
    keywords: 'cloak disguise stealth spoof tab title icon favicon',
  },
];

const APP_TABS_META: {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}[] = [
  { id: 'games', label: 'Games', icon: Gamepad2, description: 'Playable web and arcade games' },
  { id: 'movies', label: 'Movies & Shows', icon: Film, description: 'Movies and TV series' },
  { id: 'music', label: 'Music', icon: Music, description: 'Songs, albums, and lyrics' },
  { id: 'tv', label: 'Live TV', icon: Tv, description: 'Live channels and guide' },
  { id: 'chat', label: 'Community', icon: MessageSquare, description: 'Chat rooms and voice channels' },
  { id: 'assistant', label: 'Assistant', icon: MessageCircle, description: 'Chat helper and tools' },
];

export const SystemSettingsModal: React.FC<SystemSettingsModalProps> = ({
  isOpen,
  onClose,
  initialSection = 'appearance',
  config,
  onUpdateConfig,
  onResetTheme,
  theme,
  onToggleTheme,
  cloak,
  currentTab,
  disabledTabs,
  onSavePreferences,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(initialSection);
  const [searchTerm, setSearchTerm] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customFavicon, setCustomFavicon] = useState('');
  const [showColorWheel, setShowColorWheel] = useState(false);
  const [defaultTab, setDefaultTab] = useState<AppTab>(currentTab);
  const [localDisabled, setLocalDisabled] = useState<AppTab[]>(disabledTabs);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDefaultTab(currentTab);
      setLocalDisabled(disabledTabs);
    }
  }, [isOpen, currentTab, disabledTabs]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const filteredSections = searchTerm.trim()
    ? SECTION_ITEMS.filter((s) =>
        `${s.label} ${s.keywords}`.toLowerCase().includes(searchTerm.trim().toLowerCase())
      )
    : SECTION_ITEMS;

  const toggleTabVisible = (tabId: AppTab) => {
    setLocalDisabled((prev) => {
      const exists = prev.includes(tabId);
      const next = exists
        ? prev.filter((t) => t !== tabId)
        : prev.length >= APP_TABS_META.length - 1
          ? prev
          : [...prev, tabId];
      onSavePreferences(defaultTab, next);
      return next;
    });
  };

  const handleSelectDefaultTab = (tabId: AppTab) => {
    const nextDisabled = localDisabled.filter((t) => t !== tabId);
    setDefaultTab(tabId);
    setLocalDisabled(nextDisabled);
    onSavePreferences(tabId, nextDisabled);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl) onUpdateConfig({ bgMode: 'image', bgImageUrl: dataUrl });
    };
    reader.readAsDataURL(file);
  };

  const jumpFromSearch = (val: string) => {
    const q = val.trim().toLowerCase();
    if (!q) return;
    const hit = SECTION_ITEMS.find((s) =>
      `${s.label} ${s.keywords}`.toLowerCase().includes(q)
    );
    if (hit) setActiveSection(hit.id);
    setSearchTerm('');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="sys-settings-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[500] [perspective:950px] [transform-style:preserve-3d] flex items-center justify-center p-2.5 sm:p-5 bg-black/62"
        >
          <motion.div
            key="sys-settings-panel"
            role="dialog"
            aria-modal="true"
            aria-label="System Settings"
            initial={{ opacity: 0, scale: 0.92, rotateX: 10, y: 20 }}
            animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, rotateX: 6, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.65 }}
            className="relative w-full max-w-[820px] h-[min(620px,90dvh)] rounded-2xl border border-black/15 dark:border-white/[0.12] bg-[var(--background)] text-[var(--foreground)] shadow-[0_32px_90px_-18px_rgba(0,0,0,0.72)] overflow-hidden flex flex-col md:flex-row"
          >
            {/* Classic macOS System Settings Left Sidebar */}
            <aside className="hidden md:flex w-[226px] shrink-0 flex-col border-r border-[var(--border)] bg-zinc-100/90 dark:bg-[#11131a] p-3 gap-3 select-none">
              <div className="flex items-center justify-between px-1 pt-0.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close Settings"
                    className="w-3 h-3 rounded-full bg-[#ff5f57] border border-black/15 cursor-pointer hover:brightness-95"
                  />
                  <span className="w-3 h-3 rounded-full bg-[#febc2e]/55 border border-black/10" />
                  <span className="w-3 h-3 rounded-full bg-[#28c840]/55 border border-black/10" />
                </div>
                <span className="text-[12px] font-semibold text-[var(--muted-foreground)]">
                  Settings
                </span>
              </div>

              <PlaceholdersAndVanishInput
                placeholders={[
                  'Search settings...',
                  'Accent color...',
                  'Wallpaper...',
                  'Tab cloaking...',
                  'Startup app...',
                ]}
                onChange={(e) => setSearchTerm(e.target.value)}
                onSubmit={(_e, val) => jumpFromSearch(val)}
              />

              <LayoutGroup id="system-settings-sidebar">
                <nav aria-label="Settings categories" className="flex-1 overflow-y-auto space-y-0.5">
                  {filteredSections.map(({ id, label, icon: Icon, badgeClass }) => {
                    const active = activeSection === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveSection(id)}
                        className={`relative w-full h-9 px-2 rounded-lg flex items-center gap-2.5 text-[13px] cursor-pointer text-left transition-colors ${
                          active
                            ? 'text-[var(--foreground)] font-semibold'
                            : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] font-medium'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="settings-active-pill"
                            transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.55 }}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-lg bg-[var(--accent)] border border-[var(--brand-blue)]/25"
                          />
                        )}
                        <span
                          className={`relative z-10 w-6 h-6 rounded-md flex items-center justify-center shrink-0 shadow-xs ${badgeClass}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="relative z-10 truncate">{label}</span>
                      </button>
                    );
                  })}
                  {filteredSections.length === 0 && (
                    <p className="px-2 py-3 text-xs text-[var(--muted-foreground)]">
                      No matching settings
                    </p>
                  )}
                </nav>
              </LayoutGroup>
            </aside>

            {/* Right Pane Content */}
            <div className="flex-1 min-w-0 min-h-0 flex flex-col">
              {/* Mobile Top Header & Animated Tabs */}
              <div className="md:hidden px-4 pt-3 pb-2 border-b border-[var(--border)] space-y-2.5 shrink-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold tracking-tight">Settings</h2>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close Settings"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:bg-[var(--secondary)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <AnimatedTabs
                  layoutId="mobile-settings-tabs"
                  activeTab={activeSection}
                  onChange={(id) => setActiveSection(id as SettingsSectionId)}
                  tabs={SECTION_ITEMS.map(({ id, label, icon }) => ({ id, label, icon }))}
                />
              </div>

              {/* Desktop Pane Header */}
              <div className="hidden md:flex items-center justify-between h-12 px-6 border-b border-[var(--border)] shrink-0">
                <h2 className="text-[15px] font-semibold tracking-tight">
                  {SECTION_ITEMS.find((s) => s.id === activeSection)?.label}
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Settings"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Category Body */}
              <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 custom-scrollbar">
                <AnimatePresence mode="wait" initial={false}>
                  {activeSection === 'general' && (
                    <motion.div
                      key="sec-general"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-6"
                    >
                      <section className="space-y-2.5">
                        <h3 className="text-xs font-semibold text-[var(--muted-foreground)]">
                          Default startup app
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {APP_TABS_META.map(({ id, label, icon: Icon }) => {
                            const selected = defaultTab === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => handleSelectDefaultTab(id)}
                                className={`h-11 px-3 rounded-xl border flex items-center gap-2 text-[13px] font-medium transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-[var(--brand-blue)]/60 bg-[var(--accent)] text-[var(--foreground)] font-semibold'
                                    : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)]/60'
                                }`}
                              >
                                <Icon className={`w-4 h-4 shrink-0 ${selected ? 'text-[var(--brand-blue)]' : ''}`} />
                                <span className="truncate flex-1 text-left">{label}</span>
                                {selected && <Check className="w-3.5 h-3.5 text-[var(--brand-blue)] shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      <section className="space-y-2.5">
                        <h3 className="text-xs font-semibold text-[var(--muted-foreground)]">
                          Dock apps
                        </h3>
                        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] divide-y divide-[var(--border)] overflow-hidden">
                          {APP_TABS_META.map(({ id, label, icon: Icon, description }) => {
                            const enabled = !localDisabled.includes(id);
                            const isDefault = defaultTab === id;
                            return (
                              <div
                                key={id}
                                className="flex items-center justify-between gap-3 px-4 py-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-[var(--secondary)] flex items-center justify-center shrink-0">
                                    <Icon className="w-4 h-4 text-[var(--foreground)]" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-[13px] font-medium text-[var(--foreground)] truncate">
                                      {label}
                                      {isDefault && (
                                        <span className="ml-1.5 text-[11px] font-normal text-[var(--brand-blue)]">
                                          Default
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-[11.5px] text-[var(--muted-foreground)] truncate">
                                      {description}
                                    </p>
                                  </div>
                                </div>
                                <Switch
                                  checked={enabled}
                                  disabled={isDefault}
                                  onCheckedChange={() => toggleTabVisible(id)}
                                  aria-label={`Show ${label} in dock`}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    </motion.div>
                  )}

                  {activeSection === 'appearance' && (
                    <motion.div
                      key="sec-appearance"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-6"
                    >
                      {/* Light / Dark Mode */}
                      <section className="space-y-2.5">
                        <h3 className="text-xs font-semibold text-[var(--muted-foreground)]">
                          Mode
                        </h3>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => theme === 'dark' && onToggleTheme()}
                            className={`p-3 rounded-xl border flex items-center gap-3 transition-colors cursor-pointer ${
                              theme === 'light'
                                ? 'border-[var(--brand-blue)] bg-[var(--accent)]'
                                : 'border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]/50'
                            }`}
                          >
                            <div className="w-9 h-9 rounded-lg bg-white border border-zinc-200 text-zinc-900 flex items-center justify-center shrink-0">
                              <Sun className="w-4 h-4" />
                            </div>
                            <div className="text-left">
                              <p className="text-[13px] font-semibold">Light</p>
                              <p className="text-[11px] text-[var(--muted-foreground)]">Bright daylight look</p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => theme === 'light' && onToggleTheme()}
                            className={`p-3 rounded-xl border flex items-center gap-3 transition-colors cursor-pointer ${
                              theme === 'dark'
                                ? 'border-[var(--brand-blue)] bg-[var(--accent)]'
                                : 'border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]/50'
                            }`}
                          >
                            <div className="w-9 h-9 rounded-lg bg-zinc-900 border border-white/10 text-white flex items-center justify-center shrink-0">
                              <Moon className="w-4 h-4" />
                            </div>
                            <div className="text-left">
                              <p className="text-[13px] font-semibold">Dark</p>
                              <p className="text-[11px] text-[var(--muted-foreground)]">Calm evening look</p>
                            </div>
                          </button>
                        </div>
                      </section>

                      {/* Accent Color */}
                      <section className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold text-[var(--muted-foreground)]">
                            Accent color
                          </h3>
                          <button
                            type="button"
                            onClick={() => setShowColorWheel((v) => !v)}
                            className="text-xs font-medium text-[var(--brand-blue)] hover:underline cursor-pointer"
                          >
                            {showColorWheel ? 'Hide custom picker' : 'Custom color'}
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          {ACCENT_PRESETS.map((preset) => {
                            const selected = config.accentColor.toLowerCase() === preset.color.toLowerCase();
                            return (
                              <button
                                key={preset.name}
                                type="button"
                                title={preset.name}
                                aria-label={preset.name}
                                onClick={() =>
                                  onUpdateConfig({
                                    accentColor: preset.color,
                                    accentHover: preset.hover,
                                    accentGlow: preset.glow,
                                  })
                                }
                                style={{ backgroundColor: preset.color }}
                                className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform cursor-pointer hover:scale-105 ${
                                  selected ? 'ring-2 ring-offset-2 ring-offset-[var(--background)] ring-[var(--foreground)] scale-105' : ''
                                }`}
                              >
                                {selected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                              </button>
                            );
                          })}
                        </div>
                        {showColorWheel && (
                          <div className="pt-2">
                            <ColorWheelPicker
                              color={config.accentColor}
                              onChange={(hex) => onUpdateConfig({ accentColor: hex })}
                            />
                          </div>
                        )}
                      </section>

                      {/* Corner Radius & Monochrome */}
                      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] divide-y divide-[var(--border)]">
                        <div className="p-4 space-y-2.5">
                          <p className="text-[13px] font-medium">Corner roundness</p>
                          <div className="flex flex-wrap gap-1.5">
                            {RADIUS_PRESETS.map((r) => {
                              const active = config.radius === r.id;
                              return (
                                <button
                                  key={r.id}
                                  type="button"
                                  onClick={() => onUpdateConfig({ radius: r.id })}
                                  className={`h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                                    active
                                      ? 'border-[var(--brand-blue)] bg-[var(--accent)] text-[var(--foreground)]'
                                      : 'border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                                  }`}
                                >
                                  {r.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[13px] font-medium">Monochrome mode</p>
                            <p className="text-[11.5px] text-[var(--muted-foreground)]">
                              Subtle grayscale styling across the app
                            </p>
                          </div>
                          <Switch
                            checked={config.monochrome}
                            onCheckedChange={(checked) => onUpdateConfig({ monochrome: checked })}
                            aria-label="Toggle monochrome mode"
                          />
                        </div>
                      </section>
                    </motion.div>
                  )}

                  {activeSection === 'wallpaper' && (
                    <motion.div
                      key="sec-wallpaper"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-5"
                    >
                      <AnimatedTabs
                        layoutId="wallpaper-mode-tabs"
                        activeTab={config.bgMode}
                        onChange={(mode) => onUpdateConfig({ bgMode: mode as 'solid' | 'gradient' | 'image' })}
                        tabs={[
                          { id: 'solid', label: 'Solid' },
                          { id: 'gradient', label: 'Gradient' },
                          { id: 'image', label: 'Wallpaper' },
                        ]}
                      />

                      {config.bgMode === 'solid' && (
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                          {BG_SOLID_PRESETS.map((s) => {
                            const selected = config.bgSolidColor.toLowerCase() === s.color.toLowerCase();
                            return (
                              <button
                                key={s.name}
                                type="button"
                                onClick={() => onUpdateConfig({ bgSolidColor: s.color })}
                                className={`h-16 rounded-xl border p-2.5 flex items-end justify-between text-left cursor-pointer transition-colors ${
                                  selected
                                    ? 'border-[var(--brand-blue)] ring-1 ring-[var(--brand-blue)]/40'
                                    : 'border-[var(--border)]'
                                }`}
                                style={{ backgroundColor: s.color }}
                              >
                                <span
                                  className={`text-[11px] font-medium truncate ${
                                    s.color === '#fafaf9' || s.color === '#f4f4f5'
                                      ? 'text-zinc-900'
                                      : 'text-white'
                                  }`}
                                >
                                  {s.name}
                                </span>
                                {selected && (
                                  <Check
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      s.color === '#fafaf9' || s.color === '#f4f4f5'
                                        ? 'text-zinc-900'
                                        : 'text-white'
                                    }`}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {config.bgMode === 'gradient' && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {BG_GRADIENT_PRESETS.map((g) => {
                            const selected = config.bgGradientPreset === g.id;
                            return (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => onUpdateConfig({ bgGradientPreset: g.id })}
                                className={`h-18 rounded-xl border p-3 flex items-end justify-between text-left cursor-pointer overflow-hidden transition-colors ${
                                  selected
                                    ? 'border-[var(--brand-blue)] ring-1 ring-[var(--brand-blue)]/40'
                                    : 'border-[var(--border)]'
                                }`}
                                style={{ background: g.css }}
                              >
                                <span className="text-[11.5px] font-semibold text-white truncate">
                                  {g.name}
                                </span>
                                {selected && <Check className="w-3.5 h-3.5 text-white shrink-0 stroke-[3]" />}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {config.bgMode === 'image' && (
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {BG_IMAGE_PRESETS.map((img) => {
                              const selected = config.bgImageUrl === img.url;
                              return (
                                <button
                                  key={img.name}
                                  type="button"
                                  onClick={() => onUpdateConfig({ bgImageUrl: img.url })}
                                  className={`relative h-22 rounded-xl border overflow-hidden p-2.5 flex items-end justify-between text-left cursor-pointer group ${
                                    selected
                                      ? 'border-[var(--brand-blue)] ring-1 ring-[var(--brand-blue)]/40'
                                      : 'border-[var(--border)]'
                                  }`}
                                >
                                  <img
                                    src={img.url}
                                    alt={img.name}
                                    loading="lazy"
                                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                                  <span className="relative z-10 text-[11px] font-semibold text-white truncate">
                                    {img.name}
                                  </span>
                                  {selected && (
                                    <Check className="relative z-10 w-3.5 h-3.5 text-white shrink-0 stroke-[3]" />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-2">
                            <PlaceholdersAndVanishInput
                              placeholders={[
                                'Paste wallpaper image URL...',
                                'https://images.unsplash.com/...',
                              ]}
                              onSubmit={(_e, val) => {
                                if (val.trim()) {
                                  onUpdateConfig({ bgMode: 'image', bgImageUrl: val.trim() });
                                }
                              }}
                            />
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={handleImageUpload}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => fileInputRef.current?.click()}
                              className="h-9 shrink-0 rounded-lg"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload</span>
                            </Button>
                          </div>

                          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
                            <div>
                              <div className="flex justify-between text-xs mb-1">
                                <span className="text-[var(--muted-foreground)]">Blur</span>
                                <span className="tabular-nums font-medium">{config.bgBlur}px</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={20}
                                value={config.bgBlur}
                                onChange={(e) => onUpdateConfig({ bgBlur: Number(e.target.value) })}
                                className="w-full accent-[var(--brand-blue)] cursor-pointer"
                              />
                            </div>
                            <div>
                              <div className="flex justify-between text-xs mb-1">
                                <span className="text-[var(--muted-foreground)]">Dimming</span>
                                <span className="tabular-nums font-medium">
                                  {Math.round(config.bgOverlayOpacity * 100)}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.1}
                                max={0.95}
                                step={0.05}
                                value={config.bgOverlayOpacity}
                                onChange={(e) =>
                                  onUpdateConfig({ bgOverlayOpacity: Number(e.target.value) })
                                }
                                className="w-full accent-[var(--brand-blue)] cursor-pointer"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {activeSection === 'typography' && (
                    <motion.div
                      key="sec-typography"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <FontSettingsSection />
                    </motion.div>
                  )}

                  {activeSection === 'cloaking' && (
                    <motion.div
                      key="sec-cloaking"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {cloak?.presets?.map((preset: any) => {
                          const active = cloak.activePreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => cloak.applyPreset(preset.id)}
                              className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-[var(--brand-blue)] bg-[var(--accent)]'
                                  : 'border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]/55'
                              }`}
                            >
                              <div className="w-9 h-9 rounded-lg bg-[var(--secondary)] flex items-center justify-center shrink-0 overflow-hidden">
                                <img
                                  src={preset.favicon}
                                  alt=""
                                  className="w-5 h-5 object-contain"
                                  onError={(e) => {
                                    const t = e.currentTarget;
                                    if (!t.src.includes('/assets/cloaks/')) {
                                      t.src = `/assets/cloaks/${preset.id}.svg`;
                                    }
                                  }}
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-[13px] font-semibold truncate">{preset.name}</p>
                                <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                                  {preset.title}
                                </p>
                              </div>
                              {active && <Check className="w-4 h-4 text-[var(--brand-blue)] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>

                      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
                        <h4 className="text-[13px] font-semibold">Custom tab disguise</h4>
                        <div className="space-y-2.5">
                          <PlaceholdersAndVanishInput
                            placeholders={[
                              'Custom tab title (e.g. Google Drive)',
                              'My Notes - Canvas',
                              'Inbox - Mail',
                            ]}
                            onChange={(e) => setCustomTitle(e.target.value)}
                            onSubmit={(_e, val) => {
                              const nextTitle = val || customTitle;
                              if (cloak && (nextTitle || customFavicon)) {
                                cloak.applyCustomCloak(nextTitle, customFavicon);
                                setCustomTitle(nextTitle);
                              }
                            }}
                          />
                          <PlaceholdersAndVanishInput
                            placeholders={[
                              'Custom icon URL (https://...)',
                              'Paste favicon URL...',
                            ]}
                            onChange={(e) => setCustomFavicon(e.target.value)}
                            onSubmit={(_e, val) => {
                              const nextIcon = val || customFavicon;
                              if (cloak && (customTitle || nextIcon)) {
                                cloak.applyCustomCloak(customTitle, nextIcon);
                                setCustomFavicon(nextIcon);
                              }
                            }}
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              if (cloak && (customTitle || customFavicon)) {
                                cloak.applyCustomCloak(customTitle, customFavicon);
                              }
                            }}
                            className="w-full h-9 rounded-lg"
                          >
                            Apply custom disguise
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Footer */}
              <div className="px-5 sm:px-6 py-3 border-t border-[var(--border)] flex items-center justify-between shrink-0 bg-black/[0.015] dark:bg-white/[0.015]">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (activeSection === 'cloaking') {
                      cloak?.applyPreset('default');
                    } else {
                      onResetTheme();
                    }
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{activeSection === 'cloaking' ? 'Reset tab' : 'Reset defaults'}</span>
                </Button>
                <Button type="button" size="sm" onClick={onClose} className="px-5 rounded-lg">
                  Done
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
