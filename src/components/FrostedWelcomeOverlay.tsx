import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MagneticButton } from './aceternity';
import { AnimatedShinyText } from './magicui/animated-shiny-text';
import {
  Camera,
  Check,
  Film,
  Gamepad2,
  MessageCircle,
  MessageSquare,
  Moon,
  Music,
  Sun,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { Checkbox } from './ui/checkbox';
import {
  getStoredFrostedAccount,
  loginFrostedAccount,
  registerFrostedAccount,
  updateFrostedAccountPreferences,
  updateFrostedAccountProfile,
  validateAccountInputs,
  type FrostedAccountSession,
} from '../services/frostedAuthService';
import { ACCENT_PRESETS, BG_SOLID_PRESETS, type ThemeConfig } from '../hooks/useThemeConfig';
import { processAvatarImage, persistAvatarUrl } from '../utils/avatarUtils';
import { UserAvatar } from './UserAvatar';
import { FrostedSnowflake } from './FrostHubLogo';
import type { AppTab } from './AppSidebar';

interface FrostedWelcomeOverlayProps {
  visible: boolean;
  waitForBoot?: boolean;
  delayBeforeWelcome?: boolean;
  theme: 'light' | 'dark';
  onThemeChange: (next: 'light' | 'dark') => void;
  themeConfig: ThemeConfig;
  onUpdateThemeConfig: (partial: Partial<ThemeConfig>) => void;
  initialDefaultTab: AppTab;
  initialDisabledTabs: AppTab[];
  onSaveTabs: (defaultTab: AppTab, disabledTabs: AppTab[]) => void;
  onComplete: (session?: FrostedAccountSession) => void;
}

type SetupStep = 'black-wait' | 'welcome' | 'account' | 'theme' | 'profile' | 'tabs' | 'done-message';
type FinishPhase = 'idle' | 'white-in' | 'white-out';

const AVATAR_COLOR_OPTIONS = [
  '#0ea5e9',
  '#2563eb',
  '#6366f1',
  '#8b5cf6',
  '#10b981',
  '#f43f5e',
  '#f59e0b',
  '#64748b',
];

const ALL_TABS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'movies', label: 'Movies', icon: Film },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'tv', label: 'Live TV', icon: Tv },
  { id: 'chat', label: 'Community', icon: MessageSquare },
  { id: 'assistant', label: 'Assistant', icon: MessageCircle },
];

const DARK_BG_PRESETS = BG_SOLID_PRESETS.filter((p) => p.color !== '#fafaf9');

const BLACK_WAIT_MS = 0;
const DONE_MESSAGE_HOLD_MS = 2100;
const WHITE_FADE_IN_MS = 1000;
const WHITE_FADE_OUT_MS = 700;

