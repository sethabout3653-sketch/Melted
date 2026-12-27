import { useEffect, useRef } from 'react';
import {
  getDmChannelId,
  subscribeFriendRequests,
  subscribeFriendships,
} from '../services/friendsService';
import {
  dismissDesktopNotification,
  pushDesktopNotification,
} from '../services/desktopNotifications';

/**
 * Global real-time listener for incoming friend requests (with inline Accept / Decline actions)
 * and newly accepted friendships across all screens of the OS.
 */
export function useDesktopFriendNotifications(currentUserId: string) {
  const seenRequestMapRef = useRef<Map<string, number>>(new Map());
  const seenFriendshipIdsRef = useRef<Set<string>>(new Set());
  const reqInitializedRef = useRef<boolean>(false);
  const friendsInitializedRef = useRef<boolean>(false);
  const startedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!currentUserId) return;

    seenRequestMapRef.current.clear();
    seenFriendshipIdsRef.current.clear();
    reqInitializedRef.current = false;
    friendsInitializedRef.current = false;
    startedAtRef.current = Date.now();

    const unsubReqs = subscribeFriendRequests(currentUserId, (incoming) => {
      const activeIds = new Set(incoming.map((r) => r.id));

      // Dismiss any pending friend-request toast if the request was canceled or acted on elsewhere
      Array.from(seenRequestMapRef.current.keys()).forEach((prevId) => {
        if (!activeIds.has(prevId)) {
          seenRequestMapRef.current.delete(prevId);
          dismissDesktopNotification(`fr-${prevId}`);
        }
      });

      const isInitial = !reqInitializedRef.current;
      reqInitializedRef.current = true;

      for (const req of incoming) {
        if (!req?.id || req.fromId === currentUserId) continue;
        const stamp = Number(req.updatedAt || req.createdAt || 0);
        const prevStamp = seenRequestMapRef.current.get(req.id) || 0;
        if (prevStamp >= stamp && prevStamp > 0) continue;
        seenRequestMapRef.current.set(req.id, stamp || Date.now());

        let dismissedStamp = 0;
        try {
          dismissedStamp = Number(sessionStorage.getItem(`frosthub_dismissed_fr_${req.id}`) || 0);
        } catch {}
        if (dismissedStamp && dismissedStamp >= stamp) continue;

        pushDesktopNotification({
          id: `fr-${req.id}`,
          kind: 'friend_request',
          tone: 'info',
          title: req.fromName,
          subtitle: 'Friend Request · Action required',
          message: `${req.fromName} wants to add you as a friend.`,
          senderName: req.fromName,
          avatarColor: req.fromAvatarColor || '#0066ff',
          avatarUrl: req.fromAvatarUrl || '',
          friendRequest: req,
          // Keep friend requests interactive until user accepts, declines, or dismisses
          durationMs: 0,
          silent: isInitial,
          forceBrowserNotify: !isInitial,
        });
      }
    });

    const unsubFriends = subscribeFriendships(currentUserId, (friends) => {
      if (!friendsInitializedRef.current) {
        friendsInitializedRef.current = true;
        friends.forEach((f) => {
          if (f?.id) seenFriendshipIdsRef.current.add(f.id);
        });
        return;
      }

      for (const friendship of friends) {
        if (!friendship?.id || seenFriendshipIdsRef.current.has(friendship.id)) continue;
        seenFriendshipIdsRef.current.add(friendship.id);

        // Do not notify the user who clicked Accept — only notify the requester
        if (friendship.acceptedBy === currentUserId) continue;

        const peerId = friendship.members.find((m) => m !== currentUserId);
        if (!peerId) continue;
        const createdOrUpdated = Number(friendship.updatedAt || friendship.createdAt || 0);
        if (createdOrUpdated < startedAtRef.current - 12000) continue;

        const peerProfile = friendship.profiles?.[peerId];
        const peerName = peerProfile?.username || 'A friend';
        const dmChannelId = getDmChannelId(currentUserId, peerId);

        // If our own Accept button already transitioned the card, don't spawn a second duplicate toast
        let alreadyHandledHere = false;
        try {
          alreadyHandledHere = Boolean(sessionStorage.getItem(`frosthub_dismissed_fr_${peerId}__${currentUserId}`));
        } catch {}
        if (alreadyHandledHere) continue;

        pushDesktopNotification({
          id: `friend-acc-${friendship.id}`,
          kind: 'friend_accepted',
          tone: 'success',
          title: peerName,
          subtitle: 'Friend Request Accepted',
          message: `${peerName} accepted your friend request. You can message them directly now.`,
          senderName: peerName,
          avatarColor: peerProfile?.avatarColor || '#0066ff',
          avatarUrl: peerProfile?.avatarUrl || '',
          dmChannelId,
          durationMs: 7500,
          forceBrowserNotify: true,
        });
      }
    });

    return () => {
      unsubReqs();
      unsubFriends();
    };
  }, [currentUserId]);
}
