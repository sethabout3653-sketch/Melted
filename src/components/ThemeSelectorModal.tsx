import React, { useState, useRef } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'motion/react';
import {
  snappySpring,
  modalBackdropVariants,
  modalPanelVariants,
  frostSectionSwap,
  frostIconSwap,
} from '../utils/animations';
import { Switch } from './ui/switch';
import { Separator } from './ui/separator';
import { Button } from './ui/button';
import { BorderBeam } from './magicui/border-beam';
import { 
  Palette, 
  X, 
  Image as ImageIcon, 
  Layers, 
  Check, 
  RotateCcw, 
  Upload, 
  Eye, 
  Sliders, 
  Sun, 
  Moon,
  Maximize2,
  Type,
  Contrast,
  Globe
} from 'lucide-react';
import { 
  ThemeConfig, 
  ACCENT_PRESETS, 
  RADIUS_PRESETS, 
  BG_SOLID_PRESETS, 
  BG_GRADIENT_PRESETS, 
  BG_IMAGE_PRESETS 
} from '../hooks/useThemeConfig';
import { ColorWheelPicker } from './ColorWheelPicker';
import { FontSettingsSection } from './FontSettingsSection';

interface ThemeSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ThemeConfig;
  onUpdateConfig: (partial: Partial<ThemeConfig>) => void;
  onResetTheme: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  cloak?: any;
}

