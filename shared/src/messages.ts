import type { Snapshot } from './types';

/** Sent between the web app and the extension's content script with window.postMessage. */
export const DATA_CHANGED = 'afk:data-changed';
export const DATA_CHANGED_ACK = 'afk:data-changed-ack';

export interface BridgeMessage {
  type: typeof DATA_CHANGED | typeof DATA_CHANGED_ACK;
  id: string;
}

/** Sent to the extension's background worker by its popup and content script. */
export type WorkerRequest =
  | { type: 'sign-in'; email: string; password: string }
  | { type: 'sign-in-google' }
  | { type: 'sign-out' }
  | { type: 'refresh' };

export type WorkerResponse =
  | { ok: true }
  | {
      ok: false;
      error: 'invalid-credentials' | 'network' | 'cancelled' | 'unknown';
    };

/** Kept in chrome.storage.local under STATE_KEY. */
export interface ExtensionState {
  uid: string | null;
  email: string | null;
  snapshot: Snapshot | null;
}

export const STATE_KEY = 'state';
export const SIGNED_OUT: ExtensionState = {
  uid: null,
  email: null,
  snapshot: null,
};
