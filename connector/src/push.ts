import type { Device } from '@afk/shared/notifications';
import type { PushEnv } from './env';

// Web Push: RFC 8291 encrypts what is sent, so that Google, Apple and Mozilla
// can deliver it without reading it, and RFC 8292 says who sends it.

const bytes = (text: string) => new TextEncoder().encode(text);

function join(...parts: Uint8Array[]): Uint8Array {
  const all = new Uint8Array(
    parts.reduce((sum, { length }) => sum + length, 0)
  );
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

export const fromBase64 = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(
    atob(text.replaceAll('-', '+').replaceAll('_', '/')),
    (char) => char.charCodeAt(0)
  );
export const toBase64 = (data: Uint8Array): string =>
  btoa(String.fromCharCode(...data))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

export interface KeyPair {
  d: string;
  x: string;
  y: string;
}

// The published example of RFC 8291. Only for the emulators.
const DEMO: KeyPair = {
  d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  x: '_jP0qw3qcZFNtVgj9ztUlI9BMG2SBzLbuaWaUyhkgiA',
  y: 'Dll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
};

/** Null when the server isn't set up to send; see docs/deploy-setup.md. */
export function keysOf(env: PushEnv): KeyPair | null {
  if (env.USE_EMULATORS === 'true') return DEMO;
  if (!env.PUSH_PRIVATE_KEY) return null;
  const { d, x, y } = JSON.parse(env.PUSH_PRIVATE_KEY) as KeyPair;
  return { d, x, y };
}

const rawPublic = ({ x, y }: KeyPair) =>
  join(new Uint8Array([4]), fromBase64(x), fromBase64(y));
export const publicKeyOf = (keys: KeyPair) => toBase64(rawPublic(keys));

const jwkOf = ({ d, x, y }: KeyPair) => ({ kty: 'EC', crv: 'P-256', d, x, y });

async function hkdf(
  secret: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  length: number
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, [
    'deriveBits',
  ]);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt, info },
      key,
      length * 8
    )
  );
}

async function newKeys(): Promise<KeyPair> {
  const pair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  )) as CryptoKeyPair;
  const { d, x, y } = (await crypto.subtle.exportKey(
    'jwk',
    pair.privateKey
  )) as JsonWebKey;
  return { d: d!, x: x!, y: y! };
}

/** The keys and the salt are new each time, except in the test. */
export async function encrypt(
  text: string,
  { p256dh, auth }: Device['keys'],
  keys?: KeyPair,
  salt = crypto.getRandomValues(new Uint8Array(16))
): Promise<Uint8Array> {
  const ours = keys ?? (await newKeys());
  const ecdh = { name: 'ECDH', namedCurve: 'P-256' };
  const theirPublic = fromBase64(p256dh);
  const shared = await crypto.subtle.deriveBits(
    {
      name: 'ECDH',
      public: await crypto.subtle.importKey(
        'raw',
        theirPublic,
        ecdh,
        false,
        []
      ),
      // The types of Workers call it $public
    } as unknown as SubtleCryptoDeriveKeyAlgorithm,
    await crypto.subtle.importKey('jwk', jwkOf(ours), ecdh, false, [
      'deriveBits',
    ]),
    256
  );
  const secret = await hkdf(
    new Uint8Array(shared),
    fromBase64(auth),
    join(bytes('WebPush: info\0'), theirPublic, rawPublic(ours)),
    32
  );
  const key = await crypto.subtle.importKey(
    'raw',
    await hkdf(secret, salt, bytes('Content-Encoding: aes128gcm\0'), 16),
    'AES-GCM',
    false,
    ['encrypt']
  );
  const iv = await hkdf(secret, salt, bytes('Content-Encoding: nonce\0'), 12);
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    // 2 says that this is the last record, and the only one
    join(bytes(text), new Uint8Array([2]))
  );
  // Records of 4096 bytes, and the 65 bytes of our public key
  const header = new Uint8Array([0, 0, 16, 0, 65]);
  return join(salt, header, rawPublic(ours), new Uint8Array(data));
}

async function authorization(env: PushEnv, keys: KeyPair, endpoint: string) {
  const part = (value: object) => toBase64(bytes(JSON.stringify(value)));
  const text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: env.WEB_BASE_URL,
  })}`;
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey(
    'jwk',
    jwkOf(keys),
    algorithm,
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(algorithm, key, bytes(text));
  const token = `${text}.${toBase64(new Uint8Array(signature))}`;
  return `vapid t=${token}, k=${publicKeyOf(keys)}`;
}

const SERVICES =
  /^(fcm\.googleapis\.com|([\w-]+\.)*(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com))$/;

/** Only the services of browsers, so that nobody makes this server call others. */
export function isPushService(env: PushEnv, endpoint: string): boolean {
  try {
    const { protocol, hostname, port } = new URL(endpoint);
    if (env.USE_EMULATORS === 'true' && hostname === '127.0.0.1') return true;
    return protocol === 'https:' && port === '' && SERVICES.test(hostname);
  } catch {
    return false;
  }
}

/** Returns false when this device doesn't get notifications any more. */
export async function send(
  env: PushEnv,
  { endpoint, keys }: Device,
  text: string,
  { seconds, urgent }: { seconds: number; urgent: boolean }
): Promise<boolean> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: await authorization(env, keysOf(env)!, endpoint),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      // After this long it isn't delivered, if the device was off
      TTL: String(seconds),
      Urgency: urgent ? 'high' : 'normal',
    },
    body: await encrypt(text, keys),
  });
  if (response.status === 404 || response.status === 410) return false;
  if (!response.ok)
    console.error(
      `${new URL(endpoint).host} answered ${response.status}`,
      (await response.text()).slice(0, 200)
    );
  return true;
}
