import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { FrostedAccountSession } from './frostedAuthService';
import type {
  LiveVoteRecord,
  MaintenanceBannerState,
  ModAnnouncementRecord,
  ModAnnouncementStyle,
  ModAuditEntry,
  ModBanRecord,
  ModMuteRecord,
  ModPrivileges,
  ModRedirectTab,
  PublicModState,
  UserRank,
} from '../server/moderationService';
import { playNotificationSound } from '../hooks/useGlobalChat';
import {
  pushDesktopNotification,
  sendBrowserSystemNotification,
  type DesktopNotificationTone,
} from './desktopNotifications';

export type {
  LiveVoteRecord,
  MaintenanceBannerState,
  ModAnnouncementRecord,
  ModAnnouncementStyle,
  ModAuditEntry,
  ModBanRecord,
  ModMuteRecord,
  ModPrivileges,
  ModRedirectTab,
  PublicModState,
  UserRank,
};

export interface ModKickNotice {
  id: string;
  reason: string;
  by: string;
  createdAt: number;
}

export interface ModClientActionResult {
  ok: boolean;
  error?: string;
}

const MOD_FIRESTORE_DOC = 'moderation_state';
const MOD_FIRESTORE_ID = 'config';
export const ADMIN_USERNAME = 'sethk';

const EMPTY_PRIVILEGES: ModPrivileges = {
  canAnnounce: false,
  canVote: false,
  canKick: false,
  canBan: false,
  canMute: false,
  canRedirect: false,
  canChatControls: false,
  canTabFilters: false,
};

const ALL_PRIVILEGES: ModPrivileges = {
  canAnnounce: true,
  canVote: true,
  canKick: true,
  canBan: true,
  canMute: true,
  canRedirect: true,
  canChatControls: true,
  canTabFilters: true,
};

// Signed moderator/admin Bearer token kept strictly in JS memory (never localStorage)
let inMemoryModToken: string | null = null;

export const RANK_LEVEL_MAP: Record<UserRank, number> = {
  head_admin: 4,
  admin: 3,
  moderator: 2,
  member: 1,
  peasant: 0,
};

export function canClientModerateTarget(params: {
  callerKey: string;
  callerRank: UserRank;
  targetKey: string;
  targetRank: UserRank;
  founderKey?: string;
  isSelf?: boolean;
}): boolean {
  const { callerKey, callerRank, targetKey, targetRank, founderKey = ADMIN_USERNAME, isSelf } = params;
  if (isSelf) return false;
  if (!targetKey) return true;
  if (targetKey === founderKey || targetKey === ADMIN_USERNAME) return false;
  if (callerKey === founderKey || callerKey === ADMIN_USERNAME) return true;
  return RANK_LEVEL_MAP[callerRank] > RANK_LEVEL_MAP[targetRank];
}

