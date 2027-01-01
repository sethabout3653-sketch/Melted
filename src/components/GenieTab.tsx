import React from 'react';
import { useGenieViewAnimation } from '../hooks/useGenieViewAnimation';

interface GenieTabProps {
  appId: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Universal wrapper for every app tab / view. Plays the GPU Genie funnel
 * entrance whenever its content mounts (same effect as the Settings panel),
 * so opening ANY tab — Movies, Games, Live TV, Music, Chat, etc. — warps in
 * from its dock icon. GPU-only (transform + opacity), so it never lags.
 */
export const GenieTab: React.FC<GenieTabProps> = ({
  appId,
  children,
  className = 'absolute inset-0 flex flex-col min-h-0 h-full w-full overflow-hidden',
}) => {
  const ref = useGenieViewAnimation<HTMLDivElement>(appId);
  const surface = (appId || 'default').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return (
    <div
      ref={ref}
      data-genie-tab="true"
      data-app-surface={surface}
      className={className}
    >
      {children}
    </div>
  );
};

