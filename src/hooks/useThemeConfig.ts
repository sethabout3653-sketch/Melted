import { useState, useEffect, useCallback } from 'react';

export interface ThemeConfig {
  accentColor: string;
  accentHover: string;
  accentGlow: string;
  radius: 'sharp' | 'standard' | 'balanced' | 'soft' | 'pill';
  bgMode: 'solid' | 'gradient' | 'image';
  bgSolidColor: string;
  bgGradientPreset: 'aurora' | 'cosmic' | 'glacier' | 'sunset' | 'matrix';
  bgImageUrl: string;
  bgBlur: number; // 0 to 20px
  bgOverlayOpacity: number; // 0.1 to 0.95
  monochrome: boolean;
}

export const ACCENT_PRESETS = [
  { name: 'FrostHub Blue', color: '#2563eb', hover: '#1d4ed8', glow: 'rgba(37, 99, 235, 0.4)' },
  { name: 'Emerald Cyber', color: '#10b981', hover: '#059669', glow: 'rgba(16, 185, 129, 0.4)' },
  { name: 'Amethyst Purple', color: '#8b5cf6', hover: '#7c3aed', glow: 'rgba(139, 92, 246, 0.4)' },
  { name: 'Electric Crimson', color: '#f43f5e', hover: '#e11d48', glow: 'rgba(244, 63, 94, 0.4)' },
  { name: 'Amber Gold', color: '#f59e0b', hover: '#d97706', glow: 'rgba(245, 158, 11, 0.4)' },
  { name: 'Neon Pink', color: '#ec4899', hover: '#db2777', glow: 'rgba(236, 72, 153, 0.4)' },
  { name: 'Teal Ocean', color: '#14b8a6', hover: '#0d9488', glow: 'rgba(20, 184, 166, 0.4)' },
  { name: 'Cyber Sunset', color: '#ff5e36', hover: '#e04822', glow: 'rgba(255, 94, 54, 0.4)' },
  { name: 'Obsidian Slate', color: '#64748b', hover: '#475569', glow: 'rgba(100, 116, 139, 0.4)' },
];

export const RADIUS_PRESETS = [
  { id: 'sharp', label: 'Sharp Modern', class: 'rounded-md', px: '6px' },
  { id: 'standard', label: 'Standard', class: 'rounded-xl', px: '12px' },
  { id: 'balanced', label: 'Balanced FrostHub', class: 'rounded-2xl', px: '16px' },
  { id: 'soft', label: 'Ultra Soft', class: 'rounded-3xl', px: '24px' },
  { id: 'pill', label: 'Max Squircle', class: 'rounded-3xl', px: '28px' },
] as const;

export const BG_SOLID_PRESETS = [
  { name: 'Deep Slate (Default)', color: '#090d16' },
  { name: 'Pitch Black', color: '#000000' },
  { name: 'Midnight Onyx', color: '#0b0f19' },
  { name: 'Cyber Navy', color: '#0a1128' },
  { name: 'Deep Plum', color: '#13091f' },
  { name: 'Dark Emerald', color: '#061410' },
  { name: 'Warm Espresso', color: '#180e0a' },
  { name: 'Soft Light', color: '#f8fafc' },
];

