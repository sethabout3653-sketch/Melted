// Shared zero-Node-dependency WebSocket (Hibernation-aware) + REST signaling/presence hub core for Cloudflare Workers & Pages
export interface StoredCookieEntry {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  expires?: number;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
  updatedAt?: number;
}

function mergeCookieRecordMap(
  base: Record<string, StoredCookieEntry> | undefined,
  incoming: Record<string, StoredCookieEntry> | undefined
): Record<string, StoredCookieEntry> {
  const out: Record<string, StoredCookieEntry> = {};
  if (base && typeof base === 'object') {
    for (const [k, v] of Object.entries(base)) {
      if (v && typeof v === 'object' && v.name) out[k] = v;
    }
  }
  if (incoming && typeof incoming === 'object') {
    for (const [k, v] of Object.entries(incoming)) {
      if (!v || typeof v !== 'object' || !v.name) continue;
      const prev = out[k];
      if (!prev || (v.updatedAt || 0) >= (prev.updatedAt || 0)) {
        out[k] = v;
      }
    }
  }
  return out;
}

export interface EdgeUser {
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

export interface EdgeMessage {
  id: string;
  channel_id: string;
  sender_id: string;
  sender_name: string;
  avatar_color: string;
  sender_avatar_url?: string;
  content: string;
  attachment_url?: string;
  attachment_type?: string;
  attachment_name?: string;
  timestamp: string;
  created_at: number;
}

export interface EdgePendingSignal {
  id: string;
  fromUserId: string;
  targetUserId: string;
  type: 'RTC_SIGNAL';
  signal?: unknown;
  sigId?: string;
  timestamp: number;
}

interface SocketAttachment {
  boundUserId: string | null;
  room: string;
  connectedAt: number;
}

export interface CfStorageLike {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete?(key: string): Promise<boolean | void>;
  setAlarm?(scheduledTime: number | Date): Promise<void>;
  deleteAlarm?(): Promise<void>;
}

export interface CfDurableObjectState {
  storage?: CfStorageLike;
  acceptWebSocket?(ws: WebSocket, tags?: string[]): void;
  getWebSockets?(tag?: string): WebSocket[];
  setWebSocketAutoResponse?(pair: unknown): void;
  blockConcurrencyWhile?<T>(callback: () => Promise<T>): Promise<T>;
  waitUntil?(promise: Promise<unknown>): void;
}

interface PersistedHubState {
  users: Record<string, EdgeUser>;
  messages: EdgeMessage[];
  deletedIds: string[];
  pendingSignals: Record<string, EdgePendingSignal[]>;
  disconnectDeadlines: Record<string, number>;
}

const DISCONNECT_GRACE_MS = 20000;
const USER_TTL_MS = 300000;
const MAX_WS_MESSAGE_BYTES = 16 * 1024 * 1024;
const HUB_STATE_KEY = 'hub_state_v1';

export class CfHubCore {
  private users = new Map<string, EdgeUser>();
  private messages: EdgeMessage[] = [];
  private deletedIds = new Set<string>();
  private sockets = new Set<any>();
  private socketMeta = new WeakMap<any, SocketAttachment>();
  private pendingSignals = new Map<string, EdgePendingSignal[]>();
  private disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private disconnectDeadlines = new Map<string, number>();
  private rhCookieBuckets = new Map<string, { cookies: Record<string, StoredCookieEntry>; updatedAt: number }>();

  private readonly doState?: CfDurableObjectState;
  private readonly storage?: CfStorageLike;
  private readonly useHibernation: boolean;
  private hydrated = false;
  private hydratePromise: Promise<void> | null = null;
  private dirty = false;

  constructor(stateOrStorage?: CfDurableObjectState | CfStorageLike) {
    if (stateOrStorage && ('storage' in stateOrStorage || 'acceptWebSocket' in stateOrStorage)) {
      this.doState = stateOrStorage as CfDurableObjectState;
      this.storage = this.doState.storage;
      this.useHibernation = typeof this.doState.acceptWebSocket === 'function' && typeof this.doState.getWebSockets === 'function';
    } else {
      this.storage = stateOrStorage as CfStorageLike | undefined;
      this.useHibernation = false;
    }
  }

  public async hydrate(): Promise<void> {
    if (this.hydrated) return;
    if (this.storage) {
      try {
        const saved = await this.storage.get<PersistedHubState>(HUB_STATE_KEY);
        if (saved && typeof saved === 'object') {
          if (saved.users && typeof saved.users === 'object') {
            this.users = new Map(Object.entries(saved.users));
          }
          if (Array.isArray(saved.messages)) {
            this.messages = saved.messages.slice(-200);
          }
          if (Array.isArray(saved.deletedIds)) {
            this.deletedIds = new Set(saved.deletedIds.slice(-1000));
          }
          if (saved.pendingSignals && typeof saved.pendingSignals === 'object') {
            this.pendingSignals = new Map(Object.entries(saved.pendingSignals));
          }
          if (saved.disconnectDeadlines && typeof saved.disconnectDeadlines === 'object') {
            this.disconnectDeadlines = new Map(
              Object.entries(saved.disconnectDeadlines).map(([k, v]) => [k, Number(v) || 0])
            );
          }
        }
      } catch (err) {
        console.error('[CfHubCore] Hydrate error:', err);
      }
    }
    this.hydrated = true;
  }

