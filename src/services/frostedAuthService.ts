import { doc, getDoc, getDocFromServer, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface FrostedAccountPreferences {
  theme?: 'light' | 'dark';
  themeConfig?: Record<string, any>;
  defaultTab?: string;
  disabledTabs?: string[];
  setupCompleted?: boolean;
}

export interface FrostedAccountSession {
  uid: string;
  username: string;
  usernameKey: string;
  displayName?: string;
  avatarUrl?: string;
  avatarColor: string;
  preferences?: FrostedAccountPreferences;
  createdAt: number;
  lastLoginAt: number;
}

const ACCOUNTS_COLLECTION = 'frosted_accounts';
const SESSION_STORAGE_KEY = 'frosthub_account_session';
const ONBOARDING_STORAGE_KEY = 'frosthub_onboarding_done';
const AVATAR_COLORS = ['#2563eb', '#0ea5e9', '#6366f1', '#10b981', '#8b5cf6', '#f59e0b'];

// One-time wipe of every locally stored session/account (paired with the
// server-side account deletion): runs once per browser, then never again,
// so accounts created afterwards persist normally.
const ACCOUNTS_WIPED_STORAGE_KEY = 'frosthub_accounts_wiped_v4';
try {
  if (typeof window !== 'undefined' && localStorage.getItem(ACCOUNTS_WIPED_STORAGE_KEY) !== '1') {
    [
      SESSION_STORAGE_KEY,
      ONBOARDING_STORAGE_KEY,
      'frosthub_chat_user_id',
      'frosthub_chat_username',
      'frosthub_chat_usercolor',
      'frosthub_chat_avatar_url',
      'frosthub_startup_configured',
    ].forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(ACCOUNTS_WIPED_STORAGE_KEY, '1');
  }
} catch {}

let connectionTested = false;

export async function testFirestoreAccountConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function normalizeUsernameKey(rawUsername: string): string {
  return rawUsername
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

export function validateAccountInputs(
  username: string,
  password: string
): { cleanUsername: string; usernameKey: string } {
  const cleanUsername = username.trim();
  if (cleanUsername.length < 2 || cleanUsername.length > 32) {
    throw new Error('Username must be between 2 and 32 characters.');
  }
  const usernameKey = normalizeUsernameKey(cleanUsername);
  if (!/^[a-z0-9_-]{2,32}$/.test(usernameKey)) {
    throw new Error('Username must contain at least 2 letters or numbers.');
  }
  if (!password || password.length < 4) {
    throw new Error('Password must be at least 4 characters.');
  }
  if (password.length > 128) {
    throw new Error('Password must be 128 characters or fewer.');
  }
  return { cleanUsername, usernameKey };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function derivePasswordHash(password: string, saltBytes: Uint8Array): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const saltCopy = new Uint8Array(saltBytes.length);
  saltCopy.set(saltBytes);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltCopy,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToBase64(new Uint8Array(bits));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function emitAccountUpdated(session: FrostedAccountSession | null): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('frosthub:account_updated', {
      detail: { session },
    })
  );
}

export function getStoredFrostedAccount(): FrostedAccountSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.uid || !parsed.username || !parsed.usernameKey) {
      return null;
    }
    return parsed as FrostedAccountSession;
  } catch {
    return null;
  }
}

export function hasCompletedOnboarding(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    // Only real accounts skip the welcome. Guests (guest_* sessions) and
    // skippers (no session) see it again on every visit until they
    // create or sign into an account.
    const sess = getStoredFrostedAccount();
    return !!sess && !String(sess.uid || '').startsWith('guest_');
  } catch {
    return true;
  }
}

export function markOnboardingComplete(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {}
}

function saveLocalAccountSession(session: FrostedAccountSession): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
    localStorage.setItem('frosthub_chat_user_id', session.uid);
    localStorage.setItem('frosthub_chat_username', session.displayName || session.username);
    localStorage.setItem('frosthub_chat_usercolor', session.avatarColor);
    if (session.avatarUrl !== undefined) {
      if (session.avatarUrl) {
        localStorage.setItem('frosthub_chat_avatar_url', session.avatarUrl);
      } else {
        localStorage.removeItem('frosthub_chat_avatar_url');
      }
    }
    const prefs = session.preferences;
    if (prefs) {
      if (prefs.theme === 'light' || prefs.theme === 'dark') {
        localStorage.setItem('frosthub_theme', prefs.theme);
      }
      if (prefs.themeConfig && typeof prefs.themeConfig === 'object') {
        localStorage.setItem('frosted_theme_config', JSON.stringify(prefs.themeConfig));
      }
      if (typeof prefs.defaultTab === 'string' && prefs.defaultTab) {
        localStorage.setItem('frosthub_default_startup_tab', prefs.defaultTab);
      }
      if (Array.isArray(prefs.disabledTabs)) {
        localStorage.setItem('frosthub_disabled_tabs', JSON.stringify(prefs.disabledTabs));
      }
      if (prefs.setupCompleted) {
        localStorage.setItem('frosthub_startup_configured', 'true');
      }
    }
  } catch {}
  emitAccountUpdated(session);
}

