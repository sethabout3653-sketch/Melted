import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { X, Play, Star, ExternalLink, Clock } from 'lucide-react';
import {
  watchmodeService,
  WatchmodeMedia,
  WatchmodeEpisode,
  WatchmodeSource,
  getBackdropUrl,
  getPosterUrl,
  getTitleLogoUrl,
  handleWatchmodeImgError,
  getTitleReleaseAvailability,
} from '../services/watchmodeService';
import { watchHistoryService } from '../services/watchHistoryService';
import { modalBackdropVariants, modalPanelVariants, smoothEase } from '../utils/animations';
import { MovieTitleLogo } from './MovieTitleLogo';
import { BorderBeam } from './magicui/border-beam';
import { ShimmerButton } from './magicui/shimmer-button';

const RELEASE_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatRealReleaseDate(raw?: string | null): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return value;
  return `${RELEASE_MONTHS[month - 1]} ${day}, ${year}`;
}

interface MediaDetailModalProps {
  media: WatchmodeMedia;
  onClose: () => void;
  onPlay: (season: number, episode: number, enrichedMedia?: WatchmodeMedia) => void;
  onSelectMedia?: (media: WatchmodeMedia) => void;
}

export const MediaDetailModal: React.FC<MediaDetailModalProps> = ({ media, onClose, onPlay, onSelectMedia }) => {
  const [detailedMedia, setDetailedMedia] = useState<WatchmodeMedia>(media);
  const [cast, setCast] = useState<{ id: number; name: string; character: string; profile_path: string | null }[]>([]);
  const [contentRating, setContentRating] = useState<string | null>(media.content_rating || null);
  const [recommendations, setRecommendations] = useState<WatchmodeMedia[]>([]);
  const [watchSources, setWatchSources] = useState<WatchmodeSource[]>(media.sources || []);
  const [seasonEpisodes, setSeasonEpisodes] = useState<WatchmodeEpisode[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<number>(() => {
    const saved = watchHistoryService.getLatest(media.id, 'tv');
    return saved?.season || 1;
  });
  const [selectedEpisode, setSelectedEpisode] = useState<number>(() => {
    const saved = watchHistoryService.getLatest(media.id, 'tv');
    return saved?.episode || 1;
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [modalLogoFailed, setModalLogoFailed] = useState<boolean>(false);

  const isTV =
    detailedMedia.media_type === 'tv' ||
    (detailedMedia.media_type !== 'movie' && (!!detailedMedia.first_air_date || (!detailedMedia.title && !!detailedMedia.name)));

  const savedProgress =
    watchHistoryService.getLatest(detailedMedia.id, isTV ? 'tv' : 'movie') ||
    (detailedMedia.tmdb_id ? watchHistoryService.getLatest(detailedMedia.tmdb_id, isTV ? 'tv' : 'movie') : null) ||
    watchHistoryService.getLatest(media.id, isTV ? 'tv' : 'movie');
  const hasContinueProgress = Boolean(
    savedProgress &&
      savedProgress.progress < 95 &&
      (savedProgress.progress >= 1 || savedProgress.currentTime >= 15)
  );
  const continuePct = hasContinueProgress && savedProgress
    ? Math.min(99, Math.max(2, Math.round(savedProgress.progress || 2)))
    : 0;
  const continueRemainingLabel = (() => {
    if (!hasContinueProgress || !savedProgress || !savedProgress.duration || savedProgress.duration <= savedProgress.currentTime) {
      return '';
    }
    const leftMin = Math.max(1, Math.round((savedProgress.duration - savedProgress.currentTime) / 60));
    if (leftMin < 60) return `${leftMin}m left`;
    const h = Math.floor(leftMin / 60);
    const m = leftMin % 60;
    return m > 0 ? `${h}h ${m}m left` : `${h}h left`;
  })();
  const continueSeason = savedProgress?.season || selectedSeason;
  const continueEpisode = savedProgress?.episode || selectedEpisode;

  useEffect(() => {
    setDetailedMedia(media);
    setModalLogoFailed(false);
    setContentRating(media.content_rating || null);
    setCast([]);
    setRecommendations([]);
    setWatchSources(media.sources || []);
    setSeasonEpisodes([]);
    const saved = watchHistoryService.getLatest(media.id, 'tv');
    setSelectedSeason(saved?.season || 1);
    setSelectedEpisode(saved?.episode || 1);
  }, [media]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    watchmodeService.rememberWatchmodeId(media);
    const mType: 'movie' | 'tv' =
      media.media_type === 'tv' || (media.media_type !== 'movie' && (!!media.first_air_date || (!media.title && !!media.name)))
        ? 'tv'
        : 'movie';

    setIsLoading(true);

    // 1. Primary details first — update modal immediately without waiting for cast/similar
    const detailsReq = mType === 'tv' ? watchmodeService.getTVDetails(media.id) : watchmodeService.getMovieDetails(media.id);
    detailsReq
      .then((fullDetails) => {
        if (cancelled) return;
        if (fullDetails) {
          setDetailedMedia((prev) => ({
            ...fullDetails,
            release_date: fullDetails.release_date || prev.release_date,
            first_air_date: fullDetails.first_air_date || prev.first_air_date,
            theatrical_release_date: fullDetails.theatrical_release_date || prev.theatrical_release_date,
            digital_release_date: fullDetails.digital_release_date || prev.digital_release_date,
            poster_path: fullDetails.poster_path || prev.poster_path,
            backdrop_path: fullDetails.backdrop_path || fullDetails.poster_path || prev.backdrop_path,
            provider_artwork_url: null,
            provider_artwork_source: null,
          }));
          setWatchSources(Array.isArray(fullDetails.sources) ? fullDetails.sources : []);
          if (fullDetails.content_rating) {
            setContentRating(fullDetails.content_rating);
          }
          if (mType === 'tv') {
            const validSeasonsList = (fullDetails.seasons || [])
              .filter((s) => s.season_number > 0)
              .sort((a, b) => a.season_number - b.season_number);
            const firstSeason = validSeasonsList[0]?.season_number || 1;
            setSelectedSeason((prev) =>
              validSeasonsList.some((s) => s.season_number === prev) ? prev : firstSeason
            );
          }
        }
        if (!fullDetails?.sources?.length) {
          watchmodeService.getTitleSources(media.id, mType).then((srcs) => {
            if (!cancelled && srcs.length > 0) setWatchSources(srcs);
          }).catch(() => {});
        }
      })
      .catch((e) => {
        console.warn('Failed to load modal details:', e);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    // 2. Cast loads independently
    watchmodeService.getCredits(media.id, mType)
      .then((cList) => {
        if (!cancelled) setCast(cList);
      })
      .catch(() => {});

    // 3. Recommendations stream in last without blocking the modal
    watchmodeService.getRecommendations(media.id, mType)
      .then((recs) => {
        if (!cancelled) setRecommendations(recs);
      })
      .catch(() => {});

    return () => { cancelled = true; };
  }, [media.id, media.watchmode_id, media.media_type, media.first_air_date, media.title, media.name, media.content_rating]);

  useEffect(() => {
    if (!isTV) return;
    let cancelled = false;
    const loadSeasonEps = async () => {
      try {
        const seasonData = await watchmodeService.getTVSeason(detailedMedia.id, selectedSeason);
        if (!cancelled) {
          const eps = seasonData.episodes || [];
          setSeasonEpisodes(eps);
          setSelectedEpisode((prev) => (eps.some((ep) => ep.episode_number === prev) ? prev : eps[0]?.episode_number || 1));
        }
      } catch {}
    };
    void loadSeasonEps();
    return () => { cancelled = true; };
  }, [selectedSeason, detailedMedia.id, isTV]);

  const validSeasons = (detailedMedia.seasons || [])
    .filter((s) => s.season_number > 0)
    .sort((a, b) => a.season_number - b.season_number);
  const runtimeMinutes = detailedMedia.runtime || detailedMedia.episode_run_time?.[0] || 0;
  const releaseYear = (detailedMedia.release_date || detailedMedia.first_air_date || '').slice(0, 4);
  const safeExternalUrl = (raw?: string | null): string | null => {
    if (!raw) return null;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
    } catch {
      return null;
    }
  };
  const safeTrailerUrl = safeExternalUrl(detailedMedia.trailer);
  const formatSourceType = (type: string): string => {
    if (type === 'sub') return 'Stream';
    if (type === 'free') return 'Free';
    if (type === 'tve') return 'TV';
    if (type === 'rent') return 'Rent';
    if (type === 'buy') return 'Buy';
    return type || 'Watch';
  };
  const releaseAvailability = getTitleReleaseAvailability(
    detailedMedia,
    !isLoading ? watchSources : detailedMedia.sources
  );

  const modalContent = (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-[99999] bg-black/80 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={detailedMedia.title || detailedMedia.name || 'Media details'}
    >
      <div
        className="min-h-full w-full flex items-start sm:items-center justify-center p-2 sm:p-6"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          variants={modalPanelVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="frost-modal-dark relative w-full max-w-5xl text-white rounded-3xl overflow-hidden my-2 sm:my-6"
        >
          <BorderBeam size={170} duration={14} borderWidth={1.2} />
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="press absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur-md text-white/90 hover:text-white flex items-center justify-center transition-colors cursor-pointer border border-white/15"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Hero Backdrop Preview Header */}
          <div className="relative w-full bg-[#060914]">
            <div className="relative w-full aspect-video overflow-hidden bg-[#060914] flex items-end">
              <img
                src={getBackdropUrl(detailedMedia.backdrop_path || detailedMedia.poster_path)}
                alt={detailedMedia.title || detailedMedia.name || 'Preview'}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center"
                onError={(e) => handleWatchmodeImgError(e, detailedMedia.backdrop_path || detailedMedia.poster_path)}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b1020] via-[#0b1020]/20 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0b1020]/55 via-transparent to-transparent" />

              {/* Mobile: keep only the clean title logo overlaid on top of the textless backdrop */}
              <div className="relative z-10 w-full p-4 sm:hidden">
                <MovieTitleLogo
                  title={detailedMedia.title || detailedMedia.name || 'Title'}
                  logoUrl={getTitleLogoUrl(detailedMedia)}
                  imdbId={detailedMedia.imdb_id}
                  tmdbId={detailedMedia.tmdb_id}
                  mediaType={isTV ? 'tv' : 'movie'}
                  size="modal"
                />
              </div>

              {/* Desktop / tablet: full overlay layout */}
              <div className="hidden sm:flex relative z-10 w-full p-8 items-end justify-between gap-5">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-white/85 mb-2 tabular-nums">
                    <span className="text-[var(--brand-accent-tint)] font-semibold">
                      {isTV ? 'Series' : 'Movie'}
                    </span>
                    {contentRating && (
                      <>
                        <span aria-hidden="true" className="text-white/40">·</span>
                        <span className="text-white/95 font-semibold">{contentRating}</span>
                      </>
                    )}
                    {releaseYear && (
                      <>
                        <span aria-hidden="true" className="text-white/40">·</span>
                        <span>{releaseYear}</span>
                      </>
                    )}
                    {runtimeMinutes > 0 && (
                      <>
                        <span aria-hidden="true" className="text-white/40">·</span>
                        <span>{runtimeMinutes} min</span>
                      </>
                    )}
                    {detailedMedia.vote_average !== undefined && detailedMedia.vote_average > 0 && (
                      <>
                        <span aria-hidden="true" className="text-white/40">·</span>
                        <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                          ★ {detailedMedia.vote_average.toFixed(1)}
                        </span>
                      </>
                    )}
                  </div>

                  <MovieTitleLogo
                    title={detailedMedia.title || detailedMedia.name || 'Title'}
                    logoUrl={getTitleLogoUrl(detailedMedia)}
                    imdbId={detailedMedia.imdb_id}
                    tmdbId={detailedMedia.tmdb_id}
                    mediaType={isTV ? 'tv' : 'movie'}
                    size="hero"
                  />
                  {detailedMedia.tagline && (
                    <p className="mt-1.5 text-sm text-white/75 italic">
                      {detailedMedia.tagline}
                    </p>
                  )}
                </div>

                {/* Play / Release Gate & Trailer Buttons */}
                <div className="flex flex-col items-end gap-2.5 shrink-0">
                  <div className="flex items-center gap-3">
                    {releaseAvailability.unavailable ? (
                      <button
                        type="button"
                        disabled
                        className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 text-white/60 border border-white/15 font-semibold text-sm cursor-not-allowed shrink-0 min-h-[44px]"
                      >
                        <Clock className="w-4 h-4 text-amber-300" />
                        <span>
                          {releaseAvailability.waitDateLabel && releaseAvailability.waitDateLabel !== 'TBA'
                            ? `Wait till ${releaseAvailability.waitDateLabel}`
                            : 'Release date TBA'}
                        </span>
                      </button>
                    ) : (
                      <ShimmerButton
                        type="button"
                        onClick={() =>
                          onPlay(
                            hasContinueProgress && isTV ? continueSeason : selectedSeason,
                            hasContinueProgress && isTV ? continueEpisode : selectedEpisode,
                            {
                              ...detailedMedia,
                              sources: watchSources.length > 0 ? watchSources : detailedMedia.sources,
                            }
                          )
                        }
                        className="px-6 py-3 h-auto rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-semibold text-[15px] shadow-xl min-h-[44px]"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>
                          {hasContinueProgress
                            ? isTV
                              ? `Continue S${continueSeason} E${continueEpisode}`
                              : 'Continue watching'
                            : isTV
                              ? `Play S${selectedSeason} E${selectedEpisode}`
                              : 'Watch now'}
                        </span>
                      </ShimmerButton>
                    )}
                    {safeTrailerUrl && (
                      <a
                        href={safeTrailerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="press inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-semibold text-sm border border-white/15 transition-colors cursor-pointer shrink-0 min-h-[44px]"
                      >
                        <ExternalLink className="w-4 h-4" />
                        Trailer
                      </a>
                    )}
                  </div>
                  {hasContinueProgress && !releaseAvailability.unavailable && (
                    <div className="w-full max-w-[260px] space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: continuePct / 100 }}
                          transition={{ duration: 0.36, ease: smoothEase, delay: 0.1 }}
                          className="h-full w-full origin-left rounded-full bg-[var(--brand-blue)]"
                        />
                      </div>
                      <p className="text-[11px] font-medium text-white/75 text-right tabular-nums">
                        {isTV ? `Continue S${continueSeason} E${continueEpisode} · ` : ''}
                        {continuePct}% watched
                        {continueRemainingLabel ? ` · ${continueRemainingLabel}` : ''}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {releaseAvailability.unavailable && (
              <div className="hidden sm:flex items-start gap-3 mx-8 mt-1 mb-2 px-4 py-3 rounded-xl bg-amber-500/12 border border-amber-400/30 text-amber-100">
                <Clock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{releaseAvailability.message}</p>
                  {releaseAvailability.subMessage && (
                    <p className="text-xs text-white/65 mt-0.5">{releaseAvailability.subMessage}</p>
                  )}
                </div>
              </div>
            )}

            {/* Mobile metadata & action buttons beneath the clean artwork */}
            <div className="sm:hidden bg-[#0b1020] px-4 pt-3 pb-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-white/85 tabular-nums">
                <span className="text-[var(--brand-accent-tint)] font-semibold">
                  {isTV ? 'Series' : 'Movie'}
                </span>
                {contentRating && (
                  <>
                    <span aria-hidden="true" className="text-white/40">·</span>
                    <span className="text-white/95 font-semibold">{contentRating}</span>
                  </>
                )}
                {releaseYear && (
                  <>
                    <span aria-hidden="true" className="text-white/40">·</span>
                    <span>{releaseYear}</span>
                  </>
                )}
                {runtimeMinutes > 0 && (
                  <>
                    <span aria-hidden="true" className="text-white/40">·</span>
                    <span>{runtimeMinutes} min</span>
                  </>
                )}
                {detailedMedia.vote_average !== undefined && detailedMedia.vote_average > 0 && (
                  <>
                    <span aria-hidden="true" className="text-white/40">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                      ★ {detailedMedia.vote_average.toFixed(1)}
                    </span>
                  </>
                )}
              </div>
              {detailedMedia.tagline && (
                <p className="text-xs text-white/75 italic">{detailedMedia.tagline}</p>
              )}
              {releaseAvailability.unavailable && (
                <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-500/12 border border-amber-400/30 text-amber-100">
                  <Clock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{releaseAvailability.message}</p>
                    {releaseAvailability.subMessage && (
                      <p className="text-[11px] text-white/65 mt-0.5">{releaseAvailability.subMessage}</p>
                    )}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-3 w-full">
                {releaseAvailability.unavailable ? (
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 text-white/60 border border-white/15 font-semibold text-sm cursor-not-allowed shrink-0 flex-1 min-h-[44px]"
                  >
                    <Clock className="w-4 h-4 text-amber-300" />
                    <span>
                      {releaseAvailability.waitDateLabel && releaseAvailability.waitDateLabel !== 'TBA'
                        ? `Wait till ${releaseAvailability.waitDateLabel}`
                        : 'Release date TBA'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onPlay(
                        hasContinueProgress && isTV ? continueSeason : selectedSeason,
                        hasContinueProgress && isTV ? continueEpisode : selectedEpisode,
                        {
                          ...detailedMedia,
                          sources: watchSources.length > 0 ? watchSources : detailedMedia.sources,
                        }
                      )
                    }
                    className="press inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-white hover:bg-slate-200 text-slate-950 font-semibold text-sm shadow-xl transition-colors cursor-pointer shrink-0 flex-1 min-h-[44px]"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {hasContinueProgress
                      ? isTV
                        ? `Continue S${continueSeason} E${continueEpisode}`
                        : 'Continue watching'
                      : isTV
                        ? `Play S${selectedSeason} E${selectedEpisode}`
                        : 'Watch now'}
                  </button>
                )}
                {safeTrailerUrl && (
                  <a
                    href={safeTrailerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="press inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm border border-white/15 transition-colors cursor-pointer shrink-0 min-h-[44px]"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Trailer
                  </a>
                )}
              </div>
              {hasContinueProgress && !releaseAvailability.unavailable && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: continuePct / 100 }}
                      transition={{ duration: 0.36, ease: smoothEase, delay: 0.1 }}
                      className="h-full w-full origin-left rounded-full bg-[var(--brand-blue)]"
                    />
                  </div>
                  <p className="text-[11px] font-medium text-white/70 tabular-nums">
                    {isTV ? `Continue S${continueSeason} E${continueEpisode} · ` : ''}
                    {continuePct}% watched
                    {continueRemainingLabel ? ` · ${continueRemainingLabel}` : ''}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Modal Body Content */}
          <div className="p-5 sm:p-8 space-y-8">
            {/* Overview & Genres */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-3">
                <h3 className="text-sm font-semibold text-white/90">Overview</h3>
                <p className="text-sm sm:text-[15px] text-white/75 leading-relaxed">
                  {detailedMedia.overview || (isLoading ? 'Loading synopsis...' : 'No synopsis available for this title.')}
                </p>

                {detailedMedia.genres && detailedMedia.genres.length > 0 && (
                  <p className="text-xs text-white/55 pt-1">
                    {detailedMedia.genres.map((g) => g.name).join(' · ')}
                  </p>
                )}

                {detailedMedia.will_you_like_this && (
                  <p className="text-xs text-white/60 leading-relaxed pt-1 border-t border-white/10">
                    {detailedMedia.will_you_like_this}
                  </p>
                )}
              </div>

              {/* Meta Details Card */}
              <div className="bg-white/[0.05] rounded-2xl p-4 border border-white/[0.08] space-y-2.5 text-xs">
                <h3 className="text-xs font-medium text-white/60 mb-2">Details</h3>
                {contentRating && (
                  <div className="flex items-center justify-between">
                    <span className="text-white/50">Rating</span>
                    <span className="font-semibold text-white">{contentRating}</span>
                  </div>
                )}
                {detailedMedia.vote_average > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-white/50">User Score</span>
                    <span className="font-bold text-amber-400 flex items-center gap-1 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {detailedMedia.vote_average.toFixed(1)} / 10
                    </span>
                  </div>
                )}
                {typeof detailedMedia.critic_score === 'number' && detailedMedia.critic_score > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-white/50">Critic Score</span>
                    <span className="font-bold text-emerald-400 tabular-nums">{detailedMedia.critic_score}%</span>
                  </div>
                )}
                {releaseYear && (
                  <div className="flex items-center justify-between">
                    <span className="text-white/50">Released</span>
                    <span className="font-semibold text-white">
                      {formatRealReleaseDate(detailedMedia.release_date || detailedMedia.first_air_date)}
                    </span>
                  </div>
                )}
                {!isTV &&
                  detailedMedia.digital_release_date &&
                  detailedMedia.digital_release_date !== detailedMedia.release_date && (
                    <div className="flex items-center justify-between">
                      <span className="text-white/50">Digital</span>
                      <span className="font-semibold text-white">
                        {formatRealReleaseDate(detailedMedia.digital_release_date)}
                      </span>
                    </div>
                  )}
                {detailedMedia.networks && detailedMedia.networks.length > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/50">Network</span>
                    <span className="font-semibold text-white truncate">{detailedMedia.networks.join(', ')}</span>
                  </div>
                )}
                {isTV && detailedMedia.number_of_seasons && (
                  <div className="flex items-center justify-between">
                    <span className="text-white/50">Seasons</span>
                    <span className="font-semibold text-white">
                      {detailedMedia.number_of_seasons}
                      {detailedMedia.number_of_episodes ? ` (${detailedMedia.number_of_episodes} episodes)` : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Watchmode Streaming Availability */}
            {watchSources.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-medium text-white/60">Where to watch</h3>
                <div className="flex flex-wrap gap-2.5">
                  {watchSources.slice(0, 12).map((src) => {
                    const href = safeExternalUrl(src.web_url);
                    const inner = (
                      <>
                        {src.logo_100px && (
                          <img
                            src={src.logo_100px}
                            alt={src.name}
                            className="w-6 h-6 rounded-md object-contain bg-white/10 shrink-0"
                            loading="lazy"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{src.name}</div>
                          <div className="text-[10px] text-white/55 flex items-center gap-1.5">
                            <span>{formatSourceType(src.type)}</span>
                            {src.format ? <span>· {src.format}</span> : null}
                            {typeof src.price === 'number' ? <span>· ${src.price.toFixed(2)}</span> : null}
                          </div>
                        </div>
                        {href && <ExternalLink className="w-3 h-3 text-white/40 ml-1 shrink-0" />}
                      </>
                    );
                    const key = `${src.source_id}-${src.type}-${src.region}`;
                    if (href) {
                      return (
                        <motion.a
                          key={key}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          whileHover={{ y: -2, scale: 1.02 }}
                          whileTap={{ scale: 0.97 }}
                          transition={{ type: 'spring', stiffness: 480, damping: 30, mass: 0.5 }}
                          className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/25 transition-colors cursor-pointer"
                        >
                          {inner}
                        </motion.a>
                      );
                    }
                    return (
                      <motion.div
                        key={key}
                        whileHover={{ y: -2, scale: 1.02 }}
                        transition={{ type: 'spring', stiffness: 480, damping: 30, mass: 0.5 }}
                        className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                      >
                        {inner}
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Hulu / Disney+ Style Episodes Grid with Thumbnails */}
            {isTV && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <span>Episodes</span>
                    <span className="text-xs text-white/50 font-normal">{seasonEpisodes.length} episodes</span>
                  </h3>
                  <select
                    value={selectedSeason}
                    onChange={(e) => {
                      setSelectedSeason(Number(e.target.value));
                      setSelectedEpisode(1);
                    }}
                    aria-label="Select season"
                    className="bg-black/50 border border-white/20 rounded-lg px-3.5 py-2 text-xs font-semibold text-white focus:outline-none focus:border-[var(--brand-blue)] min-h-[40px]"
                  >
                    {(validSeasons.length > 0 ? validSeasons : [{ season_number: selectedSeason, episode_count: seasonEpisodes.length || 1 }]).map((s) => (
                      <option key={s.season_number} value={s.season_number} className="bg-slate-900 text-white">
                        Season {s.season_number} ({s.episode_count} episodes)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto pr-1">
                  {seasonEpisodes.map((ep) => {
                    const isSelected = selectedEpisode === ep.episode_number;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => {
                          setSelectedEpisode(ep.episode_number);
                          onPlay(selectedSeason, ep.episode_number, {
                            ...detailedMedia,
                            sources: watchSources.length > 0 ? watchSources : detailedMedia.sources,
                          });
                        }}
                        className={`press group text-left rounded-xl overflow-hidden border transition-colors cursor-pointer flex flex-col ${
                          isSelected
                            ? 'bg-[var(--brand-blue)]/20 border-[var(--brand-blue)] shadow-lg'
                            : 'bg-white/5 hover:bg-white/10 border-white/10'
                        }`}
                      >
                        <div className="relative aspect-video bg-black/50 w-full overflow-hidden">
                          <img
                            src={
                              ep.still_path
                                ? getBackdropUrl(ep.still_path, 'w780')
                                : getBackdropUrl(detailedMedia.backdrop_path || detailedMedia.poster_path, 'w780')
                            }
                            alt={ep.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={(e) =>
                              handleWatchmodeImgError(
                                e,
                                ep.still_path || detailedMedia.backdrop_path || detailedMedia.poster_path
                              )
                            }
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                          <span className="absolute bottom-2 left-2 bg-black/80 text-white text-[10px] font-bold px-2 py-0.5 rounded">
                            E{ep.episode_number}
                          </span>
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <div className="w-10 h-10 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center shadow-lg">
                              <Play className="w-4 h-4 fill-current translate-x-0.5" />
                            </div>
                          </div>
                        </div>
                        <div className="p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold text-white truncate">
                              {ep.episode_number}. {ep.name}
                            </h4>
                            {ep.runtime ? (
                              <span className="text-[10px] text-white/45 shrink-0 tabular-nums">{ep.runtime}m</span>
                            ) : null}
                          </div>
                          {ep.air_date && (
                            <p className="text-[10px] text-white/40 tabular-nums">{ep.air_date}</p>
                          )}
                          <p className="text-[11px] text-white/60 line-clamp-2 leading-snug">
                            {ep.overview || 'Click to play episode'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cast Members Section */}
            {cast.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-white/60 mb-3">Top cast</h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {cast.map((actor) => (
                    <div key={actor.id} className="flex items-center gap-2.5 bg-white/5 rounded-xl p-2 border border-white/10">
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-white/10 shrink-0 flex items-center justify-center text-white/70 font-semibold text-sm">
                        {actor.profile_path ? (
                          <img
                            src={getPosterUrl(actor.profile_path, 'w185')}
                            alt={actor.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={(e) => handleWatchmodeImgError(e, actor.profile_path)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{(actor.name || '?').slice(0, 1).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-white truncate">{actor.name}</h4>
                        <p className="text-[10px] text-white/55 truncate">{actor.character}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recommendations Carousel */}
            {recommendations.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-white/60 mb-3">More like this</h3>
                <div className="flex items-stretch gap-3 overflow-x-auto pb-2 scrollbar-none">
                  {recommendations.map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => onSelectMedia?.(rec)}
                      className="press text-left flex-none w-44 sm:w-52 bg-white/5 hover:bg-white/10 rounded-xl overflow-hidden border border-white/10 hover:border-white/25 transition-colors cursor-pointer"
                    >
                      <div className="relative aspect-video bg-black/40">
                        <img
                          src={getBackdropUrl(rec.backdrop_path || rec.poster_path, 'w780')}
                          alt={rec.title || rec.name}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => handleWatchmodeImgError(e, rec.backdrop_path || rec.poster_path)}
                          className="w-full h-full object-cover object-center"
                        />
                        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/80 via-black/25 to-transparent pointer-events-none" />
                        {(() => {
                          const recLogo = getTitleLogoUrl(rec);
                          const recTitle = rec.title || rec.name || '';
                          return (
                            <div className="absolute inset-x-2 bottom-2 flex items-end justify-center pointer-events-none">
                              {recLogo ? (
                                <>
                                  <img
                                    src={recLogo}
                                    alt={recTitle}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                      const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                                      if (fallback) fallback.style.display = 'block';
                                    }}
                                    className="max-h-8 max-w-[80%] w-auto object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
                                  />
                                  <span
                                    style={{ display: 'none', textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}
                                    className="text-white text-[11px] font-bold text-center line-clamp-1"
                                  >
                                    {recTitle}
                                  </span>
                                </>
                              ) : (
                                <span
                                  className="text-white text-[11px] font-bold text-center line-clamp-1"
                                  style={{ textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}
                                >
                                  {recTitle}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                        {rec.content_rating && (
                          <span className="absolute top-1.5 left-1.5 bg-black/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded border border-white/20">
                            {rec.content_rating}
                          </span>
                        )}
                        {rec.vote_average > 0 && (
                          <span className="absolute top-1.5 right-1.5 bg-black/80 text-amber-400 text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 tabular-nums">
                            <Star className="w-2.5 h-2.5 fill-current" />
                            {rec.vote_average.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="p-2">
                        <h4 className="text-xs font-bold truncate text-white">{rec.title || rec.name}</h4>
                        <p className="text-[10px] text-white/50 mt-0.5">{(rec.release_date || rec.first_air_date || '').slice(0, 4)}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
