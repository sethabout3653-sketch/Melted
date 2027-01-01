import { useState, useEffect, useCallback } from 'react';

export type GradientPresetId =
  | 'aurora'
  | 'cosmic'
  | 'glacier'
  | 'sunset'
  | 'matrix'
  | 'sequoia'
  | 'pacific'
  | 'lavender'
  | 'graphite'
  | 'rose'
  | 'amber'
  | 'obsidian';

export interface ThemeConfig {
  accentColor: string;
  accentHover: string;
  accentGlow: string;
  radius: 'sharp' | 'standard' | 'balanced' | 'soft' | 'pill';
  bgMode: 'solid' | 'gradient' | 'image' | 'drape';
  bgSolidColor: string;
  bgGradientPreset: GradientPresetId;
  bgImageUrl: string;
  bgFit?: 'full' | 'cover' | 'contain';
  bgBlur: number; // 0 to 20px
  bgOverlayOpacity: number; // 0.1 to 0.95
  monochrome: boolean;
}

export const ACCENT_PRESETS = [
  { name: 'Glacier Sky', color: '#0ea5e9', hover: '#0284c7', glow: 'rgba(14, 165, 233, 0.28)' },
  { name: 'Cobalt', color: '#2563eb', hover: '#1d4ed8', glow: 'rgba(37, 99, 235, 0.28)' },
  { name: 'Sage Emerald', color: '#10b981', hover: '#059669', glow: 'rgba(16, 185, 129, 0.28)' },
  { name: 'Iris Violet', color: '#8b5cf6', hover: '#7c3aed', glow: 'rgba(139, 92, 246, 0.28)' },
  { name: 'Coral Rose', color: '#f43f5e', hover: '#e11d48', glow: 'rgba(244, 63, 94, 0.28)' },
  { name: 'Warm Amber', color: '#f59e0b', hover: '#d97706', glow: 'rgba(245, 158, 11, 0.28)' },
  { name: 'Blush Pink', color: '#ec4899', hover: '#db2777', glow: 'rgba(236, 72, 153, 0.28)' },
  { name: 'Coastal Teal', color: '#14b8a6', hover: '#0d9488', glow: 'rgba(20, 184, 166, 0.28)' },
  { name: 'Terracotta', color: '#f97316', hover: '#ea580c', glow: 'rgba(249, 115, 22, 0.28)' },
  { name: 'Graphite', color: '#64748b', hover: '#475569', glow: 'rgba(100, 116, 139, 0.28)' },
];

export const RADIUS_PRESETS = [
  { id: 'sharp', label: 'Crisp', class: 'rounded-md', px: '6px' },
  { id: 'standard', label: 'Clean', class: 'rounded-xl', px: '12px' },
  { id: 'balanced', label: 'Soft', class: 'rounded-2xl', px: '16px' },
  { id: 'soft', label: 'Plush', class: 'rounded-3xl', px: '24px' },
  { id: 'pill', label: 'Rounded', class: 'rounded-3xl', px: '28px' },
] as const;

export const BG_SOLID_PRESETS = [
  { name: 'Charcoal (Default)', color: '#090d16' },
  { name: 'True Black', color: '#000000' },
  { name: 'Graphite Gray', color: '#18181b' },
  { name: 'Midnight Ink', color: '#0b0e14' },
  { name: 'Deep Navy', color: '#0a1128' },
  { name: 'Slate Blue', color: '#0f172a' },
  { name: 'Deep Teal', color: '#09181a' },
  { name: 'Forest Night', color: '#0a1310' },
  { name: 'Plum Dusk', color: '#120c18' },
  { name: 'Warm Espresso', color: '#14100d' },
  { name: 'Soft Stone', color: '#f4f4f5' },
  { name: 'Warm Paper', color: '#fafaf9' },
];

