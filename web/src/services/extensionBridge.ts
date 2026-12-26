import { BridgeMessage, DATA_CHANGED, DATA_CHANGED_ACK } from '@afk/shared';

/**
 * Tells the extension that tasks, sites or the timer changed, so it can update its copy.
 * Finishes when the extension has done so, or after the timeout if it is not installed.
 */
export function notifyExtension(timeoutMs = 2000): Promise<void> {
    return new Promise(resolve => {
        const id = crypto.randomUUID();

        const finish = () => {
            clearTimeout(timer);
            window.removeEventListener('message', onMessage);
            resolve();
        };
        const onMessage = (event: MessageEvent<BridgeMessage | null>) => {
            if (event.source !== window) return;
            if (event.origin !== window.location.origin) return;
            if (event.data?.type !== DATA_CHANGED_ACK || event.data.id !== id) return;
            finish();
        };

        const timer = setTimeout(finish, timeoutMs);
        window.addEventListener('message', onMessage);
        const message: BridgeMessage = { type: DATA_CHANGED, id };
        window.postMessage(message, window.location.origin);
    });
}