  public async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    if (!this.hydratePromise) {
      this.hydratePromise = this.hydrate().finally(() => {
        this.hydratePromise = null;
      });
    }
    await this.hydratePromise;
  }

  private async persistState(): Promise<void> {
    if (!this.storage) return;
    const payload: PersistedHubState = {
      users: Object.fromEntries(this.users.entries()),
      messages: this.messages.slice(-200),
      deletedIds: Array.from(this.deletedIds).slice(-1000),
      pendingSignals: Object.fromEntries(this.pendingSignals.entries()),
      disconnectDeadlines: Object.fromEntries(this.disconnectDeadlines.entries()),
    };
    this.dirty = false;
    try {
      await this.storage.put(HUB_STATE_KEY, payload);
    } catch (err) {
      console.error('[CfHubCore] Persist error:', err);
    }
  }

  private flushPersistAsync(): void {
    if (!this.storage || !this.dirty) return;
    const p = this.persistState();
    if (typeof this.doState?.waitUntil === 'function') {
      this.doState.waitUntil(p);
    } else {
      void p;
    }
  }

  private schedulePersist(): void {
    this.dirty = true;
    this.flushPersistAsync();
  }

  private async syncNextAlarm(): Promise<void> {
    if (!this.storage?.setAlarm) return;
    let earliest: number | null = null;
    for (const deadline of this.disconnectDeadlines.values()) {
      if (deadline > 0 && (earliest === null || deadline < earliest)) {
        earliest = deadline;
      }
    }
    try {
      if (earliest !== null) {
        await this.storage.setAlarm(Math.max(Date.now() + 250, earliest));
      } else if (typeof this.storage.deleteAlarm === 'function') {
        await this.storage.deleteAlarm();
      }
    } catch {}
  }

  private getAllSockets(): any[] {
    if (this.useHibernation && this.doState?.getWebSockets) {
      try {
        return this.doState.getWebSockets();
      } catch {}
    }
    return Array.from(this.sockets);
  }

  private getAttachment(ws: any): SocketAttachment {
    const cached = this.socketMeta.get(ws);
    if (cached) return cached;
    if (typeof ws?.deserializeAttachment === 'function') {
      try {
        const data = ws.deserializeAttachment();
        if (data && typeof data === 'object') {
          const restored: SocketAttachment = {
            boundUserId: typeof data.boundUserId === 'string' ? data.boundUserId : null,
            room: typeof data.room === 'string' ? data.room : 'global',
            connectedAt: Number(data.connectedAt) || Date.now(),
          };
          this.socketMeta.set(ws, restored);
          return restored;
        }
      } catch {}
    }
    const fallback: SocketAttachment = { boundUserId: null, room: 'global', connectedAt: Date.now() };
    this.socketMeta.set(ws, fallback);
    return fallback;
  }

  private setAttachment(ws: any, next: SocketAttachment): void {
    this.socketMeta.set(ws, next);
    if (typeof ws?.serializeAttachment === 'function') {
      try {
        ws.serializeAttachment(next);
      } catch {}
    }
  }

  private getLiveSocketsForUser(userId: string): any[] {
    if (!userId) return [];
    const matched: any[] = [];
    for (const sock of this.getAllSockets()) {
      const meta = this.getAttachment(sock);
      if (meta.boundUserId === userId) {
        matched.push(sock);
      }
    }
    return matched;
  }

  private safeSocketSend(sock: any, data: string): boolean {
    try {
      if (typeof sock?.readyState === 'number' && sock.readyState !== 1) {
        return false;
      }
      sock.send(data);
      return true;
    } catch {
      this.sockets.delete(sock);
      return false;
    }
  }

  private markDeleted(id: string): void {
    if (!id) return;
    this.deletedIds.add(id);
    if (this.deletedIds.size > 1000) {
      const oldest = this.deletedIds.values().next().value;
      if (oldest) this.deletedIds.delete(oldest);
    }
  }

  public readonly channels = [
    { id: 'text-general', name: 'general', type: 'text' },
    { id: 'voice-general', name: 'general', type: 'voice' },
    { id: 'video-general', name: 'general', type: 'video' },
  ];

