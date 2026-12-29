import { useEffect, useRef, useState, useCallback } from 'react';
import type { DbUser } from '../server/wsDatabase';

export interface InstantMediaPacket {
  type: 'MEDIA_FRAME' | 'MEDIA_AUDIO' | 'MEDIA_STOP';
  channel_id?: string;
  fromUserId: string;
  streamType?: 'camera' | 'screen';
  audioType?: 'screen' | 'voice';
  frame?: string;
  width?: number;
  height?: number;
  isVertical?: boolean;
  data?: string; // base64 encoded audio PCM
  sampleRate?: number;
  channels?: number;
  ts?: number;
}

interface UseInstantMediaRelayOptions {
  currentUserId: string;
  isInVideo: boolean;
  isVideoEnabled: boolean;
  isScreenSharing: boolean;
  isDeafened: boolean;
  cameraStream: MediaStream | null;
  screenStream: MediaStream | null;
  sendMediaPacket: (packet: InstantMediaPacket) => boolean;
  setMediaPacketHandler: (fn: (packet: any) => void) => void;
  peers: DbUser[];
  rtcConnectedPeerIds?: string[];
}

function base64ToFloat32Stereo(b64: string): { left: Float32Array; right: Float32Array } {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  const sampleCount = Math.floor(int16.length / 2);
  const left = new Float32Array(sampleCount);
  const right = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    left[i] = int16[i * 2] / 32768.0;
    right[i] = int16[i * 2 + 1] / 32768.0;
  }
  return { left, right };
}

