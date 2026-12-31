import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';

interface MovieTitleLogoProps {
  title: string;
  logoUrl?: string | null;
  imdbId?: string | null;
  tmdbId?: number | string | null;
  mediaType?: 'movie' | 'tv';
  size?: 'card' | 'hero' | 'modal' | 'compact';
  className?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export const MovieTitleLogo: React.FC<MovieTitleLogoProps> = ({
  title,
  logoUrl,
  imdbId,
  tmdbId,
  mediaType,
  size = 'card',
  className = '',
  loading = 'eager',
  fetchPriority = 'auto',
}) => {
  const [hasError, setHasError] = useState(false);
  const [currentSrcIndex, setCurrentSrcIndex] = useState(0);

  // Build candidate logo URLs prioritizing official TMDB /images resolver first, then MetaHub fallbacks
  const candidateUrls = useMemo(() => {
    const list: string[] = [];
    const cleanImdb = imdbId && /^tt\d{4,12}$/i.test(imdbId) ? imdbId.toLowerCase() : null;
    const cleanTmdb = tmdbId ? Number(tmdbId) : null;
    const cleanTitle = (title || '').trim();

    if ((cleanTmdb && Number.isFinite(cleanTmdb) && cleanTmdb > 0) || cleanTitle) {
      const qs = new URLSearchParams();
      if (cleanImdb) qs.set('imdb', cleanImdb);
      if (cleanTmdb && Number.isFinite(cleanTmdb) && cleanTmdb > 0) qs.set('tmdb', String(cleanTmdb));
      if (mediaType) qs.set('type', mediaType);
      if (cleanTitle) qs.set('title', cleanTitle);
      list.push(`/api/watchmode/logo?${qs.toString()}`);
    }

    if (cleanImdb) {
      const u1 = `/api/watchmode/artwork?u=${encodeURIComponent(`https://live.metahub.space/logo/medium/${cleanImdb}/img`)}`;
      const u2 = `/api/watchmode/artwork?u=${encodeURIComponent(`https://images.metahub.space/logo/medium/${cleanImdb}/img`)}`;
      if (!list.includes(u1)) list.push(u1);
      if (!list.includes(u2)) list.push(u2);
    }

    if (logoUrl && !list.includes(logoUrl)) list.push(logoUrl);

    return list;
  }, [logoUrl, imdbId, tmdbId, mediaType, title]);

  useEffect(() => {
    setHasError(false);
    setCurrentSrcIndex(0);
  }, [candidateUrls]);

  const activeSrc = candidateUrls[currentSrcIndex] || null;

  const handleImgError = () => {
    if (currentSrcIndex < candidateUrls.length - 1) {
      setCurrentSrcIndex((i) => i + 1);
    } else {
      setHasError(true);
    }
  };

  // If we have a working image logo URL and it hasn't errored out, render official logo image
  if (activeSrc && !hasError) {
    const imgSizeClass =
      size === 'hero'
        ? 'max-h-16 sm:max-h-24 lg:max-h-32 max-w-[min(100%,240px)] sm:max-w-[340px] lg:max-w-[380px] w-auto object-contain object-left'
        : size === 'modal'
        ? 'max-h-14 sm:max-h-16 max-w-[78%] w-auto object-contain object-left'
        : size === 'compact'
        ? 'max-h-10 sm:max-h-11 max-w-[82%] w-auto object-contain'
        : 'max-h-12 sm:max-h-14 max-w-[82%] w-auto object-contain';

    return (
      <motion.img
        key={activeSrc}
        src={activeSrc}
        alt={title}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        referrerPolicy="no-referrer"
        onError={handleImgError}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className={`${imgSizeClass} drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] ${className}`}
      />
    );
  }

  // Clean real-title fallback (no fake metallic/gold/underline logos)
  const cleanTitle = (title || 'Untitled').trim();
  const isHero = size === 'hero';
  const isModal = size === 'modal';
  const isCompact = size === 'compact';

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className={`${
        isHero || isModal ? 'text-left' : 'text-center'
      } ${className}`}
      style={{
        maxWidth: isHero ? '100%' : isModal ? '380px' : '92%',
      }}
    >
      <span
        className={`block font-bold text-white tracking-tight leading-[1.1] ${
          isHero
            ? 'text-2xl sm:text-4xl lg:text-[2.75rem]'
            : isModal
            ? 'text-xl sm:text-2xl'
            : isCompact
            ? 'text-[12px] sm:text-[13px] line-clamp-2'
            : 'text-sm sm:text-base line-clamp-2'
        }`}
        style={{ textShadow: '0 2px 12px rgba(0,0,0,0.95), 0 1px 3px rgba(0,0,0,0.9)' }}
      >
        {cleanTitle}
      </span>
    </motion.div>
  );
};
