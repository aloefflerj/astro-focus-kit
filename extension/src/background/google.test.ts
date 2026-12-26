import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { requestGoogleToken } from './google';

const redirectUrl = 'https://abc.chromiumapp.org/';

/** Runs the flow with a fake Google that answers with the given fragment. */
async function run(answer: (params: URLSearchParams) => string | undefined) {
  const launch = vi.fn(async (url: string) => {
    const fragment = answer(new URL(url).searchParams);
    return fragment === undefined ? undefined : `${redirectUrl}#${fragment}`;
  });
  const result = requestGoogleToken({
    launch,
    redirectUrl,
    clientId: 'client-1',
  });
  return { result, launch };
}

it('asks Google for an ID token and returns it with the nonce', async () => {
  const { result, launch } = await run(
    (p) => `state=${p.get('state')}&id_token=token-1`
  );
  const { idToken, rawNonce } = await result;
  expect(idToken).toBe('token-1');

  const url = new URL(launch.mock.calls[0][0]);
  expect(url.origin + url.pathname).toBe(
    'https://accounts.google.com/o/oauth2/v2/auth'
  );
  expect(Object.fromEntries(url.searchParams)).toEqual({
    client_id: 'client-1',
    redirect_uri: redirectUrl,
    response_type: 'id_token',
    scope: 'openid email profile',
    prompt: 'select_account',
    state: expect.stringMatching(/.{20,}/),
    nonce: createHash('sha256').update(rawNonce).digest('hex'),
  });
});

it('uses new secrets every time', async () => {
  const seen: (string | null)[] = [];
  for (let i = 0; i < 2; i++) {
    const { result } = await run((p) => {
      seen.push(p.get('state'), p.get('nonce'));
      return `state=${p.get('state')}&id_token=t`;
    });
    await result;
  }
  expect(new Set(seen).size).toBe(4);
});

it('rejects an answer to another request', async () => {
  const { result } = await run(() => 'state=other&id_token=token-1');
  await expect(result).rejects.toMatchObject({
    code: 'google/invalid-response',
  });
});

it('rejects an answer without a token', async () => {
  const { result } = await run((p) => `state=${p.get('state')}`);
  await expect(result).rejects.toMatchObject({
    code: 'google/invalid-response',
  });
});

it('treats a refusal as cancelled', async () => {
  const { result } = await run(
    (p) => `state=${p.get('state')}&error=access_denied`
  );
  await expect(result).rejects.toMatchObject({ code: 'google/cancelled' });
});

it.each([
  ['The user did not approve access.', 'google/cancelled'],
  ['Authorization page could not be loaded.', 'auth/network-request-failed'],
])('reports "%s" as %s', async (message, code) => {
  const launch = vi.fn().mockRejectedValue(new Error(message));
  await expect(
    requestGoogleToken({ launch, redirectUrl, clientId: 'c' })
  ).rejects.toMatchObject({ code });
});
