import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Cast, X, Tv, RefreshCw, Power, Play, Pause, Loader2, MonitorUp, Link2, Check, Send, Maximize2 } from 'lucide-react';
import { castService, useCastState, type CastMediaPayload, type DiscoveredCastDevice } from '../services/castService';
import { modalBackdropVariants, modalPanelVariants, frostInlineReveal } from '../utils/animations';
import { MovingBorderFrame } from './aceternity';
import { ShimmerButton } from './magicui/shimmer-button';

interface CastDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  media: CastMediaPayload | null;
  videoElement?: HTMLVideoElement | null;
  container?: HTMLElement | null;
}

function getDeviceSubtitle(dev: DiscoveredCastDevice): string {
  if (dev.model) return dev.model;
  switch (dev.protocol) {
    case 'roku':
      return 'Roku TV';
    case 'newline':
      return 'Newline Display';
    case 'chromecast':
      return 'Smart TV';
    case 'airplay':
      return 'AirPlay TV';
    case 'dlna':
      return 'Smart TV';
    default:
      return 'TV on Wi-Fi';
  }
}

export const CastDeviceModal: React.FC<CastDeviceModalProps> = ({
  isOpen,
  onClose,
  media,
  videoElement,
  container,
}) => {
  const castState = useCastState();
  const [devices, setDevices] = useState<DiscoveredCastDevice[]>(() => castService.getSavedRokuDevices());
  const [scanning, setScanning] = useState(false);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [showMirrorGuide, setShowMirrorGuide] = useState(false);
  const [localInfo, setLocalInfo] = useState<{ ip: string | null; subnet: string; isOverride?: boolean } | null>(null);
  const [editingWifi, setEditingWifi] = useState(false);
  const [wifiInput, setWifiInput] = useState(() => castService.getSavedWifiSubnetOverride() || '');
  const [wifiError, setWifiError] = useState<string | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [rokuIpInput, setRokuIpInput] = useState(() => castService.getSavedRokuDevices().find((d) => d.protocol === 'roku')?.ip || '');
  const [rokuVideoInput, setRokuVideoInput] = useState('');
  const [rokuSending, setRokuSending] = useState(false);
  const [rokuStatus, setRokuStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const sweepAbortRef = useRef<AbortController | null>(null);

  const isWindows = typeof navigator !== 'undefined' && /win/i.test(navigator.platform || navigator.userAgent);
  const isApple = typeof navigator !== 'undefined' && /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);

  const [mountTarget, setMountTarget] = useState<HTMLElement | null>(() => {
    if (typeof document === 'undefined') return null;
    if (container) return container;
    if (document.fullscreenElement instanceof HTMLElement) return document.fullscreenElement;
    return document.body;
  });

  useEffect(() => {
    const updateTarget = () => {
      if (container) {
        setMountTarget(container);
        return;
      }
      if (document.fullscreenElement instanceof HTMLElement) {
        setMountTarget(document.fullscreenElement);
        return;
      }
      setMountTarget(document.body);
    };
    updateTarget();
    document.addEventListener('fullscreenchange', updateTarget);
    return () => document.removeEventListener('fullscreenchange', updateTarget);
  }, [container, isOpen]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const mergeDeviceList = (incoming: DiscoveredCastDevice[]) => {
    setDevices((prev) => {
      const byIp = new Map<string, DiscoveredCastDevice>();
      for (const d of prev) byIp.set(d.ip, d);
      for (const d of incoming) {
        const existing = byIp.get(d.ip);
        if (!existing) {
          byIp.set(d.ip, d);
        } else {
          const incomingBetter = !d.name.includes(d.ip) && existing.name.includes(existing.ip);
          byIp.set(d.ip, incomingBetter ? d : { ...existing, avTransportUrl: existing.avTransportUrl || d.avTransportUrl });
        }
      }
      return Array.from(byIp.values());
    });
  };

  const runAutoScan = () => {
    sweepAbortRef.current?.abort();
    const controller = new AbortController();
    sweepAbortRef.current = controller;

    setScanning(true);
    const lanScan = castService
      .discoverLanDevices()
      .then((found) => {
        if (!controller.signal.aborted && found.length > 0) {
          mergeDeviceList(found);
        }
      })
      .catch(() => {});

    const browserSweep = castService
      .sweepBrowserRokuSubnets(
        (dev) => {
          if (!controller.signal.aborted) {
            mergeDeviceList([dev]);
          }
        },
        controller.signal,
        (aliveIps) => {
          if (!controller.signal.aborted) {
            setDevices((prev) => prev.filter((d) => d.source !== 'probe' || aliveIps.includes(d.ip)));
          }
        },
        (info) => {
          if (!controller.signal.aborted) {
            setLocalInfo(info);
          }
        }
      )
      .catch(() => {});

    Promise.all([lanScan, browserSweep]).finally(() => {
      if (!controller.signal.aborted) {
        setScanning(false);
      }
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    castService.clearError();
    void castService.ensureGoogleCastSdk();
    if (videoElement) {
      castService.attachVideoElement(videoElement);
    }
    setShowMirrorGuide(false);
    setConnectingId(null);
    setEditingWifi(false);
    setWifiError(null);
    setRokuStatus(null);
    const savedRoku = castService.getSavedRokuDevices().find((d) => d.protocol === 'roku');
    if (savedRoku?.ip) setRokuIpInput(savedRoku.ip);
    const currentStream = media?.directUrl || media?.url || '';
    if (currentStream) setRokuVideoInput((prev) => prev || currentStream);
    runAutoScan();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      sweepAbortRef.current?.abort();
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen, videoElement]);

  const handleConnect = async (device: DiscoveredCastDevice) => {
    setConnectingId(device.id);
    try {
      await castService.connectLanDevice(device, media || undefined);
    } finally {
      setConnectingId(null);
    }
  };

  const enterVideoFullscreen = () => {
    try {
      const target = (container || videoElement?.parentElement || document.documentElement) as any;
      if (!document.fullscreenElement && target) {
        if (typeof target.requestFullscreen === 'function') {
          void target.requestFullscreen().catch(() => {});
        } else if (typeof target.webkitRequestFullscreen === 'function') {
          target.webkitRequestFullscreen();
        } else if (videoElement && typeof (videoElement as any).webkitEnterFullscreen === 'function') {
          (videoElement as any).webkitEnterFullscreen();
        }
      }
    } catch {}
  };

  const handleWirelessMirror = async () => {
    enterVideoFullscreen();
    // On Apple/Safari, trigger native AirPlay picker directly to Roku/Apple TV
    if (castState.airPlayAvailable) {
      castService.showAirPlayPicker(videoElement, media || undefined);
      return;
    }
    // Try W3C Remote Playback picker first if the browser supports it
    const ok = await castService.promptRemotePlayback(videoElement, media || undefined);
    if (!ok) {
      castService.clearError();
      setShowMirrorGuide(true);
    }
  };

  const handleSendToRoku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rokuSending) return;
    setRokuSending(true);
    setRokuStatus(null);
    try {
      const res = await castService.sendVideoToRoku({
        rokuIp: rokuIpInput,
        input: rokuVideoInput,
      });
      if (res.ok) {
        setRokuIpInput(res.ip);
        setRokuStatus({
          kind: 'ok',
          text:
            res.target === 'youtube'
              ? `Opened YouTube video on Roku (${res.ip}).`
              : `Sent video stream to Roku (${res.ip}).`,
        });
        const savedDev = castService.getSavedRokuDevices().find((d) => d.ip === res.ip);
        if (savedDev) mergeDeviceList([savedDev]);
      } else {
        setRokuStatus({ kind: 'error', text: res.error || 'Could not send video to Roku.' });
      }
    } finally {
      setRokuSending(false);
    }
  };

  const handleStartTvCode = async () => {
    if (creatingRoom) return;
    setCreatingRoom(true);
    try {
      await castService.connectToRoom(castState.roomCode || castService.getLastSavedRoomCode() || undefined, media || undefined);
    } finally {
      setCreatingRoom(false);
    }
  };

  const roomUrl =
    typeof window !== 'undefined' && castState.roomCode
      ? `${window.location.origin}/?cast_room=${encodeURIComponent(castState.roomCode)}`
      : '';

  const handleCopyRoomUrl = async () => {
    if (!roomUrl) return;
    try {
      await navigator.clipboard.writeText(roomUrl);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {}
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
      <motion.div
        key="cast-modal-backdrop"
        variants={modalBackdropVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 font-sans select-none"
        onClick={(e) => {
          e.stopPropagation();
          onCloseRef.current();
        }}
      >
        <motion.div
          key="cast-modal-panel"
          variants={modalPanelVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="w-full max-w-sm"
          onClick={(e) => e.stopPropagation()}
        >
          <MovingBorderFrame
            duration={10}
            borderWidth={1}
            className="rounded-2xl shadow-2xl"
            innerClassName="rounded-[15px] max-h-[90vh] overflow-y-auto bg-zinc-950 text-white"
          >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
            <div className="flex items-center gap-2.5">
              <Cast className="w-4 h-4 text-[var(--brand-blue)]" />
              <h2 className="text-base font-semibold">Cast to a TV</h2>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={() => onCloseRef.current()}
              className="press w-8 h-8 rounded-full hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <AnimatePresence>
              {castState.error && (
                <motion.p
                  variants={frostInlineReveal}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="text-xs text-amber-200 bg-amber-500/15 border border-amber-500/25 rounded-xl px-3 py-2.5"
                >
                  {castState.error}
                </motion.p>
              )}
            </AnimatePresence>

          {/* Connected Controls */}
          {castState.connected && castState.mode !== 'room' && (
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-sky-500/15 border border-sky-400/25">
              <div className="min-w-0">
                <p className="text-[11px] text-sky-200/80">Playing on</p>
                <p className="text-sm font-semibold truncate">{castState.deviceName || 'TV'}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label={castState.isPaused ? 'Resume' : 'Pause'}
                  onClick={() => void castService.togglePlayPause()}
                  className="w-9 h-9 rounded-full bg-white text-black hover:bg-white/90 flex items-center justify-center cursor-pointer"
                >
                  {castState.isPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4 fill-current" />}
                </button>
                <button
                  type="button"
                  aria-label="Disconnect"
                  onClick={() => void castService.disconnect()}
                  className="w-9 h-9 rounded-full bg-red-500/20 text-red-300 hover:bg-red-500/30 flex items-center justify-center cursor-pointer"
                >
                  <Power className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Built-in Wireless Display Mirroring (zero browser settings, no TV app needed) */}
          <ShimmerButton
            type="button"
            onClick={() => void handleWirelessMirror()}
            className="w-full h-auto p-3.5 rounded-xl bg-[var(--brand-blue)]/18 hover:bg-[var(--brand-blue)]/28 border border-[var(--brand-blue)]/40 flex items-center justify-start gap-3 text-left"
          >
            <div className="w-9 h-9 rounded-lg bg-[var(--brand-blue)]/25 text-white flex items-center justify-center shrink-0">
              <MonitorUp className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white leading-tight">Mirror to wireless TV</p>
              <p className="text-xs text-white/70 font-normal mt-0.5">Any Wi-Fi · No setup, IP, or app needed</p>
            </div>
          </ShimmerButton>

          {/* Zero-setting HTTPS TV / Newline browser link (works on any Wi-Fi, no IP or browser settings) */}
          {castState.mode === 'room' && castState.roomCode ? (
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-white/50">TV / Newline code</p>
                  <p className="text-lg font-bold tracking-[0.18em] text-white tabular-nums">{castState.roomCode}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyRoomUrl()}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'Copied' : 'Copy link'}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Disconnect"
                    onClick={() => void castService.disconnect()}
                    className="w-8 h-8 rounded-lg bg-red-500/20 text-red-300 hover:bg-red-500/30 flex items-center justify-center cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-white/50 leading-relaxed">
                Open the link on your Newline panel or Smart TV browser — works on any Wi-Fi with zero settings.
              </p>
            </div>
          ) : (
            <button
              type="button"
              disabled={creatingRoom}
              onClick={() => void handleStartTvCode()}
              className="w-full p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-3 text-left transition-colors cursor-pointer disabled:opacity-60"
            >
              <div className="w-8 h-8 rounded-lg bg-white/10 text-white/80 flex items-center justify-center shrink-0">
                {creatingRoom ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-white">Send to Newline / TV browser</p>
                <p className="text-xs text-white/45">No settings or IP · Works over HTTPS</p>
              </div>
            </button>
          )}

          <AnimatePresence>
            {showMirrorGuide && (
              <motion.div
                variants={frostInlineReveal}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5 text-xs text-white/80"
              >
                {isWindows ? (
                  <>
                    <p className="font-semibold text-white">Windows Wireless Mirror (Built-in)</p>
                    <p className="leading-relaxed">
                      Press <kbd className="px-1.5 py-0.5 rounded bg-white/15 text-white font-semibold">Win</kbd> +{' '}
                      <kbd className="px-1.5 py-0.5 rounded bg-white/15 text-white font-semibold">K</kbd> on your keyboard, then pick your Roku or Smart TV to mirror directly.
                    </p>
                  </>
                ) : isApple ? (
                  <>
                    <p className="font-semibold text-white">Apple AirPlay (Built-in)</p>
                    <p className="leading-relaxed">
                      Open Control Center → tap <span className="text-white font-medium">Screen Mirroring</span> → pick your Roku or TV.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-white">Wireless Mirroring (Built-in)</p>
                    <p className="leading-relaxed">
                      Open your device’s Quick Settings → tap <span className="text-white font-medium">Cast / Smart View / Screen Mirror</span> → pick your Roku or TV.
                    </p>
                  </>
                )}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-white/45">
                    Starts full screen so it fills your TV cleanly.
                  </p>
                  <button
                    type="button"
                    onClick={enterVideoFullscreen}
                    className="press px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] text-white flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>Full screen</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Send Video to Roku (direct MP4/M3U8 URL or YouTube ID via port 8060) */}
          <form onSubmit={(e) => void handleSendToRoku(e)} className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Send className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-xs font-semibold text-white">Send Video to Roku</span>
              </div>
              <span className="text-[10px] text-white/40 tabular-nums">:8060</span>
            </div>
            <input
              type="text"
              value={rokuIpInput}
              onChange={(e) => {
                setRokuIpInput(e.target.value);
                if (rokuStatus) setRokuStatus(null);
              }}
              placeholder="Roku IP (e.g. 10.0.0.189)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/15 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-sky-400/60 tabular-nums"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={rokuVideoInput}
                onChange={(e) => {
                  setRokuVideoInput(e.target.value);
                  if (rokuStatus) setRokuStatus(null);
                }}
                placeholder="MP4 / M3U8 URL or YouTube Video ID"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/15 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-sky-400/60"
              />
              <button
                type="submit"
                disabled={rokuSending}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer shrink-0"
              >
                {rokuSending ? 'Sending…' : 'Send'}
              </button>
            </div>
            <AnimatePresence>
              {rokuStatus && (
                <motion.p
                  variants={frostInlineReveal}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className={`text-[11px] ${rokuStatus.kind === 'ok' ? 'text-emerald-300' : 'text-amber-300'}`}
                >
                  {rokuStatus.text}
                </motion.p>
              )}
            </AnimatePresence>
          </form>

          {/* Automatically Found Devices on Same Wi-Fi */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs font-medium text-white/55 block">
                  {scanning ? 'Finding TVs on your Wi-Fi…' : 'Devices on your Wi-Fi'}
                </span>
                {localInfo && !editingWifi && (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] text-white/35 truncate tabular-nums">
                      {localInfo.ip
                        ? `Wi-Fi IP: ${localInfo.ip} · Scanning ${localInfo.subnet}`
                        : `Scanning Wi-Fi: ${localInfo.subnet}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setWifiInput(castService.getSavedWifiSubnetOverride() || localInfo.ip || '');
                        setWifiError(null);
                        setEditingWifi(true);
                      }}
                      className="text-[10px] text-sky-400/80 hover:text-sky-300 shrink-0 cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                disabled={scanning}
                onClick={runAutoScan}
                className="text-xs text-sky-400 hover:text-sky-300 disabled:opacity-50 flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3 h-3 ${scanning ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {editingWifi && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = wifiInput.trim();
                  if (!trimmed) {
                    castService.setSavedWifiSubnetOverride('');
                    setWifiError(null);
                    setEditingWifi(false);
                    runAutoScan();
                    return;
                  }
                  const savedPrefix = castService.setSavedWifiSubnetOverride(trimmed);
                  if (!savedPrefix) {
                    setWifiError('Enter a Wi-Fi or TV IP (e.g. 10.0.0.189 or 192.168.1.42)');
                    return;
                  }
                  setWifiError(null);
                  setEditingWifi(false);
                  runAutoScan();
                }}
                className="space-y-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={wifiInput}
                    onChange={(e) => {
                      setWifiInput(e.target.value);
                      if (wifiError) setWifiError(null);
                    }}
                    placeholder="Wi-Fi or TV IP (e.g. 10.0.0.189)"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/15 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-sky-400/60"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white cursor-pointer shrink-0"
                  >
                    Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      castService.setSavedWifiSubnetOverride('');
                      setWifiInput('');
                      setWifiError(null);
                      setEditingWifi(false);
                      runAutoScan();
                    }}
                    className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-white/60 hover:text-white cursor-pointer shrink-0"
                  >
                    Auto
                  </button>
                </div>
                {wifiError && <p className="text-[10px] text-amber-300">{wifiError}</p>}
              </form>
            )}

            {scanning && devices.length === 0 ? (
              <div className="py-6 flex flex-col items-center justify-center gap-2 text-white/50">
                <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
                <p className="text-xs">Scanning Wi-Fi…</p>
              </div>
            ) : devices.length > 0 ? (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {devices.map((dev) => {
                  const isBusy = connectingId === dev.id;
                  return (
                    <button
                      key={dev.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleConnect(dev)}
                      className="w-full p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                          <Tv className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{dev.name}</p>
                          <p className="text-xs text-white/45 truncate">{getDeviceSubtitle(dev)}</p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-sky-300 shrink-0">
                        {isBusy ? 'Connecting…' : 'Cast'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-4 px-4 rounded-xl bg-white/[0.03] border border-white/5 text-center">
                <p className="text-xs text-white/50">
                  No TVs auto-detected here. Use <span className="text-white/75">Mirror</span> or <span className="text-white/75">TV browser</span> above — zero setup on any Wi-Fi.
                </p>
              </div>
            )}
          </div>
        </div>
        </MovingBorderFrame>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>,
    mountTarget || document.body
  );
};
