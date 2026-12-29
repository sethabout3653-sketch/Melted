import { useEffect, useRef, useState, useCallback } from 'react';
import { DbUser } from '../server/wsDatabase';

const env = (import.meta as any).env || {};
const customTurnUrls: string[] = String(env.VITE_TURN_URLS || '')
  .split(',')
  .map((s: string) => s.trim())
  .filter(Boolean);

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.cloudflare.com:3478',
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun2.l.google.com:19302',
      'stun:stun3.l.google.com:19302',
      'stun:stun4.l.google.com:19302',
    ],
  },
  ...(customTurnUrls.length
    ? [
        {
          urls: customTurnUrls,
          username: env.VITE_TURN_USERNAME || '',
          credential: env.VITE_TURN_CREDENTIAL || '',
        },
      ]
    : []),
];

function checkHasTurn(servers: RTCIceServer[]): boolean {
  return servers.some((s) => {
    const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
    return urls.some((u) => typeof u === 'string' && /^turns?:/i.test(u.trim()));
  });
}

const DEFAULT_RTC_CONFIG: RTCConfiguration = {
  iceServers: DEFAULT_ICE_SERVERS,
  iceTransportPolicy: 'all',
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
  iceCandidatePoolSize: customTurnUrls.length > 0 ? 4 : 2,
};

let cachedDynamicIceServers: RTCIceServer[] | null = null;
let cachedHasTurn: boolean = customTurnUrls.length > 0;
let lastIceFetchAt = 0;
let inflightIcePromise: Promise<{ iceServers: RTCIceServer[]; hasTurn: boolean }> | null = null;

async function fetchDynamicIceServers(force = false): Promise<{ iceServers: RTCIceServer[]; hasTurn: boolean }> {
  const now = Date.now();
  if (!force && cachedDynamicIceServers && now - lastIceFetchAt < 8 * 60 * 1000) {
    return { iceServers: cachedDynamicIceServers, hasTurn: cachedHasTurn };
  }
  if (inflightIcePromise) return inflightIcePromise;

  inflightIcePromise = (async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const backendUrl = String(env.VITE_BACKEND_URL || '').trim();
      const iceUrl = backendUrl
        ? new URL('/api/webrtc/ice-servers', `${backendUrl.replace(/\/+$/, '')}/`).toString()
        : '/api/webrtc/ice-servers';
      const res = await fetch(iceUrl, {
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
          const servers = data.iceServers as RTCIceServer[];
          const hasTurn = typeof data.hasTurn === 'boolean' ? data.hasTurn : checkHasTurn(servers);
          cachedDynamicIceServers = servers;
          cachedHasTurn = hasTurn;
          lastIceFetchAt = Date.now();
          return { iceServers: servers, hasTurn };
        }
      }
    } catch {}
    const fallback = cachedDynamicIceServers || DEFAULT_ICE_SERVERS;
    return { iceServers: fallback, hasTurn: cachedDynamicIceServers ? cachedHasTurn : checkHasTurn(fallback) };
  })().finally(() => {
    inflightIcePromise = null;
  });

  return inflightIcePromise;
}

// --- Pure-JS 16kHz µ-law codec for zero-config WSS voice relay fallback ---
const WS_RELAY_SAMPLE_RATE = 16000;
const WS_RELAY_CHUNK_SAMPLES = 1024; // ~64ms chunks at 16kHz
const WS_RELAY_ACTIVATION_DELAY_MS = 9000;

function linearToMuLaw(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, sample));
  let pcm = Math.round(clamped * 32767);
  const sign = (pcm >> 8) & 0x80;
  if (sign !== 0) pcm = -pcm;
  if (pcm > 32635) pcm = 32635;
  pcm += 0x84;
  let exponent = 7;
  for (let expMask = 0x4000; (pcm & expMask) === 0 && exponent > 0; exponent--, expMask >>= 1) {}
  const mantissa = (pcm >> (exponent + 3)) & 0x0f;
  return (~(sign | (exponent << 4) | mantissa)) & 0xff;
}

function muLawToLinear(muByte: number): number {
  const u = (~muByte) & 0xff;
  const sign = u & 0x80;
  const exponent = (u >> 4) & 0x07;
  const mantissa = u & 0x0f;
  let sample = ((mantissa << 3) + 0x84) << exponent;
  sample -= 0x84;
  return (sign !== 0 ? -sample : sample) / 32768;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isPeerRtcConnected(bundle?: PeerConnectionBundle | null): boolean {
  if (!bundle) return false;
  const pc = bundle.pc;
  return (
    pc.connectionState === 'connected' ||
    pc.iceConnectionState === 'connected' ||
    pc.iceConnectionState === 'completed'
  );
}

// Optimizes Opus SDP for uncompressed fullband 48kHz stereo CBR audio with FEC and no DTX dropouts
function optimizeAudioSdp(sdp: string): string {
  if (!sdp) return sdp;
  const opusMatch = sdp.match(/a=rtpmap:(\d+)\s+opus\/48000/i);
  const opusPt = opusMatch ? opusMatch[1] : null;

  const lines = sdp.split('\r\n');
  let foundFmtp = false;

  const upsertFmtpParam = (line: string, key: string, value: string): string => {
    const regex = new RegExp(`([ ;])${key}=[^;\\s]+`, 'g');
    if (regex.test(line)) {
      return line.replace(regex, `$1${key}=${value}`);
    }
    return `${line};${key}=${value}`;
  };

  const modifiedLines = lines.map((line) => {
    if (opusPt && line.startsWith(`a=fmtp:${opusPt}`)) {
      foundFmtp = true;
      let params = upsertFmtpParam(line, 'minptime', '10');
      params = upsertFmtpParam(params, 'useinbandfec', '1');
      params = upsertFmtpParam(params, 'usedtx', '0');
      params = upsertFmtpParam(params, 'stereo', '1');
      params = upsertFmtpParam(params, 'sprop-stereo', '1');
      params = upsertFmtpParam(params, 'cbr', '1');
      params = upsertFmtpParam(params, 'maxaveragebitrate', '510000');
      return params;
    }
    return line;
  });

  if (opusPt && !foundFmtp) {
    const rtpmapIdx = modifiedLines.findIndex((l) => l.startsWith(`a=rtpmap:${opusPt}`));
    if (rtpmapIdx !== -1) {
      modifiedLines.splice(
        rtpmapIdx + 1,
        0,
        `a=fmtp:${opusPt} minptime=10;useinbandfec=1;usedtx=0;stereo=1;sprop-stereo=1;cbr=1;maxaveragebitrate=510000`
      );
    }
  }

  return modifiedLines.join('\r\n');
}

function detachPcHandlers(pc: RTCPeerConnection) {
  try {
    pc.onicecandidate = null;
    pc.onconnectionstatechange = null;
    pc.oniceconnectionstatechange = null;
    pc.ontrack = null;
  } catch {}
}

interface PeerTrackMeta {
  micAudioTrackId?: string | null;
  screenAudioTrackId?: string | null;
  camTrackId?: string | null;
  screenTrackId?: string | null;
  micMid?: string | null;
  screenAudioMid?: string | null;
  camMid?: string | null;
  screenMid?: string | null;
  hasCamera?: boolean;
  isScreenSharing?: boolean;
  hasScreenAudio?: boolean;
  isMuted?: boolean;
}

interface PeerConnectionBundle {
  pc: RTCPeerConnection;
  createdAt: number;
  iceTransportPolicy: RTCIceTransportPolicy;
  audioSender: RTCRtpSender | null;       // Microphone audio (kept apart)
  screenAudioSender: RTCRtpSender | null; // Screen share system audio (kept apart)
  camSender: RTCRtpSender | null;         // Camera video
  screenSender: RTCRtpSender | null;      // Screen share video
  camBitrate: number;
  screenBitrate: number;
}

interface RemoteTrackEntry {
  track: MediaStreamTrack;
  stream: MediaStream;
  mid: string | null;
}

interface UseWebRTCProps {
  currentUserId: string;
  activeChannel: 'text-general' | 'voice-general' | 'video-general';
  localAudioStream: MediaStream | null;
  localVideoStream?: MediaStream | null;
  cameraStream?: MediaStream | null;
  screenStream?: MediaStream | null;
  isMuted?: boolean;
  isVertical?: boolean;
  peers: DbUser[];
  sendRtcSignal: (targetUserId: string, signal: any) => void;
  setRtcSignalHandler: (fn: (fromUserId: string, signal: any) => void) => void;
  setMediaHandlers: (
    onJoined: (userId: string, channel: string) => void,
    onLeft: (userId: string, channel: string) => void
  ) => void;
}

function configureCameraSenderParams(sender: RTCRtpSender, maxBitrate = 6_000_000) {
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
    const trackFps = sender.track?.getSettings?.().frameRate;
    const targetFps = typeof trackFps === 'number' && trackFps >= 15 ? Math.min(60, Math.round(trackFps)) : 30;
    params.encodings.forEach((enc) => {
      enc.maxFramerate = targetFps;
      enc.maxBitrate = maxBitrate;
      enc.scaleResolutionDownBy = 1.0;
      (enc as any).priority = 'high';
      (enc as any).networkPriority = 'high';
    });
    if ('degradationPreference' in params) {
      (params as any).degradationPreference = 'maintain-resolution';
    }
    sender.setParameters(params).catch(() => {});
  } catch {}
}

function configureScreenSenderParams(sender: RTCRtpSender, maxBitrate = 10_000_000) {
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
    params.encodings.forEach((enc) => {
      enc.maxFramerate = 60;
      enc.maxBitrate = maxBitrate;
      enc.scaleResolutionDownBy = 1.0;
      (enc as any).priority = 'high';
      (enc as any).networkPriority = 'high';
    });
    if ('degradationPreference' in params) {
      (params as any).degradationPreference = 'maintain-framerate';
    }
    sender.setParameters(params).catch(() => {});
  } catch {}
}

function configureAudioSenderParams(sender: RTCRtpSender, isScreenAudio: boolean) {
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
    params.encodings.forEach((enc) => {
      enc.maxBitrate = isScreenAudio ? 510_000 : 256_000;
      (enc as any).priority = 'high';
      (enc as any).networkPriority = 'high';
    });
    sender.setParameters(params).catch(() => {});
  } catch {}
}

