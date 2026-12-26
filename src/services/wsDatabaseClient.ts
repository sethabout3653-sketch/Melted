import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { DbUser, DbMessage } from '../server/wsDatabase';
import { io, Socket } from 'socket.io-client';
import { db, auth } from './firebase';
import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  getDocFromServer,
  writeBatch,
} from 'firebase/firestore';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null, shouldThrow = false) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (shouldThrow) {
    throw new Error(JSON.stringify(errInfo));
  }
}

export interface RtcSignalPayload {
  fromUserId: string;
  targetUserId: string;
  signal: any;
}

function deduplicateUsers(users: DbUser[], currentUserId?: string): DbUser[] {
  const map = new Map<string, DbUser>();
  users.forEach((u) => {
    if (!u || !u.id) return;
    const existing = map.get(u.id);
    if (!existing || (u.updated_at || 0) >= (existing.updated_at || 0)) {
      map.set(u.id, u);
    }
  });
  const list = Array.from(map.values());
  return list.sort((a, b) => {
    if (currentUserId) {
      if (a.id === currentUserId) return -1;
      if (b.id === currentUserId) return 1;
    }
    const nameA = (a.username || '').toLowerCase();
    const nameB = (b.username || '').toLowerCase();
    if (nameA !== nameB) {
      return nameA.localeCompare(nameB);
    }
    return (a.id || '').localeCompare(b.id || '');
  });
}

/**
 * Recursively removes all undefined values from an object to ensure Firebase compatibility.
 */
function cleanData<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') return obj;
  const result: any = Array.isArray(obj) ? [] : {};
  Object.keys(obj as any).forEach((key) => {
    const value = (obj as any)[key];
    if (value === undefined) return;
    if (value !== null && typeof value === 'object') {
      result[key] = cleanData(value);
    } else {
      result[key] = value;
    }
  });
  return result as T;
}

function toPersistedMessage(msg: DbMessage): DbMessage {
  const { is_uploading, upload_progress, upload_error, ...rest } = msg;
  void is_uploading;
  void upload_progress;
  void upload_error;
  return rest;
}

const IS_CLIENT_PERF_LITE =
  typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
const MAX_CHAT_MESSAGES_CLIENT = IS_CLIENT_PERF_LITE ? 90 : 300;
const FIRESTORE_SNAPSHOT_LIMIT = IS_CLIENT_PERF_LITE ? 60 : 200;

function mergeMessages(
  existing: DbMessage[],
  incoming: DbMessage[],
  deletedIds?: Set<string>
): DbMessage[] {
  const map = new Map<string, DbMessage>();

  existing.forEach((m) => {
    if (m && m.id && (!deletedIds || !deletedIds.has(m.id))) {
      map.set(m.id, m);
    }
  });

  incoming.forEach((m) => {
    if (m && m.id && (!deletedIds || !deletedIds.has(m.id))) {
      map.set(m.id, m);
    }
  });

  const sorted = Array.from(map.values()).sort((a, b) => (a.created_at || 0) - (b.created_at || 0));
  return sorted.length > MAX_CHAT_MESSAGES_CLIENT
    ? sorted.slice(sorted.length - MAX_CHAT_MESSAGES_CLIENT)
    : sorted;
}

function resolveApiUrl(path: string): string {
  const backendUrl = String((import.meta as any).env?.VITE_BACKEND_URL || '').trim();
  if (!backendUrl) return path;
  return new URL(path, `${backendUrl.replace(/\/+$/, '')}/`).toString();
}

function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof input === 'string' && input.startsWith('/api/')) {
    input = resolveApiUrl(input);
  }
  return globalThis['fetch'](input, init);
}

