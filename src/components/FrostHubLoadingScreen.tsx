import React, { useEffect, useRef, useState } from 'react';

type BootState = 'booting' | 'welcoming' | 'done';

const BRANCH_ANGLES = [0, 60, 120, 180, 240, 300];

interface FrostHubLoadingScreenProps {
  onFadeStart?: () => void;
  onComplete?: () => void;
}

/**
 * Brief boot splash only — auto-dismisses into the app.
 * (The old lockscreen/sign-in flow was deleted: no click-to-sign-in,
 * no username/password form, no account gate of any kind.)
 * Auto-completes after the splash; never blocks on input.
 */
export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onFadeStart,
  onComplete,
}) => {
  const [bootState, setBootState] = useState<BootState>('booting');
  const [showBar, setShowBar] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    timers.push(window.setTimeout(() => setShowBar(true), 500));
    timers.push(
      window.setTimeout(() => {
        setBootState('welcoming');
        onFadeStart?.();
      }, 1700)
    );
    timers.push(
      window.setTimeout(() => {
        setBootState('done');
        onComplete?.();
      }, 2400)
    );
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (bootState === 'done') {
    return null;
  }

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
                          'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(8,145,178,0.4) 25%, rgba(255,255,255,0.98) 50%, rgba(8,145,178,0.4) 75%, rgba(255,255,255,0) 100%)',
                        boxShadow: '0 0 14px rgba(8,145,178,0.65), 0 0 6px rgba(255, 255, 255, 0.9)',
                        animation: 'winBootMarqueeFlow 1550ms cubic-bezier(0.4, 0, 0.2, 1) infinite',
                      }}
                    />
                  </div>
                )}
              </div>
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
