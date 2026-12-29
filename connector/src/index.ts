import type { Db } from '@afk/shared';
import { OAuthProvider } from '@cloudflare/workers-oauth-provider';
import { handleApi, isApi } from './api';
import { handleConnect, isClaude } from './connect';
import type { Connection, Env } from './env';
import { dbFor, signIn } from './firebase';
import { handleMcp } from './mcp';

export { NewsDesk } from './news';
export { Person } from './person';

const DAY = 24 * 60 * 60;

const personOf = (env: Env, uid: string) =>
  env.PEOPLE.get(env.PEOPLE.idFromName(uid));

const forUser = (
  env: Env,
  ctx: ExecutionContext,
  { uid, refreshToken, timeZone }: Connection
) => ({
  timeZone,
  now: () => new Date(),
  onNewRoutine: () => ctx.waitUntil(personOf(env, uid).refreshNotifications()),
  async withUser<T>(work: (db: Db, uid: string) => Promise<T>): Promise<T> {
    const session = await signIn(env, refreshToken);
    return work(dbFor(env, session), session.uid);
  },
});

const createProvider = (origin: string) =>
  new OAuthProvider<Env>({
    apiRoute: '/mcp',
    apiHandler: {
      fetch: (request, env, ctx) =>
        handleMcp(request, forUser(env, ctx, ctx.props as Connection)),
    },
    defaultHandler: { fetch: handleConnect },
    authorizeEndpoint: '/authorize',
    tokenEndpoint: '/token',
    clientRegistrationEndpoint: '/register',
    clientIdMetadataDocumentEnabled: true,
    resourceMetadata: {
      resource: `${origin}/mcp`,
      resource_name: 'Astro Focus Kit',
    },
    // The free plan allows 1,000 writes a day, and every renewal is some
    accessTokenTTL: DAY,
    refreshTokenTTL: 90 * DAY,
    refreshTokenIdleTTL: 90 * DAY,
    clientRegistrationCallback: ({ clientMetadata }) => {
      const uris = clientMetadata.redirect_uris;
      if (Array.isArray(uris) && uris.every((uri) => isClaude(String(uri))))
        return;
      return {
        code: 'invalid_redirect_uri',
        description: 'Only Claude can be connected here',
      };
    },
  });

export default {
  fetch: (request, env, ctx) =>
    isApi(request)
      ? handleApi(
          request,
          env,
          (uid) => personOf(env, uid),
          () => env.NEWS.get(env.NEWS.idFromName('all')).latest()
        )
      : createProvider(new URL(request.url).origin).fetch(request, env, ctx),
} satisfies ExportedHandler<Env>;
