import React, { useEffect, useState, useRef } from 'react';

interface FrostHubLoadingScreenProps {
  onComplete?: () => void;
}

export const FrostHubLoadingScreen: React.FC<FrostHubLoadingScreenProps> = ({ onComplete }) => {
  const [visible, setVisible] = useState(true);
  const audioPlayedRef = useRef(false);

  useEffect(() => {
    const audio = new Audio('/assets/aistudio/undertale-flicker_cab9144e.mp3');
    audio.preload = 'auto';

    const timer = window.setTimeout(() => {
      if (!audioPlayedRef.current) {
        audioPlayedRef.current = true;
        audio.play().catch(() => {});
      }
      setVisible(false);
      onComplete?.();
    }, 2000); // 2 seconds on initial site load

    return () => window.clearTimeout(timer);
  }, [onComplete]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[99999] bg-black pointer-events-none select-none" />
  );
};

export default FrostHubLoadingScreen;
