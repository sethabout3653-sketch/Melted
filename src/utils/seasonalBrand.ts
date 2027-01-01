import { useEffect, useState } from 'react';

export type BrandSeason = 'summer' | 'winter';

export interface SeasonalBrand {
  season: BrandSeason;
  name: 'Melted' | 'Frosted';
  osName: 'Melted OS' | 'Frosted OS';
  favicon: string;
  isSummer: boolean;
}

/**
 * Checks the local calendar date:
 * - Summer (June 1 – August 31): "Melted" with the flame logo and favicon (/favicon-melted.svg)
 * - Winter / rest of year: "Frosted" with the snowflake logo and favicon (/favicon.svg)
 */
export function isSummerDate(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0 = Jan, 5 = Jun, 6 = Jul, 7 = Aug
  return month >= 5 && month <= 7;
}

export function getSeasonalBrand(date: Date = new Date()): SeasonalBrand {
  const summer = isSummerDate(date);
  return summer
    ? {
        season: 'summer',
        name: 'Melted',
        osName: 'Melted OS',
        favicon: '/favicon-melted.svg',
        isSummer: true,
      }
    : {
        season: 'winter',
        name: 'Frosted',
        osName: 'Frosted OS',
        favicon: '/favicon.svg',
        isSummer: false,
      };
}

export function getSeasonalBrandName(date: Date = new Date()): 'Melted' | 'Frosted' {
  return isSummerDate(date) ? 'Melted' : 'Frosted';
}

export function applySeasonalDocumentMeta(brand: SeasonalBrand = getSeasonalBrand()): void {
  if (typeof document === 'undefined') return;
  let savedPreset = 'default';
  try {
    savedPreset = localStorage.getItem('melted_cloak_preset') || 'default';
  } catch {}
  // Respect user tab cloak presets when active
  if (savedPreset !== 'default') return;

  document.title = brand.name;
  const setMeta = (selector: string, content: string) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute('content', content);
  };
  setMeta('meta[property="og:title"]', brand.name);
  setMeta('meta[name="twitter:title"]', brand.name);
  setMeta('meta[name="apple-mobile-web-app-title"]', brand.name);

  const link = document.getElementById('dynamic-favicon') as HTMLLinkElement | null;
  if (link) {
    link.type = 'image/svg+xml';
    link.href = brand.favicon;
  }
  const shortcut = document.getElementById('dynamic-shortcut-icon') as HTMLLinkElement | null;
  if (shortcut) {
    shortcut.type = 'image/svg+xml';
    shortcut.href = brand.favicon;
  }
  document.documentElement.dataset.brandSeason = brand.season;
}

export function useSeasonalBrand(): SeasonalBrand {
  const [brand, setBrand] = useState<SeasonalBrand>(() => getSeasonalBrand());

  useEffect(() => {
    const sync = () => {
      const next = getSeasonalBrand();
      setBrand((prev) => (prev.season === next.season ? prev : next));
      applySeasonalDocumentMeta(next);
    };
    sync();
    // Re-check periodically in case the session crosses midnight into a new season
    const timer = window.setInterval(sync, 1000 * 60 * 30);
    return () => window.clearInterval(timer);
  }, []);

  return brand;
}
