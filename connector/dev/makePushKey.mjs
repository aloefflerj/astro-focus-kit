// Prints a new key to send notifications with. Send it straight to GitHub, as in
// docs/deploy-setup.md, so that nobody sees it.
import { webcrypto } from 'node:crypto';

const { privateKey } = await webcrypto.subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' },
  true,
  ['sign']
);
const { d, x, y } = await webcrypto.subtle.exportKey('jwk', privateKey);
process.stdout.write(JSON.stringify({ d, x, y }));
