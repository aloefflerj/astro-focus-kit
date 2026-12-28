import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fakeGoogle.mjs';
import { CalendarKeeper, type Storage } from './calendar';
import type { GoogleEnv } from './env';

const env: GoogleEnv = {
  USE_EMULATORS: 'true',
  WEB_BASE_URL: 'https://astro.example',
  GOOGLE_CALENDAR_CLIENT_ID: 'demo',
};
const fake = createFakeGoogle();
const server: Server = fake.server;
const realFetch = globalThis.fetch;
const midnight = new Date().setHours(0, 0, 0, 0);
const DAY = 86_400_000;

let port: number;
let stored: Map<string, unknown>;
let storage: Storage;
let keeper: CalendarKeeper;

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as { port: number }).port;
});
afterAll(() => {
  server.close();
});
beforeEach(() => {
  // Another port than in development, which may be running
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
    realFetch(url.replace(':9098', `:${port}`), init)
  );
  stored = new Map();
  storage = {
    get: async <T>(key: string) => stored.get(key) as T | undefined,
    put: async (key, value) => void stored.set(key, value),
    delete: async (key) => stored.delete(key),
  };
  keeper = new CalendarKeeper(storage, env);
});

/** What the person does at Google. */
async function allow(change: (url: URL) => void = () => undefined) {
  const url = new URL((await keeper.status()).connectUrl);
  change(url);
  const page = await (await fetch(url.href)).text();
  return /[?&;]code=([\w-]+)/.exec(page)![1];
}
const connect = async () => keeper.connect(await allow());
const titles = async () =>
  (await keeper.events(midnight, midnight + DAY))?.map(({ title }) => title);

it('has nothing before it is connected', async () => {
  expect(await keeper.events(midnight, midnight + DAY)).toBeNull();
  const status = await keeper.status();
  expect(status).toMatchObject({
    available: true,
    connected: false,
    ended: false,
    calendars: [],
  });
  const asked = new URL(status.connectUrl).searchParams;
  expect(asked.get('redirect_uri')).toBe(
    'https://astro.example/connect-calendar'
  );
  for (const scope of asked.get('scope')!.split(' '))
    expect(scope).toMatch(/\.readonly$/);
});

it('is not offered without its keys', async () => {
  const none = new CalendarKeeper(storage, { ...env, USE_EMULATORS: 'false' });
  expect(await none.status()).toMatchObject({
    available: false,
    connectUrl: '',
  });
  expect(await none.events(0, 1)).toBeNull();
});

it('shows what Google Calendar shows, once and without what was declined', async () => {
  expect(await connect()).toBe('connected');
  expect((await titles())!.sort()).toEqual([
    'Dentist',
    'Lunch with Bia',
    "Mom's birthday",
    'Team meeting',
    'Therapy',
  ]);
  expect(await keeper.status()).toMatchObject({
    connected: true,
    calendars: [
      { name: 'Ana', shown: true },
      { name: 'Family', shown: true },
      { name: 'Holidays', shown: false },
    ],
  });
});

it('knows which events are the same one again, without saying which', async () => {
  await connect();
  const from = new Date().setHours(0, 0, 0, 0);
  const all = (await keeper.events(from, from + 9 * 24 * 3_600_000))!;
  const seriesOf = (name: string) =>
    all.filter(({ title }) => title === name).map(({ series }) => series);
  const [first, next] = seriesOf('Therapy');
  expect(first).toMatch(/^[0-9a-f]{40}$/);
  expect(next).toBe(first);
  expect(seriesOf('Dentist')).not.toContain(first);
  const repeating = all.filter(({ repeats }) => repeats);
  expect(repeating.map(({ title }) => title)).toEqual(['Therapy', 'Therapy']);
});

it('shows only the chosen calendars', async () => {
  await connect();
  await keeper.show(['family#1', 'of someone else']);
  expect((await titles())!.sort()).toEqual([
    'Lunch with Bia',
    "Mom's birthday",
  ]);
  await keeper.show([]);
  expect(await titles()).toEqual([]);
});

it('keeps the access encrypted, and only for the right secret', async () => {
  await connect();
  const kept = stored.get('calendar') as {
    refreshToken: { data: ArrayBuffer };
  };
  const text = new TextDecoder().decode(kept.refreshToken.data);
  expect(text).not.toContain('refresh');

  const other = new CalendarKeeper(storage, {
    ...env,
    USE_EMULATORS: 'false',
    GOOGLE_CALENDAR_CLIENT_SECRET: 'another',
  });
  expect(await other.events(0, 1)).toBeNull();
  expect(stored.has('calendar')).toBe(false);
});

it('refuses access without all of what it needs, and gives it back', async () => {
  const code = await allow((url) =>
    url.searchParams.set('scope', url.searchParams.get('scope')!.split(' ')[0])
  );
  expect(await keeper.connect(code)).toBe('missing-scope');
  expect(stored.size).toBe(0);
});

it('refuses a code that was used before', async () => {
  const code = await allow();
  expect(await keeper.connect(code)).toBe('connected');
  expect(await keeper.connect(code)).toBe('expired');
  expect(await titles()).toHaveLength(5);
});

it('says when Google ended it, until it is connected again', async () => {
  await connect();
  fake.endAll();
  // The access of one hour is lost with the memory
  keeper = new CalendarKeeper(storage, env);
  expect(await titles()).toBeUndefined();
  expect(await keeper.status()).toMatchObject({
    connected: false,
    ended: true,
  });
  await connect();
  expect(await keeper.status()).toMatchObject({
    connected: true,
    ended: false,
  });
});

it('keeps the connection when Google only has a problem', async () => {
  await connect();
  keeper = new CalendarKeeper(storage, env);
  vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
  await expect(keeper.events(0, 1)).rejects.toThrow('503');
  expect(stored.has('calendar')).toBe(true);
});

it('forgets everything when it is disconnected', async () => {
  await connect();
  const before = new Map(stored);
  await keeper.disconnect();
  expect(stored.size).toBe(0);
  // Google doesn't accept it any more either
  stored = before;
  keeper = new CalendarKeeper(storage, env);
  expect(await titles()).toBeUndefined();
});
