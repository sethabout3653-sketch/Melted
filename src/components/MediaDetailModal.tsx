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
  getTextlessArtworkUrl,
  getTitleLogoUrl,
  handleWatchmodeImgError,
  getTitleReleaseAvailability,
} from '../services/watchmodeService';
import { watchHistoryService } from '../services/watchHistoryService';
import { detectPreroll, preloadPreroll } from '../services/prerollService';
import { modalBackdropVariants, modalPanelVariants, smoothEase } from '../utils/animations';
import { MovieTitleLogo } from './MovieTitleLogo';
import { BorderBeam } from './magicui/border-beam';
import { ShimmerButton } from './magicui/shimmer-button';
import { SpotlightCard, BlurFade } from './aceternity';
import { MotionHighlight, RippleButton, SlidingNumber } from './animate-ui';
import { Button } from './ui/button';
import { Separator } from './ui/separator';

interface MediaDetailModalProps {
  media: WatchmodeMedia;
  onClose: () => void;
  onPlay: (season: number, episode: number, enrichedMedia?: WatchmodeMedia) => void;
  onSelectMedia?: (media: WatchmodeMedia) => void;
  isSaved?: boolean;
  onToggleSave?: (media: WatchmodeMedia) => void;
}

export const MediaDetailModal: React.FC<MediaDetailModalProps> = ({
  media,
  onClose,
  onPlay,
  onSelectMedia,
  isSaved = false,
  onToggleSave,
}) => {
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
  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const [showAllCast, setShowAllCast] = useState(false);

  const isTV =
    detailedMedia.media_type === 'tv' ||
    (detailedMedia.media_type !== 'movie' && (!!detailedMedia.first_air_date || (!detailedMedia.title && !!detailedMedia.name)));

  const savedProgress =
    watchHistoryService.getLatest(detailedMedia.id, isTV ? 'tv' : 'movie') ||
    (detailedMedia.tmdb_id ? watchHistoryService.getLatest(detailedMedia.tmdb_id, isTV ? 'tv' : 'movie') : null) ||
    watchHistoryService.getLatest(media.id, isTV ? 'tv' : 'movie');
  const isUpNextEpisode = Boolean(isTV && savedProgress?.isUpNext);
  const hasContinueProgress = Boolean(
    savedProgress &&
      (isUpNextEpisode ||
        (savedProgress.progress < 95 &&
          (savedProgress.progress >= 1 || savedProgress.currentTime >= 15)))
  );
  const continuePct = hasContinueProgress && savedProgress && !isUpNextEpisode
    ? Math.min(99, Math.max(2, Math.round(savedProgress.progress || 2)))
    : 0;
  const continueRemainingLabel = (() => {
    if (isUpNextEpisode) return 'Up next';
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
    setContentRating(media.content_rating || null);
    setCast([]);
    setRecommendations([]);
    setWatchSources(media.sources || []);
    setSeasonEpisodes([]);
    setOverviewExpanded(false);
    setShowAllCast(false);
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

  // Preload matching studio preroll in background so pressing Play starts instantly
  useEffect(() => {
    const matched = detectPreroll(detailedMedia);
    if (matched) preloadPreroll(matched);
  }, [detailedMedia]);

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

  const nonEmptyRegularSeasons = (detailedMedia.seasons || [])
    .filter((s) => s.season_number > 0 && s.episode_count > 0)
    .sort((a, b) => a.season_number - b.season_number);
  const validSeasons = nonEmptyRegularSeasons.length > 0
    ? nonEmptyRegularSeasons
    : (detailedMedia.seasons || []).filter((s) => s.episode_count > 0).sort((a, b) => a.season_number - b.season_number);
  const runtimeMinutes = detailedMedia.runtime || detailedMedia.episode_run_time?.[0] || 0;
  const releaseYear = String(
    detailedMedia.release_date ||
    detailedMedia.first_air_date ||
    detailedMedia.digital_release_date ||
    detailedMedia.theatrical_release_date ||
    ''
  ).slice(0, 4);
  const runtimeLabel = runtimeMinutes > 0
    ? `${Math.floor(runtimeMinutes / 60) > 0 ? `${Math.floor(runtimeMinutes / 60)}H ` : ''}${runtimeMinutes % 60 > 0 ? `${runtimeMinutes % 60}M` : Math.floor(runtimeMinutes / 60) > 0 ? '' : `${runtimeMinutes}M`}`
    : '';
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
      className="fixed inset-0 z-[99999] overflow-y-auto overscroll-contain bg-black/75 backdrop-blur-[5px]"
      role="dialog"
      aria-modal="true"
      aria-label={detailedMedia.title || detailedMedia.name || 'Media details'}
    >
      <div
        className="min-h-full w-full flex items-start justify-center px-0 py-0 sm:px-5 sm:py-8 lg:px-8"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          variants={modalPanelVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="frost-modal-dark relative my-0 sm:my-2 w-full max-w-[1220px] overflow-hidden rounded-none sm:rounded-xl border border-white/[0.10] bg-[#080809] text-white shadow-[0_28px_100px_rgba(0,0,0,0.72)]"
        >
          <BorderBeam size={190} duration={16} borderWidth={1} />

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute right-4 top-4 z-40 h-10 w-10 rounded-full border border-white/20 bg-black/65 text-white backdrop-blur-md hover:bg-black/90 hover:text-white"
          >
            <X className="h-4 w-4" />
          </Button>

          {/* Wide cinematic artwork header */}
          <section className="relative isolate w-full overflow-hidden bg-[#09090b]">
            <div className="relative aspect-[16/10] min-h-[360px] max-h-[720px] w-full sm:aspect-[16/9]">
              <img
                src={
                  getTextlessArtworkUrl(detailedMedia, 'backdrop', detailedMedia.backdrop_path || detailedMedia.poster_path) ||
                  getBackdropUrl(detailedMedia.backdrop_path || detailedMedia.poster_path)
                }
                alt={detailedMedia.title || detailedMedia.name || 'Preview'}
                referrerPolicy="no-referrer"
                loading="eager"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover object-center"
                onError={(e) => handleWatchmodeImgError(e, detailedMedia.backdrop_path || detailedMedia.poster_path)}
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080809] via-[#080809]/35 to-black/10" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080809]/80 via-[#080809]/25 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#080809] to-transparent" />

              <div className="absolute inset-x-0 bottom-0 z-10 flex items-end">
                <div className="w-full max-w-3xl space-y-3 px-5 pb-6 pt-20 sm:px-9 sm:pb-9 sm:pt-28">
                  {detailedMedia.tagline && (
                    <p className="max-w-xl text-xs italic text-white/85 drop-shadow sm:text-[15px]">
                      {detailedMedia.tagline}
                    </p>
                  )}

                  <div className="max-w-[520px]">
                    <MovieTitleLogo
                      title={detailedMedia.title || detailedMedia.name || 'Title'}
                      logoUrl={getTitleLogoUrl(detailedMedia)}
                      imdbId={detailedMedia.imdb_id}
                      tmdbId={detailedMedia.tmdb_id ?? detailedMedia.id}
                      mediaType={isTV ? 'tv' : 'movie'}
                      size="hero"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {releaseAvailability.unavailable ? (
                      <button
                        type="button"
                        disabled
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/10 px-5 text-sm font-semibold text-white/65"
                      >
                        <Clock className="h-4 w-4 text-amber-300" />
                        {releaseAvailability.waitDateLabel && releaseAvailability.waitDateLabel !== 'TBA'
                          ? `Wait till ${releaseAvailability.waitDateLabel}`
                          : 'Not released yet'}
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
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-black shadow-xl hover:bg-zinc-200"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        {hasContinueProgress
                          ? isTV
                            ? `${isUpNextEpisode ? 'Play next' : 'Continue'} S${continueSeason} E${continueEpisode}`
                            : 'Continue watching'
                          : isTV
                            ? `Play S${selectedSeason} E${selectedEpisode}`
                            : 'Play Now'}
                      </ShimmerButton>
                    )}

                    {onToggleSave && (
                      <button
                        type="button"
                        onClick={() => onToggleSave(detailedMedia)}
                        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold backdrop-blur-md transition-colors ${
                          isSaved
                            ? 'border-red-500/45 bg-red-600/25 text-red-100 hover:bg-red-600/35'
                            : 'border-white/20 bg-white/[0.09] text-white hover:bg-white/[0.16]'
                        }`}
                      >
                        <span aria-hidden="true">{isSaved ? '✓' : '＋'}</span>
                        {isSaved ? 'In My List' : 'Add to List'}
                      </button>
                    )}

                    {safeTrailerUrl && (
                      <a
                        href={safeTrailerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/[0.09] px-4 py-3 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/[0.16]"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Trailer
                      </a>
                    )}
                  </div>

                  {hasContinueProgress && !releaseAvailability.unavailable && (
                    <div className="max-w-[340px] space-y-1.5 pt-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: continuePct / 100 }}
                          transition={{ duration: 0.4, ease: smoothEase, delay: 0.1 }}
                          className="h-full w-full origin-left rounded-full bg-white"
                        />
                      </div>
                      <p className="text-[11px] font-medium text-white/75 tabular-nums">
                        {isTV ? `Continue S${continueSeason} E${continueEpisode} · ` : ''}
                        {continuePct}% watched
                        {continueRemainingLabel ? ` · ${continueRemainingLabel}` : ''}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Score and release metadata, directly below the artwork */}
          <div className="px-5 pt-5 sm:px-9 sm:pt-6">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/[0.13] pb-5 text-sm text-zinc-400">
              {Number(detailedMedia.vote_average) > 0 && (
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[28px] font-semibold leading-none tracking-tight text-[#f04452] tabular-nums">
                    {Number(detailedMedia.vote_average).toFixed(1)}
                  </span>
                  <span className="text-xs text-zinc-400">/ 10</span>
                  <Star className="ml-1 h-4 w-4 fill-amber-400 text-amber-400" />
                </div>
              )}
              {releaseYear && (
                <span className="border-l border-white/15 pl-5 tabular-nums">{releaseYear}</span>
              )}
              {runtimeLabel && (
                <span className="border-l border-white/15 pl-5 tabular-nums">{runtimeLabel}</span>
              )}
              <span className="border-l border-white/15 pl-5">{isTV ? 'Series' : 'Movie'}</span>
              {contentRating && (
                <span className="border-l border-white/15 pl-5">{contentRating}</span>
              )}
            </div>
          </div>

          {/* Overview and facts */}
          <div className="px-5 py-6 sm:px-9 sm:py-7">
            <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_280px]">
              <section className="min-w-0">
                <h3 className="mb-3 text-base font-semibold text-white">Overview</h3>
                <p className={`max-w-4xl text-sm leading-7 text-zinc-300 sm:text-[15px] ${overviewExpanded ? '' : 'line-clamp-3'}`}>
                  {detailedMedia.overview || (isLoading ? 'Loading synopsis...' : 'No synopsis available for this title.')}
                </p>
                {(detailedMedia.overview?.length || 0) > 220 && (
                  <button
                    type="button"
                    onClick={() => setOverviewExpanded((value) => !value)}
                    className="mt-2 text-sm font-medium text-[#f04452] transition-colors hover:text-red-300"
                  >
                    {overviewExpanded ? 'See less' : '...see more'}
                  </button>
                )}
                {detailedMedia.genres && detailedMedia.genres.length > 0 && (
                  <p className="mt-4 text-xs text-zinc-500">
                    {detailedMedia.genres.map((g) => g.name).join(' · ')}
                  </p>
                )}
                {detailedMedia.will_you_like_this && (
                  <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-relaxed text-zinc-400">
                    {detailedMedia.will_you_like_this}
                  </p>
                )}
              </section>

              <SpotlightCard className="h-fit space-y-3 rounded-lg border border-white/[0.10] bg-white/[0.035] p-4 text-xs">
                <h3 className="mb-1 text-sm font-semibold text-white">Details</h3>
                {contentRating && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-zinc-500">Rating</span>
                    <span className="font-semibold text-zinc-200">{contentRating}</span>
                  </div>
                )}
                {Number(detailedMedia.vote_average) > 0 && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-zinc-500">User Score</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-400 tabular-nums">
                      <Star className="h-3 w-3 fill-current" />
                      {Number(detailedMedia.vote_average).toFixed(1)} / 10
                    </span>
                  </div>
                )}
                {typeof detailedMedia.critic_score === 'number' && detailedMedia.critic_score > 0 && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-zinc-500">Critic Score</span>
                    <span className="font-semibold text-emerald-400 tabular-nums">
                      <SlidingNumber number={detailedMedia.critic_score} />%
                    </span>
                  </div>
                )}
                {detailedMedia.networks && detailedMedia.networks.length > 0 && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-zinc-500">Network</span>
                    <span className="truncate font-semibold text-zinc-200">{detailedMedia.networks.join(', ')}</span>
                  </div>
                )}
                {isTV && detailedMedia.number_of_seasons && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-zinc-500">Seasons</span>
                    <span className="font-semibold text-zinc-200 tabular-nums">
                      {detailedMedia.number_of_seasons}
                      {detailedMedia.number_of_episodes ? ` · ${detailedMedia.number_of_episodes} ep` : ''}
                    </span>
                  </div>
                )}
              </SpotlightCard>
            </div>
          </div>

          {/* Where to watch */}
          {watchSources.length > 0 && (
            <section className="mx-5 border-t border-white/[0.12] py-6 sm:mx-9">
              <h3 className="mb-3 text-sm font-semibold text-white">Where to watch</h3>
              <div className="flex flex-wrap gap-2.5">
                {watchSources.slice(0, 12).map((src) => {
                  const href = safeExternalUrl(src.web_url);
                  const inner = (
                    <>
                      {src.logo_100px && (
                        <img
                          src={src.logo_100px}
                          alt={src.name}
                          className="h-7 w-7 shrink-0 rounded-md bg-white/10 object-contain"
                          loading="lazy"
                        />
                      )}
                      <div className="min-w-0 text-left">
                        <div className="truncate text-xs font-semibold text-white">{src.name}</div>
                        <div className="flex items-center gap-1.5 text-[10px] text-zinc-400">
                          <span>{formatSourceType(src.type)}</span>
                          {src.format ? <span>· {src.format}</span> : null}
                          {typeof src.price === 'number' ? <span>· ${src.price.toFixed(2)}</span> : null}
                        </div>
                      </div>
                      {href && <ExternalLink className="ml-1 h-3 w-3 shrink-0 text-zinc-500" />}
                    </>
                  );
                  const key = `${src.source_id}-${src.type}-${src.region}`;
                  return href ? (
                    <motion.a
                      key={key}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      whileHover={{ y: -2 }}
                      className="inline-flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 transition-colors hover:border-white/25 hover:bg-white/[0.08]"
                    >
                      {inner}
                    </motion.a>
                  ) : (
                    <div key={key} className="inline-flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2">
                      {inner}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* TV episode picker remains available for series */}
          {isTV && (
            <section className="mx-5 border-t border-white/[0.12] py-6 sm:mx-9">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  Episodes
                  <span className="text-xs font-normal text-zinc-500 tabular-nums">
                    <SlidingNumber number={seasonEpisodes.length} /> in Season {selectedSeason}
                  </span>
                </h3>
                <div className="max-w-full overflow-x-auto scrollbar-none">
                  <MotionHighlight
                    activeId={String(selectedSeason)}
                    onActiveChange={(v) => {
                      setSelectedSeason(Number(v));
                      setSelectedEpisode(1);
                    }}
                    className="flex items-center gap-1 rounded-lg border border-white/[0.09] bg-white/[0.04] p-1"
                    itemClassName="whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-white/65 hover:text-white"
                    highlightClassName="rounded-md bg-[#f04452]/90 shadow-sm"
                    items={(validSeasons.length > 0
                      ? validSeasons
                      : [{ season_number: selectedSeason, episode_count: seasonEpisodes.length || 1 }]
                    ).map((s) => ({
                      id: String(s.season_number),
                      label: (
                        <span className={selectedSeason === s.season_number ? 'font-semibold text-white' : ''}>
                          Season {s.season_number}
                        </span>
                      ),
                    }))}
                  />
                </div>
              </div>

              <div className="grid max-h-[380px] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {seasonEpisodes.map((ep, epIdx) => {
                  const isSelected = selectedEpisode === ep.episode_number;
                  return (
                    <BlurFade key={ep.id} delay={Math.min(epIdx, 8) * 0.025} inView>
                      <RippleButton
                        type="button"
                        bare
                        rippleColor="rgba(240, 68, 82, 0.20)"
                        contentClassName="flex w-full flex-col text-left"
                        onClick={() => {
                          setSelectedEpisode(ep.episode_number);
                          onPlay(selectedSeason, ep.episode_number, {
                            ...detailedMedia,
                            sources: watchSources.length > 0 ? watchSources : detailedMedia.sources,
                          });
                        }}
                        className={`group flex w-full cursor-pointer flex-col overflow-hidden rounded-lg border text-left transition-colors ${
                          isSelected
                            ? 'border-[#f04452]/70 bg-[#f04452]/10'
                            : 'border-white/[0.09] bg-white/[0.035] hover:border-white/20 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-black/50">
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
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                          <span className="absolute bottom-2 left-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                            E{ep.episode_number}
                          </span>
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-zinc-950 shadow-lg">
                              <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                            </div>
                          </div>
                        </div>
                        <div className="space-y-1 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="truncate text-xs font-semibold text-white">
                              {ep.episode_number}. {ep.name}
                            </h4>
                            {ep.is_aired === false && ep.air_date ? (
                              <span className="shrink-0 text-[10px] text-amber-300/85">Airs {ep.air_date}</span>
                            ) : ep.runtime ? (
                              <span className="shrink-0 text-[10px] text-zinc-500">{ep.runtime}m</span>
                            ) : null}
                          </div>
                          <p className="line-clamp-2 text-[11px] leading-snug text-zinc-400">
                            {ep.overview || (ep.is_aired === false ? 'Not aired yet' : 'Tap to start watching')}
                          </p>
                        </div>
                      </RippleButton>
                    </BlurFade>
                  );
                })}
              </div>
            </section>
          )}

          {/* Cast portraits in a horizontal strip */}
          {cast.length > 0 && (
            <section className="mx-5 border-t border-white/[0.12] py-6 sm:mx-9">
              <h3 className="mb-4 text-sm font-semibold text-white">Casts</h3>
              <div className="flex items-start gap-4 overflow-x-auto pb-3 scrollbar-none sm:gap-5">
                {(showAllCast ? cast : cast.slice(0, 6)).map((actor) => (
                  <div key={actor.id} className="flex w-[88px] shrink-0 flex-col items-center gap-2 text-center sm:w-[96px]">
                    <div className="flex h-[82px] w-[82px] items-center justify-center overflow-hidden rounded-full border border-white/10 bg-zinc-800 text-lg font-semibold text-white/75 sm:h-[92px] sm:w-[92px]">
                      {actor.profile_path ? (
                        <img
                          src={getPosterUrl(actor.profile_path, 'w185')}
                          alt={actor.name}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => handleWatchmodeImgError(e, actor.profile_path)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span>{(actor.name || '?').slice(0, 1).toUpperCase()}</span>
                      )}
                    </div>
                    <span className="max-w-full truncate text-xs text-zinc-400">{actor.name}</span>
                    {actor.character && (
                      <span className="max-w-full truncate text-[10px] text-zinc-600">{actor.character}</span>
                    )}
                  </div>
                ))}
                {!showAllCast && cast.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCast(true)}
                    className="mt-7 flex h-10 min-w-12 shrink-0 items-center justify-center rounded-full px-2 text-lg font-semibold text-[#f04452] transition-colors hover:bg-white/[0.06]"
                    aria-label={`Show ${cast.length - 6} more cast members`}
                  >
                    +{cast.length - 6}
                  </button>
                )}
                {showAllCast && cast.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCast(false)}
                    className="mt-7 shrink-0 px-2 text-xs font-semibold text-[#f04452] hover:text-red-300"
                  >
                    Show less
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Recommendation shelf uses portrait poster cards like the browse page */}
          {recommendations.length > 0 && (
            <section className="mx-5 border-t border-white/[0.12] py-6 sm:mx-9">
              <h3 className="mb-4 text-sm font-semibold text-white">You may also like</h3>
              <div className="flex items-start gap-3 overflow-x-auto pb-4 scrollbar-none sm:gap-4">
                {recommendations.map((rec) => {
                  const recIsTV = rec.media_type === 'tv' || (!rec.title && !!rec.first_air_date);
                  const recTitle = rec.title || rec.name || 'Untitled';
                  const recPoster = getTextlessArtworkUrl(rec, 'poster', rec.poster_path || rec.backdrop_path) ||
                    getPosterUrl(rec.poster_path || rec.backdrop_path, 'w500');
                  const recYear = String(rec.release_date || rec.first_air_date || '').slice(0, 4);
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => onSelectMedia?.(rec)}
                      className="group w-[132px] shrink-0 cursor-pointer text-left sm:w-[160px]"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-white/[0.08] bg-zinc-900 transition-colors group-hover:border-white/25">
                        {recPoster ? (
                          <img
                            src={recPoster}
                            alt={recTitle}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={(e) => handleWatchmodeImgError(e, rec.poster_path || rec.backdrop_path)}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-zinc-900 px-3 text-center text-xs text-zinc-500">
                            {recTitle}
                          </div>
                        )}
                      </div>
                      <div className="space-y-1.5 px-0.5 pt-2.5">
                        <h4 className="line-clamp-2 min-h-8 text-xs font-semibold leading-snug text-white transition-colors group-hover:text-red-300">
                          {recTitle}
                        </h4>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-zinc-500 tabular-nums">
                          {Number(rec.vote_average) > 0 && (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                              <Star className="h-3 w-3 fill-current" />
                              {Number(rec.vote_average).toFixed(1)}
                            </span>
                          )}
                          {recYear && <span>{recYear}</span>}
                          <span>{recIsTV ? 'Series' : 'Movie'}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <div className="h-4" />
        </motion.div>
      </div>
    </motion.div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
