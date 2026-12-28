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

const NOTIFICATION_SOUND_URL = '/api/sounds/myinstants/notification';
let notificationAudioBuffer: AudioBuffer | null = null;
let notificationBufferPromise: Promise<AudioBuffer | null> | null = null;
let notificationFallbackAudio: HTMLAudioElement | null = null;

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

function loadWindows10NotificationBuffer(): Promise<AudioBuffer | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (notificationAudioBuffer) return Promise.resolve(notificationAudioBuffer);
  if (notificationBufferPromise) return notificationBufferPromise;

  notificationBufferPromise = (async () => {
    try {
      const ctx = ensureNotificationAudioCtx();
      if (!ctx) return null;
      const resp = await fetch(NOTIFICATION_SOUND_URL, { cache: 'force-cache' });
      if (!resp.ok) return null;
      const raw = await resp.arrayBuffer();
      const decoded = await ctx.decodeAudioData(raw.slice(0));
      notificationAudioBuffer = decoded;
      return decoded;
    } catch {
      notificationBufferPromise = null;
      return null;
    }
  })();

  return notificationBufferPromise;
}

function preloadWindows10NotificationAudio(): void {
  if (typeof window === 'undefined') return;
  if (!notificationFallbackAudio) {
    const el = new Audio(NOTIFICATION_SOUND_URL);
    el.preload = 'auto';
    el.volume = 0.85;
    notificationFallbackAudio = el;
  }
  void loadWindows10NotificationBuffer();
}

if (typeof window !== 'undefined') {
  ensureNotificationAudioCtx();
  preloadWindows10NotificationAudio();
}

function playFallbackBellChime(ctx: AudioContext): void {
  try {
    const now = ctx.currentTime + 0.015;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.65, now);
    masterGain.connect(ctx.destination);

    const playTone = (freq: number, offset: number, duration: number) => {
      const start = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.5, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    playTone(587.33, 0, 0.55);
    playTone(880, 0.12, 0.85);
  } catch {}
}

export function playDesktopNotificationChime(): void {
  try {
    const ctx = ensureNotificationAudioCtx();

    const playViaElement = () => {
      try {
        const el = new Audio(NOTIFICATION_SOUND_URL);
        el.volume = 0.85;
        el.play().catch(() => {
          if (ctx) playFallbackBellChime(ctx);
        });
      } catch {
        if (ctx) playFallbackBellChime(ctx);
      }
    };

    if (!ctx) {
      playViaElement();
      return;
    }

    const playBuffer = (buffer: AudioBuffer) => {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.85, ctx.currentTime);
      src.buffer = buffer;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
    };

    const trigger = async () => {
      if (notificationAudioBuffer) {
        playBuffer(notificationAudioBuffer);
        return;
      }
      const loaded = await loadWindows10NotificationBuffer();
      if (loaded) {
        playBuffer(loaded);
      } else {
        playViaElement();
      }
    };

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          void trigger();
        })
        .catch(() => {
          playViaElement();
        });
    } else {
      void trigger();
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
