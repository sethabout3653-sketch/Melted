import React, { useMemo, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  ArrowRight,
  Ban,
  BellOff,
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Crown,
  Film,
  Gamepad2,
  History,
  Lock,
  Megaphone,
  MicOff,
  Music,
  PauseCircle,
  PhoneOff,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sliders,
  Trash2,
  Trophy,
  Unlock,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  VolumeX,
  Vote,
  X,
} from 'lucide-react';
import type { DbUser } from '../server/wsDatabase';
import {
  ADMIN_USERNAME,
  canClientModerateTarget,
  normalizeClientModKey,
  type LiveVoteRecord,
  type ModAnnouncementStyle,
  type ModClientActionResult,
  type ModPrivileges,
  type ModRedirectTab,
  type PublicModState,
  type UserRank,
} from '../services/moderationClient';
import { ALL_PREROLLS, type PrerollConfig } from '../services/prerollService';
import { RankPill, resolveRankFromState } from './RankStudioView';
import { frostInlineReveal, frostSectionSwap, snappySpring } from '../utils/animations';
import { EncryptedText, GlowingEffect, LampBanner } from './aceternity';
import { SmoothSection, CountingNumber, RippleButton } from './animate-ui';

type PanelTab = 'people' | 'broadcast' | 'controls';
type LogCategory = 'ALL' | 'BANS' | 'KICKS' | 'MUTES' | 'TABS' | 'VOTES' | 'RANKS';

interface ModPanelViewProps {
  isHeadAdmin: boolean;
  isAdmin: boolean;
  currentUserId: string;
  currentUsername: string;
  userRank: UserRank;
  privileges: ModPrivileges;
  modState: PublicModState;
  onlineUsers: DbUser[];
  onOpenRanksTab?: () => void;
  onRefresh: () => Promise<ModClientActionResult>;
  onSendAnnouncement: (payload: {
    title: string;
    message: string;
    style: ModAnnouncementStyle;
    silent?: boolean;
    anonymous?: boolean;
    pinned?: boolean;
    durationSeconds?: number;
    targetUserId?: string;
    targetUsername?: string;
  }) => Promise<ModClientActionResult>;
  onClearPinnedAnnouncement: () => Promise<ModClientActionResult>;
  onStartVote: (payload: {
    question: string;
    options: string[];
    durationSeconds?: number;
    silent?: boolean;
  }) => Promise<ModClientActionResult>;
  onEndVote: () => Promise<ModClientActionResult>;
  onKickUser: (targetUserId: string, targetUsername: string, reason: string) => Promise<ModClientActionResult>;
  onBanUser: (targetUserId: string, targetUsername: string, reason: string, durationMinutes: number | null) => Promise<ModClientActionResult>;
  onUnbanUser: (key: string) => Promise<ModClientActionResult>;
  onMuteUser: (targetUserId: string, targetUsername: string, reason: string, durationMinutes: number | null) => Promise<ModClientActionResult>;
  onUnmuteUser: (key: string) => Promise<ModClientActionResult>;
  onVoiceAction: (targetUserId: string, targetUsername: string, action: 'disconnect-voice' | 'force-mute') => Promise<ModClientActionResult>;
  onRedirectUsers: (tab: ModRedirectTab, note?: string, targetUserId?: string, targetUsername?: string) => Promise<ModClientActionResult>;
  onUpdateChatControls: (updates: { chatLocked?: boolean; slowmodeSeconds?: number; clearChat?: boolean }) => Promise<ModClientActionResult>;
  onUpdateTabFilters: (updates: {
    lockedTabs?: ModRedirectTab[];
    peasantBlockedTabs?: ModRedirectTab[];
    tabFilterNote?: string;
    prerollsEnabled?: boolean;
  }) => Promise<ModClientActionResult>;
  onManageModerator: (username: string, action: 'add' | 'remove') => Promise<ModClientActionResult>;
  onUpdatePrivileges: (username: string, privileges: Partial<ModPrivileges>) => Promise<ModClientActionResult>;
  onAdminAction: (payload: {
    kind: 'maintenance' | 'force-reload' | 'clear-audit' | 'unban-all' | 'unmute-all';
    active?: boolean;
    title?: string;
    message?: string;
    note?: string;
  }) => Promise<ModClientActionResult>;
}

const PRIVILEGE_META: Array<{ key: keyof ModPrivileges; label: string }> = [
  { key: 'canAnnounce', label: 'Announce' },
  { key: 'canVote', label: 'Votes' },
  { key: 'canKick', label: 'Kick & Voice' },
  { key: 'canBan', label: 'Ban' },
  { key: 'canMute', label: 'Mute' },
  { key: 'canRedirect', label: 'Redirect' },
  { key: 'canChatControls', label: 'Chat' },
  { key: 'canTabFilters', label: 'Tabs & Intros' },
];

const REDIRECT_TABS: Array<{ id: ModRedirectTab; label: string }> = [
  { id: 'games', label: 'Games' },
  { id: 'movies', label: 'Movies & TV' },
  { id: 'music', label: 'Music' },
  { id: 'chat', label: 'Community' },
  { id: 'assistant', label: 'Assistant' },
];

const MUTE_DURATIONS: Array<{ label: string; value: number | null }> = [
  { label: '5m', value: 5 },
  { label: '15m', value: 15 },
  { label: '1h', value: 60 },
  { label: '24h', value: 1440 },
  { label: 'Forever', value: null },
];

const BAN_DURATIONS: Array<{ label: string; value: number | null }> = [
  { label: '10m', value: 10 },
  { label: '1h', value: 60 },
  { label: '24h', value: 1440 },
  { label: '7d', value: 10080 },
  { label: 'Permanent', value: null },
];

