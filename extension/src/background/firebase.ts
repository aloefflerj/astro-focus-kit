import { createDb, loadSnapshot as load, type Snapshot } from '@afk/shared';
import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth/web-extension';
import { SessionEndedError } from './controller';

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

export const signOut = () => firebaseSignOut(auth);

export async function loadSnapshot(uid: string, now: Date): Promise<Snapshot> {
  await auth.authStateReady();
  if (auth.currentUser?.uid !== uid) throw new SessionEndedError();
  return load(db, uid, now);
}
