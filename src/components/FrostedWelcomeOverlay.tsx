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
import { gentleSpring } from '../utils/animations';

interface FrostedWelcomeOverlayProps {
  visible: boolean;
  onComplete: (session?: FrostedAccountSession) => void;
}

const BRANCH_ANGLES = [0, 60, 120, 180, 240, 300];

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
    }, 280);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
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

  const handleSkip = () => {
    if (busy) return;
    finish(undefined);
  };

  const inputClass =
    'w-full h-11 rounded-xl bg-white/[0.06] border border-white/10 px-4 text-sm text-white placeholder:text-slate-400 outline-none transition-[background-color,border-color,box-shadow] duration-150 focus:border-[var(--brand-blue)]/70 focus:bg-white/[0.09] focus:ring-2 focus:ring-[var(--brand-blue)]/15 disabled:opacity-50';

  return (
    <div
      className={`fixed inset-0 z-[9990] flex items-center justify-center p-4 overflow-y-auto bg-[#0b0d11]/95 backdrop-blur-xl text-white select-none transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative z-10 w-full max-w-sm">
        <motion.div
          key="welcome-step"
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={gentleSpring}
          className="flex flex-col items-center text-center"
        >
          <div className="w-14 h-14 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center mb-5">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 64 64"
              className="w-8 h-8 text-[var(--brand-blue)]"
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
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

          <h1 className="text-2xl font-bold tracking-tight text-white mb-2">Welcome to Frosted</h1>
          <p className="text-sm text-slate-400 max-w-xs leading-relaxed mb-7">
            {existingSession
              ? `Signed in as ${existingSession.username}. Switch accounts below or jump right back in.`
              : 'Create a quick profile to keep your saves, or head straight in as a guest.'}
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
              <p aria-live="polite" className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/20 rounded-xl px-3.5 py-2.5 text-left">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="press inline-flex items-center justify-center gap-2 w-full h-11 mt-1.5 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
            >
              <span>{busy ? 'Just a second…' : mode === 'create' ? 'Create account' : 'Sign in'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <button
            type="button"
            onClick={() => { setMode(mode === 'create' ? 'login' : 'create'); setError(null); }}
            className="mt-4 text-xs text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            {mode === 'create' ? 'Already have an account? Sign in' : 'New here? Create an account'}
          </button>

          <div className="flex items-center gap-3 mt-5">
            <button
              type="button"
              onClick={handleGuest}
              disabled={busy}
              className="press px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              Continue as guest
            </button>
            <button
              type="button"
              onClick={handleSkip}
              disabled={busy}
              className="px-3 py-2 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {existingSession ? 'Close' : 'Skip'}
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
