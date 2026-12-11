import React, { useEffect, useState } from 'react';
import { Battery, ArrowRight, User, Key, Eye, EyeOff, HelpCircle, RotateCcw } from 'lucide-react';
import { 
  loginFrostedAccount, 
  registerFrostedAccount, 
  resetFrostedPassword, 
  continueAsGuest 
} from '../services/frostedAuthService';


type BootState = 'booting' | 'lockscreen' | 'signing_in' | 'resetting' | 'welcoming' | 'done';

const BRANCH_ANGLES = [0, 60, 120, 180, 240, 300];

interface FrostHubLoadingScreenProps {
  onFadeStart?: () => void;
  onComplete?: () => void;
}

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onFadeStart,
  onComplete,
}) => {
  const [bootState, setBootState] = useState<BootState>('booting');
  const [showBar, setShowBar] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [batteryLevel, setBatteryLevel] = useState<number>(98);

  const [isSlidingUp, setIsSlidingUp] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoadingAuth, setIsLoadingAuth] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    if ('getBattery' in navigator) {
      (navigator as any).getBattery?.().then((bat: any) => {
        setBatteryLevel(Math.round(bat.level * 100));
        bat.addEventListener('levelchange', () => setBatteryLevel(Math.round(bat.level * 100)));
      }).catch(() => {});
    }

    const barTimer = window.setTimeout(() => setShowBar(true), 1200);
    const lockTimer = window.setTimeout(() => {
      setBootState('lockscreen');
    }, 3800);

    return () => {
      clearInterval(timer);
      window.clearTimeout(barTimer);
      window.clearTimeout(lockTimer);
    };
  }, []);

  const handleLockscreenClick = () => {
    setIsSlidingUp(true);
    window.setTimeout(() => {
      setBootState('signing_in');
      setIsSlidingUp(false);
    }, 550);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMsg('Please enter both username and password');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoadingAuth(true);

    try {
      try {
        await loginFrostedAccount(cleanUser, password);
      } catch (loginErr: any) {
        const msg = String(loginErr?.message || '');
        if (msg.includes('Account not found')) {
          // Username doesn't exist yet, automatically register!
          await registerFrostedAccount(cleanUser, password);
        } else if (msg.includes('Incorrect password')) {
          throw new Error('Incorrect password. Click "Reset Password With This" or "Forgot password? Reset" below.');
        } else {
          throw loginErr;
        }
      }
      setIsLoadingAuth(false);
      setBootState('welcoming');

      window.setTimeout(() => {
        onFadeStart?.();
      }, 2000);

      window.setTimeout(() => {
        setBootState('done');
        onComplete?.();
      }, 2900);
    } catch (err: any) {
      setIsLoadingAuth(false);
      setErrorMsg(err?.message || 'Authentication failed. Please check credentials.');
    }
  };

  const handleQuickResetWithCurrentPassword = async () => {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMsg('Please enter your username and desired password');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoadingAuth(true);
    try {
      await resetFrostedPassword(cleanUser, password);
      setIsLoadingAuth(false);
      setBootState('welcoming');
      window.setTimeout(() => {
        onFadeStart?.();
      }, 2000);
      window.setTimeout(() => {
        setBootState('done');
        onComplete?.();
      }, 2900);
    } catch (err: any) {
      setIsLoadingAuth(false);
      setErrorMsg(err?.message || 'Password reset failed.');
    }
  };

  const handleGuestSignIn = () => {
    continueAsGuest();
    setBootState('welcoming');
    window.setTimeout(() => {
      onFadeStart?.();
    }, 1500);
    window.setTimeout(() => {
      setBootState('done');
      onComplete?.();
    }, 2200);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMsg('Please enter your username and new password');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoadingAuth(true);

    try {
      await resetFrostedPassword(cleanUser, password);
      setIsLoadingAuth(false);
      setSuccessMsg('Password successfully updated! Signing you in...');
      
      window.setTimeout(() => {
        setBootState('welcoming');
      }, 1200);

      window.setTimeout(() => {
        onFadeStart?.();
      }, 2800);

      window.setTimeout(() => {
        setBootState('done');
        onComplete?.();
      }, 3600);
    } catch (err: any) {
      setIsLoadingAuth(false);
      setErrorMsg(err?.message || 'Password reset failed.');
    }
  };

  if (bootState === 'done') {
    return null;
  }

  const formattedTime = currentTime.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  const formattedDate = currentTime.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <>
      <style>{`
        @keyframes winBootMarqueeFlow {
          0% { transform: translate3d(-120%, 0, 0); opacity: 0.15; }
          25% { opacity: 0.95; }
          75% { opacity: 0.95; }
          100% { transform: translate3d(260%, 0, 0); opacity: 0.15; }
        }
        @keyframes frostLogoAppear {
          0% { opacity: 0; transform: scale(0.94); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes welcomeFadeIn {
          from { opacity: 0; transform: scale(0.96); }
          to { opacity: 1; transform: scale(1); }
        }
      `}</style>

      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden select-none bg-[#000000]"
      >
        {bootState === 'booting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black z-30">
            <div className="relative flex flex-col items-center justify-center">
              <div
                className="flex items-center justify-center"
                style={{
                  animation: 'frostLogoAppear 600ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
                  filter: 'drop-shadow(0 12px 36px rgba(255, 255, 255, 0.25))',
                }}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 64 64"
                  className="w-[82px] h-[82px] sm:w-[98px] sm:h-[98px]"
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

              <div
                className="mt-14 sm:mt-18 flex items-center justify-center"
                style={{
                  opacity: showBar ? 1 : 0,
                  transition: 'opacity 500ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {showBar && (
                  <div className="relative w-[190px] sm:w-[224px] h-[5px] rounded-full bg-white/[0.08] overflow-hidden ring-1 ring-white/15 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.9),0_0_16px_rgba(255,255,255,0.04)]">
                    <div
                      className="absolute inset-y-0 w-24 rounded-full"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(56,189,248,0.4) 25%, rgba(255,255,255,0.98) 50%, rgba(56,189,248,0.4) 75%, rgba(255,255,255,0) 100%)',
                        boxShadow: '0 0 14px rgba(56, 189, 248, 0.65), 0 0 6px rgba(255, 255, 255, 0.9)',
                        animation: 'winBootMarqueeFlow 1550ms cubic-bezier(0.4, 0, 0.2, 1) infinite',
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {bootState === 'lockscreen' && (
          <div
            onClick={handleLockscreenClick}
            className={`absolute inset-0 z-40 flex flex-col justify-between p-8 sm:p-12 cursor-pointer bg-cover bg-center select-none transition-transform duration-500 ease-out ${
              isSlidingUp ? '-translate-y-full opacity-50' : 'translate-y-0 opacity-100'
            }`}
            style={{
              backgroundImage: 'linear-gradient(rgba(0,0,0,0.25), rgba(0,0,0,0.45)), url("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=2560&q=80")',
            }}
          >
            <div className="flex items-center justify-end gap-4 text-white/90 text-sm font-medium drop-shadow-md">
              <div className="flex items-center gap-1.5 bg-black/20 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
                <Battery className="w-4 h-4 text-white" />
                <span className="text-xs font-mono">{batteryLevel}%</span>
              </div>
            </div>

            <div className="flex flex-col items-center text-center my-auto drop-shadow-lg">
              <h1 className="text-7xl sm:text-9xl font-light tracking-tight text-white font-sans">
                {formattedTime}
              </h1>
              <p className="mt-2 text-xl sm:text-2xl font-medium text-white/95">
                {formattedDate}
              </p>
              <p className="mt-8 text-xs tracking-widest uppercase text-white/70 animate-pulse">
                Click or press any key to sign in
              </p>
            </div>

            <div className="flex items-center justify-center text-xs text-white/60">
              <span className="opacity-0">.</span>
            </div>
          </div>
        )}

        {bootState === 'signing_in' && (
          <div
            className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 bg-cover bg-center animate-[welcomeFadeIn_400ms_cubic-bezier(0.16,1,0.3,1)]"
            style={{
              backgroundImage: 'linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.7)), url("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=2560&q=80")',
            }}
          >
            <div className="w-full max-w-sm bg-black/40 backdrop-blur-2xl border border-white/15 rounded-3xl p-8 shadow-2xl flex flex-col items-center text-white">
              <div className="w-24 h-24 rounded-full bg-white/10 border-2 border-white/20 flex items-center justify-center shadow-inner mb-5">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 64 64"
                  className="w-12 h-12"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="5.6"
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

              <h2 className="text-xl font-semibold mb-1">Frosted User</h2>
              <p className="text-xs text-white/60 mb-6">Sign in with your username & password</p>

              <form onSubmit={handleSignInSubmit} className="w-full space-y-4">
                {errorMsg && (
                  <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs text-rose-200 text-center">
                    {errorMsg}
                  </div>
                )}

                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    required
                    className="w-full bg-white/10 border border-white/15 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-sky-400 transition-all"
                  />
                </div>

                <div className="relative">
                  <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    required
                    className="w-full bg-white/10 border border-white/15 rounded-xl pl-10 pr-12 py-3 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-sky-400 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isLoadingAuth}
                  className="w-full mt-2 py-3 bg-sky-500 hover:bg-sky-400 text-white font-semibold rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isLoadingAuth ? (
                    <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {errorMsg && errorMsg.includes('Incorrect password') && (
                  <button
                    type="button"
                    onClick={handleQuickResetWithCurrentPassword}
                    disabled={isLoadingAuth}
                    className="w-full py-2 px-3 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-medium rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Set this as my new password & Sign In</span>
                  </button>
                )}

                <div className="flex flex-col items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBootState('resetting');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="text-xs text-white/70 hover:text-sky-300 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Forgot password? Reset</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleGuestSignIn}
                    className="text-xs text-white/50 hover:text-white transition-colors cursor-pointer mt-1"
                  >
                    Continue as Guest (Skip)
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {bootState === 'resetting' && (
          <div
            className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 bg-cover bg-center animate-[welcomeFadeIn_400ms_cubic-bezier(0.16,1,0.3,1)]"
            style={{
              backgroundImage: 'linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.7)), url("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=2560&q=80")',
            }}
          >
            <div className="w-full max-w-sm bg-black/40 backdrop-blur-2xl border border-white/15 rounded-3xl p-8 shadow-2xl flex flex-col items-center text-white">
              <div className="w-20 h-20 rounded-full bg-sky-500/20 border-2 border-sky-400/40 flex items-center justify-center shadow-inner mb-4">
                <RotateCcw className="w-9 h-9 text-sky-400" />
              </div>

              <h2 className="text-xl font-semibold mb-1">Reset Password</h2>
              <p className="text-xs text-white/60 mb-6 text-center">Enter your username and set a new password</p>

              <form onSubmit={handleResetSubmit} className="w-full space-y-4">
                {errorMsg && (
                  <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs text-rose-200 text-center">
                    {errorMsg}
                  </div>
                )}
                {successMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-xs text-emerald-200 text-center">
                    {successMsg}
                  </div>
                )}

                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    required
                    className="w-full bg-white/10 border border-white/15 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-sky-400 transition-all"
                  />
                </div>

                <div className="relative">
                  <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="New Password"
                    required
                    className="w-full bg-white/10 border border-white/15 rounded-xl pl-10 pr-12 py-3 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-sky-400 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isLoadingAuth}
                  className="w-full mt-2 py-3 bg-sky-500 hover:bg-sky-400 text-white font-semibold rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isLoadingAuth ? (
                    <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Update Password</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBootState('signing_in');
                      setErrorMsg('');
                      setSuccessMsg('');
                      setPassword('');
                    }}
                    className="text-xs text-white/60 hover:text-white transition-colors cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {bootState === 'welcoming' && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black animate-[welcomeFadeIn_500ms_ease-out]">
            <div className="flex flex-col items-center space-y-6">
              <div className="w-12 h-12 border-4 border-sky-400 border-t-transparent rounded-full animate-spin" />
              <h2 className="text-2xl font-light tracking-wide text-white/90">Welcome</h2>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default FrostHubLoadingScreen;