export const ThemeSelectorModal: React.FC<ThemeSelectorModalProps> = ({
  isOpen,
  onClose,
  config,
  onUpdateConfig,
  onResetTheme,
  theme = 'dark',
  onToggleTheme,
  cloak,
}) => {
  const [activeTab, setActiveTab] = useState<'accent' | 'radius' | 'background' | 'typography' | 'tabSpoofing'>('accent');
  const [customTitleInput, setCustomTitleInput] = useState('');
  const [customFaviconInput, setCustomFaviconInput] = useState('');
  const [customHexInput, setCustomHexInput] = useState(config.accentColor);
  const [customBgHexInput, setCustomBgHexInput] = useState(config.bgSolidColor);
  const [customUrlInput, setCustomUrlInput] = useState(config.bgImageUrl);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = reader.result as string;
        try {
          const res = await fetch('/api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename: file.name, base64Data, mimeType: file.type }),
          });
          const data = await res.json();
          if (data.success && data.url) {
            onUpdateConfig({ bgMode: 'image', bgImageUrl: data.url });
            setCustomUrlInput(data.url);
          } else {
            onUpdateConfig({ bgMode: 'image', bgImageUrl: base64Data });
            setCustomUrlInput(base64Data);
          }
        } catch {
          onUpdateConfig({ bgMode: 'image', bgImageUrl: base64Data });
          setCustomUrlInput(base64Data);
        } finally {
          setIsUploading(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setUploadError('Failed to process image');
      setIsUploading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
      <motion.div
        key="theme-modal-backdrop"
        variants={modalBackdropVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-[150] flex items-center justify-center p-2.5 sm:p-6 bg-black/65 backdrop-blur-sm"
      >
        <motion.div
          key="theme-modal-panel"
          variants={modalPanelVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="frost-modal relative rounded-3xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden"
        >
          <BorderBeam size={140} duration={12} borderWidth={1.2} />
          {/* Header */}
          <div className="px-6 py-5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[var(--accent)] border border-[var(--brand-blue)]/25 text-[var(--brand-blue)] flex items-center justify-center shrink-0">
                <Palette className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-zinc-950 dark:text-white font-heading truncate">
                  Appearance
                </h2>
                <p className="text-xs text-[var(--muted-foreground)] truncate">
                  Colors, corner style, background, and fonts
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="frost-control press flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-[var(--foreground)] cursor-pointer"
                  title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
                  aria-label={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={theme}
                      variants={frostIconSwap}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      className="flex items-center gap-1.5"
                    >
                      {theme === 'dark' ? (
                        <>
                          <Moon className="w-3.5 h-3.5 text-[var(--brand-blue)]" />
                          <span className="hidden sm:inline">Dark</span>
                        </>
                      ) : (
                        <>
                          <Sun className="w-3.5 h-3.5 text-amber-500" />
                          <span className="hidden sm:inline">Light</span>
                        </>
                      )}
                    </motion.span>
                  </AnimatePresence>
                </button>
              )}
              <button
                onClick={onClose}
                className="press min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-full text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
                aria-label="Close appearance modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <LayoutGroup id="theme-selector-tabs">
            <div className="flex px-6 shrink-0 gap-5 overflow-x-auto scrollbar-none border-b border-[var(--border)]">
              {(
                [
                  { id: 'accent', label: 'Accent', icon: Palette },
                  { id: 'radius', label: 'Radius', icon: Layers },
                  { id: 'background', label: 'Background', icon: ImageIcon },
                  { id: 'typography', label: 'Fonts', icon: Type },
                  { id: 'tabSpoofing', label: 'Tab disguise', icon: Globe },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`relative py-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'text-[var(--foreground)]'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[var(--brand-blue)]' : ''}`} />
                    <span>{label}</span>
                    {isActive && (
                      <motion.span
                        layoutId="theme-tab-active-underline"
                        transition={snappySpring}
                        className="pointer-events-none absolute -bottom-[1px] inset-x-0 h-[2px] rounded-full bg-[var(--brand-blue)] shadow-[0_0_10px_var(--brand-blue-glow)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          {/* Modal Body with smooth tab crossfade */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 flex-1 min-h-0">
            <AnimatePresence mode="wait" initial={false}>
            {/* TAB 1: ACCENT COLOR */}
            {activeTab === 'accent' && (
              <motion.div
                key="tab-accent"
                variants={frostSectionSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <div
                  onClick={() => onUpdateConfig({ monochrome: !config.monochrome })}
                  className={`w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    config.monochrome
                      ? 'bg-[var(--accent)] border-[var(--brand-blue)]/30'
                      : 'frost-control'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Contrast className="w-4 h-4 text-[var(--foreground)] shrink-0" />
                    <span className="text-left min-w-0">
                      <span className="block text-xs font-semibold text-[var(--foreground)]">Grayscale</span>
                      <span className="block text-[11px] text-[var(--muted-foreground)]">Turn off color across the app</span>
                    </span>
                  </span>
                  <Switch
                    checked={config.monochrome}
                    onCheckedChange={(checked) => onUpdateConfig({ monochrome: checked })}
                    onClick={(e) => e.stopPropagation()}
                    aria-label="Toggle grayscale mode"
                  />
                </div>
                {/* Interactive Color Wheel */}
                <div>
                  <ColorWheelPicker
                    color={config.accentColor}
                    onChange={(hex) => {
                      onUpdateConfig({ accentColor: hex, accentHover: hex, accentGlow: `${hex}66` });
                      setCustomHexInput(hex);
                    }}
                  />
                </div>

                {/* Color Presets */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-3">
                    Accent presets
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                    {ACCENT_PRESETS.map((p) => {
                      const isSelected = config.accentColor.toLowerCase() === p.color.toLowerCase();
                      return (
                        <button
                          key={p.name}
                          onClick={() => {
                            onUpdateConfig({
                              accentColor: p.color,
                              accentHover: p.hover,
                              accentGlow: p.glow,
                            });
                            setCustomHexInput(p.color);
                          }}
                          className={`press p-3 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[var(--brand-blue)]/75 bg-slate-900/[0.04] dark:bg-white/[0.06]'
                              : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.16] bg-white dark:bg-white/[0.02]'
                          }`}
                        >
                          <div
                            className="w-6 h-6 rounded-md shrink-0 flex items-center justify-center text-white"
                            style={{ backgroundColor: p.color }}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {p.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Hex Color Input */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-2">
                    Custom hex color
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={config.accentColor}
                      onChange={(e) => {
                        const hex = e.target.value;
                        onUpdateConfig({ accentColor: hex, accentHover: hex, accentGlow: `${hex}66` });
                        setCustomHexInput(hex);
                      }}
                      className="w-10 h-10 rounded-xl cursor-pointer border-0 bg-transparent"
                    />
                    <input
                      type="text"
                      value={customHexInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomHexInput(val);
                        if (/^#[0-9A-F]{6}$/i.test(val)) {
                          onUpdateConfig({ accentColor: val, accentHover: val, accentGlow: `${val}66` });
                        }
                      }}
                      placeholder="#2563eb"
                      className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)] transition-colors"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {/* TAB 2: BORDER RADIUS */}
            {activeTab === 'radius' && (
              <motion.div
                key="tab-radius"
                variants={frostSectionSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <div>
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-3">
                    Corner rounding
                  </label>
                  <div className="space-y-3">
                    {RADIUS_PRESETS.map((r) => {
                      const isSelected = config.radius === r.id;
                      return (
                        <button
                          key={r.id}
                          onClick={() => onUpdateConfig({ radius: r.id })}
                          className={`press w-full p-4 border text-left flex items-center justify-between transition-colors cursor-pointer ${
                            r.class
                          } ${
                            isSelected
                              ? 'border-[var(--brand-blue)]/75 bg-slate-900/[0.04] dark:bg-white/[0.06]'
                              : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.16] bg-white dark:bg-white/[0.02]'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-5 h-5 rounded-md border-2 border-slate-300 dark:border-white/20 flex items-center justify-center">
                              {isSelected && <div className="w-2.5 h-2.5 rounded-[2px] bg-[var(--brand-blue)]" />}
                            </div>
                            <div>
                              <span className="text-sm font-semibold text-slate-900 dark:text-white block font-heading">
                                {r.label}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                Corner radius: {r.px}
                              </span>
                            </div>
                          </div>

                          <div
                            className={`px-3 py-1 bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold ${r.class}`}
                          >
                            Sample
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}

            {/* TAB 3: APP CANVAS BACKGROUND */}
            {activeTab === 'background' && (
              <motion.div
                key="tab-background"
                variants={frostSectionSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                {/* Mode Selector */}
                <div>
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-3">
                    Background style
                  </label>
                  <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 dark:bg-white/[0.04] rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                    <button
                      onClick={() => onUpdateConfig({ bgMode: 'solid' })}
                      className={`press py-2 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                        config.bgMode === 'solid'
                          ? 'bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      <span>Solid Color</span>
                    </button>
                    <button
                      onClick={() => onUpdateConfig({ bgMode: 'gradient' })}
                      className={`press py-2 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                        config.bgMode === 'gradient'
                          ? 'bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      <span>Gradient</span>
                    </button>
                    <button
                      onClick={() => onUpdateConfig({ bgMode: 'image' })}
                      className={`press py-2 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                        config.bgMode === 'image'
                          ? 'bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      <span>Image</span>
                    </button>
                  </div>
                </div>

                {/* SOLID MODE */}
                {config.bgMode === 'solid' && (
                  <div className="space-y-4">
                    <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                      Solid color presets
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {BG_SOLID_PRESETS.map((b) => {
                        const isSelected = config.bgSolidColor.toLowerCase() === b.color.toLowerCase();
                        return (
                          <button
                            key={b.name}
                            onClick={() => {
                              onUpdateConfig({ bgSolidColor: b.color });
                              setCustomBgHexInput(b.color);
                            }}
                            className={`press p-3 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[var(--brand-blue)]/80 bg-slate-900/[0.04] dark:bg-white/[0.06]'
                                : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.16]'
                            }`}
                          >
                            <div
                              className="w-5 h-5 rounded-lg border border-white/20 shrink-0 shadow-sm flex items-center justify-center text-white"
                              style={{ backgroundColor: b.color }}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                            <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                              {b.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3">
                      <input
                        type="color"
                        value={config.bgSolidColor}
                        onChange={(e) => {
                          const hex = e.target.value;
                          onUpdateConfig({ bgSolidColor: hex });
                          setCustomBgHexInput(hex);
                        }}
                        className="w-9 h-9 rounded-xl cursor-pointer border-0 bg-transparent"
                      />
                      <input
                        type="text"
                        value={customBgHexInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomBgHexInput(val);
                          if (/^#[0-9A-F]{6}$/i.test(val)) {
                            onUpdateConfig({ bgSolidColor: val });
                          }
                        }}
                        placeholder="#090d16"
                        className="flex-1 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {/* GRADIENT MODE */}
                {config.bgMode === 'gradient' && (
                  <div className="space-y-4">
                    <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                      Gradient presets
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {BG_GRADIENT_PRESETS.map((g) => {
                        const isSelected = config.bgGradientPreset === g.id;
                        const bgStyle =
                          g.id === 'glacier'
                            ? 'radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--brand-blue) 28%, #07080d), var(--brand-navy-bg) 75%), radial-gradient(at 10% 90%, color-mix(in srgb, var(--brand-blue) 24%, transparent), transparent 50%)'
                            : g.css;
                        return (
                          <button
                            key={g.id}
                            onClick={() => onUpdateConfig({ bgGradientPreset: g.id })}
                            className={`press p-4 rounded-xl border text-left h-20 flex items-end justify-between transition-colors cursor-pointer overflow-hidden relative ${
                              isSelected ? 'border-[var(--brand-blue)] ring-1 ring-[var(--brand-blue)]/40' : 'border-slate-200/80 dark:border-white/[0.08]'
                            }`}
                            style={{ background: bgStyle }}
                          >
                            <span className="text-xs font-semibold text-white relative z-10 shadow-sm">
                              {g.name}
                            </span>
                            {isSelected && <Check className="w-4 h-4 text-white relative z-10 stroke-[3]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* CUSTOM PICTURE / IMAGE MODE */}
                {config.bgMode === 'image' && (
                  <div className="space-y-5">
                    <div>
                      <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-3">
                        Wallpaper presets
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {BG_IMAGE_PRESETS.map((img) => {
                          const isSelected = config.bgImageUrl === img.url;
                          return (
                            <button
                              key={img.name}
                              onClick={() => {
                                onUpdateConfig({ bgImageUrl: img.url });
                                setCustomUrlInput(img.url);
                              }}
                              className={`press h-24 rounded-xl border overflow-hidden relative group text-left p-3 flex items-end transition-colors cursor-pointer ${
                                isSelected ? 'border-[var(--brand-blue)] ring-1 ring-[var(--brand-blue)]/40' : 'border-slate-200/80 dark:border-white/[0.08]'
                              }`}
                            >
                              <img src={img.url} alt={img.name} className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform" />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                              <span className="text-[11px] font-semibold text-white relative z-10 leading-tight">
                                {img.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Upload or Custom URL */}
                    <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                        Upload image or paste URL
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={customUrlInput}
                          onChange={(e) => {
                            setCustomUrlInput(e.target.value);
                            onUpdateConfig({ bgImageUrl: e.target.value });
                          }}
                          placeholder="Paste image URL (https://...)"
                          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploading}
                          className="press px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-colors"
                        >
                          <Upload className="w-4 h-4" />
                          <span>{isUploading ? 'Uploading...' : 'Upload file'}</span>
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </div>
                      {uploadError && <p className="text-xs text-red-500 dark:text-red-400 font-semibold">{uploadError}</p>}
                    </div>

                    {/* Image Controls: Blur & Dimming Opacity */}
                    <div className="p-4 bg-slate-50/80 dark:bg-white/[0.03] rounded-xl border border-slate-200/80 dark:border-white/[0.08] space-y-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                        <Sliders className="w-4 h-4 text-[var(--brand-blue)]" />
                        <span>Background adjustments</span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                          <span>Blur intensity</span>
                          <span className="font-mono tabular-nums">{config.bgBlur}px</span>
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

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                          <span>Overlay dimming</span>
                          <span className="font-mono tabular-nums">{Math.round(config.bgOverlayOpacity * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={0.95}
                          step={0.05}
                          value={config.bgOverlayOpacity}
                          onChange={(e) => onUpdateConfig({ bgOverlayOpacity: Number(e.target.value) })}
                          className="w-full accent-[var(--brand-blue)] cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {/* TAB 4: TYPOGRAPHY & CUSTOM FONT */}
            {activeTab === 'typography' && (
              <motion.div
                key="tab-typography"
                variants={frostSectionSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <FontSettingsSection />
              </motion.div>
            )}

            {/* TAB 5: TAB SPOOFING */}
            {activeTab === 'tabSpoofing' && (
              <motion.div
                key="tab-spoofing"
                variants={frostSectionSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white font-heading">
                    Tab disguise presets
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Change your browser tab title and icon.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {cloak?.presets?.map((preset: any) => {
                    const isActive = cloak.activePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => cloak.applyPreset(preset.id)}
                        className={`flex items-center gap-3 p-3 rounded-xl border transition-colors text-left cursor-pointer group ${
                          isActive
                            ? 'border-[var(--brand-blue)] bg-[var(--brand-blue)]/10'
                            : 'border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20 bg-white dark:bg-white/[0.03]'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center shrink-0 border border-slate-200/60 dark:border-white/[0.08] overflow-hidden">
                          <img
                            src={preset.favicon}
                            alt=""
                            className="w-5 h-5 object-contain"
                            onError={(e) => {
                              const target = e.currentTarget;
                              if (!target.src.includes('/assets/cloaks/')) {
                                target.src = `/assets/cloaks/${preset.id}.svg`;
                              }
                            }}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {preset.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                            {preset.title}
                          </p>
                        </div>
                        {isActive && (
                          <div className="w-5 h-5 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Tab Spoof Form */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0c0e12] space-y-3">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">Custom tab disguise</h4>
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Title</label>
                      <input
                        type="text"
                        placeholder="e.g. My Drive - Google Drive"
                        value={customTitleInput}
                        onChange={(e) => setCustomTitleInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#13161d] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Icon URL</label>
                      <input
                        type="text"
                        placeholder="https://... or data:image/svg+xml,..."
                        value={customFaviconInput}
                        onChange={(e) => setCustomFaviconInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#13161d] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)] font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (cloak && (customTitleInput || customFaviconInput)) {
                          cloak.applyCustomCloak(customTitleInput, customFaviconInput);
                        }
                      }}
                      className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
            </AnimatePresence>
          </div>

          {/* Footer Controls */}
          <Separator />
          <div className="px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between shrink-0 bg-black/[0.02] dark:bg-white/[0.02]">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                if (activeTab === 'tabSpoofing') {
                  cloak?.applyPreset('default');
                } else {
                  onResetTheme();
                  setCustomHexInput('#0ea5e9');
                  setCustomBgHexInput('#090d16');
                  setCustomUrlInput('');
                }
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{activeTab === 'tabSpoofing' ? 'Reset to Frosted' : 'Reset defaults'}</span>
            </Button>

            <Button type="button" size="sm" onClick={onClose} className="px-5">
              Done
            </Button>
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );
};
