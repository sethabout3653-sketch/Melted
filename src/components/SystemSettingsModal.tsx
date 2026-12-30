import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  GENIE_RESTORE_EASE,
  computeGenieFrame,
  computeGenieMetrics,
  getVisibleDockIconRect,
} from '../utils/genieAnimation';
import {
  Check,
  FileText,
  Film,
  FolderOpen,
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
  Smartphone,
  Sun,
  Tv,
  Type,
  Upload,
  User,
  Waves,
  X,
} from 'lucide-react';
import type { AppTab } from './AppSidebar';
import { UserAvatar } from './UserAvatar';
import { processAvatarImage, persistAvatarUrl } from '../utils/avatarUtils';
import {
  getStoredFrostedAccount,
  updateFrostedAccountProfile,
  type FrostedAccountSession,
} from '../services/frostedAuthService';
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
import { PlaceholdersAndVanishInput } from './ui/placeholders-and-vanish-input';
import DrapeBackground from './ui/drape-background';
import { Slider } from './animate-ui';
import { GooeyTabs } from './animata';
import { BorderBeam } from './magicui/border-beam';

export type SettingsSectionId =
  | 'profile'
  | 'general'
  | 'appearance'
  | 'wallpaper'
  | 'typography'
  | 'cloaking';

interface SystemSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: SettingsSectionId;
  // Profile
  frostedAccount?: FrostedAccountSession | null;
  onProfileUpdated?: (profile: { username: string; avatarColor: string; avatarUrl: string }) => void;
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
  mobileMode?: boolean;
  onToggleMobileMode?: (enabled: boolean) => void;
}

const SECTION_ITEMS: {
  id: SettingsSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeClass: string;
  keywords: string;
}[] = [
  {
    id: 'profile',
    label: 'Profile',
    icon: User,
    badgeClass: 'bg-sky-500 text-white',
    keywords: 'profile account username name avatar picture photo color customize pfp',
  },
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
  { id: 'files', label: 'Files', icon: FolderOpen, description: 'File explorer, uploads, and downloads' },
  { id: 'notepad', label: 'Notepad', icon: FileText, description: 'Plain text editor saved to Files' },
  { id: 'tv', label: 'Live TV', icon: Tv, description: 'Live channels and guide' },
  { id: 'chat', label: 'Community', icon: MessageSquare, description: 'Chat rooms and voice channels' },
  { id: 'assistant', label: 'Assistant', icon: MessageCircle, description: 'Chat helper and tools' },
];

const PROFILE_COLOR_PRESETS = [
  '#0066ff',
  '#3b82f6',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#ef4444',
];

function readActiveProfileDraft(account?: FrostedAccountSession | null) {
  const session = account ?? getStoredFrostedAccount();
  let storedName = '';
  let storedColor = '';
  let storedAvatar = '';
  try {
    storedName = localStorage.getItem('frosthub_chat_username') || '';
    storedColor = localStorage.getItem('frosthub_chat_usercolor') || '';
    storedAvatar = localStorage.getItem('frosthub_chat_avatar_url') || '';
  } catch {}
  return {
    name: session?.displayName || session?.username || storedName || 'Player',
    color: session?.avatarColor || storedColor || '#0066ff',
    avatarUrl: session?.avatarUrl !== undefined ? session.avatarUrl : storedAvatar,
  };
}

