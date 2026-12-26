import { useEffect, useState } from 'react';

export type CastProtocolMode =
  | 'idle'
  | 'google_cast'
  | 'remote_playback'
  | 'airplay'
  | 'dlna'
  | 'roku'
  | 'room';

export type DiscoveredDeviceProtocol =
  | 'chromecast'
  | 'roku'
  | 'newline'
  | 'airplay'
  | 'dlna'
  | 'dial';

export interface DiscoveredCastDevice {
  id: string;
  name: string;
  protocol: DiscoveredDeviceProtocol;
  ip: string;
  port: number;
  model?: string;
  manufacturer?: string;
  serviceType?: string;
  avTransportUrl?: string;
  renderingControlUrl?: string;
  capabilities: Array<'video' | 'hls' | 'audio'>;
  source: 'mdns' | 'ssdp' | 'probe';
}

export interface CastCaptionTrack {
  id: string;
  url: string;
  label: string;
  lang?: string;
}

export interface CastMediaPayload {
  url: string;
  directUrl?: string;
  streamType?: 'hls' | 'file';
  title: string;
  subtitle?: string;
  artwork?: string;
  isLive?: boolean;
  currentTime?: number;
  captions?: CastCaptionTrack[];
  activeCaptionId?: string;
}

export interface CastSessionState {
  mode: CastProtocolMode;
  connected: boolean;
  connecting: boolean;
  deviceName: string | null;
  deviceDetail: string | null;
  roomCode: string | null;
  roomReceiversCount: number;
  isPaused: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  mediaTitle: string | null;
  mediaSubtitle: string | null;
  isLive: boolean;
  googleCastReady: boolean;
  googleCastAvailable: boolean;
  remotePlaybackAvailable: boolean;
  airPlayAvailable: boolean;
  presentationAvailable: boolean;
  isInsideIframe: boolean;
  error: string | null;
}

declare global {
  interface Window {
    __onGCastApiAvailable?: (isAvailable: boolean) => void;
    __frostGCastReady?: boolean;
    cast?: any;
    chrome?: any;
    PresentationRequest?: any;
  }
}

const CAST_APP_ID_DEFAULT_MEDIA_RECEIVER = 'CC1AD845';
const LAST_ROOM_STORAGE_KEY = 'frosted_cast_room_code';
const SAVED_ROKU_IPS_STORAGE_KEY = 'frosted_saved_roku_ips';

export function isRunningInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function toAbsoluteCastUrl(rawUrl: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  try {
    return new URL(s, window.location.origin).toString();
  } catch {
    return s;
  }
}

function isProtectedLocalOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.startsWith('ais-dev-')
  );
}

function buildExternalCastCandidates(media: CastMediaPayload): string[] {
  const proxied = toAbsoluteCastUrl(media.url);
  const direct = media.directUrl ? toAbsoluteCastUrl(media.directUrl) : '';
  const list: string[] = [];
  if (isProtectedLocalOrigin()) {
    if (direct) list.push(direct);
    if (proxied && !list.includes(proxied)) list.push(proxied);
  } else {
    if (proxied) list.push(proxied);
    if (direct && !list.includes(direct)) list.push(direct);
  }
  return list;
}

function guessCastContentType(url: string, explicitType?: 'hls' | 'file'): string {
  if (explicitType === 'hls') return 'application/x-mpegURL';
  const lower = url.toLowerCase();
  if (lower.includes('.m3u8') || lower.includes('/api/proxy-stream')) {
    return 'application/x-mpegURL';
  }
  if (lower.includes('.mpd')) return 'application/dash+xml';
  if (lower.includes('.webm')) return 'video/webm';
  return 'video/mp4';
}

function createInitialState(): CastSessionState {
  return {
    mode: 'idle',
    connected: false,
    connecting: false,
    deviceName: null,
    deviceDetail: null,
    roomCode: null,
    roomReceiversCount: 0,
    isPaused: false,
    currentTime: 0,
    duration: 0,
    volume: 1,
    isMuted: false,
    mediaTitle: null,
    mediaSubtitle: null,
    isLive: false,
    googleCastReady: false,
    googleCastAvailable: false,
    remotePlaybackAvailable: false,
    airPlayAvailable: false,
    presentationAvailable: typeof window !== 'undefined' && typeof window.PresentationRequest === 'function',
    isInsideIframe: isRunningInsideIframe(),
    error: null,
  };
}

