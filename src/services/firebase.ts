import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User as FirebaseUser,
  type UserCredential,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

// The applet-specific settings are not FirebaseOptions. Keep them separate so
// Firebase receives only the fields it understands.
const {
  firestoreDatabaseId,
  oAuthClientId: _oAuthClientId,
  recaptchaSiteKey: _recaptchaSiteKey,
  ...firebaseConfig
} = appletConfig;

const requiredConfig: Array<keyof typeof firebaseConfig> = [
  'apiKey',
  'appId',
  'authDomain',
  'projectId',
];
const missingConfig = requiredConfig.filter((key) => !firebaseConfig[key]);

if (missingConfig.length > 0) {
  throw new Error(
    `Firebase applet configuration is missing required values: ${missingConfig.join(', ')}. ` +
      'Check firebase-applet-config.json.'
  );
}

// Reuse the default app during Vite HMR / repeated applet initialization.
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// AI Studio provisions a named Firestore database; fall back to the default
// database for local setups where no database ID is configured.
export const db = firestoreDatabaseId
  ? getFirestore(app, firestoreDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);

export const FIREBASE_AUTHORIZED_DOMAINS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

const DEFAULT_AUTH_BRIDGE_ORIGINS = [
  ((import.meta as any)?.env?.VITE_FROSTHUB_AUTH_BRIDGE_ORIGIN as string | undefined) || '',
  'https://ais-pre-xpjghmfz6xyvglakzrivwp-534577608781.us-west2.run.app',
  'https://ais-dev-xpjghmfz6xyvglakzrivwp-534577608781.us-west2.run.app',
];

export interface FrostHubGoogleProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
}

export class FrostHubAuthError extends Error {
  unauthorizedDomain?: string;
  canRetryBridge?: boolean;

  constructor(message: string, opts?: { unauthorizedDomain?: string; canRetryBridge?: boolean }) {
    super(message);
    this.name = 'FrostHubAuthError';
    this.unauthorizedDomain = opts?.unauthorizedDomain;
    this.canRetryBridge = opts?.canRetryBridge;
  }
}

export function extractGoogleProfile(user: FirebaseUser | null): FrostHubGoogleProfile | null {
  if (!user || user.isAnonymous) return null;
  const email = user.email || user.providerData?.find((p) => p?.email)?.email || '';
  const displayName =
    user.displayName ||
    user.providerData?.find((p) => p?.displayName)?.displayName ||
    (email ? email.split('@')[0] : 'FrostHub User');
  const photoURL = user.photoURL || user.providerData?.find((p) => p?.photoURL)?.photoURL || '';
  return {
    uid: user.uid,
    email,
    displayName,
    photoURL,
  };
}

/**
 * Configures Google OAuth provider for FrostHub without any hosted-domain (hd) restriction,
 * allowing any Google account (personal @gmail.com, @bcpss.org, or any Google Workspace account).
 */
export function createFrostHubGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope('profile');
  provider.addScope('email');
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

export function isAuthBridgePopup(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('frosthub_auth_bridge') === '1';
  } catch {
    return false;
  }
}

export function getAuthorizedBridgeOrigins(): string[] {
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of DEFAULT_AUTH_BRIDGE_ORIGINS) {
    const cleaned = String(raw || '').trim().replace(/\/+$/, '');
    if (!cleaned || cleaned === currentOrigin) continue;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
        continue;
      }
      if (!seen.has(parsed.origin)) {
        seen.add(parsed.origin);
        out.push(parsed.origin);
      }
    } catch {}
  }
  return out;
}

function getBridgeCacheKey(): string {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  return `frosted_auth_bridge_needed:${host}`;
}

function markHostNeedsBridge(needed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (needed) {
      sessionStorage.setItem(getBridgeCacheKey(), '1');
    } else {
      sessionStorage.removeItem(getBridgeCacheKey());
    }
  } catch {}
}

export async function consumeFrostHubRedirectSignIn(): Promise<FrostHubGoogleProfile | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user || result.user.isAnonymous) return null;
    return extractGoogleProfile(result.user);
  } catch {
    return null;
  }
}

