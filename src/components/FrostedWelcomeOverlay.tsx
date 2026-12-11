import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';
import {
  loginFrostedAccount,
  markOnboardingComplete,
  registerFrostedAccount,
  resetFrostedPassword,
  type FrostedAccountSession,
} from '../services/frostedAuthService';

interface FrostedWelcomeOverlayProps {
  visible: boolean;
  onComplete: (session?: FrostedAccountSession) => void;
}

const BRANCH_ANGLES = [0, 60, 120, 180, 240, 300];

export const FrostedWelcomeOverlay: React.FC<FrostedWelcomeOverlayProps> = ({
  visible,
  onComplete,
}) => {
  const [step, setStep] = useState<'welcome' | 'signup' | 'login'>('welcome');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exiting, setExiting] = useState(false);

  if (!visible) return null;

  const finishOnboarding = (session?: FrostedAccountSession) => {
    setExiting(true);
    window.setTimeout(() => {
      onComplete(session);
    }, 420);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const session =
        step === 'signup'
          ? await registerFrostedAccount(username, password)
          : await loginFrostedAccount(username, password);
      finishOnboarding(session);
    } catch (err: any) {
      const msg = String(err?.message || 'Unable to save your account right now.');
      if (msg.startsWith('{') && msg.includes('operationType')) {
        setError('Could not connect to Firebase right now. Please try again.');
      } else {
        setError(msg);
      }
      setIsSubmitting(false);
    }
  };

  const handleSkip = () => {
    markOnboardingComplete();
    finishOnboarding(undefined);
  };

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
            'radial-gradient(circle at 50% 38%, rgba(59, 130, 246, 0.14) 0%, rgba(148, 192, 255, 0.04) 30%, rgba(0, 0, 0, 0) 68%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md">
        <AnimatePresence mode="wait">
          {step === 'welcome' ? (
            <motion.div
              key="welcome-step"
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center text-center px-4 py-6"
            >
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center shadow-[0_16px_48px_-12px_rgba(37,99,235,0.4)] mb-7">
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
              <p className="text-sm sm:text-base text-slate-300/85 max-w-sm leading-relaxed mb-9">
                Set up your personal profile to save your account, favorites, and progress across sessions.
              </p>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('signup');
                }}
                className="group inline-flex items-center justify-center gap-2.5 w-full max-w-[260px] px-6 py-3.5 rounded-2xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white text-sm sm:text-base font-semibold shadow-[0_12px_32px_-8px_rgba(37,99,235,0.65)] transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
              >
                <span>Start</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>

              <div className="mt-6 flex items-center gap-4 text-xs sm:text-sm text-slate-400">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('login');
                  }}
                  className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Already have an account? Sign in
                </button>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <button
                  type="button"
                  onClick={handleSkip}
                  className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Skip for now
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="auth-step"
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-3xl bg-[#0c101a]/95 border border-white/10 p-6 sm:p-8 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('welcome');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={handleSkip}
                  className="text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  Skip
                </button>
              </div>

              <div className="mb-6">
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  {step === 'signup' ? 'Create your account' : 'Sign in to Frosted'}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {step === 'signup'
                    ? 'Choose a username and password to save in Firebase.'
                    : 'Enter your username and password to restore your account.'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="welcome-username" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="welcome-username"
                      type="text"
                      autoFocus
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter a username"
                      maxLength={32}
                      required
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/[0.05] border border-white/10 focus:border-[var(--brand-blue)] focus:outline-none text-sm text-white placeholder:text-slate-500 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="welcome-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="welcome-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={step === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={step === 'signup' ? 'Create a password (min. 4 chars)' : 'Enter your password'}
                      maxLength={128}
                      required
                      className="w-full pl-10 pr-11 py-3 rounded-xl bg-white/[0.05] border border-white/10 focus:border-[var(--brand-blue)] focus:outline-none text-sm text-white placeholder:text-slate-500 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 leading-relaxed space-y-2">
                    <p>{error}</p>
                    {step === 'login' && /incorrect password|wrong password/i.test(error) && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={async () => {
                          if (!username.trim() || !password) return;
                          setError(null);
                          setIsSubmitting(true);
                          try {
                            const session = await resetFrostedPassword(username.trim(), password);
                            finishOnboarding(session);
                          } catch (resetErr: any) {
                            setError(String(resetErr?.message || 'Unable to reset password.'));
                            setIsSubmitting(false);
                          }
                        }}
                        className="w-full py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 font-semibold transition-colors cursor-pointer"
                      >
                        Wrong Password? Reset Password With This & Sign In
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white text-sm font-semibold shadow-[0_10px_28px_-8px_rgba(37,99,235,0.6)] transition duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{step === 'signup' ? 'Saving account...' : 'Signing in...'}</span>
                    </>
                  ) : (
                    <span>{step === 'signup' ? 'Save & Enter Frosted' : 'Sign In'}</span>
                  )}
                </button>
              </form>

              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep(step === 'signup' ? 'login' : 'signup');
                  }}
                  className="text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  {step === 'signup'
                    ? 'Already have an account? Sign in'
                    : "Don't have an account yet? Create one"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
