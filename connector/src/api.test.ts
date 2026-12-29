import { beforeEach, expect, it, vi } from 'vitest';
import { handleApi, type PersonApi } from './api';
import type { Env } from './env';

const WEB = 'https://astro.example';
const env = {
  USE_EMULATORS: 'false',
  FIREBASE_API_KEY: 'key',
  WEB_BASE_URL: WEB,
} as unknown as Env;
const person = {
  calendarStatus: vi.fn(),
  connectCalendar: vi.fn(),
  showCalendars: vi.fn(),
  calendarEvents: vi.fn(),
  disconnectCalendar: vi.fn(),
  notificationStatus: vi.fn(),
  turnOnNotifications: vi.fn(),
  turnOffNotifications: vi.fn(),
  changeNotifications: vi.fn(),
  refreshNotifications: vi.fn(),
  testNotifications: vi.fn(),
};
const latestNews = vi.fn();
const personOf = vi.fn((_uid: string) => person as PersonApi);
const fetchMock = vi.fn();

const call = (
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {}
) =>
  handleApi(
    new Request(`https://connector.example/api/${path}`, {
      method,
      headers: { Origin: WEB, Authorization: 'Bearer token', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env,
    personOf,
    latestNews
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockImplementation(async () =>
    Response.json({ users: [{ localId: 'u1' }] })
  );
});

it('answers as whoever Firebase says it is', async () => {
  person.calendarEvents.mockResolvedValue([]);
  const response = await call('GET', 'calendar/events?from=1&to=2');
  expect(await response.json()).toEqual([]);
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(WEB);
  expect(personOf).toHaveBeenCalledWith('u1');
  expect(person.calendarEvents).toHaveBeenCalledWith(1, 2);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    idToken: 'token',
  });
});

it('refuses other websites, and whoever is not signed in', async () => {
  const origin = { Origin: 'https://evil.example' };
  expect((await call('GET', 'calendar', undefined, origin)).status).toBe(403);
  expect((await call('OPTIONS', 'calendar', undefined, origin)).status).toBe(
    403
  );
  const none = { Authorization: '' };
  expect((await call('GET', 'calendar', undefined, none)).status).toBe(401);
  fetchMock.mockResolvedValue(new Response('{}', { status: 400 }));
  expect((await call('GET', 'calendar')).status).toBe(401);
  expect(personOf).not.toHaveBeenCalled();
});

it('lets the website ask first, as browsers do', async () => {
  const response = await call('OPTIONS', 'calendar', undefined, {
    Authorization: '',
  });
  expect(response.status).toBe(204);
  expect(response.headers.get('Access-Control-Allow-Headers')).toContain(
    'Authorization'
  );
});

it.each([
  ['GET', 'calendar/events?from=1', undefined, 400],
  ['GET', 'calendar/events?from=5&to=2', undefined, 400],
  ['GET', 'calendar/events?from=0&to=99999999999', undefined, 400],
  ['POST', 'calendar', {}, 400],
  ['PUT', 'calendar', { ids: [1] }, 400],
  ['GET', 'something', undefined, 404],
])('refuses %s %s', async (method, path, body, status) => {
  expect((await call(method, path, body)).status).toBe(status);
});

it('says nothing about what failed inside', async () => {
  vi.spyOn(console, 'error').mockReturnValue();
  person.calendarStatus.mockRejectedValue(new Error('private detail'));
  const response = await call('GET', 'calendar');
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('private');
});

const device = (endpoint: string) => ({
  endpoint,
  keys: {
    p256dh:
      'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  },
});
const turnOn = (endpoint: string) =>
  call('POST', 'notifications', {
    device: device(endpoint),
    refreshToken: 'refresh',
    timeZone: 'America/Sao_Paulo',
  });

it('turns on a device of the person who is signed in', async () => {
  person.turnOnNotifications.mockResolvedValue(true);
  const endpoint = 'https://web.push.apple.com/abc';
  expect(await (await turnOn(endpoint)).json()).toBe(true);
  expect(person.turnOnNotifications).toHaveBeenCalledWith(
    'u1',
    device(endpoint),
    'refresh',
    'America/Sao_Paulo'
  );
});

it.each([
  'https://evil.example/fcm.googleapis.com',
  'https://fcm.googleapis.com.evil.example/x',
  'https://evilpush.apple.com/x',
  'http://fcm.googleapis.com/x',
  'https://fcm.googleapis.com:8443/x',
  'http://127.0.0.1/x',
  'nothing',
])('never sends to %s', async (endpoint) => {
  expect(await (await turnOn(endpoint)).json()).toBe(false);
  expect(person.turnOnNotifications).not.toHaveBeenCalled();
});

it('refuses settings that make no sense', async () => {
  const settings = {
    timeZone: 'America/Sao_Paulo',
    morning: '08:00',
    routines: true,
    evening: '',
    events: false,
    hideDetails: false,
  };
  expect((await call('PUT', 'notifications', settings)).status).toBe(200);
  for (const wrong of [
    { morning: '24:00' },
    { morning: '8:00' },
    { timeZone: 'Mars' },
    { review: '25:00' },
    { events: 1 },
  ])
    expect(
      (await call('PUT', 'notifications', { ...settings, ...wrong })).status
    ).toBe(400);
  expect(person.changeNotifications.mock.calls).toEqual([
    [{ ...settings, review: '' }],
  ]);
});

it('gives the news to whoever is signed in', async () => {
  latestNews.mockResolvedValue({ readAt: 1, columns: {} });
  const response = await call('GET', 'news');
  expect(await response.json()).toEqual({ readAt: 1, columns: {} });
  expect(
    (await call('GET', 'news', undefined, { Authorization: '' })).status
  ).toBe(401);
  expect(latestNews).toHaveBeenCalledTimes(1);
});
