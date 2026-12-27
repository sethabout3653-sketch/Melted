import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useWebSocketDatabase } from '../services/wsDatabaseClient';
import { useWebRTC } from '../services/useWebRTC';
import { useInstantMediaRelay } from '../services/instantMediaRelay';
import {
  auth,
  testFirestoreConnection,
} from '../services/firebase';
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { extractDmPeerId } from '../services/friendsService';
import {
  dismissDesktopNotificationsByPrefix,
  playDesktopNotificationChime,
  pushDesktopNotification,
} from '../services/desktopNotifications';

export interface InAppNotification {
  id: string;
  sender_name: string;
  avatar_color: string;
  avatar_url?: string;
  content: string;
  timestamp: string;
  attachment_type?: string;
  attachment_name?: string;
  channel_id: string;
}

// Unified desktop notification chime (+0.3 boosted two-tone bell chime)
export function playNotificationSound() {
  playDesktopNotificationChime();
}

export function useGlobalChat({ 
  isChatTabActive, 
  firebaseUserId 
}: { 
  isChatTabActive: boolean;
  firebaseUserId?: string | null;
}) {
  const [currentUser, setCurrentUser] = useState(() => {
    // Priority: Firebase Auth UID > Stored Guest ID > Random New ID
    const storedId = localStorage.getItem('frosthub_chat_user_id');
    const savedId = firebaseUserId || storedId || ('u_' + Math.random().toString(36).substr(2, 6));
    
    const savedName = localStorage.getItem('frosthub_chat_username') || ('Player_' + Math.floor(100 + Math.random() * 900));
    const savedColor = localStorage.getItem('frosthub_chat_usercolor') || '#0066ff';
    let savedAvatarUrl = localStorage.getItem('frosthub_chat_avatar_url') || '';
    // Clean up any stale ephemeral /uploads/ links that were wiped during container restarts
    if (savedAvatarUrl && savedAvatarUrl.startsWith('/uploads/')) {
      savedAvatarUrl = '';
      localStorage.removeItem('frosthub_chat_avatar_url');
    }
    
    // Always persist to ensure stability across reloads
    localStorage.setItem('frosthub_chat_user_id', savedId);
    localStorage.setItem('frosthub_chat_username', savedName);
    localStorage.setItem('frosthub_chat_usercolor', savedColor);
    localStorage.setItem('frosthub_chat_avatar_url', savedAvatarUrl);
    
    return {
      id: savedId,
      username: savedName,
      avatar_color: savedColor,
      avatar_url: savedAvatarUrl,
      current_channel: 'text-general',
    };
  });

  // Sync state if firebaseUserId becomes available (user logs in)
  useEffect(() => {
    if (firebaseUserId) {
      setCurrentUser(prev => {
        if (prev.id === firebaseUserId) return prev;
        const next = { ...prev, id: firebaseUserId };
        localStorage.setItem('frosthub_chat_user_id', firebaseUserId);
        return next;
      });
    }
  }, [firebaseUserId]);

  const hasAttemptedAnonAuth = useRef(false);

  // Firebase Auth & Connection Guard
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user && !hasAttemptedAnonAuth.current) {
        hasAttemptedAnonAuth.current = true;
        try {
          await signInAnonymously(auth);
        } catch {
          console.info('[Firebase] Anonymous sign-in skipped or disabled (auth/admin-restricted-operation). App is fully operational via WebSocket/local mode.');
        }
      } else if (user) {
        void testFirestoreConnection();
      }
    });
    return () => unsub();
  }, []);

  // Keep multiple tabs in the same browser synchronized to a single user identity
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key !== 'frosthub_chat_user_id' &&
        e.key !== 'frosthub_chat_username' &&
        e.key !== 'frosthub_chat_avatar_url' &&
        e.key !== 'frosthub_chat_usercolor'
      ) {
        return;
      }
      try {
        const nextId = localStorage.getItem('frosthub_chat_user_id');
        const nextName = localStorage.getItem('frosthub_chat_username');
        const nextColor = localStorage.getItem('frosthub_chat_usercolor');
        const nextAvatar = localStorage.getItem('frosthub_chat_avatar_url') || '';
        setCurrentUser((prev) => ({
          ...prev,
          id: nextId || prev.id,
          username: nextName || prev.username,
          avatar_color: nextColor || prev.avatar_color,
          avatar_url: nextAvatar,
        }));
      } catch {}
    };
    const handleAccountUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const session = detail?.session;
      if (session?.uid && session?.username) {
        setCurrentUser((prev) => ({
          ...prev,
          id: session.uid,
          username: session.displayName || session.username,
          avatar_color: session.avatarColor || prev.avatar_color,
          avatar_url: session.avatarUrl !== undefined ? session.avatarUrl : prev.avatar_url,
        }));
      } else {
        try {
          const fallbackId = localStorage.getItem('frosthub_chat_user_id');
          const fallbackName = localStorage.getItem('frosthub_chat_username');
          const fallbackColor = localStorage.getItem('frosthub_chat_usercolor');
          const fallbackAvatar = localStorage.getItem('frosthub_chat_avatar_url') || '';
          setCurrentUser((prev) => ({
            ...prev,
            id: fallbackId || prev.id,
            username: fallbackName || prev.username,
            avatar_color: fallbackColor || prev.avatar_color,
            avatar_url: fallbackAvatar,
          }));
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener('frosthub:account_updated', handleAccountUpdated);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('frosthub:account_updated', handleAccountUpdated);
    };
  }, []);

  const chat = useWebSocketDatabase(currentUser);
  const { 
    messages,
    isConnected,
    registerUser,
    updateUser,
    sendRtcSignal,
    setRtcSignalHandler,
    setMediaHandlers,
  } = chat;
  const updateUserRef = useRef(updateUser);
  updateUserRef.current = updateUser;

  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const seenChannelClearsRef = useRef<Record<string, number>>({});
  const hasInitializedClearsRef = useRef<boolean>(false);
  const registeredKeyRef = useRef<string>('');
  const pageStartTimeRef = useRef<number>(Date.now());
  const hasInitializedMessagesRef = useRef<boolean>(false);

  // Call & notification state
  const [activeChannel, setActiveChannel] = useState<string>('text-general');
  // In-app message notification state (kept for compatibility & active-channel auto-dismiss)
  const [activeNotification, setActiveNotification] = useState<InAppNotification | null>(null);

  const dismissNotification = useCallback(() => {
    setActiveNotification(null);
  }, []);

  // Auto-dismiss bottom-right chat notifications for whichever channel the user opens
  useEffect(() => {
    if (isChatTabActive && activeChannel) {
      dismissDesktopNotificationsByPrefix(`chat-${activeChannel}-`);
    }
  }, [isChatTabActive, activeChannel]);

  // Sync user profile with server when user connects or identity/profile attributes change
  // (Channel switches are sent via updateUser to avoid duplicate REGISTER_USER join storms)
  useEffect(() => {
    const userKey = `${currentUser.id}:${currentUser.username}:${currentUser.avatar_color}:${currentUser.avatar_url}`;
    if (isConnected && registeredKeyRef.current !== userKey) {
      registeredKeyRef.current = userKey;
      registerUser(currentUser);
    }
  }, [isConnected, currentUser.id, currentUser.username, currentUser.avatar_color, currentUser.avatar_url, registerUser]);

  // Desktop notifications for ALL incoming chat messages & Direct Messages sent during active session
  useEffect(() => {
    if (messages.length === 0) {
      hasInitializedMessagesRef.current = true;
      return;
    }

    if (!hasInitializedMessagesRef.current) {
      hasInitializedMessagesRef.current = true;
      messages.forEach((m) => {
        if (m?.id) seenMessageIdsRef.current.add(m.id);
      });
      return;
    }

    const newlyArrived = messages.filter((m) => m?.id && !seenMessageIdsRef.current.has(m.id));
    if (newlyArrived.length === 0) return;

    newlyArrived.forEach((m) => seenMessageIdsRef.current.add(m.id));
    if (seenMessageIdsRef.current.size > 1500) {
      const iter = seenMessageIdsRef.current.values();
      for (let i = 0; i < 400; i++) {
        const val = iter.next().value;
        if (!val) break;
        seenMessageIdsRef.current.delete(val);
      }
    }

    for (const msg of newlyArrived) {
      const messageCreatedAt = Number(msg.created_at) || 0;
      const isCreatedDuringSession = messageCreatedAt >= pageStartTimeRef.current - 4000;
      const isFresh = Date.now() - messageCreatedAt < 30000;
      if (!isCreatedDuringSession || !isFresh) continue;
      if (msg.sender_id === currentUser.id || msg.sender_name === 'FrostHub System') continue;

      const ch = msg.channel_id || 'text-general';
      const isDm = ch.startsWith('dm-');
      if (isDm) {
        const isMyDm = extractDmPeerId(ch, currentUser.id) !== null;
        if (!isMyDm) continue;
      }

      const viewingSameChannel =
        isChatTabActive &&
        (activeChannel === ch ||
          ((ch === 'text-general' || ch === 'general') && activeChannel === 'text-general'));
      if (viewingSameChannel) continue;

      const fallbackBody = msg.attachment_type
        ? `Sent ${msg.attachment_type === 'image' ? 'an image' : msg.attachment_type}`
        : isDm
          ? 'Sent a private message'
          : 'Sent a message';

      const notifPayload: InAppNotification = {
        id: msg.id,
        sender_name: msg.sender_name,
        avatar_color: msg.avatar_color,
        avatar_url: msg.sender_avatar_url,
        content: msg.content || fallbackBody,
        timestamp: msg.timestamp,
        attachment_type: msg.attachment_type,
        attachment_name: msg.attachment_name,
        channel_id: ch,
      };
      setActiveNotification(notifPayload);

      const channelLabel = isDm
        ? 'Direct Message'
        : `#${ch.replace(/^text-/, '')}`;

      pushDesktopNotification({
        id: `chat-${ch}-${msg.id}`,
        kind: isDm ? 'dm' : 'chat',
        tone: isDm ? 'info' : 'default',
        title: msg.sender_name,
        subtitle: `${channelLabel} · ${msg.timestamp || 'Just now'}`,
        message: msg.content || '',
        senderName: msg.sender_name,
        avatarColor: msg.avatar_color,
        avatarUrl: msg.sender_avatar_url,
        attachmentType: msg.attachment_type,
        attachmentName: msg.attachment_name,
        channelId: ch,
        durationMs: isDm ? 9000 : 7500,
        forceBrowserNotify: true,
      });
    }
  }, [messages, currentUser.id, isChatTabActive, activeChannel]);

  // Desktop notifications when someone clears a DM or chat channel
  useEffect(() => {
    const clears = chat.channelClears || {};
    if (!hasInitializedClearsRef.current) {
      hasInitializedClearsRef.current = true;
      Object.entries(clears).forEach(([cid, info]) => {
        if (info?.cleared_at) seenChannelClearsRef.current[cid] = info.cleared_at;
      });
      return;
    }

    Object.entries(clears).forEach(([cid, info]) => {
      if (!info?.cleared_at) return;
      const prevAt = seenChannelClearsRef.current[cid] || 0;
      if (info.cleared_at <= prevAt) return;
      seenChannelClearsRef.current[cid] = info.cleared_at;

      if (info.cleared_by === currentUser.id) return;
      if (Date.now() - info.cleared_at > 30000) return;
      const isDm = cid.startsWith('dm-');
      if (isDm && extractDmPeerId(cid, currentUser.id) === null) {
        return;
      }

      const actor = info.cleared_by_name || 'Someone';
      pushDesktopNotification({
        id: `clear-${cid}-${info.cleared_at}`,
        kind: 'channel_cleared',
        tone: 'warning',
        title: `${actor} deleted all messages`,
        subtitle: isDm ? 'Direct Message' : `#${cid.replace(/^text-/, '')}`,
        message: isDm
          ? `${actor} cleared all messages in your direct message conversation.`
          : `${actor} cleared all messages in #${cid.replace(/^text-/, '')}.`,
        channelId: cid,
        durationMs: 7500,
      });
    });
  }, [chat.channelClears, currentUser.id]);

  const [micError, setMicError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [screenShareError, setScreenShareError] = useState<string | null>(null);

  const [micPermissionStatus, setMicPermissionStatus] = useState<'prompt' | 'granted' | 'denied' | 'unknown'>('unknown');

  useEffect(() => {
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'microphone' as any }).then(status => {
        setMicPermissionStatus(status.state as any);
        status.onchange = () => setMicPermissionStatus(status.state as any);
      });
    }
  }, []);

  const rawMicStreamRef = useRef<MediaStream | null>(null);
  const micDspCleanupRef = useRef<(() => void) | null>(null);
  const remoteSpeakingAnyRef = useRef(false);

  const acquireCameraStream = useCallback(async (): Promise<MediaStream> => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
    }
    const track = stream.getVideoTracks()[0];
    if (track) {
      try {
        if ('contentHint' in track) track.contentHint = 'motion';
        track.enabled = true;
      } catch {}
    }
    return stream;
  }, []);

  const disposeMicPipeline = useCallback(() => {
    if (micDspCleanupRef.current) {
      try { micDspCleanupRef.current(); } catch {}
      micDspCleanupRef.current = null;
    }
    if (rawMicStreamRef.current) {
      rawMicStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.enabled = false;
        t.stop();
      });
      rawMicStreamRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.enabled = false;
        t.stop();
      });
      micStreamRef.current = null;
    }
  }, []);

  // Acquire mic with strict acoustic echo cancellation + close-device anti-feedback suppressor
  // (Screen share audio is NEVER routed through this pipeline — stays full-range stereo.)
  const acquireCleanMicStream = useCallback(async (): Promise<{ raw: MediaStream; processed: MediaStream; cleanup: () => void }> => {
    let raw: MediaStream;
    try {
      raw = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          // Avoid AGC boosting speaker bleed from nearby devices into a feedback howl
          autoGainControl: false,
          channelCount: 1,
          sampleRate: 48000,
          advanced: [
            { googEchoCancellation: true } as any,
            { googDAEchoCancellation: true } as any,
            { googNoiseSuppression: true } as any,
            { googHighpassFilter: true } as any,
            { googTypingNoiseDetection: true } as any,
            { googAutoGainControl: false } as any,
          ],
        } as MediaTrackConstraints,
        video: false,
      });
    } catch {
      try {
        raw = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
            channelCount: 1,
          },
          video: false,
        });
      } catch {
        try {
          raw = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
            video: false,
          });
        } catch {
          raw = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        }
      }
    }

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) {
        return { raw, processed: raw, cleanup: () => {} };
      }

      const ctx: AudioContext = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(raw);

      // Cut low-end speaker/table rumble that triggers echo loops
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 120;
      highpass.Q.value = 0.7;

      // Cut piercing high-frequency acoustic feedback band (>7.2kHz)
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 7200;
      lowpass.Q.value = 0.7;

      // Modest clean voice makeup gain (since AGC is off)
      const makeupGain = ctx.createGain();
      makeupGain.gain.value = 1.25;

      // Hard safety limiter prevents loud feedback screeches/clipping from ever leaving the mic
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.14;

      // Adaptive anti-howl & close-device echo ducking gain
      const gateGain = ctx.createGain();
      gateGain.gain.value = 1.0;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.35;

      const dest = ctx.createMediaStreamDestination();

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(analyser);
      lowpass.connect(makeupGain);
      makeupGain.connect(limiter);
      limiter.connect(gateGain);
      gateGain.connect(dest);

      const timeData = new Float32Array(analyser.fftSize);
      const freqData = new Uint8Array(analyser.frequencyBinCount);
      let howlHoldUntil = 0;

      const timer = window.setInterval(() => {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
          return;
        }
        analyser.getFloatTimeDomainData(timeData);
        analyser.getByteFrequencyData(freqData);

        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          sumSq += timeData[i] * timeData[i];
        }
        const rms = Math.sqrt(sumSq / timeData.length);

        // Detect narrowband acoustic feedback howl (one frequency bin drastically louder than average)
        let maxBin = 0;
        let sumBin = 0;
        // Skip lowest DC/rumble bins (0..4)
        const startBin = 4;
        for (let i = startBin; i < freqData.length; i++) {
          const v = freqData[i];
          if (v > maxBin) maxBin = v;
          sumBin += v;
        }
        const avgBin = sumBin / Math.max(1, freqData.length - startBin);
        const now = Date.now();
        const isHowlSpike = maxBin > 165 && avgBin > 4 && maxBin / avgBin > 9.5 && rms > 0.035;

        if (isHowlSpike) {
          howlHoldUntil = now + 450;
        }

        const remoteSpeaking = remoteSpeakingAnyRef.current;
        let targetGain = 1.0;

        if (now < howlHoldUntil) {
          // Immediately choke out any screeching feedback loop
          targetGain = 0.015;
        } else if (remoteSpeaking && rms < 0.055) {
          // Smoothly duck quiet nearby-speaker bleed when another device is speaking
          targetGain = 0.06;
        } else if (rms < 0.008) {
          // Soft noise floor gate so idle mics stay silent
          targetGain = 0.15;
        }

        const tau = targetGain < gateGain.gain.value ? 0.012 : 0.045;
        gateGain.gain.setTargetAtTime(targetGain, ctx.currentTime, tau);
      }, 40);

      const cleanup = () => {
        clearInterval(timer);
        try { source.disconnect(); } catch {}
        try { highpass.disconnect(); } catch {}
        try { lowpass.disconnect(); } catch {}
        try { analyser.disconnect(); } catch {}
        try { makeupGain.disconnect(); } catch {}
        try { limiter.disconnect(); } catch {}
        try { gateGain.disconnect(); } catch {}
        if (ctx.state !== 'closed') {
          ctx.close().catch(() => {});
        }
      };

      return { raw, processed: dest.stream, cleanup };
    } catch {
      return { raw, processed: raw, cleanup: () => {} };
    }
  }, []);

  const requestMicrophonePermission = useCallback(async () => {
    try {
      const { raw, processed, cleanup } = await acquireCleanMicStream();
      disposeMicPipeline();
      rawMicStreamRef.current = raw;
      micDspCleanupRef.current = cleanup;
      micStreamRef.current = processed;
      setLocalAudioStream(processed);
      setMicPermissionStatus('granted');
      setMicError(null);
      setIsMuted(false);
    } catch (error) {
      setMicPermissionStatus('denied');
      setMicError(error instanceof Error ? error.message : 'Microphone permission was denied.');
    }
  }, [acquireCleanMicStream, disposeMicPipeline]);
  const [isInVideo, setIsInVideo] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  
  const [localAudioStream, setLocalAudioStream] = useState<MediaStream | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [activeVideoStream, setActiveVideoStream] = useState<MediaStream | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const isSpeakingRef = useRef(false);

  const activePeers = useMemo(() => {
    if (!isInVideo && activeChannel !== 'video-general') return [];
    return chat.users.filter(u => 
      (u.current_channel === 'video-general' || u.current_channel === 'voice-general') && 
      u.id !== currentUser.id
    );
  }, [chat.users, currentUser.id, isInVideo, activeChannel]);

  const rtc = useWebRTC({
    currentUserId: currentUser.id,
    activeChannel: (isInVideo || activeChannel === 'video-general') ? 'video-general' : 'text-general',
    localAudioStream,
    cameraStream,
    screenStream,
    isMuted,
    peers: activePeers,
    sendRtcSignal,
    setRtcSignalHandler,
    setMediaHandlers,
  });

  const instantMedia = useInstantMediaRelay({
    currentUserId: currentUser.id,
    isInVideo,
    isVideoEnabled,
    isScreenSharing,
    isDeafened,
    cameraStream,
    screenStream,
    sendMediaPacket: chat.sendMediaPacket,
    setMediaPacketHandler: chat.setMediaPacketHandler,
    peers: activePeers,
    rtcConnectedPeerIds: rtc.connectedPeerIds,
  });

  const remoteCameraStreams = useMemo(() => {
    const merged: Record<string, MediaStream> = {
      ...instantMedia.remoteCameraStreams,
      ...rtc.remoteCameraStreams,
    };
    for (const p of activePeers) {
      if (p && p.has_video === false && merged[p.id]) {
        delete merged[p.id];
      }
    }
    return merged;
  }, [instantMedia.remoteCameraStreams, rtc.remoteCameraStreams, activePeers]);

  const remoteScreenStreams = useMemo(() => {
    const merged: Record<string, MediaStream> = {
      ...instantMedia.remoteScreenStreams,
      ...rtc.remoteScreenStreams,
    };
    for (const p of activePeers) {
      if (p && p.is_screen_sharing === false && merged[p.id]) {
        delete merged[p.id];
      }
    }
    return merged;
  }, [instantMedia.remoteScreenStreams, rtc.remoteScreenStreams, activePeers]);

  const remoteScreenAudioStreams = useMemo(() => {
    return {
      ...instantMedia.remoteScreenAudioStreams,
      ...rtc.remoteScreenAudioStreams,
    };
  }, [instantMedia.remoteScreenAudioStreams, rtc.remoteScreenAudioStreams]);

  // Track whether any remote peer is actively speaking for close-device anti-feedback ducking
  useEffect(() => {
    remoteSpeakingAnyRef.current = activePeers.some(
      (p) => Boolean(rtc.remoteSpeaking[p.id] || p.is_speaking)
    );
  }, [activePeers, rtc.remoteSpeaking]);

  // Sync isMuted and isDeafened to tracks and server without re-running on unrelated chat state ticks
  useEffect(() => {
    if (rawMicStreamRef.current) {
      rawMicStreamRef.current.getAudioTracks().forEach(t => t.enabled = !isMuted);
    }
    if (micStreamRef.current) {
      micStreamRef.current.getAudioTracks().forEach(t => t.enabled = !isMuted);
    }
    if (isInVideo) {
      updateUserRef.current({ is_muted: isMuted });
    }
  }, [isMuted, isInVideo]);

  useEffect(() => {
    if (isInVideo) {
      updateUserRef.current({ is_deafened: isDeafened });
    }
  }, [isDeafened, isInVideo]);

  // Real-time DSP Voice Activity Detection: instant speech onset with keyboard/click/transient rejection
  useEffect(() => {
    if (!localAudioStream || isMuted || isDeafened || !isInVideo) {
      if (isSpeakingRef.current) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        updateUserRef.current({ is_speaking: false });
      }
      return;
    }

    let audioCtx: AudioContext | null = null;
    let highpass: BiquadFilterNode | null = null;
    let analyser: AnalyserNode | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let timerId: number | null = null;

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      // Remove sub-vocal rumble (AC hum, desk thumps, breath plosives)
      highpass = audioCtx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 110;
      highpass.Q.value = 0.7;

      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.2;

      source = audioCtx.createMediaStreamSource(localAudioStream);
      source.connect(highpass);
      highpass.connect(analyser);

      const sampleRate = audioCtx.sampleRate || 48000;
      const binHz = sampleRate / analyser.fftSize;
      const freqData = new Float32Array(analyser.frequencyBinCount);
      const timeData = new Float32Array(analyser.fftSize);

      const binForHz = (hz: number) =>
        Math.max(1, Math.min(freqData.length - 1, Math.round(hz / binHz)));

      const lowStart = binForHz(80);
      const lowEnd = binForHz(180);
      const speechStart = binForHz(240);
      const speechEnd = binForHz(2900);
      const midVoiceStart = binForHz(300);
      const midVoiceEnd = binForHz(1400);
      const clickStart = binForHz(3600);
      const clickEnd = binForHz(11000);

      // Adaptive noise floor (tracks quiet background; adapts up very slowly)
      let noiseFloorRms = 0.008;
      let prevSpeechEnergy = 0;
      let consecutiveSpeechFrames = 0;
      let lastSpeechAt = 0;
      let clickLockoutUntil = 0;

      const linearBandEnergy = (from: number, to: number): number => {
        let sum = 0;
        let count = 0;
        for (let i = from; i <= to; i++) {
          // Convert dBFS (-100..0) to linear amplitude
          const db = freqData[i];
          const amp = db > -120 ? Math.pow(10, db / 20) : 0;
          sum += amp * amp;
          count++;
        }
        return count > 0 ? Math.sqrt(sum / count) : 0;
      };

      const checkSpeech = () => {
        if (!analyser || !audioCtx) return;
        if (audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
          return;
        }

        analyser.getFloatTimeDomainData(timeData);
        analyser.getFloatFrequencyData(freqData);

        let sumSq = 0;
        let peak = 0;
        let zeroCrossings = 0;
        let prevSample = timeData[0] || 0;
        for (let i = 0; i < timeData.length; i++) {
          const s = timeData[i];
          const abs = s < 0 ? -s : s;
          if (abs > peak) peak = abs;
          sumSq += s * s;
          if ((s >= 0 && prevSample < 0) || (s < 0 && prevSample >= 0)) {
            zeroCrossings++;
          }
          prevSample = s;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const zcr = zeroCrossings / timeData.length;
        const crestFactor = rms > 0.0001 ? peak / rms : 0;

        const lowEnergy = linearBandEnergy(lowStart, lowEnd);
        const speechEnergy = linearBandEnergy(speechStart, speechEnd);
        const midVoiceEnergy = linearBandEnergy(midVoiceStart, midVoiceEnd);
        const clickEnergy = linearBandEnergy(clickStart, clickEnd);
        const now = performance.now();

        // Detect sharp impulsive transients typical of mechanical keyboards, mouse clicks, and desk taps
        const suddenJump = prevSpeechEnergy > 0.0005 ? speechEnergy / prevSpeechEnergy : speechEnergy / 0.004;
        const clickDominant = clickEnergy > speechEnergy * 0.68 && midVoiceEnergy < speechEnergy * 0.72;
        const highCrestImpulse = crestFactor > 5.4 && suddenJump > 2.8;
        const broadbandClick = zcr > 0.24 && clickEnergy > midVoiceEnergy * 0.55;
        const isKeyboardOrTransient =
          clickDominant ||
          (highCrestImpulse && clickEnergy > midVoiceEnergy * 0.32) ||
          (broadbandClick && !isSpeakingRef.current);

        if (isKeyboardOrTransient && rms > noiseFloorRms * 1.6) {
          // Short blanking window keeps rapid typing from lighting up the speaking ring
          clickLockoutUntil = now + 130;
          consecutiveSpeechFrames = 0;
        }

        const speechFloor = Math.max(0.011, noiseFloorRms * 2.15);
        const hasEnoughVolume = rms > speechFloor && speechEnergy > 0.0065;
        const speechDominatesRumble = speechEnergy > lowEnergy * 0.75 || midVoiceEnergy > lowEnergy * 0.65;
        const speechDominatesClicks = speechEnergy > clickEnergy * 1.18 || (midVoiceEnergy > clickEnergy * 1.1 && zcr < 0.22);
        const speechZcrValid = zcr >= 0.012 && zcr <= 0.27;
        const sustainedVowelBody = midVoiceEnergy > 0.0038;

        const frameLooksLikeSpeech =
          now >= clickLockoutUntil &&
          hasEnoughVolume &&
          speechDominatesRumble &&
          speechDominatesClicks &&
          speechZcrValid &&
          sustainedVowelBody &&
          !isKeyboardOrTransient;

        // Smoothly update adaptive noise floor only when clearly not speaking
        if (!frameLooksLikeSpeech && !isSpeakingRef.current) {
          if (rms < noiseFloorRms) {
            noiseFloorRms = noiseFloorRms * 0.9 + rms * 0.1;
          } else if (rms < noiseFloorRms * 2.0 && !isKeyboardOrTransient) {
            noiseFloorRms = Math.min(0.028, noiseFloorRms * 0.992 + rms * 0.008);
          }
        }

        prevSpeechEnergy = prevSpeechEnergy * 0.35 + speechEnergy * 0.65;

        if (frameLooksLikeSpeech) {
          consecutiveSpeechFrames++;
          lastSpeechAt = now;
          // 2 consecutive 25ms frames (~50ms) = feels instant while rejecting single clicks/pops
          if (!isSpeakingRef.current && consecutiveSpeechFrames >= 2) {
            isSpeakingRef.current = true;
            setIsSpeaking(true);
            updateUserRef.current({ is_speaking: true });
          }
        } else {
          consecutiveSpeechFrames = 0;
          // 280ms natural hangover so brief gaps between words never flicker
          if (isSpeakingRef.current && now - lastSpeechAt >= 280) {
            isSpeakingRef.current = false;
            setIsSpeaking(false);
            updateUserRef.current({ is_speaking: false });
          }
        }
      };

      checkSpeech();
      timerId = window.setInterval(checkSpeech, 25);
    } catch (err) {
      console.warn('[useGlobalChat] VAD setup warning:', err);
    }

    return () => {
      if (timerId !== null) clearInterval(timerId);
      if (source) { try { source.disconnect(); } catch {} }
      if (highpass) { try { highpass.disconnect(); } catch {} }
      if (analyser) { try { analyser.disconnect(); } catch {} }
      if (audioCtx && audioCtx.state !== 'closed') { try { audioCtx.close(); } catch {} }
      if (isSpeakingRef.current) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        updateUserRef.current({ is_speaking: false });
      }
    };
  }, [localAudioStream, isMuted, isDeafened, isInVideo]);

  // Combine streams for activeVideoStream
  useEffect(() => {
    if (typeof MediaStream === 'undefined') {
      setActiveVideoStream(null);
      return;
    }
    const combined = new MediaStream();
    cameraStream?.getVideoTracks().forEach(t => combined.addTrack(t));
    screenStream?.getVideoTracks().forEach(t => combined.addTrack(t));
    setActiveVideoStream(combined);
  }, [cameraStream, screenStream]);

  const isJoiningVoiceRef = useRef(false);
  const isInVideoRef = useRef(isInVideo);
  isInVideoRef.current = isInVideo;

  const joinVoiceChannel = useCallback(async (withVideo: boolean = false) => {
    if (isJoiningVoiceRef.current || isInVideoRef.current) return;
    isJoiningVoiceRef.current = true;
    try {
      setMicError(null);
      setCameraError(null);

      // Immediately enter the voice room and broadcast presence so WebRTC ICE/SDP handshake starts at 0ms
      const nextChannel = 'video-general' as const;
      const nextActivity = 'In General Voice';
      isInVideoRef.current = true;
      setIsInVideo(true);
      setIsMuted(true);

      setCurrentUser(prev => ({
        ...prev,
        current_channel: nextChannel,
        activity: nextActivity,
        has_video: false,
        is_muted: true,
      }));

      updateUserRef.current({
        current_channel: nextChannel,
        activity: nextActivity,
        has_video: false,
        is_muted: true,
      });

      // Acquire microphone & optional camera concurrently without blocking initial WebRTC peer connection
      const micPromise = (async () => {
        let micBundle: { raw: MediaStream; processed: MediaStream; cleanup: () => void } | null = null;
        let micGranted = false;
        try {
          micBundle = await acquireCleanMicStream();
          micGranted = true;
          setMicPermissionStatus('granted');
          setIsMuted(false);
        } catch (micErr) {
          console.warn('[useGlobalChat] Microphone capture failed:', micErr);
          setMicError(micErr instanceof Error ? micErr.message : 'Microphone access was denied or no microphone is available.');
          setIsMuted(true);
          setMicPermissionStatus('denied');
        }

        if (!isInVideoRef.current) {
          micBundle?.cleanup();
          micBundle?.raw.getTracks().forEach((t) => t.stop());
          micBundle?.processed.getTracks().forEach((t) => t.stop());
          return false;
        }

        disposeMicPipeline();
        if (micBundle) {
          rawMicStreamRef.current = micBundle.raw;
          micDspCleanupRef.current = micBundle.cleanup;
          micStreamRef.current = micBundle.processed;
          setLocalAudioStream(micBundle.processed);
        } else {
          setLocalAudioStream(null);
        }
        setCurrentUser(prev => ({ ...prev, is_muted: !micGranted }));
        updateUserRef.current({ is_muted: !micGranted });
        return micGranted;
      })();

      const camPromise = withVideo
        ? (async () => {
            try {
              const videoStream = await acquireCameraStream();
              if (!isInVideoRef.current) {
                videoStream.getTracks().forEach((t) => t.stop());
                return;
              }
              cameraStreamRef.current = videoStream;
              setCameraStream(videoStream);
              setIsVideoEnabled(true);
              setCameraError(null);
              setCurrentUser(prev => ({ ...prev, has_video: true }));
              updateUserRef.current({ has_video: true });
              const camTrack = videoStream.getVideoTracks()[0];
              if (camTrack) {
                camTrack.onended = () => {
                  cameraStreamRef.current?.getTracks().forEach((track) => {
                    track.onended = null;
                    track.enabled = false;
                    track.stop();
                  });
                  cameraStreamRef.current = null;
                  setCameraStream(null);
                  setIsVideoEnabled(false);
                  setCurrentUser((prev) => ({ ...prev, has_video: false }));
                  updateUserRef.current({ has_video: false });
                };
              }
            } catch (camErr) {
              setCameraError(camErr instanceof Error ? camErr.message : 'Camera access was denied or no camera is available.');
              console.warn('[useGlobalChat] Camera error:', camErr);
            }
          })()
        : Promise.resolve();

      await Promise.all([micPromise, camPromise]);
    } finally {
      isJoiningVoiceRef.current = false;
    }
  }, [acquireCameraStream, acquireCleanMicStream, disposeMicPipeline]);

  const stopVoiceChannel = useCallback(() => {
    disposeMicPipeline();
    [micStreamRef, cameraStreamRef, screenStreamRef].forEach(ref => {
      if (ref.current) {
        ref.current.getTracks().forEach(t => {
          t.onended = null;
          t.enabled = false;
          t.stop();
        });
        ref.current = null;
      }
    });
    cameraStream?.getTracks().forEach(t => {
      t.onended = null;
      t.enabled = false;
      t.stop();
    });
    localAudioStream?.getTracks().forEach(t => {
      t.onended = null;
      t.enabled = false;
      t.stop();
    });
    screenStream?.getTracks().forEach(t => {
      t.onended = null;
      t.enabled = false;
      t.stop();
    });
    isJoiningVoiceRef.current = false;
    isInVideoRef.current = false;
    setLocalAudioStream(null);
    setCameraStream(null);
    setScreenStream(null);
    setIsInVideo(false);
    setIsVideoEnabled(false);
    setIsScreenSharing(false);
    setCameraError(null);
    setScreenShareError(null);

    const nextChannel = 'text-general' as any;
    const nextActivity = 'Browsing Games';

    setCurrentUser(prev => ({
      ...prev,
      current_channel: nextChannel,
      activity: nextActivity,
      has_video: false,
      is_screen_sharing: false,
    }));

    updateUserRef.current({
      current_channel: nextChannel,
      activity: nextActivity,
      has_video: false,
      is_screen_sharing: false,
    });
  }, [cameraStream, localAudioStream, screenStream, disposeMicPipeline]);

  useEffect(() => {
    return () => {
      disposeMicPipeline();
    };
  }, [disposeMicPipeline]);

  const presenceChannel = (currentUser as any).current_channel;
  useEffect(() => {
    if (isInVideo && presenceChannel !== 'video-general') {
      setCurrentUser(prev => ({ ...prev, current_channel: 'video-general' }));
      updateUserRef.current({ current_channel: 'video-general' });
    }
  }, [isInVideo, presenceChannel]);

  const toggleCamera = useCallback(async () => {
    if (isVideoEnabled) {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach(t => {
          t.onended = null;
          t.enabled = false;
          t.stop();
        });
        cameraStreamRef.current = null;
      }
      if (cameraStream) {
        cameraStream.getTracks().forEach(t => {
          t.onended = null;
          t.enabled = false;
          t.stop();
        });
      }
      setCameraStream(null);
      setIsVideoEnabled(false);
      setCameraError(null);
      setCurrentUser(prev => ({ ...prev, has_video: false }));
      updateUserRef.current({ has_video: false });
    } else {
      setCameraError(null);
      try {
        const stream = await acquireCameraStream();
        cameraStreamRef.current = stream;
        setCameraStream(stream);
        setIsVideoEnabled(true);
        setCurrentUser(prev => ({ ...prev, has_video: true }));
        updateUserRef.current({ has_video: true });
        const camTrack = stream.getVideoTracks()[0];
        if (camTrack) {
          camTrack.onended = () => {
            cameraStreamRef.current?.getTracks().forEach((track) => {
              track.onended = null;
              track.enabled = false;
              track.stop();
            });
            cameraStreamRef.current = null;
            setCameraStream(null);
            setIsVideoEnabled(false);
            setCurrentUser((prev) => ({ ...prev, has_video: false }));
            updateUserRef.current({ has_video: false });
          };
        }
      } catch (err) {
        setCameraError(err instanceof Error ? err.message : 'Camera access was denied or no camera is available.');
        console.error('Failed to toggle camera:', err);
      }
    }
  }, [isVideoEnabled, cameraStream, acquireCameraStream]);

  const isSharingRef = useRef(false);

  const toggleScreenShare = useCallback(async () => {
    if (isSharingRef.current) return;
    isSharingRef.current = true;

    try {
      if (isScreenSharing) {
        if (screenStreamRef.current) {
          screenStreamRef.current.getTracks().forEach(t => {
            t.onended = null;
            t.enabled = false;
            t.stop();
          });
          screenStreamRef.current = null;
        }
        if (screenStream) {
          screenStream.getTracks().forEach(t => {
            t.onended = null;
            t.enabled = false;
            t.stop();
          });
        }
        setScreenStream(null);
        setIsScreenSharing(false);
        setScreenShareError(null);
        setCurrentUser(prev => ({ ...prev, is_screen_sharing: false }));
        updateUserRef.current({ is_screen_sharing: false });
      } else {
        setScreenShareError(null);
        try {
          if (!navigator.mediaDevices?.getDisplayMedia) {
            throw new Error('Screen sharing is not supported by this browser.');
          }
          let stream: MediaStream;
          try {
            stream = await navigator.mediaDevices.getDisplayMedia({
              video: {
                width: { ideal: 1920, max: 1920 },
                height: { ideal: 1080, max: 1080 },
                frameRate: { ideal: 60, min: 30, max: 60 },
              },
              audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                channelCount: 2,
                sampleRate: 48000,
              } as any,
              systemAudio: 'include',
              surfaceSwitching: 'include',
              selfBrowserSurface: 'exclude',
            } as DisplayMediaStreamOptions & {
              systemAudio?: 'include' | 'exclude';
              surfaceSwitching?: 'include' | 'exclude';
              selfBrowserSurface?: 'include' | 'exclude';
            });
          } catch (primaryErr: any) {
            if (primaryErr?.name === 'NotAllowedError' || primaryErr?.name === 'AbortError') {
              throw primaryErr;
            }
            stream = await navigator.mediaDevices.getDisplayMedia({
              video: { frameRate: { ideal: 60 } },
              audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
              } as any,
              systemAudio: 'include',
            } as DisplayMediaStreamOptions & { systemAudio?: 'include' });
          }

          screenStreamRef.current = stream;
          const screenVideoTrack = stream.getVideoTracks()[0];
          if (screenVideoTrack) {
            try {
              if ('contentHint' in screenVideoTrack) screenVideoTrack.contentHint = 'motion';
            } catch {}
            screenVideoTrack.applyConstraints({ frameRate: { ideal: 60, max: 60 } }).catch(() => {});
          }
          stream.getAudioTracks().forEach((audioTrack) => {
            try {
              if ('contentHint' in audioTrack) audioTrack.contentHint = 'music';
            } catch {}
            audioTrack
              .applyConstraints({
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                channelCount: 2,
                sampleRate: 48000,
              })
              .catch(() => {});
          });

          setScreenStream(stream);
          setIsScreenSharing(true);
          setCurrentUser(prev => ({ ...prev, is_screen_sharing: true }));
          updateUserRef.current({ is_screen_sharing: true });
          if (screenVideoTrack) {
            screenVideoTrack.onended = () => {
              screenStreamRef.current?.getTracks().forEach(track => {
                track.onended = null;
                track.enabled = false;
                track.stop();
              });
              screenStreamRef.current = null;
              setScreenStream(null);
              setIsScreenSharing(false);
              setScreenShareError(null);
              setCurrentUser(prev => ({ ...prev, is_screen_sharing: false }));
              updateUserRef.current({ is_screen_sharing: false });
            };
          }
          if (stream.getAudioTracks().length === 0) {
            setScreenShareError('Your browser did not capture tab/system audio. Choose a browser tab and enable “Share tab audio” in the share picker.');
          }
        } catch (err: any) {
          const message = err instanceof Error ? err.message : 'Screen share could not start.';
          if (err?.name !== 'NotAllowedError' && err?.name !== 'AbortError') {
            console.error('Failed to toggle screen share:', err);
            setScreenShareError(message);
          }
          if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(track => {
              track.onended = null;
              track.enabled = false;
              track.stop();
            });
            screenStreamRef.current = null;
          }
          setScreenStream(null);
          setIsScreenSharing(false);
          setCurrentUser(prev => ({ ...prev, is_screen_sharing: false }));
          updateUserRef.current({ is_screen_sharing: false });
        }
      }
    } finally {
      isSharingRef.current = false;
    }
  }, [isScreenSharing, screenStream]);

  return useMemo(
    () => ({
      currentUser,
      setCurrentUser,
      activeNotification,
      dismissNotification,

      // Voice/Video Shared States
      isInVideo,
      isVideoEnabled,
      isScreenSharing,
      isSpeaking,
      is_speaking: isSpeaking,
      isMuted,
      setIsMuted,
      isDeafened,
      setIsDeafened,
      localAudioStream,
      cameraStream,
      screenStream,
      activeVideoStream,
      micError,
      cameraError,
      screenShareError,
      setMicError,
      setCameraError,
      setScreenShareError,
      micPermissionStatus,
      ...rtc,
      remoteCameraStreams,
      remoteScreenStreams,
      remoteScreenAudioStreams,
      peerOrientations: instantMedia.peerOrientations,
      joinVoiceChannel,
      stopVoiceChannel,
      toggleCamera,
      toggleScreenShare,

      activeChannel,
      setActiveChannel,

      ...chat,
    }),
    [
      currentUser,
      activeNotification,
      dismissNotification,
      isInVideo,
      isVideoEnabled,
      isScreenSharing,
      isSpeaking,
      isMuted,
      isDeafened,
      localAudioStream,
      cameraStream,
      screenStream,
      activeVideoStream,
      micError,
      cameraError,
      screenShareError,
      micPermissionStatus,
      requestMicrophonePermission,
      rtc,
      remoteCameraStreams,
      remoteScreenStreams,
      remoteScreenAudioStreams,
      instantMedia.peerOrientations,
      joinVoiceChannel,
      stopVoiceChannel,
      toggleCamera,
      toggleScreenShare,
      activeChannel,
      chat,
    ]
  );
}
