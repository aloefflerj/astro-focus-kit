import type { Db } from '@afk/shared';
import type { FirebaseEnv } from './env';
import { openDb } from './firestoreLite';

/** The sign-in was revoked, for example by a new password. */
export class SignedOutError extends Error {}

const REVOKED =
  /TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_DISABLED|USER_NOT_FOUND/;

export interface Session {
  uid: string;
  idToken: string;
}

export async function signIn(
  env: FirebaseEnv,
  refreshToken: string
): Promise<Session> {
  const host =
    env.USE_EMULATORS === 'true'
      ? 'http://127.0.0.1:9099/securetoken.googleapis.com'
      : 'https://securetoken.googleapis.com';
  const response = await fetch(
    `${host}/v1/token?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
    {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    }
  );
  if (!response.ok) {
    if (REVOKED.test(await response.text())) throw new SignedOutError();
    throw new Error(`Firebase answered ${response.status} to the sign-in`);
  }
  const body = (await response.json()) as { user_id: string; id_token: string };
  return { uid: body.user_id, idToken: body.id_token };
}

/** The uid of whoever has this ID token, or null when it isn't valid any more. */
export async function whoIs(
  env: FirebaseEnv,
  idToken: string
): Promise<string | null> {
  const host =
    env.USE_EMULATORS === 'true'
      ? 'http://127.0.0.1:9099/identitytoolkit.googleapis.com'
      : 'https://identitytoolkit.googleapis.com';
  const response = await fetch(
    `${host}/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (response.status === 400) return null;
  if (!response.ok)
    throw new Error(`Firebase answered ${response.status} to the lookup`);
  const { users } = (await response.json()) as {
    users?: { localId: string }[];
  };
  return users?.[0]?.localId ?? null;
}

/** A database that sends everything as this user. */
export const dbFor = (env: FirebaseEnv, { idToken }: Session): Db =>
  openDb(
    env.USE_EMULATORS === 'true'
      ? 'http://127.0.0.1:8080'
      : 'https://firestore.googleapis.com',
    env.FIREBASE_PROJECT_ID,
    idToken
  ) as unknown as Db; // see firestoreLite.ts
