import { beforeEach, describe, expect, it, vi } from 'vitest';
import { publishExtension } from './publish-extension.mjs';

const API = 'https://chromewebstore.googleapis.com';
const ITEM = 'publishers/P/items/I';
const zip = Buffer.from('zip');

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status });
let fetch;
let sleep;
const publish = () =>
  publishExtension({
    fetch,
    sleep,
    token: 'secret',
    publisherId: 'P',
    itemId: 'I',
    zip,
  });
const calls = () =>
  fetch.mock.calls.map(([url, { method }]) => `${method} ${url}`);

beforeEach(() => {
  fetch = vi.fn();
  sleep = vi.fn(async () => {});
});

it('uploads the package and submits it', async () => {
  fetch
    .mockResolvedValueOnce(json({ uploadState: 'SUCCEEDED' }))
    .mockResolvedValueOnce(json({ state: 'PENDING_REVIEW' }));

  expect(await publish()).toEqual({ state: 'PENDING_REVIEW' });
  expect(calls()).toEqual([
    `POST ${API}/upload/v2/${ITEM}:upload`,
    `POST ${API}/v2/${ITEM}:publish`,
  ]);
  expect(fetch.mock.calls[0][1]).toMatchObject({
    body: zip,
    headers: { Authorization: 'Bearer secret' },
  });
});

it.each(['IN_PROGRESS', 'UPLOAD_IN_PROGRESS'])(
  'waits while the upload is %s',
  async (state) => {
    fetch
      .mockResolvedValueOnce(json({ uploadState: state }))
      .mockResolvedValueOnce(json({ lastAsyncUploadState: state }))
      .mockResolvedValueOnce(json({ lastAsyncUploadState: 'SUCCEEDED' }))
      .mockResolvedValueOnce(json({ state: 'PENDING_REVIEW' }));

    await publish();
    expect(calls().slice(1, 3)).toEqual([
      `GET ${API}/v2/${ITEM}:fetchStatus`,
      `GET ${API}/v2/${ITEM}:fetchStatus`,
    ]);
    expect(sleep.mock.calls).toEqual([[5000], [5000]]);
  }
);

describe('does not submit when', () => {
  const fails = async (message) => {
    const error = await publish().catch((reason) => reason);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain(message);
    expect(error.message).not.toContain('secret');
    expect(calls().some((call) => call.endsWith(':publish'))).toBe(false);
  };

  it('the upload failed', async () => {
    fetch.mockResolvedValueOnce(
      json({ uploadState: 'FAILED', reason: 'bad manifest' })
    );
    await fails('bad manifest');
  });

  it('the upload fails while waiting', async () => {
    fetch
      .mockResolvedValueOnce(json({ uploadState: 'IN_PROGRESS' }))
      .mockResolvedValueOnce(json({ lastAsyncUploadState: 'FAILED' }));
    await fails('FAILED');
  });

  it('the store refuses the request', async () => {
    fetch.mockResolvedValueOnce(json({ error: 'version must be higher' }, 400));
    await fails('version must be higher');
  });

  it('the upload takes more than 5 minutes', async () => {
    fetch.mockImplementation(async () =>
      json({ uploadState: 'IN_PROGRESS', lastAsyncUploadState: 'IN_PROGRESS' })
    );
    await fails('5 minutes');
    expect(sleep).toHaveBeenCalledTimes(60);
  });
});

it('fails when submitting is refused', async () => {
  fetch
    .mockResolvedValueOnce(json({ uploadState: 'SUCCEEDED' }))
    .mockResolvedValueOnce(json({ error: 'already in review' }, 409));
  await expect(publish()).rejects.toThrow('already in review');
});