  public getUsers(): EdgeUser[] {
    const now = Date.now();
    const activeUserIdsWithSockets = new Set<string>();
    for (const sock of this.getAllSockets()) {
      const uid = this.getAttachment(sock).boundUserId;
      if (uid) activeUserIdsWithSockets.add(uid);
    }

    const active: EdgeUser[] = [];
    let removedAny = false;
    for (const [id, u] of this.users.entries()) {
      const hasLiveSocket = activeUserIdsWithSockets.has(id);
      if (hasLiveSocket || now - (u.updated_at || 0) < USER_TTL_MS) {
        active.push(u);
      } else {
        this.users.delete(id);
        removedAny = true;
      }
    }
    if (removedAny) this.schedulePersist();

    return active.sort((a, b) => {
      const nameA = (a.username || '').toLowerCase();
      const nameB = (b.username || '').toLowerCase();
      if (nameA !== nameB) return nameA.localeCompare(nameB);
      return (a.id || '').localeCompare(b.id || '');
    });
  }

  private broadcast(payload: unknown): void {
    const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
    for (const sock of this.getAllSockets()) {
      this.safeSocketSend(sock, data);
    }
  }

  private broadcastUsers(): void {
    this.broadcast({
      type: 'DB_SYNC',
      table: 'users',
      data: this.getUsers(),
      timestamp: Date.now(),
    });
  }

  private sendToUserSockets(targetUserId: string, payload: unknown): boolean {
    if (!targetUserId) return false;
    const targetSockets = this.getLiveSocketsForUser(targetUserId);
    if (targetSockets.length === 0) return false;
    const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
    let delivered = false;
    for (const sock of targetSockets) {
      if (this.safeSocketSend(sock, raw)) {
        delivered = true;
      }
    }
    return delivered;
  }

  private addPendingSignal(sig: EdgePendingSignal): void {
    const list = this.pendingSignals.get(sig.targetUserId) || [];
    list.push(sig);
    if (list.length > 50) list.shift();
    this.pendingSignals.set(sig.targetUserId, list);
    this.schedulePersist();
  }

  private popPendingSignals(userId: string): EdgePendingSignal[] {
    const list = this.pendingSignals.get(userId) || [];
    if (list.length > 0) {
      this.pendingSignals.delete(userId);
      this.schedulePersist();
    }
    return list;
  }

  private upsertUser(userInput: Partial<EdgeUser> & { id: string }): EdgeUser {
    const existing = this.users.get(userInput.id);
    const updated: EdgeUser = {
      id: userInput.id,
      username: userInput.username || existing?.username || 'Player',
      avatar_color: userInput.avatar_color || existing?.avatar_color || '#0066ff',
      avatar_url: userInput.avatar_url ?? existing?.avatar_url ?? '',
      current_channel: (userInput.current_channel || existing?.current_channel || 'text-general') as EdgeUser['current_channel'],
      is_speaking: userInput.is_speaking !== undefined ? Boolean(userInput.is_speaking) : Boolean(existing?.is_speaking),
      is_muted: userInput.is_muted !== undefined ? Boolean(userInput.is_muted) : Boolean(existing?.is_muted),
      is_deafened: userInput.is_deafened !== undefined ? Boolean(userInput.is_deafened) : Boolean(existing?.is_deafened),
      has_video: userInput.has_video !== undefined ? Boolean(userInput.has_video) : Boolean(existing?.has_video),
      is_screen_sharing:
        userInput.is_screen_sharing !== undefined ? Boolean(userInput.is_screen_sharing) : Boolean(existing?.is_screen_sharing),
      is_hand_raised:
        userInput.is_hand_raised !== undefined ? Boolean(userInput.is_hand_raised) : Boolean(existing?.is_hand_raised),
      activity: userInput.activity ?? existing?.activity ?? '',
      typing_channel: userInput.typing_channel ?? existing?.typing_channel,
      typing_at: userInput.typing_at ?? existing?.typing_at,
      updated_at: Date.now(),
    };

    if (updated.current_channel === 'text-general' || updated.current_channel === 'offline') {
      updated.has_video = false;
      updated.is_screen_sharing = false;
      updated.is_speaking = false;
      updated.is_hand_raised = false;
    }

    if (userInput.is_screen_sharing) {
      for (const [uid, u] of this.users.entries()) {
        if (uid !== userInput.id && u.is_screen_sharing) {
          u.is_screen_sharing = false;
        }
      }
    }

    this.users.set(updated.id, updated);
    this.schedulePersist();
    return updated;
  }

  private removeUserImmediate(userId: string): void {
    const existing = this.users.get(userId);
    const oldChannel = existing?.current_channel;
    const removedDeadline = this.disconnectDeadlines.delete(userId);
    const removedUser = this.users.delete(userId);
    if (removedDeadline || removedUser) {
      this.schedulePersist();
    }
    this.broadcastUsers();
    if (oldChannel === 'voice-general' || oldChannel === 'video-general') {
      this.broadcast({
        type: 'USER_LEFT_MEDIA',
        userId,
        channel: oldChannel,
        timestamp: Date.now(),
      });
    }
  }

