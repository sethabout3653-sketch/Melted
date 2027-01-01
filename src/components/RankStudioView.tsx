import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Check,
  Crown,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { DbUser } from '../server/wsDatabase';
import {
  ADMIN_USERNAME,
  normalizeClientModKey,
  type ModClientActionResult,
  type PublicModState,
  type UserRank,
} from '../services/moderationClient';
import { frostInlineReveal, frostSectionSwap, snappySpring } from '../utils/animations';
import { EncryptedText, GlowingEffect } from './aceternity';
import { SmoothSection, RippleButton } from './animate-ui';

interface RankStudioViewProps {
  isHeadAdmin: boolean;
  isAdmin: boolean;
  currentUserId?: string;
  currentUsername: string;
  modState: PublicModState;
  onlineUsers: DbUser[];
  onRefresh: () => Promise<ModClientActionResult>;
  onSetUserRank: (
    username: string,
    rank: UserRank,
    targetUserId?: string
  ) => Promise<ModClientActionResult>;
}

interface RosterEntry {
  key: string;
  displayName: string;
  rank: UserRank;
  online: boolean;
  userId?: string;
  activity?: string;
  avatarColor?: string;
  avatarUrl?: string;
}

const RANK_META: Array<{
  rank: UserRank;
  label: string;
  shortLabel: string;
  description: string;
  headAdminOnly?: boolean;
  badgeClass: string;
  cardAccent: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    rank: 'head_admin',
    label: 'Head Admin',
    shortLabel: 'Head Admin',
    description: 'Highest authority. Full control over all tools, Admins, Moderators, and the entire rank ladder.',
    headAdminOnly: true,
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30',
    cardAccent: 'border-amber-500/50 bg-amber-500/[0.07]',
    icon: Crown,
  },
  {
    rank: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    description: 'Site-wide controls, Moderator privileges, and ability to assign Moderator, Member, or Peasant.',
    headAdminOnly: true,
    badgeClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25',
    cardAccent: 'border-indigo-500/50 bg-indigo-500/[0.07]',
    icon: ShieldCheck,
  },
  {
    rank: 'moderator',
    label: 'Moderator',
    shortLabel: 'Mod',
    description: 'Access to Mod Panel for announcements, live votes, kicks, bans, mutes, and chat controls.',
    badgeClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-500/25',
    cardAccent: 'border-sky-500/50 bg-sky-500/[0.07]',
    icon: Shield,
  },
  {
    rank: 'member',
    label: 'Member',
    shortLabel: 'Member',
    description: 'Standard Frosted community member with normal access across games, media, chat, and voting.',
    badgeClass: 'bg-slate-500/12 text-slate-600 dark:text-slate-300 border border-slate-400/20',
    cardAccent: 'border-slate-400/50 bg-slate-500/[0.06]',
    icon: UserCheck,
  },
  {
    rank: 'peasant',
    label: 'Peasant',
    shortLabel: 'Peasant',
    description: 'Lowest rank on Frosted. Marked clearly across rosters and sidebar account card.',
    badgeClass: 'bg-stone-500/18 text-stone-700 dark:text-stone-300 border border-stone-500/30',
    cardAccent: 'border-stone-500/50 bg-stone-500/[0.09]',
    icon: Award,
  },
];

export function resolveRankFromState(
  username: string,
  state: PublicModState,
  userId?: string
): UserRank {
  const mappedKey = userId ? state.uidToKey?.[userId] : undefined;
  const key = mappedKey || normalizeClientModKey(username);
  if (!key) return 'member';
  if (key === (state.founderHeadAdmin || ADMIN_USERNAME) || (state.headAdmins || []).includes(key)) {
    return 'head_admin';
  }
  if ((state.admins || []).includes(key)) return 'admin';
  if ((state.moderators || []).includes(key)) return 'moderator';
  if ((state.peasants || []).includes(key)) return 'peasant';
  return 'member';
}

