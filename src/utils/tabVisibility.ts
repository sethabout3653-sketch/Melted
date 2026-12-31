import type { AppTab } from '../components/AppSidebar';

export const CORE_APP_TABS: readonly AppTab[] = [
  'games',
  'movies',
  'music',
  'chat',
  'assistant',
  'files',
  'notepad',
];

/** Tabs that can never be hidden or disabled from the dock/sidebar. */
export const ALWAYS_ENABLED_TABS: readonly AppTab[] = ['files', 'notepad'];

export function isAlwaysEnabledTab(tab: AppTab): boolean {
  return tab === 'files' || tab === 'notepad';
}

export function isTabVisible(tab: AppTab, disabledTabs: readonly AppTab[] = []): boolean {
  if (tab === 'tv') return false;
  if (isAlwaysEnabledTab(tab)) return true;
  return !disabledTabs.includes(tab);
}

export function getFirstVisibleTab(
  disabledTabs: readonly AppTab[] = [],
  preferred?: AppTab
): AppTab {
  const mappedPreferred = preferred === 'tv' ? 'movies' : preferred;
  if (mappedPreferred && isTabVisible(mappedPreferred, disabledTabs)) {
    return mappedPreferred;
  }
  return CORE_APP_TABS.find((t) => isTabVisible(t, disabledTabs)) || 'games';
}

export function sanitizeDisabledTabs(raw: unknown): AppTab[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(CORE_APP_TABS);
  const out: AppTab[] = [];
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      allowed.has(item) &&
      !isAlwaysEnabledTab(item as AppTab) &&
      !out.includes(item as AppTab)
    ) {
      out.push(item as AppTab);
    }
  }
  return out;
}
