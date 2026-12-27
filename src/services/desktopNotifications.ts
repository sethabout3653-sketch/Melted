import { useEffect, useState } from 'react';
import type { FriendRequestItem } from './friendsService';

export type DesktopNotificationKind =
  | 'chat'
  | 'dm'
  | 'friend_request'
  | 'friend_accepted'
  | 'channel_cleared'
  | 'announcement'
  | 'silent_notice'
  | 'moderation'
  | 'system'
  | 'download';

export type DesktopNotificationTone = 'default' | 'info' | 'success' | 'warning' | 'urgent';

export interface DesktopNotificationItem {
  id: string;
  kind: DesktopNotificationKind;
  tone?: DesktopNotificationTone;
  title: string;
  subtitle?: string;
  message: string;
  senderName?: string;
  avatarColor?: string;
  avatarUrl?: string;
  attachmentType?: string;
  attachmentName?: string;
  channelId?: string;
  friendRequest?: FriendRequestItem;
  dmChannelId?: string;
  downloadInfo?: { folderId: string; entryId: string };
  createdAt: number;
  /** 0 / undefined = stays visible until user acts or dismisses */
  durationMs?: number;
  actionState?: 'accepted' | 'declined' | null;
  silent?: boolean;
}

type Listener = (items: DesktopNotificationItem[]) => void;

const MAX_STACK_ITEMS = 6;
let items: DesktopNotificationItem[] = [];
const listeners = new Set<Listener>();
const recentlyShownIds = new Map<string, number>();

function emit() {
  const snapshot = [...items];
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {}
  });
}

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockAttached = false;

function ensureNotificationAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }

  if (!audioUnlockAttached) {
    audioUnlockAttached = true;
    const unlock = () => {
      try {
        if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
          sharedAudioCtx.resume().catch(() => {});
        }
      } catch {}
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  return sharedAudioCtx;
}

if (typeof window !== 'undefined') {
  ensureNotificationAudioCtx();
}

export function playDesktopNotificationChime(): void {
  try {
    const ctx = ensureNotificationAudioCtx();
    if (!ctx) return;

    const triggerChime = () => {
      const now = ctx.currentTime + 0.015;

      // Soft limiter + master gain boosted +0.3 louder (0.55 base + 0.30 boost = 0.85 normalized gain; pre-compressor 1.3x)
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, now);
      compressor.knee.setValueAtTime(12, now);
      compressor.ratio.setValueAtTime(6, now);
      compressor.attack.setValueAtTime(0.003, now);
      compressor.release.setValueAtTime(0.18, now);

      const masterGain = ctx.createGain();
      // Turned up +0.3 more for crisp, unmistakable desktop notification presence
      masterGain.gain.setValueAtTime(0.85, now);

      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.setValueAtTime(5200, now);
      warmFilter.Q.setValueAtTime(0.7, now);

      warmFilter.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      const playBellVoice = (
        freq: number,
        startOffset: number,
        level: number,
        decaySec: number,
        shimmerMix = 0.24
      ) => {
        const start = now + startOffset;

        // Warm fundamental sine
        const oscMain = ctx.createOscillator();
        const gMain = ctx.createGain();
        oscMain.type = 'sine';
        oscMain.frequency.setValueAtTime(freq, start);
        gMain.gain.setValueAtTime(0.0001, start);
        gMain.gain.linearRampToValueAtTime(level, start + 0.009);
        gMain.gain.exponentialRampToValueAtTime(level * 0.36, start + 0.14);
        gMain.gain.exponentialRampToValueAtTime(0.0001, start + decaySec);
        oscMain.connect(gMain);
        gMain.connect(warmFilter);
        oscMain.start(start);
        oscMain.stop(start + decaySec + 0.02);

        // Octave bell partial for glass/chime clarity
        const oscOct = ctx.createOscillator();
        const gOct = ctx.createGain();
        oscOct.type = 'triangle';
        oscOct.frequency.setValueAtTime(freq * 2, start);
        gOct.gain.setValueAtTime(0.0001, start);
        gOct.gain.linearRampToValueAtTime(level * shimmerMix, start + 0.006);
        gOct.gain.exponentialRampToValueAtTime(0.0001, start + decaySec * 0.58);
        oscOct.connect(gOct);
        gOct.connect(warmFilter);
        oscOct.start(start);
        oscOct.stop(start + decaySec * 0.62);
      };

      // Note 1: warm D5 chime pluck + subtle fifth support
      playBellVoice(587.33, 0.0, 0.52, 0.85, 0.2);
      playBellVoice(880.0, 0.008, 0.24, 0.72, 0.16);

      // Note 2 (~130ms later): bright uplifting fifth/octave resolution (A5 + D6 shimmer)
      playBellVoice(880.0, 0.13, 0.62, 1.35, 0.26);
      playBellVoice(1174.66, 0.138, 0.42, 1.45, 0.18);
    };

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(triggerChime)
        .catch(() => {});
    } else {
      triggerChime();
    }
  } catch {}
}