export function notifyAuthBridgeReady(): void {
  if (typeof window === 'undefined' || !window.opener) return;
  try {
    const params = new URLSearchParams(window.location.search);
    const targetOriginRaw = params.get('targetOrigin') || '';
    const parsed = new URL(targetOriginRaw);
    if (
      parsed.protocol === 'https:' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      window.opener.postMessage({ type: 'FROSTHUB_AUTH_BRIDGE_READY' }, parsed.origin);
    }
  } catch {}
}

export async function completeAuthBridgePopup(): Promise<void> {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const targetOriginRaw = params.get('targetOrigin') || '';
  let targetOrigin = '';
  try {
    const parsed = new URL(targetOriginRaw);
    if (
      parsed.protocol === 'https:' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      targetOrigin = parsed.origin;
    }
  } catch {}

  if (!targetOrigin || !window.opener) {
    throw new Error('Missing opener window or valid target origin for Frosted sign-in.');
  }

  try {
    window.opener.postMessage({ type: 'FROSTHUB_AUTH_BRIDGE_READY' }, targetOrigin);
  } catch {}

  const provider = createFrostHubGoogleProvider();
  let result: UserCredential;
  try {
    result = await signInWithPopup(auth, provider);
  } catch (err: any) {
    const code = String(err?.code || '');
    // If browser blocked the auto-triggered popup inside the bridge, let the user click Continue with Google
    if (code === 'auth/popup-blocked') {
      throw new Error('Click "Continue with Google" below to open the Google sign-in window.');
    }
    try {
      window.opener.postMessage(
        {
          type: 'FROSTHUB_GOOGLE_AUTH_RESULT',
          ok: false,
          code,
          error: err?.message || 'Google Sign-In failed inside Frosted bridge.',
        },
        targetOrigin
      );
    } catch {}
    throw err;
  }

  const cred = GoogleAuthProvider.credentialFromResult(result);
  const idToken = cred?.idToken || '';
  const accessToken = cred?.accessToken || '';

  if (!idToken && !accessToken) {
    throw new Error('Google did not return an authentication token.');
  }

  window.opener.postMessage(
    {
      type: 'FROSTHUB_GOOGLE_AUTH_RESULT',
      ok: true,
      idToken,
      accessToken,
    },
    targetOrigin
  );
  window.close();
}

export async function signInViaAuthorizedBridge(bridgeOrigin?: string): Promise<FrostHubGoogleProfile> {
  if (typeof window === 'undefined') {
    throw new FrostHubAuthError('Google Sign-In is only available in the browser.');
  }
  const origins = bridgeOrigin ? [bridgeOrigin] : getAuthorizedBridgeOrigins();
  const selectedOrigin = origins[0];
  const currentHost = window.location.hostname;

  if (!selectedOrigin) {
    throw new FrostHubAuthError(
      `Domain "${currentHost}" must be added to Firebase Authorized Domains to use Google Sign-In.`,
      { unauthorizedDomain: currentHost }
    );
  }

  const bridgeUrl = `${selectedOrigin}/?frosthub_auth_bridge=1&targetOrigin=${encodeURIComponent(
    window.location.origin
  )}`;

  const width = 500;
  const height = 640;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const popup = window.open(
    bridgeUrl,
    'frosthub_google_auth_bridge',
    `popup=yes,width=${width},height=${height},left=${left},top=${top}`
  );

  if (!popup) {
    throw new FrostHubAuthError(
      `Domain "${currentHost}" needs Firebase Authorized Domains or popup permission for the FrostHub sign-in bridge.`,
      { unauthorizedDomain: currentHost, canRetryBridge: true }
    );
  }

  const tokens = await new Promise<{ idToken?: string; accessToken?: string }>((resolve, reject) => {
    let settled = false;
    let bridgeReady = false;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(closedTimer);
      window.clearTimeout(readyTimer);
      window.clearTimeout(timeoutTimer);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== selectedOrigin) return;
      const data = event.data;
      if (!data) return;

      if (data.type === 'FROSTHUB_AUTH_BRIDGE_READY') {
        bridgeReady = true;
        window.clearTimeout(readyTimer);
        return;
      }

      if (data.type !== 'FROSTHUB_GOOGLE_AUTH_RESULT') return;
      if (settled) return;
      settled = true;
      cleanup();
      try {
        popup.close();
      } catch {}

      if (data.ok && (data.idToken || data.accessToken)) {
        resolve({ idToken: data.idToken, accessToken: data.accessToken });
      } else {
        reject(
          new FrostHubAuthError(
            data.error || `Domain "${currentHost}" could not finish Google Sign-In.`,
            { unauthorizedDomain: currentHost, canRetryBridge: true }
          )
        );
      }
    };

    const readyTimer = window.setTimeout(() => {
      if (!settled && !bridgeReady) {
        settled = true;
        cleanup();
        markHostNeedsBridge(false);
        try {
          popup.close();
        } catch {}
        reject(
          new FrostHubAuthError(
            `Add "${currentHost}" to Firebase Authorized Domains to use Google Sign-In directly on Cloudflare.`,
            { unauthorizedDomain: currentHost, canRetryBridge: true }
          )
        );
      }
    }, 5000);

    const closedTimer = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        reject(new FrostHubAuthError('Sign-in window was closed before completing.'));
      }
    }, 350);

    const timeoutTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        try {
          popup.close();
        } catch {}
        reject(
          new FrostHubAuthError(
            `Google Sign-In bridge timed out for "${currentHost}". Add this domain to Firebase Authorized Domains or try again.`,
            { unauthorizedDomain: currentHost, canRetryBridge: true }
          )
        );
      }
    }, 120_000);

    window.addEventListener('message', onMessage);
  });

  const oauthCred = GoogleAuthProvider.credential(tokens.idToken || null, tokens.accessToken || null);
  const credential = await signInWithCredential(auth, oauthCred);
  const profile = extractGoogleProfile(credential.user);
  if (!profile) {
    throw new FrostHubAuthError('Could not load Google account details.');
  }
  return profile;
}

