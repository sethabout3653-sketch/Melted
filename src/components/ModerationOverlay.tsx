import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Ban,
  BellOff,
  Check,
  Clock,
  Crown,
  Megaphone,
  PauseCircle,
  ShieldAlert,
  Sparkles,
  Trophy,
  Vote,
  X,
} from 'lucide-react';
import type {
  LiveVoteRecord,
  MaintenanceBannerState,
  ModAnnouncementRecord,
  ModBanRecord,
  ModKickNotice,
} from '../services/moderationClient';
import { smoothEase } from '../utils/animations';

interface ModerationOverlayProps {
  isModerator: boolean;
  announcements: ModAnnouncementRecord[];
  silentNotifications: ModAnnouncementRecord[];
  activeVote: LiveVoteRecord | null;
  rawActiveVote: LiveVoteRecord | null;
  isVoteMinimized: boolean;
  voteResultOverlay: LiveVoteRecord | null;
  myVoteOptionId: string | null;
  maintenance: MaintenanceBannerState | null;
  activeBan: ModBanRecord | null;
  activeKick: ModKickNotice | null;
  onDismissAnnouncement: (id: string) => void;
  onDismissSilent: (id: string) => void;
  onCastVote: (voteId: string, optionId: string) => Promise<{ ok: boolean; error?: string }>;
  onDismissVotePopup: () => void;
  onReopenVotePopup: () => void;
  onDismissVoteResult: () => void;
  onDismissKick: () => void;
}

function getFullscreenHost(): Element {
  if (typeof document === 'undefined') return null as any;
  const fsEl =
    document.fullscreenElement ||
    (document as any).webkitFullscreenElement ||
    (document as any).mozFullScreenElement ||
    (document as any).msFullscreenElement;
  return fsEl || document.body;
}