export function sendBrowserSystemNotification(title: string, body: string, tag?: string): void {
  try {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    const notif = new Notification(title, {
      body,
      icon: '/apple-touch-icon.png',
      tag,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {}
      notif.close();
    };
  } catch {}
}

export function pushDesktopNotification(
  input: Omit<DesktopNotificationItem, 'createdAt'> & { createdAt?: number; forceBrowserNotify?: boolean }
): string {
  const now = Date.now();
  const id = input.id || `dn-${now}-${Math.random().toString(36).slice(2, 7)}`;

  // Suppress accidental duplicate bursts with identical IDs within 15 seconds unless updating
  const prevShownAt = recentlyShownIds.get(id);
  const existingIdx = items.findIndex((item) => item.id === id);
  if (existingIdx === -1 && prevShownAt && now - prevShownAt < 15000) {
    return id;
  }
  recentlyShownIds.set(id, now);
  if (recentlyShownIds.size > 200) {
    const firstKey = recentlyShownIds.keys().next().value;
    if (firstKey) recentlyShownIds.delete(firstKey);
  }

  const nextItem: DesktopNotificationItem = {
    ...input,
    id,
    createdAt: input.createdAt || now,
  };

  if (existingIdx >= 0) {
    const updated = [...items];
    updated[existingIdx] = { ...updated[existingIdx], ...nextItem };
    items = updated;
    emit();
    return id;
  }

  items = [nextItem, ...items].slice(0, MAX_STACK_ITEMS);
  emit();

  if (!input.silent) {
    playDesktopNotificationChime();
  }

  if (
    typeof document !== 'undefined' &&
    (document.hidden || input.forceBrowserNotify)
  ) {
    sendBrowserSystemNotification(
      input.subtitle ? `${input.title} · ${input.subtitle}` : input.title,
      input.message,
      id
    );
  }

  return id;
}

export function updateDesktopNotification(
  id: string,
  patch: Partial<DesktopNotificationItem>
): void {
  const idx = items.findIndex((item) => item.id === id);
  if (idx === -1) return;
  const next = [...items];
  next[idx] = { ...next[idx], ...patch };
  items = next;
  emit();
}

export function dismissDesktopNotification(id: string): void {
  if (!items.some((item) => item.id === id)) return;
  items = items.filter((item) => item.id !== id);
  emit();
}

export function dismissDesktopNotificationsByPrefix(prefix: string): void {
  const filtered = items.filter((item) => !item.id.startsWith(prefix));
  if (filtered.length !== items.length) {
    items = filtered;
    emit();
  }
}

export function clearAllDesktopNotifications(): void {
  if (items.length === 0) return;
  items = [];
  emit();
}

export function getDesktopNotifications(): DesktopNotificationItem[] {
  return items;
}

export function useDesktopNotifications(): DesktopNotificationItem[] {
  const [list, setList] = useState<DesktopNotificationItem[]>(() => items);

  useEffect(() => {
    setList(items);
    listeners.add(setList);
    return () => {
      listeners.delete(setList);
    };
  }, []);

  return list;
}
