// The web app and the connector load this file, and the extension doesn't:
// scripts/extension-changed.mjs counts on it

/** Times are HH:MM, and empty ones are off. */
export interface ReminderSettings {
  timeZone: string;
  morning: string;
  routines: boolean;
  evening: string;
  /** To tick and log what was done. It comes even when nothing is left. */
  review: string;
  events: boolean;
  /** Leaves names out, because others can see a locked screen. */
  hideDetails: boolean;
}

export const DEFAULT_REMINDERS: Omit<ReminderSettings, 'timeZone'> = {
  morning: '08:00',
  routines: true,
  evening: '20:00',
  review: '',
  events: false,
  hideDetails: false,
};

/** Where a browser gets its notifications, as in PushSubscription.toJSON(). */
export interface Device {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface NotificationStatus {
  /** False when the server has no key to send with. */
  available: boolean;
  publicKey: string;
  settings: ReminderSettings | null;
  /** The endpoints of the devices that are on. */
  devices: string[];
}

/** What web/public/sw.js shows. */
export interface PushMessage {
  title: string;
  body: string;
  /** A newer one with the same tag takes its place. */
  tag: string;
  url: string;
}