function formatRemaining(expiresAt: number | null): string {
  if (!expiresAt) return 'Permanent';
  const diff = Math.max(0, expiresAt - Date.now());
  if (diff <= 0) return 'Expired';
  const totalSec = Math.ceil(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hrs}h remaining`;
  if (hrs > 0) return `${hrs}h ${mins}m remaining`;
  if (mins > 0) return `${mins}m ${secs}s remaining`;
  return `${secs}s remaining`;
}

const STYLE_THEMES = {
  info: {
    border: 'border-sky-500/35',
    bg: 'bg-[#0f1623]/95 text-white',
    badge: 'bg-sky-500/20 text-sky-300',
    icon: Megaphone,
  },
  warning: {
    border: 'border-amber-500/40',
    bg: 'bg-[#1a150c]/95 text-white',
    badge: 'bg-amber-500/20 text-amber-300',
    icon: AlertTriangle,
  },
  urgent: {
    border: 'border-rose-500/45',
    bg: 'bg-[#1f0d12]/95 text-white',
    badge: 'bg-rose-500/20 text-rose-300',
    icon: ShieldAlert,
  },
  chill: {
    border: 'border-emerald-500/35',
    bg: 'bg-[#0d1915]/95 text-white',
    badge: 'bg-emerald-500/20 text-emerald-300',
    icon: Sparkles,
  },
};

export const ModerationOverlay: React.FC<ModerationOverlayProps> = ({
  isModerator,
  announcements,
  silentNotifications,
  activeVote,
  rawActiveVote,
  isVoteMinimized,
  voteResultOverlay,
  myVoteOptionId,
  maintenance,
  activeBan,
  activeKick,
  onDismissAnnouncement,
  onDismissSilent,
  onCastVote,
  onDismissVotePopup,
  onReopenVotePopup,
  onDismissVoteResult,
  onDismissKick,
}) => {
  const [portalTarget, setPortalTarget] = useState<Element | null>(() =>
    typeof document !== 'undefined' ? getFullscreenHost() : null
  );
  const [votingOptionId, setVotingOptionId] = useState<string | null>(null);
  const [voteErr, setVoteErr] = useState<string | null>(null);
  const [, setTick] = useState(0);

  // Track Fullscreen API changes so announcements, silent notifies, votes & bans render RIGHT OVER fullscreen movies & games!
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncHost = () => {
      setPortalTarget(getFullscreenHost());
    };
    syncHost();
    document.addEventListener('fullscreenchange', syncHost);
    document.addEventListener('webkitfullscreenchange', syncHost);
    document.addEventListener('mozfullscreenchange', syncHost);
    return () => {
      document.removeEventListener('fullscreenchange', syncHost);
      document.removeEventListener('webkitfullscreenchange', syncHost);
      document.removeEventListener('mozfullscreenchange', syncHost);
    };
  }, []);

  // Countdown refresh for vote timer or temp ban
  useEffect(() => {
    if (!activeVote?.endsAt && !activeBan?.expiresAt) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeVote?.endsAt, activeBan?.expiresAt]);

  if (!portalTarget) return null;

  const handleVoteClick = async (voteId: string, optionId: string) => {
    if (votingOptionId || myVoteOptionId) return;
    setVotingOptionId(optionId);
    setVoteErr(null);
    const res = await onCastVote(voteId, optionId);
    if (!res.ok && res.error) {
      setVoteErr(res.error);
    }
    setVotingOptionId(null);
  };

  const voteSecondsLeft = activeVote?.endsAt ? Math.max(0, Math.ceil((activeVote.endsAt - Date.now()) / 1000)) : null;

  const overlayContent = (
    <>
      {/* 1. Top-Center Global & Targeted Announcements (visible over fullscreen movies, music & games!) */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[2147483640] w-[min(94vw,560px)] flex flex-col gap-2.5 pointer-events-none">
        <AnimatePresence>
          {announcements.map((ann) => {
            const theme = STYLE_THEMES[ann.style] || STYLE_THEMES.info;
            const Icon = theme.icon;
            return (
              <motion.div
                key={ann.id}
                initial={{ opacity: 0, y: -18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -14, scale: 0.96 }}
                transition={{ duration: 0.22, ease: smoothEase }}
                className={`pointer-events-auto rounded-2xl border ${theme.border} ${theme.bg} backdrop-blur-2xl shadow-2xl p-4`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-9 h-9 rounded-xl ${theme.badge} flex items-center justify-center shrink-0 mt-0.5`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-white truncate">{ann.title}</span>
                        {ann.pinned && (
                          <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-medium text-white/80 shrink-0">
                            Pinned
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDismissAnnouncement(ann.id)}
                        aria-label="Dismiss announcement"
                        className="p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 text-[13.5px] text-white/90 leading-relaxed whitespace-pre-wrap break-words">
                      {ann.message}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-white/50">
                      <span>From {ann.from}</span>
                      {ann.targetUsername && <span>· Private notice</span>}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* 2. Bottom-Right Live Vote Popup & Silent Notifications (works over fullscreen movies & music!) */}
      <div className="fixed bottom-5 right-5 z-[2147483641] w-[min(92vw,370px)] flex flex-col items-end gap-2.5 pointer-events-none">
        {/* Minimized Vote Pill */}
        <AnimatePresence>
          {isVoteMinimized && rawActiveVote && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              onClick={onReopenVotePopup}
              className="pointer-events-auto press inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#111726]/95 border border-sky-400/35 text-white shadow-2xl backdrop-blur-xl text-xs font-semibold cursor-pointer"
            >
              <Vote className="w-4 h-4 text-sky-400" />
              <span>Live Vote Open ({rawActiveVote.totalVotes})</span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Active Live Vote Card */}
        <AnimatePresence>
          {activeVote && activeVote.status === 'active' && (
            <motion.div
              key={activeVote.id}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.96 }}
              transition={{ duration: 0.22, ease: smoothEase }}
              className="pointer-events-auto w-full rounded-2xl border border-sky-400/35 bg-[#0f1420]/96 text-white backdrop-blur-2xl shadow-2xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
                    <Vote className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">
                      Live Vote · by {activeVote.createdBy}
                    </div>
                    <h3 className="text-sm font-semibold text-white leading-snug">
                      {activeVote.question}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onDismissVotePopup}
                  aria-label="Minimize vote"
                  title="Minimize"
                  className="p-1 rounded-lg text-white/45 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1.5">
                {activeVote.options.map((opt) => {
                  const total = Math.max(1, activeVote.totalVotes);
                  const pct = activeVote.totalVotes > 0 ? Math.round((opt.votes / total) * 100) : 0;
                  const picked = myVoteOptionId === opt.id;
                  const hasVoted = Boolean(myVoteOptionId);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={hasVoted || Boolean(votingOptionId)}
                      onClick={() => void handleVoteClick(activeVote.id, opt.id)}
                      className={`relative w-full text-left overflow-hidden rounded-xl border px-3 py-2.5 transition-all ${
                        picked
                          ? 'border-sky-400 bg-sky-500/20 text-white'
                          : hasVoted
                          ? 'border-white/10 bg-white/[0.04] text-white/80'
                          : 'border-white/12 bg-white/[0.05] hover:bg-white/[0.11] hover:border-sky-400/50 text-white cursor-pointer'
                      }`}
                    >
                      {hasVoted && (
                        <div
                          className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                            picked ? 'bg-sky-400/25' : 'bg-white/[0.07]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      )}
                      <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-medium">
                        <span className="flex items-center gap-1.5 truncate">
                          {picked && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {hasVoted && (
                          <span className="text-[11px] font-semibold tabular-nums text-white/75 shrink-0">
                            {opt.votes} ({pct}%)
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {voteErr && <p className="text-[11px] text-rose-300">{voteErr}</p>}

              <div className="flex items-center justify-between text-[11px] text-white/55 pt-0.5">
                <span>
                  {myVoteOptionId
                    ? `Vote counted · waiting for everyone (${activeVote.totalVotes})`
                    : `${activeVote.totalVotes} voted so far`}
                </span>
                {voteSecondsLeft !== null && (
                  <span className="inline-flex items-center gap-1 tabular-nums text-sky-300 font-medium">
                    <Clock className="w-3 h-3" />
                    {voteSecondsLeft}s
                  </span>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Live Vote Results Reveal Card (Auto-shown to EVERYONE when all voted or ended!) */}
        <AnimatePresence>
          {voteResultOverlay && (
            <motion.div
              key={`res-${voteResultOverlay.id}`}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.96 }}
              transition={{ duration: 0.22, ease: smoothEase }}
              className="pointer-events-auto w-full rounded-2xl border border-amber-400/40 bg-[#15130d]/96 text-white backdrop-blur-2xl shadow-2xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                    <Trophy className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                      {voteResultOverlay.endedReason === 'all_voted'
                        ? 'Everyone Voted · Results'
                        : 'Vote Results'}
                    </div>
                    <h3 className="text-sm font-semibold text-white leading-snug">
                      {voteResultOverlay.question}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onDismissVoteResult}
                  aria-label="Close vote results"
                  className="p-1 rounded-lg text-white/45 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1.5">
                {(() => {
                  const sorted = [...voteResultOverlay.options].sort((a, b) => b.votes - a.votes);
                  const topVotes = sorted[0]?.votes ?? 0;
                  const total = Math.max(1, voteResultOverlay.totalVotes);
                  return sorted.map((opt) => {
                    const pct = voteResultOverlay.totalVotes > 0 ? Math.round((opt.votes / total) * 100) : 0;
                    const isWinner = topVotes > 0 && opt.votes === topVotes;
                    return (
                      <div
                        key={opt.id}
                        className={`relative overflow-hidden rounded-xl border px-3 py-2 ${
                          isWinner
                            ? 'border-amber-400/60 bg-amber-400/15'
                            : 'border-white/10 bg-white/[0.04]'
                        }`}
                      >
                        <div
                          className={`absolute inset-y-0 left-0 ${
                            isWinner ? 'bg-amber-400/25' : 'bg-white/[0.06]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-1.5 font-semibold text-white truncate">
                            {isWinner && <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                            <span className="truncate">{opt.label}</span>
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums text-white/80 shrink-0">
                            {opt.votes} ({pct}%)
                          </span>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

              <div className="text-[11px] text-white/55">
                Total votes: {voteResultOverlay.totalVotes}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Discreet Silent Notifications */}
        <AnimatePresence>
          {silentNotifications.map((sn) => (
            <motion.div
              key={sn.id}
              initial={{ opacity: 0, x: 24, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 20, scale: 0.96 }}
              transition={{ duration: 0.2, ease: smoothEase }}
              className="pointer-events-auto w-full rounded-2xl border border-white/12 bg-[#12151e]/94 text-white backdrop-blur-2xl shadow-xl p-3.5"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-white/[0.08] text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                  <BellOff className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white truncate">{sn.title}</span>
                    <button
                      type="button"
                      onClick={() => onDismissSilent(sn.id)}
                      aria-label="Dismiss notification"
                      className="p-0.5 rounded text-white/45 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="mt-0.5 text-xs text-white/80 leading-relaxed whitespace-pre-wrap break-words">
                    {sn.message}
                  </p>
                  {!sn.anonymous && (
                    <div className="mt-1 text-[10.5px] text-white/45">Silent note · {sn.from}</div>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* 3. Admin Intermission / Site Pause Overlay (blocks non-staff when Admin activates it) */}
      <AnimatePresence>
        {maintenance?.active && !isModerator && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[2147483644] bg-[#090b10]/94 backdrop-blur-2xl flex items-center justify-center p-6 text-white"
          >
            <div className="max-w-md w-full rounded-3xl border border-white/10 bg-[#121621] p-7 text-center space-y-4 shadow-2xl">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-300 flex items-center justify-center mx-auto">
                <PauseCircle className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold">{maintenance.title}</h2>
              <p className="text-sm text-slate-300 leading-relaxed">{maintenance.message}</p>
              <div className="text-xs text-slate-500 pt-1">Paused by Admin @{maintenance.by}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. Kicked Modal */}
      <AnimatePresence>
        {activeKick && !activeBan && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[2147483645] bg-black/75 backdrop-blur-xl flex items-center justify-center p-5 text-white"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="max-w-sm w-full rounded-3xl border border-amber-500/30 bg-[#141720] p-6 text-center space-y-4 shadow-2xl"
            >
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-300 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold">You were kicked</h2>
                <p className="text-sm text-slate-300 leading-relaxed">{activeKick.reason}</p>
                <p className="text-xs text-slate-500">Action by {activeKick.by}</p>
              </div>
              <button
                type="button"
                onClick={onDismissKick}
                className="press w-full py-2.5 rounded-xl bg-white text-slate-950 font-semibold text-sm hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Continue back to Frosted
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 5. Active Ban Lockout Screen (enforced everywhere until lifted or expired) */}
      <AnimatePresence>
        {activeBan && !isModerator && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[2147483646] bg-[#0a0709]/97 backdrop-blur-2xl flex items-center justify-center p-6 text-white"
          >
            <div className="max-w-md w-full rounded-3xl border border-rose-500/35 bg-[#161014] p-7 text-center space-y-4 shadow-2xl">
              <div className="w-13 h-13 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mx-auto">
                <Ban className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold text-white">Access Suspended</h2>
                <p className="text-sm text-slate-300 leading-relaxed">{activeBan.reason}</p>
              </div>
              <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-4 py-3 text-xs text-slate-400 space-y-1">
                <div>
                  Duration: <span className="text-white font-medium">{formatRemaining(activeBan.expiresAt)}</span>
                </div>
                <div>
                  Issued by <span className="text-white font-medium">@{activeBan.bannedBy}</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );

  return createPortal(overlayContent, portalTarget);
};
