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

/**
 * Deterministically pick an authentic cinematic style for fallback title treatments.
 */
function getCinematicTheme(str: string) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const idx = Math.abs(hash) % 4;
  switch (idx) {
    case 0:
      return {
        // Metallic Silver / Platinum (Action / Sci-Fi / High Production)
        gradient: 'from-white via-zinc-100 to-zinc-400',
        glow: 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)] drop-shadow-[0_0_12px_rgba(255,255,255,0.25)]',
        ruleColor: 'via-white/40',
        subColor: 'text-zinc-200',
      };
    case 1:
      return {
        // Cinematic Champagne / Gold (Prestige / Drama / Adventure)
        gradient: 'from-amber-50 via-amber-200 to-amber-400',
        glow: 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)] drop-shadow-[0_0_12px_rgba(251,191,36,0.28)]',
        ruleColor: 'via-amber-300/40',
        subColor: 'text-amber-200/90',
      };
    case 2:
      return {
        // Celestial Cyan / Ice Blue (Epic / Mystery / Fantasy)
        gradient: 'from-white via-sky-100 to-sky-300',
        glow: 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)] drop-shadow-[0_0_12px_rgba(56,189,248,0.25)]',
        ruleColor: 'via-sky-300/40',
        subColor: 'text-sky-200/90',
      };
    case 3:
    default:
      return {
        // Pure Diamond White & Chrome (Classic Theatrical)
        gradient: 'from-white via-slate-100 to-slate-300',
        glow: 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)] drop-shadow-[0_0_10px_rgba(255,255,255,0.35)]',
        ruleColor: 'via-white/50',
        subColor: 'text-white/90',
      };
  }
}