export const BG_GRADIENT_PRESETS = [
  { id: 'aurora', name: 'Aurora Borealis', css: 'radial-gradient(ellipse at top left, color-mix(in srgb, var(--brand-blue) 30%, #0f172a), var(--brand-navy-bg) 60%), radial-gradient(at bottom right, color-mix(in srgb, var(--brand-blue) 45%, transparent), transparent 70%)' },
  { id: 'cosmic', name: 'Cosmic Nebula', css: 'radial-gradient(circle at 50% 20%, color-mix(in srgb, var(--brand-blue) 35%, #1e1b4b), var(--brand-navy-bg) 70%), radial-gradient(at 80% 80%, color-mix(in srgb, var(--brand-blue) 45%, transparent), transparent 50%)' },
  { id: 'glacier', name: 'FrostHub Glacier', css: 'radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--brand-blue) 35%, #1e293b), var(--brand-navy-bg) 75%), radial-gradient(at 10% 90%, color-mix(in srgb, var(--brand-blue) 45%, transparent), transparent 50%)' },
  { id: 'sunset', name: 'Cyber Sunset', css: 'radial-gradient(ellipse at 80% 10%, color-mix(in srgb, var(--brand-blue) 35%, #31121d), var(--brand-navy-bg) 70%), radial-gradient(at 20% 90%, color-mix(in srgb, var(--brand-blue) 45%, transparent), transparent 50%)' },
  { id: 'matrix', name: 'Midnight Matrix', css: 'radial-gradient(circle at 30% 20%, color-mix(in srgb, var(--brand-blue) 35%, #064e3b), var(--brand-navy-bg) 75%), radial-gradient(at 90% 80%, color-mix(in srgb, var(--brand-blue) 45%, transparent), transparent 50%)' },
] as const;

export const BG_IMAGE_PRESETS = [
  { name: 'Deep Space Nebula', url: 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?q=80&w=1600' },
  { name: 'FrostHub Crystal', url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=1600' },
  { name: 'Neon Cyber Grid', url: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?q=80&w=1600' },
  { name: 'Abstract Dark Waves', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1600' },
  { name: 'Starfield Void', url: 'https://images.unsplash.com/photo-1538370965046-79c0d6907d47?q=80&w=1600' },
];

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  accentColor: '#2563eb',
  accentHover: '#1d4ed8',
  accentGlow: 'rgba(37, 99, 235, 0.4)',
  radius: 'balanced',
  bgMode: 'gradient',
  bgSolidColor: '#0a1128',
  bgGradientPreset: 'glacier',
  bgImageUrl: '',
  bgBlur: 0,
  bgOverlayOpacity: 0.5,
  monochrome: false,
};

export function useThemeConfig() {
  const [config, setConfig] = useState<ThemeConfig>(() => {
    try {
      const saved = localStorage.getItem('frosted_theme_config');
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_THEME_CONFIG, ...parsed };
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
      `color-mix(in srgb, ${config.accentColor} 76%, #ffffff)`
    );

    // Dynamic accent-tinted dark surfaces (replaces static navy blue UI elements)
    root.style.setProperty(
      '--brand-navy-bg',
      `color-mix(in srgb, ${config.accentColor} 14%, #050609)`
    );
    root.style.setProperty(
      '--brand-navy-surface',
      `color-mix(in srgb, ${config.accentColor} 10%, #090a0f)`
    );
    root.style.setProperty(
      '--brand-navy-elevated',
      `color-mix(in srgb, ${config.accentColor} 15%, #12131c)`
    );
    root.style.setProperty(
      '--brand-navy-border',
      `color-mix(in srgb, ${config.accentColor} 22%, #1d1e29)`
    );

    // Override Tailwind v4 blue/cyan/sky/indigo palette variables to follow current accent
    const accentMix = (pct: number, base: string) =>
      `color-mix(in srgb, ${config.accentColor} ${pct}%, ${base})`;
    for (const family of ['blue', 'cyan', 'sky', 'indigo']) {
      root.style.setProperty(`--color-${family}-50`, accentMix(10, '#ffffff'));
      root.style.setProperty(`--color-${family}-100`, accentMix(18, '#ffffff'));
      root.style.setProperty(`--color-${family}-200`, accentMix(35, '#ffffff'));
      root.style.setProperty(`--color-${family}-300`, accentMix(65, '#ffffff'));
      root.style.setProperty(`--color-${family}-400`, accentMix(85, '#ffffff'));
      root.style.setProperty(`--color-${family}-500`, config.accentColor);
      root.style.setProperty(`--color-${family}-600`, config.accentColor);
      root.style.setProperty(`--color-${family}-700`, config.accentHover);
      root.style.setProperty(`--color-${family}-800`, accentMix(45, '#090a0f'));
      root.style.setProperty(`--color-${family}-900`, accentMix(30, '#07080d'));
      root.style.setProperty(`--color-${family}-950`, accentMix(18, '#050609'));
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
