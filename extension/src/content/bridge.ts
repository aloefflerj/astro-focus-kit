import {
  DATA_CHANGED,
  DATA_CHANGED_ACK,
  type BridgeMessage,
} from '@afk/shared/messages';

// Runs only on the web app's own pages. Passes its "data changed" messages to the worker.
window.addEventListener(
  'message',
  async (event: MessageEvent<BridgeMessage | null>) => {
    if (event.source !== window || event.origin !== window.location.origin)
      return;
    if (event.data?.type !== DATA_CHANGED) return;

    const { id } = event.data;
    try {
      await chrome.runtime.sendMessage({ type: 'refresh' });
    } catch {
      // The extension was updated or removed while this page stayed open
      return;
    }
    const ack: BridgeMessage = { type: DATA_CHANGED_ACK, id };
    window.postMessage(ack, window.location.origin);
  }
);