export const BG_GRADIENT_PRESETS: readonly { id: GradientPresetId; name: string; css: string }[] = [
  {
    id: 'aurora',
    name: 'Soft Aurora',
    css: 'radial-gradient(ellipse 90% 60% at 15% 0%, color-mix(in srgb, var(--brand-blue) 18%, #111827), #090d16 65%), radial-gradient(ellipse 70% 50% at 88% 100%, color-mix(in srgb, var(--brand-blue) 12%, transparent), transparent 70%)',
  },
  {
    id: 'glacier',
    name: 'Glacier Mist',
    css: 'radial-gradient(ellipse 85% 55% at 50% 0%, color-mix(in srgb, var(--brand-blue) 22%, #0e1624), #080c14 72%)',
  },
  {
    id: 'cosmic',
    name: 'Evening Dusk',
    css: 'radial-gradient(circle at 48% 12%, #251c3f 0%, #121226 52%, #08090f 100%)',
  },
  {
    id: 'sunset',
    name: 'Sonoma Sunset',
    css: 'radial-gradient(ellipse 80% 58% at 78% 10%, #4b1d32 0%, #1f1422 54%, #0b0c12 100%)',
  },
  {
    id: 'sequoia',
    name: 'Sequoia Twilight',
    css: 'linear-gradient(155deg, #1b2838 0%, #1d3540 35%, #2b1e2e 72%, #0b0e14 100%)',
  },
  {
    id: 'pacific',
    name: 'Big Sur Pacific',
    css: 'linear-gradient(160deg, #0b2c44 0%, #104b68 42%, #18233a 76%, #080c14 100%)',
  },
  {
    id: 'lavender',
    name: 'Monterey Dusk',
    css: 'radial-gradient(ellipse 75% 55% at 25% 18%, #3b2a66 0%, #1c1938 50%, #090b12 100%)',
  },
  {
    id: 'matrix',
    name: 'Pine Canopy',
    css: 'radial-gradient(circle at 25% 15%, #11362a 0%, #0b1c17 55%, #070c0b 100%)',
  },
  {
    id: 'rose',
    name: 'Rose Quartz',
    css: 'radial-gradient(ellipse 80% 60% at 65% 12%, #4e2236 0%, #24131c 52%, #0c090e 100%)',
  },
  {
    id: 'amber',
    name: 'Golden Hour',
    css: 'radial-gradient(ellipse 80% 55% at 70% 10%, #4f2c12 0%, #21150f 55%, #0a090c 100%)',
  },
  {
    id: 'graphite',
    name: 'Space Graphite',
    css: 'linear-gradient(145deg, #27272a 0%, #18181b 50%, #09090b 100%)',
  },
  {
    id: 'obsidian',
    name: 'Obsidian Wave',
    css: 'radial-gradient(ellipse 75% 50% at 50% 105%, #1f2937 0%, #0d1117 55%, #05070a 100%)',
  },
];

export const BG_IMAGE_PRESETS = [
  {
    name: 'Windows 11 Dark Bloom (Uploaded)',
    url: '/assets/aistudio/windows-11-dark-mode-blue-stock-official-3840x2400-5630_d5426203.jpg',
  },
  {
    name: 'macOS Sonoma Horizon',
    url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=2560&auto=format&fit=crop',
  },
  {
    name: 'Deep Cosmos Nebula',
    url: 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?q=80&w=2560&auto=format&fit=crop',
  },
  {
    name: 'Alps Twilight Peak',
    url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=2560&auto=format&fit=crop',
  },
  {
    name: 'Pacific Mist Coastline',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=2560&auto=format&fit=crop',
  },
  {
    name: 'Starfield Night Sky',
    url: 'https://images.unsplash.com/photo-1538370965046-79c0d6907d47?q=80&w=2560&auto=format&fit=crop',
  },
  {
    name: 'Minimal Dark Wave',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2560&auto=format&fit=crop',
  },
  {
    name: 'Misty Alpine Forest',
    url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?q=80&w=2560&auto=format&fit=crop',
  },
];

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  accentColor: '#0ea5e9',
  accentHover: '#0284c7',
  accentGlow: 'rgba(14, 165, 233, 0.28)',
  radius: 'balanced',
  bgMode: 'image',
  bgSolidColor: '#090d16',
  bgGradientPreset: 'glacier',
  bgImageUrl: '/assets/aistudio/windows-11-dark-mode-blue-stock-official-3840x2400-5630_d5426203.jpg',
  bgFit: 'full',
  bgBlur: 0,
  bgOverlayOpacity: 0,
  monochrome: false,
};

