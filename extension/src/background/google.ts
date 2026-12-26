interface Options {
  /** chrome.identity.launchWebAuthFlow: opens the page and returns the address it ends on. */
  launch(url: string): Promise<string | undefined>;
  redirectUrl: string;
  clientId: string;
}

class GoogleSignInError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text)
  );
  return [...new Uint8Array(hash)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Lets the user pick a Google account. Google puts the hash of `rawNonce` inside the token, and
 * Firebase compares the two, so a token taken from elsewhere cannot be used here.
 */
export async function requestGoogleToken({
  launch,
  redirectUrl,
  clientId,
}: Options) {
  const state = crypto.randomUUID();
  const rawNonce = crypto.randomUUID();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUrl,
    response_type: 'id_token',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
    nonce: await sha256(rawNonce),
  });

  let answer: string | undefined;
  try {
    answer = await launch(
      `https://accounts.google.com/o/oauth2/v2/auth?${params}`
    );
  } catch (error) {
    // Chrome gives no error codes, only these messages
    const offline = String(error).includes('could not be loaded');
    throw new GoogleSignInError(
      offline ? 'auth/network-request-failed' : 'google/cancelled'
    );
  }

  const result = new URLSearchParams(
    answer ? new URL(answer).hash.slice(1) : ''
  );
  if (result.get('state') !== state)
    throw new GoogleSignInError('google/invalid-response');
  if (result.get('error') === 'access_denied')
    throw new GoogleSignInError('google/cancelled');

  const idToken = result.get('id_token');
  if (!idToken) throw new GoogleSignInError('google/invalid-response');
  return { idToken, rawNonce };
}
