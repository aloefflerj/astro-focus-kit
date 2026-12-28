import { expect, it, vi } from 'vitest';
import {
  encrypt,
  fromBase64,
  keysOf,
  publicKeyOf,
  send,
  toBase64,
} from './push';

const demo = { USE_EMULATORS: 'true', WEB_BASE_URL: 'https://astro.example' };
const keys = {
  p256dh:
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};

it('encrypts the example of RFC 8291 exactly as it says', async () => {
  const sent = await encrypt(
    'When I grow up, I want to be a watermelon',
    keys,
    keysOf(demo)!,
    fromBase64('DGv6ra1nlYgDCS1FRnbzlw')
  );
  expect(toBase64(sent)).toBe(
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
  );
});

it('signs who sends it, and says when a device is gone', async () => {
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(null, { status: 201 })
  );
  vi.stubGlobal('fetch', fetchMock);
  const device = { endpoint: 'https://web.push.apple.com/abc', keys };
  const how = { seconds: 60, urgent: true };
  expect(await send(demo, device, 'hi', how)).toBe(true);
  const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>;
  const [, token, key] = /^vapid t=(.+), k=(.+)$/.exec(headers.Authorization)!;
  expect(key).toBe(publicKeyOf(keysOf(demo)!));
  const [head, claims, signature] = token.split('.');
  expect(JSON.parse(atob(claims))).toMatchObject({
    aud: 'https://web.push.apple.com',
    sub: 'https://astro.example',
  });
  const ecdsa = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
  const publicKey = await crypto.subtle.importKey(
    'raw',
    fromBase64(key),
    ecdsa,
    false,
    ['verify']
  );
  expect(
    await crypto.subtle.verify(
      ecdsa,
      publicKey,
      fromBase64(signature),
      new TextEncoder().encode(`${head}.${claims}`)
    )
  ).toBe(true);

  fetchMock.mockResolvedValue(new Response(null, { status: 410 }));
  expect(await send(demo, device, 'hi', how)).toBe(false);
});
