import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Heart,
  RotateCw,
  Maximize2,
  Minimize2,
  X,
  AlertCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { modalBackdropVariants, modalPanelVariants } from '../utils/animations';
import { GameItem, GameRatingInfo } from '../types/game';
import {
  getPlayableGameUrl,
  getScramjetTargetUrl,
  resolveUgsUrl,
  shouldUseScramjetByDefault,
} from '../services/gameService';
import {
  fetchSingleEsrbRating,
  getCachedGameRating,
} from '../services/gameRatingService';
import {
  launchInScramjetFrame,
  cleanupScramjetFrame,
} from '../services/scramjetProxyService';
import { storeGameSave, restoreAutoSaveToIframe, flushPendingSaves } from '../services/saveService';
import { injectGameInputBridge } from '../utils/gameInputBridge';
import { SoundboardApp } from './SoundboardApp';

interface GamePlayerProps {
  game: GameItem;
  onClose: () => void;
  onToggleFavorite: (id: number) => void;
  isFavorite: boolean;
}

export const GamePlayer: React.FC<GamePlayerProps> = React.memo(({
  game,
  onClose,
  onToggleFavorite,
  isFavorite,
}) => {
  const isNativeSoundboard =
    game.id === 900001 ||
    game.url === 'frosted://soundboard' ||
    game.resolvedUrl === 'frosted://soundboard';
  const initialRating = isNativeSoundboard ? null : game.rating || getCachedGameRating(game.name) || null;
  const [ratingInfo, setRatingInfo] = useState<GameRatingInfo | null>(initialRating);
  const [ageConfirmed, setAgeConfirmed] = useState<boolean>(() => isNativeSoundboard || !initialRating?.requiresGate);
  const [useScramjet, setUseScramjet] = useState<boolean>(() => !isNativeSoundboard && shouldUseScramjetByDefault(game));
  const [directUrl, setDirectUrl] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [hasError, setHasError] = useState(false);
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLoadingProxy, setIsLoadingProxy] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const prevGameIdRef = useRef<number | string | null>(null);

  useEffect(() => {
    let active = true;
    const isSb =
      game.id === 900001 ||
      game.url === 'frosted://soundboard' ||
      game.resolvedUrl === 'frosted://soundboard';
    const cached = isSb ? null : game.rating || getCachedGameRating(game.name) || null;
    if (prevGameIdRef.current !== game.id) {
      prevGameIdRef.current = game.id;
      setRatingInfo(cached);
      setAgeConfirmed(isSb || !cached?.requiresGate);
      setUseScramjet(!isSb && shouldUseScramjetByDefault(game));
      setHasError(false);
      setErrorDetail('');
      setReloadNonce(0);
    }

    if (!isSb && !cached) {
      fetchSingleEsrbRating(game.name).then((realRating) => {
        if (!active || !realRating) return;
        setRatingInfo(realRating);
        if (realRating.requiresGate) {
          setAgeConfirmed(false);
        }
      });
    }

    return () => {
      active = false;
    };
  }, [game]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'object') return;
      const msg =
        '$scramjet$data' in event.data && event.data.$scramjet$data && typeof event.data.$scramjet$data === 'object'
          ? event.data.$scramjet$data
          : event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'FROSTED_SAVE_BATCH' && msg.data) {
        storeGameSave(game.id, game.name, msg.data);
      } else if (msg.type === 'FROSTED_SAVE_UPDATE' && msg.key) {
        storeGameSave(game.id, game.name, { [msg.key]: msg.value });
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      flushPendingSaves(game.id, game.name);
    };
  }, [game.id, game.name]);

  useEffect(() => {
    let wakeLockSentinel: any = null;
    let cancelled = false;

    const requestWakeLock = async () => {
      if (cancelled || wakeLockSentinel) return;
      try {
        if ('wakeLock' in navigator && (navigator as any).wakeLock) {
          const sentinel = await (navigator as any).wakeLock.request('screen');
          if (cancelled) {
            sentinel?.release?.().catch(() => {});
            return;
          }
          wakeLockSentinel = sentinel;
          sentinel?.addEventListener?.('release', () => {
            if (wakeLockSentinel === sentinel) {
              wakeLockSentinel = null;
            }
          }, { once: true });
        }
      } catch {}
    };

    void requestWakeLock();

    const focusGameIfNeeded = () => {
      const el = iframeRef.current;
      if (el && document.activeElement !== el) {
        try {
          el.focus();
          el.contentWindow?.postMessage({ type: 'RESUME_GAME' }, '*');
          el.contentWindow?.postMessage({ type: 'WAKE_GAME' }, '*');
        } catch {}
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
        focusGameIfNeeded();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', focusGameIfNeeded);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', focusGameIfNeeded);
      if (wakeLockSentinel && typeof wakeLockSentinel.release === 'function') {
        wakeLockSentinel.release().catch(() => {});
        wakeLockSentinel = null;
      }
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const silenceIframeNow = useCallback(() => {
    const frame = iframeRef.current;
    if (!frame) return;
    try {
      cleanupScramjetFrame(frame);
    } catch {}
    try {
      frame.src = 'about:blank';
    } catch {}
  }, []);

  const handleSafeClose = useCallback(() => {
    silenceIframeNow();
    onClose();
  }, [silenceIframeNow, onClose]);

  useEffect(() => {
    return () => {
      silenceIframeNow();
    };
  }, [silenceIframeNow]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        handleSafeClose();
        return;
      }
      if (!isNativeSoundboard && iframeRef.current && document.activeElement !== iframeRef.current) {
        try {
          iframeRef.current.focus();
          iframeRef.current.contentWindow?.postMessage({ type: 'RESUME_GAME' }, '*');
        } catch {}
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSafeClose, isNativeSoundboard]);

  useEffect(() => {
    let active = true;
    setHasError(false);
    setErrorDetail('');

    if (isNativeSoundboard) {
      setIsLoadingProxy(false);
      setDirectUrl('');
      return () => {
        active = false;
      };
    }

    if (!ageConfirmed) {
      setIsLoadingProxy(false);
      setDirectUrl('');
      return () => {
        active = false;
      };
    }

    const fallbackUrl = getPlayableGameUrl(game);
    const scramjetTarget = getScramjetTargetUrl(game);

    if (useScramjet && scramjetTarget) {
      setDirectUrl('');
      setIsLoadingProxy(true);

      const targetIframe = iframeRef.current;
      const launchTimer = window.setTimeout(async () => {
        if (!active || !targetIframe) return;
        try {
          await launchInScramjetFrame(targetIframe, scramjetTarget, {
            onFrameCrash: () => {
              if (!active) return;
              setIsLoadingProxy(false);
              setErrorDetail('The game stopped responding.');
              setHasError(true);
            },
          });
        } catch (err: any) {
          console.warn('[GamePlayer] Scramjet launch error:', err);
          if (!active) return;
          setIsLoadingProxy(false);
          setErrorDetail(String(err?.message || '').trim());
          setHasError(true);
        }
      }, 0);

      const safetyTimer = window.setTimeout(() => {
        if (active) {
          setIsLoadingProxy(false);
        }
      }, 16000);

      return () => {
        active = false;
        window.clearTimeout(launchTimer);
        window.clearTimeout(safetyTimer);
        cleanupScramjetFrame(targetIframe);
      };
    }

    setIsLoadingProxy(false);
    if (fallbackUrl) {
      setDirectUrl(fallbackUrl);
    } else {
      setDirectUrl('');
      setHasError(true);
    }
    return () => {
      active = false;
    };
  }, [game.id, game.resolvedUrl, game.url, game.name, useScramjet, reloadNonce, ageConfirmed, isNativeSoundboard]);

  const setEmbedCursorHidden = (hidden: boolean) => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.embedCursorHidden = hidden ? 'true' : 'false';
    }
  };

  const attachIframeCursorBridge = (doc: Document) => {
    const marker = doc as Document & { __frostCursorBridgeAttached?: boolean };
    if (marker.__frostCursorBridgeAttached) return;
    marker.__frostCursorBridgeAttached = true;

    const hide = () => setEmbedCursorHidden(true);
    const show = () => setEmbedCursorHidden(false);
    const target = doc.documentElement || doc;

    target.addEventListener('pointerenter', hide, { passive: true });
    target.addEventListener('mouseenter', hide, { passive: true });
    target.addEventListener('pointermove', hide, { passive: true });
    target.addEventListener('mousemove', hide, { passive: true });
    target.addEventListener('pointerdown', hide, { passive: true });
    target.addEventListener('pointerleave', show, { passive: true });
    target.addEventListener('mouseleave', show, { passive: true });
  };

  useEffect(() => {
    if (!ageConfirmed || hasError) {
      setEmbedCursorHidden(false);
    }
    return () => {
      setEmbedCursorHidden(false);
    };
  }, [ageConfirmed, hasError]);

  if (!game) return null;

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error('Fullscreen failed:', err);
    }
  };

  const reloadGame = () => {
    setHasError(false);
    setErrorDetail('');
    setReloadNonce((n) => n + 1);
  };

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-[600] flex items-center justify-center bg-[#09090b] sm:p-5 lg:p-8"
    >
      <motion.div
        ref={containerRef}
        variants={modalPanelVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className={`relative flex flex-col overflow-hidden ${
          isNativeSoundboard ? 'bg-white dark:bg-[#070709]' : 'bg-black'
        } ${
          isFullscreen
            ? 'h-[100dvh] w-screen rounded-none'
            : isNativeSoundboard
              ? 'w-full h-[100dvh] sm:w-[94vw] sm:max-w-6xl sm:h-[86vh] sm:max-h-[86vh] sm:rounded-2xl sm:shadow-2xl sm:border sm:border-zinc-200/80 dark:sm:border-white/[0.08]'
              : 'w-full h-[100dvh] sm:h-auto sm:max-w-5xl sm:aspect-video sm:max-h-[86vh] sm:rounded-2xl sm:shadow-2xl'
        }`}
      >
        {/* Minimal, calm top bar: just title & Close on mobile; quiet ghost actions on desktop */}
        {!isFullscreen && (
          <div
            className={`h-12 sm:h-13 px-4 sm:px-5 pt-[env(safe-area-inset-top)] flex items-center justify-between gap-3 shrink-0 select-none box-content ${
              isNativeSoundboard
                ? 'bg-white dark:bg-[#0E0F14] border-b border-zinc-200/80 dark:border-white/[0.08]'
                : 'bg-[#0f0f12]'
            }`}
          >
            <h3
              className={`text-[14px] sm:text-[15px] font-medium truncate min-w-0 ${
                isNativeSoundboard ? 'text-zinc-900 dark:text-white' : 'text-white'
              }`}
            >
              {game.name}
            </h3>

            <div className="flex items-center gap-1 shrink-0">
              {/* Desktop-only quiet actions */}
              <button
                type="button"
                onClick={() => onToggleFavorite(game.id)}
                aria-label={isFavorite ? 'Remove from saved' : 'Save game'}
                title={isFavorite ? 'Saved' : 'Save'}
                className={`hidden sm:flex w-9 h-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  isFavorite
                    ? 'text-rose-500 bg-rose-500/15'
                    : isNativeSoundboard
                      ? 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={reloadGame}
                aria-label="Reload game"
                title="Reload"
                className={`hidden sm:flex w-9 h-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  isNativeSoundboard
                    ? 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <RotateCw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label="Fullscreen"
                title="Fullscreen"
                className={`hidden sm:flex w-9 h-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  isNativeSoundboard
                    ? 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <Maximize2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleSafeClose}
                aria-label="Close game"
                title="Close (Esc)"
                className={`press min-w-[40px] min-h-[40px] sm:w-9 sm:h-9 sm:min-w-0 sm:min-h-0 flex items-center justify-center rounded-full transition-colors cursor-pointer -mr-1.5 sm:mr-0 ${
                  isNativeSoundboard
                    ? 'text-zinc-600 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.1]'
                    : 'text-zinc-200 hover:text-white hover:bg-white/[0.1]'
                }`}
              >
                <X className="w-5 h-5 sm:w-4 sm:h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Pure full-area gameplay surface */}
        <div
          className="relative flex-1 w-full min-h-0 bg-black overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0"
          style={{ contain: 'strict', isolation: 'isolate' }}
          onClick={() => {
            if (!isNativeSoundboard && iframeRef.current && document.activeElement !== iframeRef.current) {
              try {
                iframeRef.current.focus();
                iframeRef.current.contentWindow?.postMessage({ type: 'RESUME_GAME' }, '*');
              } catch {}
            }
          }}
        >
          {/* Quiet exit fullscreen trigger */}
          {isFullscreen && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="absolute top-3 right-3 z-30 flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-black/75 hover:bg-black text-white text-xs font-medium opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
              title="Exit fullscreen (Esc)"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          )}

          {/* Simple content warning gate */}
          {!ageConfirmed && ratingInfo && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-[#09090b]">
              <div className="w-full max-w-sm text-center space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-amber-400">
                    Rated {ratingInfo.gateMinAge === '18+' ? '18+' : '17+'}
                  </p>
                  <h4 className="text-xl font-semibold text-white">
                    {game.name}
                  </h4>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    {ratingInfo.warningMessage ||
                      `This game may include mature content (${ratingInfo.descriptors || ratingInfo.label}).`}
                  </p>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="press px-5 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    Go back
                  </button>
                  <button
                    type="button"
                    onClick={() => setAgeConfirmed(true)}
                    className="press px-5 h-10 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Continue
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Native Soundboard App */}
          {isNativeSoundboard && <SoundboardApp reloadNonce={reloadNonce} />}

          {/* Game Iframe */}
          {!isNativeSoundboard && ageConfirmed && (useScramjet || directUrl) && (
            <iframe
              data-frosthub-embed="true"
              key={`${game.id}-${useScramjet ? 'sj' : 'direct'}-${reloadNonce}`}
              ref={iframeRef}
              src={
                useScramjet
                  ? undefined
                  : reloadNonce > 0 && directUrl
                    ? `${directUrl}${directUrl.includes('?') ? '&' : '?'}reload=${reloadNonce}`
                    : directUrl || undefined
              }
              title={game.name}
              tabIndex={0}
              loading="eager"
              className="w-full h-full border-none outline-none"
              allow="fullscreen; autoplay; gamepad; clipboard-read; clipboard-write; microphone; camera; pointer-lock; display-capture; encrypted-media; picture-in-picture"
              allowFullScreen
              onPointerEnter={() => setEmbedCursorHidden(true)}
              onMouseEnter={() => setEmbedCursorHidden(true)}
              onPointerLeave={() => setEmbedCursorHidden(false)}
              onMouseLeave={() => setEmbedCursorHidden(false)}
              onLoad={() => {
                setIsLoadingProxy(false);
                if (iframeRef.current?.contentWindow) {
                  const win = iframeRef.current.contentWindow;
                  restoreAutoSaveToIframe(game.id, win);

                  if (useScramjet) {
                    try {
                      const doc = iframeRef.current.contentDocument || win.document;
                      if (doc) {
                        const bodyText = (doc.body?.textContent || '').trim();
                        const isSpaClone =
                          Boolean(doc.getElementById('root')) &&
                          ((doc.title || '').toLowerCase().includes('frosthub') ||
                            (doc.title || '').toLowerCase() === 'frosted' ||
                            Boolean(doc.querySelector('script[src*="/assets/index-"], script[src*="/src/main.tsx"]')));
                        if (isSpaClone || bodyText.includes('This page could not load inside the proxy frame')) {
                          setHasError(true);
                          setErrorDetail('Try reloading the game.');
                          return;
                        }
                        if (
                          bodyText.includes('Scramjet Proxy Error') ||
                          bodyText.includes("Page couldn't load")
                        ) {
                          setHasError(true);
                          setErrorDetail('This game could not load right now.');
                          return;
                        }
                        injectGameInputBridge(doc, win);
                        attachIframeCursorBridge(doc);
                      }
                    } catch {}
                  } else {
                    try {
                      const doc = iframeRef.current.contentDocument || iframeRef.current.contentWindow?.document;
                      if (doc) {
                        const isSpaClone =
                          Boolean(doc.getElementById('root')) &&
                          ((doc.title || '').toLowerCase().includes('frosthub') ||
                            Boolean(doc.querySelector('script[src*="/assets/index-"], script[src*="/src/main.tsx"]')));
                        if (isSpaClone) {
                          const upstreamFallback = resolveUgsUrl(game.url);
                          if (
                            (game.source === 'ugs' || game.source === 'CKV' || game.url.startsWith('/ugs/') || game.url.startsWith('/ckv/')) &&
                            upstreamFallback &&
                            upstreamFallback !== directUrl
                          ) {
                            setDirectUrl(upstreamFallback);
                            return;
                          }
                          setHasError(true);
                          setErrorDetail('Try reloading the game.');
                          return;
                        }
                        import('../utils/scaffolding-loader').then(({ injectScaffolding }) => {
                          injectScaffolding(doc);
                        });
                        injectGameInputBridge(doc, win);
                        attachIframeCursorBridge(doc);
                      }
                    } catch {}
                  }

                  try {
                    iframeRef.current.focus();
                    win.focus();
                  } catch {}
                }
              }}
              onError={() => {
                setIsLoadingProxy(false);
                setHasError(true);
              }}
            />
          )}

          {/* Quiet loading indicator */}
          {ageConfirmed && isLoadingProxy && !hasError && (
            <div className="absolute inset-0 bg-[#09090b] flex flex-col items-center justify-center p-6 text-center z-10 pointer-events-none">
              <div className="w-8 h-8 rounded-full border-2 border-white/15 border-t-white animate-spin mb-3" />
              <p className="text-xs font-medium text-zinc-400">
                Loading {game.name}...
              </p>
            </div>
          )}

          {/* Simple error state */}
          {hasError && (
            <div className="absolute inset-0 bg-[#09090b] flex flex-col items-center justify-center p-6 text-center z-20 space-y-4">
              <AlertCircle className="w-8 h-8 text-zinc-500" />
              <div className="space-y-1">
                <h4 className="text-base font-medium text-white">
                  Couldn&rsquo;t load {game.name}
                </h4>
                <p className="text-sm text-zinc-400 max-w-xs">
                  {errorDetail || 'Please try again in a moment.'}
                </p>
              </div>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="press px-5 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={reloadGame}
                  className="press px-5 h-10 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Try again
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
});