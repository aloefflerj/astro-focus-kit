import { z } from 'zod';
import type { CalendarKeeper } from './calendar';
import type { Env } from './env';
import { whoIs } from './firebase';

/** The methods of Person, wherever it runs. */
export interface PersonApi {
  calendarStatus: CalendarKeeper['status'];
  connectCalendar: CalendarKeeper['connect'];
  showCalendars: CalendarKeeper['show'];
  calendarEvents: CalendarKeeper['events'];
  disconnectCalendar: CalendarKeeper['disconnect'];
}

const MONTH = 31 * 24 * 60 * 60 * 1000;
const Connect = z.object({ code: z.string().min(1).max(2000) });
const Show = z.object({ ids: z.array(z.string().max(300)).max(100) });
const Range = z
  .object({ from: z.coerce.number().int(), to: z.coerce.number().int() })
  .refine(({ from, to }) => from < to && to - from <= MONTH);

export const isApi = (request: Request) =>
  new URL(request.url).pathname.startsWith('/api/');

async function route(
  request: Request,
  { pathname, searchParams }: URL,
  person: PersonApi
): Promise<unknown> {
  switch (`${request.method} ${pathname}`) {
    case 'GET /api/calendar':
      return person.calendarStatus();
    case 'POST /api/calendar': {
      const { code } = Connect.parse(await request.json());
      return person.connectCalendar(code);
    }
    case 'PUT /api/calendar': {
      const { ids } = Show.parse(await request.json());
      await person.showCalendars(ids);
      return null;
    }
    case 'DELETE /api/calendar':
      await person.disconnectCalendar();
      return null;
    case 'GET /api/calendar/events': {
      const { from, to } = Range.parse(Object.fromEntries(searchParams));
      return person.calendarEvents(from, to);
    }
    default:
      return undefined;
  }
}

/** What Astro's website asks for, as the person who is signed in there. */
export async function handleApi(
  request: Request,
  env: Env,
  personOf: (uid: string) => PersonApi
): Promise<Response> {
  const origin = new URL(env.WEB_BASE_URL).origin;
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  const answer = (body: unknown, status = 200) =>
    Response.json(body, { status, headers });

  if (request.headers.get('Origin') !== origin)
    return answer({ error: 'Only the Astro website can do this.' }, 403);
  if (request.method === 'OPTIONS')
    return new Response(null, {
      status: 204,
      headers: {
        ...headers,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '86400',
      },
    });

  try {
    const token = /^Bearer (.+)$/.exec(
      request.headers.get('Authorization') ?? ''
    )?.[1];
    const uid = token && (await whoIs(env, token));
    if (!uid) return answer({ error: 'Sign in again.' }, 401);
    const body = await route(request, new URL(request.url), personOf(uid));
    return body === undefined
      ? answer({ error: 'Not found' }, 404)
      : answer(body);
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return answer({ error: 'This request is not valid.' }, 400);
    console.error(error);
    return answer({ error: 'Something went wrong. Try again.' }, 500);
  }
}