  public async handleRequest(request: Request): Promise<Response> {
    await this.ensureHydrated();
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '');
    const upgradeHeader = request.headers.get('Upgrade');
    if (upgradeHeader && upgradeHeader.toLowerCase() === 'websocket') {
      return this.handleWebSocket(request);
    }
    if (pathname === '/ws-db' && request.method !== 'OPTIONS') {
      return new Response('Expected WebSocket Upgrade', {
        status: 426,
        headers: {
          Upgrade: 'websocket',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }
    return this.handleHttpRequest(request);
  }

  public handleWebSocket(request: Request): Response {
    const WebSocketPairCtor = (globalThis as any).WebSocketPair;
    if (!WebSocketPairCtor) {
      return new Response('WebSocketPair not available in this runtime', { status: 501 });
    }

    const reqUrl = new URL(request.url);
    const room = (reqUrl.searchParams.get('room') || request.headers.get('x-room-id') || 'global')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64) || 'global';

    const pair = new WebSocketPairCtor();
    const [client, server] = [pair[0], pair[1]];

    const attachment: SocketAttachment = {
      boundUserId: null,
      room,
      connectedAt: Date.now(),
    };

    if (this.useHibernation && this.doState?.acceptWebSocket) {
      // Cloudflare Durable Object Hibernation API: socket survives hibernation without holding open JS event listeners
      this.doState.acceptWebSocket(server, [`room:${room}`]);
      this.setAttachment(server, attachment);
    } else {
      // Standard stateless isolate fallback (Pages Functions without DO binding)
      server.accept();
      this.sockets.add(server);
      this.setAttachment(server, attachment);

      server.addEventListener('message', (event: any) => {
        void this.handleWebSocketMessage(server, event.data);
      });
      const onCloseOrError = () => {
        void this.handleWebSocketClose(server);
      };
      server.addEventListener('close', onCloseOrError);
      server.addEventListener('error', onCloseOrError);
    }

    // Send initial hydrated snapshot to newly connected socket
    this.safeSocketSend(
      server,
      JSON.stringify({
        type: 'DB_INIT',
        room,
        hibernation: this.useHibernation,
        tables: {
          users: this.getUsers(),
          messages: this.messages.filter((m) => !this.deletedIds.has(m.id)),
          channels: this.channels,
          deletedIds: Array.from(this.deletedIds).slice(-200),
        },
      })
    );

    const headers: Record<string, string> = {};
    const requestedProto = request.headers.get('Sec-WebSocket-Protocol');
    if (requestedProto) {
      const firstProto = requestedProto.split(',')[0]?.trim();
      if (firstProto) headers['Sec-WebSocket-Protocol'] = firstProto;
    }

    return new Response(null, {
      status: 101,
      webSocket: client,
      headers,
    } as any);
  }

  public async handleWebSocketMessage(ws: any, rawData: string | ArrayBuffer | ArrayBufferView): Promise<void> {
    await this.ensureHydrated();

    const byteLen =
      typeof rawData === 'string'
        ? rawData.length
        : rawData instanceof ArrayBuffer
        ? rawData.byteLength
        : rawData?.byteLength || 0;

    if (byteLen > MAX_WS_MESSAGE_BYTES) {
      try {
        ws.close(1009, 'Message exceeds 16 MiB limit');
      } catch {}
      await this.handleWebSocketClose(ws, 1009, 'Message too big');
      return;
    }

    const text =
      typeof rawData === 'string'
        ? rawData
        : new TextDecoder().decode(
            rawData instanceof ArrayBuffer
              ? new Uint8Array(rawData)
              : new Uint8Array(rawData.buffer, rawData.byteOffset, rawData.byteLength)
          );

    if (!text) return;

    const trimmed = text.trim();
    if (trimmed === 'PING' || trimmed === 'ping') {
      this.safeSocketSend(ws, 'PONG');
      return;
    }
    if (trimmed === 'PONG' || trimmed === 'pong') return;

    try {
      const msg = JSON.parse(trimmed);
      if (!msg || typeof msg !== 'object') return;

      const meta = this.getAttachment(ws);
      let boundUserId = meta.boundUserId;

      if (boundUserId) {
        const u = this.users.get(boundUserId);
        if (u) u.updated_at = Date.now();
      }

      switch (msg.type) {
        case 'PING':
        case 'KEEPALIVE': {
          this.safeSocketSend(ws, JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
          break;
        }

        case 'PONG':
          break;

        case 'GET_USERS': {
          this.safeSocketSend(
            ws,
            JSON.stringify({
              type: 'DB_SYNC',
              table: 'users',
              data: this.getUsers(),
              timestamp: Date.now(),
            })
          );
          break;
        }

        case 'REGISTER_USER': {
          if (msg.user && typeof msg.user.id === 'string') {
            const uId = msg.user.id;
            const prevBoundId = boundUserId;
            const replacedId =
              typeof msg.replacesUserId === 'string' && msg.replacesUserId && msg.replacesUserId !== uId
                ? msg.replacesUserId
                : prevBoundId && prevBoundId !== uId
                ? prevBoundId
                : undefined;

            if (replacedId) {
              const staleTimer = this.disconnectTimers.get(replacedId);
              if (staleTimer) {
                clearTimeout(staleTimer);
                this.disconnectTimers.delete(replacedId);
              }
              this.disconnectDeadlines.delete(replacedId);

              // Clear old attachment from current socket first
              this.setAttachment(ws, { ...meta, boundUserId: uId });

              const remainingForReplaced = this.getLiveSocketsForUser(replacedId);
              if (remainingForReplaced.length === 0 || replacedId === msg.replacesUserId) {
                const staleUser = this.users.get(replacedId);
                const staleChannel = staleUser?.current_channel;
                this.users.delete(replacedId);
                if (staleChannel === 'voice-general' || staleChannel === 'video-general') {
                  this.broadcast({
                    type: 'USER_LEFT_MEDIA',
                    userId: replacedId,
                    channel: staleChannel,
                    timestamp: Date.now(),
                  });
                }
              }
            } else {
              this.setAttachment(ws, { ...meta, boundUserId: uId });
            }

            boundUserId = uId;

            const pendingTimer = this.disconnectTimers.get(uId);
            if (pendingTimer) {
              clearTimeout(pendingTimer);
              this.disconnectTimers.delete(uId);
            }
            if (this.disconnectDeadlines.delete(uId)) {
              await this.syncNextAlarm();
            }

            const userObj = this.upsertUser({ ...msg.user, id: uId });
            this.broadcastUsers();

            if (userObj.current_channel === 'voice-general' || userObj.current_channel === 'video-general') {
              this.broadcast({
                type: 'USER_JOINED_MEDIA',
                userId: uId,
                channel: userObj.current_channel,
                timestamp: Date.now(),
              });
            }

            const queued = this.popPendingSignals(uId);
            for (const sig of queued) {
              this.safeSocketSend(ws, JSON.stringify(sig));
            }
            await this.persistState();
          }
          break;
        }

        case 'SQL_INSERT': {
          if (msg.table === 'messages' && msg.row) {
            const row = msg.row;
            const msgId = row.id || 'msg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
            if (this.deletedIds.has(msgId)) break;
            const newMsg: EdgeMessage = {
              id: msgId,
              channel_id: row.channel_id || 'text-general',
              sender_id: row.sender_id || boundUserId || 'anon',
              sender_name: row.sender_name || 'Player',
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
            if (!this.messages.some((m) => m.id === newMsg.id)) {
              this.messages.push(newMsg);
              if (this.messages.length > 200) this.messages.shift();
              this.schedulePersist();
            }

            this.broadcast({
              type: 'DB_SYNC',
              table: 'messages',
              data: [newMsg],
              timestamp: Date.now(),
            });
          }
          break;
        }

        case 'SQL_UPDATE': {
          if (msg.table === 'users' && msg.id) {
            const existing = this.users.get(msg.id);
            const oldChannel = existing?.current_channel || 'text-general';
            const updated = this.upsertUser({
              ...(existing || {}),
              ...(msg.set || {}),
              id: msg.id,
            });

            this.broadcastUsers();

            if (msg.set?.current_channel !== undefined && msg.set.current_channel !== oldChannel) {
              if (msg.set.current_channel === 'voice-general' || msg.set.current_channel === 'video-general') {
                this.broadcast({
                  type: 'USER_JOINED_MEDIA',
                  userId: msg.id,
                  channel: msg.set.current_channel,
                  timestamp: Date.now(),
                });
              }
              if (oldChannel === 'voice-general' || oldChannel === 'video-general') {
                this.broadcast({
                  type: 'USER_LEFT_MEDIA',
                  userId: msg.id,
                  channel: oldChannel,
                  timestamp: Date.now(),
                });
              }
            }

            if (
              msg.set?.has_video !== undefined ||
              msg.set?.is_muted !== undefined ||
              msg.set?.is_screen_sharing !== undefined ||
              msg.set?.is_hand_raised !== undefined
            ) {
              this.broadcast({
                type: 'USER_MEDIA_UPDATE',
                userId: msg.id,
                channel: updated.current_channel,
                timestamp: Date.now(),
              });
            }
          }
          break;
        }

        case 'SQL_DELETE': {
          if (msg.table === 'messages' && msg.id) {
            this.markDeleted(msg.id);
            const idx = this.messages.findIndex((m) => m.id === msg.id);
            if (idx >= 0) this.messages.splice(idx, 1);
            this.schedulePersist();
            this.broadcast({ type: 'SQL_DELETE', table: 'messages', id: msg.id });
          }
          break;
        }

        case 'SQL_DELETE_CHANNEL': {
          if (msg.channel_id) {
            this.messages.forEach((m) => {
              if (m.channel_id === msg.channel_id) this.markDeleted(m.id);
            });
            this.messages = this.messages.filter((m) => m.channel_id !== msg.channel_id);
            this.schedulePersist();
            this.broadcast({
              type: 'SQL_DELETE_CHANNEL',
              table: 'messages',
              channel_id: msg.channel_id,
            });
          }
          break;
        }

        case 'SQL_DELETE_ALL': {
          this.messages = [];
          this.deletedIds.clear();
          this.schedulePersist();
          this.broadcast({ type: 'DB_CLEAR_MESSAGES' });
          break;
        }

        case 'RTC_SIGNAL': {
          const fromId = msg.fromUserId || boundUserId;
          if (msg.targetUserId && msg.targetUserId !== fromId) {
            const isVolatileAudio = msg.signal?.type === 'ws-audio';
            const signalPayload = {
              type: 'RTC_SIGNAL' as const,
              fromUserId: fromId || 'anon',
              targetUserId: msg.targetUserId,
              signal: msg.signal,
              sigId: isVolatileAudio ? undefined : msg.sigId,
              timestamp: Date.now(),
            };

            const delivered = this.sendToUserSockets(msg.targetUserId, signalPayload);
            if (!delivered && !isVolatileAudio) {
              this.addPendingSignal({
                id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                fromUserId: signalPayload.fromUserId,
                targetUserId: msg.targetUserId,
                type: 'RTC_SIGNAL',
                signal: msg.signal,
                sigId: msg.sigId,
                timestamp: Date.now(),
              });
            }
          }
          break;
        }

        case 'USER_CALL': {
          if (msg.targetUserId) {
            this.sendToUserSockets(msg.targetUserId, {
              type: 'USER_CALL',
              fromUserId: msg.fromUserId || boundUserId,
              fromUserName: msg.fromUserName,
              callType: msg.callType,
            });
          }
          break;
        }

        case 'USER_OFFLINE':
        case 'USER_DISCONNECT': {
          const uId = msg.userId || boundUserId;
          if (uId) {
            const timer = this.disconnectTimers.get(uId);
            if (timer) {
              clearTimeout(timer);
              this.disconnectTimers.delete(uId);
            }
            if (uId === boundUserId) {
              this.setAttachment(ws, { ...meta, boundUserId: null });
            }
            this.removeUserImmediate(uId);
            await this.syncNextAlarm();
          }
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('[Cloudflare WS] Message error:', err);
    }
  }

  public async handleWebSocketClose(ws: any, _code?: number, _reason?: string): Promise<void> {
    await this.ensureHydrated();
    const meta = this.getAttachment(ws);
    const boundUserId = meta.boundUserId;
    this.sockets.delete(ws);

    if (boundUserId) {
      this.setAttachment(ws, { ...meta, boundUserId: null });
    }

    try {
      ws.close?.();
    } catch {}

    if (boundUserId) {
      const remaining = this.getLiveSocketsForUser(boundUserId).filter((s) => s !== ws);
      if (remaining.length === 0) {
        if (this.storage?.setAlarm) {
          // Hibernation-safe Durable Object alarm grace period
          this.disconnectDeadlines.set(boundUserId, Date.now() + DISCONNECT_GRACE_MS);
          await this.persistState();
          await this.syncNextAlarm();
        } else {
          // Non-DO isolate fallback
          const timer = setTimeout(() => {
            this.disconnectTimers.delete(boundUserId);
            if (this.getLiveSocketsForUser(boundUserId).length > 0) return;
            this.removeUserImmediate(boundUserId);
          }, DISCONNECT_GRACE_MS);
          this.disconnectTimers.set(boundUserId, timer);
        }
      }
    }
  }

  public async handleAlarm(): Promise<void> {
    await this.ensureHydrated();
    const now = Date.now();
    let changed = false;

    for (const [uId, deadline] of Array.from(this.disconnectDeadlines.entries())) {
      if (now >= deadline) {
        this.disconnectDeadlines.delete(uId);
        changed = true;
        if (this.getLiveSocketsForUser(uId).length === 0) {
          this.removeUserImmediate(uId);
        }
      }
    }

    if (changed) {
      await this.persistState();
      await this.syncNextAlarm();
    }
  }

  public async handleHttpRequest(request: Request): Promise<Response> {
    await this.ensureHydrated();
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '');
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': '*',
      'Cache-Control': 'no-store',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers });

    try {
      if (request.method === 'GET' && pathname === '/api/watch-history') {
        const userId = url.searchParams.get('userId') || 'guest';
        const stored = this.storage
          ? await this.storage.get<{ items: unknown[]; removedIds?: Record<string, number>; updatedAt: number }>(`watch_history:${userId}`)
          : undefined;
        return json(stored || { items: [], removedIds: {}, updatedAt: 0 });
      }

      if (request.method === 'POST' && pathname === '/api/watch-history') {
        const body = (await request.json().catch(() => ({}))) as any;
        const { userId, items, removedIds, updatedAt } = body || {};
        if (!userId || typeof userId !== 'string') {
          return json({ error: 'Missing userId' }, 400);
        }
        const storageKey = `watch_history:${userId}`;
        const existing = this.storage
          ? await this.storage.get<{ items: unknown[]; removedIds?: Record<string, number>; updatedAt: number }>(storageKey)
          : undefined;
        const nextTs = typeof updatedAt === 'number' && Number.isFinite(updatedAt) ? updatedAt : Date.now();
        if (existing && typeof existing.updatedAt === 'number' && existing.updatedAt > nextTs) {
          return json({ success: true, ...existing });
        }
        const cleanItems = Array.isArray(items) ? items.slice(0, 40) : [];
        const cleanRemoved = removedIds && typeof removedIds === 'object' ? removedIds : {};
        const updated = {
          items: cleanItems,
          removedIds: cleanRemoved,
          updatedAt: nextTs,
        };
        if (this.storage) {
          await this.storage.put(storageKey, updated);
        }
        return json({ success: true, ...updated });
      }

      if (request.method === 'GET' && pathname === '/api/ws-db/snapshot') {
        return json({
          success: true,
          users: this.getUsers(),
          channels: this.channels,
          hibernation: this.useHibernation,
          socketCount: this.getAllSockets().length,
          timestamp: Date.now(),
        });
      }

      if (request.method === 'POST' && pathname === '/api/ws-db/register') {
        const body = (await request.json().catch(() => ({}))) as any;
        const user = body?.user;
        if (!user || !user.id) return json({ error: 'Missing user object or user.id' }, 400);
        const replacesUserId = typeof body?.replacesUserId === 'string' ? body.replacesUserId : '';
        if (replacesUserId && replacesUserId !== user.id) {
          this.users.delete(replacesUserId);
          this.disconnectDeadlines.delete(replacesUserId);
        }
        this.disconnectDeadlines.delete(user.id);
        const userObj = this.upsertUser(user);
        this.broadcastUsers();
        return json({ success: true, user: userObj, users: this.getUsers() });
      }

      if (request.method === 'POST' && pathname === '/api/ws-db/update-user') {
        const body = (await request.json().catch(() => ({}))) as any;
        const { id, set } = body || {};
        if (!id || !set) return json({ error: 'Missing id or set parameters' }, 400);
        const existing = this.users.get(id);
        const oldChannel = existing?.current_channel || 'text-general';
        const updated = this.upsertUser({ ...(existing || {}), ...set, id });
        this.broadcastUsers();
        if (set.current_channel !== undefined && set.current_channel !== oldChannel) {
          if (set.current_channel === 'voice-general' || set.current_channel === 'video-general') {
            this.broadcast({
              type: 'USER_JOINED_MEDIA',
              userId: id,
              channel: set.current_channel,
              timestamp: Date.now(),
            });
          }
          if (oldChannel === 'voice-general' || oldChannel === 'video-general') {
            this.broadcast({
              type: 'USER_LEFT_MEDIA',
              userId: id,
              channel: oldChannel,
              timestamp: Date.now(),
            });
          }
        }
        return json({ success: true, user: updated, users: this.getUsers() });
      }

      if (request.method === 'POST' && pathname === '/api/ws-db/leave') {
        const body = (await request.json().catch(() => ({}))) as any;
        if (body?.id) {
          this.removeUserImmediate(body.id);
        }
        return json({ success: true });
      }

      if (request.method === 'POST' && pathname === '/api/ws-db/message') {
        const body = (await request.json().catch(() => ({}))) as any;
        const row = body?.row;
        if (!row || !row.id) return json({ error: 'Missing message row' }, 400);
        if (this.deletedIds.has(row.id)) return json({ success: true, deleted: true });
        const newMsg: EdgeMessage = {
          id: row.id,
          channel_id: row.channel_id || 'text-general',
          sender_id: row.sender_id || 'anon',
          sender_name: row.sender_name || 'Player',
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
        if (!this.messages.some((m) => m.id === newMsg.id)) {
          this.messages.push(newMsg);
          if (this.messages.length > 200) this.messages.shift();
          this.schedulePersist();
        }
        this.broadcast({
          type: 'DB_SYNC',
          table: 'messages',
          data: [newMsg],
          timestamp: Date.now(),
        });
        return json({ success: true, message: newMsg });
      }

      if (request.method === 'DELETE' && pathname.startsWith('/api/ws-db/message/')) {
        const messageId = decodeURIComponent(pathname.slice('/api/ws-db/message/'.length));
        if (messageId) {
          this.markDeleted(messageId);
          const idx = this.messages.findIndex((m) => m.id === messageId);
          if (idx >= 0) this.messages.splice(idx, 1);
          this.schedulePersist();
          this.broadcast({ type: 'SQL_DELETE', table: 'messages', id: messageId });
        }
        return json({ success: true });
      }

      if (request.method === 'DELETE' && pathname.startsWith('/api/ws-db/channel-messages/')) {
        const channelId = decodeURIComponent(pathname.slice('/api/ws-db/channel-messages/'.length));
        if (channelId) {
          this.messages.forEach((m) => {
            if (m.channel_id === channelId) this.markDeleted(m.id);
          });
          this.messages = this.messages.filter((m) => m.channel_id !== channelId);
          this.schedulePersist();
          this.broadcast({ type: 'SQL_DELETE_CHANNEL', table: 'messages', channel_id: channelId });
        }
        return json({ success: true });
      }

      if (request.method === 'DELETE' && pathname === '/api/ws-db/messages/all') {
        this.messages = [];
        this.deletedIds.clear();
        this.schedulePersist();
        this.broadcast({ type: 'DB_CLEAR_MESSAGES' });
        return json({ success: true });
      }

      if (request.method === 'POST' && pathname === '/api/ws-db/signal') {
        const body = (await request.json().catch(() => ({}))) as any;
        const { fromUserId, targetUserId, signal, sigId } = body || {};
        if (!targetUserId || targetUserId === fromUserId) {
          return json({ error: 'Invalid targetUserId' }, 400);
        }
        const payload = {
          type: 'RTC_SIGNAL' as const,
          fromUserId,
          targetUserId,
          signal,
          sigId,
          timestamp: Date.now(),
        };
        const delivered = this.sendToUserSockets(targetUserId, payload);
        if (!delivered) {
          this.addPendingSignal({
            id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            fromUserId,
            targetUserId,
            type: 'RTC_SIGNAL',
            signal,
            sigId,
            timestamp: Date.now(),
          });
        }
        return json({ success: true });
      }

      if (request.method === 'GET' && pathname.startsWith('/api/ws-db/signals/')) {
        const userId = decodeURIComponent(pathname.slice('/api/ws-db/signals/'.length));
        const signals = userId ? this.popPendingSignals(userId) : [];
        return json({ success: true, signals });
      }

      if (request.method === 'GET' && pathname === '/api/ws-db/rh-cookies') {
        const bucketKey = (url.searchParams.get('key') || 'default').trim() || 'default';
        let bucket = this.rhCookieBuckets.get(bucketKey);
        if (!bucket && this.storage) {
          try {
            const persisted = await this.storage.get<{ cookies: Record<string, StoredCookieEntry>; updatedAt: number }>(
              `rh_cookies:${bucketKey}`
            );
            if (persisted && typeof persisted === 'object' && persisted.cookies) {
              bucket = persisted;
              this.rhCookieBuckets.set(bucketKey, persisted);
            }
          } catch {}
        }
        return json({
          success: true,
          cookies: bucket?.cookies || {},
          updatedAt: bucket?.updatedAt || 0,
        });
      }

      if (request.method === 'POST' && pathname === '/api/ws-db/rh-cookies') {
        const body = (await request.json().catch(() => ({}))) as {
          key?: string;
          cookies?: Record<string, StoredCookieEntry>;
        };
        const bucketKey = String(body?.key || 'default').trim() || 'default';
        const incoming = body?.cookies;
        if (!incoming || typeof incoming !== 'object') {
          return json({ error: 'Missing cookies map' }, 400);
        }
        let existing = this.rhCookieBuckets.get(bucketKey);
        if (!existing && this.storage) {
          try {
            existing = await this.storage.get<{ cookies: Record<string, StoredCookieEntry>; updatedAt: number }>(
              `rh_cookies:${bucketKey}`
            );
          } catch {}
        }
        const merged = mergeCookieRecordMap(existing?.cookies, incoming);
        const next = { cookies: merged, updatedAt: Date.now() };
        this.rhCookieBuckets.set(bucketKey, next);
        if (this.storage) {
          try {
            await this.storage.put(`rh_cookies:${bucketKey}`, next);
          } catch {}
        }
        return json({ success: true, cookies: next.cookies, updatedAt: next.updatedAt });
      }

      return json({ error: `Unknown ws-db endpoint: ${request.method} ${pathname}` }, 404);
    } catch (err: any) {
      return json({ error: err?.message || 'ws-db internal error' }, 500);
    }
  }
}
