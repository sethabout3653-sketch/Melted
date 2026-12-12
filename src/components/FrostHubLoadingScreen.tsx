import React, { useEffect, useMemo, useRef, useState } from 'react';

type BootState = 'booting' | 'welcoming' | 'done';

const BRANCH_ANGLES = [0, 60, 120, 180, 240, 300];

interface FrostHubLoadingScreenProps {
  onFadeStart?: () => void;
  onComplete?: () => void;
}

function SnowflakeLogo({ sizeClass }: { sizeClass: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={sizeClass}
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
  );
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

  const snow = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        left: (i * 37 + 11) % 100,
        size: 2 + ((i * 13) % 3),
        duration: 5 + ((i * 7) % 5),
        delay: -((i * 29) % 8),
        opacity: 0.25 + ((i * 17) % 40) / 100,
      })),
    []
  );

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
          0% { opacity: 0; transform: scale(0.92); filter: blur(6px); }
          100% { opacity: 1; transform: scale(1); filter: blur(0); }
        }
        @keyframes welcomeFadeIn {
          from { opacity: 0; transform: scale(0.96); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes bootFadeUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes bootSnowFall {
          0% { transform: translate3d(0, -6vh, 0); }
          100% { transform: translate3d(2vw, 106vh, 0); }
        }
      `}</style>

      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden select-none bg-[#02040a] text-white"
      >
        {/* Atmospheric frosty glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(8,145,178,0.22) 0%, rgba(56,189,248,0.07) 34%, rgba(2,4,10,0) 68%), radial-gradient(circle at 82% 88%, rgba(14,116,144,0.12) 0%, rgba(2,4,10,0) 55%)',
          }}
        />
        {/* Drifting snow */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {snow.map((d, i) => (
            <span
              key={i}
              className="absolute top-0 rounded-full bg-white"
              style={{
                left: `${d.left}%`,
                width: d.size,
                height: d.size,
                opacity: d.opacity,
                animation: `bootSnowFall ${d.duration}s linear ${d.delay}s infinite`,
              }}
            />
          ))}
        </div>

        {bootState === 'booting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center z-30">
            <div className="relative flex flex-col items-center justify-center">
              <div
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-[28%] bg-white/[0.06] border border-white/10 flex items-center justify-center shadow-[0_20px_60px_-12px_rgba(8,145,178,0.55),inset_0_1px_0_rgba(255,255,255,0.12)]"
                style={{
                  animation: 'frostLogoAppear 600ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
                }}
              >
                <SnowflakeLogo sizeClass="w-[64px] h-[64px] sm:w-[76px] sm:h-[76px] drop-shadow-[0_0_18px_rgba(125,211,252,0.55)]" />
              </div>

              <div
                className="mt-7 text-center"
                style={{ animation: 'bootFadeUp 700ms cubic-bezier(0.22,1,0.36,1) 120ms both' }}
              >
                <div className="text-lg sm:text-xl font-semibold tracking-[0.42em] pl-[0.42em] text-white/90">
                  FROSTED
                </div>
                <div className="mt-2 text-[11px] sm:text-xs tracking-[0.18em] text-cyan-100/40">
                  GAMES · MOVIES · TV · MUSIC
                </div>
              </div>

              <div
                className="mt-10 sm:mt-12 flex flex-col items-center justify-center gap-3"
                style={{
                  opacity: showBar ? 1 : 0,
                  transition: 'opacity 500ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {showBar && (
                  <>
                    <div className="relative w-[210px] sm:w-[260px] h-[6px] rounded-full bg-white/[0.08] overflow-hidden ring-1 ring-white/15 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.9),0_0_16px_rgba(255,255,255,0.04)]">
                      <div
                        className="absolute inset-y-0 w-28 rounded-full"
                        style={{
                          background:
                            'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(8,145,178,0.4) 25%, rgba(125,211,252,0.98) 50%, rgba(255,255,255,0) 100%)',
                          boxShadow: '0 0 16px rgba(8,145,178,0.7), 0 0 6px rgba(125,211,252,0.9)',
                          animation: 'winBootMarqueeFlow 1450ms cubic-bezier(0.4, 0, 0.2, 1) infinite',
                        }}
                      />
                    </div>
                    <div className="text-[11px] tracking-[0.22em] text-slate-300/45">LOADING</div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {bootState === 'welcoming' && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center animate-[welcomeFadeIn_500ms_ease-out]">
            <div className="flex flex-col items-center space-y-6">
              <div className="w-14 h-14 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center shadow-[0_14px_44px_-10px_rgba(8,145,178,0.55)]">
                <SnowflakeLogo sizeClass="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-light tracking-wide text-white/90">Welcome to Frosted</h2>
              <div className="w-9 h-9 border-[3px] border-cyan-300/25 border-t-cyan-200 rounded-full animate-spin" />
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default FrostHubLoadingScreen;
