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
const USER_TTL_MS = 5 * 60 * 1000;
const SIGNAL_TTL_MS = 25000;

export function isMediaChannel(channel?: string | null): boolean {
  return channel === 'voice-general' || channel === 'video-general';
}

export interface ChannelClearInfo {
  channel_id: string;
  cleared_by?: string;
  cleared_by_name?: string;
  cleared_at: number;
}

export class WebSocketDatabase {
  public users: Map<string, DbUser> = new Map();
  public pendingSignals: Map<string, PendingSignal[]> = new Map(); // targetUserId -> signals
  public deletedMessageIds: Set<string> = new Set();
  public clearedChannels: Map<string, ChannelClearInfo> = new Map();
  /** messageId -> sender user id, so the server can verify delete permissions. */
  public messageSenders: Map<string, string> = new Map();
  public usersVersion = 0;

  public channels = [
    { id: 'text-general', name: 'general', type: 'text' },
    { id: 'video-general', name: 'general', type: 'video' },
  ];

  public bumpUsersVersion(): number {
    this.usersVersion += 1;
    return this.usersVersion;
  }

  public markMessageDeleted(messageId: string): void {
    if (!messageId) return;
    this.deletedMessageIds.add(messageId);
    this.messageSenders.delete(messageId);
    if (this.deletedMessageIds.size > 1000) {
      const oldest = this.deletedMessageIds.values().next().value;
      if (oldest) this.deletedMessageIds.delete(oldest);
    }
  }

  public rememberMessageSender(messageId: string, senderId?: string | null): void {
    if (!messageId || !senderId) return;
    this.messageSenders.set(String(messageId), String(senderId));
    if (this.messageSenders.size > 5000) {
      const oldest = this.messageSenders.keys().next().value;
      if (oldest) this.messageSenders.delete(oldest);
    }
  }

  /** True for moderators, admins, and head admins. */
  public isModeratorUser(userId?: string | null, username?: string | null): boolean {
    if (!userId && !username) return false;
    const user = userId ? this.getUser(userId) : null;
    const key = moderationStore.resolveAccountKey(userId, username || user?.username);
    return moderationStore.isModerator(key);
  }

  public markChannelCleared(info: ChannelClearInfo): ChannelClearInfo {
    const clean: ChannelClearInfo = {
      channel_id: String(info.channel_id),
      cleared_by: info.cleared_by ? String(info.cleared_by) : undefined,
      cleared_by_name: info.cleared_by_name ? String(info.cleared_by_name) : undefined,
      cleared_at: Number(info.cleared_at) || Date.now(),
    };
    const existing = this.clearedChannels.get(clean.channel_id);
    if (!existing || clean.cleared_at >= existing.cleared_at) {
      this.clearedChannels.set(clean.channel_id, clean);
      return clean;
    }
    return existing;
  }