export const SystemSettingsModal: React.FC<SystemSettingsModalProps> = ({
  isOpen,
  onClose,
  initialSection = 'appearance',
  frostedAccount,
  onProfileUpdated,
  config,
  onUpdateConfig,
  onResetTheme,
  theme,
  onToggleTheme,
  cloak,
  currentTab,
  disabledTabs,
  onSavePreferences,
  mobileMode = false,
  onToggleMobileMode,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(initialSection);
  const [searchTerm, setSearchTerm] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customFavicon, setCustomFavicon] = useState('');
  const [showColorWheel, setShowColorWheel] = useState(false);
  const [defaultTab, setDefaultTab] = useState<AppTab>(currentTab);
  const [localDisabled, setLocalDisabled] = useState<AppTab[]>(disabledTabs);
  const [profileName, setProfileName] = useState(() => readActiveProfileDraft(frostedAccount).name);
  const [profileColor, setProfileColor] = useState(() => readActiveProfileDraft(frostedAccount).color);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(() => readActiveProfileDraft(frostedAccount).avatarUrl);
  const [profileBusy, setProfileBusy] = useState(false);
  const [avatarProcessing, setAvatarProcessing] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSavedAt, setProfileSavedAt] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const profileAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const settingsPanelRef = useRef<HTMLDivElement | null>(null);
  const settingsGenieRafRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      if (settingsGenieRafRef.current !== null) {
        cancelAnimationFrame(settingsGenieRafRef.current);
        settingsGenieRafRef.current = null;
      }
      return;
    }

    const el = settingsPanelRef.current;
    if (!el) return;

    if (settingsGenieRafRef.current !== null) {
      cancelAnimationFrame(settingsGenieRafRef.current);
      settingsGenieRafRef.current = null;
    }

    // Clear prior inline transforms before measuring the resting rectangle
    el.style.clipPath = 'none';
    el.style.transform = 'translate3d(0px, 0px, 0px) scale(1, 1)';
    el.style.opacity = '1';

    const winRect = el.getBoundingClientRect();
    const dockRect = getVisibleDockIconRect('settings');
    const metrics = computeGenieMetrics(winRect, dockRect);

    const applyFrame = (p: number) => {
      const frame = computeGenieFrame(p, metrics);
      el.style.clipPath = frame.clipPath;
      el.style.transform = frame.transform;
      el.style.opacity = frame.opacity;
    };

    const duration = 480;
    const startTime = performance.now();
    applyFrame(1);

    const tick = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / duration);
      const eased = GENIE_RESTORE_EASE(rawT);
      applyFrame(1 - eased);
      if (rawT < 1) {
        settingsGenieRafRef.current = requestAnimationFrame(tick);
      } else {
        settingsGenieRafRef.current = null;
        el.style.clipPath = 'none';
        el.style.transform = '';
        el.style.opacity = '';
      }
    };

    settingsGenieRafRef.current = requestAnimationFrame(tick);

    return () => {
      if (settingsGenieRafRef.current !== null) {
        cancelAnimationFrame(settingsGenieRafRef.current);
        settingsGenieRafRef.current = null;
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setDefaultTab(currentTab);
      setLocalDisabled(disabledTabs);
      setActiveSection(initialSection);
      const draft = readActiveProfileDraft(frostedAccount);
      setProfileName(draft.name);
      setProfileColor(draft.color);
      setProfileAvatarUrl(draft.avatarUrl);
      setProfileError(null);
    }
  }, [isOpen, currentTab, disabledTabs, initialSection, frostedAccount]);

  useEffect(() => {
    const syncDraft = () => {
      const draft = readActiveProfileDraft(getStoredFrostedAccount());
      setProfileName(draft.name);
      setProfileColor(draft.color);
      setProfileAvatarUrl(draft.avatarUrl);
    };
    window.addEventListener('frosthub:account_updated', syncDraft);
    return () => window.removeEventListener('frosthub:account_updated', syncDraft);
  }, []);

  const handleProfileAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileError(null);
    setAvatarProcessing(true);
    try {
      const optimized = await processAvatarImage(file, 256);
      setProfileAvatarUrl(optimized);
    } catch (err: any) {
      setProfileError(err?.message || 'Could not process that image.');
    } finally {
      setAvatarProcessing(false);
      e.target.value = '';
    }
  };

  const handleSaveProfile = async () => {
    if (profileBusy || avatarProcessing) return;
    const cleanName = profileName.trim().slice(0, 32);
    if (cleanName.length < 2) {
      setProfileError('Display name must be at least 2 characters.');
      return;
    }
    const cleanColor = profileColor || '#0066ff';
    const cleanAvatarUrl = profileAvatarUrl || '';
    setProfileBusy(true);
    setProfileError(null);
    setProfileName(cleanName);

    try {
      localStorage.setItem('frosthub_chat_username', cleanName);
      localStorage.setItem('frosthub_chat_usercolor', cleanColor);
    } catch {}
    persistAvatarUrl(cleanAvatarUrl);

    try {
      if (getStoredFrostedAccount()) {
        await updateFrostedAccountProfile({
          displayName: cleanName,
          avatarUrl: cleanAvatarUrl,
          avatarColor: cleanColor,
        });
      } else {
        window.dispatchEvent(new CustomEvent('frosthub:account_updated', { detail: { session: null } }));
      }
      onProfileUpdated?.({
        username: cleanName,
        avatarColor: cleanColor,
        avatarUrl: cleanAvatarUrl,
      });
      setProfileSavedAt(Date.now());
    } catch (err: any) {
      setProfileError(err?.message || 'Could not save profile changes.');
    } finally {
      setProfileBusy(false);
    }
  };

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
    if (tabId === 'files' || tabId === 'notepad') return;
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
          className="fixed inset-0 z-[500] flex items-center justify-center p-2.5 sm:p-5 bg-black/35 dark:bg-black/55 backdrop-blur-sm"
        >
          <motion.div
            ref={settingsPanelRef}
            key="sys-settings-panel"
            role="dialog"
            aria-modal="true"
            aria-label="System Settings"
            style={{
              transformOrigin: 'center center',
              willChange: 'transform, opacity, clip-path',
            }}
            exit={{
              opacity: 0,
              scale: 0.92,
              transition: { duration: 0.15, ease: 'easeOut' },
            }}
            className="relative w-full max-w-[820px] h-[min(620px,90dvh)] rounded-2xl border border-black/15 dark:border-white/[0.12] bg-[var(--background)] text-[var(--foreground)] shadow-[0_32px_90px_-18px_rgba(0,0,0,0.45)] dark:shadow-[0_32px_90px_-18px_rgba(0,0,0,0.72)] overflow-hidden flex flex-col md:flex-row"
          >
            <BorderBeam size={160} duration={8} borderWidth={1.25} />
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
                  'Customize profile...',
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
                          className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center shrink-0 shadow-xs ${badgeClass}`}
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
            <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--background)]">
              {/* Mobile Top Header & Animated Tabs */}
              <div className="md:hidden px-4 pt-3 pb-2 border-b border-[var(--border)] space-y-2.5 shrink-0">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold tracking-tight">Settings</h2>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close Settings"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:bg-[var(--secondary)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <GooeyTabs
                  activeIndex={Math.max(0, SECTION_ITEMS.findIndex((item) => item.id === activeSection))}
                  onActiveIndexChange={(idx) => {
                    const item = SECTION_ITEMS[idx];
                    if (item) {
                      setActiveSection(item.id);
                    }
                  }}
                  className="overflow-x-auto pb-1"
                >
                  <GooeyTabs.List aria-label="Settings sections">
                    {SECTION_ITEMS.map(({ id, label, icon: Icon }, idx) => (
                      <GooeyTabs.Tab
                        key={id}
                        color={
                          [
                            'bg-blue-600',
                            'bg-purple-600',
                            'bg-pink-600',
                            'bg-sky-600',
                            'bg-emerald-600',
                            'bg-amber-600',
                          ][idx % 6]
                        }
                      >
                        <GooeyTabs.Icon>
                          <Icon />
                        </GooeyTabs.Icon>
                        <GooeyTabs.Label>{label}</GooeyTabs.Label>
                      </GooeyTabs.Tab>
                    ))}
                  </GooeyTabs.List>
                </GooeyTabs>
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
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Category Body */}
              <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 custom-scrollbar bg-[var(--background)]">
                <AnimatePresence mode="wait" initial={false}>
                  {activeSection === 'profile' && (
                    <motion.div
                      key="sec-profile"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-6"
                    >
                      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-5">
                        <div className="flex flex-col sm:flex-row items-center gap-4">
                          <input
                            ref={profileAvatarInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleProfileAvatarUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => !avatarProcessing && profileAvatarInputRef.current?.click()}
                            title="Upload profile picture"
                            className="relative group shrink-0 cursor-pointer rounded-2xl focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue)]/60"
                          >
                            <UserAvatar
                              username={profileName || 'P'}
                              avatarColor={profileColor}
                              avatarUrl={profileAvatarUrl}
                              sizeClass="w-20 h-20 text-2xl"
                            />
                            <span className="absolute inset-0 rounded-2xl bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-medium">
                              {avatarProcessing ? 'Working...' : profileAvatarUrl ? 'Change' : 'Upload'}
                            </span>
                          </button>

                          <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
                            <div>
                              <p className="text-[15px] font-semibold text-[var(--foreground)] truncate">
                                {profileName.trim() || 'Player'}
                              </p>
                              {frostedAccount?.username && (
                                <p className="text-xs text-[var(--muted-foreground)] truncate">
                                  @{frostedAccount.username}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                disabled={avatarProcessing}
                                onClick={() => profileAvatarInputRef.current?.click()}
                                className="h-8 rounded-lg text-xs"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>{avatarProcessing ? 'Processing...' : profileAvatarUrl ? 'Change photo' : 'Upload photo'}</span>
                              </Button>
                              {profileAvatarUrl && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setProfileAvatarUrl('');
                                    setProfileError(null);
                                  }}
                                  className="h-8 rounded-lg text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
                                >
                                  Remove photo
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                          <label
                            htmlFor="settings-profile-name"
                            className="text-xs font-semibold text-[var(--muted-foreground)]"
                          >
                            Display name
                          </label>
                          <input
                            id="settings-profile-name"
                            type="text"
                            maxLength={32}
                            value={profileName}
                            onChange={(e) => {
                              setProfileName(e.target.value);
                              if (profileError) setProfileError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleSaveProfile();
                            }}
                            placeholder="Enter display name..."
                            className="w-full h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] text-sm font-medium focus:outline-none focus:border-[var(--brand-blue)] transition-colors"
                          />
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                            Profile color
                          </p>
                          <div className="flex flex-wrap items-center gap-2.5">
                            {PROFILE_COLOR_PRESETS.map((color) => {
                              const selected = profileColor === color;
                              return (
                                <button
                                  key={color}
                                  type="button"
                                  aria-label={`Select color ${color}`}
                                  onClick={() => setProfileColor(color)}
                                  className={`w-8 h-8 rounded-full transition-[transform,opacity] duration-150 cursor-pointer flex items-center justify-center ${
                                    selected
                                      ? 'scale-110 ring-2 ring-offset-2 ring-offset-[var(--card)] ring-[var(--foreground)]'
                                      : 'opacity-80 hover:opacity-100 hover:scale-105'
                                  }`}
                                  style={{ backgroundColor: color }}
                                >
                                  {selected && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {profileError && (
                          <p className="text-xs font-medium text-rose-500">{profileError}</p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
                          <p className="text-xs text-[var(--muted-foreground)]">
                            Updates your name and photo across chat, messages, and sidebar everywhere.
                          </p>
                          <div className="flex items-center gap-2.5">
                            {profileSavedAt > 0 && Date.now() - profileSavedAt < 5000 && !profileBusy && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                                <Check className="w-3.5 h-3.5" />
                                Saved
                              </span>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              disabled={profileBusy || avatarProcessing}
                              onClick={() => void handleSaveProfile()}
                              className="px-4 h-9 rounded-lg"
                            >
                              {profileBusy ? 'Saving...' : 'Save profile'}
                            </Button>
                          </div>
                        </div>
                      </section>
                    </motion.div>
                  )}

                  {activeSection === 'general' && (
                    <motion.div
                      key="sec-general"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-6"
                    >
                      {onToggleMobileMode && (
                        <section className="space-y-2.5">
                          <h3 className="text-xs font-semibold text-[var(--muted-foreground)]">
                            Layout
                          </h3>
                          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-[var(--secondary)] flex items-center justify-center shrink-0">
                                <Smartphone className="w-4 h-4 text-[var(--foreground)]" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium text-[var(--foreground)] truncate">
                                  Mobile mode
                                </p>
                                <p className="text-[11.5px] text-[var(--muted-foreground)] truncate">
                                  Full-screen views with a bottom tab dock
                                </p>
                              </div>
                            </div>
                            <Switch
                              checked={mobileMode}
                              onCheckedChange={onToggleMobileMode}
                              aria-label="Toggle mobile mode"
                            />
                          </div>
                        </section>
                      )}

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
                            const locked = id === 'files' || id === 'notepad';
                            const enabled = locked || !localDisabled.includes(id);
                            const isDefault = defaultTab === id;
                            return (
                              <div
                                key={id}
                                className="flex items-center justify-between gap-3 px-4 py-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-8 h-8 rounded-full bg-[var(--secondary)] flex items-center justify-center shrink-0">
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
                                      {locked && (
                                        <span className="ml-1.5 text-[11px] font-normal text-[var(--muted-foreground)]">
                                          Always on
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
                                  disabled={isDefault || locked}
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
                            <div className="w-9 h-9 rounded-full bg-white border border-zinc-200 text-zinc-900 flex items-center justify-center shrink-0">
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
                            <div className="w-9 h-9 rounded-full bg-zinc-900 border border-white/10 text-white flex items-center justify-center shrink-0">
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
                      <div className="flex justify-center sm:justify-start">
                        <GooeyTabs
                          activeIndex={
                            config.bgMode === 'solid'
                              ? 0
                              : config.bgMode === 'gradient'
                                ? 1
                                : config.bgMode === 'image'
                                  ? 2
                                  : 3
                          }
                          onActiveIndexChange={(idx) => {
                            const mode =
                              idx === 0 ? 'solid' : idx === 1 ? 'gradient' : idx === 2 ? 'image' : 'drape';
                            onUpdateConfig({ bgMode: mode });
                          }}
                        >
                          <GooeyTabs.List aria-label="Wallpaper Style">
                            <GooeyTabs.Tab color="bg-blue-600">
                              <GooeyTabs.Icon>
                                <Sun />
                              </GooeyTabs.Icon>
                              <GooeyTabs.Label>Solid</GooeyTabs.Label>
                            </GooeyTabs.Tab>
                            <GooeyTabs.Tab color="bg-purple-600">
                              <GooeyTabs.Icon>
                                <Palette />
                              </GooeyTabs.Icon>
                              <GooeyTabs.Label>Gradient</GooeyTabs.Label>
                            </GooeyTabs.Tab>
                            <GooeyTabs.Tab color="bg-indigo-600">
                              <GooeyTabs.Icon>
                                <ImageIcon />
                              </GooeyTabs.Icon>
                              <GooeyTabs.Label>Wallpaper</GooeyTabs.Label>
                            </GooeyTabs.Tab>
                            <GooeyTabs.Tab color="bg-teal-600">
                              <GooeyTabs.Icon>
                                <Waves />
                              </GooeyTabs.Icon>
                              <GooeyTabs.Label>Drape</GooeyTabs.Label>
                            </GooeyTabs.Tab>
                          </GooeyTabs.List>
                        </GooeyTabs>
                      </div>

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
                                    loading="eager"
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

                          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3.5">
                            <Slider.Root
                              min={0}
                              max={20}
                              step={1}
                              value={config.bgBlur}
                              onValueChange={(val) => onUpdateConfig({ bgBlur: val })}
                            >
                              <div className="flex items-center justify-between text-xs">
                                <Slider.Label className="text-[var(--muted-foreground)] font-medium">
                                  Blur
                                </Slider.Label>
                                <span className="tabular-nums font-medium">{config.bgBlur}px</span>
                              </div>
                              <Slider.Control>
                                <Slider.Track>
                                  <Slider.Indicator />
                                  <Slider.Thumb aria-label="Wallpaper blur" />
                                </Slider.Track>
                              </Slider.Control>
                            </Slider.Root>

                            <Slider.Root
                              min={0}
                              max={95}
                              step={5}
                              value={Math.round(config.bgOverlayOpacity * 100)}
                              onValueChange={(pct) =>
                                onUpdateConfig({ bgOverlayOpacity: Number((pct / 100).toFixed(2)) })
                              }
                            >
                              <div className="flex items-center justify-between text-xs">
                                <Slider.Label className="text-[var(--muted-foreground)] font-medium">
                                  Dimming
                                </Slider.Label>
                                <span className="tabular-nums font-medium">
                                  {Math.round(config.bgOverlayOpacity * 100)}%
                                </span>
                              </div>
                              <Slider.Control>
                                <Slider.Track>
                                  <Slider.Indicator />
                                  <Slider.Thumb aria-label="Wallpaper dimming" />
                                </Slider.Track>
                              </Slider.Control>
                            </Slider.Root>
                          </div>
                        </div>
                      )}

                      {config.bgMode === 'drape' && (
                        <div className="space-y-4">
                          <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                            <DrapeBackground
                              className="!min-h-0 h-44 w-full"
                              interactive={false}
                              wind={1}
                            >
                              {null}
                            </DrapeBackground>
                          </div>
                          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-2">
                            <div className="flex items-center gap-2">
                              <Waves className="w-4 h-4 text-[var(--brand-blue)]" />
                              <p className="text-sm font-semibold text-[var(--foreground)]">
                                Drape curtain
                              </p>
                            </div>
                            <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
                              A live pleated curtain hangs across your desktop and sways in a soft breeze.
                              Sweep your cursor through the fabric to push it, or grab a fold and pull it
                              around. It follows light and dark mode automatically.
                            </p>
                            <p className="text-[11px] leading-relaxed text-[var(--muted-foreground)]">
                              The cloth settles quietly on its own. With reduced motion or Performance
                              Lite enabled, it hangs still and leaves the desktop pointer alone.
                            </p>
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
                              <div className="w-9 h-9 rounded-full bg-[var(--secondary)] flex items-center justify-center shrink-0 overflow-hidden">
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
                {activeSection === 'profile' ? (
                  <span className="text-xs text-[var(--muted-foreground)]">
                    Changes sync live to everyone in chat
                  </span>
                ) : (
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
                )}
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
