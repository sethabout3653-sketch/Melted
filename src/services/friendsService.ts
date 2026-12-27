import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';

export interface FriendProfile {
  id: string;
  username: string;
  avatarColor?: string;
  avatarUrl?: string;
}

export interface FriendRequestItem {
  id: string;
  fromId: string;
  fromName: string;
  fromAvatarColor?: string;
  fromAvatarUrl?: string;
  toId: string;
  toName: string;
  toAvatarColor?: string;
  toAvatarUrl?: string;
  status: 'pending';
  createdAt: number;
  updatedAt: number;
}

export interface FriendshipItem {
  id: string;
  members: string[];
  profiles: Record<string, FriendProfile>;
  acceptedBy?: string;
  requestedBy?: string;
  createdAt: number;
  updatedAt: number;
}

const FRIEND_REQUESTS_COLLECTION = 'friend_requests';
const FRIENDSHIPS_COLLECTION = 'friendships';
const ACCOUNTS_COLLECTION = 'frosted_accounts';

function logFriendsFirestoreError(operation: string, path: string, err: unknown) {
  console.warn(
    '[FriendsService]',
    JSON.stringify({
      operation,
      path,
      uid: auth.currentUser?.uid || null,
      error: err instanceof Error ? err.message : String(err),
    })
  );
}

export function getDmChannelId(userIdA: string, userIdB: string): string {
  return `dm-${[userIdA, userIdB].sort().join('-')}`;
}

export function buildFriendshipId(userIdA: string, userIdB: string): string {
  return [userIdA, userIdB].sort().join('__');
}

export function buildFriendRequestId(fromId: string, toId: string): string {
  return `${fromId}__${toId}`;
}

export function extractDmPeerId(dmChannelId: string, currentUserId: string): string | null {
  if (!dmChannelId || !currentUserId || !dmChannelId.startsWith('dm-')) return null;
  const raw = dmChannelId.slice(3);
  if (!raw) return null;
  if (raw.startsWith(`${currentUserId}-`)) {
    const peer = raw.slice(currentUserId.length + 1);
    return peer || null;
  }
  if (raw.endsWith(`-${currentUserId}`)) {
    const peer = raw.slice(0, raw.length - currentUserId.length - 1);
    return peer || null;
  }
  const parts = raw.split('-');
  if (parts.length === 2) {
    if (parts[0] === currentUserId) return parts[1] || null;
    if (parts[1] === currentUserId) return parts[0] || null;
  }
  return null;
}

export function subscribeFriendRequests(
  userId: string,
  onChange: (incoming: FriendRequestItem[], outgoing: FriendRequestItem[]) => void
): () => void {
  if (!userId) return () => {};

  let incomingList: FriendRequestItem[] = [];
  let outgoingList: FriendRequestItem[] = [];

  const emit = () => {
    onChange(
      [...incomingList].sort((a, b) => b.createdAt - a.createdAt),
      [...outgoingList].sort((a, b) => b.createdAt - a.createdAt)
    );
  };

  const incomingQuery = query(
    collection(db, FRIEND_REQUESTS_COLLECTION),
    where('toId', '==', userId),
    limit(100)
  );
  const outgoingQuery = query(
    collection(db, FRIEND_REQUESTS_COLLECTION),
    where('fromId', '==', userId),
    limit(100)
  );

  const unsubIncoming = onSnapshot(
    incomingQuery,
    (snap) => {
      incomingList = snap.docs
        .map((d) => d.data() as FriendRequestItem)
        .filter((item) => item.status === 'pending');
      emit();
    },
    (err) => logFriendsFirestoreError('list_incoming_requests', FRIEND_REQUESTS_COLLECTION, err)
  );

  const unsubOutgoing = onSnapshot(
    outgoingQuery,
    (snap) => {
      outgoingList = snap.docs
        .map((d) => d.data() as FriendRequestItem)
        .filter((item) => item.status === 'pending');
      emit();
    },
    (err) => logFriendsFirestoreError('list_outgoing_requests', FRIEND_REQUESTS_COLLECTION, err)
  );

  return () => {
    unsubIncoming();
    unsubOutgoing();
  };
}

export function subscribeFriendships(
  userId: string,
  onChange: (friends: FriendshipItem[]) => void
): () => void {
  if (!userId) return () => {};

  const friendshipsQuery = query(
    collection(db, FRIENDSHIPS_COLLECTION),
    where('members', 'array-contains', userId),
    limit(100)
  );

  return onSnapshot(
    friendshipsQuery,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as FriendshipItem)
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onChange(items);
    },
    (err) => logFriendsFirestoreError('list_friendships', FRIENDSHIPS_COLLECTION, err)
  );
}

