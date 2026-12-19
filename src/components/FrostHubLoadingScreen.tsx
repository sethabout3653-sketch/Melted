import React, { useEffect, useState, useRef } from 'react';

interface FrostHubLoadingScreenProps {
  onComplete?: () => void;
}

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');
  const audioPlayedRef = useRef(false);
  const isFirstVisitRef = useRef(true);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
  // Log first-time visit
  if (isFirstVisitRef.current) {
  console.log('[FrostHub] First-time visit detected. Initializing patch log.');
  isFirstVisitRef.current = false;
  localStorage.setItem('frostHubFirstVisit', 'false');
  }

    const audio = new Audio('/assets/aistudio/undertale-flicker_cab9144e.mp3');
    audio.preload = 'auto';

    let unmountTimer: number | undefined;
    const timer = window.setTimeout(() => {
      if (!audioPlayedRef.current) {
        audioPlayedRef.current = true;
        audio.play().catch(() => {});
      }
      setPhase('fading');
      unmountTimer = window.setTimeout(() => {
        setPhase('done');
        onCompleteRef.current?.();
      }, 300);
    }, 2000); // 2 seconds on initial site load

    return () => {
      window.clearTimeout(timer);
      if (unmountTimer !== undefined) window.clearTimeout(unmountTimer);
    };
  }, []);

  if (phase === 'done') return null;

  return (
    <div
      className={`fixed inset-0 z-[99999] bg-black pointer-events-none select-none transition-opacity duration-300 ease-out ${
        phase === 'fading' ? 'opacity-0' : 'opacity-100'
      }`}
    />
  );
};

export default FrostHubLoadingScreen;
