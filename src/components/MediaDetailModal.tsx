import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Play, Star, Clock, Calendar, Download } from 'lucide-react';
import { tmdbService, TMDBMedia, TMDBEpisode, getBackdropUrl, getPosterUrl } from '../services/tmdbService';

interface MediaDetailModalProps {
  media: TMDBMedia;
  onClose: () => void;
  onPlay: (season: number, episode: number) => void;
  onSelectMedia?: (media: TMDBMedia) => void;
}

export const MediaDetailModal: React.FC<MediaDetailModalProps> = ({ media, onClose, onPlay, onSelectMedia }) => {
  const [detailedMedia, setDetailedMedia] = useState<TMDBMedia>(media);
  const [cast, setCast] = useState<{ id: number; name: string; character: string; profile_path: string | null }[]>([]);
  const [contentRating, setContentRating] = useState<string | null>(media.content_rating || null);
  const [recommendations, setRecommendations] = useState<TMDBMedia[]>([]);
  const [seasonEpisodes, setSeasonEpisodes] = useState<TMDBEpisode[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [selectedEpisode, setSelectedEpisode] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const isTV =
    detailedMedia.media_type === 'tv' ||
    (detailedMedia.media_type !== 'movie' && (!!detailedMedia.first_air_date || (!detailedMedia.title && !!detailedMedia.name)));

  useEffect(() => {
    setDetailedMedia(media);
    setContentRating(media.content_rating || null);
    setCast([]);
    setRecommendations([]);
    setSeasonEpisodes([]);
    setSelectedSeason(1);
    setSelectedEpisode(1);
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
    const loadDetails = async () => {
      setIsLoading(true);
      const mType: 'movie' | 'tv' =
        media.media_type === 'tv' || (media.media_type !== 'movie' && (!!media.first_air_date || (!media.title && !!media.name)))
          ? 'tv'
          : 'movie';
      try {
        const [fullDetails, cList, rating, recs] = await Promise.all([
          mType === 'tv' ? tmdbService.getTVDetails(media.id) : tmdbService.getMovieDetails(media.id),
          tmdbService.getCredits(media.id, mType),
          media.content_rating ? Promise.resolve(media.content_rating) : tmdbService.getContentRating(media.id, mType),
          tmdbService.getRecommendations(media.id, mType),
        ]);

        if (cancelled) return;
        if (fullDetails) {
          setDetailedMedia(fullDetails);
          if (fullDetails.content_rating) {
            setContentRating(fullDetails.content_rating);
          } else if (rating) {
            setContentRating(rating);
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
        } else if (rating) {
          setContentRating(rating);
        }
        setCast(cList);
        setRecommendations(recs);
      } catch (e) {
        console.warn('Failed to load modal details:', e);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void loadDetails();
    return () => { cancelled = true; };
  }, [media.id, media.media_type, media.first_air_date, media.title, media.name, media.content_rating]);

  useEffect(() => {
    if (!isTV) return;
    let cancelled = false;
    const loadSeasonEps = async () => {
      try {
        const seasonData = await tmdbService.getTVSeason(detailedMedia.id, selectedSeason);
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

  const modalContent = (
    <div
      className="fixed inset-0 z-[99999] bg-black/80 backdrop-blur-md overflow-y-auto overscroll-contain animate-fadeIn"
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
        <div className="relative w-full max-w-5xl bg-[#111216] text-white rounded-2xl overflow-hidden border border-white/10 shadow-2xl my-2 sm:my-6">
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 z-30 w-11 h-11 rounded-full bg-black/65 hover:bg-black/90 text-white/85 hover:text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-md border border-white/15"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Hero Backdrop Preview Header */}
          <div className="relative w-full min-h-[280px] sm:min-h-[400px] overflow-hidden bg-slate-900 flex items-end">
            <img
              src={getBackdropUrl(detailedMedia.backdrop_path || detailedMedia.poster_path)}
              alt={detailedMedia.title || detailedMedia.name || 'Preview'}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111216] via-[#111216]/60 to-black/20" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#111216] via-[#111216]/40 to-transparent" />

            <div className="relative z-10 w-full p-5 sm:p-8 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-5">
              <div className="flex items-end gap-4 sm:gap-6 max-w-3xl">
                {detailedMedia.poster_path && (
                  <img
                    src={getPosterUrl(detailedMedia.poster_path, 'w342')}
                    alt={detailedMedia.title || detailedMedia.name || 'Poster'}
                    className="hidden sm:block w-28 md:w-36 aspect-[2/3] object-cover rounded-xl shadow-2xl border border-white/15 shrink-0"
                  />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2.5">
                    <span className="bg-[var(--brand-blue)] text-white text-[10px] font-extrabold px-2.5 py-1 rounded tracking-wide">
                      {isTV ? 'TV SERIES' : 'MOVIE'}
                    </span>
                    {contentRating && (
                      <span className="bg-white/15 backdrop-blur-sm text-white text-[11px] font-bold px-2.5 py-0.5 rounded border border-white/30">
                        {contentRating}
                      </span>
                    )}
                    {detailedMedia.vote_average !== undefined && detailedMedia.vote_average > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-400 text-xs font-bold tabular-nums bg-black/50 px-2 py-0.5 rounded">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {detailedMedia.vote_average.toFixed(1)}
                      </span>
                    )}
                    {releaseYear && (
                      <span className="inline-flex items-center gap-1 text-white/80 text-xs font-medium">
                        <Calendar className="w-3.5 h-3.5 text-white/50" />
                        {releaseYear}
                      </span>
                    )}
                    {runtimeMinutes > 0 && (
                      <span className="inline-flex items-center gap-1 text-white/80 text-xs font-medium">
                        <Clock className="w-3.5 h-3.5 text-white/50" />
                        {runtimeMinutes} min
                      </span>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-tight">
                    {detailedMedia.title || detailedMedia.name}
                  </h1>
                  {detailedMedia.tagline && (
                    <p className="mt-1.5 text-xs sm:text-sm text-white/65 italic">
                      {detailedMedia.tagline}
                    </p>
                  )}
                </div>
              </div>

              {/* Play & Download Buttons */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => onPlay(selectedSeason, selectedEpisode)}
                  className="press inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-xl bg-[var(--brand-blue)] hover:bg-[var(--brand-blue-hover)] text-white font-bold text-sm sm:text-base shadow-xl transition-all cursor-pointer shrink-0 flex-1 sm:flex-initial min-h-[44px]"
                >
                  <Play className="w-5 h-5 fill-current" />
                  {isTV ? `Play S${selectedSeason} E${selectedEpisode}` : 'Play Movie'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const cleanTitle = isTV
                      ? `${detailedMedia.title || detailedMedia.name || 'Show'}.S${selectedSeason}E${selectedEpisode}`
                      : `${detailedMedia.title || detailedMedia.name || 'Movie'}`;
                    const url = `/api/movie-server/download-media?id=${detailedMedia.id}&type=${isTV ? 'tv' : 'movie'}&season=${selectedSeason}&episode=${selectedEpisode}&title=${encodeURIComponent(cleanTitle)}`;
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${cleanTitle}.mp4`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                  }}
                  className="press inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm sm:text-base border border-white/20 shadow-xl transition-all cursor-pointer shrink-0 flex-1 sm:flex-initial min-h-[44px]"
                  title="Download Video File"
                >
                  <Download className="w-5 h-5 text-[var(--brand-blue)]" />
                  <span>Download</span>
                </button>
              </div>
            </div>
          </div>

          {/* Modal Body Content */}
          <div className="p-5 sm:p-8 space-y-8">
            {/* Overview & Genres */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                <div>
                  <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2">Overview</h3>
                  <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                    {detailedMedia.overview || (isLoading ? 'Loading synopsis...' : 'No synopsis available for this title.')}
                  </p>
                </div>

                {detailedMedia.genres && detailedMedia.genres.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {detailedMedia.genres.map((g) => (
                      <span key={g.id} className="bg-white/10 text-white/90 text-xs font-semibold px-3 py-1 rounded-full border border-white/10">
                        {g.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Meta Details Card */}
              <div className="bg-white/5 rounded-xl p-4 border border-white/10 space-y-2.5 text-xs">
                <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-2">Details</h3>
                {contentRating && (
                  <div className="flex items-center justify-between">
                    <span className="text-white/50">Rating</span>
                    <span className="font-bold text-white px-2 py-0.5 rounded bg-white/10 border border-white/15">{contentRating}</span>
                  </div>
                )}
                {detailedMedia.vote_average > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-white/50">TMDB Score</span>
                    <span className="font-bold text-amber-400 flex items-center gap-1 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {detailedMedia.vote_average.toFixed(1)} / 10 ({detailedMedia.vote_count?.toLocaleString() || 0})
                    </span>
                  </div>
                )}
                {releaseYear && (
                  <div className="flex items-center justify-between">
                    <span className="text-white/50">Released</span>
                    <span className="font-semibold text-white">{detailedMedia.release_date || detailedMedia.first_air_date}</span>
                  </div>
                )}
                {isTV && detailedMedia.number_of_seasons && (
                  <div className="flex items-center justify-between">
                    <span className="text-white/50">Seasons</span>
                    <span className="font-semibold text-white">{detailedMedia.number_of_seasons} ({detailedMedia.number_of_episodes || 0} episodes)</span>
                  </div>
                )}
              </div>
            </div>

            {/* Hulu / Disney+ Style Episodes Grid with Thumbnails */}
            {isTV && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <span>Episodes</span>
                    <span className="text-xs text-[var(--brand-blue)] font-mono">{seasonEpisodes.length} eps</span>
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
                          onPlay(selectedSeason, ep.episode_number);
                        }}
                        className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col ${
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
                          <h4 className="text-xs font-bold text-white truncate">
                            {ep.episode_number}. {ep.name}
                          </h4>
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
                <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-3">Top Cast</h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {cast.map((actor) => (
                    <div key={actor.id} className="flex items-center gap-2.5 bg-white/5 rounded-xl p-2 border border-white/10">
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-white/10 shrink-0">
                        <img
                          src={
                            actor.profile_path
                              ? getPosterUrl(actor.profile_path, 'w185')
                              : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'
                          }
                          alt={actor.name}
                          className="w-full h-full object-cover"
                        />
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
                <h3 className="text-xs font-bold text-white/50 uppercase tracking-wider mb-3">More Like This</h3>
                <div className="flex items-stretch gap-3 overflow-x-auto pb-2 scrollbar-none">
                  {recommendations.map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => onSelectMedia?.(rec)}
                      className="text-left flex-none w-32 sm:w-40 bg-white/5 hover:bg-white/10 rounded-xl overflow-hidden border border-white/10 hover:border-white/30 transition-all cursor-pointer"
                    >
                      <div className="relative aspect-[2/3] bg-black/40">
                        <img src={getPosterUrl(rec.poster_path, 'w342')} alt={rec.title || rec.name} className="w-full h-full object-cover" />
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
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