export async function sendFriendRequest(
  from: FriendProfile,
  to: FriendProfile
): Promise<'sent' | 'accepted'> {
  if (!from.id || !to.id || from.id === to.id) {
    throw new Error('Cannot send a friend request to yourself.');
  }

  const friendshipId = buildFriendshipId(from.id, to.id);
  const existingFriendshipSnap = await getDoc(doc(db, FRIENDSHIPS_COLLECTION, friendshipId));
  if (existingFriendshipSnap.exists()) {
    return 'accepted';
  }

  // If the other user already sent us a request, accept it immediately into a friendship
  const reverseReqId = buildFriendRequestId(to.id, from.id);
  const reverseReqSnap = await getDoc(doc(db, FRIEND_REQUESTS_COLLECTION, reverseReqId));
  if (reverseReqSnap.exists()) {
    const reverseReq = reverseReqSnap.data() as FriendRequestItem;
    await acceptFriendRequest(reverseReq);
    return 'accepted';
  }

  const requestId = buildFriendRequestId(from.id, to.id);
  const now = Date.now();
  const payload: FriendRequestItem = {
    id: requestId,
    fromId: from.id,
    fromName: from.username,
    fromAvatarColor: from.avatarColor || '#0066ff',
    fromAvatarUrl: from.avatarUrl || '',
    toId: to.id,
    toName: to.username,
    toAvatarColor: to.avatarColor || '#0066ff',
    toAvatarUrl: to.avatarUrl || '',
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, FRIEND_REQUESTS_COLLECTION, requestId), payload);
  return 'sent';
}

export async function acceptFriendRequest(req: FriendRequestItem): Promise<void> {
  const friendshipId = buildFriendshipId(req.fromId, req.toId);
  const now = Date.now();
  const friendship: FriendshipItem = {
    id: friendshipId,
    members: [req.fromId, req.toId].sort(),
    profiles: {
      [req.fromId]: {
        id: req.fromId,
        username: req.fromName,
        avatarColor: req.fromAvatarColor || '#0066ff',
        avatarUrl: req.fromAvatarUrl || '',
      },
      [req.toId]: {
        id: req.toId,
        username: req.toName,
        avatarColor: req.toAvatarColor || '#0066ff',
        avatarUrl: req.toAvatarUrl || '',
      },
    },
    acceptedBy: req.toId,
    requestedBy: req.fromId,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, FRIENDSHIPS_COLLECTION, friendshipId), friendship);
  await Promise.allSettled([
    deleteDoc(doc(db, FRIEND_REQUESTS_COLLECTION, req.id)),
    deleteDoc(doc(db, FRIEND_REQUESTS_COLLECTION, buildFriendRequestId(req.toId, req.fromId))),
  ]);
}

export async function removeFriendRequest(requestId: string): Promise<void> {
  await deleteDoc(doc(db, FRIEND_REQUESTS_COLLECTION, requestId));
}

export async function removeFriendship(userIdA: string, userIdB: string): Promise<void> {
  const friendshipId = buildFriendshipId(userIdA, userIdB);
  await deleteDoc(doc(db, FRIENDSHIPS_COLLECTION, friendshipId));
}

export async function searchDiscoverableUsers(
  searchTerm: string,
  currentUserId: string,
  onlineUsers: any[]
): Promise<FriendProfile[]> {
  const map = new Map<string, FriendProfile>();

  for (const u of onlineUsers || []) {
    if (!u?.id || u.id === currentUserId) continue;
    map.set(String(u.id), {
      id: String(u.id),
      username: String(u.username || 'Player'),
      avatarColor: u.avatar_color || '#0066ff',
      avatarUrl: u.avatar_url || '',
    });
  }

  try {
    const snap = await getDocs(query(collection(db, ACCOUNTS_COLLECTION), limit(50)));
    snap.forEach((docSnap) => {
      const data = docSnap.data() as any;
      const uid = String(data.uid || docSnap.id || '').trim();
      if (!uid || uid === currentUserId) return;
      if (!map.has(uid)) {
        map.set(uid, {
          id: uid,
          username: String(data.displayName || data.username || 'Player'),
          avatarColor: data.avatarColor || '#0066ff',
          avatarUrl: data.avatarUrl || '',
        });
      }
    });
  } catch (err) {
    logFriendsFirestoreError('search_accounts', ACCOUNTS_COLLECTION, err);
  }

  const term = searchTerm.trim().toLowerCase();
  const all = Array.from(map.values());
  if (!term) return all.slice(0, 24);
  return all.filter((item) => item.username.toLowerCase().includes(term)).slice(0, 24);
}
