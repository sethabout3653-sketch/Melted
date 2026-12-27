import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  Download,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Info,
  Loader2,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Music,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import {
  acceptFriendRequest,
  getDmChannelId,
  removeFriendRequest,
  type FriendRequestItem,
} from '../services/friendsService';
import {
  clearAllDesktopNotifications,
  dismissDesktopNotification,
  updateDesktopNotification,
  useDesktopNotifications,
  type DesktopNotificationItem,
} from '../services/desktopNotifications';
import { smoothEase } from '../utils/animations';
import { AnimatedList } from './ui/animated-list';

interface DesktopNotificationListProps {
  currentUserId: string;
  onOpenChatChannel?: (channelId: string) => void;
  onOpenFilesLocation?: (folderId: string, entryId: string) => void;
}

function getToneClasses(item: DesktopNotificationItem): {
  iconBg: string;
  barBg: string;
  border: string;
} {
  if (item.kind === 'friend_request' || item.kind === 'friend_accepted') {
    return {
      iconBg: 'bg-sky-500/18 text-sky-400',
      barBg: 'bg-sky-500',
      border: 'border-sky-500/30',
    };
  }
  switch (item.tone) {
    case 'urgent':
      return {
        iconBg: 'bg-rose-500/18 text-rose-400',
        barBg: 'bg-rose-500',
        border: 'border-rose-500/35',
      };
    case 'warning':
      return {
        iconBg: 'bg-amber-500/18 text-amber-400',
        barBg: 'bg-amber-500',
        border: 'border-amber-500/35',
      };
    case 'success':
      return {
        iconBg: 'bg-emerald-500/18 text-emerald-400',
        barBg: 'bg-emerald-500',
        border: 'border-emerald-500/30',
      };
    case 'info':
      return {
        iconBg: 'bg-sky-500/18 text-sky-400',
        barBg: 'bg-sky-500',
        border: 'border-sky-500/30',
      };
    default:
      return {
        iconBg: 'bg-white/[0.08] text-zinc-200',
        barBg: 'bg-[var(--brand-blue)]',
        border: 'border-white/[0.12]',
      };
  }
}

function renderKindIcon(item: DesktopNotificationItem) {
  if (item.kind === 'friend_request') return <UserPlus className="w-4 h-4" />;
  if (item.kind === 'friend_accepted') return <UserCheck className="w-4 h-4" />;
  if (item.kind === 'dm') return <MessageCircle className="w-4 h-4" />;
  if (item.kind === 'chat') return <MessageSquare className="w-4 h-4" />;
  if (item.kind === 'channel_cleared') return <Trash2 className="w-4 h-4" />;
  if (item.kind === 'download') return <Download className="w-4 h-4" />;
  if (item.kind === 'announcement') {
    if (item.tone === 'urgent') return <ShieldAlert className="w-4 h-4" />;
    if (item.tone === 'warning') return <AlertTriangle className="w-4 h-4" />;
    if (item.tone === 'success') return <Info className="w-4 h-4" />;
    return <Megaphone className="w-4 h-4" />;
  }
  if (item.kind === 'moderation') return <ShieldAlert className="w-4 h-4" />;
  if (item.tone === 'warning') return <AlertTriangle className="w-4 h-4" />;
  return <Bell className="w-4 h-4" />;
}

function renderAttachmentPreview(type?: string, name?: string) {
  if (!type) return null;
  const lower = type.toLowerCase();
  if (lower === 'image' || lower === 'gif') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11.5px] text-zinc-300">
        <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span className="truncate">{name || 'Sent an image'}</span>
      </span>
    );
  }
  if (lower === 'audio') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11.5px] text-zinc-300">
        <Music className="w-3.5 h-3.5 text-pink-400 shrink-0" />
        <span className="truncate">{name || 'Sent audio'}</span>
      </span>
    );
  }
  if (lower === 'video') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11.5px] text-zinc-300">
        <VideoIcon className="w-3.5 h-3.5 text-violet-400 shrink-0" />
        <span className="truncate">{name || 'Sent a video'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-zinc-300">
      <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
      <span className="truncate">{name || 'Sent a file'}</span>
    </span>
  );
}

