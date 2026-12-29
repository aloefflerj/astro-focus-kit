import { beforeEach, expect, it, vi } from 'vitest';
import { NewsKeeper } from './newsKeeper';
import type { Source } from './newsSources';

const HOUR = 60 * 60_000;
const START = Date.UTC(2026, 11, 28, 12);
const sources: Source[] = [
  { name: 'One', column: 'ai', format: 'feed', url: 'https://one.example' },
  { name: 'Two', column: 'ai', format: 'feed', url: 'https://two.example' },
  {
    name: 'Three',
    column: 'tech',
    format: 'feed',
    url: 'https://three.example',
  },
];
const feed = (name: string, hoursAgo: number[]) =>
  hoursAgo
    .map(
      (
        hours
      ) => `<item><title>${name} ${hours}</title><link>https://x.example/${hours}</link>
        <pubDate>${new Date(START - hours * HOUR).toISOString()}</pubDate></item>`
    )
    .join('');

let now: number;
let saved: Map<string, unknown>;
const fetchMock = vi.fn();
const storage = {
  get: async (key: string) => structuredClone(saved.get(key)),
  put: async (key: string, value: unknown) =>
    void saved.set(key, structuredClone(value)),
};
const keeper = () =>
  new NewsKeeper(
    storage as unknown as DurableObjectStorage,
    sources,
    () => now
  );
const titles = async (one = keeper()) =>
  (await one.latest()).columns.ai.map(({ title }) => title);

beforeEach(() => {
  now = START;
  saved = new Map();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes('one')) return new Response(feed('One', [1, 3, 5]));
    if (url.includes('two')) return new Response(feed('Two', [2, 400]));
    return new Response(feed('Three', [1]));
  });
});

it('has the newest first, at most two from each source, none too old', async () => {
  const news = await keeper().latest();
  expect(news.readAt).toBe(START);
  expect(news.columns.ai.map(({ title }) => title)).toEqual([
    'One 1',
    'Two 2',
    'One 3',
  ]);
  expect(news.columns.ai[0]).toEqual({
    title: 'One 1',
    url: 'https://x.example/1',
    source: 'One',
    at: START - HOUR,
  });
  expect(news.columns.tech).toHaveLength(1);
  expect(news.columns.people).toEqual([]);
});

it('reads the sources once an hour, for everyone', async () => {
  const one = keeper();
  await Promise.all([one.latest(), one.latest()]);
  now += HOUR - 1;
  await keeper().latest(); // as after the server forgot it
  expect(fetchMock).toHaveBeenCalledTimes(3);
  now += 1;
  await one.latest();
  expect(fetchMock).toHaveBeenCalledTimes(6);
});

it('keeps the last news of a source that fails', async () => {
  await keeper().latest();
  now += HOUR;
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes('one')) throw new Error('offline');
    if (url.includes('two'))
      return new Response('<html>Sorry', { status: 200 });
    return new Response('no', { status: 503 });
  });
  const news = await keeper().latest();
  expect(news.columns.ai).toHaveLength(3);
  expect(news.columns.tech).toHaveLength(1);
  expect(news.readAt).toBe(START);
});

it('waits an hour also when nothing answers', async () => {
  fetchMock.mockRejectedValue(new Error('offline'));
  expect((await keeper().latest()).readAt).toBeNull();
  await keeper().latest();
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it('reads only the start of a long feed', async () => {
  let sent = 0;
  const cancelled = vi.fn();
  const endless = () =>
    new ReadableStream({
      pull(controller) {
        sent += 16_384;
        const text = sent === 16_384 ? feed('One', [1]) : 'x';
        controller.enqueue(new TextEncoder().encode(text.padEnd(16_384, ' ')));
      },
      cancel: cancelled,
    });
  fetchMock.mockImplementation(async (url: string) =>
    url.includes('one') ? new Response(endless()) : new Response('')
  );
  expect(await titles()).toEqual(['One 1']);
  expect(cancelled).toHaveBeenCalled();
  expect(sent).toBeLessThan(150_000);
});

it('gives up on a source that takes too long', async () => {
  vi.useFakeTimers();
  try {
    fetchMock.mockImplementation((url: string, { signal }: RequestInit) =>
      url.includes('one')
        ? new Promise((_, fail) =>
            signal!.addEventListener('abort', () => fail(signal!.reason))
          )
        : Promise.resolve(new Response(feed('Two', [2])))
    );
    const waiting = titles();
    await vi.advanceTimersByTimeAsync(8_000);
    expect(await waiting).toEqual(['Two 2']);
  } finally {
    vi.useRealTimers();
  }
});

it('has one post from each person', async () => {
  const people = ['Ana', 'Bia'].map((name): Source => ({
    name,
    column: 'people',
    format: 'feed',
    url: `https://${name}.example`,
  }));
  fetchMock.mockImplementation(
    async (url: string) =>
      new Response(feed(url, url.includes('Ana') ? [1, 2] : [3, 4]))
  );
  const news = await new NewsKeeper(
    storage as unknown as DurableObjectStorage,
    people,
    () => now
  ).latest();
  expect(news.columns.people.map(({ source }) => source)).toEqual([
    'Ana',
    'Bia',
  ]);
});

it('lets go of an answer that it will not read', async () => {
  const cancelled = vi.fn();
  fetchMock.mockImplementation(
    async () =>
      new Response(new ReadableStream({ cancel: cancelled }), { status: 403 })
  );
  await keeper().latest();
  expect(cancelled).toHaveBeenCalledTimes(3);
});

it('never says that something will be published', async () => {
  fetchMock.mockImplementation(async () => new Response(feed('Early', [-5])));
  const { columns } = await keeper().latest();
  expect(columns.tech.map(({ at }) => at)).toEqual([START]);
});
