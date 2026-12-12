import React, { useEffect, useRef, useState } from 'react';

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
 * Brief boot splash, Windows-boot style: plain black screen, centered
 * logo, small spinning loader. Auto-dismisses into the app — the old
 * lockscreen/sign-in flow was deleted; never blocks on input.
 */
export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({
  onFadeStart,
  onComplete,
}) => {
  const [bootState, setBootState] = useState<BootState>('booting');
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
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
      <style>{`@keyframes winDotsSpin { to { transform: rotate(360deg); } }`}</style>
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center select-none bg-black text-white"
      style={{ fontFamily: "'Segoe UI', system-ui, sans-serif" }}
    >
      {bootState === 'booting' && (
        <div className="flex flex-col items-center justify-center">
          <SnowflakeLogo sizeClass="w-20 h-20" />
          {/* Windows-style spinning dots ring */}
          <div className="relative mt-12 w-10 h-10" style={{ animation: 'winDotsSpin 2.2s linear infinite' }}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <span
                key={i}
                className="absolute left-1/2 top-1/2 w-1.5 h-1.5 -ml-[3px] -mt-[3px] rounded-full bg-white"
                style={{ transform: `rotate(${i * 45}deg) translateY(-17px)`, opacity: 0.25 + (i / 8) * 0.75 }}
              />
            ))}
          </div>
        </div>
      )}

      {bootState === 'welcoming' && (
        <div className="flex flex-col items-center justify-center">
          <SnowflakeLogo sizeClass="w-14 h-14 mb-5" />
          <h2 className="text-xl font-light text-white/90">Welcome to Frosted</h2>
          <div className="mt-6 w-6 h-6 rounded-full border-2 border-white/20 border-t-white animate-spin" />
        </div>
      )}
    </div>
    </>
  );
};

export default FrostHubLoadingScreen;
