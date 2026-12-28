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
};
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
    personOf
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