function formatAgo(ts: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export const ModPanelView: React.FC<ModPanelViewProps> = React.memo(({
  isHeadAdmin,
  isAdmin,
  currentUserId,
  currentUsername,
  userRank,
  privileges,
  modState,
  onlineUsers,
  onOpenRanksTab,
  onRefresh,
  onSendAnnouncement,
  onClearPinnedAnnouncement,
  onStartVote,
  onEndVote,
  onKickUser,
  onBanUser,
  onUnbanUser,
  onMuteUser,
  onUnmuteUser,
  onVoiceAction,
  onRedirectUsers,
  onUpdateChatControls,
  onUpdateTabFilters,
  onManageModerator,
  onUpdatePrivileges,
  onAdminAction,
}) => {
  const [tab, setTab] = useState<PanelTab>('people');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // People state
  const [userSearch, setUserSearch] = useState('');
  const [showOfflineBan, setShowOfflineBan] = useState(false);
  const [offlineUsername, setOfflineUsername] = useState('');
  const [selectedUser, setSelectedUser] = useState<DbUser | null>(null);
  const [directMsg, setDirectMsg] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [muteDuration, setMuteDuration] = useState<number | null>(15);
  const [banDuration, setBanDuration] = useState<number | null>(60);
  const [userRedirectTab, setUserRedirectTab] = useState<ModRedirectTab>('movies');

  // Broadcast state
  const [annTarget, setAnnTarget] = useState<string>('all');
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annStyle, setAnnStyle] = useState<ModAnnouncementStyle>('info');
  const [annSilent, setAnnSilent] = useState(false);
  const [annAnonymous, setAnnAnonymous] = useState(false);
  const [annPinned, setAnnPinned] = useState(false);
  const [annDurationSec, setAnnDurationSec] = useState(14);

  const [voteQuestion, setVoteQuestion] = useState('');
  const [voteOptions, setVoteOptions] = useState<string[]>(['', '']);
  const [voteDurationSec, setVoteDurationSec] = useState<number>(0);
  const [voteSilent, setVoteSilent] = useState(false);

  // Controls state
  const [redirectAllTab, setRedirectAllTab] = useState<ModRedirectTab>('movies');
  const [redirectNote, setRedirectNote] = useState('');
  const [filterNoteDraft, setFilterNoteDraft] = useState(modState.tabFilterNote || '');
  const [showPrerollPreview, setShowPrerollPreview] = useState(false);
  const [previewPreroll, setPreviewPreroll] = useState<PrerollConfig | null>(ALL_PREROLLS[0] || null);
  const [newModName, setNewModName] = useState('');
  const [maintTitle, setMaintTitle] = useState(modState.maintenance?.title || 'Frosted Intermission');
  const [maintMessage, setMaintMessage] = useState(
    modState.maintenance?.message || 'Hang tight — staff paused access briefly.'
  );
  const [showLog, setShowLog] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [logCategory, setLogCategory] = useState<LogCategory>('ALL');

  const flash = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  const run = async (fn: () => Promise<ModClientActionResult>, okMsg: string) => {
    setBusy(true);
    try {
      const res = await fn();
      if (res.ok) {
        flash(true, okMsg);
      } else {
        flash(false, res.error || 'Action failed.');
      }
      return res.ok;
    } finally {
      setBusy(false);
    }
  };

  const founderKey = modState.founderHeadAdmin || ADMIN_USERNAME;
  const callerKey =
    (currentUserId ? modState.uidToKey?.[currentUserId] : undefined) || normalizeClientModKey(currentUsername);

  const liveSelectedUser = useMemo(() => {
    if (!selectedUser) return null;
    return onlineUsers.find((u) => u.id === selectedUser.id) || null;
  }, [selectedUser, onlineUsers]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return onlineUsers;
    return onlineUsers.filter((u) => {
      const alias = u.id ? modState.uidToKey?.[u.id] || '' : '';
      return (
        u.username.toLowerCase().includes(q) ||
        alias.includes(q) ||
        (u.activity || '').toLowerCase().includes(q) ||
        resolveRankFromState(u.username, modState, u.id).includes(q)
      );
    });
  }, [onlineUsers, userSearch, modState]);

  const nonAdminModerators = useMemo(
    () => (modState.moderators || []).filter((m) => m !== founderKey),
    [modState.moderators, founderKey]
  );

  const filteredAuditLog = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return (modState.auditLog || []).filter((entry) => {
      if (logCategory === 'BANS' && !entry.action.includes('BAN')) return false;
      if (logCategory === 'KICKS' && !entry.action.includes('KICK') && !entry.action.includes('VOICE')) return false;
      if (logCategory === 'MUTES' && !entry.action.includes('MUTE')) return false;
      if (logCategory === 'TABS' && !entry.action.includes('TAB_FILTER') && !entry.action.includes('REDIRECT')) return false;
      if (logCategory === 'VOTES' && !entry.action.includes('VOTE')) return false;
      if (logCategory === 'RANKS' && !entry.action.includes('RANK') && !entry.action.includes('MOD_')) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q) ||
        entry.detail.toLowerCase().includes(q)
      );
    });
  }, [modState.auditLog, logSearch, logCategory]);

  const lockedTabs = modState.lockedTabs || [];
  const peasantBlockedTabs = modState.peasantBlockedTabs || [];
  const prerollsEnabled = modState.prerollsEnabled !== false;
  const canEditFilters = isAdmin || Boolean(privileges.canTabFilters);
  const canBan = isAdmin || Boolean(privileges.canBan);
  const canMute = isAdmin || Boolean(privileges.canMute);
  const canKick = isAdmin || Boolean(privileges.canKick);
  const canRedirect = isAdmin || Boolean(privileges.canRedirect);
  const canAnnounce = isAdmin || Boolean(privileges.canAnnounce);
  const canVote = isAdmin || Boolean(privileges.canVote);
  const canChat = isAdmin || Boolean(privileges.canChatControls);

  const handleOfflineBan = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = offlineUsername.trim().replace(/^@/, '');
    const cleanKey = normalizeClientModKey(clean);
    if (!clean || !cleanKey) return;
    if (cleanKey === callerKey) {
      flash(false, 'You cannot ban yourself.');
      return;
    }
    if (cleanKey === founderKey) {
      flash(false, `@${founderKey} (Founder Head Admin) cannot be banned.`);
      return;
    }
    void run(
      () => onBanUser('', clean, actionReason.trim() || 'Banned by staff', banDuration),
      `Banned @${clean}.`
    ).then((ok) => {
      if (ok) {
        setOfflineUsername('');
        setShowOfflineBan(false);
      }
    });
  };

  const renderVoteCard = (vote: LiveVoteRecord, isLive: boolean) => {
    const total = Math.max(1, vote.totalVotes);
    const sorted = [...vote.options].sort((a, b) => b.votes - a.votes);
    const topVotes = sorted[0]?.votes ?? 0;

    return (
      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className={isLive ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'font-semibold text-amber-600 dark:text-amber-400'}>
                {isLive ? 'Live vote' : 'Last result'}
              </span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>@{vote.createdBy}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>
                {vote.totalVotes} vote{vote.totalVotes === 1 ? '' : 's'}
                {isLive && vote.eligibleVoterIds.length > 0 ? ` / ${Math.max(vote.eligibleVoterIds.length, onlineUsers.length)} online` : ''}
              </span>
            </div>
            <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{vote.question}</h3>
          </div>
          {isLive && canVote && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(onEndVote, 'Vote ended and results shown to everyone.')}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              End & Reveal
            </button>
          )}
        </div>
        <div className="space-y-1.5">
          {sorted.map((opt) => {
            const pct = vote.totalVotes > 0 ? Math.round((opt.votes / total) * 100) : 0;
            const win = !isLive && topVotes > 0 && opt.votes === topVotes;
            return (
              <div
                key={opt.id}
                className="relative overflow-hidden rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] px-3 py-2"
              >
                <div
                  className={`absolute inset-y-0 left-0 ${
                    win ? 'bg-amber-400/20' : 'bg-[var(--brand-blue)]/15'
                  }`}
                  style={{ width: `${pct}%` }}
                />
                <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                    {win && <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                    <span className="truncate">{opt.label}</span>
                  </span>
                  <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                    {opt.votes} ({pct}%)
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const tabItems: Array<{ id: PanelTab; label: string; count?: number; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'people', label: 'People', count: onlineUsers.length + modState.bans.length + modState.mutes.length, icon: Users },
    { id: 'broadcast', label: 'Broadcast', count: modState.activeVote ? 1 : undefined, icon: Megaphone },
    { id: 'controls', label: 'Controls', count: lockedTabs.length + peasantBlockedTabs.length || undefined, icon: Sliders },
  ];

  const banMuteTotal = modState.bans.length + modState.mutes.length;
  const activeLockedCount = lockedTabs.length + peasantBlockedTabs.length;

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full w-full overflow-y-auto">
      <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-20 space-y-5">
        {/* Clean Header */}
        <SmoothSection>
        <LampBanner accent={isAdmin ? 'amber' : 'rose'} className="border border-[var(--border)] bg-[var(--card)]/75">
          <GlowingEffect spread={46} proximity={70} borderWidth={1.25} />
          <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isAdmin
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  : 'bg-[var(--brand-blue)]/15 text-[var(--brand-blue)]'
              }`}
            >
              {isAdmin ? <Crown className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                  <EncryptedText
                    text={isHeadAdmin ? 'Head Admin Panel' : isAdmin ? 'Admin Panel' : 'Mod Panel'}
                    revealDelayMs={34}
                  />
                </h1>
                <RankPill rank={isHeadAdmin ? 'head_admin' : isAdmin ? 'admin' : 'moderator'} />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                @{currentUsername}
                <span className="mx-1.5" aria-hidden="true">·</span>
                <CountingNumber value={onlineUsers.length} /> online
                {banMuteTotal > 0 && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <CountingNumber value={modState.bans.length} /> banned, <CountingNumber value={modState.mutes.length} /> muted
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(isAdmin || isHeadAdmin) && onOpenRanksTab && (
              <RippleButton
                type="button"
                onClick={onOpenRanksTab}
                rippleColor="rgba(245, 158, 11, 0.28)"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserCog className="w-3.5 h-3.5" />
                <span>Manage Ranks</span>
              </RippleButton>
            )}
            <RippleButton
              type="button"
              disabled={busy}
              onClick={() => void run(onRefresh, 'Synced latest state.')}
              rippleColor="rgba(14, 165, 233, 0.28)"
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-black/[0.045] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </RippleButton>
          </div>
          </div>
        </LampBanner>
        </SmoothSection>

        {/* Inline Feedback */}
        <AnimatePresence initial={false}>
        {feedback && (
          <motion.div
            key="mod-feedback-banner"
            variants={frostInlineReveal}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 border ${
              feedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              aria-label="Dismiss message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
        </AnimatePresence>

        {/* 3-Tab Switcher */}
        <LayoutGroup id="mod-panel-tabs">
        <div className="flex items-center gap-1 p-1 rounded-full bg-black/[0.045] dark:bg-white/[0.06] w-full sm:w-fit">
          {tabItems.map(({ id, label, count, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-zinc-950 dark:text-white font-semibold'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mod-panel-tab-pill"
                    transition={snappySpring}
                    className="pointer-events-none absolute inset-0 rounded-full bg-white dark:bg-zinc-900 shadow-sm"
                  />
                )}
                <Icon className="relative z-10 w-4 h-4 shrink-0" />
                <span className="relative z-10">{label}</span>
                {count !== undefined && count > 0 && (
                  <span className="relative z-10 text-[11px] font-medium tabular-nums text-zinc-400 dark:text-zinc-500">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        </LayoutGroup>

        {/* ==================== TAB 1: PEOPLE ==================== */}
        <AnimatePresence mode="wait" initial={false}>
        {tab === 'people' && (
          <motion.div
            key="mod-tab-people"
            variants={frostSectionSwap}
            initial="initial"
            animate="animate"
            exit="exit"
            className="space-y-6"
          >
            {/* Search & Collapsible Offline Ban */}
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search online users, rank, or activity..."
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[var(--brand-blue)]"
                  />
                </div>
                {canBan && (
                  <button
                    type="button"
                    onClick={() => setShowOfflineBan((v) => !v)}
                    className="h-10 px-3.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Ban className="w-3.5 h-3.5 text-rose-500" />
                    <span>Ban offline user</span>
                    {showOfflineBan ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              <AnimatePresence initial={false}>
              {showOfflineBan && canBan && (
                <motion.form
                  key="offline-ban-form"
                  variants={frostInlineReveal}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  onSubmit={handleOfflineBan}
                  className="p-3.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.04] flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={offlineUsername}
                    onChange={(e) => setOfflineUsername(e.target.value)}
                    placeholder="@username"
                    className="h-9 px-3 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-rose-500 sm:w-44"
                  />
                  <input
                    type="text"
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Reason (optional)"
                    className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
                  />
                  <select
                    value={banDuration === null ? 'perm' : String(banDuration)}
                    onChange={(e) => setBanDuration(e.target.value === 'perm' ? null : Number(e.target.value))}
                    className="h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    {BAN_DURATIONS.map((opt) => (
                      <option key={opt.label} value={opt.value === null ? 'perm' : String(opt.value)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={!offlineUsername.trim() || busy}
                    className="h-9 px-4 rounded-lg bg-rose-500 hover:bg-rose-600 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    Ban User
                  </button>
                </motion.form>
              )}
              </AnimatePresence>
            </div>

            {/* Online Roster + Selected Action Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] divide-y divide-slate-200/80 dark:divide-white/[0.07] overflow-hidden">
                <div className="px-4 py-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-white/[0.02]">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Online right now</span>
                  <span className="tabular-nums">{filteredUsers.length} showing</span>
                </div>
                {filteredUsers.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No matching online users.
                  </div>
                ) : (
                  filteredUsers.map((u) => {
                    const rank = resolveRankFromState(u.username, modState, u.id);
                    const uKey = (u.id && modState.uidToKey?.[u.id]) || normalizeClientModKey(u.username);
                    const isSelfRow = u.id === currentUserId || (Boolean(callerKey) && uKey === callerKey);
                    const isSelected = selectedUser?.id === u.id;
                    const inVoice = u.current_channel === 'voice-general' || u.current_channel === 'video-general';
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSelectedUser(u)}
                        className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--brand-blue)]/[0.08] dark:bg-[var(--brand-blue)]/[0.14]'
                            : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        {u.avatar_url ? (
                          <img
                            src={u.avatar_url}
                            alt={u.username}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover shrink-0 border border-black/10 dark:border-white/10"
                          />
                        ) : (
                          <div
                            className="w-9 h-9 rounded-full text-white flex items-center justify-center text-xs font-semibold shrink-0"
                            style={{ backgroundColor: u.avatar_color || '#2563eb' }}
                          >
                            {(u.username || 'P').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {u.username}
                            </span>
                            <RankPill rank={rank} />
                            {(isSelfRow || inVoice) && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {isSelfRow ? 'You' : ''}
                                {isSelfRow && inVoice ? ' · ' : ''}
                                {inVoice ? 'In voice' : ''}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5">
                            {u.activity?.startsWith('Watching') ? (
                              <Film className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            ) : u.activity?.startsWith('Playing') ? (
                              <Gamepad2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            ) : u.activity?.startsWith('Listening') ? (
                              <Music className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            ) : null}
                            <span className="truncate">{u.activity || 'Browsing Frosted'}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Sticky Target Action Card */}
              <div className="lg:col-span-5 lg:sticky lg:top-4">
                {selectedUser ? (() => {
                  const targetUser = liveSelectedUser || selectedUser;
                  const targetRank = resolveRankFromState(targetUser.username, modState, targetUser.id);
                  const targetKey =
                    (targetUser.id && modState.uidToKey?.[targetUser.id]) ||
                    normalizeClientModKey(targetUser.username);
                  const isSelfTarget =
                    targetUser.id === currentUserId || (Boolean(callerKey) && targetKey === callerKey);
                  const canModerateTarget = canClientModerateTarget({
                    callerKey,
                    callerRank: userRank,
                    targetKey,
                    targetRank,
                    founderKey,
                    isSelf: isSelfTarget,
                  });

                  return (
                    <motion.div
                      key={targetUser.id}
                      variants={frostSectionSwap}
                      initial="initial"
                      animate="animate"
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                              {targetUser.username}
                            </h3>
                            <RankPill rank={targetRank} />
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {isSelfTarget ? 'Your session · ' : ''}
                            {liveSelectedUser ? (targetUser.activity || 'Browsing Frosted') : 'Currently offline'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedUser(null)}
                          className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.07] cursor-pointer shrink-0"
                          aria-label="Close user panel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {canAnnounce && (
                        <div className="space-y-2 pt-3 border-t border-slate-200/80 dark:border-white/[0.07]">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Direct message
                          </label>
                          <input
                            type="text"
                            value={directMsg}
                            onChange={(e) => setDirectMsg(e.target.value)}
                            placeholder={`Shows on ${targetUser.username}'s screen...`}
                            className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)]"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={!directMsg.trim() || busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    onSendAnnouncement({
                                      title: 'Direct Announcement',
                                      message: directMsg.trim(),
                                      style: 'info',
                                      silent: false,
                                      targetUserId: targetUser.id,
                                      targetUsername: targetUser.username,
                                    }),
                                  `Sent announcement to ${targetUser.username}.`
                                ).then((ok) => ok && setDirectMsg(''))
                              }
                              className="h-9 rounded-lg bg-[var(--brand-blue)] hover:opacity-95 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-opacity"
                            >
                              <Megaphone className="w-3.5 h-3.5" />
                              <span>Announce</span>
                            </button>
                            <button
                              type="button"
                              disabled={!directMsg.trim() || busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    onSendAnnouncement({
                                      title: 'Silent Notice',
                                      message: directMsg.trim(),
                                      style: 'chill',
                                      silent: true,
                                      targetUserId: targetUser.id,
                                      targetUsername: targetUser.username,
                                    }),
                                  `Sent silent notice to ${targetUser.username}.`
                                ).then((ok) => ok && setDirectMsg(''))
                              }
                              className="h-9 rounded-lg bg-slate-900 dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-opacity"
                            >
                              <BellOff className="w-3.5 h-3.5" />
                              <span>Silent Notify</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {canModerateTarget ? (
                        <div className="space-y-3 pt-3 border-t border-slate-200/80 dark:border-white/[0.07]">
                          <input
                            type="text"
                            value={actionReason}
                            onChange={(e) => setActionReason(e.target.value)}
                            placeholder="Reason (optional)"
                            className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)]"
                          />

                          <div className="space-y-2">
                            {canKick && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void run(
                                    () =>
                                      onKickUser(
                                        targetUser.id,
                                        targetUser.username,
                                        actionReason.trim() || 'Kicked by moderator.'
                                      ),
                                    `Kicked ${targetUser.username}.`
                                  )
                                }
                                className="w-full h-9 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                <span>Kick {targetUser.username}</span>
                              </button>
                            )}

                            {canMute && (
                              <div className="flex items-center gap-2">
                                <select
                                  value={muteDuration === null ? 'perm' : String(muteDuration)}
                                  onChange={(e) =>
                                    setMuteDuration(e.target.value === 'perm' ? null : Number(e.target.value))
                                  }
                                  className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                                  aria-label="Mute duration"
                                >
                                  {MUTE_DURATIONS.map((opt) => (
                                    <option key={opt.label} value={opt.value === null ? 'perm' : String(opt.value)}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void run(
                                      () =>
                                        onMuteUser(
                                          targetUser.id,
                                          targetUser.username,
                                          actionReason.trim() || 'Muted in chat.',
                                          muteDuration
                                        ),
                                      `Muted ${targetUser.username} in chat.`
                                    )
                                  }
                                  className="flex-1 h-9 px-3 rounded-lg bg-slate-200/80 dark:bg-white/[0.08] hover:bg-slate-300/80 dark:hover:bg-white/[0.14] disabled:opacity-40 text-slate-800 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                >
                                  <VolumeX className="w-3.5 h-3.5" />
                                  <span>Mute Chat</span>
                                </button>
                              </div>
                            )}

                            {canBan && (
                              <div className="flex items-center gap-2">
                                <select
                                  value={banDuration === null ? 'perm' : String(banDuration)}
                                  onChange={(e) =>
                                    setBanDuration(e.target.value === 'perm' ? null : Number(e.target.value))
                                  }
                                  className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                                  aria-label="Ban duration"
                                >
                                  {BAN_DURATIONS.map((opt) => (
                                    <option key={opt.label} value={opt.value === null ? 'perm' : String(opt.value)}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void run(
                                      () =>
                                        onBanUser(
                                          targetUser.id,
                                          targetUser.username,
                                          actionReason.trim() || 'Banned by moderator.',
                                          banDuration
                                        ),
                                      `Banned ${targetUser.username}.`
                                    )
                                  }
                                  className="flex-1 h-9 px-3 rounded-lg bg-rose-500 hover:bg-rose-600 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Ban</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {(canKick || canRedirect) && (
                            <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                              {canKick && (
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void run(
                                        () => onVoiceAction(targetUser.id, targetUser.username, 'force-mute'),
                                        `Muted ${targetUser.username}'s mic.`
                                      )
                                    }
                                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                  >
                                    <MicOff className="w-3.5 h-3.5" />
                                    <span>Mute Mic</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void run(
                                        () => onVoiceAction(targetUser.id, targetUser.username, 'disconnect-voice'),
                                        `Dropped ${targetUser.username} from voice.`
                                      )
                                    }
                                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                  >
                                    <PhoneOff className="w-3.5 h-3.5" />
                                    <span>Drop Voice</span>
                                  </button>
                                </div>
                              )}
                              {canRedirect && (
                                <div className="flex items-center gap-2">
                                  <select
                                    value={userRedirectTab}
                                    onChange={(e) => setUserRedirectTab(e.target.value as ModRedirectTab)}
                                    className="flex-1 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                                    aria-label="Send user to tab"
                                  >
                                    {REDIRECT_TABS.map((t) => (
                                      <option key={t.id} value={t.id}>
                                        Send to {t.label}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void run(
                                        () =>
                                          onRedirectUsers(
                                            userRedirectTab,
                                            actionReason.trim() || undefined,
                                            targetUser.id,
                                            targetUser.username
                                          ),
                                        `Sent ${targetUser.username} to ${REDIRECT_TABS.find((t) => t.id === userRedirectTab)?.label || userRedirectTab}.`
                                      )
                                    }
                                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                                  >
                                    <span>Go</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                          <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                          <span>
                            {isSelfTarget
                              ? 'This is your own session — self-kick, self-ban, and self-mute are disabled.'
                              : 'Protected rank — equal or higher rank cannot be moderated.'}
                          </span>
                        </div>
                      )}
                    </motion.div>
                  );
                })() : (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/15 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Select anyone in the list to message, mute, kick, ban, manage voice, or send them to a tab.
                  </div>
                )}
              </div>
            </div>

            {/* Active Bans & Mutes Strip */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between bg-slate-50/60 dark:bg-white/[0.02]">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                    Banned ({modState.bans.length})
                  </span>
                  {isAdmin && modState.bans.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void run(() => onAdminAction({ kind: 'unban-all' }), 'Lifted all active bans.')}
                      className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Unban all
                    </button>
                  )}
                </div>
                {modState.bans.length === 0 ? (
                  <div className="px-4 py-5 text-xs text-slate-400">No active bans.</div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                    {modState.bans.map((b) => (
                      <div key={b.key} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{b.username}</div>
                          <div className="text-[11px] text-slate-500 truncate">{b.reason}</div>
                        </div>
                        {canBan && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void run(() => onUnbanUser(b.key), `Unbanned ${b.username}.`)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                          >
                            Unban
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between bg-slate-50/60 dark:bg-white/[0.02]">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                    Muted ({modState.mutes.length})
                  </span>
                  {isAdmin && modState.mutes.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void run(() => onAdminAction({ kind: 'unmute-all' }), 'Lifted all active mutes.')}
                      className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Unmute all
                    </button>
                  )}
                </div>
                {modState.mutes.length === 0 ? (
                  <div className="px-4 py-5 text-xs text-slate-400">No active mutes.</div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                    {modState.mutes.map((m) => (
                      <div key={m.key} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{m.username}</div>
                          <div className="text-[11px] text-slate-500 truncate">{m.reason}</div>
                        </div>
                        {canMute && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void run(() => onUnmuteUser(m.key), `Unmuted ${m.username}.`)}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                          >
                            Unmute
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* ==================== TAB 2: BROADCAST ==================== */}
        {tab === 'broadcast' && (
          <motion.div
            key="mod-tab-broadcast"
            variants={frostSectionSwap}
            initial="initial"
            animate="animate"
            exit="exit"
            className="space-y-5"
          >
            {modState.activeAnnouncement && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                    Pinned · {modState.activeAnnouncement.title}
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-100 truncate">
                    {modState.activeAnnouncement.message}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(onClearPinnedAnnouncement, 'Cleared pinned banner.')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Announcement / Silent Notify */}
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Announcement</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Shows right on screen, even over fullscreen movies and music.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">To</label>
                    <select
                      value={annTarget}
                      onChange={(e) => setAnnTarget(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                    >
                      <option value="all">Everyone ({onlineUsers.length} online)</option>
                      {onlineUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.username}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Title</label>
                    <input
                      type="text"
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder={annSilent ? 'Silent Notice' : 'Announcement'}
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Message</label>
                  <textarea
                    rows={3}
                    value={annMessage}
                    onChange={(e) => setAnnMessage(e.target.value)}
                    placeholder="Write your message..."
                    className="w-full p-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)] resize-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(['info', 'warning', 'urgent', 'chill'] as ModAnnouncementStyle[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setAnnStyle(st)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer transition-colors ${
                        annStyle === st
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                  {!annPinned && (
                    <select
                      value={String(annDurationSec)}
                      onChange={(e) => setAnnDurationSec(Number(e.target.value))}
                      className="ml-auto h-7 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
                      aria-label="Auto-hide duration"
                    >
                      <option value="8">Hide after 8s</option>
                      <option value="14">Hide after 14s</option>
                      <option value="25">Hide after 25s</option>
                      <option value="45">Hide after 45s</option>
                    </select>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={annSilent} onChange={(e) => setAnnSilent(e.target.checked)} className="rounded" />
                    <span>Silent</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={annPinned} onChange={(e) => setAnnPinned(e.target.checked)} className="rounded" />
                    <span>Pin until dismissed</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={annAnonymous} onChange={(e) => setAnnAnonymous(e.target.checked)} className="rounded" />
                    <span>Send as Staff</span>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={!annMessage.trim() || busy || !canAnnounce}
                  onClick={() => {
                    const targetObj = annTarget === 'all' ? null : onlineUsers.find((u) => u.id === annTarget);
                    void run(
                      () =>
                        onSendAnnouncement({
                          title: annTitle.trim() || (annSilent ? 'Silent Notice' : 'Announcement'),
                          message: annMessage.trim(),
                          style: annStyle,
                          silent: annSilent,
                          anonymous: annAnonymous,
                          pinned: annPinned,
                          durationSeconds: annDurationSec,
                          targetUserId: targetObj?.id,
                          targetUsername: targetObj?.username,
                        }),
                      annSilent ? 'Silent notification sent.' : 'Announcement sent.'
                    ).then((ok) => ok && setAnnMessage(''));
                  }}
                  className="w-full h-10 rounded-lg bg-[var(--brand-blue)] hover:opacity-95 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity"
                >
                  {annSilent ? <BellOff className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                  <span>{annSilent ? 'Send Silent Notice' : 'Send Announcement'}</span>
                </button>
              </div>

              {/* Live Vote */}
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Live Vote</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Auto-shows final results when everyone votes or the timer ends.
                  </p>
                </div>

                {modState.activeVote && renderVoteCard(modState.activeVote, true)}

                <div className="space-y-3">
                  <input
                    type="text"
                    value={voteQuestion}
                    onChange={(e) => setVoteQuestion(e.target.value)}
                    placeholder="Ask a question..."
                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)]"
                  />

                  <div className="space-y-2">
                    {voteOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) =>
                            setVoteOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                          }
                          placeholder={`Option ${idx + 1}`}
                          className="flex-1 h-9 px-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[var(--brand-blue)]"
                        />
                        {voteOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setVoteOptions((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            aria-label={`Remove option ${idx + 1}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    {voteOptions.length < 6 && (
                      <button
                        type="button"
                        onClick={() => setVoteOptions((prev) => [...prev, ''])}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-blue)] hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add option</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <select
                      value={String(voteDurationSec)}
                      onChange={(e) => setVoteDurationSec(Number(e.target.value))}
                      className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
                      aria-label="Vote timer"
                    >
                      <option value="0">Ends when all vote</option>
                      <option value="30">Ends in 30s</option>
                      <option value="60">Ends in 60s</option>
                      <option value="120">Ends in 2m</option>
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={voteSilent} onChange={(e) => setVoteSilent(e.target.checked)} className="rounded" />
                      <span>Silent popup</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={
                      busy ||
                      !canVote ||
                      !voteQuestion.trim() ||
                      voteOptions.filter((o) => o.trim()).length < 2
                    }
                    onClick={() =>
                      void run(
                        () =>
                          onStartVote({
                            question: voteQuestion.trim(),
                            options: voteOptions.map((o) => o.trim()).filter(Boolean),
                            durationSeconds: voteDurationSec || undefined,
                            silent: voteSilent,
                          }),
                        'Live vote started.'
                      ).then((ok) => {
                        if (ok) {
                          setVoteQuestion('');
                          setVoteOptions(['', '']);
                        }
                      })
                    }
                    className="w-full h-10 rounded-lg bg-slate-900 dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity"
                  >
                    <Vote className="w-4 h-4" />
                    <span>Launch Live Vote</span>
                  </button>
                </div>

                {modState.lastVoteResult && renderVoteCard(modState.lastVoteResult, false)}
              </div>
            </div>
          </motion.div>
        )}

        {/* ==================== TAB 3: CONTROLS ==================== */}
        {tab === 'controls' && (
          <motion.div
            key="mod-tab-controls"
            variants={frostSectionSwap}
            initial="initial"
            animate="animate"
            exit="exit"
            className="space-y-5"
          >
            {/* Chat & Move Everyone */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Community Chat</h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || !canChat}
                    onClick={() =>
                      void run(
                        () => onUpdateChatControls({ chatLocked: !modState.chatLocked }),
                        modState.chatLocked ? 'Chat unlocked.' : 'Chat locked.'
                      )
                    }
                    className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors ${
                      modState.chatLocked
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.07] text-slate-800 dark:text-white hover:bg-slate-200/80 dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    {modState.chatLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>{modState.chatLocked ? 'Unlock Chat' : 'Lock Chat'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || !canChat}
                    onClick={() => void run(() => onUpdateChatControls({ clearChat: true }), 'Chat cleared.')}
                    className="h-9 px-3.5 rounded-lg bg-rose-500/12 hover:bg-rose-500/20 disabled:opacity-40 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Chat</span>
                  </button>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Slowmode:</span>
                  <div className="flex items-center gap-1">
                    {[0, 3, 10, 30].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={busy || !canChat}
                        onClick={() =>
                          void run(
                            () => onUpdateChatControls({ slowmodeSeconds: sec }),
                            sec > 0 ? `Slowmode set to ${sec}s.` : 'Slowmode off.'
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 tabular-nums transition-colors ${
                          modState.slowmodeSeconds === sec
                            ? 'bg-[var(--brand-blue)] text-white'
                            : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.1]'
                        }`}
                      >
                        {sec === 0 ? 'Off' : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Move Everyone to a Tab</h2>
                <div className="flex gap-2">
                  <select
                    value={redirectAllTab}
                    onChange={(e) => setRedirectAllTab(e.target.value as ModRedirectTab)}
                    className="flex-1 h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                    aria-label="Destination tab"
                  >
                    {REDIRECT_TABS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                        {lockedTabs.includes(t.id) ? ' (Locked)' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || !canRedirect}
                    onClick={() =>
                      void run(
                        () => onRedirectUsers(redirectAllTab, redirectNote.trim() || undefined),
                        `Moved everyone to ${REDIRECT_TABS.find((t) => t.id === redirectAllTab)?.label || redirectAllTab}.`
                      ).then((ok) => ok && setRedirectNote(''))
                    }
                    className="h-9 px-4 rounded-lg bg-[var(--brand-blue)] hover:opacity-95 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-opacity"
                  >
                    <span>Move All</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={redirectNote}
                  onChange={(e) => setRedirectNote(e.target.value)}
                  placeholder="Optional note (e.g. Movie night starting!)"
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
                {lockedTabs.includes(redirectAllTab) && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-300">
                    This tab is locked for non-staff, so they will return to an open tab.
                  </p>
                )}
              </div>
            </div>

            {/* Tabs & Prerolls */}
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Tab Access {activeLockedCount > 0 ? `(${activeLockedCount} restricted)` : ''}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Lock tabs for everyone or hide extra tabs from Peasant rank.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={busy || !canEditFilters}
                    onClick={() =>
                      void run(
                        () => onUpdateTabFilters({ lockedTabs: [], peasantBlockedTabs: [], tabFilterNote: '' }),
                        'Opened all tabs.'
                      ).then((ok) => ok && setFilterNoteDraft(''))
                    }
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                  >
                    All Open
                  </button>
                  <button
                    type="button"
                    disabled={busy || !canEditFilters}
                    onClick={() =>
                      void run(
                        () =>
                          onUpdateTabFilters({
                            lockedTabs: ['games', 'movies', 'music'],
                            tabFilterNote: 'Focus mode enabled by staff.',
                          }),
                        'Focus mode enabled.'
                      ).then((ok) => ok && setFilterNoteDraft('Focus mode enabled by staff.'))
                    }
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                  >
                    Focus Mode
                  </button>
                  <button
                    type="button"
                    disabled={busy || !canEditFilters}
                    onClick={() =>
                      void run(
                        () =>
                          onUpdateTabFilters({
                            lockedTabs: ['games', 'music', 'assistant'],
                            tabFilterNote: 'Movie night mode — Movies & Community open.',
                          }),
                        'Movies Only enabled.'
                      ).then((ok) => ok && setFilterNoteDraft('Movie night mode — Movies & Community open.'))
                    }
                    className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-40 text-sky-700 dark:text-sky-300 text-xs font-semibold cursor-pointer"
                  >
                    Movies Only
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                <div className="px-4 py-2 grid grid-cols-12 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-white/[0.02]">
                  <span className="col-span-4">Tab</span>
                  <span className="col-span-4 text-center">Everyone</span>
                  <span className="col-span-4 text-center">Peasant Rank</span>
                </div>
                {REDIRECT_TABS.map((t) => {
                  const isLocked = lockedTabs.includes(t.id);
                  const isPeasantBlocked = peasantBlockedTabs.includes(t.id);
                  return (
                    <div key={t.id} className="px-4 py-2.5 grid grid-cols-12 items-center gap-2">
                      <span className="col-span-4 text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {t.label}
                      </span>
                      <div className="col-span-4 flex justify-center">
                        <button
                          type="button"
                          disabled={busy || !canEditFilters}
                          onClick={() => {
                            const next = isLocked ? lockedTabs.filter((x) => x !== t.id) : [...lockedTabs, t.id];
                            void run(
                              () => onUpdateTabFilters({ lockedTabs: next }),
                              isLocked ? `Unlocked ${t.label}.` : `Locked ${t.label}.`
                            );
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-colors ${
                            isLocked
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-slate-100 dark:bg-white/[0.06] text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          <span>{isLocked ? 'Locked' : 'Open'}</span>
                        </button>
                      </div>
                      <div className="col-span-4 flex justify-center">
                        <button
                          type="button"
                          disabled={busy || !canEditFilters}
                          onClick={() => {
                            const next = isPeasantBlocked
                              ? peasantBlockedTabs.filter((x) => x !== t.id)
                              : [...peasantBlockedTabs, t.id];
                            void run(
                              () => onUpdateTabFilters({ peasantBlockedTabs: next }),
                              isPeasantBlocked ? `Allowed ${t.label} for Peasants.` : `Hidden ${t.label} for Peasants.`
                            );
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-colors ${
                            isPeasantBlocked
                              ? 'bg-stone-500/20 text-stone-700 dark:text-stone-200'
                              : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {isPeasantBlocked && <Lock className="w-3 h-3" />}
                          <span>{isPeasantBlocked ? 'Hidden' : 'Allowed'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/[0.07] flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={filterNoteDraft}
                  onChange={(e) => setFilterNoteDraft(e.target.value)}
                  placeholder="Optional message shown on locked tabs..."
                  className="flex-1 h-9 px-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busy || !canEditFilters}
                  onClick={() =>
                    void run(() => onUpdateTabFilters({ tabFilterNote: filterNoteDraft }), 'Saved locked-tab message.')
                  }
                  className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-white disabled:opacity-40 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Save Note
                </button>
              </div>

              {/* Studio Prerolls Row */}
              <div className="px-4 py-3.5 border-t border-slate-200/80 dark:border-white/[0.07] space-y-3 bg-slate-50/40 dark:bg-white/[0.015]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Clapperboard className="w-4 h-4 text-[var(--brand-blue)] shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      Studio Prerolls
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      ({ALL_PREROLLS.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPrerollPreview((v) => !v)}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>{showPrerollPreview ? 'Hide previews' : `Preview intros (${ALL_PREROLLS.length})`}</span>
                      {showPrerollPreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      disabled={busy || !canEditFilters}
                      onClick={() =>
                        void run(
                          () => onUpdateTabFilters({ prerollsEnabled: !prerollsEnabled }),
                          !prerollsEnabled ? 'Studio prerolls turned ON.' : 'Studio prerolls turned OFF.'
                        )
                      }
                      className={`h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 transition-colors ${
                        prerollsEnabled
                          ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {prerollsEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                {showPrerollPreview && (
                  <motion.div
                    key="preroll-preview-panel"
                    variants={frostInlineReveal}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1"
                  >
                    <div className="lg:col-span-7 bg-black rounded-lg overflow-hidden aspect-video relative">
                      {previewPreroll && (
                        <video
                          key={previewPreroll.id}
                          src={previewPreroll.videoSrc}
                          preload="auto"
                          controls
                          playsInline
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                    <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5 max-h-60 lg:max-h-64 overflow-y-auto">
                      {ALL_PREROLLS.map((p) => {
                        const active = previewPreroll?.id === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPreviewPreroll(p)}
                            className={`px-3 py-2 rounded-lg border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--brand-blue)]/10 border-[var(--brand-blue)]/40 text-slate-900 dark:text-white'
                                : 'bg-white dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="text-xs font-medium truncate flex-1">{p.name}</span>
                            <Play className="w-3 h-3 opacity-60 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
                </AnimatePresence>
              </div>
            </div>

            {/* Admin-Only Tools */}
            {isAdmin && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">Moderators & Permissions</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Use Manage Ranks to assign Admin, Mod, Member, or Peasant.
                      </p>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = newModName.trim().replace(/^@/, '');
                        if (!clean) return;
                        void run(() => onManageModerator(clean, 'add'), `Added @${clean} as Moderator.`).then(
                          (ok) => ok && setNewModName('')
                        );
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={newModName}
                        onChange={(e) => setNewModName(e.target.value)}
                        placeholder="Add @username"
                        className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none w-36"
                      />
                      <button
                        type="submit"
                        disabled={!newModName.trim() || busy}
                        className="h-8 px-3 rounded-lg bg-[var(--brand-blue)] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </form>
                  </div>

                  {nonAdminModerators.length === 0 ? (
                    <p className="text-xs text-slate-400 py-1">No moderators yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                      {nonAdminModerators.map((modKey) => {
                        const privs = modState.moderatorPrivileges?.[modKey] || {
                          canAnnounce: true,
                          canVote: true,
                          canKick: true,
                          canBan: true,
                          canMute: true,
                          canRedirect: true,
                          canChatControls: true,
                          canTabFilters: true,
                        };
                        return (
                          <div key={modKey} className="py-3 first:pt-1 last:pb-0 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900 dark:text-white">@{modKey}</span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void run(() => onManageModerator(modKey, 'remove'), `Removed @${modKey} as Moderator.`)
                                }
                                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {PRIVILEGE_META.map(({ key, label }) => {
                                const on = Boolean(privs[key]);
                                return (
                                  <button
                                    key={key}
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void run(
                                        () => onUpdatePrivileges(modKey, { [key]: !on }),
                                        `${!on ? 'Enabled' : 'Disabled'} ${label} for @${modKey}.`
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                                      on
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-slate-100 dark:bg-white/[0.05] text-slate-400 line-through'
                                    }`}
                                  >
                                    {on ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                                    <span>{label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <PauseCircle className="w-4 h-4 text-amber-500" />
                      <span>Site Access</span>
                    </h2>
                    {modState.maintenance?.active && (
                      <span className="text-xs font-semibold text-amber-600 dark:text-amber-300">Paused</span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={maintTitle}
                    onChange={(e) => setMaintTitle(e.target.value)}
                    placeholder="Pause title"
                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={maintMessage}
                    onChange={(e) => setMaintMessage(e.target.value)}
                    placeholder="Message for non-staff..."
                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () =>
                          onAdminAction({
                            kind: 'maintenance',
                            active: !modState.maintenance?.active,
                            title: maintTitle,
                            message: maintMessage,
                          }),
                        modState.maintenance?.active ? 'Resumed site access.' : 'Paused site for non-staff.'
                      )
                    }
                    className={`w-full h-9 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      modState.maintenance?.active
                        ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                        : 'bg-amber-500 hover:bg-amber-600 text-white'
                    }`}
                  >
                    {modState.maintenance?.active ? 'Resume Site' : 'Pause Site for Non-Staff'}
                  </button>
                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.07] grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => onAdminAction({ kind: 'force-reload', note: 'Admin refreshed Frosted.' }),
                          'Refreshed all connected users.'
                        )
                      }
                      className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.07] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Reload All</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(() => onAdminAction({ kind: 'clear-audit' }), 'Cleared activity log.')
                      }
                      className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.07] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear Log</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Collapsible Activity Log */}
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowLog((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <History className="w-4 h-4 text-slate-400" />
                  <span>Activity Log</span>
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                    ({(modState.auditLog || []).length})
                  </span>
                </div>
                {showLog ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              <AnimatePresence initial={false}>
              {showLog && (
                <motion.div
                  key="activity-log-drawer"
                  variants={frostInlineReveal}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="border-t border-slate-200/80 dark:border-white/[0.07]"
                >
                  <div className="p-3 flex flex-col sm:flex-row gap-2 bg-slate-50/50 dark:bg-white/[0.015]">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="Search log..."
                        className="w-full h-8 pl-8 pr-3 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                      {(['ALL', 'BANS', 'KICKS', 'MUTES', 'TABS', 'VOTES', 'RANKS'] as LogCategory[]).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setLogCategory(cat)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                            logCategory === cat
                              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                              : 'bg-slate-200/70 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {cat.charAt(0) + cat.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-80 overflow-y-auto">
                    {filteredAuditLog.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">No matching activity.</div>
                    ) : (
                      filteredAuditLog.map((entry) => (
                        <div key={entry.id} className="px-4 py-2.5 flex items-start justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap text-slate-600 dark:text-slate-300">
                              <span className="font-mono text-[10.5px] font-semibold text-slate-800 dark:text-slate-100">
                                {entry.action}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-slate-900 dark:text-white">@{entry.actor}</span>
                              <span className="text-slate-400">to</span>
                              <span className="font-medium text-slate-800 dark:text-slate-200">{entry.target}</span>
                            </div>
                            {entry.detail && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{entry.detail}</p>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                            {formatAgo(entry.createdAt)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </div>
  );
});
