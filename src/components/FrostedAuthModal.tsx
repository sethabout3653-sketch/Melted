import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Eye, EyeOff, Loader2, Lock, LogOut, User, X } from 'lucide-react';
import {
  clearLocalAccountSession,
  loginFrostedAccount,
  registerFrostedAccount,
  resetFrostedPassword,
  type FrostedAccountSession,
} from '../services/frostedAuthService';

interface FrostedAuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'signup';
  onClose: () => void;
  frostedAccount: FrostedAccountSession | null;
}

export const FrostedAuthModal: React.FC<FrostedAuthModalProps> = ({
  isOpen,
  initialMode = 'login',
  onClose,
  frostedAccount,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setSuccessMsg(null);
      setPassword('');
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      if (mode === 'signup') {
        await registerFrostedAccount(username, password);
        setSuccessMsg('Account created and saved to Firebase.');
      } else {
        await loginFrostedAccount(username, password);
        setSuccessMsg('Signed in successfully.');
      }
      setPassword('');
      window.setTimeout(() => {
        onClose();
      }, 450);
    } catch (err: any) {
      const msg = String(err?.message || 'Unable to sign in right now.');
      if (msg.startsWith('{') && msg.includes('operationType')) {
        setError('Could not connect to Firebase right now. Please try again.');
      } else {
        setError(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOutAll = () => {
    clearLocalAccountSession();
    setSuccessMsg(null);
    setError(null);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[9980] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#0e121d] border border-slate-200 dark:border-white/10 p-6 sm:p-7 shadow-2xl text-slate-900 dark:text-white"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close login menu"
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {frostedAccount ? (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold tracking-tight">Account</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Signed in and synced with Firebase
                  </p>
                </div>

                <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10">
                  <div
                    className="w-11 h-11 rounded-xl text-white font-bold text-base flex items-center justify-center shrink-0"
                    style={{ backgroundColor: frostedAccount.avatarColor || '#2563eb' }}
                  >
                    {frostedAccount.username.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm truncate">{frostedAccount.username}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Saved in Firebase</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      clearLocalAccountSession();
                      setMode('login');
                    }}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Switch Account
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOutAll}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log out</span>
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-5">
                  <h2 className="text-xl font-bold tracking-tight">
                    {mode === 'login' ? 'Sign in to Frosted' : 'Create your account'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {mode === 'login'
                      ? 'Log in with your Frosted username and password.'
                      : 'Add a username and password to save in Firebase.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/[0.05] mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setMode('login');
                    }}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setMode('signup');
                    }}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      mode === 'signup'
                        ? 'bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3.5">
                  <div>
                    <label htmlFor="auth-modal-username" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      Username
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-modal-username"
                        type="text"
                        autoFocus
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Enter username"
                        maxLength={32}
                        required
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 focus:border-[var(--brand-blue)] focus:outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="auth-modal-password" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-modal-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'signup' ? 'Min. 4 characters' : 'Enter password'}
                        maxLength={128}
                        required
                        className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 focus:border-[var(--brand-blue)] focus:outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-300 space-y-2">
                      <p>{error}</p>
                      {mode === 'login' && /incorrect password|wrong password/i.test(error) && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={async () => {
                            if (!username.trim() || !password) return;
                            setError(null);
                            setIsSubmitting(true);
                            try {
                              await resetFrostedPassword(username.trim(), password);
                              setSuccessMsg('Password updated & signed in.');
                              setPassword('');
                              window.setTimeout(() => onClose(), 450);
                            } catch (resetErr: any) {
                              setError(String(resetErr?.message || 'Unable to reset password.'));
                            } finally {
                              setIsSubmitting(false);
                            }
                          }}
                          className="w-full py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-700 dark:text-amber-200 font-semibold transition-colors cursor-pointer"
                        >
                          Wrong Password? Reset Password With This & Sign In
                        </button>
                      )}
                    </div>
                  )}

                  {successMsg && (
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-300">
                      {successMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white text-sm font-semibold transition duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{mode === 'signup' ? 'Saving to Firebase...' : 'Signing in...'}</span>
                      </>
                    ) : (
                      <span>{mode === 'signup' ? 'Save Account' : 'Sign In'}</span>
                    )}
                  </button>
                </form>

              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