const DesktopToastCard: React.FC<{
  item: DesktopNotificationItem;
  currentUserId: string;
  onOpenChatChannel?: (channelId: string) => void;
  onOpenFilesLocation?: (folderId: string, entryId: string) => void;
}> = ({ item, currentUserId, onOpenChatChannel, onOpenFilesLocation }) => {
  const [hovered, setHovered] = useState(false);
  const [pendingAction, setPendingAction] = useState<'accept' | 'decline' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const remainingRef = useRef<number>(item.durationMs || 0);
  const lastTickRef = useRef<number>(Date.now());

  useEffect(() => {
    remainingRef.current = item.durationMs || 0;
    lastTickRef.current = Date.now();
  }, [item.id, item.durationMs]);

  useEffect(() => {
    if (!item.durationMs || item.durationMs <= 0) return;
    if (hovered || pendingAction) {
      lastTickRef.current = Date.now();
      return;
    }

    lastTickRef.current = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const elapsed = now - lastTickRef.current;
      lastTickRef.current = now;
      remainingRef.current -= elapsed;
      if (remainingRef.current <= 0) {
        window.clearInterval(interval);
        dismissDesktopNotification(item.id);
      }
    }, 200);

    return () => window.clearInterval(interval);
  }, [item.id, item.durationMs, hovered, pendingAction]);

  const markFriendRequestDismissed = (req?: FriendRequestItem) => {
    if (!req?.id) return;
    try {
      sessionStorage.setItem(`frosthub_dismissed_fr_${req.id}`, String(req.updatedAt || req.createdAt || Date.now()));
    } catch {}
  };

  const handleDismiss = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (item.friendRequest) {
      markFriendRequestDismissed(item.friendRequest);
    }
    dismissDesktopNotification(item.id);
  };

  const handleAcceptFriend = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const req = item.friendRequest;
    if (!req || pendingAction) return;
    setPendingAction('accept');
    setActionError(null);
    try {
      await acceptFriendRequest(req);
      markFriendRequestDismissed(req);
      const dmId = getDmChannelId(currentUserId, req.fromId);
      updateDesktopNotification(item.id, {
        kind: 'friend_accepted',
        tone: 'success',
        title: req.fromName,
        subtitle: 'Friend Added · Now',
        message: `You and ${req.fromName} are now friends.`,
        actionState: 'accepted',
        dmChannelId: dmId,
        durationMs: 5000,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not accept friend request.');
    } finally {
      setPendingAction(null);
    }
  };

  const handleDeclineFriend = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const req = item.friendRequest;
    if (!req || pendingAction) return;
    setPendingAction('decline');
    setActionError(null);
    try {
      await removeFriendRequest(req.id);
      markFriendRequestDismissed(req);
      dismissDesktopNotification(item.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not decline friend request.');
      setPendingAction(null);
    }
  };

  const handlePrimaryCardClick = () => {
    if (item.channelId && onOpenChatChannel) {
      onOpenChatChannel(item.channelId);
      dismissDesktopNotification(item.id);
      return;
    }
    if (item.dmChannelId && onOpenChatChannel) {
      onOpenChatChannel(item.dmChannelId);
      dismissDesktopNotification(item.id);
      return;
    }
    if (item.downloadInfo && onOpenFilesLocation) {
      onOpenFilesLocation(item.downloadInfo.folderId, item.downloadInfo.entryId);
      dismissDesktopNotification(item.id);
    }
  };

  const tone = getToneClasses(item);
  const isClickable = Boolean(item.channelId || item.dmChannelId || item.downloadInfo);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 24, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 24, scale: 0.96 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2, ease: smoothEase }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={isClickable ? handlePrimaryCardClick : undefined}
      role="status"
      className={`pointer-events-auto relative w-full rounded-xl border ${tone.border} bg-[#12151e]/95 backdrop-blur-2xl text-white shadow-[0_18px_46px_-12px_rgba(0,0,0,0.72)] overflow-hidden ${
        isClickable ? 'cursor-pointer hover:border-white/25 transition-colors' : ''
      }`}
    >
      <div className="p-3.5 flex items-start gap-3">
        {/* Avatar or Status Icon */}
        {item.avatarUrl ? (
          <img
            src={item.avatarUrl}
            alt={item.senderName || item.title}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover shrink-0 border border-white/10"
          />
        ) : item.senderName && (item.kind === 'chat' || item.kind === 'dm' || item.kind === 'friend_request' || item.kind === 'friend_accepted') ? (
          <div
            style={{ backgroundColor: item.avatarColor || '#0066ff' }}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm"
          >
            {item.senderName.charAt(0).toUpperCase()}
          </div>
        ) : (
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${tone.iconBg}`}>
            {renderKindIcon(item)}
          </div>
        )}

        {/* Content */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {item.subtitle && (
                <div className="text-[11px] font-medium text-zinc-400 truncate">
                  {item.subtitle}
                </div>
              )}
              <div className="text-[13px] font-semibold text-white truncate leading-snug">
                {item.title}
              </div>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              transition={{ type: 'spring', stiffness: 520, damping: 28, mass: 0.4 }}
              onClick={handleDismiss}
              aria-label="Dismiss notification"
              title="Dismiss"
              className="w-6 h-6 -mr-1 -mt-0.5 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </motion.button>
          </div>

          {item.message ? (
            <p className="mt-1 text-[12px] text-zinc-300 leading-relaxed line-clamp-3 whitespace-pre-wrap break-words">
              {item.message}
            </p>
          ) : null}

          {!item.message && item.attachmentType && (
            <div className="mt-1">{renderAttachmentPreview(item.attachmentType, item.attachmentName)}</div>
          )}

          {item.message && item.attachmentType && (
            <div className="mt-1.5">{renderAttachmentPreview(item.attachmentType, item.attachmentName)}</div>
          )}

          {actionError && (
            <p className="mt-1.5 text-[11px] text-rose-400">{actionError}</p>
          )}

          {/* Action Row for Friend Requests */}
          {item.kind === 'friend_request' && item.friendRequest && !item.actionState && (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(pendingAction)}
                onClick={handleAcceptFriend}
                className="flex-1 h-8 px-3 rounded-lg bg-[var(--brand-blue)] hover:opacity-90 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-opacity cursor-pointer"
              >
                {pendingAction === 'accept' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Accept</span>
              </button>
              <button
                type="button"
                disabled={Boolean(pendingAction)}
                onClick={handleDeclineFriend}
                className="flex-1 h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-60 text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {pendingAction === 'decline' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <X className="w-3.5 h-3.5" />
                )}
                <span>Decline</span>
              </button>
            </div>
          )}

          {/* Quick Action Buttons for Chat / Accepted Friend / Downloads */}
          {item.kind !== 'friend_request' && (item.dmChannelId || item.channelId || item.downloadInfo) && (
            <div className="mt-2 flex items-center gap-2">
              {(item.dmChannelId || item.channelId) && onOpenChatChannel && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenChatChannel((item.dmChannelId || item.channelId)!);
                    dismissDesktopNotification(item.id);
                  }}
                  className="h-7 px-2.5 rounded-lg bg-white/[0.08] hover:bg-[var(--brand-blue)] text-zinc-100 hover:text-white text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3 h-3" />
                  <span>{item.dmChannelId || item.kind === 'dm' ? 'Reply in DM' : 'Open Chat'}</span>
                </button>
              )}
              {item.downloadInfo && onOpenFilesLocation && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFilesLocation(item.downloadInfo!.folderId, item.downloadInfo!.entryId);
                    dismissDesktopNotification(item.id);
                  }}
                  className="h-7 px-2.5 rounded-lg bg-white/[0.08] hover:bg-[var(--brand-blue)] text-zinc-100 hover:text-white text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Show in Files</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Auto-dismiss indicator strip (only for timed alerts) */}
      {item.durationMs && item.durationMs > 0 && !hovered && (
        <motion.div
          key={`bar-${item.id}-${item.durationMs}`}
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: item.durationMs / 1000, ease: 'linear' }}
          className={`h-[2px] w-full origin-left ${tone.barBg} opacity-80`}
        />
      )}
    </motion.div>
  );
};

export const DesktopNotificationList: React.FC<DesktopNotificationListProps> = ({
  currentUserId,
  onOpenChatChannel,
  onOpenFilesLocation,
}) => {
  const notifications = useDesktopNotifications();
  const [permState, setPermState] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });

  if (notifications.length === 0) return null;

  const visible = notifications.slice(0, 4);
  const hiddenCount = Math.max(0, notifications.length - visible.length);

  const handleEnableBrowserAlerts = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const res = await Notification.requestPermission();
      setPermState(res);
    } catch {}
  };

  return (
    <div className="w-full flex flex-col items-end gap-2">
      {(notifications.length >= 2 || permState === 'default') && (
        <div className="pointer-events-auto flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#12151e]/88 backdrop-blur-xl border border-white/[0.1] text-[11px] text-zinc-300 shadow-lg">
          <span className="tabular-nums">
            {hiddenCount > 0 ? `+${hiddenCount} more notifications` : `${notifications.length} notification${notifications.length === 1 ? '' : 's'}`}
          </span>
          {permState === 'default' && (
            <>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <button
                type="button"
                onClick={() => void handleEnableBrowserAlerts()}
                className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
              >
                <BellRing className="w-3 h-3" />
                <span>Desktop alerts</span>
              </button>
            </>
          )}
          {notifications.length >= 2 && (
            <>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <button
                type="button"
                onClick={clearAllDesktopNotifications}
                className="text-zinc-400 hover:text-white font-medium cursor-pointer"
              >
                Clear all
              </button>
            </>
          )}
        </div>
      )}

      <AnimatedList delay={150} className="w-full gap-2 items-end">
        {visible.map((item) => (
          <DesktopToastCard
            key={item.id}
            item={item}
            currentUserId={currentUserId}
            onOpenChatChannel={onOpenChatChannel}
            onOpenFilesLocation={onOpenFilesLocation}
          />
        ))}
      </AnimatedList>
    </div>
  );
};