export function clearLocalAccountSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {}
  emitAccountUpdated(null);
}

export async function checkFrostedUsernameAvailable(username: string): Promise<boolean> {
  const key = normalizeUsernameKey(username);
  if (!/^[a-z0-9_-]{2,32}$/.test(key)) return false;
  await testFirestoreAccountConnection();
  const path = `${ACCOUNTS_COLLECTION}/${key}`;
  try {
    const snap = await getDoc(doc(db, ACCOUNTS_COLLECTION, key));
    return !snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function registerFrostedAccount(
  username: string,
  password: string
): Promise<FrostedAccountSession> {
  const { cleanUsername, usernameKey } = validateAccountInputs(username, password);
  await testFirestoreAccountConnection();

  const docPath = `${ACCOUNTS_COLLECTION}/${usernameKey}`;
  const docRef = doc(db, ACCOUNTS_COLLECTION, usernameKey);

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  if (existingSnap.exists()) {
    throw new Error('That username is already taken. Try logging in instead.');
  }

  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const passwordSalt = bytesToBase64(saltBytes);
  const passwordHash = await derivePasswordHash(password, saltBytes);
  const now = Date.now();
  const uid = `fa_${usernameKey}_${now.toString(36)}`;
  const avatarColor = AVATAR_COLORS[usernameKey.charCodeAt(0) % AVATAR_COLORS.length] || '#2563eb';

  const record = {
    uid,
    username: cleanUsername,
    usernameKey,
    passwordSalt,
    passwordHash,
    avatarColor,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  try {
    await setDoc(docRef, record);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }

  const session: FrostedAccountSession = {
    uid,
    username: cleanUsername,
    usernameKey,
    avatarColor,
    createdAt: now,
    lastLoginAt: now,
  };
  saveLocalAccountSession(session);
  return session;
}

export async function loginFrostedAccount(
  username: string,
  password: string
): Promise<FrostedAccountSession> {
  const { usernameKey } = validateAccountInputs(username, password);
  await testFirestoreAccountConnection();

  const docPath = `${ACCOUNTS_COLLECTION}/${usernameKey}`;
  const docRef = doc(db, ACCOUNTS_COLLECTION, usernameKey);

  let snap;
  try {
    snap = await getDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  if (!snap.exists()) {
    throw new Error('Account not found.');
  }

  const data = snap.data() as Record<string, any>;
  if (!data?.passwordSalt || !data?.passwordHash) {
    throw new Error('Account corrupted or missing password hash.');
  }

  const candidateHash = await derivePasswordHash(password, base64ToBytes(String(data.passwordSalt)));
  if (!constantTimeEqual(candidateHash, String(data.passwordHash))) {
    throw new Error('Incorrect password. If you forgot it, click Reset below.');
  }

  const now = Date.now();
  try {
    await updateDoc(docRef, {
      lastLoginAt: now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }

  const rawPrefs = data.preferences && typeof data.preferences === 'object' ? data.preferences : {};
  const preferences: FrostedAccountPreferences = {
    theme: rawPrefs.theme === 'light' || rawPrefs.theme === 'dark' ? rawPrefs.theme : undefined,
    themeConfig: rawPrefs.themeConfig && typeof rawPrefs.themeConfig === 'object' ? rawPrefs.themeConfig : undefined,
    defaultTab: typeof rawPrefs.defaultTab === 'string' ? rawPrefs.defaultTab : undefined,
    disabledTabs: Array.isArray(rawPrefs.disabledTabs) ? rawPrefs.disabledTabs.filter((t: any) => typeof t === 'string') : undefined,
    setupCompleted: Boolean(rawPrefs.setupCompleted),
  };

  const session: FrostedAccountSession = {
    uid: String(data.uid || `fa_${usernameKey}`),
    username: String(data.username || username.trim()),
    usernameKey,
    displayName: typeof data.displayName === 'string' && data.displayName.trim() ? data.displayName.trim() : undefined,
    avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl.trim() ? data.avatarUrl.trim() : undefined,
    avatarColor: String(data.avatarColor || '#2563eb'),
    preferences,
    createdAt: Number(data.createdAt) || now,
    lastLoginAt: now,
  };
  saveLocalAccountSession(session);
  return session;
}

export async function resetFrostedPassword(
  username: string,
  newPassword: string
): Promise<FrostedAccountSession> {
  const { cleanUsername, usernameKey } = validateAccountInputs(username, newPassword);
  await testFirestoreAccountConnection();

  const docPath = `${ACCOUNTS_COLLECTION}/${usernameKey}`;
  const docRef = doc(db, ACCOUNTS_COLLECTION, usernameKey);

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const passwordSalt = bytesToBase64(saltBytes);
  const passwordHash = await derivePasswordHash(newPassword, saltBytes);
  const now = Date.now();

  if (!existingSnap || !existingSnap.exists()) {
    const uid = `fa_${usernameKey}_${now.toString(36)}`;
    const avatarColor = AVATAR_COLORS[usernameKey.charCodeAt(0) % AVATAR_COLORS.length] || '#2563eb';
    const record = {
      uid,
      username: cleanUsername,
      usernameKey,
      passwordSalt,
      passwordHash,
      avatarColor,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    try {
      await setDoc(docRef, record);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, docPath);
    }
    const session: FrostedAccountSession = {
      uid,
      username: cleanUsername,
      usernameKey,
      avatarColor,
      createdAt: now,
      lastLoginAt: now,
    };
    saveLocalAccountSession(session);
    return session;
  }

  const data = existingSnap.data() as Record<string, any>;
  try {
    await updateDoc(docRef, {
      passwordSalt,
      passwordHash,
      updatedAt: now,
      lastLoginAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }

  const session: FrostedAccountSession = {
    uid: String(data?.uid || `fa_${usernameKey}`),
    username: String(data?.username || cleanUsername),
    usernameKey,
    avatarColor: String(data?.avatarColor || '#2563eb'),
    createdAt: Number(data?.createdAt) || now,
    lastLoginAt: now,
  };
  saveLocalAccountSession(session);
  return session;
}

export function continueAsGuest(): FrostedAccountSession {
  const guestNumber = Math.floor(1000 + Math.random() * 9000);
  const session: FrostedAccountSession = {
    uid: `guest_${Date.now()}`,
    username: `Guest_${guestNumber}`,
    usernameKey: `guest_${guestNumber}`,
    avatarColor: '#0ea5e9',
    createdAt: Date.now(),
    lastLoginAt: Date.now(),
  };
  saveLocalAccountSession(session);
  return session;
}

export async function updateFrostedAccountProfile(updates: {
  displayName?: string;
  avatarUrl?: string;
  avatarColor?: string;
}): Promise<FrostedAccountSession | null> {
  const existing = getStoredFrostedAccount();
  if (!existing) return null;

  const cleanDisplayName =
    updates.displayName !== undefined ? updates.displayName.trim().slice(0, 32) : existing.displayName;
  const cleanAvatarUrl =
    updates.avatarUrl !== undefined ? updates.avatarUrl.trim() : existing.avatarUrl;
  const cleanColor = updates.avatarColor || existing.avatarColor;

  const nextSession: FrostedAccountSession = {
    ...existing,
    displayName: cleanDisplayName || existing.username,
    avatarUrl: cleanAvatarUrl ?? '',
    avatarColor: cleanColor,
  };

  saveLocalAccountSession(nextSession);

  // Best-effort sync to Firestore for real accounts so profile persists across logins
  if (!String(existing.uid || '').startsWith('guest_')) {
    try {
      const docRef = doc(db, ACCOUNTS_COLLECTION, existing.usernameKey);
      const payload: Record<string, any> = {
        displayName: nextSession.displayName,
        avatarColor: nextSession.avatarColor,
        updatedAt: Date.now(),
      };
      if (updates.avatarUrl !== undefined) {
        payload.avatarUrl = cleanAvatarUrl || '';
      }
      await updateDoc(docRef, payload);
    } catch (err) {
      console.warn('[FrostedAuth] Could not sync profile update to Firestore:', err);
    }
  }

  return nextSession;
}

export async function updateFrostedAccountPreferences(
  updates: Partial<FrostedAccountPreferences>
): Promise<FrostedAccountSession | null> {
  const existing = getStoredFrostedAccount();
  if (!existing) return null;

  const mergedPrefs: FrostedAccountPreferences = {
    ...(existing.preferences || {}),
    ...updates,
  };

  const nextSession: FrostedAccountSession = {
    ...existing,
    preferences: mergedPrefs,
  };

  saveLocalAccountSession(nextSession);

  if (!String(existing.uid || '').startsWith('guest_')) {
    try {
      const docRef = doc(db, ACCOUNTS_COLLECTION, existing.usernameKey);
      const cleanPrefs: Record<string, any> = {};
      if (mergedPrefs.theme === 'light' || mergedPrefs.theme === 'dark') cleanPrefs.theme = mergedPrefs.theme;
      if (mergedPrefs.themeConfig && typeof mergedPrefs.themeConfig === 'object') cleanPrefs.themeConfig = mergedPrefs.themeConfig;
      if (typeof mergedPrefs.defaultTab === 'string') cleanPrefs.defaultTab = mergedPrefs.defaultTab;
      if (Array.isArray(mergedPrefs.disabledTabs)) cleanPrefs.disabledTabs = mergedPrefs.disabledTabs;
      if (typeof mergedPrefs.setupCompleted === 'boolean') cleanPrefs.setupCompleted = mergedPrefs.setupCompleted;
      await updateDoc(docRef, {
        preferences: cleanPrefs,
        updatedAt: Date.now(),
      });
    } catch (err) {
      console.warn('[FrostedAuth] Could not sync preferences to Firestore:', err);
    }
  }

  return nextSession;
}

