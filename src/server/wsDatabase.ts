import { Server as SocketIOServer, Socket } from 'socket.io';
import { WebSocketServer, WebSocket as RawWebSocket } from 'ws';
import type { Server, IncomingMessage } from 'http';
import type { Duplex } from 'stream';
import { moderationStore } from './moderationService';

export interface DbUser {
  id: string;
  username: string;
  avatar_color: string;
  avatar_url?: string;
  current_channel: 'text-general' | 'voice-general' | 'video-general' | 'offline';
  is_speaking: boolean;
  is_muted: boolean;
  is_deafened: boolean;
  has_video: boolean;
  is_screen_sharing: boolean;
  is_hand_raised?: boolean;
  activity?: string;
  typing_channel?: string;
  typing_at?: number;
  updated_at: number;
}

export interface DbMessage {
  id: string;
  channel_id: string;
  sender_id: string;
  sender_name: string;
  avatar_color: string;
  sender_avatar_url?: string;
  content: string;
  attachment_url?: string;
  attachment_type?: 'image' | 'video' | 'audio' | 'gif' | 'file' | string;
  attachment_name?: string;
  timestamp: string;
  created_at: number;
  // Client-only transient upload state (stripped before WS/Firestore persistence)
  is_uploading?: boolean;
  upload_progress?: number;
  upload_error?: string;
}

export interface PendingSignal {
  id: string;
  fromUserId: string;
  targetUserId: string;
  type: 'RTC_SIGNAL';
  signal?: any;
  sigId?: string;
  timestamp: number;
}

// Ephemeral in-memory state (presence, voice/video rooms, typing & WebRTC signaling; chat history lives in Firebase)
const DISCONNECT_GRACE_MS = 60000;

export class WebSocketDatabase {
  public users: Map<string, DbUser> = new Map();
  public pendingSignals: Map<string, PendingSignal[]> = new Map(); // targetUserId -> signals
  public deletedMessageIds: Set<string> = new Set();

  public channels = [
    { id: 'text-general', name: 'general', type: 'text' },
    { id: 'video-general', name: 'general', type: 'video' },
  ];

  public markMessageDeleted(messageId: string): void {
    if (!messageId) return;
    this.deletedMessageIds.add(messageId);
    if (this.deletedMessageIds.size > 1000) {
      const oldest = this.deletedMessageIds.values().next().value;
      if (oldest) this.deletedMessageIds.delete(oldest);
    }
  }

  public getUsers(): DbUser[] {
    const now = Date.now();
    const active: DbUser[] = [];
    this.users.forEach((u) => {
      // 5 minutes TTL to prevent users from disappearing during idle or game sessions
      if (now - (u.updated_at || 0) < 300000) {
        active.push(u);
      }
    });
    return active.sort((a, b) => {
      const nameA = (a.username || '').toLowerCase();
      const nameB = (b.username || '').toLowerCase();
      if (nameA !== nameB) {
        return nameA.localeCompare(nameB);
      }
      return (a.id || '').localeCompare(b.id || '');
    });
  }

  public getUser(userId: string): DbUser | null {
    return this.users.get(userId) || null;
  }

  public deleteUser(userId: string): void {
    this.users.delete(userId);
  }

  public upsertUser(user: DbUser): void {
    const existing = this.users.get(user.id);
    const updated: DbUser = {
      ...(existing || {}),
      ...user,
      updated_at: Date.now(),
    };
    this.users.set(user.id, updated);
  }

  public addPendingSignal(signal: PendingSignal): void {
    const list = this.pendingSignals.get(signal.targetUserId) || [];
    list.push(signal);
    if (list.length > 50) list.shift();
    this.pendingSignals.set(signal.targetUserId, list);
  }

  public popPendingSignals(targetUserId: string): PendingSignal[] {
    const list = this.pendingSignals.get(targetUserId) || [];
    this.pendingSignals.delete(targetUserId);
    return list;
  }
}

export const globalWsDb = new WebSocketDatabase();

let activeIo: SocketIOServer | null = null;
let rawWss: WebSocketServer | null = null;
type ClientTransport =
  | { kind: 'io'; socket: Socket }
  | { kind: 'ws'; socket: RawWebSocket };
const userTransportsMap = new Map<string, Set<ClientTransport>>();

