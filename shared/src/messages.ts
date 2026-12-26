/** Sent between the web app and the extension's content script with window.postMessage. */
export const DATA_CHANGED = 'afk:data-changed';
export const DATA_CHANGED_ACK = 'afk:data-changed-ack';

export interface BridgeMessage {
  type: typeof DATA_CHANGED | typeof DATA_CHANGED_ACK;
  id: string;
}
