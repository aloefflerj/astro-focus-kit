const bytes = (text: string) => new TextEncoder().encode(text);

async function keyFrom(secret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    'raw',
    bytes(secret),
    'HKDF',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(),
      info: bytes('astro-focus-kit storage'),
    },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface Sealed {
  iv: Uint8Array;
  data: ArrayBuffer;
}

/** Encrypts something, so that the storage alone is not enough to read it. */
export async function seal(secret: string, text: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFrom(secret);
  return {
    iv,
    data: await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      bytes(text)
    ),
  };
}

/** Null when the secret is another one now. */
export async function unseal(
  secret: string,
  { iv, data }: Sealed
): Promise<string | null> {
  const key = await keyFrom(secret);
  try {
    return new TextDecoder().decode(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)
    );
  } catch {
    return null;
  }
}
