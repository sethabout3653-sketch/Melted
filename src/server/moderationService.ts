import crypto from 'crypto';
import type express from 'express';
import { globalWsDb, broadcastWss, broadcastTable, sendToUserSockets } from './wsDatabase';

export type ModAnnouncementStyle = 'info' | 'warning' | 'urgent' | 'chill';
export type ModRedirectTab = 'games' | 'movies' | 'music' | 'tv' | 'chat' | 'assistant';
export type UserRank = 'head_admin' | 'admin' | 'moderator' | 'member' | 'peasant';

export const RANK_LEVEL: Record<UserRank, number> = {
  head_admin: 4,
  admin: 3,
  moderator: 2,
  member: 1,
  peasant: 0,
};

export interface ModPrivileges {
  canAnnounce: boolean;
  canVote: boolean;
  canKick: boolean;
  canBan: boolean;
  canMute: boolean;
  canRedirect: boolean;
  canChatControls: boolean;
  canTabFilters: boolean;
}

export const DEFAULT_MOD_PRIVILEGES: ModPrivileges = {
  canAnnounce: true,
  canVote: true,
  canKick: true,
  canBan: true,
  canMute: true,
  canRedirect: true,
  canChatControls: true,
  canTabFilters: true,
};

export const FULL_ADMIN_PRIVILEGES: ModPrivileges = {
  canAnnounce: true,
  canVote: true,
  canKick: true,
  canBan: true,
  canMute: true,
  canRedirect: true,
  canChatControls: true,
  canTabFilters: true,
};

export interface ModBanRecord {
  key: string;
  userId?: string;
  username: string;
  reason: string;
  bannedBy: string;
  createdAt: number;
  expiresAt: number | null;
}

export interface ModMuteRecord {
  key: string;
  userId?: string;
  username: string;
  reason: string;
  mutedBy: string;
  createdAt: number;
  expiresAt: number | null;
}

export interface ModAnnouncementRecord {
  id: string;
  title: string;
  message: string;
  style: ModAnnouncementStyle;
  from: string;
  anonymous: boolean;
  silent: boolean;
  pinned: boolean;
  durationMs: number;
  targetUserId?: string;
  targetUsername?: string;
  createdAt: number;
}

export interface VoteOptionItem {
  id: string;
  label: string;
  votes: number;
}

export interface LiveVoteRecord {
  id: string;
  question: string;
  options: VoteOptionItem[];
  createdBy: string;
  createdAt: number;
  endsAt: number | null;
  silent: boolean;
  status: 'active' | 'ended';
  eligibleVoterIds: string[];
  votedUserIds: string[];
  totalVotes: number;
  endedReason?: 'all_voted' | 'timer' | 'moderator';
  endedAt?: number;
}

export interface MaintenanceBannerState {
  active: boolean;
  title: string;
  message: string;
  by: string;
  updatedAt: number;
}

export interface ModAuditEntry {
  id: string;
  action: string;
  actor: string;
  target: string;
  detail: string;
  createdAt: number;
}

export interface PublicModState {
  founderHeadAdmin: string;
  headAdmins: string[];
  admins: string[];
  moderators: string[];
  moderatorPrivileges: Record<string, ModPrivileges>;
  members: string[];
  peasants: string[];
  bans: ModBanRecord[];
  mutes: ModMuteRecord[];
  chatLocked: boolean;
  slowmodeSeconds: number;
  lockedTabs: ModRedirectTab[];
  peasantBlockedTabs: ModRedirectTab[];
  tabFilterNote: string;
  prerollsEnabled: boolean;
  activeAnnouncement: ModAnnouncementRecord | null;
  activeVote: LiveVoteRecord | null;
  lastVoteResult: LiveVoteRecord | null;
  maintenance: MaintenanceBannerState;
  auditLog: ModAuditEntry[];
  uidToKey?: Record<string, string>;
}