export function RankPill({ rank }: { rank: UserRank }) {
  const meta = RANK_META.find((r) => r.rank === rank) || RANK_META[3];
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${meta.badgeClass}`}>
      <Icon className="w-3 h-3" />
      {meta.shortLabel}
    </span>
  );
}

export const RankStudioView: React.FC<RankStudioViewProps> = React.memo(({
  isHeadAdmin,
  isAdmin,
  currentUserId,
  currentUsername,
  modState,
  onlineUsers,
  onRefresh,
  onSetUserRank,
}) => {
  const [filterRank, setFilterRank] = useState<'all' | UserRank>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTarget, setSelectedTarget] = useState<{
    key: string;
    displayName: string;
    userId?: string;
    avatarUrl?: string;
    avatarColor?: string;
    online?: boolean;
    activity?: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const callerKey =
    (currentUserId ? modState.uidToKey?.[currentUserId] : undefined) || normalizeClientModKey(currentUsername);
  const founderKey = modState.founderHeadAdmin || ADMIN_USERNAME;

  const flash = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  // Unified, deduplicated directory combining live online users + persisted rank rosters
  const directory = useMemo<RosterEntry[]>(() => {
    const map = new Map<string, RosterEntry>();

    // First insert online users (resolving account key via uidToKey if displayName differs)
    for (const u of onlineUsers) {
      const key = (u.id && modState.uidToKey?.[u.id]) || normalizeClientModKey(u.username);
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, {
          key,
          displayName: u.username,
          rank: resolveRankFromState(u.username, modState, u.id),
          online: true,
          userId: u.id,
          activity: u.activity,
          avatarColor: u.avatar_color,
          avatarUrl: u.avatar_url,
        });
      }
    }

    // Merge saved rank sets (offline users included!)
    const addStored = (keys: string[] | undefined, forcedRank: UserRank) => {
      if (!Array.isArray(keys)) return;
      for (const raw of keys) {
        const key = normalizeClientModKey(raw);
        if (!key) continue;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            key,
            displayName: key,
            rank: forcedRank,
            online: false,
          });
        }
      }
    };

    addStored([founderKey, ...(modState.headAdmins || [])], 'head_admin');
    addStored(modState.admins, 'admin');
    addStored(modState.moderators, 'moderator');
    addStored(modState.peasants, 'peasant');
    addStored(modState.members, 'member');

    const order: Record<UserRank, number> = {
      head_admin: 0,
      admin: 1,
      moderator: 2,
      member: 3,
      peasant: 4,
    };

    return Array.from(map.values()).sort((a, b) => {
      if (order[a.rank] !== order[b.rank]) return order[a.rank] - order[b.rank];
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [onlineUsers, modState, founderKey]);

  const countsByRank = useMemo(() => {
    const counts: Record<UserRank, number> = {
      head_admin: 0,
      admin: 0,
      moderator: 0,
      member: 0,
      peasant: 0,
    };
    for (const entry of directory) {
      counts[entry.rank] += 1;
    }
    return counts;
  }, [directory]);

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@/, '');
    return directory.filter((entry) => {
      if (filterRank !== 'all' && entry.rank !== filterRank) return false;
      if (!q) return true;
      return (
        entry.key.includes(q) ||
        entry.displayName.toLowerCase().includes(q) ||
        entry.rank.replace('_', ' ').includes(q)
      );
    });
  }, [directory, filterRank, searchQuery]);

  const cleanTypedTarget = normalizeClientModKey(searchQuery.replace(/^@/, ''));
  const hasExactMatchInList = Boolean(
    cleanTypedTarget && directory.some((d) => d.key === cleanTypedTarget)
  );

  const selectedEntry = useMemo(() => {
    if (!selectedTarget) return null;
    const live = directory.find((d) => d.key === selectedTarget.key);
    if (live) return live;
    return {
      key: selectedTarget.key,
      displayName: selectedTarget.displayName,
      rank: resolveRankFromState(selectedTarget.key, modState),
      online: Boolean(selectedTarget.online),
      userId: selectedTarget.userId,
      activity: selectedTarget.activity,
      avatarColor: selectedTarget.avatarColor,
      avatarUrl: selectedTarget.avatarUrl,
    } as RosterEntry;
  }, [selectedTarget, directory, modState]);

  const handleAssignRank = async (target: RosterEntry, nextRank: UserRank) => {
    setBusy(true);
    try {
      const res = await onSetUserRank(target.key || target.displayName, nextRank, target.userId);
      if (res.ok) {
        const label = RANK_META.find((r) => r.rank === nextRank)?.label || nextRank;
        flash(true, `Assigned @${target.key} to ${label}.`);
      } else {
        flash(false, res.error || 'Could not update rank.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setBusy(true);
    try {
      const res = await onRefresh();
      flash(res.ok, res.ok ? 'Synced rank directory.' : res.error || 'Sync failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full w-full overflow-y-auto">
      <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-20 space-y-8">
        {/* Header */}
        <SmoothSection>
        <div className="relative rounded-2xl border border-[var(--border)] bg-[var(--card)]/70 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 overflow-hidden">
          <GlowingEffect spread={46} proximity={70} borderWidth={1.25} />
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <UserCog className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                  <EncryptedText text="Ranks & Roles" revealDelayMs={36} />
                </h1>
                <RankPill rank={isHeadAdmin ? 'head_admin' : isAdmin ? 'admin' : 'member'} />
              </div>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Manage Head Admin, Admin, Moderator, Member, and Peasant roles.
              </p>
            </div>
          </div>

          <RippleButton
            type="button"
            disabled={busy}
            onClick={() => void handleSync()}
            rippleColor="rgba(14, 165, 233, 0.28)"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black/[0.045] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </RippleButton>
        </div>
        </SmoothSection>

        {/* Feedback */}
        <AnimatePresence initial={false}>
        {feedback && (
          <motion.div
            key="rank-feedback-banner"
            variants={frostInlineReveal}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border ${
              feedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="opacity-60 hover:opacity-100 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
        </AnimatePresence>

        {/* 5-Tier Ladder & Filter Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.96 }}
            transition={snappySpring}
            onClick={() => setFilterRank('all')}
            className={`text-left p-3 rounded-2xl border transition-colors cursor-pointer ${
              filterRank === 'all'
                ? 'border-[var(--brand-blue)] bg-[var(--brand-blue)]/[0.08]'
                : 'border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] hover:bg-slate-50 dark:hover:bg-white/[0.05]'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold">Everyone</span>
              <Users className="w-3.5 h-3.5" />
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {directory.length}
            </div>
          </motion.button>

          {RANK_META.map((tier) => {
            const Icon = tier.icon;
            const active = filterRank === tier.rank;
            return (
              <motion.button
                key={tier.rank}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.96 }}
                transition={snappySpring}
                onClick={() => setFilterRank(active ? 'all' : tier.rank)}
                className={`text-left p-3 rounded-2xl border transition-colors cursor-pointer ${
                  active
                    ? tier.cardAccent
                    : 'border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] hover:bg-slate-50 dark:hover:bg-white/[0.05]'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold truncate">{tier.label}</span>
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {countsByRank[tier.rank]}
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Main Split Studio */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Search & People Roster */}
          <div className="lg:col-span-7 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by username or type any @username to assign rank..."
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-white dark:bg-white/[0.04] border border-slate-200/90 dark:border-white/[0.09] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[var(--brand-blue)]"
              />
            </div>

            {/* Direct @username lookup card when typing an offline or unlisted user */}
            <AnimatePresence initial={false}>
            {cleanTypedTarget.length >= 2 && !hasExactMatchInList && (
              <motion.button
                key="direct-lookup-card"
                variants={frostInlineReveal}
                initial="hidden"
                animate="visible"
                exit="exit"
                type="button"
                onClick={() =>
                  setSelectedTarget({
                    key: cleanTypedTarget,
                    displayName: searchQuery.trim().replace(/^@/, ''),
                    online: false,
                  })
                }
                className="w-full text-left p-3.5 rounded-2xl border border-dashed border-[var(--brand-blue)]/60 bg-[var(--brand-blue)]/[0.05] hover:bg-[var(--brand-blue)]/[0.1] transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Select @{cleanTypedTarget}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Not online right now — assign a saved rank directly
                  </div>
                </div>
                <RankPill rank={resolveRankFromState(cleanTypedTarget, modState)} />
              </motion.button>
            )}
            </AnimatePresence>

            <div className="space-y-2">
              {filteredDirectory.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No users match that filter. Type any @username above to assign their rank directly.
                </div>
              ) : (
                filteredDirectory.map((entry) => {
                  const isSelected = selectedEntry?.key === entry.key;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() =>
                        setSelectedTarget({
                          key: entry.key,
                          displayName: entry.displayName,
                          userId: entry.userId,
                          avatarUrl: entry.avatarUrl,
                          avatarColor: entry.avatarColor,
                          online: entry.online,
                          activity: entry.activity,
                        })
                      }
                      className={`press w-full text-left p-3.5 rounded-2xl border transition-colors cursor-pointer flex items-center gap-3 ${
                        isSelected
                          ? 'border-[var(--brand-blue)] bg-[var(--brand-blue)]/[0.07]'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {entry.avatarUrl ? (
                        <img
                          src={entry.avatarUrl}
                          alt={entry.displayName}
                          className="w-10 h-10 rounded-full object-cover shrink-0 border border-black/10 dark:border-white/10"
                        />
                      ) : (
                        <div
                          className="w-10 h-10 rounded-full text-white flex items-center justify-center text-sm font-semibold shrink-0"
                          style={{ backgroundColor: entry.avatarColor || '#334155' }}
                        >
                          {entry.displayName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {entry.displayName}
                          </span>
                          <span className="text-xs text-slate-400">@{entry.key}</span>
                          {(entry.userId === currentUserId || entry.key === callerKey) && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--brand-blue)]/15 text-[var(--brand-blue)] text-[10.5px] font-bold">
                              You
                            </span>
                          )}
                          {entry.key === founderKey && (
                            <span className="text-[10.5px] font-semibold text-amber-600 dark:text-amber-300">
                              Founder
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              entry.online ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          <span className="truncate">
                            {entry.online ? entry.activity || 'Online' : 'Offline · Saved rank'}
                          </span>
                        </div>
                      </div>
                      <RankPill rank={entry.rank} />
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Dedicated 5-Rank Assigner Card */}
          <div className="lg:col-span-5">
            <AnimatePresence mode="wait" initial={false}>
            {selectedEntry ? (
              <motion.div
                key={`assign-${selectedEntry.key}`}
                variants={frostSectionSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="rounded-2xl border border-slate-200/80 dark:border-white/[0.09] bg-white dark:bg-white/[0.03] p-5 space-y-4 sticky top-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {selectedEntry.avatarUrl ? (
                      <img
                        src={selectedEntry.avatarUrl}
                        alt={selectedEntry.displayName}
                        className="w-11 h-11 rounded-full object-cover shrink-0 border border-black/10 dark:border-white/10"
                      />
                    ) : (
                      <div
                        className="w-11 h-11 rounded-full text-white flex items-center justify-center text-sm font-semibold shrink-0"
                        style={{ backgroundColor: selectedEntry.avatarColor || '#2563eb' }}
                      >
                        {selectedEntry.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                        {selectedEntry.displayName}
                      </h2>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-slate-400">@{selectedEntry.key}</span>
                        <RankPill rank={selectedEntry.rank} />
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTarget(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.07] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {(() => {
                  const isFounderTarget = selectedEntry.key === founderKey;
                  const targetIsAdminTier =
                    selectedEntry.rank === 'head_admin' || selectedEntry.rank === 'admin';
                  const isSelfTarget =
                    (Boolean(currentUserId) && selectedEntry.userId === currentUserId) ||
                    selectedEntry.key === callerKey;
                  const blockedByHierarchy =
                    isFounderTarget ||
                    isSelfTarget ||
                    (targetIsAdminTier && !isHeadAdmin);

                  if (isFounderTarget) {
                    return (
                      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2.5">
                        <Crown className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>@{founderKey}</strong> is the Founder Head Admin and stays permanently at the top of the rank ladder.
                        </span>
                      </div>
                    );
                  }

                  if (blockedByHierarchy) {
                    return (
                      <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.08] text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                        <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {isSelfTarget
                            ? 'You cannot change or demote your own rank.'
                            : 'Only a Head Admin can change another Admin or Head Admin.'}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2 pt-1">
                      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Select rank for @{selectedEntry.key}
                      </div>
                      <div className="space-y-2">
                        {RANK_META.map((tier) => {
                          const Icon = tier.icon;
                          const isCurrent = selectedEntry.rank === tier.rank;
                          const locked = Boolean(tier.headAdminOnly && !isHeadAdmin);
                          return (
                            <button
                              key={tier.rank}
                              type="button"
                              disabled={busy || isCurrent || locked}
                              onClick={() => void handleAssignRank(selectedEntry, tier.rank)}
                              className={`w-full text-left p-3 rounded-xl border transition-colors flex items-start gap-3 ${
                                isCurrent
                                  ? `${tier.cardAccent} cursor-default`
                                  : locked
                                    ? 'border-slate-200/60 dark:border-white/[0.05] bg-slate-50/50 dark:bg-white/[0.01] opacity-50 cursor-not-allowed'
                                    : 'border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer active:scale-[0.99]'
                              }`}
                            >
                              <div className="mt-0.5 shrink-0">
                                <Icon className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                    {tier.label}
                                  </span>
                                  {isCurrent ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                                      <Check className="w-3.5 h-3.5" />
                                      Current
                                    </span>
                                  ) : locked ? (
                                    <span className="text-[10.5px] font-medium text-slate-400">
                                      Head Admin only
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-[var(--brand-blue)]">
                                      Assign
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                  {tier.description}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </motion.div>
            ) : (
              <motion.div
                key="assign-empty"
                variants={frostSectionSwap}
                initial="initial"
                animate="animate"
                exit="exit"
                className="rounded-2xl border border-dashed border-slate-200 dark:border-white/[0.1] p-8 text-center space-y-2"
              >
                <UserCog className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Pick anyone on the left or type any @username
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Assign Head Admin, Admin, Moderator, Member, or Peasant in one click — synced live everywhere.
                </p>
              </motion.div>
            )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
});