function preferLowLatencyVideoCodecs(pc: RTCPeerConnection, sender: RTCRtpSender | null) {
  if (!sender) return;
  try {
    const transceiver = pc.getTransceivers().find((t) => t.sender === sender);
    if (!transceiver || typeof transceiver.setCodecPreferences !== 'function') return;
    // Only set codec preferences before initial negotiation so active cameras never fail renegotiation
    if (transceiver.mid !== null || transceiver.currentDirection !== null) return;
    const senderCaps =
      typeof RTCRtpSender !== 'undefined' && typeof RTCRtpSender.getCapabilities === 'function'
        ? RTCRtpSender.getCapabilities('video')
        : null;
    const receiverCaps =
      typeof RTCRtpReceiver !== 'undefined' && typeof RTCRtpReceiver.getCapabilities === 'function'
        ? RTCRtpReceiver.getCapabilities('video')
        : null;
    const caps = senderCaps || receiverCaps;
    if (!caps?.codecs?.length) return;

    // Prefer H.264 first for hardware-accelerated encoding/decoding (zero app lag), then VP8, VP9, AV1
    const scoreCodec = (mime: string) => {
      const m = mime.toLowerCase();
      if (m === 'video/h264') return 0;
      if (m === 'video/vp8') return 1;
      if (m === 'video/vp9') return 2;
      if (m === 'video/av1') return 3;
      if (m === 'video/rtx') return 4;
      if (m === 'video/red' || m === 'video/ulpfec') return 5;
      return 6;
    };

    const sorted = [...caps.codecs].sort((a, b) => scoreCodec(a.mimeType) - scoreCodec(b.mimeType));
    transceiver.setCodecPreferences(sorted);
  } catch {}
}

function applyLowLatencyReceiverParams(receiver: RTCRtpReceiver | undefined) {
  if (!receiver) return;
  try {
    // 40ms jitter buffer eliminates crackle/stutter on real WiFi while keeping speech instant
    if ('playoutDelayHint' in receiver) {
      (receiver as any).playoutDelayHint = 0.04;
    }
    if ('jitterBufferTarget' in receiver) {
      (receiver as any).jitterBufferTarget = 40;
    }
  } catch {}
}

function getTransceiverMidForSender(pc: RTCPeerConnection, sender: RTCRtpSender | null): string | null {
  if (!sender) return null;
  const transceiver = pc.getTransceivers().find((t) => t.sender === sender);
  return transceiver?.mid ?? null;
}

function hasUnnegotiatedLocalTracks(bundle: PeerConnectionBundle): boolean {
  const pc = bundle.pc;
  if (pc.connectionState === 'closed' || pc.signalingState !== 'stable') {
    return false;
  }
  const transceivers = pc.getTransceivers();
  const senders = [bundle.audioSender, bundle.screenAudioSender, bundle.camSender, bundle.screenSender];
  for (const sender of senders) {
    if (sender && sender.track && sender.track.readyState === 'live') {
      const t = transceivers.find((tr) => tr.sender === sender);
      if (!t || (t as any).stopped || t.currentDirection === 'stopped') {
        return true;
      }
      if (t.mid === null) {
        return true;
      }
      // Only treat as unnegotiated when a negotiated direction explicitly excludes sending
      if (t.currentDirection !== null && t.currentDirection !== 'sendrecv' && t.currentDirection !== 'sendonly') {
        return true;
      }
    }
  }
  return false;
}

