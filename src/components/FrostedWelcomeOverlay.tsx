import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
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
 * Welcome screen, Windows-login style: plain dark background, centered
 * logo, simple username/password fields. First-time guests see it with
 * the account form; returning users (existing session) skip it entirely
 * via App gating. When reopened from the sidebar it defaults to sign-in.
 */
export const FrostedWelcomeOverlay: React.FC<FrostedWelcomeOverlayProps> = ({
  visible,
  onComplete,
}) => {
  const existingSession = getStoredFrostedAccount();
  const [mode, setMode] = useState<'create' | 'login'>(existingSession ? 'login' : 'create');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exiting, setExiting] = useState(false);

  // Reset the exit-fade whenever the overlay is reopened (sidebar button,
  // sign-out, new visit). Without this, `exiting` stays true forever and
  // the reopened overlay is stuck invisible + unclickable.
  useEffect(() => {
    if (visible) {
      setExiting(false);
      setBusy(false);
      setError(null);
      setPassword('');
    }
  }, [visible]);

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
    'w-full rounded bg-white/10 border border-white/20 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 outline-none transition focus:border-sky-300/70 focus:bg-white/[0.14] disabled:opacity-50';

  return (
    <div
      className={`fixed inset-0 z-[9990] flex items-center justify-center p-4 overflow-y-auto bg-[#0b0d12] text-white select-none transition-opacity duration-500 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ fontFamily: "'Segoe UI', system-ui, sans-serif" }}
    >
      <div className="relative z-10 w-full max-w-sm">
        <motion.div
          key="welcome-step"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="flex flex-col items-center text-center"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 64 64"
            className="w-16 h-16 mb-6"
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

          <h1 className="text-2xl font-semibold text-white mb-2">Welcome to Frosted</h1>
          <p className="text-sm text-slate-300/80 max-w-xs leading-relaxed mb-7">
            {existingSession
              ? `Signed in as ${existingSession.username}. Sign in with a different account, or jump back in below.`
              : 'Pick a username and password to make it yours, or just enter as guest.'}
          </p>

          <form onSubmit={handleSubmit} className="w-full flex flex-col gap-2.5" noValidate>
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

            {error && (
              <p aria-live="polite" className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/20 rounded px-3 py-2 text-left">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 mt-1.5 rounded bg-[#2564cf] hover:bg-[#2b7cd3] text-white text-sm font-medium transition cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
            >
              <span>{busy ? 'One moment…' : mode === 'create' ? 'Create account' : 'Sign in'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <button
            type="button"
            onClick={() => { setMode(mode === 'create' ? 'login' : 'create'); setError(null); }}
            className="mt-4 text-xs text-sky-200/80 hover:text-sky-100 transition-colors cursor-pointer"
          >
            {mode === 'create' ? 'Already have an account? Sign in' : 'New here? Create an account'}
          </button>

          <button
            type="button"
            onClick={handleGuest}
            disabled={busy}
            className="mt-4 px-4 py-2 rounded bg-white/10 border border-white/15 text-sm text-slate-100 hover:bg-white/15 transition cursor-pointer disabled:opacity-50"
          >
            Enter as guest
          </button>

          <button
            type="button"
            onClick={handleSkip}
            disabled={busy}
            className="mt-4 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {existingSession ? 'Close' : 'Skip for now'}
          </button>
        </motion.div>
      </div>
    </div>
  );
};
