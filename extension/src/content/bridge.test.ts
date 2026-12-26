import { DATA_CHANGED, DATA_CHANGED_ACK } from '@afk/shared/messages';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import './bridge';

const sendMessage = vi.fn();
let post: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  sendMessage.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal('chrome', { runtime: { sendMessage } });
  post = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function receive(data: unknown, init: MessageEventInit = {}) {
  window.dispatchEvent(
    new MessageEvent('message', {
      data,
      origin: window.location.origin,
      source: window,
      ...init,
    })
  );
  await new Promise((done) => setTimeout(done));
}

it('asks the worker to refresh, then confirms with the same id', async () => {
  let answer = (_: unknown) => {};
  sendMessage.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await receive({ type: DATA_CHANGED, id: 'abc' });
  expect(sendMessage).toHaveBeenCalledWith({ type: 'refresh' });
  expect(post).not.toHaveBeenCalled();

  answer({ ok: true });
  await new Promise((done) => setTimeout(done));
  expect(post).toHaveBeenCalledWith(
    { type: DATA_CHANGED_ACK, id: 'abc' },
    window.location.origin
  );
});

it('ignores messages from elsewhere or of another kind', async () => {
  const message = { type: DATA_CHANGED, id: 'abc' };
  await receive(message, { origin: 'https://evil.example' });
  await receive(message, { source: null });
  await receive({ ...message, type: DATA_CHANGED_ACK });
  await receive(null);
  expect(sendMessage).not.toHaveBeenCalled();
});

it('stays quiet when the extension was updated under an open page', async () => {
  vi.stubGlobal('chrome', { runtime: undefined });
  await receive({ type: DATA_CHANGED, id: 'abc' });
  expect(post).not.toHaveBeenCalled();
});