class CastManager {
  private state: CastSessionState = createInitialState();
  private listeners = new Set<(state: CastSessionState) => void>();
  private gcastLoadPromise: Promise<boolean> | null = null;
  private gcastInitialized = false;
  private gcastPlayer: any = null;
  private gcastController: any = null;
  private gcastProgressTimer: number | null = null;
  private activeDlnaDevice: DiscoveredCastDevice | null = null;
  private activeRokuDevice: DiscoveredCastDevice | null = null;
  private roomEventSource: EventSource | null = null;
  private attachedVideoEl: HTMLVideoElement | null = null;
  private videoCleanup: (() => void) | null = null;
  private pendingMedia: CastMediaPayload | null = null;
  private remoteHelperVideo: HTMLVideoElement | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        void this.ensureGoogleCastSdk();
      }, 150);
    }
  }

  public getState(): CastSessionState {
    return this.state;
  }

  public subscribe(fn: (state: CastSessionState) => void): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private setState(patch: Partial<CastSessionState>): void {
    let changed = false;
    for (const key of Object.keys(patch) as Array<keyof CastSessionState>) {
      if (!Object.is(this.state[key], patch[key])) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) {
      try {
        fn(this.state);
      } catch {}
    }
  }

  public clearError(): void {
    if (this.state.error) this.setState({ error: null });
  }

  // ---------- Browser Video Element Hooks (AirPlay & W3C Remote Playback) ----------

  public attachVideoElement(video: HTMLVideoElement | null): void {
    if (this.attachedVideoEl === video) return;
    if (this.videoCleanup) {
      this.videoCleanup();
      this.videoCleanup = null;
    }
    this.attachedVideoEl = video;
    if (!video) {
      this.setState({ remotePlaybackAvailable: false, airPlayAvailable: false });
      return;
    }

    const cleanups: Array<() => void> = [];

    // Apple AirPlay
    const hasAirPlay =
      typeof (video as any).webkitShowPlaybackTargetPicker === 'function';
    this.setState({ airPlayAvailable: hasAirPlay });

    const onAirPlayTargetChange = () => {
      const wireless = Boolean((video as any).webkitCurrentPlaybackTargetIsWireless);
      if (wireless) {
        this.setState({
          mode: 'airplay',
          connected: true,
          connecting: false,
          deviceName: 'AirPlay Display',
          deviceDetail: 'Apple TV / AirPlay TV',
          error: null,
        });
      } else if (this.state.mode === 'airplay') {
        this.setState({
          mode: 'idle',
          connected: false,
          deviceName: null,
          deviceDetail: null,
        });
      }
    };
    const onAirPlayAvail = (e: any) => {
      if (typeof e?.availability === 'string') {
        this.setState({ airPlayAvailable: hasAirPlay && e.availability === 'available' });
      }
    };
    video.addEventListener('webkitcurrentplaybacktargetiswirelesschanged', onAirPlayTargetChange);
    video.addEventListener('webkitplaybacktargetavailabilitychanged', onAirPlayAvail);
    cleanups.push(() => {
      video.removeEventListener('webkitcurrentplaybacktargetiswirelesschanged', onAirPlayTargetChange);
      video.removeEventListener('webkitplaybacktargetavailabilitychanged', onAirPlayAvail);
    });

    // W3C Remote Playback API
    const remote = (video as any).remote;
    if (remote) {
      let watchId: number | undefined;
      if (typeof remote.watchAvailability === 'function') {
        remote
          .watchAvailability((available: boolean) => {
            this.setState({ remotePlaybackAvailable: Boolean(available) });
          })
          .then((id: number) => {
            watchId = id;
          })
          .catch(() => {
            this.setState({ remotePlaybackAvailable: true });
          });
      } else {
        this.setState({ remotePlaybackAvailable: true });
      }

      const onConnecting = () => {
        this.setState({ connecting: true, error: null });
      };
      const onConnect = () => {
        this.setState({
          mode: 'remote_playback',
          connected: true,
          connecting: false,
          deviceName: 'Wireless Display',
          deviceDetail: 'Browser Remote Playback',
          error: null,
        });
      };
      const onDisconnect = () => {
        if (this.state.mode === 'remote_playback') {
          this.setState({
            mode: 'idle',
            connected: false,
            connecting: false,
            deviceName: null,
            deviceDetail: null,
          });
        }
      };

      remote.addEventListener?.('connecting', onConnecting);
      remote.addEventListener?.('connect', onConnect);
      remote.addEventListener?.('disconnect', onDisconnect);
      cleanups.push(() => {
        if (watchId !== undefined && typeof remote.cancelWatchAvailability === 'function') {
          try {
            remote.cancelWatchAvailability(watchId).catch?.(() => {});
          } catch {}
        }
        remote.removeEventListener?.('connecting', onConnecting);
        remote.removeEventListener?.('connect', onConnect);
        remote.removeEventListener?.('disconnect', onDisconnect);
      });
    } else {
      this.setState({ remotePlaybackAvailable: false });
    }

    this.videoCleanup = () => {
      for (const fn of cleanups) {
        try {
          fn();
        } catch {}
      }
    };
  }

  // ---------- Google Cast Web Sender SDK ----------

  public ensureGoogleCastSdk(): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    if (this.gcastInitialized && window.cast?.framework?.CastContext && window.chrome?.cast) {
      return Promise.resolve(true);
    }
    if (window.cast?.framework?.CastContext && window.chrome?.cast) {
      this.initGoogleCastContext();
      return Promise.resolve(true);
    }
    if (this.gcastLoadPromise) return this.gcastLoadPromise;

    this.gcastLoadPromise = new Promise<boolean>((resolve) => {
      let settled = false;
      let pollTimer: number | null = null;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (pollTimer !== null) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
        if (!ok) {
          this.gcastLoadPromise = null;
        }
        resolve(ok);
      };

      const checkReadyNow = () => {
        if (window.cast?.framework?.CastContext && window.chrome?.cast) {
          this.initGoogleCastContext();
          done(true);
          return true;
        }
        if (window.__frostGCastReady === false) {
          this.setState({ googleCastReady: false, googleCastAvailable: false });
          done(false);
          return true;
        }
        return false;
      };

      if (checkReadyNow()) return;

      const prevHook = window.__onGCastApiAvailable;
      window.__onGCastApiAvailable = (isAvailable: boolean) => {
        window.__frostGCastReady = Boolean(isAvailable);
        try {
          prevHook?.(isAvailable);
        } catch {}
        if (isAvailable) {
          this.initGoogleCastContext();
          done(true);
        } else {
          this.setState({ googleCastReady: false, googleCastAvailable: false });
          done(false);
        }
      };

      const existing = document.querySelector('script[src*="cast_sender.js"]');
      if (!existing) {
        const script = document.createElement('script');
        script.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
        script.async = true;
        script.dataset.frostedCastSdk = 'true';
        script.onerror = () => done(false);
        document.head.appendChild(script);
      }

      pollTimer = window.setInterval(() => {
        checkReadyNow();
      }, 150);

      window.setTimeout(() => {
        if (!checkReadyNow()) {
          done(false);
        }
      }, 4500);
    });

    return this.gcastLoadPromise;
  }

  private initGoogleCastContext(): void {
    if (this.gcastInitialized) return;
    try {
      const framework = window.cast?.framework;
      const chromeCast = window.chrome?.cast;
      if (!framework?.CastContext || !chromeCast) return;

      this.gcastInitialized = true;
      const ctx = framework.CastContext.getInstance();
      ctx.setOptions({
        receiverApplicationId:
          chromeCast.media?.DEFAULT_MEDIA_RECEIVER_APP_ID || CAST_APP_ID_DEFAULT_MEDIA_RECEIVER,
        autoJoinPolicy: chromeCast.AutoJoinPolicy.ORIGIN_SCOPED,
      });

      if (!this.gcastPlayer) {
        this.gcastPlayer = new framework.RemotePlayer();
        this.gcastController = new framework.RemotePlayerController(this.gcastPlayer);
        const ev = framework.RemotePlayerEventType;
        const syncPlayer = () => {
          if (this.state.mode !== 'google_cast') return;
          this.setState({
            isPaused: Boolean(this.gcastPlayer?.isPaused),
            currentTime: Number(this.gcastPlayer?.currentTime || 0),
            duration: Number(this.gcastPlayer?.duration || 0),
            volume: typeof this.gcastPlayer?.volumeLevel === 'number' ? this.gcastPlayer.volumeLevel : 1,
            isMuted: Boolean(this.gcastPlayer?.isMuted),
          });
        };
        this.gcastController.addEventListener(ev.IS_PAUSED_CHANGED, syncPlayer);
        this.gcastController.addEventListener(ev.CURRENT_TIME_CHANGED, syncPlayer);
        this.gcastController.addEventListener(ev.DURATION_CHANGED, syncPlayer);
        this.gcastController.addEventListener(ev.VOLUME_LEVEL_CHANGED, syncPlayer);
        this.gcastController.addEventListener(ev.IS_MUTED_CHANGED, syncPlayer);
        this.gcastController.addEventListener(ev.IS_CONNECTED_CHANGED, () => {
          if (!this.gcastPlayer?.isConnected && this.state.mode === 'google_cast') {
            this.stopProgressTimer();
            this.setState({
              mode: 'idle',
              connected: false,
              connecting: false,
              deviceName: null,
              deviceDetail: null,
            });
          }
        });
      }

      const updateCastState = (castState: string) => {
        const available = castState !== framework.CastState.NO_DEVICES_AVAILABLE;
        const connected = castState === framework.CastState.CONNECTED;
        const connecting = castState === framework.CastState.CONNECTING;
        const session = ctx.getCurrentSession();
        const friendly = session?.getCastDevice?.()?.friendlyName || null;

        this.setState({
          googleCastReady: true,
          googleCastAvailable: available,
          ...(connected
            ? {
                mode: 'google_cast' as const,
                connected: true,
                connecting: false,
                deviceName: friendly || 'Chromecast',
                deviceDetail: 'Google Cast',
                error: null,
              }
            : connecting
              ? { connecting: true }
              : this.state.mode === 'google_cast'
                ? {
                    mode: 'idle' as const,
                    connected: false,
                    connecting: false,
                    deviceName: null,
                    deviceDetail: null,
                  }
                : {}),
        });

        if (connected && this.pendingMedia) {
          const media = this.pendingMedia;
          this.pendingMedia = null;
          void this.loadMedia(media);
        }
        if (connected) {
          this.startProgressTimer();
        } else if (this.state.mode === 'google_cast') {
          this.stopProgressTimer();
        }
      };

      ctx.addEventListener(framework.CastContextEventType.CAST_STATE_CHANGED, (event: any) => {
        updateCastState(event.castState);
      });
      updateCastState(ctx.getCastState());
    } catch {
      this.gcastInitialized = false;
      this.setState({ googleCastReady: false });
    }
  }

  private startProgressTimer(): void {
    this.stopProgressTimer();
    this.gcastProgressTimer = window.setInterval(() => {
      if (this.state.mode === 'google_cast' && this.gcastPlayer?.isConnected && !this.gcastPlayer.isPaused) {
        this.setState({
          currentTime: Number(this.gcastPlayer.currentTime || 0),
          duration: Number(this.gcastPlayer.duration || 0),
        });
      }
    }, 1000);
  }

  private stopProgressTimer(): void {
    if (this.gcastProgressTimer !== null) {
      window.clearInterval(this.gcastProgressTimer);
      this.gcastProgressTimer = null;
    }
  }

  public async connectGoogleCast(media?: CastMediaPayload): Promise<boolean> {
    this.setState({ error: null, connecting: true });
    if (media) this.pendingMedia = media;
    const ok = await this.ensureGoogleCastSdk();
    const ctx = window.cast?.framework?.CastContext?.getInstance?.();
    if (!ok || !ctx) {
      this.pendingMedia = null;
      this.setState({
        connecting: false,
        error: this.state.isInsideIframe
          ? 'Chromecast cannot initialize inside this embedded preview iframe. Click "Open in Full Tab" above, or pair via Display Room / Newline WebCast.'
          : 'Google Cast is unavailable in this browser. Make sure you are on Chrome or Edge over HTTPS, or pair via Display Room below.',
      });
      return false;
    }

    try {
      await ctx.requestSession();
      const session = ctx.getCurrentSession();
      const friendly = session?.getCastDevice?.()?.friendlyName || 'Chromecast';
      this.setState({
        mode: 'google_cast',
        connected: true,
        connecting: false,
        deviceName: friendly,
        deviceDetail: 'Google Cast',
        error: null,
      });
      this.startProgressTimer();
      const toLoad = media || this.pendingMedia;
      this.pendingMedia = null;
      if (toLoad) {
        await this.loadMedia(toLoad);
      }
      return true;
    } catch (err: any) {
      this.pendingMedia = null;
      const errCode = String(err?.code || err || '').toLowerCase();
      if (errCode === 'cancel') {
        this.setState({ connecting: false, error: null });
        return false;
      }
      const message = this.state.isInsideIframe
        ? 'Chrome blocked the Cast picker inside this embedded preview frame. Click "Open in Full Tab" above to cast directly, or use Display Room Pairing below.'
        : 'No Chromecast or Google-Cast Newline display was found on your Wi-Fi. Check that both devices are on the same network, or use Display Room Pairing below.';
      this.setState({
        connecting: false,
        error: message,
      });
      return false;
    }
  }

  // ---------- Browser Remote Playback / AirPlay / Presentation ----------

  private getOrCreateRemoteHelperVideo(media?: CastMediaPayload | null): HTMLVideoElement | null {
    if (typeof document === 'undefined' || !media) return null;
    const candidates = buildExternalCastCandidates(media);
    const chosenUrl = candidates[0];
    if (!chosenUrl) return null;

    if (!this.remoteHelperVideo) {
      const hv = document.createElement('video');
      hv.setAttribute('playsinline', '');
      hv.setAttribute('x-webkit-airplay', 'allow');
      hv.preload = 'metadata';
      hv.muted = true;
      hv.style.position = 'fixed';
      hv.style.width = '1px';
      hv.style.height = '1px';
      hv.style.opacity = '0.001';
      hv.style.pointerEvents = 'none';
      hv.style.bottom = '0';
      hv.style.right = '0';
      (hv as any).remote?.addEventListener?.('disconnect', () => {
        if (this.state.mode === 'remote_playback') {
          this.destroyRemoteHelperVideo();
          this.setState({
            mode: 'idle',
            connected: false,
            connecting: false,
            deviceName: null,
            deviceDetail: null,
          });
        }
      });
      document.body.appendChild(hv);
      this.remoteHelperVideo = hv;
    }
    if (this.remoteHelperVideo.src !== chosenUrl) {
      this.remoteHelperVideo.src = chosenUrl;
      try {
        this.remoteHelperVideo.load();
      } catch {}
    }
    return this.remoteHelperVideo;
  }

  private destroyRemoteHelperVideo(): void {
    if (this.remoteHelperVideo) {
      try {
        this.remoteHelperVideo.pause();
        this.remoteHelperVideo.removeAttribute('src');
        this.remoteHelperVideo.load();
        this.remoteHelperVideo.remove();
      } catch {}
      this.remoteHelperVideo = null;
    }
  }

  public async promptRemotePlayback(
    video?: HTMLVideoElement | null,
    media?: CastMediaPayload | null
  ): Promise<boolean> {
    const primary = video || this.attachedVideoEl;
    const usesMseBlob = !primary || !primary.currentSrc || primary.currentSrc.startsWith('blob:');
    const helper = usesMseBlob ? this.getOrCreateRemoteHelperVideo(media) : null;
    const targetVideo = (helper || primary) as any;

    if (!targetVideo) {
      this.setState({ error: 'Start playing a channel or movie first to cast it.' });
      return false;
    }
    const remote = targetVideo.remote;
    if (!remote || typeof remote.prompt !== 'function') {
      this.setState({
        error: 'Remote Playback is not supported by this browser. Use Chromecast or Display Room Pairing below.',
      });
      return false;
    }
    this.setState({ error: null, connecting: true });
    try {
      await remote.prompt();
      if (helper) {
        helper.muted = false;
        void helper.play().catch(() => {});
        if (primary && !primary.paused) {
          try { primary.pause(); } catch {}
        }
      }
      this.setState({
        mode: 'remote_playback',
        connected: true,
        connecting: false,
        deviceName: 'Wireless TV / Display',
        deviceDetail: 'Remote Playback',
        error: null,
      });
      return true;
    } catch (err: any) {
      const name = String(err?.name || '');
      let message: string | null = null;
      if (name === 'NotSupportedError') {
        message = this.state.isInsideIframe
          ? 'Remote Playback cannot cast adaptive HLS streams inside a preview iframe. Click "Open in Full Tab" above or use Display Room Pairing below.'
          : 'Desktop Chrome does not support browser Remote Playback for HLS (.m3u8) streams. Use Chromecast & Newline Cast or Display Room Pairing below.';
      } else if (name === 'NotFoundError') {
        message = 'No wireless displays responded on your Wi-Fi. Try Chromecast & Newline Cast or Display Room Pairing below.';
      } else if (name === 'InvalidStateError' || name === 'SecurityError' || name === 'NotAllowedError') {
        message = this.state.isInsideIframe
          ? 'Browser cast dialogs are blocked inside this preview frame. Open in a full tab above or use Display Room Pairing below.'
          : err?.message || 'Remote Playback could not open on this page.';
      } else if (name !== 'AbortError') {
        message = err?.message || 'Could not start Remote Playback.';
      }
      this.setState({ connecting: false, error: message });
      return false;
    }
  }

  public showAirPlayPicker(
    video?: HTMLVideoElement | null,
    media?: CastMediaPayload | null
  ): boolean {
    const primary = video || this.attachedVideoEl;
    const usesMseBlob = !primary || !primary.currentSrc || primary.currentSrc.startsWith('blob:');
    const helper = usesMseBlob ? this.getOrCreateRemoteHelperVideo(media) : null;
    const targetVideo = (helper || primary) as any;

    if (!targetVideo || typeof targetVideo.webkitShowPlaybackTargetPicker !== 'function') {
      this.setState({ error: 'AirPlay picker is available in Safari on Apple devices.' });
      return false;
    }
    this.setState({ error: null });
    try {
      targetVideo.webkitShowPlaybackTargetPicker();
      return true;
    } catch {
      this.setState({ error: 'Unable to open the AirPlay device picker.' });
      return false;
    }
  }

  public async startPresentationDisplay(media?: CastMediaPayload): Promise<boolean> {
    if (typeof window.PresentationRequest !== 'function') {
      this.setState({ error: 'Wireless Presentation Display requires Chrome or Edge desktop.' });
      return false;
    }
    this.setState({ error: null, connecting: true });
    try {
      const roomCode = await this.createOrReuseRoom(this.state.roomCode || undefined);
      const receiverUrl = `${window.location.origin}/?cast_room=${encodeURIComponent(roomCode)}`;
      const req = new window.PresentationRequest([receiverUrl]);
      await req.start();
      await this.connectToRoom(roomCode, media);
      this.setState({
        connecting: false,
        deviceName: `Wireless Screen (${roomCode})`,
        deviceDetail: 'Presentation Display',
      });
      return true;
    } catch (err: any) {
      const name = String(err?.name || '');
      const msg = String(err?.message || '');
      const cancelled = name === 'AbortError' || msg.toLowerCase().includes('cancel');
      const blocked = name === 'SecurityError' || name === 'NotAllowedError';
      this.setState({
        connecting: false,
        error: cancelled
          ? null
          : blocked || this.state.isInsideIframe
            ? 'Chrome blocked the wireless presentation picker inside this preview iframe. Click "Open in Full Tab" above, or start a Display Room below.'
            : 'No external or wireless presentation displays were found.',
      });
      return false;
    }
  }

  // ---------- Server LAN Discovery + Pure Browser Roku Subnet Sweep ----------

  public getSavedRokuDevices(): DiscoveredCastDevice[] {
    if (typeof window === 'undefined') return [];
    try {
      const rawFull = localStorage.getItem('frosted_saved_tv_devices');
      if (rawFull) {
        const parsed = JSON.parse(rawFull) as unknown;
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (d): d is DiscoveredCastDevice =>
              Boolean(d && typeof d.ip === 'string' && /^\d{1,3}(\.\d{1,3}){3}$/.test(d.ip))
          );
        }
      }
      const raw = localStorage.getItem(SAVED_ROKU_IPS_STORAGE_KEY);
      const ips = raw ? (JSON.parse(raw) as unknown) : [];
      if (!Array.isArray(ips)) return [];
      return ips
        .filter((ip): ip is string => typeof ip === 'string' && /^\d{1,3}(\.\d{1,3}){3}$/.test(ip))
        .map((ip) => ({
          id: `roku:${ip}:8060`,
          name: `Roku TV (${ip})`,
          protocol: 'roku' as const,
          ip,
          port: 8060,
          model: 'Roku on Wi-Fi',
          manufacturer: 'Roku',
          capabilities: ['video', 'hls', 'audio'] as Array<'video' | 'hls' | 'audio'>,
          source: 'probe' as const,
        }));
    } catch {
      return [];
    }
  }

  public saveRokuIps(ips: string[]): void {
    if (typeof window === 'undefined') return;
    try {
      const unique = Array.from(
        new Set(ips.filter((ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip)))
      );
      localStorage.setItem(SAVED_ROKU_IPS_STORAGE_KEY, JSON.stringify(unique));
    } catch {}
  }

  private saveDiscoveredDevices(list: DiscoveredCastDevice[]): void {
    if (typeof window === 'undefined') return;
    try {
      const byIp = new Map<string, DiscoveredCastDevice>();
      for (const d of list) {
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(d.ip)) byIp.set(d.ip, d);
      }
      const deduped = Array.from(byIp.values());
      localStorage.setItem('frosted_saved_tv_devices', JSON.stringify(deduped));
      this.saveRokuIps(deduped.filter((d) => d.protocol === 'roku').map((d) => d.ip));
    } catch {}
  }

  private readonly WIFI_SUBNET_OVERRIDE_KEY = 'frosted_wifi_subnet_override';
  private readonly WIFI_EXACT_IP_KEY = 'frosted_wifi_exact_ip';

  public getSavedWifiSubnetOverride(): string | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = (localStorage.getItem(this.WIFI_SUBNET_OVERRIDE_KEY) || '').trim();
      return this.normalizeSubnetPrefix(raw);
    } catch {
      return null;
    }
  }

  public setSavedWifiSubnetOverride(input: string): string | null {
    if (typeof window === 'undefined') return null;
    const trimmed = String(input || '').trim();
    if (!trimmed) {
      try {
        localStorage.removeItem(this.WIFI_SUBNET_OVERRIDE_KEY);
        localStorage.removeItem(this.WIFI_EXACT_IP_KEY);
      } catch {}
      return null;
    }
    const clean = trimmed.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].trim();
    const prefix = this.normalizeSubnetPrefix(clean);
    if (!prefix) return null;
    try {
      localStorage.setItem(this.WIFI_SUBNET_OVERRIDE_KEY, prefix);
      if (this.isPrivateIpv4(clean)) {
        localStorage.setItem(this.WIFI_EXACT_IP_KEY, clean);
      } else {
        localStorage.removeItem(this.WIFI_EXACT_IP_KEY);
      }
    } catch {}
    return prefix;
  }

  private normalizeSubnetPrefix(raw: string): string | null {
    const clean = String(raw || '')
      .trim()
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .split(':')[0]
      .replace(/\.x$/i, '')
      .replace(/\.$/, '')
      .trim();
    if (/^(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}$/.test(clean)) {
      return clean;
    }
    if (/^(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}$/.test(clean)) {
      return clean.split('.').slice(0, 3).join('.');
    }
    return null;
  }

  private isPrivateIpv4(ip: string): boolean {
    return /^(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}$/.test(ip);
  }

  private scoreLocalCandidate(ip: string): number {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return -1000;
    const [a, b, c, d] = parts;
    if (d === 0 || d === 255) return -1000;

    let score = 0;
    const prefix = `${a}.${b}.${c}`;

    // Client Wi-Fi addresses are almost never .1 or .254 (those are gateways, hotspots, or virtual NICs)
    if (d === 1) score -= 200;
    if (d === 254) score -= 120;

    // Known virtual/VM/container/VPN/hotspot subnets
    if (
      prefix === '192.168.56' || // VirtualBox host-only
      prefix === '192.168.99' || // Docker Toolbox
      prefix === '192.168.122' || // libvirt/KVM
      prefix === '192.168.137' || // Windows ICS / hotspot
      prefix === '192.168.178' && d === 1 || // Virtual adapter / router self-IP
      prefix === '10.0.2' || // VirtualBox NAT
      (a === 172 && b >= 17 && b <= 31) // Docker / WSL / Hyper-V default switches
    ) {
      score -= 100;
    }

    // Standard home Wi-Fi subnets
    if (
      prefix === '192.168.1' ||
      prefix === '192.168.0' ||
      prefix === '10.0.0' ||
      prefix === '192.168.2' ||
      prefix === '192.168.4' ||
      prefix === '192.168.50' ||
      prefix === '192.168.68' ||
      prefix === '192.168.86' ||
      prefix === '10.0.1'
    ) {
      score += 50;
    } else if (a === 192 && b === 168) {
      score += 20;
    } else if (a === 10) {
      score += 10;
    }

    return score;
  }

  public async detectAllLocalIps(): Promise<string[]> {
    if (typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') return [];
    return new Promise((resolve) => {
      const found = new Set<string>();
      let settled = false;
      let pc: RTCPeerConnection | null = null;
      let timer: number | null = null;

      const extractFromLine = (line: string) => {
        // Strictly parse ICE host candidates: "candidate:... <ip> <port> typ host"
        const hostMatch = line.match(/\b((?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3})\s+\d+\s+typ\s+host\b/i);
        if (hostMatch && hostMatch[1] && this.isPrivateIpv4(hostMatch[1])) {
          found.add(hostMatch[1]);
        }
      };

      const finish = () => {
        if (settled) return;
        settled = true;
        if (timer !== null) window.clearTimeout(timer);
        try {
          const sdp = pc?.localDescription?.sdp || '';
          for (const line of sdp.split(/\r?\n/)) {
            if (line.includes('candidate:')) extractFromLine(line);
          }
        } catch {}
        try { pc?.close(); } catch {}
        const ranked = Array.from(found).sort(
          (a, b) => this.scoreLocalCandidate(b) - this.scoreLocalCandidate(a)
        );
        resolve(ranked);
      };

      try {
        pc = new RTCPeerConnection({ iceServers: [] });
        pc.createDataChannel('');
        // Wait for ICE gathering to complete (or 750ms) so virtual adapters don't beat the real Wi-Fi NIC
        timer = window.setTimeout(finish, 750);
        pc.onicecandidate = (ev) => {
          if (!ev?.candidate) {
            finish();
            return;
          }
          extractFromLine(ev.candidate.candidate || '');
        };
        pc.onicegatheringstatechange = () => {
          if (pc?.iceGatheringState === 'complete') finish();
        };
        pc.createOffer()
          .then((offer) => pc?.setLocalDescription(offer))
          .catch(() => finish());
      } catch {
        finish();
      }
    });
  }

  public async detectLocalIp(): Promise<string | null> {
    const candidates = await this.detectAllLocalIps();
    // Never report a .1 / virtual adapter IP as the user's Wi-Fi address
    const valid = candidates.filter((ip) => this.scoreLocalCandidate(ip) > -50);
    return valid[0] || null;
  }

  private async detectActiveGatewayPrefixes(
    prefixes: string[],
    outerSignal?: AbortSignal
  ): Promise<string[]> {
    const hits: string[] = [];
    await Promise.all(
      prefixes.map(async (prefix) => {
        const alive = await this.probeHttpNoCors(`http://${prefix}.1/`, 400, outerSignal);
        if (alive) hits.push(prefix);
      })
    );
    return hits;
  }

  public addManualRokuIp(rawIp: string): DiscoveredCastDevice | null {
    const clean = String(rawIp || '').trim().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].trim();
    if (!this.isPrivateIpv4(clean)) {
      return null;
    }
    const existing = this.getSavedRokuDevices().filter((d) => d.ip !== clean);
    const dev: DiscoveredCastDevice = {
      id: `roku:${clean}:8060`,
      name: `Roku TV (${clean})`,
      protocol: 'roku',
      ip: clean,
      port: 8060,
      model: 'Roku on Wi-Fi',
      manufacturer: 'Roku',
      capabilities: ['video', 'hls', 'audio'],
      source: 'probe',
    };
    this.saveDiscoveredDevices([dev, ...existing]);
    return dev;
  }

  private async probeHttpNoCors(
    url: string,
    timeoutMs: number,
    outerSignal?: AbortSignal
  ): Promise<boolean> {
    if (outerSignal?.aborted) return false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
    const onOuterAbort = () => controller.abort();
    outerSignal?.addEventListener('abort', onOuterAbort, { once: true });
    try {
      const resp = await fetch(url, {
        method: 'GET',
        mode: 'no-cors',
        redirect: 'manual',
        cache: 'no-store',
        signal: controller.signal,
      });
      return resp.type === 'opaque' || resp.type === 'opaqueredirect' || resp.ok;
    } catch {
      return false;
    } finally {
      window.clearTimeout(timeoutId);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    }
  }

  public async verifyRokuIp(ip: string, timeoutMs = 600, outerSignal?: AbortSignal): Promise<boolean> {
    return this.probeHttpNoCors(`http://${ip}:8060/query/device-info`, timeoutMs, outerSignal);
  }

  public extractYouTubeVideoId(raw: string): string | null {
    const s = String(raw || '').trim();
    if (!s) return null;
    // Plain 11-char YouTube video ID
    if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
    try {
      const u = new URL(s.startsWith('http') ? s : `https://${s}`);
      const host = u.hostname.replace(/^www\./i, '').toLowerCase();
      if (host === 'youtu.be') {
        const id = u.pathname.replace(/^\//, '').split('/')[0];
        if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
      }
      if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
        const v = u.searchParams.get('v');
        if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
        const m = u.pathname.match(/\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})/);
        if (m && m[1]) return m[1];
      }
    } catch {}
    return null;
  }

  public async sendVideoToRoku(opts: {
    rokuIp?: string;
    input: string;
  }): Promise<{ ok: boolean; target: 'youtube' | 'video'; ip: string; error?: string }> {
    const rawIp = String(opts.rokuIp || '').trim().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].trim();
    const saved = this.getSavedRokuDevices().find((d) => d.protocol === 'roku');
    const ip = rawIp || saved?.ip || '';

    if (!ip || !this.isPrivateIpv4(ip)) {
      return { ok: false, target: 'video', ip, error: 'Enter your Roku IP address (e.g. 10.0.0.189).' };
    }

    const input = String(opts.input || '').trim();
    if (!input) {
      return { ok: false, target: 'video', ip, error: 'Enter a video URL (MP4/M3U8) or YouTube Video ID.' };
    }

    // Persist the Roku IP so it is remembered next time
    this.addManualRokuIp(ip);

    const youtubeId = this.extractYouTubeVideoId(input);
    const isYouTube = Boolean(youtubeId);
    let url = '';
    if (isYouTube && youtubeId) {
      url = `http://${ip}:8060/launch/837?contentID=${encodeURIComponent(youtubeId)}`;
    } else {
      const absVideoUrl = toAbsoluteCastUrl(input);
      if (!/^https?:\/\//i.test(absVideoUrl)) {
        return { ok: false, target: 'video', ip, error: 'Enter a valid http/https MP4 or M3U8 URL, or an 11-character YouTube ID.' };
      }
      url = `http://${ip}:8060/launch/2213?u=${encodeURIComponent(absVideoUrl)}&t=v`;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        cache: 'no-store',
        signal: controller.signal,
      });
      return { ok: true, target: isYouTube ? 'youtube' : 'video', ip };
    } catch {
      return {
        ok: false,
        target: isYouTube ? 'youtube' : 'video',
        ip,
        error: 'Blocked or timed out. Make sure Insecure content is set to Allow in Site Settings and Roku is on the same Wi-Fi.',
      };
    } finally {
      window.clearTimeout(timer);
    }
  }

  public async sweepBrowserRokuSubnets(
    onFound?: (device: DiscoveredCastDevice) => void,
    signal?: AbortSignal,
    onPruned?: (aliveIps: string[]) => void,
    onLocalIp?: (info: { ip: string | null; subnet: string; isOverride?: boolean }) => void
  ): Promise<DiscoveredCastDevice[]> {
    if (typeof window === 'undefined') return [];

    // 1. Find the real Wi-Fi subnet: user override > ranked WebRTC Wi-Fi candidates > active router gateway probe > common defaults
    const overridePrefix = this.getSavedWifiSubnetOverride();
    let exactOverrideIp: string | null = null;
    try {
      const savedExact = (localStorage.getItem(this.WIFI_EXACT_IP_KEY) || '').trim();
      if (savedExact && this.isPrivateIpv4(savedExact) && (!overridePrefix || savedExact.startsWith(`${overridePrefix}.`))) {
        exactOverrideIp = savedExact;
      }
    } catch {}

    const allCandidates = await this.detectAllLocalIps();
    const reliableCandidates = allCandidates.filter((ip) => this.scoreLocalCandidate(ip) > -50);
    const localIp = overridePrefix ? exactOverrideIp : reliableCandidates[0] || null;
    const reliablePrefixes = Array.from(
      new Set(reliableCandidates.map((ip) => ip.split('.').slice(0, 3).join('.')))
    );

    const defaultPrefixes = [
      '192.168.1',
      '192.168.0',
      '10.0.0',
      '192.168.2',
      '192.168.4',
      '192.168.10',
      '192.168.12',
      '192.168.50',
      '192.168.68',
      '192.168.86',
      '192.168.100',
      '192.168.178',
      '192.168.43',
      '10.0.1',
      '10.1.0',
      '10.1.1',
      '10.0.10',
      '172.16.0',
      '172.20.10',
    ];

    let activeGatewayPrefixes: string[] = [];
    if (!overridePrefix && reliablePrefixes.length === 0) {
      activeGatewayPrefixes = await this.detectActiveGatewayPrefixes(defaultPrefixes, signal);
    }

    const suspiciousPrefixes = Array.from(
      new Set(
        allCandidates
          .filter((ip) => this.scoreLocalCandidate(ip) <= -50)
          .map((ip) => ip.split('.').slice(0, 3).join('.'))
      )
    );

    const primaryPrefixes = overridePrefix
      ? [overridePrefix]
      : reliablePrefixes.length > 0
        ? reliablePrefixes
        : activeGatewayPrefixes.length > 0
          ? activeGatewayPrefixes
          : defaultPrefixes.slice(0, 3);

    onLocalIp?.({
      ip: localIp,
      subnet: primaryPrefixes.map((p) => `${p}.x`).join(', '),
      isOverride: Boolean(overridePrefix),
    });

    const fastTargets: Array<{ port: number; path: string; protocol: DiscoveredDeviceProtocol; label: string; model: string; manufacturer: string }> = [
      { port: 8060, path: '/query/device-info', protocol: 'roku', label: 'Roku TV', model: 'Roku', manufacturer: 'Roku' },
      { port: 8008, path: '/setup/eureka_info', protocol: 'chromecast', label: 'Google TV / Newline', model: 'Cast / Smart TV', manufacturer: 'Google' },
    ];
    const extraTargets: Array<{ port: number; path: string; protocol: DiscoveredDeviceProtocol; label: string; model: string; manufacturer: string }> = [
      { port: 50000, path: '/', protocol: 'newline', label: 'Newline Display', model: 'Newline Panel', manufacturer: 'Newline' },
      { port: 8001, path: '/api/v2/', protocol: 'dlna', label: 'Samsung Smart TV', model: 'Samsung TV', manufacturer: 'Samsung' },
      { port: 7000, path: '/info', protocol: 'airplay', label: 'AirPlay TV', model: 'AirPlay', manufacturer: 'Apple' },
    ];

    // 2. Verify previously saved TVs first and drop offline ones
    const saved = this.getSavedRokuDevices();
    const foundByIp = new Map<string, DiscoveredCastDevice>();
    if (saved.length > 0) {
      const checks = await Promise.all(
        saved.map(async (d) => {
          const alive = await this.probeHttpNoCors(
            `http://${d.ip}:${d.port || 8060}${d.protocol === 'roku' ? '/query/device-info' : '/'}`,
            600,
            signal
          );
          return { d, alive };
        })
      );
      for (const c of checks) {
        if (c.alive) {
          foundByIp.set(c.d.ip, c.d);
          onFound?.(c.d);
        }
      }
      this.saveDiscoveredDevices(Array.from(foundByIp.values()));
      onPruned?.(Array.from(foundByIp.keys()));
    }

    // 2b. If the user entered an exact IP (e.g. a Roku or Newline IP), test it immediately first
    if (exactOverrideIp && !foundByIp.has(exactOverrideIp) && !signal?.aborted) {
      const directTargets = [...fastTargets, ...extraTargets];
      await Promise.all(
        directTargets.map(async (t) => {
          if (signal?.aborted || foundByIp.has(exactOverrideIp!)) return;
          const alive = await this.probeHttpNoCors(`http://${exactOverrideIp}:${t.port}${t.path}`, 700, signal);
          if (alive && !foundByIp.has(exactOverrideIp!) && !signal?.aborted) {
            const dev: DiscoveredCastDevice = {
              id: `${t.protocol}:${exactOverrideIp}:${t.port}`,
              name: `${t.label} (${exactOverrideIp})`,
              protocol: t.protocol,
              ip: exactOverrideIp!,
              port: t.port,
              model: t.model,
              manufacturer: t.manufacturer,
              capabilities: ['video', 'hls', 'audio'],
              source: 'probe',
            };
            foundByIp.set(exactOverrideIp!, dev);
            this.saveDiscoveredDevices(Array.from(foundByIp.values()));
            onFound?.(dev);
          }
        })
      );
    }

    // 3. Sweep every IP on the detected Wi-Fi subnet(s) first, then common home subnets
    const localIpSet = new Set(allCandidates);
    const sweepPrefixes = Array.from(
      new Set([
        ...primaryPrefixes,
        ...(overridePrefix ? [] : defaultPrefixes.slice(0, 3)),
        ...(overridePrefix ? [] : suspiciousPrefixes),
      ])
    ).slice(0, overridePrefix ? 1 : 6);

    const allIps: string[] = [];
    for (const prefix of sweepPrefixes) {
      for (let i = 1; i <= 254; i++) {
        const ip = `${prefix}.${i}`;
        if (!localIpSet.has(ip) && !foundByIp.has(ip)) allIps.push(ip);
      }
    }

    // Keep batch size at 20 with 550ms timeout so browser socket limits never starve real TVs
    const CHUNK_SIZE = 20;
    const sweepPass = async (ips: string[], targets: typeof fastTargets, timeoutMs: number) => {
      for (let i = 0; i < ips.length; i += CHUNK_SIZE) {
        if (signal?.aborted) break;
        const batch = ips.slice(i, i + CHUNK_SIZE).filter((ip) => !foundByIp.has(ip));
        if (batch.length === 0) continue;
        await Promise.all(
          batch.flatMap((ip) =>
            targets.map(async (t) => {
              if (signal?.aborted || foundByIp.has(ip)) return;
              const alive = await this.probeHttpNoCors(`http://${ip}:${t.port}${t.path}`, timeoutMs, signal);
              if (alive && !foundByIp.has(ip) && !signal?.aborted) {
                const dev: DiscoveredCastDevice = {
                  id: `${t.protocol}:${ip}:${t.port}`,
                  name: `${t.label} (${ip})`,
                  protocol: t.protocol,
                  ip,
                  port: t.port,
                  model: t.model,
                  manufacturer: t.manufacturer,
                  capabilities: ['video', 'hls', 'audio'],
                  source: 'probe',
                };
                foundByIp.set(ip, dev);
                this.saveDiscoveredDevices(Array.from(foundByIp.values()));
                onFound?.(dev);
              }
            })
          )
        );
      }
    };

    await sweepPass(allIps, fastTargets, 550);
    // Scan Newline, Samsung, and AirPlay ports on the primary Wi-Fi subnet(s)
    if (!signal?.aborted) {
      const smartIps = allIps.slice(0, primaryPrefixes.length * 254).filter((ip) => !foundByIp.has(ip));
      await sweepPass(smartIps, extraTargets, 550);
    }

    const result = Array.from(foundByIp.values());
    this.saveDiscoveredDevices(result);
    return result;
  }

  public async discoverLanDevices(): Promise<DiscoveredCastDevice[]> {
    const resp = await fetch('/api/cast/discover', { cache: 'no-store' });
    const data = await resp.json().catch(() => ({ devices: [] }));
    if (!resp.ok) {
      throw new Error(data?.error || 'LAN device scan failed');
    }
    return Array.isArray(data.devices) ? data.devices : [];
  }

  public async probeManualDevice(hostOrIp: string): Promise<DiscoveredCastDevice[]> {
    const resp = await fetch('/api/cast/probe-ip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ host: hostOrIp }),
    });
    const data = await resp.json().catch(() => ({ devices: [] }));
    if (!resp.ok) {
      throw new Error(data?.error || 'Could not reach a cast device at that IP');
    }
    return Array.isArray(data.devices) ? data.devices : [];
  }

  public async connectLanDevice(device: DiscoveredCastDevice, media?: CastMediaPayload): Promise<boolean> {
    this.setState({ error: null });
    if (device.protocol === 'roku') {
      this.activeRokuDevice = device;
      this.setState({
        mode: 'roku',
        connected: true,
        connecting: false,
        deviceName: device.name,
        deviceDetail: device.model || 'Roku TV',
        isPaused: false,
        error: null,
      });
      if (media) {
        return this.loadMedia(media);
      }
      return true;
    }

    if (device.avTransportUrl) {
      this.activeDlnaDevice = device;
      this.setState({
        mode: 'dlna',
        connected: true,
        connecting: false,
        deviceName: device.name,
        deviceDetail: `${device.protocol.toUpperCase()} · ${device.ip}`,
        isPaused: false,
        error: null,
      });
      if (media) {
        return this.loadMedia(media);
      }
      return true;
    }

    if (device.protocol === 'chromecast' || device.protocol === 'newline') {
      return this.connectGoogleCast(media);
    }

    if (device.protocol === 'airplay') {
      if (this.state.airPlayAvailable) {
        return this.showAirPlayPicker(this.attachedVideoEl, media);
      }
      this.setState({
        error: `${device.name} uses AirPlay. Open this page in Safari or use TV Code below.`,
      });
      return false;
    }

    this.setState({
      error: `${device.name} was found, try using TV Code below to play on its screen.`,
    });
    return false;
  }

  // ---------- Paired Display Receiver Room (SSE) ----------

  public async createOrReuseRoom(requestedCode?: string): Promise<string> {
    const resp = await fetch('/api/cast/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestedCode ? { code: requestedCode } : {}),
    });
    const data = await resp.json();
    if (!resp.ok || !data?.room?.code) {
      throw new Error(data?.error || 'Could not create cast room');
    }
    return String(data.room.code);
  }

  public async connectToRoom(requestedCode?: string, media?: CastMediaPayload): Promise<string | null> {
    this.setState({ error: null, connecting: true });
    try {
      const code = await this.createOrReuseRoom(requestedCode);
      this.closeRoomEventSource();
      try {
        sessionStorage.setItem(LAST_ROOM_STORAGE_KEY, code);
      } catch {}

      const es = new EventSource(`/api/cast/room/${encodeURIComponent(code)}/events?role=sender`);
      this.roomEventSource = es;
      es.addEventListener('state', (ev: MessageEvent) => {
        try {
          const room = JSON.parse(ev.data);
          if (this.state.mode !== 'room' || this.state.roomCode !== code) return;
          this.setState({
            roomReceiversCount: Number(room.receiversCount || 0),
            isPaused: Boolean(room.paused),
            currentTime: Number(room.currentTime || 0),
            duration: Number(room.duration || 0),
            volume: typeof room.volume === 'number' ? room.volume : 1,
            isMuted: Boolean(room.muted),
            mediaTitle: room.media?.title || this.state.mediaTitle,
            mediaSubtitle: room.media?.subtitle || this.state.mediaSubtitle,
            isLive: Boolean(room.media?.isLive),
          });
        } catch {}
      });
      es.onerror = () => {};

      this.setState({
        mode: 'room',
        connected: true,
        connecting: false,
        roomCode: code,
        deviceName: `Display Room ${code}`,
        deviceDetail: 'Newline / Smart TV Browser Receiver',
        error: null,
      });

      if (media) {
        await this.loadMedia(media);
      }
      return code;
    } catch (err: any) {
      this.setState({
        connecting: false,
        error: err?.message || 'Failed to pair with Display Room.',
      });
      return null;
    }
  }

  private closeRoomEventSource(): void {
    if (this.roomEventSource) {
      try {
        this.roomEventSource.close();
      } catch {}
      this.roomEventSource = null;
    }
  }

  public getLastSavedRoomCode(): string {
    try {
      return sessionStorage.getItem(LAST_ROOM_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  }

  // ---------- Unified Media & Playback Controls ----------

  public async loadMedia(media: CastMediaPayload): Promise<boolean> {
    const absUrl = toAbsoluteCastUrl(media.url);
    if (!absUrl) return false;
    const absDirectUrl = media.directUrl ? toAbsoluteCastUrl(media.directUrl) : undefined;
    const absArtwork = media.artwork ? toAbsoluteCastUrl(media.artwork) : undefined;
    const normalizedCaptions = Array.isArray(media.captions)
      ? media.captions.map((c) => ({ ...c, url: toAbsoluteCastUrl(c.url) }))
      : undefined;

    this.setState({
      mediaTitle: media.title,
      mediaSubtitle: media.subtitle || null,
      isLive: Boolean(media.isLive),
      error: null,
    });

    if (this.state.mode === 'google_cast') {
      const ctx = window.cast?.framework?.CastContext?.getInstance?.();
      const chromeCast = window.chrome?.cast;
      const session = ctx?.getCurrentSession?.();
      if (!session || !chromeCast?.media) {
        this.pendingMedia = media;
        return false;
      }

      const candidates = buildExternalCastCandidates(media);
      let lastErr: any = null;
      for (const candidateUrl of candidates) {
        const baseType = guessCastContentType(candidateUrl, media.streamType);
        const isHls = baseType === 'application/x-mpegURL';
        const attempts = isHls
          ? [
              {
                contentType: 'application/x-mpegURL',
                hlsSegmentFormat: chromeCast.media.HlsSegmentFormat?.TS || 'ts',
                hlsVideoSegmentFormat: chromeCast.media.HlsVideoSegmentFormat?.MPEG2_TS || 'mpeg2_ts',
              },
              {
                contentType: 'application/vnd.apple.mpegurl',
                hlsSegmentFormat: chromeCast.media.HlsSegmentFormat?.FMP4 || 'fmp4',
                hlsVideoSegmentFormat: chromeCast.media.HlsVideoSegmentFormat?.FMP4 || 'fmp4',
              },
            ]
          : [{ contentType: baseType }];

        for (const attempt of attempts) {
          const mediaInfo = new chromeCast.media.MediaInfo(candidateUrl, attempt.contentType);
          mediaInfo.streamType = media.isLive
            ? chromeCast.media.StreamType.LIVE
            : chromeCast.media.StreamType.BUFFERED;
          if ('hlsSegmentFormat' in attempt && attempt.hlsSegmentFormat) {
            mediaInfo.hlsSegmentFormat = attempt.hlsSegmentFormat;
          }
          if ('hlsVideoSegmentFormat' in attempt && attempt.hlsVideoSegmentFormat) {
            mediaInfo.hlsVideoSegmentFormat = attempt.hlsVideoSegmentFormat;
          }

          const meta = new chromeCast.media.GenericMediaMetadata();
          meta.metadataType = chromeCast.media.MetadataType.GENERIC;
          meta.title = media.title;
          if (media.subtitle) meta.subtitle = media.subtitle;
          if (absArtwork) {
            meta.images = [new chromeCast.Image(absArtwork)];
          }
          mediaInfo.metadata = meta;

          const request = new chromeCast.media.LoadRequest(mediaInfo);
          request.autoplay = true;
          if (!media.isLive && typeof media.currentTime === 'number' && media.currentTime > 1) {
            request.currentTime = media.currentTime;
          }

          try {
            await session.loadMedia(request);
            this.setState({ isPaused: false, error: null });
            return true;
          } catch (err: any) {
            lastErr = err;
          }
        }
      }

      const fallbackHint = isProtectedLocalOrigin()
        ? 'The Chromecast rejected this stream (preview URLs and protected origins do not expose the proxy to external TVs, or the upstream CDN lacks CORS headers). Use Display Room Pairing below for any TV or Newline board.'
        : 'Chromecast could not decode or fetch this stream (missing CORS headers or unsupported stream lock). Try another source server or use Display Room Pairing below.';
      this.setState({
        error: lastErr?.description || lastErr?.message || fallbackHint,
      });
      return false;
    }

    if (this.state.mode === 'roku' && this.activeRokuDevice) {
      const candidates = buildExternalCastCandidates(media);
      const { ip, port = 8060 } = this.activeRokuDevice;
      // Try built-in PlayOnRoku endpoint directly (no third-party Roku channel required)
      for (const candidateUrl of candidates) {
        const isHls = /\.m3u8(\?|$)/i.test(candidateUrl) || candidateUrl.includes('/api/proxy-stream') || candidateUrl.includes('/api/movie-server/proxy');
        const fmt = isHls ? 'hls' : 'mp4';
        const builtInLaunch = `http://${ip}:${port}/input/15985?t=v&u=${encodeURIComponent(candidateUrl)}&videoFormat=${fmt}&videoName=${encodeURIComponent(media.title)}`;
        try {
          const ctrl = new AbortController();
          const t = window.setTimeout(() => ctrl.abort(), 1500);
          await fetch(builtInLaunch, { method: 'POST', mode: 'no-cors', signal: ctrl.signal });
          window.clearTimeout(t);
          this.setState({ isPaused: false, error: null });
          return true;
        } catch {}
      }
      // If direct browser call was blocked, explain built-in wireless mirroring clearly (no extra app needed)
      this.setState({
        error: 'To mirror directly to Roku with no app installed: press Win + K on Windows, or use AirPlay on iPhone/Mac.',
      });
      return false;
    }

    if (this.state.mode === 'dlna' && this.activeDlnaDevice?.avTransportUrl) {
      const candidates = buildExternalCastCandidates(media);
      let lastError = 'TV declined the stream URL.';
      for (const candidateUrl of candidates) {
        const resp = await fetch('/api/cast/dlna/play', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            controlUrl: this.activeDlnaDevice.avTransportUrl,
            mediaUrl: candidateUrl,
            title: media.title,
            isLive: Boolean(media.isLive),
          }),
        });
        const data = await resp.json().catch(() => ({ ok: false }));
        if (resp.ok && data.ok) {
          this.setState({ isPaused: false, error: null });
          return true;
        }
        if (data?.error) lastError = data.error;
      }
      this.setState({ error: lastError });
      return false;
    }

    if (this.state.mode === 'room' && this.state.roomCode) {
      const resp = await fetch(`/api/cast/room/${encodeURIComponent(this.state.roomCode)}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'load',
          currentTime: media.isLive ? 0 : Math.max(0, media.currentTime || 0),
          paused: false,
          media: {
            url: absUrl,
            directUrl: absDirectUrl,
            streamType: media.streamType,
            title: media.title,
            subtitle: media.subtitle,
            artwork: absArtwork,
            isLive: Boolean(media.isLive),
            captions: normalizedCaptions,
            activeCaptionId: media.activeCaptionId || 'off',
          },
        }),
      });
      return resp.ok;
    }

    return true;
  }

  public async togglePlayPause(): Promise<void> {
    if (this.state.mode === 'google_cast' && this.gcastController) {
      this.gcastController.playOrPause();
      return;
    }
    if (this.state.mode === 'roku' && this.activeRokuDevice) {
      const action = this.state.isPaused ? 'play' : 'pause';
      const { ip, port = 8060 } = this.activeRokuDevice;
      try {
        await fetch(`http://${ip}:${port}/keypress/Play`, { method: 'POST', mode: 'no-cors' });
        this.setState({ isPaused: !this.state.isPaused });
        return;
      } catch {}
      const resp = await fetch('/api/cast/roku/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip, port, action }),
      });
      if (resp.ok) this.setState({ isPaused: !this.state.isPaused });
      return;
    }
    if (this.state.mode === 'dlna' && this.activeDlnaDevice?.avTransportUrl) {
      const action = this.state.isPaused ? 'play' : 'pause';
      const resp = await fetch('/api/cast/dlna/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ controlUrl: this.activeDlnaDevice.avTransportUrl, action }),
      });
      if (resp.ok) this.setState({ isPaused: !this.state.isPaused });
      return;
    }
    if (this.state.mode === 'room' && this.state.roomCode) {
      await fetch(`/api/cast/room/${encodeURIComponent(this.state.roomCode)}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'toggle' }),
      });
    }
  }

  public async seek(seconds: number): Promise<void> {
    const target = Math.max(0, seconds);
    if (this.state.mode === 'google_cast' && this.gcastPlayer && this.gcastController) {
      this.gcastPlayer.currentTime = target;
      this.gcastController.seek();
      this.setState({ currentTime: target });
      return;
    }
    if (this.state.mode === 'dlna' && this.activeDlnaDevice?.avTransportUrl) {
      await fetch('/api/cast/dlna/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          controlUrl: this.activeDlnaDevice.avTransportUrl,
          action: 'seek',
          seekSeconds: target,
        }),
      });
      this.setState({ currentTime: target });
      return;
    }
    if (this.state.mode === 'room' && this.state.roomCode) {
      await fetch(`/api/cast/room/${encodeURIComponent(this.state.roomCode)}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'seek', currentTime: target }),
      });
    }
  }

  public async setVolume(vol: number): Promise<void> {
    const clamped = Math.max(0, Math.min(1, vol));
    if (this.state.mode === 'google_cast' && this.gcastPlayer && this.gcastController) {
      this.gcastPlayer.volumeLevel = clamped;
      this.gcastController.setVolumeLevel();
      this.setState({ volume: clamped, isMuted: clamped === 0 });
      return;
    }
    if (this.state.mode === 'dlna' && this.activeDlnaDevice?.renderingControlUrl) {
      await fetch('/api/cast/dlna/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          renderingControlUrl: this.activeDlnaDevice.renderingControlUrl,
          action: 'volume',
          volume: clamped,
        }),
      });
      this.setState({ volume: clamped });
      return;
    }
    if (this.state.mode === 'room' && this.state.roomCode) {
      await fetch(`/api/cast/room/${encodeURIComponent(this.state.roomCode)}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'volume', volume: clamped, muted: clamped === 0 ? true : false }),
      });
    }
  }

  public async toggleMute(): Promise<void> {
    if (this.state.mode === 'google_cast' && this.gcastController) {
      this.gcastController.muteOrUnmute();
      return;
    }
    if (this.state.mode === 'roku' && this.activeRokuDevice) {
      await fetch('/api/cast/roku/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip: this.activeRokuDevice.ip, port: this.activeRokuDevice.port || 8060, action: 'mute' }),
      });
      this.setState({ isMuted: !this.state.isMuted });
      return;
    }
    if (this.state.mode === 'dlna' && this.activeDlnaDevice?.renderingControlUrl) {
      const next = !this.state.isMuted;
      await fetch('/api/cast/dlna/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          renderingControlUrl: this.activeDlnaDevice.renderingControlUrl,
          action: 'mute',
          muted: next,
        }),
      });
      this.setState({ isMuted: next });
      return;
    }
    if (this.state.mode === 'room' && this.state.roomCode) {
      await fetch(`/api/cast/room/${encodeURIComponent(this.state.roomCode)}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'mute', muted: !this.state.isMuted }),
      });
    }
  }

  public async disconnect(): Promise<void> {
    const mode = this.state.mode;
    this.stopProgressTimer();
    this.pendingMedia = null;

    if (mode === 'google_cast') {
      try {
        const ctx = window.cast?.framework?.CastContext?.getInstance?.();
        ctx?.endCurrentSession?.(true);
      } catch {}
    } else if (mode === 'roku' && this.activeRokuDevice) {
      try {
        await fetch('/api/cast/roku/control', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ip: this.activeRokuDevice.ip, port: this.activeRokuDevice.port || 8060, action: 'stop' }),
        });
      } catch {}
    } else if (mode === 'dlna' && this.activeDlnaDevice?.avTransportUrl) {
      try {
        await fetch('/api/cast/dlna/control', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            controlUrl: this.activeDlnaDevice.avTransportUrl,
            action: 'stop',
          }),
        });
      } catch {}
    } else if (mode === 'room' && this.state.roomCode) {
      try {
        await fetch(`/api/cast/room/${encodeURIComponent(this.state.roomCode)}/command`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'stop' }),
        });
      } catch {}
    }

    this.activeDlnaDevice = null;
    this.activeRokuDevice = null;
    this.destroyRemoteHelperVideo();
    this.closeRoomEventSource();
    this.setState({
      mode: 'idle',
      connected: false,
      connecting: false,
      deviceName: null,
      deviceDetail: null,
      roomCode: null,
      roomReceiversCount: 0,
      isPaused: false,
      currentTime: 0,
      duration: 0,
      mediaTitle: null,
      mediaSubtitle: null,
      error: null,
    });
  }
}

export const castService = new CastManager();

export function useCastState(): CastSessionState {
  const [state, setState] = useState<CastSessionState>(() => castService.getState());
  useEffect(() => castService.subscribe(setState), []);
  return state;
}