export function resolveWebSocketUrl(): string {
  try {
    if (typeof window !== 'undefined' && window.location) {
      const params = new URLSearchParams(window.location.search);
      const queryWs = params.get('ws') || params.get('server');
      if (queryWs) {
        if (queryWs.startsWith('ws://') || queryWs.startsWith('wss://')) {
          return queryWs.endsWith('/ws-db') ? queryWs : `${queryWs.replace(/\/$/, '')}/ws-db`;
        }
        const proto = queryWs.startsWith('https://') ? 'wss:' : 'ws:';
        const clean = queryWs.replace(/^https?:\/\//, '').replace(/\/$/, '');
        return `${proto}//${clean}/ws-db`;
      }

      const storedWs =
        localStorage.getItem('frosthub_ws_url') ||
        localStorage.getItem('frosthub_server_url') ||
        localStorage.getItem('frosthub_backend_url');
      if (storedWs) {
        if (storedWs.startsWith('ws://') || storedWs.startsWith('wss://')) {
          return storedWs.endsWith('/ws-db') ? storedWs : `${storedWs.replace(/\/$/, '')}/ws-db`;
        }
        const proto = storedWs.startsWith('https://') ? 'wss:' : 'ws:';
        const clean = storedWs.replace(/^https?:\/\//, '').replace(/\/$/, '');
        return `${proto}//${clean}/ws-db`;
      }
    }

    const customWsUrl = (import.meta as any).env?.VITE_WS_URL;
    if (customWsUrl) {
      return customWsUrl.endsWith('/ws-db') ? customWsUrl : `${customWsUrl.replace(/\/$/, '')}/ws-db`;
    }

    const customBackendUrl = (import.meta as any).env?.VITE_BACKEND_URL;
    if (customBackendUrl) {
      const cleanBackend = customBackendUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
      const wsProto = customBackendUrl.startsWith('https') ? 'wss:' : 'ws:';
      return `${wsProto}//${cleanBackend}/ws-db`;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const roomParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('room') : null;
    const base = `${protocol}//${window.location.host}/ws-db`;
    return roomParam ? `${base}?room=${encodeURIComponent(roomParam)}` : base;
  } catch {
    return 'ws://localhost:3000/ws-db';
  }
}

export function resolveSocketOrigin(): string {
  return resolveWebSocketUrl().replace(/\/ws-db\/?$/, '').replace(/^ws/, 'http');
}

export function useWebSocketDatabase(currentUser: {
  id: string;
  username: string;
  avatar_color: string;
  avatar_url?: string;
  current_channel?: string;
  activity?: string;
}) {
  const [users, setUsers] = useState<DbUser[]>([]);
  const serverUsersRef = useRef<DbUser[]>([]);
  // Chat messages live in Firebase Firestore and are relayed live via WebSockets (no localStorage message store)
  const [messages, setMessages] = useState<DbMessage[]>([]);
  const [isWsConnected, setIsWsConnected] = useState(false);
  const [isHttpSyncActive, setIsHttpSyncActive] = useState(false);
  const [isFirebaseActive, setIsFirebaseActive] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const rawWsRef = useRef<WebSocket | null>(null);
  const wsReconnectTimerRef = useRef<any>(null);
  const wsFallbackTimerRef = useRef<any>(null);
  const wsRetryCountRef = useRef<number>(0);
  const isUnmountedRef = useRef<boolean>(false);
  const pingIntervalRef = useRef<any>(null);
  const httpSyncIntervalRef = useRef<any>(null);
  const outgoingQueueRef = useRef<any[]>([]);
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const pendingUploadAbortsRef = useRef<Map<string, () => void>>(new Map());
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const processedRtcSignalsRef = useRef<Set<string>>(new Set());
  const sessionBootTimeRef = useRef<number>(Date.now());
  const lastHttpSyncAtRef = useRef<number>(0);
  const lastWsRxAtRef = useRef<number>(Date.now());
  const lastUsersVersionRef = useRef<number>(-1);
  const lastJoinEventAtRef = useRef<Map<string, number>>(new Map());

  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const activeUserStateRef = useRef<DbUser>({
    id: currentUser.id,
    username: currentUser.username,
    avatar_color: currentUser.avatar_color || '#0066ff',
    avatar_url: currentUser.avatar_url || '',
    current_channel: (currentUser as any).current_channel || 'text-general',
    activity: currentUser.activity || '',
    is_speaking: false,
    is_muted: false,
    is_deafened: false,
    has_video: false,
    is_screen_sharing: false,
    is_hand_raised: false,
    updated_at: Date.now(),
  });

  const lastRegisteredUserIdRef = useRef<string>(currentUser.id);
  const replacedUserIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const prevId = lastRegisteredUserIdRef.current;
    const nextId = currentUser.id;
    Object.assign(activeUserStateRef.current, {
      id: nextId,
      username: currentUser.username,
      avatar_color: currentUser.avatar_color || '#0066ff',
      avatar_url: currentUser.avatar_url || '',
    });

    if (prevId && nextId && prevId !== nextId) {
      replacedUserIdsRef.current.add(prevId);
      replacedUserIdsRef.current.delete(nextId);
      lastRegisteredUserIdRef.current = nextId;

      serverUsersRef.current = serverUsersRef.current.filter((u) => u && u.id !== prevId);

      try {
        if (rawWsRef.current && rawWsRef.current.readyState === WebSocket.OPEN) {
          rawWsRef.current.send(JSON.stringify({ type: 'USER_DISCONNECT', userId: prevId }));
        }
        if (socketRef.current?.connected) {
          socketRef.current.emit('message', { type: 'USER_DISCONNECT', userId: prevId });
        }
        apiFetch('/api/ws-db/leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: prevId }),
          keepalive: true,
        }).catch(() => {});
      } catch {}

      const me = { ...activeUserStateRef.current };
      const others = serverUsersRef.current.filter(
        (u) => u && u.id !== me.id && !replacedUserIdsRef.current.has(u.id)
      );
      const next = deduplicateUsers([me, ...others], me.id);
      setUsers(next);
      broadcastChannelRef.current?.postMessage({ type: 'SYNC_USERS', users: next });
    } else if (nextId) {
      replacedUserIdsRef.current.delete(nextId);
      lastRegisteredUserIdRef.current = nextId;
    }
  }, [currentUser.id, currentUser.username, currentUser.avatar_color, currentUser.avatar_url]);

  const publishUsers = useCallback(() => {
    const me = { ...activeUserStateRef.current };
    const others = serverUsersRef.current.filter(
      (u) => u && u.id !== me.id && !replacedUserIdsRef.current.has(u.id)
    );
    const next = deduplicateUsers([me, ...others], me.id);
    setUsers((prev) => {
      if (prev.length === next.length) {
        let same = true;
        for (let i = 0; i < next.length; i++) {
          const a = prev[i];
          const b = next[i];
          if (
            !a ||
            !b ||
            a.id !== b.id ||
            a.username !== b.username ||
            a.avatar_url !== b.avatar_url ||
            a.avatar_color !== b.avatar_color ||
            a.current_channel !== b.current_channel ||
            a.activity !== b.activity ||
            Boolean(a.is_speaking) !== Boolean(b.is_speaking) ||
            Boolean(a.is_muted) !== Boolean(b.is_muted) ||
            Boolean(a.is_deafened) !== Boolean(b.is_deafened) ||
            Boolean(a.has_video) !== Boolean(b.has_video) ||
            Boolean(a.is_screen_sharing) !== Boolean(b.is_screen_sharing)
          ) {
            same = false;
            break;
          }
        }
        if (same) return prev;
      }
      return next;
    });
    return next;
  }, []);

  const applyServerUsers = useCallback(
    (incoming: DbUser[], version?: number, forceReset = false) => {
      if (!Array.isArray(incoming)) return;
      if (typeof version === 'number') {
        if (!forceReset && version < lastUsersVersionRef.current) {
          return;
        }
        lastUsersVersionRef.current = version;
      }
      serverUsersRef.current = incoming;
      publishUsers();
    },
    [publishUsers]
  );

  // --- Firebase Listeners (ONLY saves & syncs persisted chat messages and deletions) ---
  useEffect(() => {
    let unsubscribeMessages: (() => void) | null = null;
    let unsubscribeDeletions: (() => void) | null = null;
    let cancelled = false;

    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
      }
    };

    const setupFirebase = () => {
      try {
        void testConnection();
        if (cancelled) return;
        setIsFirebaseActive(true);

        // 1. Messages (Authoritative chat persistence across all channels with 0ms cache-latency compensation)
        const msgQuery = query(collection(db, 'messages'), orderBy('created_at', 'desc'), limit(FIRESTORE_SNAPSHOT_LIMIT));
        unsubscribeMessages = onSnapshot(
          msgQuery,
          { includeMetadataChanges: !IS_CLIENT_PERF_LITE },
          (snapshot) => {
            const incoming: DbMessage[] = [];
            let oldestCreatedAt = Infinity;
            snapshot.forEach((msgDoc) => {
              const data = msgDoc.data() as DbMessage;
              incoming.push(data);
              const ts = Number(data?.created_at || 0);
              if (ts > 0 && ts < oldestCreatedAt) oldestCreatedAt = ts;
            });

            // Only treat a removed doc as deleted if it was inside the active top window
            // (prevents old messages sliding off the tail from being falsely added to deletedIdsRef)
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'removed') {
                const removedData = change.doc.data() as Partial<DbMessage>;
                const removedTs = Number(removedData?.created_at || 0);
                if (snapshot.size < FIRESTORE_SNAPSHOT_LIMIT || (removedTs > 0 && removedTs >= oldestCreatedAt)) {
                  deletedIdsRef.current.add(change.doc.id);
                }
              }
            });

            setMessages((prev) => mergeMessages(prev, incoming.reverse(), deletedIdsRef.current));
          },
          (err) => {
            setIsFirebaseActive(false);
            handleFirestoreError(err, OperationType.GET, 'messages', false);
          }
        );

        // 2. Shared Tombstones (Bounded recent deletions sync with 0ms metadata change)
        const deletionsQuery = query(collection(db, 'deletions'), orderBy('deleted_at', 'desc'), limit(FIRESTORE_SNAPSHOT_LIMIT));
        unsubscribeDeletions = onSnapshot(
          deletionsQuery,
          { includeMetadataChanges: !IS_CLIENT_PERF_LITE },
          (snapshot) => {
            const newlyDeleted: string[] = [];
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'added') {
                const deletionId = change.doc.id;
                if (!deletedIdsRef.current.has(deletionId)) {
                  deletedIdsRef.current.add(deletionId);
                  newlyDeleted.push(deletionId);
                }
              }
            });
            if (newlyDeleted.length > 0) {
              setMessages((prev) => prev.filter((m) => !deletedIdsRef.current.has(m.id)));
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, 'deletions', false);
          }
        );

      } catch (err) {
        console.warn('[Firebase] Initialization failed, WebSocket relay continues:', err);
        setIsFirebaseActive(false);
      }
    };

    const bootTimer = IS_CLIENT_PERF_LITE
      ? window.setTimeout(() => {
          if (!cancelled) setupFirebase();
        }, 1600)
      : null;
    if (!IS_CLIENT_PERF_LITE) {
      setupFirebase();
    }

    return () => {
      cancelled = true;
      if (bootTimer !== null) window.clearTimeout(bootTimer);
      if (unsubscribeMessages) unsubscribeMessages();
      if (unsubscribeDeletions) unsubscribeDeletions();
    };
  }, []);

  const onRtcSignalRef = useRef<((fromUserId: string, signal: any) => void) | null>(null);
  const onMediaPacketRef = useRef<((packet: any) => void) | null>(null);
  const onUserJoinedMediaRef = useRef<((userId: string, channel: string) => void) | null>(null);
  const onUserLeftMediaRef = useRef<((userId: string, channel: string) => void) | null>(null);

  const setRtcSignalHandler = useCallback((fn: (fromUserId: string, signal: any) => void) => {
    onRtcSignalRef.current = fn;
  }, []);
  const setMediaPacketHandler = useCallback((fn: (packet: any) => void) => {
    onMediaPacketRef.current = fn;
  }, []);
  const setMediaHandlers = useCallback(
    (onJoined: (userId: string, channel: string) => void, onLeft: (userId: string, channel: string) => void) => {
      onUserJoinedMediaRef.current = onJoined;
      onUserLeftMediaRef.current = onLeft;
    },
    []
  );

  const isTransportConnected = useCallback(() => {
    return Boolean(
      (rawWsRef.current && rawWsRef.current.readyState === WebSocket.OPEN) ||
        socketRef.current?.connected
    );
  }, []);

  const sendTransportMessage = useCallback((payload: any): boolean => {
    try {
      if (rawWsRef.current && rawWsRef.current.readyState === WebSocket.OPEN) {
        rawWsRef.current.send(JSON.stringify(payload));
        return true;
      }
      if (socketRef.current?.connected) {
        socketRef.current.emit('message', payload);
        return true;
      }
    } catch {}
    return false;
  }, []);

  const safeSend = useCallback(
    (payload: any) => {
      if (sendTransportMessage(payload)) {
        return;
      }
      outgoingQueueRef.current.push(payload);
      if (outgoingQueueRef.current.length > 50) outgoingQueueRef.current.shift();
    },
    [sendTransportMessage]
  );

  const sendMediaPacket = useCallback(
    (packet: any): boolean => {
      try {
        if (socketRef.current?.connected) {
          socketRef.current.emit('media_packet', packet);
          return true;
        }
        if (rawWsRef.current && rawWsRef.current.readyState === WebSocket.OPEN) {
          rawWsRef.current.send(JSON.stringify(packet));
          return true;
        }
      } catch {}
      return false;
    },
    []
  );

  // Multi-tab BroadcastChannel for sync across tabs in same browser
  useEffect(() => {
    try {
      const bc = new BroadcastChannel('frosthub_ws_channel');
      broadcastChannelRef.current = bc;
      bc.onmessage = (event) => {
        const data = event.data;
        if (!data) return;
        if (data.type === 'SYNC_USERS' && Array.isArray(data.users)) {
          serverUsersRef.current = data.users;
          publishUsers();
        } else if (data.type === 'SYNC_MESSAGES' && Array.isArray(data.messages)) {
          setMessages((prev) => mergeMessages(prev, data.messages, deletedIdsRef.current));
        } else if (data.type === 'SYNC_DELETIONS' && data.deletedId) {
          deletedIdsRef.current.add(data.deletedId);
          setMessages((prev) => prev.filter((m) => m && m.id !== data.deletedId));
        } else if (data.type === 'DB_CLEAR_MESSAGES') {
          setMessages([]);
          deletedIdsRef.current.clear();
        }
      };
    } catch {}
    return () => {
      if (broadcastChannelRef.current) broadcastChannelRef.current.close();
    };
  }, [publishUsers]);

  // HTTP Fallback Polling Loop (ONLY runs when WebSocket is disconnected, plus explicit catch-up)
  const fetchPendingHttpSignals = useCallback(async () => {
    try {
      const u = currentUserRef.current;
      if (!u?.id) return;
      const sigRes = await apiFetch(`/api/ws-db/signals/${encodeURIComponent(u.id)}`, { cache: 'no-store' });
      if (!sigRes.ok) return;
      const sigData = await sigRes.json();
      const now = Date.now();
      if (sigData.success && Array.isArray(sigData.signals)) {
        sigData.signals.forEach((s: any) => {
          const sigTs = Number(s?.timestamp || 0);
          if (sigTs && (sigTs < sessionBootTimeRef.current - 3000 || now - sigTs > 25000)) {
            return;
          }
          if (s.targetUserId === u.id && s.fromUserId !== u.id) {
            const sigKey = s.sigId || s.id;
            if (sigKey && processedRtcSignalsRef.current.has(sigKey)) return;
            if (sigKey) {
              processedRtcSignalsRef.current.add(sigKey);
              if (processedRtcSignalsRef.current.size > 300) {
                const [first] = processedRtcSignalsRef.current;
                processedRtcSignalsRef.current.delete(first);
              }
            }
            if (s.type === 'RTC_SIGNAL' && onRtcSignalRef.current) {
              onRtcSignalRef.current(s.fromUserId, s.signal);
            }
          }
        });
      }
    } catch {}
  }, []);

  const fetchHttpSync = useCallback(
    async (forceSnapshot = false) => {
      try {
        const wsOpen = isTransportConnected();
        if (!wsOpen || forceSnapshot) {
          const res = await apiFetch('/api/ws-db/snapshot', { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            if (data.success) {
              setIsHttpSyncActive(true);
              if (Array.isArray(data.users)) {
                applyServerUsers(data.users, typeof data.version === 'number' ? data.version : undefined, false);
              }
            }
          }
        }

        if (!wsOpen) {
          apiFetch('/api/ws-db/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user: activeUserStateRef.current }),
          }).catch(() => {});
          await fetchPendingHttpSignals();
        }
      } catch {}
    },
    [applyServerUsers, isTransportConnected, fetchPendingHttpSignals]
  );

  // Immediate presence disconnect when window/tab is closed (multi-tab safe)
  useEffect(() => {
    const handleLeave = () => {
      const uId = currentUserRef.current.id;
      if (!uId) return;
      let sentViaSocket = false;
      try {
        if (rawWsRef.current && rawWsRef.current.readyState === WebSocket.OPEN) {
          rawWsRef.current.send(JSON.stringify({ type: 'USER_DISCONNECT', userId: uId }));
          rawWsRef.current.close();
          sentViaSocket = true;
        }
        if (socketRef.current?.connected) {
          socketRef.current.emit('message', { type: 'USER_DISCONNECT', userId: uId });
          socketRef.current.disconnect();
          sentViaSocket = true;
        }
      } catch {}
      // Only fire REST leave beacon when no socket could send USER_DISCONNECT (server also checks multi-tab active sockets)
      if (!sentViaSocket) {
        try {
          const payload = JSON.stringify({ id: uId });
          if (navigator.sendBeacon) {
            navigator.sendBeacon(resolveApiUrl('/api/ws-db/leave'), new Blob([payload], { type: 'application/json' }));
          } else {
            apiFetch('/api/ws-db/leave', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: payload,
              keepalive: true,
            }).catch(() => {});
          }
        } catch {}
      }
    };

    window.addEventListener('beforeunload', handleLeave);
    return () => {
      window.removeEventListener('beforeunload', handleLeave);
    };
  }, []);

  // Presence heartbeat: exact {"type":"PING"} allows Cloudflare DO setWebSocketAutoResponse to reply without waking from hibernation
  const startHeartbeat = useCallback(() => {
    if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
    lastWsRxAtRef.current = Date.now();
    pingIntervalRef.current = setInterval(() => {
      if (rawWsRef.current && rawWsRef.current.readyState === WebSocket.OPEN) {
        if (Date.now() - lastWsRxAtRef.current > 45000) {
          try { rawWsRef.current.close(4000, 'Heartbeat timeout'); } catch {}
          return;
        }
      }
      sendTransportMessage({ type: 'PING' });
    }, 15000);
  }, [sendTransportMessage]);

  const stopHeartbeat = useCallback(() => {
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
  }, []);

  const handleIncomingMessage = useCallback(
    (msg: any) => {
      try {
        lastWsRxAtRef.current = Date.now();
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'PING') {
          sendTransportMessage({ type: 'PONG' });
          return;
        }
        if (msg.type === 'PONG') return;
        if (msg.type === 'DB_INIT') {
          if (Array.isArray(msg.tables?.deletedIds)) {
            msg.tables.deletedIds.forEach((id: string) => {
              if (id) deletedIdsRef.current.add(id);
            });
            setMessages((prev) => prev.filter((m) => m && !deletedIdsRef.current.has(m.id)));
          }
          if (Array.isArray(msg.tables?.users)) {
            applyServerUsers(
              msg.tables.users,
              typeof msg.usersVersion === 'number' ? msg.usersVersion : undefined,
              true
            );
          }
          if (Array.isArray(msg.tables?.messages)) {
            setMessages((prev) => mergeMessages(prev, msg.tables.messages, deletedIdsRef.current));
          }
        } else if (msg.type === 'DB_SYNC') {
          if (msg.table === 'users' && Array.isArray(msg.data)) {
            applyServerUsers(msg.data, typeof msg.version === 'number' ? msg.version : undefined, false);
          } else if (msg.table === 'messages' && Array.isArray(msg.data)) {
            setMessages((prev) => mergeMessages(prev, msg.data, deletedIdsRef.current));
          }
        } else if (msg.type === 'DB_CLEAR_MESSAGES') {
          setMessages([]);
        } else if (msg.type === 'SQL_DELETE' && msg.table === 'messages' && msg.id) {
          deletedIdsRef.current.add(msg.id);
          setMessages((prev) => prev.filter((m) => m.id !== msg.id));
        } else if (msg.type === 'SQL_DELETE_CHANNEL' && msg.table === 'messages' && msg.channel_id) {
          setMessages((prev) =>
            prev.filter((m) => {
              if (m && m.channel_id === msg.channel_id) {
                deletedIdsRef.current.add(m.id);
                return false;
              }
              return true;
            })
          );
        } else if (msg.type === 'RTC_SIGNAL') {
          if (msg.targetUserId === currentUserRef.current.id && msg.fromUserId !== currentUserRef.current.id) {
            const isVolatileAudio = msg.signal?.type === 'ws-audio';
            const sigTs = Number(msg.timestamp || 0);
            if (!isVolatileAudio && sigTs && Date.now() - sigTs > 25000) {
              return;
            }
            if (!isVolatileAudio && msg.sigId) {
              if (processedRtcSignalsRef.current.has(msg.sigId)) return;
              processedRtcSignalsRef.current.add(msg.sigId);
              if (processedRtcSignalsRef.current.size > 300) {
                const [first] = processedRtcSignalsRef.current;
                processedRtcSignalsRef.current.delete(first);
              }
            }
            if (onRtcSignalRef.current) onRtcSignalRef.current(msg.fromUserId, msg.signal);
          }
        } else if (msg.type === 'USER_JOINED_MEDIA' || msg.type === 'RTC_PRESENCE') {
          const uid = msg.userId;
          if (uid && onUserJoinedMediaRef.current) {
            const now = Date.now();
            const lastAt = lastJoinEventAtRef.current.get(uid) || 0;
            if (now - lastAt > 800) {
              lastJoinEventAtRef.current.set(uid, now);
              onUserJoinedMediaRef.current(uid, msg.channel);
            }
          }
        } else if (msg.type === 'USER_LEFT_MEDIA') {
          if (msg.userId) {
            lastJoinEventAtRef.current.delete(msg.userId);
          }
          if (onUserLeftMediaRef.current) onUserLeftMediaRef.current(msg.userId, msg.channel);
        } else if (msg.type === 'MOD_EVENT') {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('frosthub:mod_event', { detail: msg }));
          }
        } else if (msg.type === 'MOD_STATE_SYNC') {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('frosthub:mod_state_sync', { detail: msg }));
          }
        } else if (
          msg.type === 'MEDIA_FRAME' ||
          msg.type === 'MEDIA_AUDIO' ||
          msg.type === 'MEDIA_STOP' ||
          msg.type === 'media_packet'
        ) {
          if (onMediaPacketRef.current) onMediaPacketRef.current(msg);
        }
      } catch {}
    },
    [applyServerUsers, sendTransportMessage]
  );

  const flushOutgoingQueue = useCallback(() => {
    if (outgoingQueueRef.current.length === 0) return;
    // Coalesce stale REGISTER_USER and SQL_UPDATE entries so reconnecting never replays old mute/channel states
    const coalesced: any[] = [];
    let latestRegisterIdx = -1;
    const latestUpdateIdxByUser = new Map<string, number>();

    for (const item of outgoingQueueRef.current) {
      if (!item) continue;
      if (item.type === 'REGISTER_USER') {
        if (latestRegisterIdx >= 0) {
          coalesced[latestRegisterIdx] = null;
        }
        latestRegisterIdx = coalesced.length;
        coalesced.push(item);
      } else if (item.type === 'SQL_UPDATE' && item.table === 'users' && item.id) {
        const prevIdx = latestUpdateIdxByUser.get(item.id);
        if (prevIdx !== undefined && coalesced[prevIdx]) {
          coalesced[prevIdx] = {
            ...coalesced[prevIdx],
            set: { ...(coalesced[prevIdx].set || {}), ...(item.set || {}) },
          };
        } else {
          latestUpdateIdxByUser.set(item.id, coalesced.length);
          coalesced.push(item);
        }
      } else {
        coalesced.push(item);
      }
    }

    outgoingQueueRef.current = coalesced.filter(Boolean);
    while (outgoingQueueRef.current.length > 0) {
      const item = outgoingQueueRef.current[0];
      if (!item) {
        outgoingQueueRef.current.shift();
        continue;
      }
      if (!sendTransportMessage(item)) break;
      outgoingQueueRef.current.shift();
    }
  }, [sendTransportMessage]);

  const connectSocketIoFallback = useCallback(() => {
    if (isUnmountedRef.current) return;
    if (rawWsRef.current && rawWsRef.current.readyState === WebSocket.OPEN) return;

    const existing = socketRef.current;
    if (existing) {
      if (!existing.connected) existing.connect();
      return;
    }

    const socket = io(resolveSocketOrigin(), {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnectionDelay: 400,
      reconnectionDelayMax: 3000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setIsWsConnected(true);
      startHeartbeat();
      socket.emit('message', { type: 'REGISTER_USER', user: activeUserStateRef.current });
      flushOutgoingQueue();
      void fetchPendingHttpSignals();
    });

    socket.on('message', handleIncomingMessage);
    socket.on('media_packet', (packet: any) => {
      if (onMediaPacketRef.current) onMediaPacketRef.current(packet);
    });

    socket.on('disconnect', (reason) => {
      if (!isTransportConnected()) {
        setIsWsConnected(false);
        stopHeartbeat();
      }
      if (reason === 'io server disconnect' && !isUnmountedRef.current) socket.connect();
    });
  }, [startHeartbeat, stopHeartbeat, handleIncomingMessage, flushOutgoingQueue, isTransportConnected, fetchPendingHttpSignals]);

  const connect = useCallback(() => {
    if (isUnmountedRef.current) return;
    if (rawWsRef.current && (rawWsRef.current.readyState === WebSocket.OPEN || rawWsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (socketRef.current?.connected) return;

    if (wsReconnectTimerRef.current) {
      clearTimeout(wsReconnectTimerRef.current);
      wsReconnectTimerRef.current = null;
    }
    if (wsFallbackTimerRef.current) {
      clearTimeout(wsFallbackTimerRef.current);
      wsFallbackTimerRef.current = null;
    }

    const wsUrl = resolveWebSocketUrl();
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    const isCloudflareHost = host.endsWith('.workers.dev') || host.endsWith('.pages.dev');

    // Start native WebSocket (/ws-db) which works across BOTH Express server.ts and Cloudflare Workers
    try {
      const ws = new WebSocket(wsUrl);
      rawWsRef.current = ws;
      let openedOnce = false;

      if (!isCloudflareHost) {
        wsFallbackTimerRef.current = setTimeout(() => {
          if (!openedOnce && !isUnmountedRef.current && rawWsRef.current === ws && ws.readyState !== WebSocket.OPEN) {
            connectSocketIoFallback();
          }
        }, 1600);
      }

      ws.onopen = () => {
        if (isUnmountedRef.current || rawWsRef.current !== ws) {
          try { ws.close(); } catch {}
          return;
        }
        openedOnce = true;
        wsRetryCountRef.current = 0;
        if (wsFallbackTimerRef.current) {
          clearTimeout(wsFallbackTimerRef.current);
          wsFallbackTimerRef.current = null;
        }
        // Close secondary Socket.IO connection if native WS succeeded
        if (socketRef.current) {
          try { socketRef.current.disconnect(); } catch {}
          socketRef.current = null;
        }
        setIsWsConnected(true);
        startHeartbeat();
        sendTransportMessage({ type: 'REGISTER_USER', user: activeUserStateRef.current });
        flushOutgoingQueue();
        void fetchPendingHttpSignals();
      };

      ws.onmessage = (event) => {
        lastWsRxAtRef.current = Date.now();
        try {
          if (typeof event.data === 'string' && event.data === 'PONG') return;
          const parsed = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
          handleIncomingMessage(parsed);
        } catch {}
      };

      ws.onerror = () => {
        if (!openedOnce && !isCloudflareHost && !socketRef.current) {
          connectSocketIoFallback();
        }
      };

      ws.onclose = () => {
        if (rawWsRef.current === ws) {
          rawWsRef.current = null;
        }
        if (wsFallbackTimerRef.current) {
          clearTimeout(wsFallbackTimerRef.current);
          wsFallbackTimerRef.current = null;
        }
        if (!isTransportConnected()) {
          setIsWsConnected(false);
          stopHeartbeat();
        }
        if (!isUnmountedRef.current && !socketRef.current?.connected) {
          if (!openedOnce && !isCloudflareHost && wsRetryCountRef.current >= 1) {
            connectSocketIoFallback();
          }
          const delay = Math.min(4000, 400 * Math.pow(1.6, wsRetryCountRef.current));
          wsRetryCountRef.current += 1;
          wsReconnectTimerRef.current = setTimeout(() => {
            connect();
          }, delay);
        }
      };
    } catch {
      connectSocketIoFallback();
    }
  }, [startHeartbeat, stopHeartbeat, handleIncomingMessage, flushOutgoingQueue, sendTransportMessage, isTransportConnected, connectSocketIoFallback, fetchPendingHttpSignals]);

  useEffect(() => {
    isUnmountedRef.current = false;
    lastHttpSyncAtRef.current = Date.now();
    const pollMs = IS_CLIENT_PERF_LITE ? 3500 : 900;
    const bootConnectTimer = IS_CLIENT_PERF_LITE
      ? window.setTimeout(() => {
          if (isUnmountedRef.current) return;
          void fetchHttpSync(true);
          connect();
        }, 1200)
      : null;

    if (!IS_CLIENT_PERF_LITE) {
      void fetchHttpSync(true);
      connect();
    }

    httpSyncIntervalRef.current = setInterval(() => {
      const wsOpen = isTransportConnected();
      // Skip HTTP fallback polling while WebSocket is live so Cloudflare Durable Object can hibernate
      if (wsOpen) return;
      const now = Date.now();
      if (now - lastHttpSyncAtRef.current >= pollMs) {
        lastHttpSyncAtRef.current = now;
        void fetchHttpSync(false);
      }
    }, pollMs);
    const handleOnline = () => {
      lastHttpSyncAtRef.current = Date.now();
      void fetchHttpSync(true);
      connect();
    };
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (isTransportConnected()) {
        // Probe socket liveness right after waking from background/sleep
        sendTransportMessage({ type: 'PING' });
        void fetchPendingHttpSignals();
      } else {
        void fetchHttpSync(true);
        connect();
      }
    };
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      isUnmountedRef.current = true;
      if (bootConnectTimer !== null) window.clearTimeout(bootConnectTimer);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
      stopHeartbeat();
      if (httpSyncIntervalRef.current) clearInterval(httpSyncIntervalRef.current);
      if (wsReconnectTimerRef.current) clearTimeout(wsReconnectTimerRef.current);
      if (wsFallbackTimerRef.current) clearTimeout(wsFallbackTimerRef.current);
      if (rawWsRef.current) {
        try { rawWsRef.current.close(); } catch {}
        rawWsRef.current = null;
      }
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, [connect, stopHeartbeat, fetchHttpSync, isTransportConnected, sendTransportMessage, fetchPendingHttpSignals]);

  // --- Mutators (Users & Signaling -> WebSockets ONLY; Chat Messages -> WebSocket live relay + Firebase persistence ONLY) ---

  const updateUser = useCallback(
    (set: Partial<DbUser>) => {
      const u = currentUserRef.current;
      Object.assign(currentUserRef.current, set);
      Object.assign(activeUserStateRef.current, set);
      activeUserStateRef.current.updated_at = Date.now();

      const next = publishUsers();
      broadcastChannelRef.current?.postMessage({ type: 'SYNC_USERS', users: next });

      // WebSocket / REST presence relay
      safeSend({ type: 'SQL_UPDATE', table: 'users', id: u.id, set });
      if (!isTransportConnected()) {
        apiFetch('/api/ws-db/update-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: u.id, set }),
        }).catch(() => {});
      }
    },
    [safeSend, publishUsers, isTransportConnected]
  );

  const insertMessage = useCallback(
    async (
      content: string,
      channelId: string = 'text-general',
      attachment?: {
        url: string;
        type: string;
        name?: string;
        uploadPromise?: Promise<string>;
        abortUpload?: () => void;
        subscribeProgress?: (cb: (pct: number) => void) => () => void;
      }
    ) => {
      if (!content.trim() && !attachment) return;
      const u = currentUserRef.current;
      const msgId = 'msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6);
      const isPendingUpload = Boolean(attachment?.uploadPromise);

      const newMsg: DbMessage = {
        id: msgId,
        channel_id: channelId,
        sender_id: u.id,
        sender_name: u.username,
        avatar_color: u.avatar_color,
        sender_avatar_url: u.avatar_url || '',
        content: content.trim(),
        attachment_url: attachment?.url || '',
        attachment_type: attachment?.type,
        attachment_name: attachment?.name,
        timestamp: 'Today at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        created_at: Date.now(),
        ...(isPendingUpload ? { is_uploading: true, upload_progress: 0 } : {}),
      };

      // 1. Optimistic local state (instant display for sender)
      setMessages((prev) => {
        if (deletedIdsRef.current.has(msgId) || prev.some((m) => m.id === msgId)) return prev;
        return [...prev, newMsg];
      });

      let finalMsg: DbMessage = toPersistedMessage(newMsg);

      if (attachment?.uploadPromise) {
        if (attachment.abortUpload) {
          pendingUploadAbortsRef.current.set(msgId, attachment.abortUpload);
        }
        const unsubProgress = attachment.subscribeProgress?.((pct) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === msgId ? { ...m, upload_progress: pct } : m))
          );
        });

        try {
          const uploadedUrl = await attachment.uploadPromise;
          unsubProgress?.();
          pendingUploadAbortsRef.current.delete(msgId);

          if (deletedIdsRef.current.has(msgId)) {
            return;
          }

          finalMsg = toPersistedMessage({
            ...newMsg,
            attachment_url: uploadedUrl,
          });

          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? { ...finalMsg, is_uploading: false, upload_progress: 100, upload_error: undefined }
                : m
            )
          );
        } catch (err: any) {
          unsubProgress?.();
          pendingUploadAbortsRef.current.delete(msgId);
          if (deletedIdsRef.current.has(msgId)) {
            return;
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? {
                    ...m,
                    is_uploading: false,
                    upload_error: err?.message || 'Upload failed — file could not be sent.',
                  }
                : m
            )
          );
          return;
        }
      }

      if (deletedIdsRef.current.has(msgId)) return;

      // Notify other tabs in same browser now that URL is persistent
      broadcastChannelRef.current?.postMessage({ type: 'SYNC_MESSAGES', messages: [finalMsg] });

      // 2. WebSocket real-time relay (NOT saved to WS disk)
      safeSend({ type: 'SQL_INSERT', table: 'messages', row: finalMsg });
      if (!isTransportConnected()) {
        apiFetch('/api/ws-db/message', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ row: finalMsg }),
        }).catch(() => {});
      }

      // 3. 0ms Non-blocking Firebase persistent message write
      if (deletedIdsRef.current.has(msgId)) return;
      if (typeof finalMsg.attachment_url === 'string' && finalMsg.attachment_url.startsWith('data:') && finalMsg.attachment_url.length > 850_000) return;
      setDoc(doc(db, 'messages', finalMsg.id), cleanData(finalMsg)).catch((err) => {
        handleFirestoreError(err, OperationType.CREATE, `messages/${finalMsg.id}`);
      });
    },
    [safeSend, isTransportConnected]
  );

  const deleteMessage = useCallback(
    (messageId: string) => {
      if (!messageId) return;
      deletedIdsRef.current.add(messageId);

      // Abort any in-flight media upload for this message so it never relays/writes late
      const abortUpload = pendingUploadAbortsRef.current.get(messageId);
      if (abortUpload) {
        pendingUploadAbortsRef.current.delete(messageId);
        try {
          abortUpload();
        } catch {}
      }

      // 1. Optimistic local state + multi-tab sync (0ms)
      setMessages((prev) => prev.filter((m) => m && m.id !== messageId));
      broadcastChannelRef.current?.postMessage({ type: 'SYNC_DELETIONS', deletedId: messageId });

      // 2. WebSocket + HTTP deletion relay (0ms)
      safeSend({ type: 'SQL_DELETE', table: 'messages', id: messageId });
      if (!isTransportConnected()) {
        apiFetch(`/api/ws-db/message/${encodeURIComponent(messageId)}`, { method: 'DELETE' }).catch(() => {});
      }

      // 3. 0ms Non-blocking Atomic Firebase persistent delete + shared tombstone
      (async () => {
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'deletions', messageId), { id: messageId, deleted_at: Date.now() });
          batch.delete(doc(db, 'messages', messageId));
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `messages/${messageId}`);
        }
      })();
    },
    [safeSend, isTransportConnected]
  );

  const deleteChannelMessages = useCallback(
    (channelId: string) => {
      // 1. Optimistic local state (0ms)
      setMessages((prev) =>
        prev.filter((m) => {
          if (m && m.channel_id === channelId) {
            deletedIdsRef.current.add(m.id);
            const abort = pendingUploadAbortsRef.current.get(m.id);
            if (abort) {
              pendingUploadAbortsRef.current.delete(m.id);
              try { abort(); } catch {}
            }
            return false;
          }
          return true;
        })
      );

      // 2. WebSocket live relay (0ms)
      safeSend({ type: 'SQL_DELETE_CHANNEL', table: 'messages', channel_id: channelId });
      if (!isTransportConnected()) {
        apiFetch(`/api/ws-db/channel-messages/${encodeURIComponent(channelId)}`, { method: 'DELETE' }).catch(() => {});
      }

      // 3. 0ms Non-blocking Firebase persistent channel delete
      (async () => {
        try {
          const q = query(collection(db, 'messages'), where('channel_id', '==', channelId));
          const snap = await getDocs(q);
          const docs = snap.docs;
          for (let i = 0; i < docs.length; i += 200) {
            const chunk = docs.slice(i, i + 200);
            const batch = writeBatch(db);
            chunk.forEach((msgDoc) => {
              deletedIdsRef.current.add(msgDoc.id);
              batch.delete(msgDoc.ref);
              batch.set(doc(db, 'deletions', msgDoc.id), { id: msgDoc.id, deleted_at: Date.now() });
            });
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `messages?channel_id=${channelId}`);
        }
      })();
    },
    [safeSend, isTransportConnected]
  );

  const clearAllMessages = useCallback(() => {
    pendingUploadAbortsRef.current.forEach((abort) => {
      try { abort(); } catch {}
    });
    pendingUploadAbortsRef.current.clear();
    setMessages([]);
    deletedIdsRef.current.clear();
    broadcastChannelRef.current?.postMessage({ type: 'DB_CLEAR_MESSAGES' });

    safeSend({ type: 'SQL_DELETE_ALL' });
    if (!isTransportConnected()) {
      apiFetch('/api/ws-db/messages/all', { method: 'DELETE' }).catch(() => {});
    }

    // 0ms Non-blocking full database wipe
    (async () => {
      try {
        const msgSnap = await getDocs(collection(db, 'messages'));
        for (let i = 0; i < msgSnap.docs.length; i += 400) {
          const batch = writeBatch(db);
          msgSnap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }

        const delSnap = await getDocs(collection(db, 'deletions'));
        for (let i = 0; i < delSnap.docs.length; i += 400) {
          const batch = writeBatch(db);
          delSnap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'messages');
      }
    })();
  }, [safeSend, isTransportConnected]);

  const registerUser = useCallback(
    (user: {
      id: string;
      username: string;
      avatar_color: string;
      avatar_url?: string;
      current_channel?: string;
      activity?: string;
    }) => {
      const prevId = activeUserStateRef.current.id;
      const replacesUserId = prevId && prevId !== user.id ? prevId : undefined;
      if (replacesUserId) {
        replacedUserIdsRef.current.add(replacesUserId);
      }
      replacedUserIdsRef.current.delete(user.id);
      lastRegisteredUserIdRef.current = user.id;

      const activeChannel = (user as any).current_channel || activeUserStateRef.current.current_channel || 'text-general';
      const dbUser: DbUser = {
        ...activeUserStateRef.current,
        id: user.id,
        username: user.username,
        avatar_color: user.avatar_color || '#0066ff',
        avatar_url: user.avatar_url || '',
        current_channel: activeChannel as any,
        activity: user.activity || activeUserStateRef.current.activity || '',
        updated_at: Date.now(),
      };
      Object.assign(activeUserStateRef.current, dbUser);

      // Send over WS when connected; only use REST fallback when WS is down to avoid duplicate joins/races
      if (sendTransportMessage({ type: 'REGISTER_USER', user: dbUser, replacesUserId })) {
        // Sent immediately over live WebSocket
      } else {
        safeSend({ type: 'REGISTER_USER', user: dbUser, replacesUserId });
        apiFetch('/api/ws-db/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user: dbUser, replacesUserId }),
        }).catch(() => {});
      }

      const next = publishUsers();
      broadcastChannelRef.current?.postMessage({ type: 'SYNC_USERS', users: next });
    },
    [safeSend, sendTransportMessage, publishUsers]
  );

  const sendRtcSignal = useCallback((targetUserId: string, signal: any) => {
    const fromUserId = currentUserRef.current.id;
    const isVolatileAudio = signal?.type === 'ws-audio';
    const sigId = isVolatileAudio ? undefined : `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const payload = { type: 'RTC_SIGNAL', fromUserId, targetUserId, signal, sigId };

    if (sendTransportMessage(payload)) {
      return;
    }

    if (isVolatileAudio) {
      return;
    }

    apiFetch('/api/ws-db/signal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }, [sendTransportMessage]);

  const isConnected = isWsConnected || isHttpSyncActive || isFirebaseActive;

  return useMemo(
    () => ({
      users,
      messages,
      isConnected,
      isFirebaseActive,
      updateUser,
      insertMessage,
      deleteMessage,
      deleteChannelMessages,
      clearAllMessages,
      registerUser,
      sendRtcSignal,
      setRtcSignalHandler,
      setMediaHandlers,
      sendMediaPacket,
      setMediaPacketHandler,
    }),
    [
      users,
      messages,
      isConnected,
      isFirebaseActive,
      updateUser,
      insertMessage,
      deleteMessage,
      deleteChannelMessages,
      clearAllMessages,
      registerUser,
      sendRtcSignal,
      setRtcSignalHandler,
      setMediaHandlers,
      sendMediaPacket,
      setMediaPacketHandler,
    ]
  );
}