export function normalizeClientModKey(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

export function isAdminSession(account?: FrostedAccountSession | null): boolean {
  if (!account || String(account.uid || '').startsWith('guest_')) return false;
  return normalizeClientModKey(account.usernameKey || account.username) === ADMIN_USERNAME;
}

export function isHeadAdminSession(account?: FrostedAccountSession | null): boolean {
  return isAdminSession(account);
}

async function persistModStateToFirestore(state: PublicModState): Promise<void> {
  try {
    await setDoc(
      doc(db, MOD_FIRESTORE_DOC, MOD_FIRESTORE_ID),
      {
        headAdmins: state.headAdmins,
        admins: state.admins,
        moderators: state.moderators,
        moderatorPrivileges: state.moderatorPrivileges,
        members: (state.members || []).slice(0, 300),
        peasants: state.peasants,
        bans: state.bans.slice(0, 200),
        mutes: state.mutes.slice(0, 200),
        chatLocked: state.chatLocked,
        slowmodeSeconds: state.slowmodeSeconds,
        lockedTabs: state.lockedTabs || [],
        peasantBlockedTabs: state.peasantBlockedTabs || [],
        tabFilterNote: state.tabFilterNote || '',
        prerollsEnabled: state.prerollsEnabled !== false,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch {
    // Non-fatal if offline
  }
}

async function modApiCall<T = any>(
  path: string,
  method: 'GET' | 'POST',
  body?: Record<string, unknown>
): Promise<{ ok: boolean; data?: T; error?: string }> {
  if (!inMemoryModToken) {
    return { ok: false, error: 'Moderator session not authenticated.' };
  }
  try {
    const res = await fetch(path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemoryModToken}`,
      },
      body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.success) {
      return { ok: false, error: json?.error || `Request failed (${res.status})` };
    }
    return { ok: true, data: json as T };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error' };
  }
}

export function useModerationSystem(params: {
  frostedAccount: FrostedAccountSession | null;
  currentUserId: string;
  currentUsername: string;
  onForceRedirectTab?: (tab: ModRedirectTab) => void;
  onForceCloseMedia?: () => void;
  onForceVoiceAction?: (action: 'disconnect-voice' | 'force-mute') => void;
}) {
  const {
    frostedAccount,
    currentUserId,
    currentUsername,
    onForceRedirectTab,
    onForceCloseMedia,
    onForceVoiceAction,
  } = params;

  const [isHeadAdmin, setIsHeadAdmin] = useState<boolean>(() => isHeadAdminSession(frostedAccount));
  const [isAdmin, setIsAdmin] = useState<boolean>(() => isAdminSession(frostedAccount));
  const [isModerator, setIsModerator] = useState<boolean>(() => isAdminSession(frostedAccount));
  const [userRank, setUserRank] = useState<UserRank>(() => (isHeadAdminSession(frostedAccount) ? 'head_admin' : 'member'));
  const [privileges, setPrivileges] = useState<ModPrivileges>(() =>
    isAdminSession(frostedAccount) ? ALL_PRIVILEGES : EMPTY_PRIVILEGES
  );
  const [modState, setModState] = useState<PublicModState>({
    founderHeadAdmin: ADMIN_USERNAME,
    headAdmins: [ADMIN_USERNAME],
    admins: [],
    moderators: [],
    moderatorPrivileges: {},
    members: [],
    peasants: [],
    bans: [],
    mutes: [],
    chatLocked: false,
    slowmodeSeconds: 0,
    lockedTabs: [],
    peasantBlockedTabs: [],
    tabFilterNote: '',
    prerollsEnabled: true,
    activeAnnouncement: null,
    activeVote: null,
    lastVoteResult: null,
    maintenance: { active: false, title: 'Frosted Intermission', message: '', by: ADMIN_USERNAME, updatedAt: 0 },
    auditLog: [],
  });

  // Live overlays (rendered via fullscreen-proof portal over movies, music, games, TV, everything!)
  const [activeAnnouncements, setActiveAnnouncements] = useState<ModAnnouncementRecord[]>([]);
  const [silentNotifications, setSilentNotifications] = useState<ModAnnouncementRecord[]>([]);
  const [activeVote, setActiveVote] = useState<LiveVoteRecord | null>(null);
  const [voteResultOverlay, setVoteResultOverlay] = useState<LiveVoteRecord | null>(null);
  const [myVoteOptionId, setMyVoteOptionId] = useState<string | null>(null);
  const [voteDismissedId, setVoteDismissedId] = useState<string | null>(null);
  const [maintenanceState, setMaintenanceState] = useState<MaintenanceBannerState | null>(null);
  const [activeBan, setActiveBan] = useState<ModBanRecord | null>(null);
  const [activeMute, setActiveMute] = useState<ModMuteRecord | null>(null);
  const [activeKick, setActiveKick] = useState<ModKickNotice | null>(null);

  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const announcementTimersRef = useRef<Map<string, number>>(new Map());
  const silentTimersRef = useRef<Map<string, number>>(new Map());
  const voteResultTimerRef = useRef<number | null>(null);
  const callbacksRef = useRef({ onForceRedirectTab, onForceCloseMedia, onForceVoiceAction });
  callbacksRef.current = { onForceRedirectTab, onForceCloseMedia, onForceVoiceAction };

  const identityRef = useRef({
    userId: currentUserId,
    username: currentUsername,
    usernameKey: normalizeClientModKey(frostedAccount?.usernameKey || frostedAccount?.username || currentUsername),
  });
  identityRef.current = {
    userId: currentUserId,
    username: currentUsername,
    usernameKey: normalizeClientModKey(frostedAccount?.usernameKey || frostedAccount?.username || currentUsername),
  };

  const matchesCurrentUser = useCallback(
    (targetUserId?: string, targetUsername?: string, allowEmptyGlobal = true): boolean => {
      if (!targetUserId && !targetUsername) return allowEmptyGlobal;
      const id = identityRef.current;
      if (targetUserId && targetUserId === id.userId) return true;
      const normTarget = normalizeClientModKey(targetUsername);
      if (
        normTarget &&
        (normTarget === id.usernameKey || normTarget === normalizeClientModKey(id.username))
      ) {
        return true;
      }
      return false;
    },
    []
  );

  const isSelfTarget = useCallback(
    (targetUserId?: string, targetUsername?: string): boolean => {
      const id = identityRef.current;
      const uid = (targetUserId || '').trim();
      const normTarget = normalizeClientModKey(targetUsername);
      const mapped = uid ? modState.uidToKey?.[uid] : undefined;
      if (uid && id.userId && uid === id.userId) return true;
      if (normTarget && id.usernameKey && normTarget === id.usernameKey) return true;
      if (mapped && id.usernameKey && mapped === id.usernameKey) return true;
      return false;
    },
    [modState.uidToKey]
  );

  const dismissAnnouncement = useCallback((id: string) => {
    const t = announcementTimersRef.current.get(id);
    if (t) {
      window.clearTimeout(t);
      announcementTimersRef.current.delete(id);
    }
    setActiveAnnouncements((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const dismissSilentNotification = useCallback((id: string) => {
    const t = silentTimersRef.current.get(id);
    if (t) {
      window.clearTimeout(t);
      silentTimersRef.current.delete(id);
    }
    setSilentNotifications((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const dismissVoteResult = useCallback(() => {
    if (voteResultTimerRef.current) {
      window.clearTimeout(voteResultTimerRef.current);
      voteResultTimerRef.current = null;
    }
    setVoteResultOverlay(null);
  }, []);

  const dismissKick = useCallback(() => {
    setActiveKick(null);
  }, []);

  const prevBroadcastSyncRef = useRef<{
    chatLocked?: boolean;
    slowmodeSeconds?: number;
    maintenanceActive?: boolean;
  } | null>(null);

  const mapStyleToTone = (style?: ModAnnouncementStyle): DesktopNotificationTone => {
    if (style === 'urgent') return 'urgent';
    if (style === 'warning') return 'warning';
    if (style === 'chill') return 'success';
    return 'info';
  };

  const pushAnnouncement = useCallback((ann: ModAnnouncementRecord) => {
    // Keep pinned announcements docked at top-center AND also push a bottom-right desktop toast on arrival
    if (ann.pinned) {
      setActiveAnnouncements((prev) => {
        if (prev.some((x) => x.id === ann.id)) return prev;
        return [ann, ...prev].slice(0, 3);
      });
    }
    pushDesktopNotification({
      id: `ann-${ann.id}`,
      kind: 'announcement',
      tone: mapStyleToTone(ann.style),
      title: ann.title,
      subtitle: `${ann.targetUsername ? 'Private Notice' : 'Broadcast'} · ${ann.from}`,
      message: ann.message,
      durationMs: ann.pinned ? 12000 : ann.durationMs > 0 ? ann.durationMs : 10000,
      silent: Boolean(ann.silent),
      forceBrowserNotify: !ann.silent,
    });
  }, []);

  const pushSilentNotification = useCallback((ann: ModAnnouncementRecord) => {
    pushDesktopNotification({
      id: `silent-${ann.id}`,
      kind: 'silent_notice',
      tone: mapStyleToTone(ann.style),
      title: ann.title,
      subtitle: ann.anonymous ? 'Frosted Staff' : `Notice · ${ann.from}`,
      message: ann.message,
      durationMs: ann.durationMs > 0 ? ann.durationMs : 9000,
      silent: true,
    });
  }, []);

  const showVoteResults = useCallback((endedVote: LiveVoteRecord) => {
    setActiveVote(null);
    setVoteResultOverlay(endedVote);
    if (!endedVote.silent) {
      playNotificationSound();
    }
    sendBrowserSystemNotification(
      'Vote Results Ready',
      `${endedVote.question} (${endedVote.totalVotes} votes)`,
      `vote-res-${endedVote.id}`
    );
    if (voteResultTimerRef.current) window.clearTimeout(voteResultTimerRef.current);
    voteResultTimerRef.current = window.setTimeout(() => {
      voteResultTimerRef.current = null;
      setVoteResultOverlay(null);
    }, 18000);
  }, []);

  // Bootstrap status + moderator/admin Bearer session
  useEffect(() => {
    let cancelled = false;
    const account = frostedAccount;
    const uKey = normalizeClientModKey(account?.usernameKey || account?.username || currentUsername);

    const bootstrap = async () => {
      try {
        const qs = new URLSearchParams({
          userId: currentUserId,
          username: currentUsername,
          usernameKey: uKey,
        });
        const statusRes = await fetch(`/api/mod/status?${qs.toString()}`);
        if (statusRes.ok && !cancelled) {
          const data = await statusRes.json();
          setIsHeadAdmin(Boolean(data.isHeadAdmin));
          setIsAdmin(Boolean(data.isAdmin));
          setIsModerator(Boolean(data.isModerator));
          if (data.rank) setUserRank(data.rank as UserRank);
          if (data.privileges) setPrivileges(data.privileges);
          setActiveBan(data.ban || null);
          setActiveMute(data.mute || null);
          setMaintenanceState(data.maintenance?.active ? data.maintenance : null);
          if (data.activeVote && data.activeVote.status === 'active') {
            setActiveVote(data.activeVote);
          }
          setModState((prev) => ({
            ...prev,
            chatLocked: Boolean(data.chatLocked),
            slowmodeSeconds: Number(data.slowmodeSeconds) || 0,
            lockedTabs: Array.isArray(data.lockedTabs) ? data.lockedTabs : prev.lockedTabs,
            peasantBlockedTabs: Array.isArray(data.peasantBlockedTabs)
              ? data.peasantBlockedTabs
              : prev.peasantBlockedTabs,
            tabFilterNote: typeof data.tabFilterNote === 'string' ? data.tabFilterNote : prev.tabFilterNote,
            prerollsEnabled:
              typeof data.prerollsEnabled === 'boolean' ? data.prerollsEnabled : prev.prerollsEnabled,
            activeAnnouncement: data.activeAnnouncement || null,
            activeVote: data.activeVote || null,
            maintenance: data.maintenance || prev.maintenance,
          }));
          if (data.activeAnnouncement) {
            pushAnnouncement(data.activeAnnouncement);
          }
        }
      } catch {}

      if (!account || String(account.uid || '').startsWith('guest_')) {
        inMemoryModToken = null;
        if (!cancelled) {
          setIsHeadAdmin(false);
          setIsAdmin(false);
          setIsModerator(false);
          setPrivileges(EMPTY_PRIVILEGES);
        }
        return;
      }

      try {
        const sessRes = await fetch('/api/mod/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: account.uid,
            username: account.username,
            usernameKey: account.usernameKey,
          }),
        });
        if (sessRes.ok && !cancelled) {
          const data = await sessRes.json();
          if (data?.token) {
            inMemoryModToken = data.token;
            setIsHeadAdmin(Boolean(data.isHeadAdmin));
            setIsAdmin(Boolean(data.isAdmin));
            setIsModerator(true);
            if (data.rank) setUserRank(data.rank as UserRank);
            if (data.privileges) setPrivileges(data.privileges);
            if (data.state) setModState(data.state);

            // Hydrate Firestore persisted ranks, bans, moderators, and privileges after container restart
            try {
              const snap = await getDoc(doc(db, MOD_FIRESTORE_DOC, MOD_FIRESTORE_ID));
              if (snap.exists() && !cancelled) {
                const persisted = snap.data();
                const hydRes = await modApiCall<{ state: PublicModState }>('/api/mod/hydrate', 'POST', {
                  headAdmins: persisted?.headAdmins,
                  admins: persisted?.admins,
                  moderators: persisted?.moderators,
                  moderatorPrivileges: persisted?.moderatorPrivileges,
                  members: persisted?.members,
                  peasants: persisted?.peasants,
                  bans: persisted?.bans,
                  mutes: persisted?.mutes,
                  chatLocked: persisted?.chatLocked,
                  slowmodeSeconds: persisted?.slowmodeSeconds,
                  lockedTabs: persisted?.lockedTabs,
                  peasantBlockedTabs: persisted?.peasantBlockedTabs,
                  tabFilterNote: persisted?.tabFilterNote,
                  prerollsEnabled: persisted?.prerollsEnabled,
                });
                if (hydRes.ok && hydRes.data?.state && !cancelled) {
                  setModState(hydRes.data.state);
                }
              }
            } catch {}
          }
        } else if (!cancelled) {
          inMemoryModToken = null;
          setIsHeadAdmin(false);
          setIsAdmin(false);
          setIsModerator(false);
          setPrivileges(EMPTY_PRIVILEGES);
        }
      } catch {}
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [frostedAccount?.uid, frostedAccount?.usernameKey, currentUserId, currentUsername, pushAnnouncement]);

  // Real-time WebSocket MOD_EVENT & MOD_STATE_SYNC listener
  useEffect(() => {
    const onModEvent = (e: Event) => {
      const msg = (e as CustomEvent)?.detail;
      if (!msg || typeof msg !== 'object') return;
      if (msg.eventId) {
        if (seenEventIdsRef.current.has(msg.eventId)) return;
        seenEventIdsRef.current.add(msg.eventId);
        if (seenEventIdsRef.current.size > 300) {
          const first = seenEventIdsRef.current.values().next().value;
          if (first) seenEventIdsRef.current.delete(first);
        }
      }

      const kind = msg.kind;
      if (kind === 'ANNOUNCEMENT' && msg.announcement) {
        if (matchesCurrentUser(msg.targetUserId, msg.targetUsername)) {
          pushAnnouncement(msg.announcement);
        }
      } else if (kind === 'SILENT_NOTIFY' && msg.announcement) {
        if (matchesCurrentUser(msg.targetUserId, msg.targetUsername)) {
          pushSilentNotification(msg.announcement);
        }
      } else if (kind === 'CLEAR_ANNOUNCEMENT') {
        setActiveAnnouncements((prev) => prev.filter((a) => !a.pinned));
      } else if (kind === 'VOTE_STARTED' && msg.vote) {
        setVoteResultOverlay(null);
        setMyVoteOptionId(null);
        setVoteDismissedId(null);
        setActiveVote(msg.vote);
        if (!msg.vote.silent) {
          playNotificationSound();
        }
        sendBrowserSystemNotification(
          `Live Vote by ${msg.vote.createdBy}`,
          msg.vote.question,
          `vote-start-${msg.vote.id}`
        );
      } else if (kind === 'VOTE_UPDATED' && msg.vote) {
        setActiveVote(msg.vote);
      } else if (kind === 'VOTE_RESULTS' && msg.vote) {
        showVoteResults(msg.vote);
      } else if (kind === 'MAINTENANCE' && msg.maintenance) {
        setMaintenanceState(msg.maintenance.active ? msg.maintenance : null);
        pushDesktopNotification({
          id: `maint-${msg.maintenance.updatedAt || Date.now()}`,
          kind: 'moderation',
          tone: msg.maintenance.active ? 'warning' : 'success',
          title: msg.maintenance.active ? msg.maintenance.title || 'Intermission Started' : 'Intermission Ended',
          subtitle: `Broadcast · @${msg.maintenance.by || 'Staff'}`,
          message: msg.maintenance.active
            ? msg.maintenance.message || 'Site access was paused briefly by an admin.'
            : 'Everything is back open.',
          durationMs: 9000,
          forceBrowserNotify: true,
        });
      } else if (kind === 'FORCE_RELOAD') {
        if (identityRef.current.usernameKey !== ADMIN_USERNAME) {
          pushDesktopNotification({
            id: `reload-${Date.now()}`,
            kind: 'system',
            tone: 'info',
            title: 'Refreshing Frosted',
            subtitle: `Broadcast · ${msg.by || 'Admin'}`,
            message: msg.note || 'An admin triggered a live refresh for everyone.',
            durationMs: 4000,
            forceBrowserNotify: true,
          });
          window.setTimeout(() => window.location.reload(), 1200);
        }
      } else if (kind === 'KICK') {
        if (
          identityRef.current.usernameKey !== ADMIN_USERNAME &&
          matchesCurrentUser(msg.targetUserId, msg.targetUsername, false)
        ) {
          callbacksRef.current.onForceCloseMedia?.();
          callbacksRef.current.onForceVoiceAction?.('disconnect-voice');
          setActiveKick({
            id: msg.eventId || `kick-${Date.now()}`,
            reason: msg.reason || 'You were kicked from the session by a moderator.',
            by: msg.by || 'Moderator',
            createdAt: Date.now(),
          });
          pushDesktopNotification({
            id: msg.eventId || `kick-${Date.now()}`,
            kind: 'moderation',
            tone: 'urgent',
            title: 'You were kicked',
            subtitle: `Action by ${msg.by || 'Moderator'}`,
            message: msg.reason || 'You were kicked from the session.',
            durationMs: 10000,
          });
        }
      } else if (kind === 'BAN' && msg.ban) {
        if (
          identityRef.current.usernameKey !== ADMIN_USERNAME &&
          matchesCurrentUser(msg.targetUserId, msg.targetUsername, false)
        ) {
          callbacksRef.current.onForceCloseMedia?.();
          callbacksRef.current.onForceVoiceAction?.('disconnect-voice');
          setActiveBan(msg.ban);
        }
      } else if (kind === 'UNBAN') {
        if (
          matchesCurrentUser(msg.userId, msg.username, false) ||
          normalizeClientModKey(msg.key) === identityRef.current.usernameKey
        ) {
          setActiveBan(null);
          pushDesktopNotification({
            id: `unban-${Date.now()}`,
            kind: 'moderation',
            tone: 'success',
            title: 'Ban lifted',
            subtitle: 'Frosted Staff',
            message: 'Your account suspension has been lifted.',
            durationMs: 7000,
          });
        }
      } else if (kind === 'UNBAN_ALL') {
        setActiveBan(null);
        pushDesktopNotification({
          id: `unban-all-${Date.now()}`,
          kind: 'moderation',
          tone: 'success',
          title: 'All bans cleared',
          subtitle: 'Broadcast · Frosted Staff',
          message: 'An admin lifted all active bans.',
          durationMs: 6500,
        });
      } else if (kind === 'MUTE' && msg.mute) {
        if (
          identityRef.current.usernameKey !== ADMIN_USERNAME &&
          matchesCurrentUser(msg.targetUserId, msg.targetUsername, false)
        ) {
          setActiveMute(msg.mute);
          pushDesktopNotification({
            id: `mute-${Date.now()}`,
            kind: 'moderation',
            tone: 'warning',
            title: 'Chat muted',
            subtitle: `By ${msg.mute.mutedBy || 'Staff'}`,
            message: msg.mute.reason || 'A moderator muted you in community chat.',
            durationMs: 8500,
          });
        }
      } else if (kind === 'UNMUTE') {
        if (
          matchesCurrentUser(msg.userId, msg.username, false) ||
          normalizeClientModKey(msg.key) === identityRef.current.usernameKey
        ) {
          setActiveMute(null);
          pushDesktopNotification({
            id: `unmute-${Date.now()}`,
            kind: 'moderation',
            tone: 'success',
            title: 'Chat unmuted',
            subtitle: 'Frosted Staff',
            message: 'You can send messages in community chat again.',
            durationMs: 7000,
          });
        }
      } else if (kind === 'UNMUTE_ALL') {
        setActiveMute(null);
        pushDesktopNotification({
          id: `unmute-all-${Date.now()}`,
          kind: 'moderation',
          tone: 'success',
          title: 'All mutes cleared',
          subtitle: 'Broadcast · Frosted Staff',
          message: 'Community chat mutes have been lifted.',
          durationMs: 6500,
        });
      } else if (kind === 'VOICE_ACTION') {
        if (
          identityRef.current.usernameKey !== ADMIN_USERNAME &&
          matchesCurrentUser(msg.targetUserId, msg.targetUsername, false)
        ) {
          callbacksRef.current.onForceVoiceAction?.(msg.action === 'force-mute' ? 'force-mute' : 'disconnect-voice');
          pushDesktopNotification({
            id: `va-${Date.now()}`,
            kind: 'moderation',
            tone: 'warning',
            title: msg.action === 'force-mute' ? 'Microphone muted' : 'Removed from voice',
            subtitle: `By ${msg.by || 'Moderator'}`,
            message:
              msg.action === 'force-mute'
                ? `Your mic was muted by ${msg.by || 'a moderator'}.`
                : `You were disconnected from the voice room by ${msg.by || 'a moderator'}.`,
            durationMs: 7500,
          });
        }
      } else if (kind === 'REDIRECT_TAB' && msg.tab) {
        if (matchesCurrentUser(msg.targetUserId, msg.targetUsername, true)) {
          callbacksRef.current.onForceCloseMedia?.();
          callbacksRef.current.onForceRedirectTab?.(msg.tab as ModRedirectTab);
          pushDesktopNotification({
            id: `redir-${Date.now()}`,
            kind: 'moderation',
            tone: 'info',
            title: `Redirected to ${msg.tab}`,
            subtitle: `${msg.targetUsername || msg.targetUserId ? 'Direct action' : 'Broadcast'} · ${msg.by || 'Moderator'}`,
            message: msg.note || `Opened ${msg.tab} at the request of ${msg.by || 'a moderator'}.`,
            durationMs: 7500,
          });
        }
      }
    };

    const onModStateSync = (e: Event) => {
      const msg = (e as CustomEvent)?.detail;
      if (!msg?.state) return;
      const nextState = msg.state as PublicModState;
      const prevSync = prevBroadcastSyncRef.current;
      if (prevSync) {
        if (prevSync.chatLocked !== undefined && prevSync.chatLocked !== nextState.chatLocked) {
          pushDesktopNotification({
            id: `chatlock-${nextState.chatLocked ? 'on' : 'off'}-${Date.now()}`,
            kind: 'moderation',
            tone: nextState.chatLocked ? 'warning' : 'success',
            title: nextState.chatLocked ? 'Community chat locked' : 'Community chat unlocked',
            subtitle: 'Broadcast · Frosted Staff',
            message: nextState.chatLocked
              ? 'Only moderators and admins can post in public channels right now.'
              : 'Everyone can send messages in public channels again.',
            durationMs: 7000,
          });
        }
        if (prevSync.slowmodeSeconds !== undefined && prevSync.slowmodeSeconds !== nextState.slowmodeSeconds) {
          pushDesktopNotification({
            id: `slowmode-${nextState.slowmodeSeconds}-${Date.now()}`,
            kind: 'moderation',
            tone: 'info',
            title: nextState.slowmodeSeconds > 0 ? `Slowmode enabled (${nextState.slowmodeSeconds}s)` : 'Slowmode disabled',
            subtitle: 'Broadcast · Frosted Staff',
            message:
              nextState.slowmodeSeconds > 0
                ? `Public chat messages are spaced by ${nextState.slowmodeSeconds} seconds.`
                : 'Chat cooldown has been removed.',
            durationMs: 6500,
          });
        }
      }
      prevBroadcastSyncRef.current = {
        chatLocked: Boolean(nextState.chatLocked),
        slowmodeSeconds: Number(nextState.slowmodeSeconds) || 0,
        maintenanceActive: Boolean(nextState.maintenance?.active),
      };

      setModState(nextState);
      setMaintenanceState(nextState.maintenance?.active ? nextState.maintenance : null);
      if (nextState.activeVote && nextState.activeVote.status === 'active') {
        setActiveVote(nextState.activeVote);
      } else if (!nextState.activeVote) {
        setActiveVote(null);
      }

      const uKey = identityRef.current.usernameKey;
      if (uKey && Array.isArray(nextState.headAdmins)) {
        const isHeadAdminNow = uKey === ADMIN_USERNAME || nextState.headAdmins.includes(uKey);
        const isPureAdminNow = Array.isArray(nextState.admins) && nextState.admins.includes(uKey);
        const isPureModNow = Array.isArray(nextState.moderators) && nextState.moderators.includes(uKey);
        const isPeasantNow = Array.isArray(nextState.peasants) && nextState.peasants.includes(uKey);
        const isSignedIn = Boolean(frostedAccount && !String(frostedAccount.uid || '').startsWith('guest_'));

        if (isSignedIn) {
          const adminNow = isHeadAdminNow || isPureAdminNow;
          const modNow = adminNow || isPureModNow;
          setIsHeadAdmin(isHeadAdminNow);
          setIsAdmin(adminNow);
          setIsModerator(modNow);
          setUserRank(
            isHeadAdminNow
              ? 'head_admin'
              : isPureAdminNow
                ? 'admin'
                : isPureModNow
                  ? 'moderator'
                  : isPeasantNow
                    ? 'peasant'
                    : 'member'
          );
          if (adminNow) {
            setPrivileges(ALL_PRIVILEGES);
          } else if (isPureModNow && nextState.moderatorPrivileges?.[uKey]) {
            setPrivileges(nextState.moderatorPrivileges[uKey]);
          } else if (!modNow) {
            inMemoryModToken = null;
            setPrivileges(EMPTY_PRIVILEGES);
          }

          // If user just got promoted while online, immediately grab a fresh in-memory Bearer token
          if (modNow && !inMemoryModToken && frostedAccount) {
            void fetch('/api/mod/session', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                uid: frostedAccount.uid,
                username: frostedAccount.username,
                usernameKey: frostedAccount.usernameKey,
              }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((data) => {
                if (data?.token) {
                  inMemoryModToken = data.token;
                  if (data.privileges) setPrivileges(data.privileges);
                }
              })
              .catch(() => {});
          }
        } else {
          setUserRank(isPeasantNow ? 'peasant' : 'member');
        }
      }
    };

    window.addEventListener('frosthub:mod_event', onModEvent);
    window.addEventListener('frosthub:mod_state_sync', onModStateSync);
    return () => {
      window.removeEventListener('frosthub:mod_event', onModEvent);
      window.removeEventListener('frosthub:mod_state_sync', onModStateSync);
    };
  }, [frostedAccount, matchesCurrentUser, pushAnnouncement, pushSilentNotification, showVoteResults]);

  const applyReturnedState = useCallback((state?: PublicModState, shouldPersist = true) => {
    if (!state) return;
    setModState(state);
    if (shouldPersist) {
      void persistModStateToFirestore(state);
    }
  }, []);

  const refreshModState = useCallback(async (): Promise<ModClientActionResult> => {
    const res = await modApiCall<{ state: PublicModState; privileges?: ModPrivileges }>('/api/mod/state', 'GET');
    if (res.ok && res.data?.state) {
      setModState(res.data.state);
      if (res.data.privileges) setPrivileges(res.data.privileges);
      return { ok: true };
    }
    return { ok: false, error: res.error };
  }, []);

  const sendAnnouncement = useCallback(
    async (payload: {
      title: string;
      message: string;
      style: ModAnnouncementStyle;
      silent?: boolean;
      anonymous?: boolean;
      pinned?: boolean;
      durationSeconds?: number;
      targetUserId?: string;
      targetUsername?: string;
    }): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/announce', 'POST', payload);
      if (res.ok) {
        applyReturnedState(res.data?.state, false);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  const clearPinnedAnnouncement = useCallback(async (): Promise<ModClientActionResult> => {
    const res = await modApiCall<{ state: PublicModState }>('/api/mod/announcement/clear', 'POST');
    if (res.ok) {
      applyReturnedState(res.data?.state, false);
      return { ok: true };
    }
    return { ok: false, error: res.error };
  }, [applyReturnedState]);

  const startVote = useCallback(
    async (payload: {
      question: string;
      options: string[];
      durationSeconds?: number;
      silent?: boolean;
    }): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/vote/start', 'POST', payload);
      if (res.ok) {
        applyReturnedState(res.data?.state, false);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  const endVote = useCallback(async (): Promise<ModClientActionResult> => {
    const res = await modApiCall<{ state: PublicModState }>('/api/mod/vote/end', 'POST');
    if (res.ok) {
      applyReturnedState(res.data?.state, false);
      return { ok: true };
    }
    return { ok: false, error: res.error };
  }, [applyReturnedState]);

  const castVote = useCallback(
    async (voteId: string, optionId: string): Promise<ModClientActionResult> => {
      try {
        const res = await fetch('/api/mod/vote/cast', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            voteId,
            optionId,
            voterId: identityRef.current.userId,
            voterUsername: identityRef.current.username,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          return { ok: false, error: data?.error || 'Could not record vote.' };
        }
        setMyVoteOptionId(data.selectedOptionId || optionId);
        if (data.vote) {
          if (data.vote.status === 'ended') {
            showVoteResults(data.vote);
          } else {
            setActiveVote(data.vote);
          }
        }
        return { ok: true };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Network error' };
      }
    },
    [showVoteResults]
  );

  const kickUser = useCallback(
    async (targetUserId: string, targetUsername: string, reason: string): Promise<ModClientActionResult> => {
      if (isSelfTarget(targetUserId, targetUsername)) {
        return { ok: false, error: 'You cannot kick yourself.' };
      }
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/kick', 'POST', {
        targetUserId,
        targetUsername,
        reason,
      });
      if (res.ok) {
        applyReturnedState(res.data?.state, false);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState, isSelfTarget]
  );

  const banUser = useCallback(
    async (
      targetUserId: string,
      targetUsername: string,
      reason: string,
      durationMinutes: number | null
    ): Promise<ModClientActionResult> => {
      if (isSelfTarget(targetUserId, targetUsername)) {
        return { ok: false, error: 'You cannot ban yourself.' };
      }
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/ban', 'POST', {
        targetUserId,
        targetUsername,
        reason,
        durationMinutes,
      });
      if (res.ok) {
        applyReturnedState(res.data?.state, true);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState, isSelfTarget]
  );

  const unbanUser = useCallback(
    async (key: string): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/unban', 'POST', { key });
      if (res.ok) {
        applyReturnedState(res.data?.state, true);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  const muteUser = useCallback(
    async (
      targetUserId: string,
      targetUsername: string,
      reason: string,
      durationMinutes: number | null
    ): Promise<ModClientActionResult> => {
      if (isSelfTarget(targetUserId, targetUsername)) {
        return { ok: false, error: 'You cannot mute yourself.' };
      }
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/mute', 'POST', {
        targetUserId,
        targetUsername,
        reason,
        durationMinutes,
      });
      if (res.ok) {
        applyReturnedState(res.data?.state, true);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState, isSelfTarget]
  );

  const unmuteUser = useCallback(
    async (key: string): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/unmute', 'POST', { key });
      if (res.ok) {
        applyReturnedState(res.data?.state, true);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  const voiceAction = useCallback(
    async (
      targetUserId: string,
      targetUsername: string,
      action: 'disconnect-voice' | 'force-mute'
    ): Promise<ModClientActionResult> => {
      if (isSelfTarget(targetUserId, targetUsername)) {
        return { ok: false, error: 'You cannot use voice moderation on yourself.' };
      }
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/voice-action', 'POST', {
        targetUserId,
        targetUsername,
        action,
      });
      if (res.ok) {
        applyReturnedState(res.data?.state, false);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState, isSelfTarget]
  );

  const redirectUsers = useCallback(
    async (
      tab: ModRedirectTab,
      note?: string,
      targetUserId?: string,
      targetUsername?: string
    ): Promise<ModClientActionResult> => {
      if ((targetUserId || targetUsername) && isSelfTarget(targetUserId, targetUsername)) {
        return { ok: false, error: 'You cannot force-redirect yourself.' };
      }
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/redirect', 'POST', {
        tab,
        note,
        targetUserId,
        targetUsername,
      });
      if (res.ok) {
        applyReturnedState(res.data?.state, false);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState, isSelfTarget]
  );

  const updateChatControls = useCallback(
    async (updates: {
      chatLocked?: boolean;
      slowmodeSeconds?: number;
      clearChat?: boolean;
    }): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/chat-controls', 'POST', updates);
      if (res.ok) {
        applyReturnedState(res.data?.state, true);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  const manageModerator = useCallback(
    async (username: string, action: 'add' | 'remove'): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/moderators', 'POST', {
        username,
        action,
      });
      if (res.ok) {
        applyReturnedState(res.data?.state, true);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  const updateModeratorPrivileges = useCallback(
    async (username: string, nextPrivileges: Partial<ModPrivileges>): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/privileges', 'POST', {
        username,
        privileges: nextPrivileges,
      });
      if (res.ok) {
        applyReturnedState(res.data?.state, true);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  const runAdminAction = useCallback(
    async (payload: {
      kind: 'maintenance' | 'force-reload' | 'clear-audit' | 'unban-all' | 'unmute-all';
      active?: boolean;
      title?: string;
      message?: string;
      note?: string;
    }): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/admin-action', 'POST', payload);
      if (res.ok) {
        applyReturnedState(res.data?.state, payload.kind === 'unban-all' || payload.kind === 'unmute-all');
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  const updateTabFilters = useCallback(
    async (updates: {
      lockedTabs?: ModRedirectTab[];
      peasantBlockedTabs?: ModRedirectTab[];
      tabFilterNote?: string;
      prerollsEnabled?: boolean;
    }): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/tab-filters', 'POST', updates);
      if (res.ok) {
        applyReturnedState(res.data?.state, true);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  const pushLocalNotice = useCallback(
    (title: string, message: string, style: ModAnnouncementStyle = 'info') => {
      pushSilentNotification({
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        style,
        from: 'Frosted',
        anonymous: true,
        silent: true,
        pinned: false,
        durationMs: 6500,
        createdAt: Date.now(),
      });
    },
    [pushSilentNotification]
  );

  const effectiveBlockedTabs: ModRedirectTab[] =
    isModerator || isAdmin || isHeadAdmin
      ? []
      : Array.from(
          new Set([
            ...(modState.lockedTabs || []),
            ...(userRank === 'peasant' ? modState.peasantBlockedTabs || [] : []),
          ])
        );

  const setUserRankAction = useCallback(
    async (
      username: string,
      rank: UserRank,
      targetUserId?: string
    ): Promise<ModClientActionResult> => {
      const res = await modApiCall<{ state: PublicModState }>('/api/mod/rank', 'POST', {
        username,
        rank,
        targetUserId,
      });
      if (res.ok) {
        applyReturnedState(res.data?.state, true);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    },
    [applyReturnedState]
  );

  return {
    isHeadAdmin,
    isAdmin,
    isModerator,
    userRank,
    privileges,
    modState,
    activeAnnouncements,
    silentNotifications,
    activeVote: activeVote && activeVote.id !== voteDismissedId ? activeVote : null,
    rawActiveVote: activeVote,
    voteResultOverlay,
    myVoteOptionId,
    dismissVotePopup: () => {
      if (activeVote) setVoteDismissedId(activeVote.id);
    },
    reopenVotePopup: () => setVoteDismissedId(null),
    isVoteMinimized: Boolean(activeVote && activeVote.id === voteDismissedId),
    maintenanceState,
    activeBan,
    activeMute,
    activeKick,
    dismissAnnouncement,
    dismissSilentNotification,
    dismissVoteResult,
    dismissKick,
    refreshModState,
    sendAnnouncement,
    clearPinnedAnnouncement,
    startVote,
    endVote,
    castVote,
    kickUser,
    banUser,
    unbanUser,
    muteUser,
    unmuteUser,
    voiceAction,
    redirectUsers,
    updateChatControls,
    updateTabFilters,
    effectiveBlockedTabs,
    pushLocalNotice,
    manageModerator,
    updateModeratorPrivileges,
    setUserRank: setUserRankAction,
    runAdminAction,
  };
}
