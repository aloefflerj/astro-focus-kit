import { DATA_CHANGED, DATA_CHANGED_ACK } from '@afk/shared';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { notifyExtension } from './extensionBridge';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
});

function start() {
    const post = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const done = vi.fn();
    void notifyExtension().then(done);
    const [message, origin] = post.mock.calls[0] as unknown as [
        { type: string; id: string },
        string
    ];
    return { message, origin, done };
}

const receive = (data: unknown, init: MessageEventInit = {}) =>
    window.dispatchEvent(
        new MessageEvent('message', {
            data,
            origin: window.location.origin,
            source: window,
            ...init,
        })
    );

it('announces the change to its own origin only', () => {
    const { message, origin } = start();
    expect(message.type).toBe(DATA_CHANGED);
    expect(origin).toBe(window.location.origin);
});

it('finishes when the extension answers', async () => {
    const { message, done } = start();
    receive({ type: DATA_CHANGED_ACK, id: message.id });
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalled();
});

it('ignores answers that are not for it', async () => {
    const { message, done } = start();
    const ack = { type: DATA_CHANGED_ACK, id: message.id };
    receive({ ...ack, id: 'other' });
    receive(ack, { origin: 'https://evil.example' });
    receive(ack, { source: null });
    receive({ type: DATA_CHANGED, id: message.id });
    receive(null);
    await vi.advanceTimersByTimeAsync(1999);
    expect(done).not.toHaveBeenCalled();
});

it('gives up after 2 seconds when there is no extension', async () => {
    const { done } = start();
    await vi.advanceTimersByTimeAsync(2000);
    expect(done).toHaveBeenCalled();
});
