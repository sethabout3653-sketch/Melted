import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, User, Lock } from 'lucide-react';
import {
  continueAsGuest,
  getStoredFrostedAccount,
  loginFrostedAccount,
  registerFrostedAccount,
  validateAccountInputs,
  type FrostedAccountSession,
} from '../services/frostedAuthService';

interface FrostedWelcomeOverlayProps {
  visible: boolean;
  onComplete: (session?: FrostedAccountSession) => void;
}

const BRANCH_ANGLES = [0, 60, 120, 180, 240, 300];

/**
 * Welcome screen. First-time guests see "Welcome to Frosted" with a
 * username/password form (create account or sign in) plus a guest entry
 * option. Returning users (an existing session) skip this entirely via
 * App gating; when reopened from the sidebar it defaults to sign-in.
 */
export const FrostedWelcomeOverlay: React.FC<FrostedWelcomeOverlayProps> = ({
  visible,
  onComplete,
}) => {
  const existingSession = getStoredFrostedAccount();
  const [mode, setMode] = useState<'create' | 'login'>(existingSession ? 'login' : 'create');
  const [username, setUsername] = useState(existingSession?.username || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exiting, setExiting] = useState(false);

  if (!visible) return null;

  const finish = (session?: FrostedAccountSession) => {
    setExiting(true);
    window.setTimeout(() => {
      onComplete(session);
    }, 420);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // Both fields empty = just enter (guest).
    if (!username.trim() && !password) {
      finish(continueAsGuest());
      return;
    }
    setBusy(true);
    setError(null);
    try {
      validateAccountInputs(username, password);
      const session =
        mode === 'create'
          ? await registerFrostedAccount(username, password)
          : await loginFrostedAccount(username, password);
      finish(session);
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  const handleGuest = () => {
    if (busy) return;
    finish(continueAsGuest());
  };

  // Deliberately does NOT mark onboarding complete: guests who skip see
  // the welcome (and account form) again next visit until they enter.
  const handleSkip = () => {
    if (busy) return;
    finish(undefined);
  };

  const inputClass =
    'w-full rounded-xl bg-white/[0.06] border border-white/10 px-4 py-3 pl-11 text-sm sm:text-base text-white placeholder:text-slate-500 outline-none transition focus:border-cyan-300/50 focus:bg-white/[0.09] focus:ring-2 focus:ring-cyan-400/20 disabled:opacity-50';

  return (
    <div
      className={`fixed inset-0 z-[9990] flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-[#03050a] text-white select-none transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle organic atmospheric lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(8, 145, 178, 0.16) 0%, rgba(148, 210, 226, 0.04) 30%, rgba(0, 0, 0, 0) 68%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md">
        <motion.div
          key="welcome-step"
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center text-center px-4 py-6"
        >
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center shadow-[0_16px_48px_-12px_rgba(8,145,178,0.45)] mb-7">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 64 64"
              className="w-10 h-10 sm:w-12 sm:h-12"
              fill="none"
              stroke="#ffffff"
              strokeWidth="5.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {BRANCH_ANGLES.map((angle) => (
                <g key={angle} transform={`rotate(${angle} 32 32)`}>
                  <line x1="32" y1="32" x2="32" y2="5" />
                  <line x1="32" y1="13" x2="25" y2="6" />
                  <line x1="32" y1="13" x2="39" y2="6" />
                  <line x1="32" y1="21" x2="26.5" y2="15.5" />
                  <line x1="32" y1="21" x2="37.5" y2="15.5" />
                </g>
              ))}
            </svg>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-3">
            Welcome to Frosted
          </h1>
          <p className="text-sm sm:text-base text-slate-300/85 max-w-sm leading-relaxed mb-8">
            {existingSession
              ? `Signed in as ${existingSession.username}. Sign in with a different account, or jump back in below.`
              : 'Games, movies, TV, music and chat — everything in one cozy place. Pick a username to make it yours, or enter as guest.'}
          </p>

          <form onSubmit={handleSubmit} className="w-full max-w-[340px] flex flex-col gap-3" noValidate>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-400 pointer-events-none" />
              <input
                id="frosted-welcome-username"
                type="text"
                value={username}
                onChange={(e) => { setUsername(e.target.value); setError(null); }}
                placeholder="Username"
                autoComplete="username"
                disabled={busy}
                className={inputClass}
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-400 pointer-events-none" />
              <input
                id="frosted-welcome-password"
                type="password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(null); }}
                placeholder="Password"
                autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
                disabled={busy}
                className={inputClass}
              />
            </div>

            {error && (
              <p aria-live="polite" className="text-xs sm:text-sm text-rose-300 bg-rose-500/10 border border-rose-400/20 rounded-xl px-3.5 py-2.5 text-left">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="group inline-flex items-center justify-center gap-2.5 w-full px-6 py-3.5 rounded-2xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white text-sm sm:text-base font-semibold shadow-[0_12px_32px_-8px_rgba(8,145,178,0.65)] transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer disabled:opacity-60 disabled:pointer-events-none mt-1"
            >
              <span>{busy ? 'One moment…' : mode === 'create' ? 'Create account & Enter' : 'Sign in & Enter'}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </form>

          <button
            type="button"
            onClick={() => { setMode(mode === 'create' ? 'login' : 'create'); setError(null); }}
            className="mt-4 text-xs sm:text-sm text-cyan-200/80 hover:text-cyan-100 transition-colors cursor-pointer"
          >
            {mode === 'create' ? 'Already have an account? Sign in' : 'New here? Create an account'}
          </button>

          <button
            type="button"
            onClick={handleGuest}
            disabled={busy}
            className="mt-5 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-slate-200 hover:bg-white/[0.1] hover:text-white transition cursor-pointer disabled:opacity-50"
          >
            Enter as guest
          </button>

          <button
            type="button"
            onClick={handleSkip}
            disabled={busy}
            className="mt-5 text-xs sm:text-sm text-slate-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {existingSession ? 'Close' : 'Skip for now'}
          </button>
        </motion.div>
      </div>
    </div>
  );
};
