import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import type { NewsDesk } from './news';
import type { Person } from './person';

export interface FirebaseEnv {
  USE_EMULATORS: string;
  FIREBASE_API_KEY: string;
  FIREBASE_PROJECT_ID: string;
}

export interface GoogleEnv {
  USE_EMULATORS: string;
  WEB_BASE_URL: string;
  /** Both are empty until the calendar is set up; see docs/deploy-setup.md. */
  GOOGLE_CALENDAR_CLIENT_ID: string;
  GOOGLE_CALENDAR_CLIENT_SECRET?: string;
}

export interface PushEnv {
  USE_EMULATORS: string;
  WEB_BASE_URL: string;
  /** From connector/dev/makePushKey.mjs. */
  PUSH_PRIVATE_KEY?: string;
}

export interface Env extends FirebaseEnv, GoogleEnv, PushEnv {
  PEOPLE: DurableObjectNamespace<Person>;
  NEWS: DurableObjectNamespace<NewsDesk>;
  OAUTH_KV: KVNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
}

/** What is kept, encrypted, for each time Claude was connected. */
export interface Connection {
  uid: string;
  refreshToken: string;
  timeZone: string;
}