export const FrostedWelcomeOverlay: React.FC<FrostedWelcomeOverlayProps> = ({
  visible,
  waitForBoot = false,
  delayBeforeWelcome = true,
  theme,
  onThemeChange,
  themeConfig,
  onUpdateThemeConfig,
  initialDefaultTab,
  initialDisabledTabs,
  onSaveTabs,
  onComplete,
}) => {
  const [step, setStep] = useState<SetupStep>(() => (delayBeforeWelcome ? 'black-wait' : 'welcome'));
  const [finishPhase, setFinishPhase] = useState<FinishPhase>('idle');
  const [revealAppUnderWhite, setRevealAppUnderWhite] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Account step state
  const [authMode, setAuthMode] = useState<'create' | 'login'>('create');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<FrostedAccountSession | null>(() => getStoredFrostedAccount());

  // Profile step state
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarColor, setAvatarColor] = useState('#0ea5e9');
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Tabs step state
  const [disabledTabs, setDisabledTabs] = useState<AppTab[]>(initialDisabledTabs);
  const [defaultTab, setDefaultTab] = useState<AppTab>(initialDefaultTab);

  const timersRef = useRef<number[]>([]);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const sessionRef = useRef<FrostedAccountSession | null>(activeSession);
  sessionRef.current = activeSession;

  const clearAllTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearAllTimers();
  }, []);

  // Reset state whenever the overlay opens freshly
  useEffect(() => {
    if (!visible) return;
    clearAllTimers();
    const existing = getStoredFrostedAccount();
    setActiveSession(existing);
    setFinishPhase('idle');
    setRevealAppUnderWhite(false);
    setAuthError(null);
    setAuthBusy(false);
    setPassword('');
    setAvatarError(null);
    setProfileBusy(false);
    setDisabledTabs(initialDisabledTabs);
    setDefaultTab(initialDefaultTab);
    setShowTermsModal(false);
    setAgreedToTerms(false);

    if (waitForBoot) {
      setStep('black-wait');
      return;
    }

    setStep('welcome');
  }, [visible, waitForBoot, delayBeforeWelcome]);

  if (!visible) return null;

  const isLightMode = theme === 'light' && step !== 'black-wait' && step !== 'welcome' && step !== 'done-message';

  const startFinishTransition = () => {
    setStep('done-message');
    // Hold the finished message without buttons, then linearly fade to white (1s),
    // then reveal the app beneath and fade out white (0.7s).
    const t1 = window.setTimeout(() => {
      setFinishPhase('white-in');

      const t2 = window.setTimeout(() => {
        setRevealAppUnderWhite(true);
        setFinishPhase('white-out');

        const t3 = window.setTimeout(() => {
          onCompleteRef.current(sessionRef.current ?? undefined);
        }, WHITE_FADE_OUT_MS);
        timersRef.current.push(t3);
      }, WHITE_FADE_IN_MS);
      timersRef.current.push(t2);
    }, DONE_MESSAGE_HOLD_MS);
    timersRef.current.push(t1);
  };

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError(null);

    try {
      const { cleanUsername } = validateAccountInputs(username, password);
      const session =
        authMode === 'create'
          ? await registerFrostedAccount(cleanUsername, password)
          : await loginFrostedAccount(cleanUsername, password);

      setActiveSession(session);
      sessionRef.current = session;
      setDisplayName(session.displayName || session.username);
      setAvatarUrl(session.avatarUrl || '');
      setAvatarColor(session.avatarColor || '#0ea5e9');

      // Apply any saved preferences synced from another device
      const prefs = session.preferences;
      if (prefs) {
        if (prefs.theme === 'light' || prefs.theme === 'dark') {
          onThemeChange(prefs.theme);
        }
        if (prefs.themeConfig && typeof prefs.themeConfig === 'object') {
          onUpdateThemeConfig(prefs.themeConfig as Partial<ThemeConfig>);
        }
        if (prefs.defaultTab || Array.isArray(prefs.disabledTabs)) {
          const validTabIds = new Set<AppTab>(ALL_TABS.map((t) => t.id));
          const restoredDisabled = Array.isArray(prefs.disabledTabs)
            ? (prefs.disabledTabs.filter((id): id is AppTab => validTabIds.has(id as AppTab)))
            : disabledTabs;
          const restoredDefault: AppTab =
            prefs.defaultTab && validTabIds.has(prefs.defaultTab as AppTab) && !restoredDisabled.includes(prefs.defaultTab as AppTab)
              ? (prefs.defaultTab as AppTab)
              : ALL_TABS.find((t) => !restoredDisabled.includes(t.id))?.id || 'games';
          setDisabledTabs(restoredDisabled);
          setDefaultTab(restoredDefault);
          onSaveTabs(restoredDefault, restoredDisabled);
        }
      }

      setAuthBusy(false);

      // Returning account that already completed setup on another device jumps straight in
      if (authMode === 'login' && prefs?.setupCompleted) {
        startFinishTransition();
        return;
      }

      setStep('theme');
    } catch (err: any) {
      setAuthError(err?.message || 'Could not save account. Please try again.');
      setAuthBusy(false);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarError(null);
    try {
      const dataUrl = await processAvatarImage(file, 192);
      setAvatarUrl(dataUrl);
    } catch (err: any) {
      setAvatarError(err?.message || 'Could not load that image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleProfileContinue = async () => {
    if (profileBusy) return;
    setProfileBusy(true);
    const chosenDisplayName = displayName.trim() || activeSession?.username || username.trim() || 'Player';
    persistAvatarUrl(avatarUrl);
    try {
      const updated = await updateFrostedAccountProfile({
        displayName: chosenDisplayName,
        avatarUrl,
        avatarColor,
      });
      if (updated) {
        setActiveSession(updated);
      }
    } catch {
      // Keep local updates even if remote sync fails
    }
    setProfileBusy(false);
    setStep('tabs');
  };

  const toggleTab = (tabId: AppTab) => {
    const isCurrentlyDisabled = disabledTabs.includes(tabId);
    if (isCurrentlyDisabled) {
      setDisabledTabs((prev) => prev.filter((t) => t !== tabId));
      return;
    }
    // Always keep at least one tab enabled
    if (disabledTabs.length >= ALL_TABS.length - 1) return;
    const nextDisabled = [...disabledTabs, tabId];
    setDisabledTabs(nextDisabled);
    if (defaultTab === tabId) {
      const firstEnabled = ALL_TABS.find((t) => !nextDisabled.includes(t.id))?.id || 'games';
      setDefaultTab(firstEnabled);
    }
  };

  const handleFinished = () => {
    let finalDisabled = disabledTabs;
    if (finalDisabled.includes(defaultTab)) {
      finalDisabled = finalDisabled.filter((t) => t !== defaultTab);
    }
    onSaveTabs(defaultTab, finalDisabled);
    void updateFrostedAccountPreferences({
      theme,
      themeConfig,
      defaultTab,
      disabledTabs: finalDisabled,
      setupCompleted: true,
    }).then((updated) => {
      if (updated) {
        setActiveSession(updated);
        sessionRef.current = updated;
      }
    });
    startFinishTransition();
  };

  const handleUsername = activeSession?.username || username.trim() || 'user';

  const surfaceBgClass =
    step === 'black-wait' || step === 'welcome' || step === 'done-message'
      ? 'bg-black text-white'
      : isLightMode
        ? 'bg-[#f8fafc] text-slate-900'
        : 'bg-black text-white';

  const inputClass = isLightMode
    ? 'w-full h-11 rounded-lg bg-white border border-slate-300 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-[var(--brand-blue)] focus:ring-2 focus:ring-[var(--brand-blue)]/20 disabled:opacity-50'
    : 'w-full h-11 rounded-lg bg-white/[0.06] border border-white/15 px-3.5 text-sm text-white placeholder:text-white/40 outline-none transition-colors focus:border-[var(--brand-blue)] focus:bg-white/[0.09] focus:ring-2 focus:ring-[var(--brand-blue)]/20 disabled:opacity-50';

  const primaryBtnClass =
    'press inline-flex items-center justify-center h-10 px-6 rounded-md text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0';

  const secondaryBtnClass = isLightMode
    ? 'press inline-flex items-center justify-center h-10 px-4 rounded-md text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer whitespace-nowrap shrink-0'
    : 'press inline-flex items-center justify-center h-10 px-4 rounded-md text-sm font-medium text-white/65 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap shrink-0';

  return (
    <div className="fixed inset-0 z-[99990] select-none pointer-events-auto">
      {/* Main Setup Stage */}
      {!revealAppUnderWhite && (
        <div
          className={`fixed inset-0 flex items-center justify-center p-6 overflow-y-auto transition-colors duration-300 ${surfaceBgClass}`}
          style={
            !isLightMode && (step === 'theme' || step === 'profile' || step === 'tabs') && themeConfig.bgSolidColor
              ? { backgroundColor: themeConfig.bgSolidColor }
              : undefined
          }
        >
          <AnimatePresence mode="wait">
            {step === 'black-wait' && (
              <motion.div
                key="step-black-wait"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="w-full h-full"
              />
            )}

            {step === 'welcome' && (
              <motion.div
                key="step-welcome"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center text-center max-w-md w-full"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, rotate: -10 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="mb-7 text-white"
                >
                  <FrostedSnowflake className="w-16 h-16 text-white" strokeWidthScale={1} />
                </motion.div>

                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white mb-7">
                  <AnimatedShinyText className="from-white via-sky-200 to-white">
                    Welcome to Frosted
                  </AnimatedShinyText>
                </h1>

                <label className="group flex items-center justify-center gap-2.5 text-sm text-white/75 hover:text-white transition-colors mb-6 cursor-pointer select-none">
                  <Checkbox
                    id="welcome-agree-terms"
                    checked={agreedToTerms}
                    onCheckedChange={(checked) => setAgreedToTerms(Boolean(checked))}
                    className="size-[18px] rounded-[5px] border-white/30 bg-white/[0.04] hover:border-white/55"
                  />
                  <span>
                    I agree to the{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setShowTermsModal(true);
                      }}
                      className="text-white underline underline-offset-4 decoration-white/40 hover:decoration-white transition-colors cursor-pointer"
                    >
                      terms and conditions
                    </button>
                  </span>
                </label>

                <MagneticButton
                  type="button"
                  disabled={!agreedToTerms}
                  onClick={() => {
                    if (!agreedToTerms) return;
                    try {
                      localStorage.setItem('frosthub_terms_accepted', '1');
                    } catch {}
                    setStep('account');
                  }}
                  className={`${primaryBtnClass} bg-white text-black hover:bg-white/90 min-w-[140px]`}
                >
                  Continue
                </MagneticButton>
              </motion.div>
            )}

            {step === 'account' && (
              <motion.div
                key="step-account"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-sm"
              >
                <div className="mb-7 text-center">
                  <h2 className="text-2xl font-semibold tracking-tight text-white">
                    {authMode === 'create' ? 'Create your account' : 'Sign in to Frosted'}
                  </h2>
                  <p className="text-sm text-white/55 mt-1.5">
                    {authMode === 'create'
                      ? 'Pick a username and password to get started.'
                      : 'Enter your username and password.'}
                  </p>
                </div>

                <form onSubmit={handleAccountSubmit} className="space-y-3" noValidate>
                  <div>
                    <label htmlFor="setup-username" className="block text-xs font-medium text-white/70 mb-1.5">
                      Username
                    </label>
                    <input
                      id="setup-username"
                      type="text"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        setAuthError(null);
                      }}
                      placeholder="username"
                      autoComplete="username"
                      disabled={authBusy}
                      autoFocus
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="setup-password" className="block text-xs font-medium text-white/70 mb-1.5">
                      Password
                    </label>
                    <input
                      id="setup-password"
                      type="password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setAuthError(null);
                      }}
                      placeholder="At least 4 characters"
                      autoComplete={authMode === 'create' ? 'new-password' : 'current-password'}
                      disabled={authBusy}
                      className={inputClass}
                    />
                  </div>

                  {authError && (
                    <p aria-live="polite" className="text-xs text-rose-300 pt-1">
                      {authError}
                    </p>
                  )}

                  <div className="pt-4 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setStep('welcome')}
                      disabled={authBusy}
                      className={secondaryBtnClass}
                    >
                      Back
                    </button>
                    <MagneticButton
                      type="submit"
                      disabled={authBusy}
                      className={`${primaryBtnClass} bg-white text-black hover:bg-white/90`}
                    >
                      {authBusy ? 'Please wait…' : 'Continue'}
                    </MagneticButton>
                  </div>
                </form>

                <div className="mt-6 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode((prev) => (prev === 'create' ? 'login' : 'create'));
                      setAuthError(null);
                    }}
                    className="text-xs text-white/55 hover:text-white transition-colors cursor-pointer"
                  >
                    {authMode === 'create'
                      ? 'Already have an account? Sign in'
                      : 'Need a new account? Create one'}
                  </button>
                </div>
              </motion.div>
            )}

            {step === 'theme' && (
              <motion.div
                key="step-theme"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-md"
              >
                <div className="mb-7 text-center">
                  <h2 className={`text-2xl font-semibold tracking-tight ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                    Choose your theme
                  </h2>
                  <p className={`text-sm mt-1.5 ${isLightMode ? 'text-slate-500' : 'text-white/55'}`}>
                    You can change this anytime in settings.
                  </p>
                </div>

                {/* Light / Dark */}
                <div className="grid grid-cols-2 gap-2.5 mb-6">
                  <button
                    type="button"
                    onClick={() => onThemeChange('dark')}
                    className={`press flex items-center justify-center gap-2.5 h-12 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                      theme === 'dark'
                        ? 'border-[var(--brand-blue)] bg-[var(--brand-blue)]/15 text-white'
                        : isLightMode
                          ? 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          : 'border-white/15 bg-white/[0.04] text-white/70 hover:border-white/30'
                    }`}
                  >
                    <Moon className="w-4 h-4" />
                    <span>Dark</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onThemeChange('light')}
                    className={`press flex items-center justify-center gap-2.5 h-12 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                      theme === 'light'
                        ? 'border-[var(--brand-blue)] bg-[var(--brand-blue)]/15 text-slate-900'
                        : isLightMode
                          ? 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          : 'border-white/15 bg-white/[0.04] text-white/70 hover:border-white/30'
                    }`}
                  >
                    <Sun className="w-4 h-4" />
                    <span>Light</span>
                  </button>
                </div>

                {/* Accent colors */}
                <div className="mb-6">
                  <div className={`text-xs font-medium mb-2.5 ${isLightMode ? 'text-slate-600' : 'text-white/65'}`}>
                    Accent color
                  </div>
                  <div className="grid grid-cols-5 gap-2.5">
                    {ACCENT_PRESETS.map((preset) => {
                      const active = themeConfig.accentColor.toLowerCase() === preset.color.toLowerCase();
                      return (
                        <button
                          key={preset.color}
                          type="button"
                          onClick={() =>
                            onUpdateThemeConfig({
                              accentColor: preset.color,
                              accentHover: preset.hover,
                              accentGlow: preset.glow,
                            })
                          }
                          title={preset.name}
                          aria-label={preset.name}
                          className={`press h-10 rounded-lg flex items-center justify-center transition-transform cursor-pointer border ${
                            active
                              ? isLightMode
                                ? 'border-slate-900 scale-[1.03]'
                                : 'border-white scale-[1.03]'
                              : 'border-transparent hover:scale-[1.03]'
                          }`}
                          style={{ backgroundColor: preset.color }}
                        >
                          {active && <Check className="w-4 h-4 text-white drop-shadow" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Background tone (dark mode) */}
                {theme === 'dark' && (
                  <div className="mb-7">
                    <div className="text-xs font-medium text-white/65 mb-2.5">Background</div>
                    <div className="grid grid-cols-4 gap-2">
                      {DARK_BG_PRESETS.map((bg) => {
                        const active = themeConfig.bgSolidColor.toLowerCase() === bg.color.toLowerCase();
                        return (
                          <button
                            key={bg.color}
                            type="button"
                            onClick={() => onUpdateThemeConfig({ bgMode: 'solid', bgSolidColor: bg.color })}
                            title={bg.name}
                            className={`press h-9 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                              active
                                ? 'border-white'
                                : 'border-white/15 hover:border-white/35'
                            }`}
                            style={{ backgroundColor: bg.color }}
                          >
                            {active && <Check className="w-3.5 h-3.5 text-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('account')}
                    className={secondaryBtnClass}
                  >
                    Back
                  </button>
                  <MagneticButton
                    type="button"
                    onClick={() => setStep('profile')}
                    className={`${primaryBtnClass} text-white hover:opacity-90`}
                    style={{ backgroundColor: 'var(--brand-blue)' }}
                  >
                    Continue
                  </MagneticButton>
                </div>
              </motion.div>
            )}

            {step === 'profile' && (
              <motion.div
                key="step-profile"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-sm"
              >
                <div className="mb-7 text-center">
                  <h2 className={`text-2xl font-semibold tracking-tight ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                    Set up your profile
                  </h2>
                  <p className={`text-sm mt-1.5 ${isLightMode ? 'text-slate-500' : 'text-white/55'}`}>
                    This is how you appear to yourself and others.
                  </p>
                </div>

                {/* Live avatar & identity preview */}
                <div className="flex flex-col items-center mb-6">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Upload profile picture"
                      className="press rounded-2xl overflow-hidden cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]"
                    >
                      <UserAvatar
                        username={displayName.trim() || handleUsername}
                        avatarColor={avatarColor}
                        avatarUrl={avatarUrl}
                        sizeClass="w-20 h-20 text-xl"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Choose profile picture"
                      className="press absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full flex items-center justify-center text-white border-2 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--brand-blue)',
                        borderColor: isLightMode ? '#f8fafc' : themeConfig.bgSolidColor || '#000000',
                      }}
                    >
                      <Camera className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFileChange}
                    className="hidden"
                  />

                  <div className="mt-3 text-center">
                    <div className={`text-base font-semibold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                      {displayName.trim() || handleUsername}
                    </div>
                    <div className={`text-xs mt-0.5 ${isLightMode ? 'text-slate-500' : 'text-white/50'}`}>
                      @{handleUsername}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-3.5">
                    {AVATAR_COLOR_OPTIONS.map((c) => {
                      const active = !avatarUrl && avatarColor.toLowerCase() === c.toLowerCase();
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setAvatarUrl('');
                            setAvatarColor(c);
                          }}
                          aria-label={`Choose color ${c}`}
                          className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                            active
                              ? isLightMode
                                ? 'scale-125 ring-2 ring-slate-900 ring-offset-1'
                                : 'scale-125 ring-2 ring-white ring-offset-1 ring-offset-black'
                              : 'hover:scale-110'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      );
                    })}
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl('')}
                        aria-label="Remove profile picture"
                        title="Remove photo"
                        className={`ml-1 p-1 rounded cursor-pointer ${
                          isLightMode
                            ? 'text-slate-500 hover:text-rose-600'
                            : 'text-white/50 hover:text-rose-300'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {avatarError && (
                    <p className="text-xs text-rose-400 mt-2">{avatarError}</p>
                  )}
                </div>

                {/* Display name + locked username */}
                <div className="space-y-3 mb-7">
                  <div>
                    <label
                      htmlFor="setup-display-name"
                      className={`block text-xs font-medium mb-1.5 ${isLightMode ? 'text-slate-600' : 'text-white/70'}`}
                    >
                      Display name
                    </label>
                    <input
                      id="setup-display-name"
                      type="text"
                      maxLength={32}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={handleUsername}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setup-locked-username"
                      className={`block text-xs font-medium mb-1.5 ${isLightMode ? 'text-slate-600' : 'text-white/70'}`}
                    >
                      Username
                    </label>
                    <input
                      id="setup-locked-username"
                      type="text"
                      value={`@${handleUsername}`}
                      readOnly
                      className={`${inputClass} opacity-65 cursor-default`}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('theme')}
                    disabled={profileBusy}
                    className={secondaryBtnClass}
                  >
                    Back
                  </button>
                  <MagneticButton
                    type="button"
                    onClick={handleProfileContinue}
                    disabled={profileBusy}
                    className={`${primaryBtnClass} text-white hover:opacity-90`}
                    style={{ backgroundColor: 'var(--brand-blue)' }}
                  >
                    {profileBusy ? 'Saving…' : 'Continue'}
                  </MagneticButton>
                </div>
              </motion.div>
            )}

            {step === 'tabs' && (
              <motion.div
                key="step-tabs"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-md"
              >
                <div className="mb-7 text-center">
                  <h2 className={`text-2xl font-semibold tracking-tight ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                    Pick your tabs
                  </h2>
                  <p className={`text-sm mt-1.5 ${isLightMode ? 'text-slate-500' : 'text-white/55'}`}>
                    Only keep the tabs you need.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 mb-5">
                  {ALL_TABS.map(({ id, label, icon: Icon }) => {
                    const enabled = !disabledTabs.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleTab(id)}
                        className={`press flex items-center justify-between gap-2 px-3.5 py-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          enabled
                            ? 'border-[var(--brand-blue)] bg-[var(--brand-blue)]/10'
                            : isLightMode
                              ? 'border-slate-200 bg-white/60 opacity-55 hover:opacity-85'
                              : 'border-white/10 bg-white/[0.02] opacity-50 hover:opacity-80'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              enabled
                                ? 'text-[var(--brand-blue)]'
                                : isLightMode
                                  ? 'text-slate-400'
                                  : 'text-white/50'
                            }`}
                          />
                          <span
                            className={`text-sm font-medium truncate ${
                              isLightMode ? 'text-slate-900' : 'text-white'
                            }`}
                          >
                            {label}
                          </span>
                        </span>
                        <span
                          className={`w-4 h-4 rounded-sm flex items-center justify-center border shrink-0 ${
                            enabled
                              ? 'bg-[var(--brand-blue)] border-[var(--brand-blue)] text-white'
                              : isLightMode
                                ? 'border-slate-300'
                                : 'border-white/25'
                          }`}
                        >
                          {enabled && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Starting tab selector */}
                <div className="mb-7">
                  <div className={`text-xs font-medium mb-2 ${isLightMode ? 'text-slate-600' : 'text-white/65'}`}>
                    Open on startup
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_TABS.filter((t) => !disabledTabs.includes(t.id)).map((t) => {
                      const active = defaultTab === t.id;
                      return (
                        <button
                          key={`start-${t.id}`}
                          type="button"
                          onClick={() => setDefaultTab(t.id)}
                          className={`press px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--brand-blue)] border-[var(--brand-blue)] text-white'
                              : isLightMode
                                ? 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                : 'bg-white/[0.04] border-white/10 text-white/65 hover:border-white/25'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('profile')}
                    className={secondaryBtnClass}
                  >
                    Back
                  </button>
                  <MagneticButton
                    type="button"
                    onClick={handleFinished}
                    className={`${primaryBtnClass} text-white hover:opacity-90`}
                    style={{ backgroundColor: 'var(--brand-blue)' }}
                  >
                    Finished
                  </MagneticButton>
                </div>
              </motion.div>
            )}

            {step === 'done-message' && (
              <motion.div
                key="step-done"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="text-center max-w-md px-4"
              >
                <p className="text-2xl sm:text-3xl font-medium tracking-tight text-white leading-snug">
                  You&apos;re all set. Enjoy Frosted.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Terms and Conditions Modal */}
      <AnimatePresence>
        {showTermsModal && (
          <motion.div
            key="terms-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setShowTermsModal(false)}
            className="fixed inset-0 z-[99995] bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <motion.div
              key="terms-modal-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="frosted-terms-title"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-white/15 bg-zinc-950/95 text-white shadow-2xl p-6"
            >
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 id="frosted-terms-title" className="text-lg font-semibold tracking-tight">
                  Terms and Conditions
                </h2>
                <button
                  type="button"
                  onClick={() => setShowTermsModal(false)}
                  aria-label="Close terms"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-sm text-white/70 leading-relaxed max-h-[55vh] overflow-y-auto pr-1">
                <p>
                  By using Frosted, you agree to use its games, media, chat, and workspace tools respectfully and in compliance with applicable laws.
                </p>
                <p>
                  You are responsible for keeping your account credentials secure and for any content or messages you share in community channels and voice rooms.
                </p>
                <p>
                  Third-party streams, embeds, and external media are provided by their respective sources and may change or become unavailable without notice.
                </p>
                <p>
                  Harassment, abuse, or attempts to disrupt the service may result in moderation action or loss of access.
                </p>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowTermsModal(false)}
                  className={secondaryBtnClass}
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAgreedToTerms(true);
                    setShowTermsModal(false);
                  }}
                  className={`${primaryBtnClass} bg-white text-black hover:bg-white/90`}
                >
                  Agree
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* White transition layer: linearly fades in (1s), then fades out to reveal the app (0.7s) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-white pointer-events-none"
        style={{
          opacity: finishPhase === 'white-in' ? 1 : 0,
          transitionProperty: 'opacity',
          transitionDuration: finishPhase === 'white-in' ? '1000ms' : '700ms',
          transitionTimingFunction: finishPhase === 'white-in' ? 'linear' : 'ease-out',
        }}
      />
    </div>
  );
};