  public getUsers(): DbUser[] {
    const now = Date.now();
    const active: DbUser[] = [];
    this.users.forEach((u, id) => {
      // 5 minutes TTL to prevent users from disappearing during idle or game sessions
      if (now - (u.updated_at || 0) < USER_TTL_MS) {
        active.push(u);
      } else {
        this.users.delete(id);
        this.pendingSignals.delete(id);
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
    this.pendingSignals.delete(userId);
    this.bumpUsersVersion();
  }

  public clearOtherScreenSharers(activeSharerId: string): void {
    this.users.forEach((u, uid) => {
      if (uid !== activeSharerId && u.is_screen_sharing) {
        u.is_screen_sharing = false;
      }
    });
  }

  public upsertUser(user: DbUser): void {
    const existing = this.users.get(user.id);
    const updated: DbUser = {
      ...(existing || {}),
      ...user,
      id: user.id,
      updated_at: Date.now(),
    };
    this.users.set(user.id, updated);
    this.bumpUsersVersion();
  }

  public addPendingSignal(signal: PendingSignal): void {
    const now = Date.now();
    const existing = this.pendingSignals.get(signal.targetUserId) || [];
    const fresh = existing.filter((s) => now - (s.timestamp || 0) < SIGNAL_TTL_MS);
    fresh.push({ ...signal, timestamp: signal.timestamp || now });
    if (fresh.length > 60) fresh.splice(0, fresh.length - 60);
    this.pendingSignals.set(signal.targetUserId, fresh);
  }

  public popPendingSignals(targetUserId: string): PendingSignal[] {
    const list = this.pendingSignals.get(targetUserId);
    this.pendingSignals.delete(targetUserId);
    if (!list || list.length === 0) return [];
    const now = Date.now();
    return list.filter((s) => now - (s.timestamp || 0) < SIGNAL_TTL_MS);
  }

  public clearPendingSignals(targetUserId: string): void {
    this.pendingSignals.delete(targetUserId);
  }
}

export const globalWsDb = new WebSocketDatabase();

let activeIo: SocketIOServer | null = null;
let rawWss: WebSocketServer | null = null;
type ClientTransport =
  | { kind: 'io'; socket: Socket }
  | { kind: 'ws'; socket: RawWebSocket };
const userTransportsMap = new Map<string, Set<ClientTransport>>();

function isTransportOpen(t: ClientTransport): boolean {
  return t.kind === 'io' ? t.socket.connected : t.socket.readyState === RawWebSocket.OPEN;
}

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

export function hasActiveTransports(userId: string): boolean {
  const transports = userTransportsMap.get(userId);
  if (!transports || transports.size === 0) return false;
  for (const t of Array.from(transports)) {
    if (isTransportOpen(t)) return true;
    transports.delete(t);
  }
  if (transports.size === 0) {
    userTransportsMap.delete(userId);
  }
  return false;
}

export function sendToUserSockets(targetUserId: string, payload: any): boolean {
  if (!targetUserId) return false;
  const transports = userTransportsMap.get(targetUserId);
  if (!transports || transports.size === 0) return false;
  let delivered = false;
  for (const t of Array.from(transports)) {
    if (!isTransportOpen(t)) {
      transports.delete(t);
      continue;
    }
    if (sendOverTransport(t, payload)) {
      delivered = true;
    } else {
      transports.delete(t);
    }
  }
  if (transports.size === 0) {
    userTransportsMap.delete(targetUserId);
  }
  return delivered;
}

export function broadcastWss(payload: any, excludeTransport?: ClientTransport) {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
  if (activeIo) {
    if (excludeTransport?.kind === 'io') {
      excludeTransport.socket.broadcast.emit('message', payload);
    } else {
      activeIo.emit('message', payload);
    }
  }
  if (rawWss) {
    rawWss.clients.forEach((client) => {
      if (excludeTransport?.kind === 'ws' && client === excludeTransport.socket) return;
      if (client.readyState === RawWebSocket.OPEN) {
        try {
          client.send(serialized);
        } catch {}
      }
    });
  }
}

function broadcastMediaPacketToRoom(outbound: any, fromUserId: string | null, senderTransport: ClientTransport) {
  const serialized = JSON.stringify(outbound);
  const deliveredSockets = new Set<any>();

  userTransportsMap.forEach((transports, uid) => {
    if (fromUserId && uid === fromUserId) return;
    const u = globalWsDb.getUser(uid);
    if (!u || !isMediaChannel(u.current_channel)) return;

    for (const t of Array.from(transports)) {
      if (t === senderTransport) continue;
      if (!isTransportOpen(t)) {
        transports.delete(t);
        continue;
      }
      if (deliveredSockets.has(t.socket)) continue;
      deliveredSockets.add(t.socket);
      try {
        if (t.kind === 'io') {
          t.socket.emit('media_packet', outbound);
        } else {
          t.socket.send(serialized);
        }
      } catch {
        transports.delete(t);
      }
    }
    if (transports.size === 0) {
      userTransportsMap.delete(uid);
    }
  });
}

export function broadcastTable(tableName: string, data: any) {
  broadcastWss({
    type: 'DB_SYNC',
    table: tableName,
    data: Array.isArray(data) ? data : [],
    version: tableName === 'users' ? globalWsDb.usersVersion : undefined,
    timestamp: Date.now(),
  });
}

const disconnectTimers = new Map<string, NodeJS.Timeout>();

export function broadcastMediaPresence(
  type: 'USER_JOINED_MEDIA' | 'USER_LEFT_MEDIA' | 'USER_MEDIA_UPDATE',
  userId: string,
  channel: string
) {
  broadcastWss({
    type,
    userId,
    channel,
    timestamp: Date.now(),
  });
}

function attachSharedConnection(
  transport: ClientTransport,
  registerClose: (cb: () => void) => void,
  registerMessage: (cb: (msg: any) => void) => void
): void {
  let boundUserId: string | null = null;

  sendOverTransport(transport, {
    type: 'DB_INIT',
    usersVersion: globalWsDb.usersVersion,
    tables: {
      users: globalWsDb.getUsers(),
      channels: globalWsDb.channels,
      deletedIds: Array.from(globalWsDb.deletedMessageIds).slice(-200),
      clearedChannels: Array.from(globalWsDb.clearedChannels.values()),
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
            const uId: string = String(msg.user.id);
            const prevBoundId = boundUserId;
            const replacedId: string | undefined =
              typeof msg.replacesUserId === 'string' && msg.replacesUserId && msg.replacesUserId !== uId
                ? msg.replacesUserId
                : prevBoundId && prevBoundId !== uId
                ? prevBoundId
                : undefined;

            let removedReplaced = false;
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
                if (staleUser) {
                  globalWsDb.deleteUser(replacedId);
                  removedReplaced = true;
                }
                if (isMediaChannel(staleChannel)) {
                  broadcastMediaPresence('USER_LEFT_MEDIA', replacedId, staleChannel!);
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
            const oldChannel = existingUser?.current_channel;
            const userObj: DbUser = {
              id: uId,
              username: msg.user.username || existingUser?.username || 'Player',
              avatar_color: msg.user.avatar_color || existingUser?.avatar_color || '#0066ff',
              avatar_url: msg.user.avatar_url ?? existingUser?.avatar_url ?? '',
              current_channel: msg.user.current_channel || existingUser?.current_channel || 'text-general',
              is_speaking:
                msg.user.is_speaking !== undefined
                  ? Boolean(msg.user.is_speaking)
                  : Boolean(existingUser?.is_speaking),
              is_muted:
                msg.user.is_muted !== undefined
                  ? Boolean(msg.user.is_muted)
                  : Boolean(existingUser?.is_muted),
              is_deafened:
                msg.user.is_deafened !== undefined
                  ? Boolean(msg.user.is_deafened)
                  : Boolean(existingUser?.is_deafened),
              has_video:
                msg.user.has_video !== undefined
                  ? Boolean(msg.user.has_video)
                  : Boolean(existingUser?.has_video),
              is_screen_sharing:
                msg.user.is_screen_sharing !== undefined
                  ? Boolean(msg.user.is_screen_sharing)
                  : Boolean(existingUser?.is_screen_sharing),
              activity: msg.user.activity ?? existingUser?.activity ?? '',
              typing_channel: msg.user.typing_channel ?? existingUser?.typing_channel ?? undefined,
              typing_at: msg.user.typing_at ?? existingUser?.typing_at ?? undefined,
              updated_at: Date.now(),
            };

            const activeBan = moderationStore.findActiveBan(uId, userObj.username);
            if (activeBan) {
              if (existingUser) {
                globalWsDb.deleteUser(uId);
              }
              if (existingUser || removedReplaced) {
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

            if (userObj.is_screen_sharing) {
              globalWsDb.clearOtherScreenSharers(uId);
            }

            const profileChanged =
              Boolean(existingUser) &&
              (existingUser!.username !== userObj.username ||
                existingUser!.avatar_color !== userObj.avatar_color ||
                (existingUser!.avatar_url || '') !== (userObj.avatar_url || ''));

            globalWsDb.upsertUser(userObj);
            broadcastTable('users', globalWsDb.getUsers());
            if (profileChanged) {
              broadcastWss({
                type: 'USER_PROFILE_UPDATED',
                id: uId,
                username: userObj.username,
                avatar_color: userObj.avatar_color,
                avatar_url: userObj.avatar_url || '',
                timestamp: Date.now(),
              });
            }

            if (moderationStore.activeAnnouncement) {
              sendOverTransport(transport, {
                type: 'MOD_EVENT',
                eventId: `ann-init-${moderationStore.activeAnnouncement.id}`,
                kind: 'ANNOUNCEMENT',
                announcement: moderationStore.activeAnnouncement,
                timestamp: Date.now(),
              });
            }

            if (isMediaChannel(userObj.current_channel)) {
              broadcastMediaPresence('USER_JOINED_MEDIA', uId, userObj.current_channel);
            } else if (isMediaChannel(oldChannel)) {
              broadcastMediaPresence('USER_LEFT_MEDIA', uId, oldChannel!);
            }

            const queued = globalWsDb.popPendingSignals(uId);
            queued.forEach((s) => sendOverTransport(transport, s));
          }
          break;
        }

        case 'SQL_UPDATE': {
          if (msg.table === 'users' && msg.id) {
            const targetId = String(msg.id);
            const patch = msg.set && typeof msg.set === 'object' ? { ...msg.set } : {};
            delete patch.id; // Prevent overwriting user ID

            const existing = globalWsDb.getUser(targetId);
            const activeBan = moderationStore.findActiveBan(targetId, existing?.username || patch.username);
            if (activeBan) {
              if (existing) {
                globalWsDb.deleteUser(targetId);
                broadcastTable('users', globalWsDb.getUsers());
              }
              break;
            }
            const oldChannel = existing?.current_channel || 'text-general';
            const updated: DbUser = {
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
              ...patch,
              id: targetId,
              updated_at: Date.now(),
            };

            if (updated.current_channel === 'text-general' || updated.current_channel === 'offline') {
              updated.has_video = false;
              updated.is_screen_sharing = false;
              updated.is_speaking = false;
            }

            if (patch.is_screen_sharing) {
              globalWsDb.clearOtherScreenSharers(targetId);
            }

            const profileChanged =
              (patch.username !== undefined && patch.username !== existing?.username) ||
              (patch.avatar_color !== undefined && patch.avatar_color !== existing?.avatar_color) ||
              (patch.avatar_url !== undefined && (patch.avatar_url || '') !== (existing?.avatar_url || ''));

            globalWsDb.upsertUser(updated);
            broadcastTable('users', globalWsDb.getUsers());
            if (profileChanged) {
              broadcastWss({
                type: 'USER_PROFILE_UPDATED',
                id: targetId,
                username: updated.username,
                avatar_color: updated.avatar_color,
                avatar_url: updated.avatar_url || '',
                timestamp: Date.now(),
              });
            }

            if (patch.current_channel !== undefined && patch.current_channel !== oldChannel) {
              const joinedMedia = isMediaChannel(patch.current_channel);
              const leftMedia = isMediaChannel(oldChannel);
              if (joinedMedia && !leftMedia) {
                broadcastMediaPresence('USER_JOINED_MEDIA', targetId, patch.current_channel);
              } else if (leftMedia && !joinedMedia) {
                broadcastMediaPresence('USER_LEFT_MEDIA', targetId, oldChannel);
              } else if (joinedMedia) {
                broadcastMediaPresence('USER_JOINED_MEDIA', targetId, patch.current_channel);
              }
            }

            if (
              patch.has_video !== undefined ||
              patch.is_muted !== undefined ||
              patch.is_screen_sharing !== undefined
            ) {
              broadcastMediaPresence('USER_MEDIA_UPDATE', targetId, updated.current_channel);
            }
          }
          break;
        }

        case 'GET_USERS': {
          sendOverTransport(transport, {
            type: 'DB_SYNC',
            table: 'users',
            data: globalWsDb.getUsers(),
            version: globalWsDb.usersVersion,
            timestamp: Date.now(),
          });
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
            const msgId = row.id || 'msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6);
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
              timestamp:
                row.timestamp ||
                'Today at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              created_at: Number(row.created_at) || Date.now(),
            };
            globalWsDb.rememberMessageSender(msgId, senderId);
            broadcastTable('messages', [newMsg]);
          }
          break;
        }

        case 'SQL_DELETE': {
          if (msg.table === 'messages' && msg.id) {
            const messageId = String(msg.id);
            const requesterId = boundUserId || (msg.requester_id ? String(msg.requester_id) : null);
            const requesterName = msg.requester_name ? String(msg.requester_name) : undefined;
            const knownSender =
              globalWsDb.messageSenders.get(messageId) ||
              (msg.sender_id ? String(msg.sender_id) : undefined);
            const isOwnMessage = Boolean(knownSender && requesterId && knownSender === requesterId);
            if (!isOwnMessage && !globalWsDb.isModeratorUser(requesterId, requesterName)) {
              break;
            }
            globalWsDb.markMessageDeleted(messageId);
            broadcastWss({ type: 'SQL_DELETE', table: 'messages', id: messageId });
          }
          break;
        }

        case 'SQL_DELETE_CHANNEL': {
          if (msg.channel_id) {
            const requesterId = boundUserId || (msg.requester_id ? String(msg.requester_id) : null);
            const requesterName = msg.requester_name ? String(msg.requester_name) : undefined;
            if (!globalWsDb.isModeratorUser(requesterId, requesterName)) {
              break;
            }
            const info = globalWsDb.markChannelCleared({
              channel_id: String(msg.channel_id),
              cleared_by: msg.cleared_by ? String(msg.cleared_by) : requesterId || undefined,
              cleared_by_name: msg.cleared_by_name ? String(msg.cleared_by_name) : undefined,
              cleared_at: Number(msg.cleared_at) || Date.now(),
            });
            broadcastWss({
              type: 'SQL_DELETE_CHANNEL',
              table: 'messages',
              ...info,
            });
          }
          break;
        }

        case 'SQL_DELETE_ALL': {
          globalWsDb.deletedMessageIds.clear();
          globalWsDb.clearedChannels.clear();
          broadcastWss({ type: 'DB_CLEAR_MESSAGES' });
          break;
        }

        case 'RTC_SIGNAL': {
          const fromId = msg.fromUserId || boundUserId;
          const toId = msg.targetUserId;
          if (toId && toId !== fromId) {
            // Treat voice-general and video-general as one shared media room; only drop if a registered user is explicitly offline
            const fromUser = fromId ? globalWsDb.getUser(fromId) : null;
            const toUser = globalWsDb.getUser(toId);
            if (fromUser && fromUser.current_channel === 'offline') break;
            if (toUser && toUser.current_channel === 'offline') break;

            const isVolatileAudio = msg.signal?.type === 'ws-audio';
            const signalPayload = {
              type: 'RTC_SIGNAL' as const,
              fromUserId: fromId,
              targetUserId: toId,
              signal: msg.signal,
              sigId: isVolatileAudio ? undefined : msg.sigId,
              timestamp: Date.now(),
            };

            const delivered = sendToUserSockets(toId, signalPayload);

            if (!delivered && !isVolatileAudio) {
              globalWsDb.addPendingSignal({
                id: msg.sigId || `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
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
          const fromId = msg.fromUserId || boundUserId || null;
          const outbound = { ...msg, fromUserId: fromId };
          broadcastMediaPacketToRoom(outbound, fromId, transport);
          break;
        }

        case 'USER_OFFLINE':
        case 'USER_DISCONNECT': {
          const uId = msg.userId || boundUserId;
          if (uId) {
            const transports = userTransportsMap.get(uId);
            if (transports) {
              transports.delete(transport);
              for (const t of Array.from(transports)) {
                if (!isTransportOpen(t)) transports.delete(t);
              }
              if (transports.size === 0) {
                userTransportsMap.delete(uId);
              }
            }
            // Only remove user if they have no other active tabs/sockets open
            if (!hasActiveTransports(uId)) {
              if (disconnectTimers.has(uId)) {
                clearTimeout(disconnectTimers.get(uId)!);
                disconnectTimers.delete(uId);
              }
              const user = globalWsDb.getUser(uId);
              const oldChannel = user?.current_channel;
              if (user) {
                globalWsDb.deleteUser(uId);
                broadcastTable('users', globalWsDb.getUsers());
              }
              if (isMediaChannel(oldChannel)) {
                broadcastMediaPresence('USER_LEFT_MEDIA', uId, oldChannel!);
              }
            }
          }
          break;
        }

        case 'RTC_PRESENCE': {
          const channel = msg.channel;
          const userId = msg.userId || boundUserId;
          if (channel && userId && isMediaChannel(channel)) {
            broadcastWss(
              {
                type: 'RTC_PRESENCE',
                userId,
                channel,
                timestamp: Date.now(),
              },
              transport
            );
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
    for (const t of Array.from(transports)) {
      if (!isTransportOpen(t)) transports.delete(t);
    }
    if (transports.size === 0) {
      userTransportsMap.delete(uId);
      if (disconnectTimers.has(uId)) {
        clearTimeout(disconnectTimers.get(uId)!);
      }
      const timer = setTimeout(() => {
        disconnectTimers.delete(uId);
        if (hasActiveTransports(uId)) return;
        const user = globalWsDb.getUser(uId);
        const oldChannel = user?.current_channel;
        if (user) {
          globalWsDb.deleteUser(uId);
          broadcastTable('users', globalWsDb.getUsers());
        } else {
          globalWsDb.clearPendingSignals(uId);
        }
        if (isMediaChannel(oldChannel)) {
          broadcastMediaPresence('USER_LEFT_MEDIA', uId, oldChannel!);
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
        if (!data || typeof data !== 'object') return;
        const fromId = data.fromUserId || null;
        broadcastMediaPacketToRoom(data, fromId, transport);
      } catch {}
    });
  });

  console.log('🔌 Socket.IO (/socket.io) & Native WebSocket (/ws-db) hub mounted');
}


