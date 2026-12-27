import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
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

function createFirestoreInstance(): Firestore {
  const settings = {
    // Prevents 10s WebChannel streaming hangs inside sandboxed iframes,
    // reverse proxies, and restricted Wi-Fi networks.
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  };
  try {
    return firestoreDatabaseId
      ? initializeFirestore(app, settings, firestoreDatabaseId)
      : initializeFirestore(app, settings);
  } catch {
    // Already initialized (e.g. during HMR or repeated module evaluation).
    return firestoreDatabaseId
      ? getFirestore(app, firestoreDatabaseId)
      : getFirestore(app);
  }
}

// AI Studio provisions a named Firestore database; fall back to the default
// database for local setups where no database ID is configured.
export const db = createFirestoreInstance();
export const auth = getAuth(app);

let connectionCheckPromise: Promise<boolean> | null = null;

/**
 * Shared startup connectivity probe so multiple services do not fire
 * duplicate getDocFromServer requests at boot.
 */
export function testFirestoreConnection(): Promise<boolean> {
  if (connectionCheckPromise) return connectionCheckPromise;

  connectionCheckPromise = (async () => {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      const message = error instanceof Error ? error.message : String(error);

      // A missing sentinel document or permission check still proves the backend responded.
      if (code === 'not-found' || code === 'permission-denied') {
        return true;
      }

      if (code === 'unavailable' || message.toLowerCase().includes('the client is offline')) {
        console.warn(
          '[Firebase] Cloud Firestore is temporarily unreachable; continuing in offline/local mode until reconnected.'
        );
        return false;
      }

      console.warn('[Firebase] Connection check warning:', message);
      return false;
    }
  })();

  return connectionCheckPromise;
}