export const FOUNDER_HEAD_ADMIN = 'sethk';
export const ADMIN_USERS = new Set<string>([FOUNDER_HEAD_ADMIN]);
const SESSION_SECRET =
  (process.env.MOD_SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

const ALLOWED_STYLES = new Set<ModAnnouncementStyle>(['info', 'warning', 'urgent', 'chill']);
const ALLOWED_TABS = new Set<ModRedirectTab>(['games', 'movies', 'music', 'tv', 'chat', 'assistant']);

export function normalizeModKey(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function sanitizePrivileges(raw: unknown, fallback: ModPrivileges = DEFAULT_MOD_PRIVILEGES): ModPrivileges {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    canAnnounce: typeof obj.canAnnounce === 'boolean' ? obj.canAnnounce : fallback.canAnnounce,
    canVote: typeof obj.canVote === 'boolean' ? obj.canVote : fallback.canVote,
    canKick: typeof obj.canKick === 'boolean' ? obj.canKick : fallback.canKick,
    canBan: typeof obj.canBan === 'boolean' ? obj.canBan : fallback.canBan,
    canMute: typeof obj.canMute === 'boolean' ? obj.canMute : fallback.canMute,
    canRedirect: typeof obj.canRedirect === 'boolean' ? obj.canRedirect : fallback.canRedirect,
    canChatControls: typeof obj.canChatControls === 'boolean' ? obj.canChatControls : fallback.canChatControls,
    canTabFilters: typeof obj.canTabFilters === 'boolean' ? obj.canTabFilters : fallback.canTabFilters,
  };
}

function sanitizeTabList(raw: unknown): ModRedirectTab[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<ModRedirectTab>();
  for (const item of raw) {
    const t = String(item || '').trim().toLowerCase() as ModRedirectTab;
    if (ALLOWED_TABS.has(t)) seen.add(t);
  }
  return Array.from(seen);
}

class ModerationStore {
  public headAdmins: Set<string> = new Set([FOUNDER_HEAD_ADMIN]);
  public admins: Set<string> = new Set();
  public moderators: Set<string> = new Set();
  public moderatorPrivileges: Map<string, ModPrivileges> = new Map();
  public members: Set<string> = new Set();
  public peasants: Set<string> = new Set();
  public bans: Map<string, ModBanRecord> = new Map();
  public mutes: Map<string, ModMuteRecord> = new Map();
  public chatLocked = false;
  public slowmodeSeconds = 0;
  public lockedTabs: Set<ModRedirectTab> = new Set();
  public peasantBlockedTabs: Set<ModRedirectTab> = new Set();
  public tabFilterNote = '';
  public prerollsEnabled = true;
  public activeAnnouncement: ModAnnouncementRecord | null = null;
  public activeVote: LiveVoteRecord | null = null;
  public activeVoteBallots: Map<string, string> = new Map(); // voterKey -> optionId
  public activeVoteTimer: NodeJS.Timeout | null = null;
  public lastVoteResult: LiveVoteRecord | null = null;
  public maintenance: MaintenanceBannerState = {
    active: false,
    title: 'Frosted Intermission',
    message: 'Hang tight — staff paused access briefly.',
    by: FOUNDER_HEAD_ADMIN,
    updatedAt: 0,
  };
  public auditLog: ModAuditEntry[] = [];
  public lastMessageByUser: Map<string, number> = new Map();
  public uidToUsernameKey: Map<string, string> = new Map();

  public resolveAccountKey(userId?: string | null, username?: string | null): string {
    const mapped = userId ? this.uidToUsernameKey.get(userId.trim()) : undefined;
    if (mapped) return mapped;
    return normalizeModKey(username);
  }

  public isFounder(usernameKey?: string | null): boolean {
    const key = normalizeModKey(usernameKey);
    return key === FOUNDER_HEAD_ADMIN;
  }

  public isHeadAdmin(usernameKey?: string | null): boolean {
    const key = normalizeModKey(usernameKey);
    if (!key) return false;
    return key === FOUNDER_HEAD_ADMIN || this.headAdmins.has(key);
  }

  public isAdmin(usernameKey?: string | null): boolean {
    const key = normalizeModKey(usernameKey);
    if (!key) return false;
    return this.isHeadAdmin(key) || this.admins.has(key);
  }

  public isModerator(usernameKey?: string | null): boolean {
    const key = normalizeModKey(usernameKey);
    if (!key) return false;
    return this.isAdmin(key) || this.moderators.has(key);
  }

  public getRank(usernameKey?: string | null): UserRank {
    const key = normalizeModKey(usernameKey);
    if (!key) return 'member';
    if (this.isHeadAdmin(key)) return 'head_admin';
    if (this.admins.has(key)) return 'admin';
    if (this.moderators.has(key)) return 'moderator';
    if (this.peasants.has(key)) return 'peasant';
    return 'member';
  }

  public setRank(targetKeyRaw: string, rank: UserRank): boolean {
    const key = normalizeModKey(targetKeyRaw);
    if (!key || key.length < 2) return false;
    if (key === FOUNDER_HEAD_ADMIN && rank !== 'head_admin') return false;

    this.headAdmins.delete(key);
    this.admins.delete(key);
    this.moderators.delete(key);
    this.members.delete(key);
    this.peasants.delete(key);

    if (rank !== 'moderator') {
      this.moderatorPrivileges.delete(key);
    }

    if (rank === 'head_admin') {
      this.headAdmins.add(key);
    } else if (rank === 'admin') {
      this.admins.add(key);
    } else if (rank === 'moderator') {
      this.moderators.add(key);
      if (!this.moderatorPrivileges.has(key)) {
        this.moderatorPrivileges.set(key, { ...DEFAULT_MOD_PRIVILEGES });
      }
    } else if (rank === 'peasant') {
      this.peasants.add(key);
    } else {
      this.members.add(key);
      if (this.members.size > 300) {
        const oldest = this.members.values().next().value;
        if (oldest) this.members.delete(oldest);
      }
    }

    // Guarantee Founder stays Head Admin
    this.headAdmins.add(FOUNDER_HEAD_ADMIN);
    return true;
  }

  public canActOnTarget(actorKeyRaw: string, targetKeyRaw?: string | null, targetUserId?: string | null, actorUid?: string | null): boolean {
    const actorKey = normalizeModKey(actorKeyRaw);
    const targetKey = normalizeModKey(targetKeyRaw);
    const mappedKey = targetUserId ? this.uidToUsernameKey.get(targetUserId) || '' : '';
    const wsUser = targetUserId ? globalWsDb.getUser(targetUserId) : undefined;
    const wsKey = wsUser ? normalizeModKey(wsUser.username) : '';

    if (targetUserId && actorUid && targetUserId === actorUid) return false;
    if (targetKey && targetKey === actorKey) return false;
    if (mappedKey && mappedKey === actorKey) return false;
    if (wsKey && wsKey === actorKey) return false;

    const candidates = [mappedKey, targetKey, wsKey].filter(Boolean);
    if (candidates.length === 0) return true;
    if (candidates.includes(FOUNDER_HEAD_ADMIN)) return false;
    if (actorKey === FOUNDER_HEAD_ADMIN) return true;

    const actorLevel = RANK_LEVEL[this.getRank(actorKey)];
    const maxTargetLevel = Math.max(...candidates.map((k) => RANK_LEVEL[this.getRank(k)]));
    return actorLevel > maxTargetLevel;
  }

  public checkActionTarget(
    actor: { uid: string; usernameKey: string },
    targetUserId?: string | null,
    targetUsername?: string | null,
    verb = 'moderate'
  ): { allowed: boolean; status?: number; error?: string; resolvedKey: string; displayName: string } {
    const cleanUid = (targetUserId || '').trim();
    const cleanName = (targetUsername || '').trim();
    const wsUser = cleanUid ? globalWsDb.getUser(cleanUid) : undefined;
    const mappedKey = cleanUid ? this.uidToUsernameKey.get(cleanUid) || '' : '';
    const inputKey = normalizeModKey(cleanName);
    const wsKey = wsUser ? normalizeModKey(wsUser.username) : '';

    // Check if typed username resolves to any socket belonging to the caller
    const actorMatchesOnlineInput =
      Boolean(inputKey) &&
      globalWsDb.getUsers().some(
        (u) =>
          u.id === actor.uid &&
          (normalizeModKey(u.username) === inputKey || this.uidToUsernameKey.get(u.id) === inputKey)
      );

    const isSelf =
      (Boolean(cleanUid) && Boolean(actor.uid) && cleanUid === actor.uid) ||
      (Boolean(inputKey) && inputKey === actor.usernameKey) ||
      (Boolean(mappedKey) && mappedKey === actor.usernameKey) ||
      (Boolean(wsKey) && wsKey === actor.usernameKey) ||
      actorMatchesOnlineInput;

    const resolvedKey = mappedKey || inputKey || wsKey || cleanUid;
    const displayName = cleanName || wsUser?.username || mappedKey || cleanUid;

    if (isSelf) {
      return {
        allowed: false,
        status: 400,
        error: `You cannot ${verb} yourself.`,
        resolvedKey,
        displayName,
      };
    }

    const candidates = [mappedKey, inputKey, wsKey].filter(Boolean);
    if (candidates.includes(FOUNDER_HEAD_ADMIN)) {
      return {
        allowed: false,
        status: 403,
        error: `@${FOUNDER_HEAD_ADMIN} (Founder Head Admin) is protected and cannot be ${verb === 'ban' ? 'banned' : verb === 'kick' ? 'kicked' : 'moderated'}.`,
        resolvedKey,
        displayName,
      };
    }

    if (actor.usernameKey !== FOUNDER_HEAD_ADMIN && candidates.length > 0) {
      const actorLevel = RANK_LEVEL[this.getRank(actor.usernameKey)];
      const maxTargetLevel = Math.max(...candidates.map((k) => RANK_LEVEL[this.getRank(k)]));
      if (actorLevel <= maxTargetLevel) {
        return {
          allowed: false,
          status: 403,
          error: `Cannot ${verb} someone of equal or higher rank.`,
          resolvedKey,
          displayName,
        };
      }
    }

    return { allowed: true, resolvedKey, displayName };
  }

  public getPrivileges(usernameKey?: string | null): ModPrivileges {
    const key = normalizeModKey(usernameKey);
    if (this.isAdmin(key)) return { ...FULL_ADMIN_PRIVILEGES };
    if (!this.moderators.has(key)) {
      return {
        canAnnounce: false,
        canVote: false,
        canKick: false,
        canBan: false,
        canMute: false,
        canRedirect: false,
        canChatControls: false,
        canTabFilters: false,
      };
    }
    return { ...DEFAULT_MOD_PRIVILEGES, ...(this.moderatorPrivileges.get(key) || {}) };
  }

  public hasPrivilege(usernameKey: string, priv: keyof ModPrivileges): boolean {
    if (this.isAdmin(usernameKey)) return true;
    if (!this.isModerator(usernameKey)) return false;
    return Boolean(this.getPrivileges(usernameKey)[priv]);
  }

  public pruneExpired(): void {
    const now = Date.now();
    for (const [k, ban] of this.bans.entries()) {
      if (ban.expiresAt !== null && ban.expiresAt <= now) {
        this.bans.delete(k);
      }
    }
    for (const [k, mute] of this.mutes.entries()) {
      if (mute.expiresAt !== null && mute.expiresAt <= now) {
        this.mutes.delete(k);
      }
    }
  }

  public findActiveBan(userId?: string | null, username?: string | null): ModBanRecord | null {
    this.pruneExpired();
    const uKey = normalizeModKey(username);
    const mappedKey = userId ? this.uidToUsernameKey.get(userId) : undefined;
    if ((uKey && this.isModerator(uKey)) || (mappedKey && this.isModerator(mappedKey))) return null;
    if (userId && this.bans.has(userId)) return this.bans.get(userId)!;
    if (mappedKey && this.bans.has(mappedKey)) return this.bans.get(mappedKey)!;
    if (uKey && this.bans.has(uKey)) return this.bans.get(uKey)!;
    for (const ban of this.bans.values()) {
      if (userId && ban.userId && ban.userId === userId) return ban;
      if (mappedKey && normalizeModKey(ban.username) === mappedKey) return ban;
      if (uKey && normalizeModKey(ban.username) === uKey) return ban;
    }
    return null;
  }

  public findActiveMute(userId?: string | null, username?: string | null): ModMuteRecord | null {
    this.pruneExpired();
    const uKey = normalizeModKey(username);
    const mappedKey = userId ? this.uidToUsernameKey.get(userId) : undefined;
    if ((uKey && this.isModerator(uKey)) || (mappedKey && this.isModerator(mappedKey))) return null;
    if (userId && this.mutes.has(userId)) return this.mutes.get(userId)!;
    if (mappedKey && this.mutes.has(mappedKey)) return this.mutes.get(mappedKey)!;
    if (uKey && this.mutes.has(uKey)) return this.mutes.get(uKey)!;
    for (const mute of this.mutes.values()) {
      if (userId && mute.userId && mute.userId === userId) return mute;
      if (mappedKey && normalizeModKey(mute.username) === mappedKey) return mute;
      if (uKey && normalizeModKey(mute.username) === uKey) return mute;
    }
    return null;
  }

  public canSendChatMessage(userId?: string | null, username?: string | null): { allowed: boolean; reason?: string } {
    const uKey = normalizeModKey(username);
    const mappedKey = userId ? this.uidToUsernameKey.get(userId) : undefined;
    if ((uKey && this.isModerator(uKey)) || (mappedKey && this.isModerator(mappedKey))) {
      return { allowed: true };
    }

    const ban = this.findActiveBan(userId, username);
    if (ban) return { allowed: false, reason: `Banned: ${ban.reason}` };

    const mute = this.findActiveMute(userId, username);
    if (mute) return { allowed: false, reason: `Muted: ${mute.reason}` };

    if (this.chatLocked) {
      return { allowed: false, reason: 'Chat is currently locked by a moderator.' };
    }

    if (this.slowmodeSeconds > 0 && userId) {
      const lastAt = this.lastMessageByUser.get(userId) || 0;
      const elapsed = (Date.now() - lastAt) / 1000;
      if (elapsed < this.slowmodeSeconds) {
        return {
          allowed: false,
          reason: `Slowmode active — wait ${Math.ceil(this.slowmodeSeconds - elapsed)}s.`,
        };
      }
      this.lastMessageByUser.set(userId, Date.now());
    }

    return { allowed: true };
  }

  public addAudit(action: string, actor: string, target: string, detail: string): ModAuditEntry {
    const entry: ModAuditEntry = {
      id: `modlog-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      action,
      actor,
      target,
      detail: detail.slice(0, 300),
      createdAt: Date.now(),
    };
    this.auditLog.unshift(entry);
    if (this.auditLog.length > 150) {
      this.auditLog.length = 150;
    }
    return entry;
  }

  public finalizeActiveVote(reason: 'all_voted' | 'timer' | 'moderator', actor?: string): LiveVoteRecord | null {
    if (!this.activeVote || this.activeVote.status === 'ended') return null;
    if (this.activeVoteTimer) {
      clearTimeout(this.activeVoteTimer);
      this.activeVoteTimer = null;
    }
    const ended: LiveVoteRecord = {
      ...this.activeVote,
      status: 'ended',
      endedReason: reason,
      endedAt: Date.now(),
    };
    this.activeVote = null;
    this.lastVoteResult = ended;
    this.activeVoteBallots.clear();

    const winner = [...ended.options].sort((a, b) => b.votes - a.votes)[0];
    this.addAudit(
      'VOTE_ENDED',
      actor || 'System',
      'Everyone',
      `"${ended.question}" (${ended.totalVotes} votes) — Winner: ${winner ? `${winner.label} (${winner.votes})` : 'None'}`
    );

    emitModEvent({ kind: 'VOTE_RESULTS', vote: ended });
    broadcastModState();
    return ended;
  }

  public getPublicState(): PublicModState {
    this.pruneExpired();
    this.headAdmins.add(FOUNDER_HEAD_ADMIN);
    const privMap: Record<string, ModPrivileges> = {};
    for (const m of this.moderators) {
      if (!this.isAdmin(m)) {
        privMap[m] = this.getPrivileges(m);
      }
    }
    return {
      founderHeadAdmin: FOUNDER_HEAD_ADMIN,
      headAdmins: Array.from(this.headAdmins).sort(),
      admins: Array.from(this.admins).filter((a) => !this.headAdmins.has(a)).sort(),
      moderators: Array.from(this.moderators).filter((m) => !this.isAdmin(m)).sort(),
      moderatorPrivileges: privMap,
      members: Array.from(this.members).filter((u) => this.getRank(u) === 'member').sort(),
      peasants: Array.from(this.peasants).filter((p) => !this.isModerator(p)).sort(),
      bans: Array.from(this.bans.values()).sort((a, b) => b.createdAt - a.createdAt),
      mutes: Array.from(this.mutes.values()).sort((a, b) => b.createdAt - a.createdAt),
      chatLocked: this.chatLocked,
      slowmodeSeconds: this.slowmodeSeconds,
      lockedTabs: Array.from(this.lockedTabs),
      peasantBlockedTabs: Array.from(this.peasantBlockedTabs),
      tabFilterNote: this.tabFilterNote,
      prerollsEnabled: this.prerollsEnabled,
      activeAnnouncement: this.activeAnnouncement,
      activeVote: this.activeVote,
      lastVoteResult: this.lastVoteResult,
      maintenance: this.maintenance,
      auditLog: this.auditLog.slice(0, 80),
      uidToKey: Object.fromEntries(this.uidToUsernameKey.entries()),
    };
  }
}

export const moderationStore = new ModerationStore();

function signModToken(payload: { usernameKey: string; username: string; uid: string; exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyModToken(token: string): { usernameKey: string; username: string; uid: string; exp: number } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.usernameKey !== 'string' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    if (!moderationStore.isModerator(parsed.usernameKey)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractModAuth(req: express.Request): { usernameKey: string; username: string; uid: string } | null {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const verified = verifyModToken(token);
  if (!verified) return null;
  return {
    usernameKey: verified.usernameKey,
    username: verified.username || verified.usernameKey,
    uid: verified.uid,
  };
}

function broadcastModState(): void {
  broadcastWss({
    type: 'MOD_STATE_SYNC',
    state: moderationStore.getPublicState(),
    timestamp: Date.now(),
  });
}

function emitModEvent(event: Record<string, unknown>, targetUserId?: string): void {
  const payload = {
    type: 'MOD_EVENT',
    eventId: `mev-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    timestamp: Date.now(),
    ...event,
  };
  if (targetUserId) {
    // Strictly send targeted events only to sockets belonging to that userId (never broadcast on miss)
    sendToUserSockets(targetUserId, payload);
  } else {
    broadcastWss(payload);
  }
}

function findOnlineUserIdsByTarget(targetUserId?: string, targetUsername?: string): string[] {
  const ids = new Set<string>();
  const cleanUid = (targetUserId || '').trim();
  const normName = normalizeModKey(targetUsername);
  const mappedTargetKey = cleanUid ? moderationStore.uidToUsernameKey.get(cleanUid) : undefined;
  const searchKeys = new Set<string>([normName, mappedTargetKey || ''].filter(Boolean));

  if (cleanUid) {
    ids.add(cleanUid);
  }

  for (const u of globalWsDb.getUsers()) {
    const uKey = normalizeModKey(u.username);
    const uMapped = moderationStore.uidToUsernameKey.get(u.id);
    if (
      (cleanUid && u.id === cleanUid) ||
      (uKey && searchKeys.has(uKey)) ||
      (uMapped && searchKeys.has(uMapped))
    ) {
      ids.add(u.id);
    }
  }
  return Array.from(ids);
}

export function registerModerationRoutes(app: express.Application): void {
  // Public moderation status & active vote/announcement/maintenance state
  app.get('/api/mod/status', (req, res) => {
    const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const username = typeof req.query.username === 'string' ? req.query.username.trim() : '';
    const usernameKey = normalizeModKey(req.query.usernameKey || username);

    const ban = moderationStore.findActiveBan(userId, usernameKey || username);
    const mute = moderationStore.findActiveMute(userId, usernameKey || username);

    return res.json({
      success: true,
      rank: moderationStore.getRank(usernameKey),
      isHeadAdmin: moderationStore.isHeadAdmin(usernameKey),
      isAdmin: moderationStore.isAdmin(usernameKey),
      isModerator: moderationStore.isModerator(usernameKey),
      privileges: moderationStore.getPrivileges(usernameKey),
      ban,
      mute,
      chatLocked: moderationStore.chatLocked,
      slowmodeSeconds: moderationStore.slowmodeSeconds,
      lockedTabs: Array.from(moderationStore.lockedTabs),
      peasantBlockedTabs: Array.from(moderationStore.peasantBlockedTabs),
      tabFilterNote: moderationStore.tabFilterNote,
      prerollsEnabled: moderationStore.prerollsEnabled,
      activeAnnouncement: moderationStore.activeAnnouncement,
      activeVote: moderationStore.activeVote,
      maintenance: moderationStore.maintenance,
    });
  });

  // Issue signed in-memory Bearer token for verified moderator/admin/head-admin account
  app.post('/api/mod/session', (req, res) => {
    const body = req.body || {};
    const usernameKey = normalizeModKey(body.usernameKey || body.username);
    const username = typeof body.username === 'string' && body.username.trim() ? body.username.trim().slice(0, 32) : usernameKey;
    const uid = typeof body.uid === 'string' ? body.uid.trim().slice(0, 128) : '';

    if (!usernameKey || !uid || uid.startsWith('guest_')) {
      return res.status(403).json({ success: false, error: 'Staff account sign-in required.' });
    }
    if (!moderationStore.isModerator(usernameKey)) {
      return res.status(403).json({ success: false, error: 'Not a staff member.' });
    }

    moderationStore.uidToUsernameKey.set(uid, usernameKey);

    const token = signModToken({
      usernameKey,
      username,
      uid,
      exp: Date.now() + TOKEN_TTL_MS,
    });

    return res.json({
      success: true,
      token,
      usernameKey,
      rank: moderationStore.getRank(usernameKey),
      isHeadAdmin: moderationStore.isHeadAdmin(usernameKey),
      isAdmin: moderationStore.isAdmin(usernameKey),
      isModerator: true,
      privileges: moderationStore.getPrivileges(usernameKey),
      state: moderationStore.getPublicState(),
      onlineUsers: globalWsDb.getUsers(),
    });
  });

  // Full mod/admin dashboard snapshot
  app.get('/api/mod/state', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });

    return res.json({
      success: true,
      rank: moderationStore.getRank(mod.usernameKey),
      isHeadAdmin: moderationStore.isHeadAdmin(mod.usernameKey),
      isAdmin: moderationStore.isAdmin(mod.usernameKey),
      isModerator: moderationStore.isModerator(mod.usernameKey),
      privileges: moderationStore.getPrivileges(mod.usernameKey),
      state: moderationStore.getPublicState(),
      onlineUsers: globalWsDb.getUsers(),
    });
  });

  // Hydrate persisted state from Firestore after server restart
  app.post('/api/mod/hydrate', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });

    const body = req.body || {};
    if (Array.isArray(body.headAdmins)) {
      for (const h of body.headAdmins) {
        const hk = normalizeModKey(h);
        if (hk) moderationStore.setRank(hk, 'head_admin');
      }
    }
    moderationStore.headAdmins.add(FOUNDER_HEAD_ADMIN);

    if (Array.isArray(body.admins)) {
      for (const a of body.admins) {
        const ak = normalizeModKey(a);
        if (ak && !moderationStore.headAdmins.has(ak)) {
          moderationStore.setRank(ak, 'admin');
        }
      }
    }
    if (Array.isArray(body.moderators)) {
      for (const m of body.moderators) {
        const mk = normalizeModKey(m);
        if (mk && !moderationStore.isAdmin(mk)) {
          moderationStore.setRank(mk, 'moderator');
        }
      }
    }
    if (body.moderatorPrivileges && typeof body.moderatorPrivileges === 'object') {
      for (const [k, v] of Object.entries(body.moderatorPrivileges)) {
        const mk = normalizeModKey(k);
        if (mk && !moderationStore.isAdmin(mk)) {
          moderationStore.moderatorPrivileges.set(mk, sanitizePrivileges(v));
        }
      }
    }
    if (Array.isArray(body.members)) {
      for (const u of body.members) {
        const uk = normalizeModKey(u);
        if (uk && moderationStore.getRank(uk) === 'member') {
          moderationStore.members.add(uk);
        }
      }
    }
    if (Array.isArray(body.peasants)) {
      for (const p of body.peasants) {
        const pk = normalizeModKey(p);
        if (pk && !moderationStore.isModerator(pk)) {
          moderationStore.setRank(pk, 'peasant');
        }
      }
    }
    if (Array.isArray(body.bans)) {
      const now = Date.now();
      for (const b of body.bans) {
        if (!b || typeof b.key !== 'string') continue;
        if (b.expiresAt !== null && typeof b.expiresAt === 'number' && b.expiresAt <= now) continue;
        const bk = normalizeModKey(b.key) || b.key;
        if (moderationStore.isModerator(bk)) continue;
        if (!moderationStore.bans.has(bk)) {
          moderationStore.bans.set(bk, {
            key: bk,
            userId: typeof b.userId === 'string' ? b.userId : undefined,
            username: String(b.username || bk).slice(0, 40),
            reason: String(b.reason || 'Banned by moderator').slice(0, 300),
            bannedBy: String(b.bannedBy || FOUNDER_HEAD_ADMIN).slice(0, 40),
            createdAt: Number(b.createdAt) || now,
            expiresAt: b.expiresAt === null ? null : Number(b.expiresAt) || null,
          });
        }
      }
    }
    if (Array.isArray(body.mutes)) {
      const now = Date.now();
      for (const m of body.mutes) {
        if (!m || typeof m.key !== 'string') continue;
        if (m.expiresAt !== null && typeof m.expiresAt === 'number' && m.expiresAt <= now) continue;
        const mk = normalizeModKey(m.key) || m.key;
        if (moderationStore.isModerator(mk)) continue;
        if (!moderationStore.mutes.has(mk)) {
          moderationStore.mutes.set(mk, {
            key: mk,
            userId: typeof m.userId === 'string' ? m.userId : undefined,
            username: String(m.username || mk).slice(0, 40),
            reason: String(m.reason || 'Muted by moderator').slice(0, 300),
            mutedBy: String(m.mutedBy || FOUNDER_HEAD_ADMIN).slice(0, 40),
            createdAt: Number(m.createdAt) || now,
            expiresAt: m.expiresAt === null ? null : Number(m.expiresAt) || null,
          });
        }
      }
    }
    if (typeof body.chatLocked === 'boolean') {
      moderationStore.chatLocked = body.chatLocked;
    }
    if (typeof body.slowmodeSeconds === 'number' && Number.isFinite(body.slowmodeSeconds)) {
      moderationStore.slowmodeSeconds = Math.max(0, Math.min(300, Math.round(body.slowmodeSeconds)));
    }
    if (Array.isArray(body.lockedTabs)) {
      const nextLocked = sanitizeTabList(body.lockedTabs);
      // Safety: never lock all 6 tabs at once during hydrate
      if (nextLocked.length < ALLOWED_TABS.size) {
        moderationStore.lockedTabs = new Set(nextLocked);
      }
    }
    if (Array.isArray(body.peasantBlockedTabs)) {
      moderationStore.peasantBlockedTabs = new Set(sanitizeTabList(body.peasantBlockedTabs));
    }
    if (typeof body.tabFilterNote === 'string') {
      moderationStore.tabFilterNote = body.tabFilterNote.trim().slice(0, 200);
    }
    if (typeof body.prerollsEnabled === 'boolean') {
      moderationStore.prerollsEnabled = body.prerollsEnabled;
    }

    return res.json({ success: true, state: moderationStore.getPublicState() });
  });

  // Live Global or Targeted Announcement & Silent Notify (works over fullscreen movies/music/games)
  app.post('/api/mod/announce', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canAnnounce')) {
      return res.status(403).json({ success: false, error: 'Your announcement privilege has been disabled by Admin.' });
    }

    const body = req.body || {};
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
    if (!message) {
      return res.status(400).json({ success: false, error: 'Announcement message is required.' });
    }
    const title = typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 80)
      : 'Announcement';
    const style: ModAnnouncementStyle = ALLOWED_STYLES.has(body.style) ? body.style : 'info';
    const anonymous = Boolean(body.anonymous);
    const silent = Boolean(body.silent);
    const pinned = Boolean(body.pinned);
    const rawDuration = Number(body.durationSeconds);
    const durationMs = pinned
      ? 0
      : Number.isFinite(rawDuration)
      ? Math.max(4, Math.min(120, Math.round(rawDuration))) * 1000
      : 12000;
    const targetUserId = typeof body.targetUserId === 'string' && body.targetUserId.trim() ? body.targetUserId.trim() : undefined;
    const targetUsername = typeof body.targetUsername === 'string' && body.targetUsername.trim() ? body.targetUsername.trim().slice(0, 40) : undefined;

    const announcement: ModAnnouncementRecord = {
      id: `ann-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      title,
      message,
      style,
      from: anonymous ? 'Frosted Staff' : mod.username,
      anonymous,
      silent,
      pinned,
      durationMs,
      targetUserId,
      targetUsername,
      createdAt: Date.now(),
    };

    if (!targetUserId && pinned) {
      moderationStore.activeAnnouncement = announcement;
    }

    moderationStore.addAudit(
      silent ? 'SILENT_NOTIFY' : 'ANNOUNCE',
      mod.username,
      targetUsername || targetUserId || 'Everyone',
      `${title}: ${message}`
    );

    if (targetUserId || targetUsername) {
      const targetIds = findOnlineUserIdsByTarget(targetUserId, targetUsername);
      if (targetIds.length > 0) {
        for (const tid of targetIds) {
          emitModEvent({ kind: silent ? 'SILENT_NOTIFY' : 'ANNOUNCEMENT', announcement, targetUserId: tid, targetUsername }, tid);
        }
      } else {
        emitModEvent({ kind: silent ? 'SILENT_NOTIFY' : 'ANNOUNCEMENT', announcement, targetUserId, targetUsername });
      }
    } else {
      emitModEvent({ kind: silent ? 'SILENT_NOTIFY' : 'ANNOUNCEMENT', announcement });
    }

    broadcastModState();
    return res.json({ success: true, announcement, state: moderationStore.getPublicState() });
  });

  app.post('/api/mod/announcement/clear', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canAnnounce')) {
      return res.status(403).json({ success: false, error: 'Announcement privilege disabled.' });
    }

    moderationStore.activeAnnouncement = null;
    moderationStore.addAudit('CLEAR_ANNOUNCEMENT', mod.username, 'Everyone', 'Cleared active announcement banner');
    emitModEvent({ kind: 'CLEAR_ANNOUNCEMENT' });
    broadcastModState();
    return res.json({ success: true, state: moderationStore.getPublicState() });
  });

  // LIVE VOTE / POLL SYSTEM (Admin & Mods with canVote only to setup; EVERYONE can vote; auto-reveals when everyone voted!)
  app.post('/api/mod/vote/start', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canVote')) {
      return res.status(403).json({ success: false, error: 'Your vote/poll privilege has been disabled by Admin.' });
    }

    const body = req.body || {};
    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 180) : '';
    const rawOptions = Array.isArray(body.options) ? body.options : [];
    const cleanOptions = rawOptions
      .map((o: unknown) => (typeof o === 'string' ? o.trim().slice(0, 80) : ''))
      .filter(Boolean)
      .slice(0, 6);

    if (!question) {
      return res.status(400).json({ success: false, error: 'Enter a vote question.' });
    }
    if (cleanOptions.length < 2) {
      return res.status(400).json({ success: false, error: 'Add at least 2 vote choices.' });
    }

    if (moderationStore.activeVoteTimer) {
      clearTimeout(moderationStore.activeVoteTimer);
      moderationStore.activeVoteTimer = null;
    }

    const durationSec = Number(body.durationSeconds);
    const hasTimer = Number.isFinite(durationSec) && durationSec > 0;
    const clampedSec = hasTimer ? Math.max(10, Math.min(600, Math.round(durationSec))) : 0;
    const silent = Boolean(body.silent);

    // Snapshot currently online users so when everyone online votes, results reveal automatically!
    const onlineIds = Array.from(new Set(globalWsDb.getUsers().map((u) => u.id).filter(Boolean)));
    if (onlineIds.length === 0 && mod.uid) {
      onlineIds.push(mod.uid);
    }

    const vote: LiveVoteRecord = {
      id: `vote-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      question,
      options: cleanOptions.map((label: string, idx: number) => ({
        id: `opt-${idx + 1}`,
        label,
        votes: 0,
      })),
      createdBy: mod.username,
      createdAt: Date.now(),
      endsAt: clampedSec > 0 ? Date.now() + clampedSec * 1000 : null,
      silent,
      status: 'active',
      eligibleVoterIds: onlineIds,
      votedUserIds: [],
      totalVotes: 0,
    };

    moderationStore.activeVote = vote;
    moderationStore.activeVoteBallots.clear();

    if (clampedSec > 0) {
      const voteId = vote.id;
      moderationStore.activeVoteTimer = setTimeout(() => {
        if (moderationStore.activeVote?.id === voteId) {
          moderationStore.finalizeActiveVote('timer', 'Timer');
        }
      }, clampedSec * 1000);
    }

    moderationStore.addAudit(
      'VOTE_START',
      mod.username,
      'Everyone',
      `"${question}" (${cleanOptions.join(' / ')})`
    );

    emitModEvent({ kind: 'VOTE_STARTED', vote });
    broadcastModState();
    return res.json({ success: true, vote, state: moderationStore.getPublicState() });
  });

  // Public route for ANY online user to cast their 1 vote on the active poll
  app.post('/api/mod/vote/cast', (req, res) => {
    const vote = moderationStore.activeVote;
    if (!vote || vote.status !== 'active') {
      return res.status(404).json({ success: false, error: 'No active vote right now.' });
    }

    const body = req.body || {};
    const voteId = typeof body.voteId === 'string' ? body.voteId.trim() : '';
    const optionId = typeof body.optionId === 'string' ? body.optionId.trim() : '';
    const voterId = typeof body.voterId === 'string' ? body.voterId.trim().slice(0, 128) : '';
    const voterUsername = typeof body.voterUsername === 'string' ? body.voterUsername.trim().slice(0, 40) : '';

    if (voteId && voteId !== vote.id) {
      return res.status(409).json({ success: false, error: 'That vote has already ended.' });
    }
    if (!voterId) {
      return res.status(400).json({ success: false, error: 'Missing voter identity.' });
    }
    if (moderationStore.findActiveBan(voterId, voterUsername)) {
      return res.status(403).json({ success: false, error: 'Banned users cannot vote.' });
    }

    const option = vote.options.find((o) => o.id === optionId);
    if (!option) {
      return res.status(400).json({ success: false, error: 'Invalid vote choice.' });
    }

    const voterKey = voterId;
    const prevChoice = moderationStore.activeVoteBallots.get(voterKey);
    if (prevChoice) {
      return res.json({ success: true, alreadyVoted: true, selectedOptionId: prevChoice, vote });
    }

    moderationStore.activeVoteBallots.set(voterKey, optionId);
    option.votes += 1;
    vote.totalVotes += 1;
    if (!vote.votedUserIds.includes(voterKey)) {
      vote.votedUserIds.push(voterKey);
    }

    // Refresh eligible voters with live connected users + anyone who voted
    const liveIds = new Set([...vote.eligibleVoterIds, ...globalWsDb.getUsers().map((u) => u.id), voterKey]);
    // Count how many currently online users (or initial eligible voters) have voted
    const currentOnlineIds = globalWsDb.getUsers().map((u) => u.id).filter(Boolean);
    const activeCohort = currentOnlineIds.length > 0 ? currentOnlineIds : Array.from(liveIds);
    const allOnlineVoted =
      activeCohort.length > 0 && activeCohort.every((uid) => moderationStore.activeVoteBallots.has(uid));

    if (allOnlineVoted) {
      const ended = moderationStore.finalizeActiveVote('all_voted', 'All Voted');
      return res.json({ success: true, allVoted: true, vote: ended });
    }

    emitModEvent({ kind: 'VOTE_UPDATED', vote });
    broadcastModState();
    return res.json({ success: true, allVoted: false, vote });
  });

  // Moderator/Admin manually closes active vote & reveals results to everyone
  app.post('/api/mod/vote/end', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canVote')) {
      return res.status(403).json({ success: false, error: 'Vote privilege disabled.' });
    }

    const ended = moderationStore.finalizeActiveVote('moderator', mod.username);
    return res.json({ success: true, vote: ended, state: moderationStore.getPublicState() });
  });

  // Kick user immediately
  app.post('/api/mod/kick', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canKick')) {
      return res.status(403).json({ success: false, error: 'Your kick privilege has been disabled by Admin.' });
    }

    const body = req.body || {};
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
    const targetUsername = typeof body.targetUsername === 'string' ? body.targetUsername.trim().slice(0, 40) : '';
    const reason = typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim().slice(0, 300)
      : 'Removed from session by a moderator.';

    if (!targetUserId && !targetUsername) {
      return res.status(400).json({ success: false, error: 'Select a user to kick.' });
    }

    const check = moderationStore.checkActionTarget(mod, targetUserId, targetUsername, 'kick');
    if (!check.allowed) {
      return res.status(check.status || 403).json({ success: false, error: check.error });
    }

    const ids = findOnlineUserIdsByTarget(targetUserId, targetUsername || check.resolvedKey).filter(
      (id) => id !== mod.uid
    );
    const kickPayload = {
      kind: 'KICK',
      targetUserId: targetUserId || ids[0] || '',
      targetUsername: check.displayName || check.resolvedKey,
      reason,
      by: mod.username,
    };

    for (const tid of ids) {
      emitModEvent({ ...kickPayload, targetUserId: tid }, tid);
      globalWsDb.deleteUser(tid);
    }
    if (ids.length > 0) {
      broadcastTable('users', globalWsDb.getUsers());
    }

    moderationStore.addAudit('KICK', mod.username, check.displayName || check.resolvedKey, reason);
    broadcastModState();
    return res.json({ success: true, state: moderationStore.getPublicState(), onlineUsers: globalWsDb.getUsers() });
  });

  // Ban user
  app.post('/api/mod/ban', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canBan')) {
      return res.status(403).json({ success: false, error: 'Your ban privilege has been disabled by Admin.' });
    }

    const body = req.body || {};
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
    const targetUsername = typeof body.targetUsername === 'string' ? body.targetUsername.trim().slice(0, 40) : '';
    const reason = typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim().slice(0, 300)
      : 'Banned by a moderator.';
    const durationMinutes = body.durationMinutes === null || body.durationMinutes === 0
      ? null
      : Number.isFinite(Number(body.durationMinutes))
      ? Math.max(1, Math.min(525600, Math.round(Number(body.durationMinutes))))
      : null;

    if (!targetUserId && !normalizeModKey(targetUsername)) {
      return res.status(400).json({ success: false, error: 'Specify a user or @username to ban.' });
    }

    const check = moderationStore.checkActionTarget(mod, targetUserId, targetUsername, 'ban');
    if (!check.allowed) {
      return res.status(check.status || 403).json({ success: false, error: check.error });
    }
    const targetKey = check.resolvedKey;
    if (!targetKey) {
      return res.status(400).json({ success: false, error: 'Specify a valid user or @username to ban.' });
    }

    const now = Date.now();
    const record: ModBanRecord = {
      key: targetKey,
      userId: targetUserId || undefined,
      username: check.displayName || targetKey,
      reason,
      bannedBy: mod.username,
      createdAt: now,
      expiresAt: durationMinutes !== null ? now + durationMinutes * 60_000 : null,
    };

    moderationStore.bans.set(targetKey, record);
    const ids = findOnlineUserIdsByTarget(targetUserId, targetUsername || targetKey).filter((id) => id !== mod.uid);
    for (const tid of ids) {
      emitModEvent({ kind: 'BAN', ban: record, targetUserId: tid, targetUsername: record.username }, tid);
      globalWsDb.deleteUser(tid);
    }
    if (ids.length > 0) {
      broadcastTable('users', globalWsDb.getUsers());
    }

    const durLabel = durationMinutes === null ? 'Permanent' : `${durationMinutes}m`;
    moderationStore.addAudit('BAN', mod.username, record.username, `${durLabel} — ${reason}`);
    broadcastModState();
    return res.json({ success: true, ban: record, state: moderationStore.getPublicState(), onlineUsers: globalWsDb.getUsers() });
  });

  app.post('/api/mod/unban', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canBan')) {
      return res.status(403).json({ success: false, error: 'Ban privilege disabled.' });
    }

    const rawKey = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    const normKey = normalizeModKey(rawKey) || rawKey;
    const existing = moderationStore.bans.get(normKey) || moderationStore.bans.get(rawKey);
    if (existing) {
      moderationStore.bans.delete(existing.key);
      moderationStore.bans.delete(normKey);
      const ids = findOnlineUserIdsByTarget(existing.userId, existing.username);
      for (const tid of ids) {
        emitModEvent({ kind: 'UNBAN', key: existing.key, userId: existing.userId, username: existing.username }, tid);
      }
      emitModEvent({ kind: 'UNBAN', key: existing.key, userId: existing.userId, username: existing.username });
      moderationStore.addAudit('UNBAN', mod.username, existing.username, 'Ban lifted');
      broadcastModState();
    }
    return res.json({ success: true, state: moderationStore.getPublicState() });
  });

  // Mute / Unmute user in chat
  app.post('/api/mod/mute', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canMute')) {
      return res.status(403).json({ success: false, error: 'Your mute privilege has been disabled by Admin.' });
    }

    const body = req.body || {};
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
    const targetUsername = typeof body.targetUsername === 'string' ? body.targetUsername.trim().slice(0, 40) : '';
    const reason = typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim().slice(0, 300)
      : 'Muted in chat by a moderator.';
    const durationMinutes = body.durationMinutes === null || body.durationMinutes === 0
      ? null
      : Number.isFinite(Number(body.durationMinutes))
      ? Math.max(1, Math.min(43200, Math.round(Number(body.durationMinutes))))
      : 15;

    if (!targetUserId && !normalizeModKey(targetUsername)) {
      return res.status(400).json({ success: false, error: 'Specify a user to mute.' });
    }

    const check = moderationStore.checkActionTarget(mod, targetUserId, targetUsername, 'mute');
    if (!check.allowed) {
      return res.status(check.status || 403).json({ success: false, error: check.error });
    }
    const targetKey = check.resolvedKey;
    if (!targetKey) {
      return res.status(400).json({ success: false, error: 'Specify a user to mute.' });
    }

    const now = Date.now();
    const record: ModMuteRecord = {
      key: targetKey,
      userId: targetUserId || undefined,
      username: check.displayName || targetKey,
      reason,
      mutedBy: mod.username,
      createdAt: now,
      expiresAt: durationMinutes !== null ? now + durationMinutes * 60_000 : null,
    };
    moderationStore.mutes.set(targetKey, record);

    const ids = findOnlineUserIdsByTarget(targetUserId, targetUsername || targetKey).filter((id) => id !== mod.uid);
    for (const tid of ids) {
      emitModEvent({ kind: 'MUTE', mute: record, targetUserId: tid, targetUsername: record.username }, tid);
    }

    moderationStore.addAudit('MUTE', mod.username, record.username, `${durationMinutes ? `${durationMinutes}m` : 'Indefinite'} — ${reason}`);
    broadcastModState();
    return res.json({ success: true, mute: record, state: moderationStore.getPublicState() });
  });

  app.post('/api/mod/unmute', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canMute')) {
      return res.status(403).json({ success: false, error: 'Mute privilege disabled.' });
    }

    const rawKey = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    const normKey = normalizeModKey(rawKey) || rawKey;
    const existing = moderationStore.mutes.get(normKey) || moderationStore.mutes.get(rawKey);
    if (existing) {
      moderationStore.mutes.delete(existing.key);
      moderationStore.mutes.delete(normKey);
      emitModEvent({ kind: 'UNMUTE', key: existing.key, userId: existing.userId, username: existing.username });
      moderationStore.addAudit('UNMUTE', mod.username, existing.username, 'Chat mute lifted');
      broadcastModState();
    }
    return res.json({ success: true, state: moderationStore.getPublicState() });
  });

  // Voice room actions
  app.post('/api/mod/voice-action', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canKick')) {
      return res.status(403).json({ success: false, error: 'Voice moderation privilege disabled.' });
    }

    const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : '';
    const targetUsername = typeof req.body?.targetUsername === 'string' ? req.body.targetUsername.trim().slice(0, 40) : '';
    const action = req.body?.action === 'force-mute' ? 'force-mute' : 'disconnect-voice';

    if (!targetUserId) {
      return res.status(400).json({ success: false, error: 'Target user is required.' });
    }

    const check = moderationStore.checkActionTarget(
      mod,
      targetUserId,
      targetUsername,
      action === 'force-mute' ? 'mute mic on' : 'drop voice on'
    );
    if (!check.allowed) {
      return res.status(check.status || 403).json({ success: false, error: check.error });
    }

    const u = globalWsDb.getUser(targetUserId);
    if (u) {
      if (action === 'disconnect-voice') {
        u.current_channel = 'text-general';
        u.has_video = false;
        u.is_screen_sharing = false;
        u.is_speaking = false;
      } else {
        u.is_muted = true;
        u.is_speaking = false;
      }
      globalWsDb.upsertUser(u);
      broadcastTable('users', globalWsDb.getUsers());
    }

    emitModEvent({ kind: 'VOICE_ACTION', action, targetUserId, targetUsername: check.displayName, by: mod.username }, targetUserId);
    moderationStore.addAudit(
      action === 'force-mute' ? 'VOICE_MUTE' : 'VOICE_KICK',
      mod.username,
      check.displayName || targetUserId,
      action === 'force-mute' ? 'Force-muted microphone' : 'Disconnected from voice/video room'
    );
    broadcastModState();
    return res.json({ success: true, state: moderationStore.getPublicState(), onlineUsers: globalWsDb.getUsers() });
  });

  // Force redirect user(s) to a tab
  app.post('/api/mod/redirect', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canRedirect')) {
      return res.status(403).json({ success: false, error: 'Your redirect privilege has been disabled by Admin.' });
    }

    const tab = req.body?.tab as ModRedirectTab;
    if (!ALLOWED_TABS.has(tab)) {
      return res.status(400).json({ success: false, error: 'Invalid tab target.' });
    }
    const targetUserId = typeof req.body?.targetUserId === 'string' && req.body.targetUserId.trim() ? req.body.targetUserId.trim() : undefined;
    const targetUsername = typeof req.body?.targetUsername === 'string' && req.body.targetUsername.trim() ? req.body.targetUsername.trim().slice(0, 40) : undefined;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 200) : '';

    if (targetUserId || targetUsername) {
      const check = moderationStore.checkActionTarget(mod, targetUserId, targetUsername, 'redirect');
      if (!check.allowed) {
        return res.status(check.status || 403).json({ success: false, error: check.error });
      }
      const ids = findOnlineUserIdsByTarget(targetUserId, targetUsername).filter((id) => id !== mod.uid);
      for (const tid of ids) {
        emitModEvent({ kind: 'REDIRECT_TAB', tab, note, targetUserId: tid, targetUsername, by: mod.username }, tid);
      }
    } else {
      emitModEvent({ kind: 'REDIRECT_TAB', tab, note, by: mod.username });
    }

    moderationStore.addAudit('REDIRECT', mod.username, targetUsername || targetUserId || 'Everyone', `Sent to ${tab}${note ? ` (${note})` : ''}`);
    broadcastModState();
    return res.json({ success: true, state: moderationStore.getPublicState() });
  });

  // Global chat controls
  app.post('/api/mod/chat-controls', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canChatControls')) {
      return res.status(403).json({ success: false, error: 'Chat control privilege disabled.' });
    }

    const body = req.body || {};
    if (typeof body.chatLocked === 'boolean') {
      moderationStore.chatLocked = body.chatLocked;
      moderationStore.addAudit(
        body.chatLocked ? 'CHAT_LOCK' : 'CHAT_UNLOCK',
        mod.username,
        'Community Chat',
        body.chatLocked ? 'Locked community chat for non-staff' : 'Unlocked community chat'
      );
    }
    if (typeof body.slowmodeSeconds === 'number' && Number.isFinite(body.slowmodeSeconds)) {
      const clamped = Math.max(0, Math.min(300, Math.round(body.slowmodeSeconds)));
      moderationStore.slowmodeSeconds = clamped;
      moderationStore.addAudit(
        'SLOWMODE',
        mod.username,
        'Community Chat',
        clamped > 0 ? `Set slowmode to ${clamped}s` : 'Disabled slowmode'
      );
    }
    if (body.clearChat === true) {
      globalWsDb.deletedMessageIds.clear();
      broadcastWss({ type: 'DB_CLEAR_MESSAGES' });
      moderationStore.addAudit('CLEAR_CHAT', mod.username, 'Community Chat', 'Cleared live chat messages');
    }

    broadcastModState();
    return res.json({ success: true, state: moderationStore.getPublicState() });
  });

  // Global Tab Filtering & Studio Preroll Controls
  app.post('/api/mod/tab-filters', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Moderator authorization required.' });
    if (!moderationStore.hasPrivilege(mod.usernameKey, 'canTabFilters')) {
      return res.status(403).json({ success: false, error: 'Your tab filtering privilege has been disabled by Admin.' });
    }

    const body = req.body || {};
    const changed: string[] = [];

    if (Array.isArray(body.lockedTabs)) {
      const nextLocked = sanitizeTabList(body.lockedTabs);
      if (nextLocked.length >= ALLOWED_TABS.size) {
        return res.status(400).json({ success: false, error: 'Leave at least 1 tab open for users.' });
      }
      moderationStore.lockedTabs = new Set(nextLocked);
      changed.push(nextLocked.length > 0 ? `Locked tabs: ${nextLocked.join(', ')}` : 'All tabs unlocked');
    }

    if (Array.isArray(body.peasantBlockedTabs)) {
      const nextPeasant = sanitizeTabList(body.peasantBlockedTabs);
      moderationStore.peasantBlockedTabs = new Set(nextPeasant);
      changed.push(
        nextPeasant.length > 0 ? `Peasant blocked: ${nextPeasant.join(', ')}` : 'Cleared Peasant tab blocks'
      );
    }

    if (typeof body.tabFilterNote === 'string') {
      moderationStore.tabFilterNote = body.tabFilterNote.trim().slice(0, 200);
      changed.push(moderationStore.tabFilterNote ? `Note: "${moderationStore.tabFilterNote}"` : 'Cleared filter note');
    }

    if (typeof body.prerollsEnabled === 'boolean') {
      moderationStore.prerollsEnabled = body.prerollsEnabled;
      changed.push(body.prerollsEnabled ? 'Studio prerolls turned ON' : 'Studio prerolls turned OFF');
    }

    if (changed.length === 0) {
      return res.status(400).json({ success: false, error: 'No tab filter or preroll changes provided.' });
    }

    moderationStore.addAudit('TAB_FILTER', mod.username, 'App Tabs', changed.join(' · '));
    broadcastModState();
    return res.json({ success: true, state: moderationStore.getPublicState() });
  });

  // ADMIN / HEAD ADMIN: Add / remove moderators quickly
  app.post('/api/mod/moderators', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Authorization required.' });
    if (!moderationStore.isAdmin(mod.usernameKey)) {
      return res.status(403).json({ success: false, error: 'Only Admins & Head Admin can add or remove moderators.' });
    }

    const action = req.body?.action === 'remove' ? 'remove' : 'add';
    const targetKey = normalizeModKey(req.body?.username);
    if (!targetKey || targetKey.length < 2) {
      return res.status(400).json({ success: false, error: 'Enter a valid username.' });
    }
    if (targetKey === mod.usernameKey) {
      return res.status(400).json({ success: false, error: 'You cannot modify your own moderator status.' });
    }
    if (targetKey === FOUNDER_HEAD_ADMIN || moderationStore.isHeadAdmin(targetKey)) {
      return res.status(403).json({ success: false, error: 'Head Admin rank cannot be modified here.' });
    }
    if (moderationStore.admins.has(targetKey) && !moderationStore.isHeadAdmin(mod.usernameKey)) {
      return res.status(403).json({ success: false, error: 'Only Head Admin can modify another Admin.' });
    }

    if (action === 'add') {
      moderationStore.setRank(targetKey, 'moderator');
      moderationStore.addAudit('MOD_ADD', mod.username, `@${targetKey}`, 'Promoted to Moderator');
    } else {
      moderationStore.setRank(targetKey, 'member');
      moderationStore.addAudit('MOD_REMOVE', mod.username, `@${targetKey}`, 'Removed Moderator role (now Member)');
    }

    broadcastModState();
    return res.json({ success: true, state: moderationStore.getPublicState() });
  });

  // Dedicated 5-Rank Assignment Route (Head Admin, Admin, Moderator, Member, Peasant)
  app.post('/api/mod/rank', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Staff authorization required.' });

    const targetKey = normalizeModKey(req.body?.username);
    const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : undefined;
    const rawRank = typeof req.body?.rank === 'string' ? req.body.rank.trim().toLowerCase() : '';

    if (!targetKey || targetKey.length < 2) {
      return res.status(400).json({ success: false, error: 'Enter a valid username.' });
    }
    if (targetKey === FOUNDER_HEAD_ADMIN) {
      return res.status(403).json({ success: false, error: `@${FOUNDER_HEAD_ADMIN} is Founder Head Admin and cannot be changed.` });
    }

    const validRanks: UserRank[] = ['head_admin', 'admin', 'moderator', 'member', 'peasant'];
    if (!validRanks.includes(rawRank as UserRank)) {
      return res.status(400).json({ success: false, error: 'Invalid rank.' });
    }

    const mappedByUid = targetUserId ? moderationStore.uidToUsernameKey.get(targetUserId) : undefined;
    const effectiveTargetKey = mappedByUid || targetKey;

    if (effectiveTargetKey === FOUNDER_HEAD_ADMIN) {
      return res.status(403).json({ success: false, error: `@${FOUNDER_HEAD_ADMIN} is Founder Head Admin and cannot be changed.` });
    }

    const nextRank = rawRank as UserRank;
    const callerIsHeadAdmin = moderationStore.isHeadAdmin(mod.usernameKey);
    const callerIsAdmin = moderationStore.isAdmin(mod.usernameKey);
    const targetCurrentRank = moderationStore.getRank(effectiveTargetKey);

    if (!callerIsAdmin) {
      return res.status(403).json({ success: false, error: 'Only Admins & Head Admins can assign ranks.' });
    }

    if (effectiveTargetKey === mod.usernameKey || (targetUserId && targetUserId === mod.uid)) {
      return res.status(403).json({ success: false, error: 'You cannot change your own rank.' });
    }

    // Only Head Admins can assign or remove Head Admin or Admin
    if ((nextRank === 'head_admin' || nextRank === 'admin') && !callerIsHeadAdmin) {
      return res.status(403).json({ success: false, error: 'Only Head Admin can promote someone to Admin or Head Admin.' });
    }
    if ((targetCurrentRank === 'head_admin' || targetCurrentRank === 'admin') && !callerIsHeadAdmin) {
      return res.status(403).json({ success: false, error: 'Only Head Admin can change an Admin or Head Admin rank.' });
    }

    moderationStore.setRank(effectiveTargetKey, nextRank);

    const rankLabelMap: Record<UserRank, string> = {
      head_admin: 'Head Admin',
      admin: 'Admin',
      moderator: 'Moderator',
      member: 'Member',
      peasant: 'Peasant',
    };
    const rankLabel = rankLabelMap[nextRank];
    moderationStore.addAudit('RANK_SET', mod.username, `@${effectiveTargetKey}`, `Assigned rank: ${rankLabel}`);

    const ids = findOnlineUserIdsByTarget(targetUserId, effectiveTargetKey);
    const rankNotice = {
      id: `rank-${Date.now()}`,
      title: nextRank === 'peasant' ? 'Demoted to Peasant' : `Rank updated: ${rankLabel}`,
      message:
        nextRank === 'peasant'
          ? `${mod.username} assigned you the Peasant rank (lowest rank).`
          : `${mod.username} updated your rank to ${rankLabel}.`,
      style: (nextRank === 'peasant' ? 'warning' : 'chill') as ModAnnouncementStyle,
      from: mod.username,
      anonymous: false,
      silent: true,
      pinned: false,
      durationMs: 9000,
      createdAt: Date.now(),
    };
    for (const tid of ids) {
      emitModEvent(
        { kind: 'SILENT_NOTIFY', announcement: rankNotice, targetUserId: tid, targetUsername: effectiveTargetKey },
        tid
      );
    }

    broadcastModState();
    return res.json({ success: true, rank: nextRank, state: moderationStore.getPublicState() });
  });

  // ADMIN / HEAD ADMIN: Toggle granular privileges for any moderator
  app.post('/api/mod/privileges', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Authorization required.' });
    if (!moderationStore.isAdmin(mod.usernameKey)) {
      return res.status(403).json({ success: false, error: 'Only Admins & Head Admin can edit moderator privileges.' });
    }

    const targetKey = normalizeModKey(req.body?.username);
    if (!targetKey || !moderationStore.moderators.has(targetKey) || moderationStore.isAdmin(targetKey)) {
      return res.status(400).json({ success: false, error: 'Select a valid moderator.' });
    }

    const existing = moderationStore.getPrivileges(targetKey);
    const updated = sanitizePrivileges(req.body?.privileges, existing);
    moderationStore.moderatorPrivileges.set(targetKey, updated);

    const enabledCount = Object.values(updated).filter(Boolean).length;
    const totalCount = Object.keys(updated).length;
    moderationStore.addAudit('MOD_PRIVS', mod.username, `@${targetKey}`, `Updated privileges (${enabledCount}/${totalCount} enabled)`);
    broadcastModState();
    return res.json({ success: true, state: moderationStore.getPublicState() });
  });

  // ADMIN-ONLY: Extra admin powers (Maintenance/Intermission freeze, Force Reload all users, Wipe Audit Log, Unban All)
  app.post('/api/mod/admin-action', (req, res) => {
    const mod = extractModAuth(req);
    if (!mod) return res.status(403).json({ success: false, error: 'Authorization required.' });
    if (!moderationStore.isAdmin(mod.usernameKey)) {
      return res.status(403).json({ success: false, error: 'Admin-only action.' });
    }

    const kind = typeof req.body?.kind === 'string' ? req.body.kind : '';

    if (kind === 'maintenance') {
      const active = Boolean(req.body?.active);
      const title = typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 80)
        : 'Frosted Intermission';
      const message = typeof req.body?.message === 'string' && req.body.message.trim()
        ? req.body.message.trim().slice(0, 300)
        : 'Hang tight — an admin paused access briefly.';
      moderationStore.maintenance = {
        active,
        title,
        message,
        by: mod.username,
        updatedAt: Date.now(),
      };
      moderationStore.addAudit(
        active ? 'ADMIN_FREEZE_ON' : 'ADMIN_FREEZE_OFF',
        mod.username,
        'Everyone',
        active ? `${title}: ${message}` : 'Ended site pause / intermission'
      );
      emitModEvent({ kind: 'MAINTENANCE', maintenance: moderationStore.maintenance });
      broadcastModState();
      return res.json({ success: true, state: moderationStore.getPublicState() });
    }

    if (kind === 'force-reload') {
      const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 160) : 'Refreshing Frosted for updates...';
      moderationStore.addAudit('ADMIN_RELOAD', mod.username, 'Everyone', note);
      emitModEvent({ kind: 'FORCE_RELOAD', note, by: mod.username });
      broadcastModState();
      return res.json({ success: true, state: moderationStore.getPublicState() });
    }

    if (kind === 'clear-audit') {
      moderationStore.auditLog = [];
      moderationStore.addAudit('CLEAR_LOG', mod.username, 'Audit Log', 'Cleared moderation history');
      broadcastModState();
      return res.json({ success: true, state: moderationStore.getPublicState() });
    }

    if (kind === 'unban-all') {
      const count = moderationStore.bans.size;
      moderationStore.bans.clear();
      emitModEvent({ kind: 'UNBAN_ALL' });
      moderationStore.addAudit('UNBAN_ALL', mod.username, 'Everyone', `Lifted ${count} active ban(s)`);
      broadcastModState();
      return res.json({ success: true, state: moderationStore.getPublicState() });
    }

    if (kind === 'unmute-all') {
      const count = moderationStore.mutes.size;
      moderationStore.mutes.clear();
      emitModEvent({ kind: 'UNMUTE_ALL' });
      moderationStore.addAudit('UNMUTE_ALL', mod.username, 'Everyone', `Lifted ${count} active mute(s)`);
      broadcastModState();
      return res.json({ success: true, state: moderationStore.getPublicState() });
    }

    return res.status(400).json({ success: false, error: 'Unknown admin action.' });
  });
}