function sendOverTransport(t: ClientTransport, payload: any): boolean {
  try {
    if (t.kind === 'io') {
      if (t.socket.connected) {
        t.socket.emit('message', payload);
        return true;
      }
      return false;
    }
    if (t.socket.readyState === RawWebSocket.OPEN) {
      t.socket.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function sendToUserSockets(targetUserId: string, payload: any): boolean {
  if (!targetUserId) return false;
  const transports = userTransportsMap.get(targetUserId);
  if (!transports || transports.size === 0) return false;
  let delivered = false;
  transports.forEach((t) => {
    if (sendOverTransport(t, payload)) {
      delivered = true;
    }
  });
  return delivered;
}

export function broadcastWss(payload: any) {
  activeIo?.emit('message', payload);
  if (rawWss) {
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
    rawWss.clients.forEach((client) => {
      if (client.readyState === RawWebSocket.OPEN) {
        try {
          client.send(serialized);
        } catch {}
      }
    });
  }
}

export function broadcastTable(tableName: string, data: any) {
  broadcastWss({
    type: 'DB_SYNC',
    table: tableName,
    data: Array.isArray(data) ? data : [],
    timestamp: Date.now(),
  });
}

const disconnectTimers = new Map<string, NodeJS.Timeout>();

function broadcastMediaPresence(type: 'USER_JOINED_MEDIA' | 'USER_LEFT_MEDIA' | 'USER_MEDIA_UPDATE', userId: string, channel: string) {
  broadcastWss({
    type,
    userId,
    channel,
    timestamp: Date.now(),
  });
}

function broadcastRtcPresence(userId: string, channel: string) {
  broadcastWss({
    type: 'RTC_PRESENCE',
    userId,
    channel,
    timestamp: Date.now(),
  });
}

function attachSharedConnection(transport: ClientTransport, registerClose: (cb: () => void) => void, registerMessage: (cb: (msg: any) => void) => void): void {
  let boundUserId: string | null = null;

  sendOverTransport(transport, {
    type: 'DB_INIT',
    tables: {
      users: globalWsDb.getUsers(),
      channels: globalWsDb.channels,
      deletedIds: Array.from(globalWsDb.deletedMessageIds).slice(-200),
    },
  });

  registerMessage((msg: any) => {
    try {
      if (boundUserId) {
        const u = globalWsDb.getUser(boundUserId);
        if (u) {
          u.updated_at = Date.now();
        }
      }

      switch (msg?.type) {
        case 'REGISTER_USER': {
          if (msg.user && msg.user.id) {
            const uId: string = msg.user.id;
            const prevBoundId = boundUserId;
            const replacedId: string | undefined =
              typeof msg.replacesUserId === 'string' && msg.replacesUserId && msg.replacesUserId !== uId
                ? msg.replacesUserId
                : prevBoundId && prevBoundId !== uId
                ? prevBoundId
                : undefined;

            if (replacedId) {
              if (disconnectTimers.has(replacedId)) {
                clearTimeout(disconnectTimers.get(replacedId)!);
                disconnectTimers.delete(replacedId);
              }
              const oldTransports = userTransportsMap.get(replacedId);
              if (oldTransports) {
                oldTransports.delete(transport);
                if (oldTransports.size === 0 || replacedId === msg.replacesUserId) {
                  userTransportsMap.delete(replacedId);
                }
              }
              if (!userTransportsMap.has(replacedId) || replacedId === msg.replacesUserId) {
                const staleUser = globalWsDb.getUser(replacedId);
                const staleChannel = staleUser?.current_channel;
                globalWsDb.deleteUser(replacedId);
                if (staleChannel === 'video-general' || staleChannel === 'voice-general') {
                  broadcastMediaPresence('USER_LEFT_MEDIA', replacedId, staleChannel);
                }
              }
            }

            boundUserId = uId;

            if (disconnectTimers.has(uId)) {
              clearTimeout(disconnectTimers.get(uId)!);
              disconnectTimers.delete(uId);
            }

            if (!userTransportsMap.has(uId)) {
              userTransportsMap.set(uId, new Set());
            }
            userTransportsMap.get(uId)!.add(transport);

            const existingUser = globalWsDb.getUser(uId);
            const userObj: DbUser = {
              id: uId,
              username: msg.user.username || existingUser?.username || 'Player',
              avatar_color: msg.user.avatar_color || existingUser?.avatar_color || '#0066ff',
              avatar_url: msg.user.avatar_url ?? existingUser?.avatar_url ?? '',
              current_channel: msg.user.current_channel || existingUser?.current_channel || 'text-general',
              is_speaking: msg.user.is_speaking !== undefined ? Boolean(msg.user.is_speaking) : Boolean(existingUser?.is_speaking),
              is_muted: msg.user.is_muted !== undefined ? Boolean(msg.user.is_muted) : Boolean(existingUser?.is_muted),
              is_deafened: msg.user.is_deafened !== undefined ? Boolean(msg.user.is_deafened) : Boolean(existingUser?.is_deafened),
              has_video: msg.user.has_video !== undefined ? Boolean(msg.user.has_video) : Boolean(existingUser?.has_video),
              is_screen_sharing: msg.user.is_screen_sharing !== undefined ? Boolean(msg.user.is_screen_sharing) : Boolean(existingUser?.is_screen_sharing),
              activity: msg.user.activity ?? existingUser?.activity ?? '',
              typing_channel: msg.user.typing_channel ?? existingUser?.typing_channel ?? undefined,
              typing_at: msg.user.typing_at ?? existingUser?.typing_at ?? undefined,
              updated_at: Date.now(),
            };

            const activeBan = moderationStore.findActiveBan(uId, userObj.username);
            if (activeBan) {
              if (existingUser) {
                globalWsDb.deleteUser(uId);
                broadcastTable('users', globalWsDb.getUsers());
              }
              sendOverTransport(transport, {
                type: 'MOD_EVENT',
                eventId: `ban-sync-${Date.now()}`,
                kind: 'BAN',
                ban: activeBan,
                targetUserId: uId,
                targetUsername: userObj.username,
                timestamp: Date.now(),
              });
              break;
            }

            globalWsDb.upsertUser(userObj);
            broadcastTable('users', globalWsDb.getUsers());

            if (moderationStore.activeAnnouncement) {
              sendOverTransport(transport, {
                type: 'MOD_EVENT',
                eventId: `ann-init-${moderationStore.activeAnnouncement.id}`,
                kind: 'ANNOUNCEMENT',
                announcement: moderationStore.activeAnnouncement,
                timestamp: Date.now(),
              });
            }

            if (userObj.current_channel === 'voice-general' || userObj.current_channel === 'video-general') {
              broadcastMediaPresence('USER_JOINED_MEDIA', uId, userObj.current_channel);
              broadcastRtcPresence(uId, userObj.current_channel);
            }

            const queued = globalWsDb.popPendingSignals(uId);
            queued.forEach((s) => sendOverTransport(transport, s));
          }
          break;
        }

        case 'SQL_UPDATE': {
          if (msg.table === 'users' && msg.id) {
            const existing = globalWsDb.getUser(msg.id);
            const activeBan = moderationStore.findActiveBan(msg.id, existing?.username || msg.set?.username);
            if (activeBan) {
              if (existing) {
                globalWsDb.deleteUser(msg.id);
                broadcastTable('users', globalWsDb.getUsers());
              }
              break;
            }
            const oldChannel = existing?.current_channel || 'text-general';
            const updated: DbUser = {
              id: msg.id,
              username: existing?.username || 'Player',
              avatar_color: existing?.avatar_color || '#0066ff',
              avatar_url: existing?.avatar_url || '',
              current_channel: existing?.current_channel || 'text-general',
              is_speaking: existing?.is_speaking || false,
              is_muted: existing?.is_muted || false,
              is_deafened: existing?.is_deafened || false,
              has_video: existing?.has_video || false,
              is_screen_sharing: existing?.is_screen_sharing || false,
              activity: existing?.activity || '',
              ...existing,
              ...msg.set,
              updated_at: Date.now(),
            };

            if (updated.current_channel === 'text-general' || updated.current_channel === 'offline') {
              updated.has_video = false;
              updated.is_screen_sharing = false;
              updated.is_speaking = false;
            }

            if (msg.set?.is_screen_sharing) {
              globalWsDb.users.forEach((u, uid) => {
                if (uid !== msg.id && u.is_screen_sharing) {
                  u.is_screen_sharing = false;
                }
              });
            }

            globalWsDb.upsertUser(updated);
            broadcastTable('users', globalWsDb.getUsers());

            if (msg.set?.current_channel !== undefined && msg.set.current_channel !== oldChannel) {
              if (msg.set.current_channel === 'voice-general' || msg.set.current_channel === 'video-general') {
                broadcastMediaPresence('USER_JOINED_MEDIA', msg.id, msg.set.current_channel);
                broadcastRtcPresence(msg.id, msg.set.current_channel);
              }
              if (oldChannel === 'voice-general' || oldChannel === 'video-general') {
                broadcastMediaPresence('USER_LEFT_MEDIA', msg.id, oldChannel);
              }
            }

            if (
              msg.set?.has_video !== undefined ||
              msg.set?.is_muted !== undefined ||
              msg.set?.is_screen_sharing !== undefined
            ) {
              broadcastMediaPresence('USER_MEDIA_UPDATE', msg.id, updated.current_channel);
            }
          }
          break;
        }

        case 'GET_USERS': {
          broadcastTable('users', globalWsDb.getUsers());
          break;
        }

        case 'SQL_INSERT': {
          if (msg.table === 'messages' && msg.row) {
            const row = msg.row;
            const senderId = row.sender_id || boundUserId || 'anon';
            const senderName = row.sender_name || 'Player';
            const gate = moderationStore.canSendChatMessage(senderId, senderName);
            if (!gate.allowed) {
              sendOverTransport(transport, {
                type: 'MOD_EVENT',
                eventId: `block-${Date.now()}`,
                kind: 'SILENT_NOTIFY',
                targetUserId: senderId,
                announcement: {
                  id: `blk-${Date.now()}`,
                  title: 'Message blocked',
                  message: gate.reason || 'You cannot send messages right now.',
                  style: 'warning',
                  from: 'Frosted Moderation',
                  anonymous: true,
                  silent: true,
                  pinned: false,
                  durationMs: 6000,
                  createdAt: Date.now(),
                },
                timestamp: Date.now(),
              });
              break;
            }
            const msgId = row.id || ('msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6));
            if (globalWsDb.deletedMessageIds.has(msgId)) {
              break;
            }
            const newMsg: DbMessage = {
              id: msgId,
              channel_id: row.channel_id || 'text-general',
              sender_id: senderId,
              sender_name: senderName,
              avatar_color: row.avatar_color || '#0066ff',
              sender_avatar_url: row.sender_avatar_url || '',
              content: row.content || '',
              attachment_url: row.attachment_url,
              attachment_type: row.attachment_type,
              attachment_name: row.attachment_name,
              timestamp: row.timestamp || ('Today at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })),
              created_at: Number(row.created_at) || Date.now(),
            };
            broadcastTable('messages', [newMsg]);
          }
          break;
        }

        case 'SQL_DELETE': {
          if (msg.table === 'messages' && msg.id) {
            globalWsDb.markMessageDeleted(msg.id);
            broadcastWss({ type: 'SQL_DELETE', table: 'messages', id: msg.id });
          }
          break;
        }

        case 'SQL_DELETE_CHANNEL': {
          if (msg.channel_id) {
            broadcastWss({ type: 'SQL_DELETE_CHANNEL', table: 'messages', channel_id: msg.channel_id });
          }
          break;
        }

        case 'SQL_DELETE_ALL': {
          globalWsDb.deletedMessageIds.clear();
          broadcastWss({ type: 'DB_CLEAR_MESSAGES' });
          break;
        }

        case 'RTC_SIGNAL': {
          const fromId = msg.fromUserId || boundUserId;
          const toId = msg.targetUserId;
          if (toId && toId !== fromId) {
            // Only route RTC signaling when both users are registered and share a media channel
            const fromUser = globalWsDb.getUser(fromId);
            const toUser = globalWsDb.getUser(toId);
            if (fromUser && toUser) {
              if (fromUser.current_channel !== toUser.current_channel) break;
              if (fromUser.current_channel !== 'video-general' && fromUser.current_channel !== 'voice-general') break;
            }

            const isVolatileAudio = msg.signal?.type === 'ws-audio';
            const signalPayload = {
              type: 'RTC_SIGNAL',
              fromUserId: fromId,
              targetUserId: toId,
              signal: msg.signal,
              sigId: isVolatileAudio ? undefined : msg.sigId,
            };

            const delivered = sendToUserSockets(toId, signalPayload);

            if (!delivered && !isVolatileAudio) {
              globalWsDb.addPendingSignal({
                id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                fromUserId: fromId || 'anon',
                targetUserId: toId,
                type: 'RTC_SIGNAL',
                signal: msg.signal,
                sigId: msg.sigId,
                timestamp: Date.now(),
              });
            }
          }
          break;
        }

        case 'MEDIA_FRAME':
        case 'MEDIA_AUDIO':
        case 'MEDIA_STOP':
        case 'media_packet': {
          const fromId = msg.fromUserId || boundUserId;
          const outbound = { ...msg, fromUserId: fromId };
          if (transport.kind === 'io') {
            transport.socket.broadcast.emit('media_packet', outbound);
            transport.socket.broadcast.emit('message', outbound);
          } else {
            activeIo?.emit('media_packet', outbound);
            activeIo?.emit('message', outbound);
          }
          if (rawWss) {
            const rawStr = JSON.stringify(outbound);
            rawWss.clients.forEach((client) => {
              if (client !== (transport.kind === 'ws' ? transport.socket : null) && client.readyState === RawWebSocket.OPEN) {
                try { client.send(rawStr); } catch {}
              }
            });
          }
          break;
        }

        case 'USER_OFFLINE':
        case 'USER_DISCONNECT': {
          const uId = msg.userId || boundUserId;
          if (uId) {
            const transports = userTransportsMap.get(uId);
            if (transports) {
              transports.delete(transport);
              if (transports.size === 0) {
                userTransportsMap.delete(uId);
              }
            }
            const user = globalWsDb.getUser(uId);
            const oldChannel = user?.current_channel;
            globalWsDb.deleteUser(uId);
            broadcastTable('users', globalWsDb.getUsers());
            if (oldChannel === 'video-general' || oldChannel === 'voice-general') {
              broadcastMediaPresence('USER_LEFT_MEDIA', uId, oldChannel);
            }
          }
          break;
        }

        case 'RTC_PRESENCE': {
          // Broadcast presence to all users in the same channel
          const channel = msg.channel;
          const userId = msg.userId;

          if (channel && userId) {
            console.log(`[RTC_PRESENCE] User ${userId} joined media channel ${channel}`);
            broadcastWss({
              type: 'RTC_PRESENCE',
              userId,
              channel,
              timestamp: Date.now(),
            });
          }
          break;
        }

        case 'PING': {
          sendOverTransport(transport, { type: 'PONG', timestamp: Date.now() });
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.warn('[WS DB] Message handling warning:', err);
    }
  });

  registerClose(() => {
    if (!boundUserId) return;
    const uId = boundUserId;
    const transports = userTransportsMap.get(uId);
    if (!transports) return;
    transports.delete(transport);
    if (transports.size === 0) {
      userTransportsMap.delete(uId);
      const timer = setTimeout(() => {
        disconnectTimers.delete(uId);
        if (userTransportsMap.has(uId)) return;
        const user = globalWsDb.getUser(uId);
        const oldChannel = user?.current_channel;
        globalWsDb.deleteUser(uId);
        broadcastTable('users', globalWsDb.getUsers());
        if (oldChannel === 'video-general' || oldChannel === 'voice-general') {
          broadcastMediaPresence('USER_LEFT_MEDIA', uId, oldChannel);
        }
      }, DISCONNECT_GRACE_MS);
      disconnectTimers.set(uId, timer);
    }
  });
}

export function handleRawWsDbUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
  if (!rawWss) {
    socket.destroy();
    return;
  }
  rawWss.handleUpgrade(req, socket, head, (wsClient) => {
    rawWss!.emit('connection', wsClient, req);
  });
}

export function initWebSocketDatabase(server: Server): void {
  const io = new SocketIOServer(server, {
    path: '/socket.io',
    cors: { origin: true, credentials: true },
    pingInterval: 10000,
    pingTimeout: 20000,
  });
  activeIo = io;

  rawWss = new WebSocketServer({ noServer: true });
  rawWss.on('connection', (wsClient) => {
    const transport: ClientTransport = { kind: 'ws', socket: wsClient };
    attachSharedConnection(
      transport,
      (cb) => wsClient.on('close', cb),
      (cb) =>
        wsClient.on('message', (data) => {
          try {
            const parsed = JSON.parse(typeof data === 'string' ? data : data.toString('utf8'));
            cb(parsed);
          } catch {}
        })
    );
  });

  io.on('connection', (socket) => {
    const transport: ClientTransport = { kind: 'io', socket };
    attachSharedConnection(
      transport,
      (cb) => socket.on('disconnect', cb),
      (cb) => socket.on('message', cb)
    );
    socket.on('media_packet', (data: any) => {
      try {
        socket.broadcast.emit('media_packet', data);
      } catch {}
    });
  });

  console.log('🔌 Socket.IO (/socket.io) & Native WebSocket (/ws-db) hub mounted');
}