export function useWebRTC({
  currentUserId,
  activeChannel,
  localAudioStream,
  cameraStream,
  screenStream,
  isMuted = false,
  peers,
  sendRtcSignal,
  setRtcSignalHandler,
  setMediaHandlers,
}: UseWebRTCProps) {
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [remoteScreenAudioStreams, setRemoteScreenAudioStreams] = useState<Record<string, MediaStream>>({});
  const [remoteCameraStreams, setRemoteCameraStreams] = useState<Record<string, MediaStream>>({});
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<Record<string, MediaStream>>({});
  const [remoteSpeaking, setRemoteSpeaking] = useState<Record<string, boolean>>({});
  const [connectedPeerIds, setConnectedPeerIds] = useState<string[]>([]);

  const peerBundles = useRef<Map<string, PeerConnectionBundle>>(new Map());
  const peerTrackMetas = useRef<Map<string, PeerTrackMeta>>(new Map());
  const prevPeerMediaFlags = useRef<Map<string, { has_video: boolean; is_screen_sharing: boolean }>>(new Map());

  const remoteAudioTracks = useRef<Map<string, Map<string, RemoteTrackEntry>>>(new Map());
  const remoteVideoTracks = useRef<Map<string, Map<string, RemoteTrackEntry>>>(new Map());

  const pendingCandidates = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const isNegotiatingRef = useRef<Map<string, boolean>>(new Map());
  const pendingRenegotiatePeersRef = useRef<Set<string>>(new Set());
  const renegotiateRetryTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const peerRemoveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lastSentMetaRef = useRef<Map<string, string>>(new Map());
  const fallbackTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const earlySignalsRef = useRef<{ fromUserId: string; signal: any; receivedAt: number }[]>([]);
  const signalQueuesRef = useRef<Map<string, Promise<void>>>(new Map());
  const iceFailureCountRef = useRef<Map<string, number>>(new Map());
  const forcedRelayPeersRef = useRef<Set<string>>(new Set());
  const lastOfferSentAtRef = useRef<Map<string, number>>(new Map());
  const dynamicIceServersRef = useRef<RTCIceServer[]>(cachedDynamicIceServers || DEFAULT_ICE_SERVERS);
  const hasTurnServersRef = useRef<boolean>(cachedHasTurn);
  const wsRelayTargetPeersRef = useRef<Set<string>>(new Set());
  const wsRelayPlaybackCtxRef = useRef<AudioContext | null>(null);
  const wsRelayPeersRef = useRef<Map<string, { dest: MediaStreamAudioDestinationNode; nextPlayTime: number; lastPacketAt: number }>>(new Map());
  const wsRelayEncoderRef = useRef<{
    stream: MediaStream;
    ctx: AudioContext;
    source: MediaStreamAudioSourceNode;
    processor: ScriptProcessorNode;
    gain: GainNode;
  } | null>(null);
  const renegotiateRef = useRef<(peerId: string) => void>(() => {});
  const processSignalRef = useRef<(fromUserId: string, signal: any) => Promise<void>>(async () => {});

  const syncConnectedPeerIds = useCallback(() => {
    const next: string[] = [];
    peerBundles.current.forEach((bundle, id) => {
      if (isPeerRtcConnected(bundle)) {
        next.push(id);
      }
    });
    next.sort();
    setConnectedPeerIds((prev) => {
      if (prev.length === next.length && prev.every((id, idx) => id === next[idx])) {
        return prev;
      }
      return next;
    });
  }, []);

  const peersRef = useRef(peers);
  peersRef.current = peers;

  const currentUserIdRef = useRef(currentUserId);
  currentUserIdRef.current = currentUserId;

  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;

  const localAudioRef = useRef(localAudioStream);
  localAudioRef.current = localAudioStream;

  const cameraStreamRef = useRef(cameraStream);
  cameraStreamRef.current = cameraStream;

  const screenStreamRef = useRef(screenStream);
  screenStreamRef.current = screenStream;

  const isMediaActive = activeChannel === 'voice-general' || activeChannel === 'video-general';
  const isMediaActiveRef = useRef(isMediaActive);
  isMediaActiveRef.current = isMediaActive;

  const buildLocalMetaFields = useCallback((bundle?: PeerConnectionBundle | null) => {
    const micTrack = localAudioRef.current?.getAudioTracks()[0] || null;
    const screenAudioTrack = screenStreamRef.current?.getAudioTracks()[0] || null;
    const camTrack = cameraStreamRef.current?.getVideoTracks()[0] || null;
    const screenTrack = screenStreamRef.current?.getVideoTracks()[0] || null;

    const pc = bundle?.pc;
    return {
      micAudioTrackId: micTrack?.id || null,
      screenAudioTrackId: screenAudioTrack?.id || null,
      camTrackId: camTrack?.id || null,
      screenTrackId: screenTrack?.id || null,
      micMid: pc && bundle ? getTransceiverMidForSender(pc, bundle.audioSender) : null,
      screenAudioMid: pc && bundle ? getTransceiverMidForSender(pc, bundle.screenAudioSender) : null,
      camMid: pc && bundle ? getTransceiverMidForSender(pc, bundle.camSender) : null,
      screenMid: pc && bundle ? getTransceiverMidForSender(pc, bundle.screenSender) : null,
      hasCamera: Boolean(camTrack && camTrack.enabled && camTrack.readyState === 'live'),
      isScreenSharing: Boolean(screenTrack && screenTrack.enabled && screenTrack.readyState === 'live'),
      hasScreenAudio: Boolean(screenAudioTrack && screenAudioTrack.enabled && screenAudioTrack.readyState === 'live'),
      isMuted: isMutedRef.current,
    };
  }, []);

  const clearPeerState = useCallback((peerId: string) => {
    const timer = fallbackTimersRef.current.get(peerId);
    if (timer) {
      clearTimeout(timer);
      fallbackTimersRef.current.delete(peerId);
    }
    const retryTimer = renegotiateRetryTimersRef.current.get(peerId);
    if (retryTimer) {
      clearTimeout(retryTimer);
      renegotiateRetryTimersRef.current.delete(peerId);
    }
    const removeTimer = peerRemoveTimersRef.current.get(peerId);
    if (removeTimer) {
      clearTimeout(removeTimer);
      peerRemoveTimersRef.current.delete(peerId);
    }
    const bundle = peerBundles.current.get(peerId);
    if (bundle) {
      detachPcHandlers(bundle.pc);
      try { bundle.pc.close(); } catch {}
      peerBundles.current.delete(peerId);
    }
    lastSentMetaRef.current.delete(peerId);
    pendingRenegotiatePeersRef.current.delete(peerId);
    peerTrackMetas.current.delete(peerId);
    prevPeerMediaFlags.current.delete(peerId);
    remoteAudioTracks.current.delete(peerId);
    remoteVideoTracks.current.delete(peerId);
    pendingCandidates.current.delete(peerId);
    makingOfferRef.current.delete(peerId);
    isNegotiatingRef.current.delete(peerId);
    signalQueuesRef.current.delete(peerId);
    iceFailureCountRef.current.delete(peerId);
    forcedRelayPeersRef.current.delete(peerId);
    lastOfferSentAtRef.current.delete(peerId);
    wsRelayTargetPeersRef.current.delete(peerId);
    const relayEntry = wsRelayPeersRef.current.get(peerId);
    if (relayEntry) {
      try { relayEntry.dest.disconnect(); } catch {}
      wsRelayPeersRef.current.delete(peerId);
    }
    syncConnectedPeerIds();

    setRemoteStreams((prev) => {
      if (!prev[peerId]) return prev;
      const copy = { ...prev };
      delete copy[peerId];
      return copy;
    });
    setRemoteScreenAudioStreams((prev) => {
      if (!prev[peerId]) return prev;
      const copy = { ...prev };
      delete copy[peerId];
      return copy;
    });
    setRemoteCameraStreams((prev) => {
      if (!prev[peerId]) return prev;
      const copy = { ...prev };
      delete copy[peerId];
      return copy;
    });
    setRemoteScreenStreams((prev) => {
      if (!prev[peerId]) return prev;
      const copy = { ...prev };
      delete copy[peerId];
      return copy;
    });
    setRemoteSpeaking((prev) => {
      if (!prev[peerId]) return prev;
      const copy = { ...prev };
      delete copy[peerId];
      return copy;
    });
  }, [syncConnectedPeerIds]);

  // Route audio tracks for a given peer (distinguishing mic vs screen share audio, with WSS relay fallback)
  const routeAudioTracksForPeer = useCallback((peerId: string) => {
    const peerAudioMap = remoteAudioTracks.current.get(peerId);
    const meta = peerTrackMetas.current.get(peerId);
    const peerDb = peersRef.current.find((p) => p.id === peerId);
    const bundle = peerBundles.current.get(peerId);
    const rtcConnected = isPeerRtcConnected(bundle);
    const relayEntry = wsRelayPeersRef.current.get(peerId);
    const hasFreshRelay = Boolean(relayEntry && Date.now() - relayEntry.lastPacketAt < 8000);

    const isPeerMuted = meta?.isMuted ?? peerDb?.is_muted ?? false;

    if (!peerAudioMap || peerAudioMap.size === 0) {
      setRemoteStreams((prev) => {
        if (!isPeerMuted && !rtcConnected && hasFreshRelay && relayEntry) {
          if (prev[peerId] === relayEntry.dest.stream) return prev;
          return { ...prev, [peerId]: relayEntry.dest.stream };
        }
        if (!prev[peerId]) return prev;
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      });
      setRemoteScreenAudioStreams((prev) => {
        if (!prev[peerId]) return prev;
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      });
      return;
    }

    let foundMicStream: MediaStream | null = null;
    let foundScreenAudioStream: MediaStream | null = null;
    const unmatched: RemoteTrackEntry[] = [];

    peerAudioMap.forEach((entry) => {
      const { track, stream, mid } = entry;
      if (track.readyState === 'ended' || !track.enabled) return;

      const isExplicitScreenAudio =
        (meta?.screenAudioMid && mid === meta.screenAudioMid) ||
        (meta?.screenAudioTrackId && track.id === meta.screenAudioTrackId);
      const isExplicitMic =
        (meta?.micMid && mid === meta.micMid) ||
        (meta?.micAudioTrackId && track.id === meta.micAudioTrackId);

      if (isExplicitScreenAudio) {
        foundScreenAudioStream = stream;
        return;
      }
      if (isExplicitMic) {
        foundMicStream = stream;
        return;
      }

      const label = track.label.toLowerCase();
      const isScreenLabel = label.includes('screen') || label.includes('display') || label.includes('window') || label.includes('system');
      if (isScreenLabel) {
        foundScreenAudioStream = stream;
        return;
      }

      unmatched.push(entry);
    });

    // Prefer unmuted tracks first when resolving fallback unmatched tracks
    unmatched.sort((a, b) => Number(a.track.muted) - Number(b.track.muted));
    unmatched.forEach(({ stream }) => {
      if (!foundMicStream) {
        foundMicStream = stream;
      } else if (!foundScreenAudioStream) {
        foundScreenAudioStream = stream;
      }
    });

    const chosenMicStream: MediaStream | null =
      rtcConnected && foundMicStream
        ? foundMicStream
        : hasFreshRelay && relayEntry
          ? relayEntry.dest.stream
          : foundMicStream;

    setRemoteStreams((prev) => {
      if (chosenMicStream && !isPeerMuted) {
        if (prev[peerId] === chosenMicStream) return prev;
        return { ...prev, [peerId]: chosenMicStream };
      }
      if (prev[peerId]) {
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      }
      return prev;
    });

    setRemoteScreenAudioStreams((prev) => {
      if (foundScreenAudioStream) {
        if (prev[peerId] === foundScreenAudioStream) return prev;
        return { ...prev, [peerId]: foundScreenAudioStream };
      }
      if (prev[peerId]) {
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      }
      return prev;
    });
  }, []);

  // Route video tracks for a given peer based on authoritative metadata & DB transitions
  const routeVideoTracksForPeer = useCallback((peerId: string) => {
    const peerMap = remoteVideoTracks.current.get(peerId);
    const meta = peerTrackMetas.current.get(peerId);
    const peerDb = peersRef.current.find((p) => p.id === peerId);

    if (!peerMap || peerMap.size === 0) {
      setRemoteCameraStreams((prev) => {
        if (!prev[peerId]) return prev;
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      });
      setRemoteScreenStreams((prev) => {
        if (!prev[peerId]) return prev;
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      });
      return;
    }

    let foundCamStream: MediaStream | null = null;
    let foundScreenStream: MediaStream | null = null;
    const liveTracks: { track: MediaStreamTrack; stream: MediaStream; mid: string | null }[] = [];

    const cameraExplicitlyOff = peerDb?.has_video === false || meta?.hasCamera === false;
    const screenExplicitlyOff = peerDb?.is_screen_sharing === false || meta?.isScreenSharing === false;

    peerMap.forEach((entry) => {
      const { track, stream, mid } = entry;
      // Skip ended, disabled, or muted tracks so browsers never freeze on the last frame
      if (track.readyState === 'ended' || !track.enabled || track.muted) return;
      const isolatedStream = stream.getVideoTracks().length > 1 ? new MediaStream([track]) : stream;

      const label = (track.label || '').toLowerCase();
      const isExplicitScreen =
        (meta?.screenMid && mid === meta.screenMid) ||
        (meta?.screenTrackId && track.id === meta.screenTrackId) ||
        label.includes('screen') ||
        label.includes('window') ||
        label.includes('display');

      const isExplicitCam =
        (meta?.camMid && mid === meta.camMid) ||
        (meta?.camTrackId && track.id === meta.camTrackId);

      if (isExplicitScreen) {
        if (!screenExplicitlyOff) foundScreenStream = isolatedStream;
      } else if (isExplicitCam) {
        if (!cameraExplicitlyOff) foundCamStream = isolatedStream;
      } else {
        liveTracks.push({ track, stream: isolatedStream, mid });
      }
    });

    liveTracks.forEach(({ stream, track }) => {
      const label = (track.label || '').toLowerCase();
      const seemsScreen = label.includes('screen') || label.includes('display') || Boolean(peerDb?.is_screen_sharing);
      if (seemsScreen && !screenExplicitlyOff && !foundScreenStream) {
        foundScreenStream = stream;
      } else if (!cameraExplicitlyOff && !foundCamStream) {
        foundCamStream = stream;
      } else if (!screenExplicitlyOff && !foundScreenStream) {
        foundScreenStream = stream;
      }
    });

    setRemoteCameraStreams((prev) => {
      if (foundCamStream && !cameraExplicitlyOff) {
        if (prev[peerId] === foundCamStream) return prev;
        return { ...prev, [peerId]: foundCamStream };
      }
      if (prev[peerId]) {
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      }
      return prev;
    });

    setRemoteScreenStreams((prev) => {
      if (foundScreenStream) {
        if (prev[peerId] === foundScreenStream) return prev;
        return { ...prev, [peerId]: foundScreenStream };
      }
      if (prev[peerId]) {
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      }
      return prev;
    });
  }, []);

  // Synchronize remote stream states and DB transitions whenever peers list updates
  useEffect(() => {
    if (!isMediaActive) return;
    const speakingMap: Record<string, boolean> = {};

    peers.forEach((p) => {
      if (p.is_speaking) speakingMap[p.id] = true;

      const prevFlags = prevPeerMediaFlags.current.get(p.id);
      const nextHasVideo = Boolean(p.has_video);
      const nextIsScreen = Boolean(p.is_screen_sharing);

      // Keep cached real-time metadata synced with DB media transitions in both directions
      const existingMeta = peerTrackMetas.current.get(p.id);
      if (existingMeta) {
        if (prevFlags?.has_video && !nextHasVideo) {
          existingMeta.hasCamera = false;
          existingMeta.camTrackId = null;
          setRemoteCameraStreams((prev) => {
            if (!prev[p.id]) return prev;
            const copy = { ...prev };
            delete copy[p.id];
            return copy;
          });
        } else if (!prevFlags?.has_video && nextHasVideo) {
          existingMeta.hasCamera = true;
        }
        if (prevFlags?.is_screen_sharing && !nextIsScreen) {
          existingMeta.isScreenSharing = false;
          existingMeta.screenTrackId = null;
          existingMeta.hasScreenAudio = false;
          setRemoteScreenStreams((prev) => {
            if (!prev[p.id]) return prev;
            const copy = { ...prev };
            delete copy[p.id];
            return copy;
          });
        } else if (!prevFlags?.is_screen_sharing && nextIsScreen) {
          existingMeta.isScreenSharing = true;
        }
      } else if (!nextHasVideo) {
        setRemoteCameraStreams((prev) => {
          if (!prev[p.id]) return prev;
          const copy = { ...prev };
          delete copy[p.id];
          return copy;
        });
      }
      prevPeerMediaFlags.current.set(p.id, {
        has_video: nextHasVideo,
        is_screen_sharing: nextIsScreen,
      });

      routeAudioTracksForPeer(p.id);
      routeVideoTracksForPeer(p.id);
    });

    setRemoteSpeaking((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(speakingMap);
      if (prevKeys.length === nextKeys.length && nextKeys.every((k) => Boolean(prev[k]) === Boolean(speakingMap[k]))) {
        return prev;
      }
      return speakingMap;
    });
  }, [peers, isMediaActive, routeAudioTracksForPeer, routeVideoTracksForPeer]);

  // Stop shared WSS audio relay encoder helper
  const stopWsRelayEncoder = useCallback(() => {
    const enc = wsRelayEncoderRef.current;
    if (!enc) return;
    wsRelayEncoderRef.current = null;
    try {
      enc.processor.onaudioprocess = null;
      enc.source.disconnect();
      enc.processor.disconnect();
      enc.gain.disconnect();
      if (enc.ctx.state !== 'closed') {
        enc.ctx.close().catch(() => {});
      }
    } catch {}
  }, []);

  // Ensure shared WSS audio relay encoder is running whenever at least 1 peer needs relay fallback
  const syncWsRelayEncoder = useCallback(() => {
    const stream = localAudioRef.current;
    const needsRelay = isMediaActiveRef.current && wsRelayTargetPeersRef.current.size > 0 && Boolean(stream && stream.getAudioTracks().length > 0);
    if (!needsRelay) {
      stopWsRelayEncoder();
      return;
    }
    if (wsRelayEncoderRef.current && wsRelayEncoderRef.current.stream === stream) {
      if (wsRelayEncoderRef.current.ctx.state === 'suspended') {
        wsRelayEncoderRef.current.ctx.resume().catch(() => {});
      }
      return;
    }
    stopWsRelayEncoder();
    if (!stream) return;

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx: AudioContext = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(2048, 1, 1);
      const gain = ctx.createGain();
      gain.gain.value = 0; // Never monitor local mic back to speakers

      let outBuf: number[] = [];
      let readPos = 0;
      const ratio = ctx.sampleRate / WS_RELAY_SAMPLE_RATE;

      processor.onaudioprocess = (ev) => {
        if (!isMediaActiveRef.current || isMutedRef.current || wsRelayTargetPeersRef.current.size === 0) {
          outBuf = [];
          return;
        }
        const input = ev.inputBuffer.getChannelData(0);
        while (readPos < input.length) {
          const idx = Math.floor(readPos);
          const frac = readPos - idx;
          const s0 = input[idx] || 0;
          const s1 = input[Math.min(idx + 1, input.length - 1)] || s0;
          outBuf.push(linearToMuLaw(s0 + (s1 - s0) * frac));
          readPos += ratio;
        }
        readPos -= input.length;

        while (outBuf.length >= WS_RELAY_CHUNK_SAMPLES) {
          const slice = outBuf.splice(0, WS_RELAY_CHUNK_SAMPLES);
          const payload = {
            type: 'ws-audio',
            sr: WS_RELAY_SAMPLE_RATE,
            pcm: uint8ToBase64(new Uint8Array(slice)),
          };
          wsRelayTargetPeersRef.current.forEach((peerId) => {
            sendRtcSignal(peerId, payload);
          });
        }
      };

      source.connect(processor);
      processor.connect(gain);
      gain.connect(ctx.destination);
      wsRelayEncoderRef.current = { stream, ctx, source, processor, gain };
    } catch {}
  }, [sendRtcSignal, stopWsRelayEncoder]);

  // Decode & schedule incoming WSS relay audio frame into a peer's MediaStream
  const handleIncomingWsAudio = useCallback((fromUserId: string, signal: any) => {
    if (!isMediaActiveRef.current || !signal?.pcm || typeof signal.pcm !== 'string') return;
    const bundle = peerBundles.current.get(fromUserId);
    if (isPeerRtcConnected(bundle)) return;

    try {
      let ctx = wsRelayPlaybackCtxRef.current;
      if (!ctx || ctx.state === 'closed') {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        ctx = new AudioCtx();
        wsRelayPlaybackCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      let entry = wsRelayPeersRef.current.get(fromUserId);
      const nowMs = Date.now();
      let shouldReroute = false;
      if (!entry) {
        const dest = ctx.createMediaStreamDestination();
        entry = { dest, nextPlayTime: ctx.currentTime + 0.08, lastPacketAt: nowMs };
        wsRelayPeersRef.current.set(fromUserId, entry);
        shouldReroute = true;
      } else {
        if (nowMs - entry.lastPacketAt > 2000) {
          shouldReroute = true;
        }
        entry.lastPacketAt = nowMs;
      }

      const bytes = base64ToUint8(signal.pcm);
      const sr = Math.max(8000, Math.min(48000, Number(signal.sr) || WS_RELAY_SAMPLE_RATE));
      const buffer = ctx.createBuffer(1, bytes.length, sr);
      const ch = buffer.getChannelData(0);
      for (let i = 0; i < bytes.length; i++) {
        ch[i] = muLawToLinear(bytes[i]);
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(entry.dest);

      const now = ctx.currentTime;
      if (entry.nextPlayTime < now + 0.01 || entry.nextPlayTime - now > 0.35) {
        entry.nextPlayTime = now + 0.08;
      }
      source.start(entry.nextPlayTime);
      entry.nextPlayTime += buffer.duration;

      // Also mark peer as needing our WS relay return audio if their direct WebRTC isn't up
      if (!wsRelayTargetPeersRef.current.has(fromUserId)) {
        wsRelayTargetPeersRef.current.add(fromUserId);
        syncWsRelayEncoder();
      }

      if (shouldReroute) {
        routeAudioTracksForPeer(fromUserId);
      }
    } catch {}
  }, [routeAudioTracksForPeer, syncWsRelayEncoder]);

  // Resume shared relay AudioContext on first user interaction so autoplay never blocks fallback voice
  useEffect(() => {
    const resume = () => {
      if (wsRelayPlaybackCtxRef.current && wsRelayPlaybackCtxRef.current.state === 'suspended') {
        wsRelayPlaybackCtxRef.current.resume().catch(() => {});
      }
      if (wsRelayEncoderRef.current && wsRelayEncoderRef.current.ctx.state === 'suspended') {
        wsRelayEncoderRef.current.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('click', resume, { passive: true });
    window.addEventListener('touchstart', resume, { passive: true });
    window.addEventListener('keydown', resume, { passive: true });
    return () => {
      window.removeEventListener('click', resume);
      window.removeEventListener('touchstart', resume);
      window.removeEventListener('keydown', resume);
    };
  }, []);

  // Clean up all connections when leaving media channels
  useEffect(() => {
    if (!isMediaActive) {
      fallbackTimersRef.current.forEach((t) => clearTimeout(t));
      fallbackTimersRef.current.clear();
      renegotiateRetryTimersRef.current.forEach((t) => clearTimeout(t));
      renegotiateRetryTimersRef.current.clear();
      peerRemoveTimersRef.current.forEach((t) => clearTimeout(t));
      peerRemoveTimersRef.current.clear();
      peerBundles.current.forEach((bundle) => {
        detachPcHandlers(bundle.pc);
        try { bundle.pc.close(); } catch {}
      });
      peerBundles.current.clear();
      lastSentMetaRef.current.clear();
      pendingRenegotiatePeersRef.current.clear();
      peerTrackMetas.current.clear();
      prevPeerMediaFlags.current.clear();
      remoteAudioTracks.current.clear();
      remoteVideoTracks.current.clear();
      pendingCandidates.current.clear();
      makingOfferRef.current.clear();
      isNegotiatingRef.current.clear();
      signalQueuesRef.current.clear();
      iceFailureCountRef.current.clear();
      forcedRelayPeersRef.current.clear();
      lastOfferSentAtRef.current.clear();
      wsRelayTargetPeersRef.current.clear();
      stopWsRelayEncoder();
      wsRelayPeersRef.current.forEach((entry) => {
        try { entry.dest.disconnect(); } catch {}
      });
      wsRelayPeersRef.current.clear();
      if (wsRelayPlaybackCtxRef.current && wsRelayPlaybackCtxRef.current.state !== 'closed') {
        wsRelayPlaybackCtxRef.current.close().catch(() => {});
        wsRelayPlaybackCtxRef.current = null;
      }
      setConnectedPeerIds([]);
      setRemoteStreams({});
      setRemoteScreenAudioStreams({});
      setRemoteCameraStreams({});
      setRemoteScreenStreams({});
      setRemoteSpeaking({});
    }
  }, [isMediaActive, stopWsRelayEncoder]);

  // Pre-fetch dynamic TURN/STUN config immediately on mount and refresh when entering voice
  useEffect(() => {
    let cancelled = false;
    fetchDynamicIceServers().then(({ iceServers, hasTurn }) => {
      if (cancelled || !iceServers?.length) return;
      dynamicIceServersRef.current = iceServers;
      hasTurnServersRef.current = hasTurn;
      peerBundles.current.forEach((bundle) => {
        if (
          bundle.pc.connectionState !== 'closed' &&
          bundle.pc.connectionState !== 'connected'
        ) {
          try {
            bundle.pc.setConfiguration({
              ...DEFAULT_RTC_CONFIG,
              iceServers,
              iceCandidatePoolSize: hasTurn ? 4 : 2,
              iceTransportPolicy: hasTurn ? bundle.iceTransportPolicy : 'all',
            });
          } catch {}
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isMediaActive]);

  // Helper to attach/sync current local tracks onto a PeerConnectionBundle
  const attachLocalTracksToBundle = useCallback((bundle: PeerConnectionBundle): boolean => {
    const pc = bundle.pc;
    let needsRenegotiation = false;

    const micTrack = localAudioRef.current?.getAudioTracks()[0] || null;
    const screenAudioTrack = screenStreamRef.current?.getAudioTracks()[0] || null;
    const camTrack = cameraStreamRef.current?.getVideoTracks()[0] || null;
    const screenTrack = screenStreamRef.current?.getVideoTracks()[0] || null;

    const ensureSenderSendable = (sender: RTCRtpSender | null) => {
      if (!sender || pc.connectionState === 'closed') return;
      const transceiver = pc.getTransceivers().find((t) => t.sender === sender);
      if (!transceiver || (transceiver as any).stopped || transceiver.currentDirection === 'stopped') {
        needsRenegotiation = true;
        return;
      }
      if (transceiver.direction !== 'sendrecv' && transceiver.direction !== 'sendonly') {
        try {
          transceiver.direction = transceiver.direction === 'recvonly' ? 'sendrecv' : 'sendonly';
          needsRenegotiation = true;
        } catch {}
      }
      if (
        pc.signalingState === 'stable' &&
        transceiver.currentDirection !== null &&
        transceiver.currentDirection !== 'sendrecv' &&
        transceiver.currentDirection !== 'sendonly'
      ) {
        needsRenegotiation = true;
      }
    };

    // 1. Microphone audio track
    if (micTrack && localAudioRef.current) {
      if (bundle.audioSender) {
        if (bundle.audioSender.track !== micTrack) {
          bundle.audioSender.replaceTrack(micTrack).catch(() => {});
          ensureSenderSendable(bundle.audioSender);
          configureAudioSenderParams(bundle.audioSender, false);
        }
      } else {
        try {
          bundle.audioSender = pc.addTrack(micTrack, localAudioRef.current);
          configureAudioSenderParams(bundle.audioSender, false);
          needsRenegotiation = true;
        } catch {}
      }
    } else if (bundle.audioSender && bundle.audioSender.track !== null) {
      bundle.audioSender.replaceTrack(null).catch(() => {});
    }

    // 2. Screen share audio track
    if (screenAudioTrack && screenStreamRef.current) {
      if (bundle.screenAudioSender) {
        if (bundle.screenAudioSender.track !== screenAudioTrack) {
          bundle.screenAudioSender.replaceTrack(screenAudioTrack).catch(() => {});
          ensureSenderSendable(bundle.screenAudioSender);
          configureAudioSenderParams(bundle.screenAudioSender, true);
        }
      } else {
        try {
          bundle.screenAudioSender = pc.addTrack(screenAudioTrack, screenStreamRef.current);
          configureAudioSenderParams(bundle.screenAudioSender, true);
          needsRenegotiation = true;
        } catch {}
      }
    } else if (bundle.screenAudioSender && bundle.screenAudioSender.track !== null) {
      bundle.screenAudioSender.replaceTrack(null).catch(() => {});
    }

    // 3. Camera video track
    if (camTrack && cameraStreamRef.current) {
      try {
        if ('contentHint' in camTrack && !camTrack.contentHint) camTrack.contentHint = 'motion';
      } catch {}
      if (bundle.camSender) {
        if (bundle.camSender.track !== camTrack) {
          const sender = bundle.camSender;
          const wasEmpty = sender.track === null;
          ensureSenderSendable(sender);
          sender.replaceTrack(camTrack)
            .then(() => {
              configureCameraSenderParams(sender, bundle.camBitrate);
            })
            .catch(() => {
              // If replaceTrack fails (e.g. stopped/mismatched transceiver), cleanly replace old sender and renegotiate
              try {
                if (pc.connectionState !== 'closed' && cameraStreamRef.current && bundle.camSender === sender) {
                  try { pc.removeTrack(sender); } catch {}
                  const newSender = pc.addTrack(camTrack, cameraStreamRef.current);
                  bundle.camSender = newSender;
                  configureCameraSenderParams(newSender, bundle.camBitrate);
                  peerBundles.current.forEach((b, id) => {
                    if (b === bundle) {
                      pendingRenegotiatePeersRef.current.add(id);
                      if (pc.signalingState === 'stable') {
                        renegotiateRef.current(id);
                      }
                    }
                  });
                }
              } catch {}
            });
          if (wasEmpty) {
            needsRenegotiation = true;
          }
        } else {
          ensureSenderSendable(bundle.camSender);
        }
      } else {
        try {
          const sender = pc.addTrack(camTrack, cameraStreamRef.current);
          bundle.camSender = sender;
          configureCameraSenderParams(sender, bundle.camBitrate);
          preferLowLatencyVideoCodecs(pc, sender);
          needsRenegotiation = true;
        } catch {}
      }
    } else if (bundle.camSender && bundle.camSender.track !== null) {
      bundle.camSender.replaceTrack(null).catch(() => {});
    }

    // 4. Screen share video track
    if (screenTrack && screenStreamRef.current) {
      try {
        if ('contentHint' in screenTrack && !screenTrack.contentHint) screenTrack.contentHint = 'motion';
      } catch {}
      if (bundle.screenSender) {
        if (bundle.screenSender.track !== screenTrack) {
          bundle.screenSender.replaceTrack(screenTrack).catch(() => {});
          ensureSenderSendable(bundle.screenSender);
          configureScreenSenderParams(bundle.screenSender, bundle.screenBitrate);
          preferLowLatencyVideoCodecs(pc, bundle.screenSender);
        }
      } else {
        try {
          const sender = pc.addTrack(screenTrack, screenStreamRef.current);
          bundle.screenSender = sender;
          configureScreenSenderParams(sender, bundle.screenBitrate);
          preferLowLatencyVideoCodecs(pc, sender);
          needsRenegotiation = true;
        } catch {}
      }
    } else if (bundle.screenSender && bundle.screenSender.track !== null) {
      bundle.screenSender.replaceTrack(null).catch(() => {});
    }

    if (hasUnnegotiatedLocalTracks(bundle)) {
      needsRenegotiation = true;
    }

    return needsRenegotiation;
  }, []);

  // Create or get RTCPeerConnection Bundle
  const getOrCreatePeerBundle = useCallback((peerId: string, createBaselineTransceivers = true): PeerConnectionBundle => {
    const existing = peerBundles.current.get(peerId);
    if (existing && existing.pc.connectionState !== 'closed' && existing.pc.connectionState !== 'failed') {
      return existing;
    }

    if (existing) {
      detachPcHandlers(existing.pc);
      try { existing.pc.close(); } catch {}
    }

    lastSentMetaRef.current.delete(peerId);
    pendingCandidates.current.delete(peerId);

    const transportPolicy: RTCIceTransportPolicy =
      hasTurnServersRef.current && forcedRelayPeersRef.current.has(peerId) ? 'relay' : 'all';
    const pc = new RTCPeerConnection({
      ...DEFAULT_RTC_CONFIG,
      iceServers: dynamicIceServersRef.current,
      iceCandidatePoolSize: hasTurnServersRef.current ? 4 : 2,
      iceTransportPolicy: transportPolicy,
    });
    const newBundle: PeerConnectionBundle = {
      pc,
      createdAt: Date.now(),
      iceTransportPolicy: transportPolicy,
      audioSender: null,
      screenAudioSender: null,
      camSender: null,
      screenSender: null,
      camBitrate: 6_000_000,
      screenBitrate: 10_000_000,
    };
    peerBundles.current.set(peerId, newBundle);

    // 1. Attach local microphone track
    const micTrack = localAudioRef.current?.getAudioTracks()[0];
    if (micTrack && localAudioRef.current) {
      try {
        newBundle.audioSender = pc.addTrack(micTrack, localAudioRef.current);
        configureAudioSenderParams(newBundle.audioSender, false);
      } catch {}
    }

    // 2. Attach screen audio track if available
    const screenAudioTrack = screenStreamRef.current?.getAudioTracks()[0];
    if (screenAudioTrack && screenStreamRef.current) {
      try {
        newBundle.screenAudioSender = pc.addTrack(screenAudioTrack, screenStreamRef.current);
        configureAudioSenderParams(newBundle.screenAudioSender, true);
      } catch {}
    }

    // 3. Attach local camera video track
    const camTrack = cameraStreamRef.current?.getVideoTracks()[0];
    if (camTrack && cameraStreamRef.current) {
      try {
        if ('contentHint' in camTrack && !camTrack.contentHint) camTrack.contentHint = 'motion';
        const sender = pc.addTrack(camTrack, cameraStreamRef.current);
        newBundle.camSender = sender;
        configureCameraSenderParams(sender, newBundle.camBitrate);
        preferLowLatencyVideoCodecs(pc, sender);
      } catch {}
    }

    // 4. Attach local screen video track
    const screenTrack = screenStreamRef.current?.getVideoTracks()[0];
    if (screenTrack && screenStreamRef.current) {
      try {
        if ('contentHint' in screenTrack && !screenTrack.contentHint) screenTrack.contentHint = 'motion';
        const sender = pc.addTrack(screenTrack, screenStreamRef.current);
        newBundle.screenSender = sender;
        configureScreenSenderParams(sender, newBundle.screenBitrate);
        preferLowLatencyVideoCodecs(pc, sender);
      } catch {}
    }

    // Keep baseline receive transceivers when initiating an offer (skip when answering so remote m= sections reuse cleanly)
    if (createBaselineTransceivers) {
      let audioTransceiver = pc
        .getTransceivers()
        .find((t) => t.receiver.track.kind === 'audio' && t.sender !== newBundle.screenAudioSender);
      if (!audioTransceiver) {
        try { audioTransceiver = pc.addTransceiver('audio', { direction: 'sendrecv' }); } catch {}
      }
      if (!newBundle.audioSender && audioTransceiver && !audioTransceiver.sender.track) {
        newBundle.audioSender = audioTransceiver.sender;
      }

      let videoTransceiver = pc
        .getTransceivers()
        .find((t) => t.receiver.track.kind === 'video' && t.sender !== newBundle.screenSender);
      if (!videoTransceiver) {
        try { videoTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' }); } catch {}
      }
      if (!newBundle.camSender && videoTransceiver && !videoTransceiver.sender.track) {
        newBundle.camSender = videoTransceiver.sender;
        preferLowLatencyVideoCodecs(pc, videoTransceiver.sender);
      }
    }

    pc.onicecandidate = (event) => {
      if (peerBundles.current.get(peerId) !== newBundle) return;
      if (event.candidate) {
        sendRtcSignal(peerId, { type: 'candidate', candidate: event.candidate });
      } else {
        sendRtcSignal(peerId, { type: 'candidate', candidate: null });
      }
    };

    let recoveryTimer: ReturnType<typeof setTimeout> | null = null;
    let checkingWatchdogTimer: ReturnType<typeof setTimeout> | null = null;

    const escalateOrRestartIce = () => {
      if (peerBundles.current.get(peerId) !== newBundle) return;
      if (isPeerRtcConnected(newBundle)) return;

      const nextFailures = (iceFailureCountRef.current.get(peerId) || 0) + 1;
      iceFailureCountRef.current.set(peerId, nextFailures);

      // Engage zero-config WSS audio relay fallback so users stay connected even on strict school/corporate WiFi
      if (!wsRelayTargetPeersRef.current.has(peerId)) {
        wsRelayTargetPeersRef.current.add(peerId);
        syncWsRelayEncoder();
      }

      // Only attempt forced TURN relay if real TURN servers are actually configured, and cycle back to 'all' if relay also fails
      if (hasTurnServersRef.current && nextFailures >= 2 && nextFailures % 2 === 0) {
        const useRelay = newBundle.iceTransportPolicy !== 'relay';
        if (useRelay) {
          forcedRelayPeersRef.current.add(peerId);
        } else {
          forcedRelayPeersRef.current.delete(peerId);
        }
        detachPcHandlers(pc);
        try { pc.close(); } catch {}
        if (peerBundles.current.get(peerId) === newBundle) {
          peerBundles.current.delete(peerId);
        }
        makingOfferRef.current.delete(peerId);
        isNegotiatingRef.current.delete(peerId);
        lastOfferSentAtRef.current.delete(peerId);
        pendingCandidates.current.delete(peerId);
        syncConnectedPeerIds();
        renegotiateRef.current(peerId);
        return;
      }

      try {
        pendingCandidates.current.delete(peerId);
        pc.restartIce();
        lastOfferSentAtRef.current.delete(peerId);
        renegotiateRef.current(peerId);
      } catch (error) {
        console.warn('[useWebRTC] ICE restart failed:', error);
      }
    };

    const scheduleIceRestart = (baseDelay: number) => {
      if (recoveryTimer) return;
      const failures = iceFailureCountRef.current.get(peerId) || 0;
      const delay = Math.min(8000, Math.round(baseDelay * Math.pow(1.6, Math.min(failures, 4))));
      recoveryTimer = setTimeout(() => {
        recoveryTimer = null;
        if (peerBundles.current.get(peerId) !== newBundle) return;
        const connectionNeedsRecovery =
          pc.connectionState === 'failed' ||
          pc.connectionState === 'disconnected' ||
          pc.iceConnectionState === 'failed' ||
          pc.iceConnectionState === 'disconnected';
        if (!connectionNeedsRecovery) return;
        escalateOrRestartIce();
      }, delay);
    };

    const startCheckingWatchdog = () => {
      if (checkingWatchdogTimer) return;
      checkingWatchdogTimer = setTimeout(() => {
        checkingWatchdogTimer = null;
        if (peerBundles.current.get(peerId) !== newBundle) return;
        // Only restart ICE if initial SDP exchange completed
        if (pc.remoteDescription && (pc.iceConnectionState === 'checking' || pc.iceConnectionState === 'new')) {
          escalateOrRestartIce();
        }
      }, 10000);
    };

    const clearRecoveryTimers = () => {
      if (recoveryTimer) clearTimeout(recoveryTimer);
      recoveryTimer = null;
      if (checkingWatchdogTimer) clearTimeout(checkingWatchdogTimer);
      checkingWatchdogTimer = null;
    };

    pc.onconnectionstatechange = () => {
      if (peerBundles.current.get(peerId) !== newBundle) return;
      if (pc.connectionState === 'connected') {
        clearRecoveryTimers();
        iceFailureCountRef.current.set(peerId, 0);
        // WebRTC P2P is live — stop WSS audio relay fallback for this peer and switch back to direct audio
        if (wsRelayTargetPeersRef.current.delete(peerId)) {
          syncWsRelayEncoder();
        }
        syncConnectedPeerIds();
        routeAudioTracksForPeer(peerId);
        // Send authoritative track-meta once connected so peer always has accurate mids/trackIds
        const metaPayload = { type: 'track-meta' as const, ...buildLocalMetaFields(newBundle) };
        lastSentMetaRef.current.set(peerId, JSON.stringify(metaPayload));
        sendRtcSignal(peerId, metaPayload);
      } else if (pc.connectionState === 'failed') {
        syncConnectedPeerIds();
        if (!wsRelayTargetPeersRef.current.has(peerId)) {
          wsRelayTargetPeersRef.current.add(peerId);
          syncWsRelayEncoder();
        }
        routeAudioTracksForPeer(peerId);
        scheduleIceRestart(600);
      } else if (pc.connectionState === 'disconnected') {
        syncConnectedPeerIds();
        scheduleIceRestart(3500);
      } else if (pc.connectionState === 'closed') {
        clearRecoveryTimers();
        syncConnectedPeerIds();
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (peerBundles.current.get(peerId) !== newBundle) return;
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        clearRecoveryTimers();
        iceFailureCountRef.current.set(peerId, 0);
        if (wsRelayTargetPeersRef.current.delete(peerId)) {
          syncWsRelayEncoder();
        }
        syncConnectedPeerIds();
        routeAudioTracksForPeer(peerId);
      } else if (pc.iceConnectionState === 'checking') {
        startCheckingWatchdog();
      } else if (pc.iceConnectionState === 'failed') {
        syncConnectedPeerIds();
        if (!wsRelayTargetPeersRef.current.has(peerId)) {
          wsRelayTargetPeersRef.current.add(peerId);
          syncWsRelayEncoder();
        }
        routeAudioTracksForPeer(peerId);
        scheduleIceRestart(600);
      } else if (pc.iceConnectionState === 'disconnected') {
        syncConnectedPeerIds();
        scheduleIceRestart(3500);
      } else if (pc.iceConnectionState === 'closed') {
        clearRecoveryTimers();
        syncConnectedPeerIds();
      }
    };

    pc.ontrack = (event) => {
      if (peerBundles.current.get(peerId) !== newBundle) return;
      const track = event.track;
      const [stream] = event.streams;
      const streamToUse = stream || new MediaStream([track]);
      const mid = event.transceiver?.mid ?? null;
      applyLowLatencyReceiverParams(event.receiver);

      if (track.kind === 'audio') {
        let peerMap = remoteAudioTracks.current.get(peerId);
        if (!peerMap) {
          peerMap = new Map();
          remoteAudioTracks.current.set(peerId, peerMap);
        }
        peerMap.set(track.id, { track, stream: streamToUse, mid });

        const onAudioChange = () => {
          if (peerBundles.current.get(peerId) !== newBundle) return;
          const entry = remoteAudioTracks.current.get(peerId)?.get(track.id);
          if (entry && event.transceiver?.mid) {
            entry.mid = event.transceiver.mid;
          }
          applyLowLatencyReceiverParams(event.receiver);
          routeAudioTracksForPeer(peerId);
        };

        track.addEventListener('unmute', onAudioChange);
        track.addEventListener('mute', onAudioChange);
        track.addEventListener('ended', () => {
          if (peerBundles.current.get(peerId) !== newBundle) return;
          const map = remoteAudioTracks.current.get(peerId);
          if (map) {
            map.delete(track.id);
          }
          routeAudioTracksForPeer(peerId);
        });

        routeAudioTracksForPeer(peerId);
      } else if (track.kind === 'video') {
        let peerMap = remoteVideoTracks.current.get(peerId);
        if (!peerMap) {
          peerMap = new Map();
          remoteVideoTracks.current.set(peerId, peerMap);
        }
        peerMap.set(track.id, { track, stream: streamToUse, mid });

        const onVideoStateChange = () => {
          if (peerBundles.current.get(peerId) !== newBundle) return;
          const entry = remoteVideoTracks.current.get(peerId)?.get(track.id);
          if (entry && event.transceiver?.mid) {
            entry.mid = event.transceiver.mid;
          }
          applyLowLatencyReceiverParams(event.receiver);
          routeVideoTracksForPeer(peerId);
        };

        track.addEventListener('unmute', onVideoStateChange);
        track.addEventListener('mute', onVideoStateChange);
        track.addEventListener('ended', () => {
          if (peerBundles.current.get(peerId) !== newBundle) return;
          const map = remoteVideoTracks.current.get(peerId);
          if (map) {
            map.delete(track.id);
          }
          routeVideoTracksForPeer(peerId);
        });

        routeVideoTracksForPeer(peerId);
      }
    };

    return newBundle;
  }, [sendRtcSignal, routeAudioTracksForPeer, routeVideoTracksForPeer, buildLocalMetaFields, syncWsRelayEncoder, syncConnectedPeerIds]);

  // Renegotiate with a specific peer cleanly (no tight retry loops)
  const renegotiateWithPeer = useCallback(async (peerId: string) => {
    renegotiateRef.current = renegotiateWithPeer;
    if (!isMediaActiveRef.current) return;

    const existingRetry = renegotiateRetryTimersRef.current.get(peerId);
    if (existingRetry) {
      clearTimeout(existingRetry);
      renegotiateRetryTimersRef.current.delete(peerId);
    }

    const bundle = getOrCreatePeerBundle(peerId, true);
    const pc = bundle.pc;

    if (isNegotiatingRef.current.get(peerId)) {
      pendingRenegotiatePeersRef.current.add(peerId);
      return;
    }
    isNegotiatingRef.current.set(peerId, true);

    try {
      // Ensure latest local tracks are attached before creating the offer
      attachLocalTracksToBundle(bundle);

      if (pc.signalingState !== 'stable') {
        await new Promise<void>((resolve) => {
          const handler = () => {
            if (pc.signalingState === 'stable') {
              pc.removeEventListener('signalingstatechange', handler);
              resolve();
            }
          };
          pc.addEventListener('signalingstatechange', handler);
          setTimeout(() => {
            pc.removeEventListener('signalingstatechange', handler);
            resolve();
          }, 1500);
        });
      }

      if (pc.signalingState !== 'stable' || pc.connectionState === 'closed') {
        pendingRenegotiatePeersRef.current.add(peerId);
        return;
      }

      makingOfferRef.current.set(peerId, true);
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      if (pc.signalingState !== 'stable') return;

      const optimizedSdp = optimizeAudioSdp(offer.sdp || '');
      const finalOffer = { type: offer.type, sdp: optimizedSdp };
      await pc.setLocalDescription(finalOffer);
      lastOfferSentAtRef.current.set(peerId, Date.now());

      const metaFields = buildLocalMetaFields(bundle);
      sendRtcSignal(peerId, {
        type: 'offer',
        offer: finalOffer,
        ...metaFields,
      });
      lastSentMetaRef.current.set(peerId, JSON.stringify({ type: 'track-meta', ...metaFields }));
    } catch (err) {
      console.warn('[useWebRTC] Offer creation error:', err);
    } finally {
      makingOfferRef.current.set(peerId, false);
      isNegotiatingRef.current.set(peerId, false);
      if (
        pendingRenegotiatePeersRef.current.has(peerId) &&
        isMediaActiveRef.current &&
        peerBundles.current.get(peerId) === bundle &&
        pc.connectionState !== 'closed'
      ) {
        if (pc.signalingState === 'stable') {
          pendingRenegotiatePeersRef.current.delete(peerId);
          queueMicrotask(() => {
            if (isMediaActiveRef.current && peerBundles.current.get(peerId) === bundle && pc.signalingState === 'stable') {
              renegotiateRef.current(peerId);
            }
          });
        } else if (!renegotiateRetryTimersRef.current.has(peerId)) {
          // Back off instead of spinning in a tight microtask loop when waiting for a remote answer
          const retryTimer = setTimeout(() => {
            renegotiateRetryTimersRef.current.delete(peerId);
            if (
              isMediaActiveRef.current &&
              peerBundles.current.get(peerId) === bundle &&
              pc.connectionState !== 'closed' &&
              pc.signalingState === 'stable' &&
              pendingRenegotiatePeersRef.current.has(peerId)
            ) {
              pendingRenegotiatePeersRef.current.delete(peerId);
              renegotiateRef.current(peerId);
            }
          }, 1500);
          renegotiateRetryTimersRef.current.set(peerId, retryTimer);
        }
      }
    }
  }, [getOrCreatePeerBundle, attachLocalTracksToBundle, buildLocalMetaFields, sendRtcSignal]);

  useEffect(() => {
    renegotiateRef.current = renegotiateWithPeer;
  }, [renegotiateWithPeer]);

  // Sync local tracks across all active peer connections without resetting unchanged encoders
  const syncLocalTracks = useCallback(() => {
    if (!isMediaActiveRef.current) return;
    const now = Date.now();

    peerBundles.current.forEach((bundle, peerId) => {
      const pc = bundle.pc;
      if (pc.connectionState === 'closed') return;

      let needsRenegotiation = pendingRenegotiatePeersRef.current.has(peerId);
      if (attachLocalTracksToBundle(bundle)) {
        needsRenegotiation = true;
      }

      // Send track metadata immediately when anything changed so receiver stays in sync without waiting for DB
      const metaPayload = {
        type: 'track-meta' as const,
        ...buildLocalMetaFields(bundle),
      };
      const serializedMeta = JSON.stringify(metaPayload);
      if (lastSentMetaRef.current.get(peerId) !== serializedMeta) {
        lastSentMetaRef.current.set(peerId, serializedMeta);
        sendRtcSignal(peerId, metaPayload);
      }

      if (needsRenegotiation) {
        const lastOfferAt = lastOfferSentAtRef.current.get(peerId) || 0;
        if (pc.signalingState === 'stable' && !isNegotiatingRef.current.get(peerId) && now - lastOfferAt > 1200) {
          pendingRenegotiatePeersRef.current.delete(peerId);
          renegotiateWithPeer(peerId);
        } else {
          pendingRenegotiatePeersRef.current.add(peerId);
        }
      }
    });
  }, [attachLocalTracksToBundle, buildLocalMetaFields, renegotiateWithPeer, sendRtcSignal]);

  // Re-sync local tracks and WS relay encoder whenever local streams, mute, or peers list changes
  useEffect(() => {
    if (!isMediaActive) return;
    syncLocalTracks();
    syncWsRelayEncoder();
  }, [isMediaActive, localAudioStream, cameraStream, screenStream, isMuted, peers, syncLocalTracks, syncWsRelayEncoder]);

  // Periodic health check + automatic WSS audio relay fallback + adaptive WiFi bitrate controller
  useEffect(() => {
    if (!isMediaActive) return;
    const interval = setInterval(() => {
      syncLocalTracks();
      const now = Date.now();
      let relayChanged = false;

      // Prune stale relay audio entries that stopped sending packets
      wsRelayPeersRef.current.forEach((entry, pid) => {
        if (now - entry.lastPacketAt > 15000) {
          try { entry.dest.disconnect(); } catch {}
          wsRelayPeersRef.current.delete(pid);
          routeAudioTracksForPeer(pid);
        }
      });

      peerBundles.current.forEach((bundle, peerId) => {
        const pc = bundle.pc;
        const connected = isPeerRtcConnected(bundle);

        // Engage automatic WSS audio relay if peer hasn't completed WebRTC handshake after delay
        if (!connected && now - bundle.createdAt > WS_RELAY_ACTIVATION_DELAY_MS) {
          if (!wsRelayTargetPeersRef.current.has(peerId)) {
            wsRelayTargetPeersRef.current.add(peerId);
            relayChanged = true;
          }
          routeAudioTracksForPeer(peerId);
        } else if (connected && wsRelayTargetPeersRef.current.has(peerId)) {
          wsRelayTargetPeersRef.current.delete(peerId);
          relayChanged = true;
          routeAudioTracksForPeer(peerId);
        }

        const lastOfferAt = lastOfferSentAtRef.current.get(peerId) || 0;
        if (
          pc.remoteDescription === null &&
          pc.signalingState === 'stable' &&
          now - bundle.createdAt > 3500 &&
          now - lastOfferAt > 4000 &&
          !isNegotiatingRef.current.get(peerId)
        ) {
          renegotiateWithPeer(peerId);
        }
      });
      if (relayChanged) {
        syncWsRelayEncoder();
      }
    }, 3000);

    const adaptiveStatsInterval = setInterval(async () => {
      for (const bundle of peerBundles.current.values()) {
        const pc = bundle.pc;
        if (pc.connectionState !== 'connected') continue;
        const hasCam = Boolean(bundle.camSender?.track && bundle.camSender.track.readyState === 'live');
        const hasScreen = Boolean(bundle.screenSender?.track && bundle.screenSender.track.readyState === 'live');
        if (!hasCam && !hasScreen) continue;

        try {
          const stats = await pc.getStats();
          let maxFractionLost = 0;
          let maxRttSec = 0;
          let availableOutgoingBps = 0;

          stats.forEach((report: any) => {
            if (report.type === 'remote-inbound-rtp') {
              if (typeof report.fractionLost === 'number') {
                maxFractionLost = Math.max(maxFractionLost, report.fractionLost);
              }
              if (typeof report.roundTripTime === 'number') {
                maxRttSec = Math.max(maxRttSec, report.roundTripTime);
              }
            } else if (report.type === 'candidate-pair' && report.state === 'succeeded') {
              if (typeof report.currentRoundTripTime === 'number') {
                maxRttSec = Math.max(maxRttSec, report.currentRoundTripTime);
              }
              if (typeof report.availableOutgoingBitrate === 'number' && report.availableOutgoingBitrate > 0) {
                availableOutgoingBps = report.availableOutgoingBitrate;
              }
            }
          });

          const congested = maxFractionLost > 0.04 || maxRttSec > 0.35;
          const healthy = maxFractionLost < 0.01 && maxRttSec < 0.18;

          if (hasCam && bundle.camSender) {
            const prev = bundle.camBitrate;
            let next = prev;
            if (congested) {
              next = Math.max(500_000, Math.round(prev * 0.78));
            } else if (healthy) {
              next = Math.min(8_000_000, Math.round(prev * 1.25));
            }
            if (availableOutgoingBps > 0) {
              const budget = hasScreen ? availableOutgoingBps * 0.35 : availableOutgoingBps * 0.85;
              if (budget < next) next = Math.max(500_000, Math.round(budget));
            }
            if (Math.abs(next - prev) / prev > 0.08) {
              bundle.camBitrate = next;
              configureCameraSenderParams(bundle.camSender, next);
            }
          }

          if (hasScreen && bundle.screenSender) {
            const prev = bundle.screenBitrate;
            let next = prev;
            if (congested) {
              next = Math.max(1_500_000, Math.round(prev * 0.78));
            } else if (healthy) {
              next = Math.min(12_000_000, Math.round(prev * 1.25));
            }
            if (availableOutgoingBps > 0) {
              const budget = hasCam ? availableOutgoingBps * 0.65 : availableOutgoingBps * 0.9;
              if (budget < next) next = Math.max(1_500_000, Math.round(budget));
            }
            if (Math.abs(next - prev) / prev > 0.08) {
              bundle.screenBitrate = next;
              configureScreenSenderParams(bundle.screenSender, next);
            }
          }
        } catch {}
      }
    }, 3000);

    return () => {
      clearInterval(interval);
      clearInterval(adaptiveStatsInterval);
    };
  }, [isMediaActive, syncLocalTracks, renegotiateWithPeer, routeAudioTracksForPeer, syncWsRelayEncoder]);

  // Handle USER_JOINED_MEDIA / USER_LEFT_MEDIA events without tearing down healthy active connections
  useEffect(() => {
    setMediaHandlers(
      (joinedUserId, _channel) => {
        if (!isMediaActiveRef.current || !joinedUserId || joinedUserId === currentUserIdRef.current) return;
        const existing = peerBundles.current.get(joinedUserId);
        // Never destroy a healthy connected/completed or actively connecting peer on duplicate join broadcasts
        if (existing && isPeerRtcConnected(existing)) {
          return;
        }
        const shouldResetExisting =
          existing &&
          (existing.pc.connectionState === 'failed' ||
            existing.pc.connectionState === 'closed' ||
            (existing.pc.connectionState !== 'connected' && Date.now() - existing.createdAt > 12000));

        if (!existing || shouldResetExisting) {
          if (existing) {
            clearPeerState(joinedUserId);
          }
          const isInitiator = currentUserIdRef.current < joinedUserId;
          if (isInitiator) {
            renegotiateWithPeer(joinedUserId);
          } else {
            getOrCreatePeerBundle(joinedUserId);
            sendRtcSignal(joinedUserId, { type: 'peer-ready' });
          }
        }
      },
      (leftUserId, _channel) => {
        if (!leftUserId || leftUserId === currentUserIdRef.current) return;
        clearPeerState(leftUserId);
      }
    );
  }, [setMediaHandlers, clearPeerState, renegotiateWithPeer, getOrCreatePeerBundle, sendRtcSignal]);

  // Core signal processor (Perfect Negotiation + track-meta + peer-ready + ws-audio fallback), serialized per peer
  const processSignal = useCallback((fromUserId: string, signal: any): Promise<void> => {
    if (!isMediaActiveRef.current) return Promise.resolve();
    if (!fromUserId || fromUserId === currentUserIdRef.current) return Promise.resolve();
    if (signal?.type === 'ws-audio') {
      handleIncomingWsAudio(fromUserId, signal);
      return Promise.resolve();
    }

    const prevQueue = signalQueuesRef.current.get(fromUserId) || Promise.resolve();
    const nextTask = prevQueue
      .catch(() => {})
      .then(async () => {
        if (!isMediaActiveRef.current) return;
        const bundle = getOrCreatePeerBundle(fromUserId, signal?.type !== 'offer');
        const pc = bundle.pc;
        const isPolite = currentUserIdRef.current > fromUserId;

        try {
      if (signal.type === 'peer-ready') {
        // Joining peer signals readiness: send current meta and offer if needed
        const metaPayload = {
          type: 'track-meta' as const,
          ...buildLocalMetaFields(bundle),
        };
        lastSentMetaRef.current.set(fromUserId, JSON.stringify(metaPayload));
        sendRtcSignal(fromUserId, metaPayload);

        if (!pc.remoteDescription) {
          if (pc.signalingState === 'have-local-offer') {
            const lastOfferAt = lastOfferSentAtRef.current.get(fromUserId) || bundle.createdAt;
            // If an offer is freshly in flight (<4s), re-send the exact same offer instead of rolling back and breaking an in-flight answer
            if (Date.now() - lastOfferAt < 4000 && pc.localDescription) {
              const offerMeta = buildLocalMetaFields(bundle);
              sendRtcSignal(fromUserId, {
                type: 'offer',
                offer: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
                ...offerMeta,
              });
              return;
            }
            try {
              await pc.setLocalDescription({ type: 'rollback' });
            } catch {
              clearPeerState(fromUserId);
            }
          }
          renegotiateWithPeer(fromUserId);
        } else if (pc.connectionState !== 'connected' || hasUnnegotiatedLocalTracks(bundle)) {
          renegotiateWithPeer(fromUserId);
        }
        return;
      }

      if (signal.type === 'track-meta') {
        peerTrackMetas.current.set(fromUserId, {
          micAudioTrackId: signal.micAudioTrackId,
          screenAudioTrackId: signal.screenAudioTrackId,
          camTrackId: signal.camTrackId,
          screenTrackId: signal.screenTrackId,
          micMid: signal.micMid ?? null,
          screenAudioMid: signal.screenAudioMid ?? null,
          camMid: signal.camMid ?? null,
          screenMid: signal.screenMid ?? null,
          hasCamera: Boolean(signal.hasCamera),
          isScreenSharing: Boolean(signal.isScreenSharing),
          hasScreenAudio: Boolean(signal.hasScreenAudio),
          isMuted: signal.isMuted,
        });
        if (!signal.hasCamera) {
          setRemoteCameraStreams((prev) => {
            if (!prev[fromUserId]) return prev;
            const copy = { ...prev };
            delete copy[fromUserId];
            return copy;
          });
        }
        if (!signal.isScreenSharing) {
          setRemoteScreenStreams((prev) => {
            if (!prev[fromUserId]) return prev;
            const copy = { ...prev };
            delete copy[fromUserId];
            return copy;
          });
          setRemoteScreenAudioStreams((prev) => {
            if (!prev[fromUserId]) return prev;
            const copy = { ...prev };
            delete copy[fromUserId];
            return copy;
          });
        }
        routeAudioTracksForPeer(fromUserId);
        routeVideoTracksForPeer(fromUserId);
        return;
      }

      if (signal.type === 'offer') {
        if (
          signal.micAudioTrackId !== undefined ||
          signal.screenAudioTrackId !== undefined ||
          signal.screenTrackId !== undefined ||
          signal.camTrackId !== undefined ||
          signal.hasCamera !== undefined ||
          signal.isScreenSharing !== undefined
        ) {
          peerTrackMetas.current.set(fromUserId, {
            micAudioTrackId: signal.micAudioTrackId,
            screenAudioTrackId: signal.screenAudioTrackId,
            camTrackId: signal.camTrackId,
            screenTrackId: signal.screenTrackId,
            micMid: signal.micMid ?? null,
            screenAudioMid: signal.screenAudioMid ?? null,
            camMid: signal.camMid ?? null,
            screenMid: signal.screenMid ?? null,
            hasCamera: signal.hasCamera,
            isScreenSharing: signal.isScreenSharing,
            hasScreenAudio: signal.hasScreenAudio,
            isMuted: signal.isMuted,
          });
        }

        const isMakingOffer = Boolean(makingOfferRef.current.get(fromUserId));
        const offerCollision = isMakingOffer || pc.signalingState !== 'stable';

        if (offerCollision) {
          if (!isPolite) {
            return;
          }
          if (pc.signalingState === 'have-local-offer') {
            try {
              await pc.setLocalDescription({ type: 'rollback' });
            } catch (rbErr) {
              console.warn('[useWebRTC] Rollback notice:', rbErr);
              // Recover cleanly if the PC is wedged in an unrecoverable signaling state
              detachPcHandlers(pc);
              try { pc.close(); } catch {}
              peerBundles.current.delete(fromUserId);
              pendingCandidates.current.delete(fromUserId);
              const fresh = getOrCreatePeerBundle(fromUserId, false);
              attachLocalTracksToBundle(fresh);
              const freshOffer = { type: signal.offer.type, sdp: optimizeAudioSdp(signal.offer.sdp || '') };
              await fresh.pc.setRemoteDescription(new RTCSessionDescription(freshOffer));
              const freshAnswer = await fresh.pc.createAnswer();
              const finalFreshAnswer = { type: freshAnswer.type, sdp: optimizeAudioSdp(freshAnswer.sdp || '') };
              await fresh.pc.setLocalDescription(finalFreshAnswer);
              const freshMeta = buildLocalMetaFields(fresh);
              sendRtcSignal(fromUserId, { type: 'answer', answer: finalFreshAnswer, ...freshMeta });
              lastSentMetaRef.current.set(fromUserId, JSON.stringify({ type: 'track-meta', ...freshMeta }));
              return;
            }
          }
        }

        // Attach our local tracks before answering so existing tracks map to offer transceivers
        attachLocalTracksToBundle(bundle);

        const optimizedOffer = {
          type: signal.offer.type,
          sdp: optimizeAudioSdp(signal.offer.sdp || ''),
        };
        await pc.setRemoteDescription(new RTCSessionDescription(optimizedOffer));
        const answer = await pc.createAnswer();
        const optimizedAnswerSdp = optimizeAudioSdp(answer.sdp || '');
        const finalAnswer = { type: answer.type, sdp: optimizedAnswerSdp };
        await pc.setLocalDescription(finalAnswer);

        const metaFields = buildLocalMetaFields(bundle);
        sendRtcSignal(fromUserId, {
          type: 'answer',
          answer: finalAnswer,
          ...metaFields,
        });
        lastSentMetaRef.current.set(fromUserId, JSON.stringify({ type: 'track-meta', ...metaFields }));

        // Flush queued ICE candidates
        const queued = pendingCandidates.current.get(fromUserId) || [];
        for (const c of queued) {
          try {
            if (c && (c as any).candidate) {
              await pc.addIceCandidate(c);
            }
          } catch {}
        }
        pendingCandidates.current.delete(fromUserId);

        routeAudioTracksForPeer(fromUserId);
        routeVideoTracksForPeer(fromUserId);

        // Critical: If the incoming offer had fewer m= sections than our active local tracks
        // (e.g., peer just joined with mic-only while we already have camera + screen share active),
        // we MUST send a follow-up offer so all our active tracks get negotiated!
        if (hasUnnegotiatedLocalTracks(bundle)) {
          pendingRenegotiatePeersRef.current.add(fromUserId);
          setTimeout(() => {
            if (isMediaActiveRef.current && peerBundles.current.has(fromUserId)) {
              renegotiateWithPeer(fromUserId);
            }
          }, 80);
        }
      } else if (signal.type === 'answer') {
        if (
          signal.micAudioTrackId !== undefined ||
          signal.screenAudioTrackId !== undefined ||
          signal.screenTrackId !== undefined ||
          signal.camTrackId !== undefined ||
          signal.hasCamera !== undefined ||
          signal.isScreenSharing !== undefined
        ) {
          peerTrackMetas.current.set(fromUserId, {
            micAudioTrackId: signal.micAudioTrackId,
            screenAudioTrackId: signal.screenAudioTrackId,
            camTrackId: signal.camTrackId,
            screenTrackId: signal.screenTrackId,
            micMid: signal.micMid ?? null,
            screenAudioMid: signal.screenAudioMid ?? null,
            camMid: signal.camMid ?? null,
            screenMid: signal.screenMid ?? null,
            hasCamera: signal.hasCamera,
            isScreenSharing: signal.isScreenSharing,
            hasScreenAudio: signal.hasScreenAudio,
            isMuted: signal.isMuted,
          });
        }

        if (pc.signalingState === 'have-local-offer') {
          const optimizedAnswer = {
            type: signal.answer.type,
            sdp: optimizeAudioSdp(signal.answer.sdp || ''),
          };
          await pc.setRemoteDescription(new RTCSessionDescription(optimizedAnswer));
          const queued = pendingCandidates.current.get(fromUserId) || [];
          for (const c of queued) {
            try {
              if (c && (c as any).candidate) {
                await pc.addIceCandidate(c);
              }
            } catch {}
          }
          pendingCandidates.current.delete(fromUserId);

          routeAudioTracksForPeer(fromUserId);
          routeVideoTracksForPeer(fromUserId);

          if (pendingRenegotiatePeersRef.current.has(fromUserId) || hasUnnegotiatedLocalTracks(bundle)) {
            pendingRenegotiatePeersRef.current.delete(fromUserId);
            setTimeout(() => {
              if (isMediaActiveRef.current && peerBundles.current.has(fromUserId)) {
                renegotiateWithPeer(fromUserId);
              }
            }, 80);
          }
        }
      } else if (signal.type === 'candidate') {
        const cand = signal.candidate;
        if (!cand || !cand.candidate) {
          try {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(null as any);
            }
          } catch {}
          return;
        }
        if (pc.remoteDescription && pc.remoteDescription.type) {
          try {
            await pc.addIceCandidate(cand);
          } catch (cErr) {
            console.warn('[useWebRTC] addIceCandidate failed:', cErr);
          }
        } else {
          let queued = pendingCandidates.current.get(fromUserId);
          if (!queued) {
            queued = [];
            pendingCandidates.current.set(fromUserId, queued);
          }
          queued.push(cand);
        }
      }
    } catch (err) {
      console.warn('[useWebRTC] Signal handling error:', err);
    }
      });

    signalQueuesRef.current.set(fromUserId, nextTask);
    return nextTask;
  }, [
    getOrCreatePeerBundle,
    buildLocalMetaFields,
    sendRtcSignal,
    clearPeerState,
    renegotiateWithPeer,
    routeAudioTracksForPeer,
    routeVideoTracksForPeer,
    attachLocalTracksToBundle,
    handleIncomingWsAudio,
  ]);

  useEffect(() => {
    processSignalRef.current = processSignal;
  }, [processSignal]);

  // Register stable RTC signal handler that buffers signals arriving right before isMediaActive flips true
  useEffect(() => {
    setRtcSignalHandler((fromUserId, signal) => {
      if (fromUserId === currentUserIdRef.current) return;
      if (!isMediaActiveRef.current) {
        if (signal?.type === 'ws-audio') return;
        const now = Date.now();
        earlySignalsRef.current = [
          ...earlySignalsRef.current.filter((item) => now - item.receivedAt < 8000).slice(-29),
          { fromUserId, signal, receivedAt: now },
        ];
        return;
      }
      void processSignalRef.current(fromUserId, signal);
    });
  }, [setRtcSignalHandler]);

  // Flush any signals that arrived just milliseconds before isMediaActive became true
  useEffect(() => {
    if (!isMediaActive) return;
    const now = Date.now();
    const buffered = earlySignalsRef.current.filter((item) => now - item.receivedAt < 8000);
    earlySignalsRef.current = [];
    if (buffered.length > 0) {
      (async () => {
        for (const item of buffered) {
          await processSignalRef.current(item.fromUserId, item.signal);
        }
      })();
    }
  }, [isMediaActive]);

  // Immediately recover disconnected/failed peers when the browser comes back online
  useEffect(() => {
    const handleOnline = () => {
      if (!isMediaActiveRef.current) return;
      peerBundles.current.forEach((bundle, peerId) => {
        if (!isPeerRtcConnected(bundle) && bundle.pc.connectionState !== 'closed') {
          try {
            pendingCandidates.current.delete(peerId);
            bundle.pc.restartIce();
            lastOfferSentAtRef.current.delete(peerId);
            renegotiateRef.current(peerId);
          } catch {}
        }
      });
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Maintain active connections to all peers in the channel (with 3s flicker grace period on removal)
  useEffect(() => {
    if (!isMediaActive) return;

    const activePeerIds = new Set(peers.map((p) => p.id));

    peers.forEach((peer) => {
      if (peer.id === currentUserId) return;

      // Cancel any pending flicker-removal timer if peer reappeared
      const pendingRemove = peerRemoveTimersRef.current.get(peer.id);
      if (pendingRemove) {
        clearTimeout(pendingRemove);
        peerRemoveTimersRef.current.delete(peer.id);
      }

      const existingBundle = peerBundles.current.get(peer.id);
      if (!existingBundle || existingBundle.pc.connectionState === 'closed' || existingBundle.pc.connectionState === 'failed') {
        const isInitiator = currentUserId < peer.id;
        if (isInitiator) {
          renegotiateWithPeer(peer.id);
        } else {
          getOrCreatePeerBundle(peer.id, true);
          // Notify existing peer we are ready so if they had an old connection or missed our join, they offer immediately
          sendRtcSignal(peer.id, { type: 'peer-ready' });

          // Fallback: if initiator's offer hasn't arrived within 2.5s, proactively initiate
          const oldTimer = fallbackTimersRef.current.get(peer.id);
          if (oldTimer) clearTimeout(oldTimer);
          const timer = setTimeout(() => {
            fallbackTimersRef.current.delete(peer.id);
            if (!isMediaActiveRef.current) return;
            const b = peerBundles.current.get(peer.id);
            if (b && b.pc.remoteDescription === null && b.pc.signalingState === 'stable') {
              renegotiateWithPeer(peer.id);
            }
          }, 2500);
          fallbackTimersRef.current.set(peer.id, timer);
        }
      }
    });

    // Gracefully clean up peers missing from list (explicit USER_LEFT_MEDIA still cleans up immediately)
    Array.from(peerBundles.current.keys()).forEach((peerId) => {
      if (peerId === currentUserId) {
        clearPeerState(peerId);
        return;
      }
      if (!activePeerIds.has(peerId)) {
        if (!peerRemoveTimersRef.current.has(peerId)) {
          const t = setTimeout(() => {
            peerRemoveTimersRef.current.delete(peerId);
            if (!peersRef.current.some((p) => p.id === peerId)) {
              clearPeerState(peerId);
            }
          }, 3000);
          peerRemoveTimersRef.current.set(peerId, t);
        }
      }
    });
  }, [isMediaActive, peers, currentUserId, renegotiateWithPeer, getOrCreatePeerBundle, sendRtcSignal, clearPeerState]);

  return {
    remoteStreams,
    remoteScreenAudioStreams,
    remoteCameraStreams,
    remoteScreenStreams,
    remoteSpeaking,
    connectedPeerIds,
  };
}
