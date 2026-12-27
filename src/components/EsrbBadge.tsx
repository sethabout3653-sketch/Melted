import React, { useState } from 'react';
import { motion } from 'motion/react';
import { GameRatingInfo } from '../types/game';
import { BlurFade } from './magicui/blur-fade';

interface EsrbBadgeProps {
  rating?: GameRatingInfo | null;
  className?: string;
}

/**
 * Official ESRB rating badge (served from esrb.org via /api/esrb/image).
 * Only rendered for games with a verified rating — never a drawn
 * approximation, never a guessed letter.
 */
export const EsrbBadge: React.FC<EsrbBadgeProps> = ({ rating, className = '' }) => {
  const [imgError, setImgError] = useState(false);
  if (!rating || !rating.code) {
    return null;
  }

  const tooltip = [
    rating.label === 'Not Rated' ? 'ESRB: No rating found for this game' : `Rating: ${rating.label} (${rating.code})`,
    rating.esrbTitle ? `Matched: ${rating.esrbTitle}` : '',
    rating.descriptors ? `Content: ${rating.descriptors}` : '',
  ]
    .filter(Boolean)
    .join(' — ');

  const src = rating.badgeUrl || rating.officialBadgeUrl;
  const motionProps = {
    whileHover: { scale: 1.08, rotate: -2 },
    whileTap: { scale: 0.95 },
    transition: { type: 'spring' as const, stiffness: 420, damping: 22 },
  };

  if (!src || imgError) {
    return (
      <BlurFade className="inline-flex" duration={0.3} yOffset={4}>
        <motion.div
          {...motionProps}
          className={`pointer-events-none select-none inline-flex items-center justify-center bg-black text-white font-black border border-white/40 ${className}`}
          style={{ aspectRatio: '48 / 56' }}
          title={tooltip}
          aria-label={`Content rating ${rating.label} (${rating.code})`}
          role="img"
        >
          <span className="text-center leading-none" style={{ fontSize: rating.code === 'E10+' ? '0.62em' : '0.9em' }}>
            {rating.code}
          </span>
        </motion.div>
      </BlurFade>
    );
  }

  return (
    <BlurFade className="inline-flex" duration={0.3} yOffset={4}>
      <motion.img
        {...motionProps}
        src={src}
        alt={`ESRB Rating: ${rating.label} (${rating.code})`}
        title={tooltip}
        aria-label={`Content rating ${rating.label} (${rating.code})`}
        onError={() => setImgError(true)}
        className={`pointer-events-none select-none block h-auto drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${className}`}
        draggable={false}
      />
    </BlurFade>
  );
};