export async function signInToFrostHubWithGoogle(options?: {
  forceBridge?: boolean;
}): Promise<FrostHubGoogleProfile> {
  if (options?.forceBridge) {
    return await signInViaAuthorizedBridge();
  }

  return await signInDirectPopup();
}

async function signInDirectPopup(): Promise<FrostHubGoogleProfile> {
  const provider = createFrostHubGoogleProvider();
  try {
    const credential = await signInWithPopup(auth, provider);
    markHostNeedsBridge(false);
    const profile = extractGoogleProfile(credential.user);
    if (!profile) {
      throw new FrostHubAuthError('Could not load Google account details.');
    }
    return profile;
  } catch (err: any) {
    const code = String(err?.code || '');
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
    const isTopWindow = typeof window !== 'undefined' && window.self === window.top;

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new FrostHubAuthError('Sign-in popup was closed before completing.');
    }
    if (code === 'auth/popup-blocked') {
      if (isTopWindow) {
        try {
          await signInWithRedirect(auth, provider);
          throw new FrostHubAuthError('Redirecting to Google Sign-In...');
        } catch (redirectErr: any) {
          if (String(redirectErr?.code || '') === 'auth/unauthorized-domain') {
            markHostNeedsBridge(true);
            return signInViaAuthorizedBridge();
          }
          throw new FrostHubAuthError(
            'Your browser blocked the Google sign-in popup. Allow popups for Frosted and try again.'
          );
        }
      }
      throw new FrostHubAuthError(
        'Your browser blocked the Google sign-in popup. Allow popups for Frosted and try again.'
      );
    }
    if (code === 'auth/unauthorized-domain') {
      markHostNeedsBridge(true);
      try {
        return await signInViaAuthorizedBridge();
      } catch (bridgeErr: any) {
        if (bridgeErr instanceof FrostHubAuthError) throw bridgeErr;
        throw new FrostHubAuthError(
          `Add "${currentHost}" to Firebase Authorized Domains to use Google Sign-In on Cloudflare.`,
          { unauthorizedDomain: currentHost, canRetryBridge: true }
        );
      }
    }
    if (code === 'auth/operation-not-allowed') {
      throw new FrostHubAuthError('Google Sign-In is not enabled in the Firebase project yet.');
    }
    if (err instanceof FrostHubAuthError) throw err;
    throw new FrostHubAuthError(err?.message || 'Google Sign-In failed. Please try again.');
  }
}

export async function signOutFromFrostHub(): Promise<void> {
  await signOut(auth);
}
