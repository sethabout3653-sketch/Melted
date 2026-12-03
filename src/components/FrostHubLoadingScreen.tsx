import React, { useEffect, useRef, useState } from 'react';

type LoadingPhase = 'loading' | 'revealing' | 'visible' | 'curtain' | 'done';

const SHUTTER_COLUMNS = 6;
const EMBED_URL = 'https://broughton-hotel.com/';

export const FrostHubLoadingScreen: React.FC = () => {
  const [phase, setPhase] = useState<LoadingPhase>('loading');
  const [shuttersMoved, setShuttersMoved] = useState(false);
  const startedRevealRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const clearAllTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const startPostLoadSequence = () => {
    if (startedRevealRef.current) return;
    startedRevealRef.current = true;
    clearAllTimers();

    // 1. Finished loading -> transition embed in over 0.3 seconds
    setPhase('revealing');

    const revealTimer = window.setTimeout(() => {
      setPhase('visible');

      // 2. Keep embedded site visible for 2 seconds, then remove instantly & open black shutters
      const holdTimer = window.setTimeout(() => {
        setPhase('curtain');

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setShuttersMoved(true);
          });
        });

        const finishTimer = window.setTimeout(() => {
          setPhase('done');
        }, 850);
        timersRef.current.push(finishTimer);
      }, 2000);

      timersRef.current.push(holdTimer);
    }, 300);

    timersRef.current.push(revealTimer);
  };

  useEffect(() => {
    // Safety fallback in case the embed takes too long or onLoad is blocked
    const fallbackTimer = window.setTimeout(() => {
      startPostLoadSequence();
    }, 3500);
    timersRef.current.push(fallbackTimer);

    return () => {
      clearAllTimers();
    };
  }, []);

  if (phase === 'done') {
    return null;
  }

  const showEmbed = phase === 'loading' || phase === 'revealing' || phase === 'visible';
  const embedOpacityClass =
    phase === 'revealing' || phase === 'visible' ? 'opacity-100' : 'opacity-0';

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[9999] overflow-hidden select-none ${
        phase === 'curtain' ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* Black shutter bars ("the black things") underneath the embed, then sliding open */}
      <div className="absolute inset-0 flex w-full h-full pointer-events-none">
        {Array.from({ length: SHUTTER_COLUMNS }).map((_, idx) => {
          const isEven = idx % 2 === 0;
          const closedTransform = 'translate3d(0, 0, 0)';
          const openTransform = isEven
            ? 'translate3d(0, -104%, 0)'
            : 'translate3d(0, 104%, 0)';

          return (
            <div
              key={idx}
              className="flex-1 h-full bg-[#050507] will-change-transform"
              style={{
                transform: shuttersMoved ? openTransform : closedTransform,
                transitionProperty: 'transform',
                transitionDuration: '560ms',
                transitionTimingFunction: 'cubic-bezier(0.76, 0, 0.24, 1)',
                transitionDelay: `${idx * 45}ms`,
              }}
            />
          );
        })}
      </div>

      {/* Initial https://broughton-hotel.com/ embed that fades in (0.3s) once loaded, stays 2s, then vanishes instantly */}
      {showEmbed && (
        <div
          className={`absolute inset-0 z-10 w-full h-full bg-[#050507] transition-opacity duration-300 ease-out ${embedOpacityClass}`}
        >
          <iframe
            src={EMBED_URL}
            title="Fernhill Community Library"
            onLoad={startPostLoadSequence}
            className="w-full h-full border-0 bg-white"
            allow="autoplay; fullscreen"
          />
        </div>
      )}
    </div>
  );
};
