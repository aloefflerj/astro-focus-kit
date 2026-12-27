import type { AuthRequest } from '@cloudflare/workers-oauth-provider';
import type { Connection, Env } from './env';
import { signIn, SignedOutError } from './firebase';
import { isTimeZone } from './names';

const CLAUDE = [
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
];

/** Claude itself, or Claude Code on the user's own computer. */
export function isClaude(redirectUri: string): boolean {
  if (CLAUDE.includes(redirectUri)) return true;
  try {
    const { protocol, hostname, pathname } = new URL(redirectUri);
    return (
      protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(hostname) &&
      pathname === '/callback'
    );
  } catch {
    return false;
  }
}

const refuse = (message: string, status = 400) =>
  new Response(message, { status });

async function parse(request: Request, env: Env): Promise<AuthRequest | null> {
  try {
    const parsed = await env.OAUTH_PROVIDER.parseAuthRequest(request);
    return isClaude(parsed.redirectUri) ? parsed : null;
  } catch (error) {
    console.warn('Refused a request to connect', error);
    return null;
  }
}

/** Claude sends the user here. Astro's website then asks them. */
async function authorize(request: Request, env: Env): Promise<Response> {
  if (!(await parse(request, env)))
    return refuse('Only Claude can be connected here. Try again from Claude.');
  const page = new URL('/connect-claude', env.WEB_BASE_URL);
  page.searchParams.set('request', new URL(request.url).search);
  return Response.redirect(page.href, 302);
}

/** The user allowed it on Astro's website. */
async function approve(form: FormData, request: Request, env: Env) {
  const url = new URL('/authorize', request.url);
  url.search = String(form.get('request') ?? '');
  const parsed = await parse(new Request(url), env);
  if (!parsed)
    return refuse('This request is not valid. Try again from Claude.');

  const refreshToken = String(form.get('refreshToken') ?? '');
  const zone = String(form.get('timeZone') ?? '');
  const { uid } = await signIn(env, refreshToken);
  const props: Connection = {
    uid,
    refreshToken,
    timeZone: isTimeZone(zone) ? zone : 'America/Sao_Paulo',
  };
  const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
    request: parsed,
    userId: uid,
    metadata: {},
    scope: parsed.scope,
    props,
  });
  return Response.redirect(redirectTo, 303);
}

async function disconnect(form: FormData, env: Env): Promise<Response> {
  const { uid } = await signIn(env, String(form.get('refreshToken') ?? ''));
  const provider = env.OAUTH_PROVIDER;
  let cursor: string | undefined;
  do {
    const page = await provider.listUserGrants(uid, { cursor });
    for (const { id } of page.items) await provider.revokeGrant(id, uid);
    cursor = page.cursor;
  } while (cursor);
  const page = new URL('/connect-claude?disconnected=1', env.WEB_BASE_URL);
  return Response.redirect(page.href, 303);
}

/** Everything that doesn't need Claude to be connected already. */
export async function handleConnect(
  request: Request,
  env: Env
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === '/authorize' && request.method === 'GET')
    return authorize(request, env);

  if (
    request.method !== 'POST' ||
    !['/approve', '/disconnect'].includes(pathname)
  )
    return refuse('Not found', 404);
  // Browsers always say which site a form came from
  if (request.headers.get('Origin') !== new URL(env.WEB_BASE_URL).origin)
    return refuse('Only the Astro website can do this.', 403);

  try {
    const form = await request.formData();
    return pathname === '/approve'
      ? await approve(form, request, env)
      : await disconnect(form, env);
  } catch (error) {
    if (error instanceof SignedOutError)
      return refuse(
        'Your sign-in to Astro ended. Sign in again and retry.',
        401
      );
    console.error(error);
    return refuse('Something went wrong. Try again in a moment.', 500);
  }
}