function float32StereoToBase64(left: Float32Array, right: Float32Array): string {
  const count = left.length;
  const int16 = new Int16Array(count * 2);
  for (let i = 0; i < count; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    int16[i * 2] = l < 0 ? l * 0x8000 : l * 0x7fff;
    int16[i * 2 + 1] = r < 0 ? r * 0x8000 : r * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export function useInstantMediaRelay({
  currentUserId,
  isInVideo,
  isVideoEnabled,
  isScreenSharing,
  isDeafened,
  cameraStream,
  screenStream,
  sendMediaPacket,
  setMediaPacketHandler,
  peers,
  rtcConnectedPeerIds = [],
}: UseInstantMediaRelayOptions) {
  const [remoteCameraStreams, setRemoteCameraStreams] = useState<Record<string, MediaStream>>({});
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<Record<string, MediaStream>>({});
  const [remoteScreenAudioStreams, setRemoteScreenAudioStreams] = useState<Record<string, MediaStream>>({});
  const [peerOrientations, setPeerOrientations] = useState<Record<string, boolean>>({});

  // Receiver canvas storage
  const peerCanvasesRef = useRef<Map<string, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; stream: MediaStream }>>(new Map());
  // Receiver audio context & pipelines
  const rxAudioCtxRef = useRef<AudioContext | null>(null);
  const peerAudioNodesRef = useRef<Map<string, { dest: MediaStreamAudioDestinationNode; gain: GainNode; nextPlayTime: number }>>(new Map());
  const wasSendingCamRef = useRef(false);
  const wasSendingScreenRef = useRef(false);
  const rtcConnectedSetRef = useRef<Set<string>>(new Set(rtcConnectedPeerIds));
  rtcConnectedSetRef.current = new Set(rtcConnectedPeerIds);
  const peersRef = useRef<DbUser[]>(peers);
  peersRef.current = peers;

  const hasDisconnectedPeer = peers.some((p) => p.id !== currentUserId && !rtcConnectedPeerIds.includes(p.id));
  const shouldFallbackBroadcast = isInVideo && hasDisconnectedPeer;

  const getOrCreateRxAudioCtx = useCallback(() => {
    if (!rxAudioCtxRef.current || rxAudioCtxRef.current.state === 'closed') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        rxAudioCtxRef.current = new AudioCtx({ sampleRate: 48000 });
      }
    }
    if (rxAudioCtxRef.current && rxAudioCtxRef.current.state === 'suspended') {
      rxAudioCtxRef.current.resume().catch(() => {});
    }
    return rxAudioCtxRef.current;
  }, []);

  const getOrCreateCanvasStream = useCallback((key: string, isScreen: boolean) => {
    let bundle = peerCanvasesRef.current.get(key);
    if (!bundle) {
      const canvas = document.createElement('canvas');
      canvas.width = isScreen ? 1280 : 640;
      canvas.height = isScreen ? 720 : 360;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      const stream = canvas.captureStream(30);
      const track = stream.getVideoTracks()[0];
      if (track) {
        try {
          if ('contentHint' in track) track.contentHint = isScreen ? 'detail' : 'motion';
          track.enabled = true;
        } catch {}
      }
      bundle = { canvas, ctx: ctx!, stream };
      peerCanvasesRef.current.set(key, bundle);
    }
    return bundle;
  }, []);

  // Update receiver deafen state
  useEffect(() => {
    peerAudioNodesRef.current.forEach((bundle) => {
      try {
        bundle.gain.gain.value = isDeafened ? 0 : 1.0;
      } catch {}
    });
  }, [isDeafened]);

  // Clean up streams for peers that left the channel
  useEffect(() => {
    const activePeerIds = new Set(peers.map((p) => p.id));
    peerCanvasesRef.current.forEach((bundle, key) => {
      const [peerId, type] = key.split(':');
      if (!activePeerIds.has(peerId)) {
        bundle.stream.getTracks().forEach((t) => t.stop());
        peerCanvasesRef.current.delete(key);
        if (type === 'camera') {
          setRemoteCameraStreams((prev) => {
            const next = { ...prev };
            delete next[peerId];
            return next;
          });
        } else if (type === 'screen') {
          setRemoteScreenStreams((prev) => {
            const next = { ...prev };
            delete next[peerId];
            return next;
          });
        }
      }
    });

    peerAudioNodesRef.current.forEach((bundle, peerId) => {
      if (!activePeerIds.has(peerId)) {
        bundle.dest.stream.getTracks().forEach((t) => t.stop());
        try { bundle.gain.disconnect(); } catch {}
        peerAudioNodesRef.current.delete(peerId);
        setRemoteScreenAudioStreams((prev) => {
          const next = { ...prev };
          delete next[peerId];
          return next;
        });
      }
    });
  }, [peers]);

  // Incoming media packet handler
  useEffect(() => {
    setMediaPacketHandler((packet: any) => {
      if (!packet || typeof packet !== 'object') return;
      const fromUserId = String(packet.fromUserId || '');
      if (!fromUserId || fromUserId === currentUserId) return;

      const type = packet.type;

      if (type === 'MEDIA_FRAME') {
        if (rtcConnectedSetRef.current.has(fromUserId)) return;
        const streamType = packet.streamType || 'camera';
        const isScreen = streamType === 'screen';
        const key = `${fromUserId}:${streamType}`;
        const bundle = getOrCreateCanvasStream(key, isScreen);

        if (packet.isVertical !== undefined) {
          setPeerOrientations((prev) => (prev[`${fromUserId}-${streamType}`] === packet.isVertical ? prev : { ...prev, [`${fromUserId}-${streamType}`]: packet.isVertical }));
        }

        if (packet.frame) {
          const img = new Image();
          img.onload = () => {
            if (rtcConnectedSetRef.current.has(fromUserId)) return;
            if (bundle.canvas.width !== img.width || bundle.canvas.height !== img.height) {
              bundle.canvas.width = img.width;
              bundle.canvas.height = img.height;
            }
            bundle.ctx.drawImage(img, 0, 0);
          };
          img.src = packet.frame;
        }

        if (isScreen) {
          setRemoteScreenStreams((prev) => (prev[fromUserId] === bundle.stream ? prev : { ...prev, [fromUserId]: bundle.stream }));
        } else {
          setRemoteCameraStreams((prev) => (prev[fromUserId] === bundle.stream ? prev : { ...prev, [fromUserId]: bundle.stream }));
        }
      } else if (type === 'MEDIA_AUDIO') {
        const ctx = getOrCreateRxAudioCtx();
        if (!ctx) return;

        let nodeBundle = peerAudioNodesRef.current.get(fromUserId);
        if (!nodeBundle) {
          const dest = ctx.createMediaStreamDestination();
          const gain = ctx.createGain();
          gain.gain.value = isDeafened ? 0 : 1.0;
          gain.connect(dest);
          gain.connect(ctx.destination);
          nodeBundle = { dest, gain, nextPlayTime: ctx.currentTime };
          peerAudioNodesRef.current.set(fromUserId, nodeBundle);
          setRemoteScreenAudioStreams((prev) => ({ ...prev, [fromUserId]: dest.stream }));
        }

        if (packet.data) {
          try {
            const { left, right } = base64ToFloat32Stereo(packet.data);
            const sampleRate = packet.sampleRate || ctx.sampleRate;
            const audioBuffer = ctx.createBuffer(2, left.length, sampleRate);
            audioBuffer.getChannelData(0).set(left);
            audioBuffer.getChannelData(1).set(right);

            const src = ctx.createBufferSource();
            src.buffer = audioBuffer;
            src.connect(nodeBundle.gain);

            const now = ctx.currentTime;
            const playTime = Math.max(now, nodeBundle.nextPlayTime);
            src.start(playTime);
            nodeBundle.nextPlayTime = playTime + audioBuffer.duration;
          } catch {}
        }
      } else if (type === 'MEDIA_STOP') {
        const streamType = packet.streamType || 'camera';
        const key = `${fromUserId}:${streamType}`;
        const bundle = peerCanvasesRef.current.get(key);
        if (bundle) {
          bundle.stream.getTracks().forEach((t) => t.stop());
          peerCanvasesRef.current.delete(key);
        }

        if (streamType === 'camera') {
          setRemoteCameraStreams((prev) => {
            if (!prev[fromUserId]) return prev;
            const next = { ...prev };
            delete next[fromUserId];
            return next;
          });
        } else if (streamType === 'screen') {
          setRemoteScreenStreams((prev) => {
            if (!prev[fromUserId]) return prev;
            const next = { ...prev };
            delete next[fromUserId];
            return next;
          });
          const audioBundle = peerAudioNodesRef.current.get(fromUserId);
          if (audioBundle) {
            audioBundle.dest.stream.getTracks().forEach((t) => t.stop());
            try { audioBundle.gain.disconnect(); } catch {}
            peerAudioNodesRef.current.delete(fromUserId);
          }
          setRemoteScreenAudioStreams((prev) => {
            if (!prev[fromUserId]) return prev;
            const next = { ...prev };
            delete next[fromUserId];
            return next;
          });
        }
      }
    });
  }, [currentUserId, getOrCreateCanvasStream, getOrCreateRxAudioCtx, isDeafened, setMediaPacketHandler]);

  // SENDER: Fallback camera frame broadcaster (only runs when a peer has no active WebRTC connection)
  useEffect(() => {
    if (!shouldFallbackBroadcast || !isVideoEnabled || !cameraStream) {
      if (wasSendingCamRef.current) {
        wasSendingCamRef.current = false;
        sendMediaPacket({
          type: 'MEDIA_STOP',
          fromUserId: currentUserId,
          streamType: 'camera',
          ts: Date.now(),
        });
      }
      return;
    }

    let cancelled = false;
    let timerId: ReturnType<typeof setInterval> | null = null;
    let video: HTMLVideoElement | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let ctx: CanvasRenderingContext2D | null = null;

    // Give WebRTC P2P 8s to establish before sending lightweight async JPEG fallback frames
    const startDelay = setTimeout(() => {
      if (cancelled) return;
      const stillNeedsFallback = peersRef.current.some(
        (p) => p.id !== currentUserId && !rtcConnectedSetRef.current.has(p.id)
      );
      if (!stillNeedsFallback) return;

      video = document.createElement('video');
      video.srcObject = cameraStream;
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.play().catch(() => {});

      canvas = document.createElement('canvas');
      ctx = canvas.getContext('2d', { alpha: false });
      wasSendingCamRef.current = true;
      let encoding = false;

      timerId = setInterval(() => {
        if (cancelled || encoding || !video || !canvas || !ctx) return;
        if (document.visibilityState === 'hidden') return;
        const needsNow = peersRef.current.some(
          (p) => p.id !== currentUserId && !rtcConnectedSetRef.current.has(p.id)
        );
        if (!needsNow) return;
        if (!video.videoWidth || !video.videoHeight) return;

        const maxDim = 360;
        const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
        const targetW = Math.max(2, Math.round(video.videoWidth * scale));
        const targetH = Math.max(2, Math.round(video.videoHeight * scale));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        ctx.drawImage(video, 0, 0, targetW, targetH);
        encoding = true;
        try {
          canvas.toBlob(
            (blob) => {
              if (!blob || cancelled) {
                encoding = false;
                return;
              }
              const reader = new FileReader();
              reader.onloadend = () => {
                encoding = false;
                if (cancelled || typeof reader.result !== 'string') return;
                sendMediaPacket({
                  type: 'MEDIA_FRAME',
                  fromUserId: currentUserId,
                  streamType: 'camera',
                  frame: reader.result,
                  width: targetW,
                  height: targetH,
                  isVertical: targetH > targetW,
                  ts: Date.now(),
                });
              };
              reader.onerror = () => { encoding = false; };
              reader.readAsDataURL(blob);
            },
            'image/jpeg',
            0.5
          );
        } catch {
          encoding = false;
        }
      }, 650);
    }, 8000);

    return () => {
      cancelled = true;
      clearTimeout(startDelay);
      if (timerId) clearInterval(timerId);
      if (video) {
        try { video.srcObject = null; } catch {}
      }
      if (wasSendingCamRef.current) {
        wasSendingCamRef.current = false;
        sendMediaPacket({
          type: 'MEDIA_STOP',
          fromUserId: currentUserId,
          streamType: 'camera',
          ts: Date.now(),
        });
      }
    };
  }, [cameraStream, currentUserId, shouldFallbackBroadcast, isVideoEnabled, sendMediaPacket]);

  // SENDER: Fallback screen share frame broadcaster (only runs when a peer has no active WebRTC connection)
  useEffect(() => {
    if (!shouldFallbackBroadcast || !isScreenSharing || !screenStream) {
      if (wasSendingScreenRef.current) {
        wasSendingScreenRef.current = false;
        sendMediaPacket({
          type: 'MEDIA_STOP',
          fromUserId: currentUserId,
          streamType: 'screen',
          ts: Date.now(),
        });
      }
      return;
    }

    let cancelled = false;
    let timerId: ReturnType<typeof setInterval> | null = null;
    let video: HTMLVideoElement | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let ctx: CanvasRenderingContext2D | null = null;

    const startDelay = setTimeout(() => {
      if (cancelled) return;
      const stillNeedsFallback = peersRef.current.some(
        (p) => p.id !== currentUserId && !rtcConnectedSetRef.current.has(p.id)
      );
      if (!stillNeedsFallback) return;

      video = document.createElement('video');
      video.srcObject = screenStream;
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.play().catch(() => {});

      canvas = document.createElement('canvas');
      ctx = canvas.getContext('2d', { alpha: false });
      wasSendingScreenRef.current = true;
      let encoding = false;

      timerId = setInterval(() => {
        if (cancelled || encoding || !video || !canvas || !ctx) return;
        if (document.visibilityState === 'hidden') return;
        const needsNow = peersRef.current.some(
          (p) => p.id !== currentUserId && !rtcConnectedSetRef.current.has(p.id)
        );
        if (!needsNow) return;
        if (!video.videoWidth || !video.videoHeight) return;

        const maxW = 720;
        const scale = Math.min(1, maxW / video.videoWidth);
        const targetW = Math.max(2, Math.round(video.videoWidth * scale));
        const targetH = Math.max(2, Math.round(video.videoHeight * scale));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        ctx.drawImage(video, 0, 0, targetW, targetH);
        encoding = true;
        try {
          canvas.toBlob(
            (blob) => {
              if (!blob || cancelled) {
                encoding = false;
                return;
              }
              const reader = new FileReader();
              reader.onloadend = () => {
                encoding = false;
                if (cancelled || typeof reader.result !== 'string') return;
                sendMediaPacket({
                  type: 'MEDIA_FRAME',
                  fromUserId: currentUserId,
                  streamType: 'screen',
                  frame: reader.result,
                  width: targetW,
                  height: targetH,
                  ts: Date.now(),
                });
              };
              reader.onerror = () => { encoding = false; };
              reader.readAsDataURL(blob);
            },
            'image/jpeg',
            0.55
          );
        } catch {
          encoding = false;
        }
      }, 700);
    }, 8000);

    return () => {
      cancelled = true;
      clearTimeout(startDelay);
      if (timerId) clearInterval(timerId);
      if (video) {
        try { video.srcObject = null; } catch {}
      }
      if (wasSendingScreenRef.current) {
        wasSendingScreenRef.current = false;
        sendMediaPacket({
          type: 'MEDIA_STOP',
          fromUserId: currentUserId,
          streamType: 'screen',
          ts: Date.now(),
        });
      }
    };
  }, [currentUserId, shouldFallbackBroadcast, isScreenSharing, screenStream, sendMediaPacket]);

  // Teardown when user leaves video room completely
  useEffect(() => {
    if (!isInVideo) {
      peerCanvasesRef.current.forEach((bundle) => {
        bundle.stream.getTracks().forEach((t) => t.stop());
      });
      peerCanvasesRef.current.clear();

      peerAudioNodesRef.current.forEach((bundle) => {
        bundle.dest.stream.getTracks().forEach((t) => t.stop());
        try { bundle.gain.disconnect(); } catch {}
      });
      peerAudioNodesRef.current.clear();

      if (rxAudioCtxRef.current && rxAudioCtxRef.current.state !== 'closed') {
        rxAudioCtxRef.current.close().catch(() => {});
        rxAudioCtxRef.current = null;
      }

      setRemoteCameraStreams({});
      setRemoteScreenStreams({});
      setRemoteScreenAudioStreams({});
      setPeerOrientations({});
    }
  }, [isInVideo]);

  return {
    remoteCameraStreams,
    remoteScreenStreams,
    remoteScreenAudioStreams,
    peerOrientations,
  };
}
