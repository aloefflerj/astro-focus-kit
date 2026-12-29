import type { News } from '@afk/shared/news';
import { z } from 'zod';
import type { CalendarKeeper } from './calendar';
import type { Env } from './env';
import { whoIs } from './firebase';
import { isTimeZone } from './names';
import { fromBase64, isPushService } from './push';
import type { Reminders } from './reminders';

/** The methods of Person, wherever it runs. */
export interface PersonApi {
  calendarStatus: CalendarKeeper['status'];
  connectCalendar: CalendarKeeper['connect'];
  showCalendars: CalendarKeeper['show'];
  calendarEvents: CalendarKeeper['events'];
  disconnectCalendar: CalendarKeeper['disconnect'];
  notificationStatus: Reminders['status'];
  turnOnNotifications: Reminders['turnOn'];
  turnOffNotifications: Reminders['turnOff'];
  changeNotifications: Reminders['change'];
  refreshNotifications: Reminders['refresh'];
  testNotifications: Reminders['test'];
}

const MONTH = 31 * 24 * 60 * 60 * 1000;
const Connect = z.object({ code: z.string().min(1).max(2000) });
const Show = z.object({ ids: z.array(z.string().max(300)).max(100) });
const Range = z
  .object({ from: z.coerce.number().int(), to: z.coerce.number().int() })
  .refine(({ from, to }) => from < to && to - from <= MONTH);

const timeZone = z.string().max(60).refine(isTimeZone);
const time = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/);
const Settings = z.object({
  timeZone,
  morning: time,
  routines: z.boolean(),
  evening: time,
  // Pages that were open before this existed don't send it
  review: time.default(''),
  events: z.boolean(),
  hideDetails: z.boolean(),
});
const key = (length: number) =>
  z
    .string()
    .regex(/^[\w-]{1,100}$/)
    .refine((text) => fromBase64(text).length === length);
const Endpoint = z.object({ endpoint: z.string().max(1000) });
const TurnOn = z.object({
  device: Endpoint.extend({
    keys: z.object({ p256dh: key(65), auth: key(16) }),
  }),
  refreshToken: z.string().min(1).max(4000),
  timeZone,
});

export const isApi = (request: Request) =>
  new URL(request.url).pathname.startsWith('/api/');

async function route(
  request: Request,
  { pathname, searchParams }: URL,
  person: PersonApi,
  uid: string,
  env: Env,
  latestNews: () => Promise<News>
): Promise<unknown> {
  switch (`${request.method} ${pathname}`) {
    case 'GET /api/news':
      return latestNews();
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
    case 'GET /api/notifications':
      return person.notificationStatus();
    case 'POST /api/notifications': {
      const body = TurnOn.parse(await request.json());
      const { device, refreshToken } = body;
      if (!isPushService(env, device.endpoint)) return false;
      return person.turnOnNotifications(
        uid,
        device,
        refreshToken,
        body.timeZone
      );
    }
    case 'PUT /api/notifications':
      await person.changeNotifications(Settings.parse(await request.json()));
      return null;
    case 'DELETE /api/notifications': {
      const { endpoint } = Endpoint.parse(await request.json());
      await person.turnOffNotifications(endpoint);
      return null;
    }
    case 'POST /api/notifications/refresh':
      await person.refreshNotifications();
      return null;
    case 'POST /api/notifications/test':
      await person.testNotifications();
      return null;
    default:
      return undefined;
  }
}

/** What Astro's website asks for, as the person who is signed in there. */
export async function handleApi(
  request: Request,
  env: Env,
  personOf: (uid: string) => PersonApi,
  latestNews: () => Promise<News>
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
    const body = await route(
      request,
      new URL(request.url),
      personOf(uid),
      uid,
      env,
      latestNews
    );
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
