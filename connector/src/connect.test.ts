import { beforeEach, expect, it, vi } from 'vitest';
import { handleConnect, isClaude } from './connect';
import type { Env } from './env';

const CONNECTOR = 'https://connector.example';
const WEB = 'https://astro.example';
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';
const provider = {
  parseAuthRequest: vi.fn(),
  completeAuthorization: vi.fn(),
  listUserGrants: vi.fn(),
  revokeGrant: vi.fn(),
};
const env = {
  USE_EMULATORS: 'false',
  FIREBASE_API_KEY: 'key',
  WEB_BASE_URL: WEB,
  OAUTH_PROVIDER: provider,
} as unknown as Env;
const fetchMock = vi.fn();

const get = (path: string) => handleConnect(new Request(CONNECTOR + path), env);
const post = (path: string, fields: Record<string, string>, origin = WEB) =>
  handleConnect(
    new Request(CONNECTOR + path, {
      method: 'POST',
      headers: { Origin: origin },
      body: new URLSearchParams(fields),
    }),
    env
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockReturnValue();
  fetchMock.mockImplementation(async () =>
    Response.json({ user_id: 'u1', id_token: 'id' })
  );
  provider.parseAuthRequest.mockResolvedValue({
    redirectUri: CALLBACK,
    scope: [],
  });
  provider.completeAuthorization.mockResolvedValue({
    redirectTo: `${CALLBACK}?code=c`,
  });
});

it.each([
  [CALLBACK, true],
  ['https://claude.com/api/mcp/auth_callback', true],
  ['http://localhost:3118/callback', true],
  ['http://127.0.0.1:50000/callback', true],
  ['https://claude.ai.evil.example/api/mcp/auth_callback', false],
  ['https://claude.ai/somewhere-else', false],
  ['http://localhost.evil.example/callback', false],
  ['https://evil.example/callback', false],
  ['nothing', false],
])('knows whether %s is Claude', (uri, expected) => {
  expect(isClaude(uri)).toBe(expected);
});

it('sends the user to Astro with the request', async () => {
  const response = await get('/authorize?client_id=c&state=s%26x');
  const page = new URL(response.headers.get('Location')!);
  expect(page.origin + page.pathname).toBe(`${WEB}/connect-claude`);
  expect(page.searchParams.get('request')).toBe('?client_id=c&state=s%26x');
});

it('refuses anyone else, also when Astro sends the request back', async () => {
  provider.parseAuthRequest.mockResolvedValue({
    redirectUri: 'https://evil.example/callback',
  });
  expect((await get('/authorize')).status).toBe(400);
  const response = await post('/approve', { request: '', refreshToken: 'r' });
  expect(response.status).toBe(400);
  expect(provider.completeAuthorization).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('connects the account that the sign-in belongs to', async () => {
  const response = await post('/approve', {
    request: '?client_id=c',
    refreshToken: 'r',
    timeZone: 'Europe/Lisbon',
  });
  expect(response.headers.get('Location')).toBe(`${CALLBACK}?code=c`);
  expect(provider.parseAuthRequest.mock.calls[0][0].url).toBe(
    `${CONNECTOR}/authorize?client_id=c`
  );
  expect(provider.completeAuthorization).toHaveBeenCalledWith(
    expect.objectContaining({
      userId: 'u1',
      props: { uid: 'u1', refreshToken: 'r', timeZone: 'Europe/Lisbon' },
    })
  );
});

it('refuses a sign-in that ended', async () => {
  fetchMock.mockResolvedValue(
    new Response('{"error":{"message":"TOKEN_EXPIRED"}}', { status: 400 })
  );
  const response = await post('/approve', { request: '', refreshToken: 'r' });
  expect(response.status).toBe(401);
  expect(provider.completeAuthorization).not.toHaveBeenCalled();
});

it('disconnects everything of the user', async () => {
  provider.listUserGrants
    .mockResolvedValueOnce({ items: [{ id: 'a' }, { id: 'b' }], cursor: 'n' })
    .mockResolvedValueOnce({ items: [{ id: 'c' }] });
  const response = await post('/disconnect', { refreshToken: 'r' });
  expect(provider.revokeGrant.mock.calls).toEqual([
    ['a', 'u1'],
    ['b', 'u1'],
    ['c', 'u1'],
  ]);
  expect(response.headers.get('Location')).toBe(
    `${WEB}/connect-claude?disconnected=1`
  );
});

it.each(['/approve', '/disconnect'])(
  'accepts %s only from Astro',
  async (path) => {
    const response = await post(
      path,
      { refreshToken: 'r' },
      'https://x.example'
    );
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  }
);