export function useThemeConfig() {
  const [config, setConfig] = useState<ThemeConfig>(() => {
    try {
      const forcedKey = 'frosthub_forced_win11_wallpaper_v3';
      const hasForced = localStorage.getItem(forcedKey);
      const saved = localStorage.getItem('frosted_theme_config');
      const win11Path = '/assets/aistudio/windows-11-dark-mode-blue-stock-official-3840x2400-5630_d5426203.jpg';

      if (!hasForced) {
        localStorage.setItem(forcedKey, 'true');
        const parsedSaved = saved ? JSON.parse(saved) : {};
        const merged = {
          ...DEFAULT_THEME_CONFIG,
          ...parsedSaved,
          bgMode: 'image' as const,
          bgImageUrl: win11Path,
          bgOverlayOpacity: 0,
          bgBlur: 0,
        };
        localStorage.setItem('frosted_theme_config', JSON.stringify(merged));
        return merged;
      }

      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_THEME_CONFIG,
          ...parsed,
          bgOverlayOpacity: parsed.bgOverlayOpacity ?? 0,
        };
      }
    } catch {}
    return DEFAULT_THEME_CONFIG;
  });

  // Apply CSS Custom Variables to document Root whenever theme changes
  useEffect(() => {
    try {
      localStorage.setItem('frosted_theme_config', JSON.stringify(config));
    } catch {}

    const root = document.documentElement;

    // Accent Color custom properties
    root.style.setProperty('--brand-blue', config.accentColor);
    root.style.setProperty('--brand-blue-hover', config.accentHover);
    root.style.setProperty('--brand-blue-glow', config.accentGlow);
    root.style.setProperty(
      '--brand-accent-tint',
      `color-mix(in srgb, ${config.accentColor} 78%, #ffffff)`
    );

    // Calm, neutral charcoal surfaces with only a whisper of accent warmth
    root.style.setProperty(
      '--brand-navy-bg',
      `color-mix(in srgb, ${config.accentColor} 3%, #0b0d11)`
    );
    root.style.setProperty(
      '--brand-navy-surface',
      `color-mix(in srgb, ${config.accentColor} 4%, #12141a)`
    );
    root.style.setProperty(
      '--brand-navy-elevated',
      `color-mix(in srgb, ${config.accentColor} 5%, #1a1d26)`
    );
    root.style.setProperty(
      '--brand-navy-border',
      `color-mix(in srgb, ${config.accentColor} 7%, #262934)`
    );

    // Override Tailwind v4 blue/cyan/sky/indigo palette variables to follow current accent
    const accentMix = (pct: number, base: string) =>
      `color-mix(in srgb, ${config.accentColor} ${pct}%, ${base})`;
    for (const family of ['blue', 'cyan', 'sky', 'indigo']) {
      root.style.setProperty(`--color-${family}-50`, accentMix(8, '#ffffff'));
      root.style.setProperty(`--color-${family}-100`, accentMix(15, '#ffffff'));
      root.style.setProperty(`--color-${family}-200`, accentMix(30, '#ffffff'));
      root.style.setProperty(`--color-${family}-300`, accentMix(62, '#ffffff'));
      root.style.setProperty(`--color-${family}-400`, accentMix(82, '#ffffff'));
      root.style.setProperty(`--color-${family}-500`, config.accentColor);
      root.style.setProperty(`--color-${family}-600`, config.accentColor);
      root.style.setProperty(`--color-${family}-700`, config.accentHover);
      root.style.setProperty(`--color-${family}-800`, accentMix(35, '#12141a'));
      root.style.setProperty(`--color-${family}-900`, accentMix(22, '#0d0f14'));
      root.style.setProperty(`--color-${family}-950`, accentMix(12, '#0b0d11'));
    }

    // Border Radius mapping
    const radPreset = RADIUS_PRESETS.find((r) => r.id === config.radius);
    root.style.setProperty('--app-radius', radPreset ? radPreset.px : '16px');

    // Dark Background configuration
    root.style.setProperty('--bg-dark-base', config.bgSolidColor || '#090d16');

    root.classList.toggle('monochrome', config.monochrome);
  }, [config]);

  const updateConfig = useCallback((partial: Partial<ThemeConfig>) => {
    setConfig((prev) => {
      const updated = { ...prev, ...partial };
      // Auto-compute hover color if accentColor is changed manually
      if (partial.accentColor && !partial.accentHover) {
        updated.accentHover = partial.accentColor;
        updated.accentGlow = `${partial.accentColor}66`;
      }
      return updated;
    });
  }, []);

  const resetTheme = useCallback(() => {
    setConfig(DEFAULT_THEME_CONFIG);
  }, []);

  return {
    config,
    updateConfig,
    resetTheme,
  };
}
