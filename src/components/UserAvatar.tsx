import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { BlurFade } from './magicui/blur-fade';
import { cn } from '../lib/utils';

interface UserAvatarProps {
  username?: string;
  avatarColor?: string;
  avatarUrl?: string;
  className?: string;
  sizeClass?: string;
  alt?: string;
  fallbackText?: string;
}

function getReadableInitialsColor(bg?: string): string {
  if (!bg || !bg.startsWith('#')) return '#ffffff';
  let hex = bg.slice(1).trim();
  if (hex.length === 3) {
    hex = hex.split('').map((c) => c + c).join('');
  }
  if (hex.length !== 6) return '#ffffff';
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return '#ffffff';
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68 ? '#0f172a' : '#ffffff';
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  username = 'Player',
  avatarColor = 'var(--brand-blue)',
  avatarUrl,
  className = '',
  sizeClass = 'w-9 h-9 text-xs',
  alt,
  fallbackText,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [avatarUrl]);

  const cleanUrl = avatarUrl && typeof avatarUrl === 'string' ? avatarUrl.trim() : '';
  const initials = fallbackText || (username || 'P').slice(0, 2).toUpperCase();
  const fgColor = getReadableInitialsColor(avatarColor);
  const showImage = Boolean(cleanUrl) && !hasError;

  return (
    <BlurFade
      className={cn('shrink-0', sizeClass, className)}
      duration={0.3}
      yOffset={5}
    >
      {showImage ? (
        <motion.div
          className="relative w-full h-full rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-slate-200 dark:bg-[#13161d]"
          whileHover={{ scale: 1.06, rotate: -1.5 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
        >
          <img
            src={cleanUrl}
            alt={alt || username}
            className="w-full h-full object-cover select-none"
            onError={() => {
              setHasError(true);
            }}
            loading="eager"
          />
        </motion.div>
      ) : (
        <motion.div
          className="w-full h-full rounded-xl font-semibold flex items-center justify-center shrink-0 select-none"
          style={{ backgroundColor: avatarColor || 'var(--brand-blue)', color: fgColor }}
          title={username}
          whileHover={{ scale: 1.06, rotate: 1.5 }}
          whileTap={{ scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
        >
          {initials}
        </motion.div>
      )}
    </BlurFade>
  );
};

export default UserAvatar;
