import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider';

export interface FirebaseEnv {
  USE_EMULATORS: string;
  FIREBASE_API_KEY: string;
  FIREBASE_PROJECT_ID: string;
}

export interface Env extends FirebaseEnv {
  WEB_BASE_URL: string;
  OAUTH_KV: KVNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
}

/** What is kept, encrypted, for each time Claude was connected. */
export interface Connection {
  uid: string;
  refreshToken: string;
  timeZone: string;
}
