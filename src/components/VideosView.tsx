import React from 'react';
import { YouTubePlayerApp } from './YouTubePlayerApp';

interface VideosViewProps {
  initialVideoId?: string | null;
  onOpenShortsTab?: () => void;
}

export const VideosView: React.FC<VideosViewProps> = () => {
  return <YouTubePlayerApp onClose={() => {}} />;
};
