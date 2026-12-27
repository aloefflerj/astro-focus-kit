import {
  createDb,
  loadProfilePart as loadPart,
  loadSnapshot as load,
  type ProfilePart,
  type Snapshot,
} from '@afk/shared';
import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  OAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth/web-extension';
import { SessionEndedError } from './controller';
import { requestGoogleToken } from './google';

const useEmulators = import.meta.env.VITE_USE_EMULATORS === 'true';

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});

const auth = getAuth(app);
if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}
const db = createDb(app, useEmulators);

export async function signIn(email: string, password: string) {
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  return { uid: user.uid, email: user.email ?? email };
}

export async function signInWithGoogle() {
  const { idToken, rawNonce } = await requestGoogleToken({
    launch: (url) =>
      chrome.identity.launchWebAuthFlow({ url, interactive: true }),
    redirectUrl: chrome.identity.getRedirectURL(),
    clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID,
  });
  const credential = new OAuthProvider('google.com').credential({
    idToken,
    rawNonce,
  });
  const { user } = await signInWithCredential(auth, credential);
  return { uid: user.uid, email: user.email ?? '' };
}

export const signOut = () => firebaseSignOut(auth);

async function requireSession(uid: string) {
  await auth.authStateReady();
  if (auth.currentUser?.uid !== uid) throw new SessionEndedError();
}

export async function loadProfilePart(
  uid: string
): Promise<ProfilePart | null> {
  await requireSession(uid);
  return loadPart(db, uid);
}

export async function loadSnapshot(uid: string, now: Date): Promise<Snapshot> {
  await requireSession(uid);
  return load(db, uid, now);
}