export const MovieTitleLogo: React.FC<MovieTitleLogoProps> = ({
  title,
  logoUrl,
  imdbId,
  tmdbId,
  mediaType,
  size = 'card',
  className = '',
  loading = 'lazy',
  fetchPriority = 'auto',
}) => {
  const [hasError, setHasError] = useState(false);
  const [currentSrcIndex, setCurrentSrcIndex] = useState(0);

  // Build candidate fallback logo URLs (prioritizes IMDb MetaHub, then server TMDB/title Cinemeta resolver)
  const candidateUrls = useMemo(() => {
    const list: string[] = [];
    if (logoUrl && !logoUrl.includes('tmdb%3A')) list.push(logoUrl);

    const cleanImdb = imdbId && /^tt\d{4,12}$/i.test(imdbId) ? imdbId.toLowerCase() : null;
    const cleanTmdb = tmdbId ? Number(tmdbId) : null;
    const cleanTitle = (title || '').trim();

    if (cleanImdb) {
      const u1 = `/api/watchmode/artwork?u=${encodeURIComponent(`https://live.metahub.space/logo/medium/${cleanImdb}/img`)}`;
      const u2 = `/api/watchmode/artwork?u=${encodeURIComponent(`https://images.metahub.space/logo/medium/${cleanImdb}/img`)}`;
      if (!list.includes(u1)) list.push(u1);
      if (!list.includes(u2)) list.push(u2);
    }
    if ((cleanTmdb && Number.isFinite(cleanTmdb) && cleanTmdb > 0) || cleanTitle) {
      const qs = new URLSearchParams();
      if (cleanImdb) qs.set('imdb', cleanImdb);
      if (cleanTmdb && Number.isFinite(cleanTmdb) && cleanTmdb > 0) qs.set('tmdb', String(cleanTmdb));
      if (mediaType) qs.set('type', mediaType);
      if (cleanTitle) qs.set('title', cleanTitle);
      const u3 = `/api/watchmode/logo?${qs.toString()}`;
      if (!list.includes(u3)) list.push(u3);
    }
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
        ? 'max-h-20 sm:max-h-24 lg:max-h-28 max-w-[340px] w-auto object-contain object-left'
        : size === 'modal'
        ? 'max-h-12 sm:max-h-14 max-w-[75%] w-auto object-contain object-left'
        : size === 'compact'
        ? 'max-h-10 max-w-[78%] w-auto object-contain'
        : 'max-h-11 sm:max-h-12 max-w-[80%] w-auto object-contain';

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
        transition={{ 
          duration: 0.5, 
          ease: [0.25, 0.46, 0.45, 0.94],
          type: 'spring',
          stiffness: 200,
          damping: 25
        }}
        className={`${imgSizeClass} drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] ${className}`}
      />
    );
  }

  // --- Cinematic Typographic Title Logo Mark Fallback ---
  // Transforms any title into a stylized, theatrical movie logo instead of plain text
  const cleanTitle = (title || 'Untitled').trim();
  const theme = getCinematicTheme(cleanTitle);

  // Check if title has a subtitle divider like ":" or " - " or " – "
  let mainPart = cleanTitle;
  let subPart: string | null = null;

  if (cleanTitle.includes(':')) {
    const parts = cleanTitle.split(':');
    mainPart = parts[0].trim();
    subPart = parts.slice(1).join(':').trim();
  } else if (cleanTitle.includes(' - ')) {
    const parts = cleanTitle.split(' - ');
    mainPart = parts[0].trim();
    subPart = parts.slice(1).join(' - ').trim();
  }

  const isHero = size === 'hero';
  const isModal = size === 'modal';
  const isCompact = size === 'compact';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ 
        duration: 0.5, 
        ease: [0.25, 0.46, 0.45, 0.94],
        type: 'spring',
        stiffness: 200,
        damping: 25
      }}
      className={`inline-flex flex-col select-none ${
        isHero || isModal ? 'items-start text-left' : 'items-center text-center'
      } ${className}`}
      style={{
        maxWidth: isHero ? '520px' : isModal ? '360px' : '90%',
      }}
    >
      {/* Main Title Wordmark */}
      <div
        className={`font-black uppercase tracking-[0.14em] sm:tracking-[0.18em] leading-[1.05] bg-gradient-to-b ${theme.gradient} bg-clip-text text-transparent ${theme.glow}`}
        style={{
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif',
          fontSize: isHero
            ? 'clamp(1.75rem, 4vw, 3rem)'
            : isModal
            ? 'clamp(1.25rem, 2.8vw, 1.75rem)'
            : isCompact
            ? '0.72rem'
            : 'clamp(0.72rem, 1.9vw, 0.88rem)',
          WebkitTextStroke: '0.4px rgba(0,0,0,0.6)',
        }}
      >
        {mainPart}
      </div>

      {/* Theatrical Subtitle with hairline rule dividers */}
      {subPart && (
        <div
          className={`flex items-center gap-1.5 sm:gap-2 mt-1 w-full ${
            isHero || isModal ? 'justify-start' : 'justify-center'
          }`}
        >
          <span
            className={`h-[1px] flex-1 max-w-[28px] bg-gradient-to-r from-transparent ${theme.ruleColor} to-transparent`}
          />
          <span
            className={`font-semibold uppercase tracking-[0.22em] sm:tracking-[0.26em] text-[10px] sm:text-[11px] leading-tight ${theme.subColor} drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]`}
          >
            {subPart}
          </span>
          <span
            className={`h-[1px] flex-1 max-w-[28px] bg-gradient-to-r from-transparent ${theme.ruleColor} to-transparent`}
          />
        </div>
      )}

      {/* Subtle bottom cinematic accent bar for single-line titles */}
      {!subPart && (
        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 0.8 }}
          transition={{ 
            delay: 0.12, 
            duration: 0.5, 
            ease: [0.25, 0.46, 0.45, 0.94],
            type: 'spring',
            stiffness: 300,
            damping: 20
          }}
          className={`h-[1.5px] w-8 sm:w-12 mt-1 rounded-full bg-gradient-to-r from-transparent ${theme.ruleColor} to-transparent opacity-80`}
        />
      )}
    </motion.div>
  );
};
