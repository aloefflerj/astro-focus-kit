import type { CalendarEvent } from '@afk/shared/calendar';
import type { GoogleEnv } from './env';

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
];

// connector/dev/fakeGoogle.mjs
const FAKE = 'http://127.0.0.1:9098';

/** Google took the access away, or the person did. */
export class AccessEndedError extends Error {}
/** The person left one of the boxes unticked. */
export class MissingScopeError extends Error {}

export const secretOf = (env: GoogleEnv) =>
  env.USE_EMULATORS === 'true' ? 'demo' : env.GOOGLE_CALENDAR_CLIENT_SECRET;
export const isAvailable = (env: GoogleEnv) =>
  !!env.GOOGLE_CALENDAR_CLIENT_ID && !!secretOf(env);

const at = (env: GoogleEnv, url: string) =>
  env.USE_EMULATORS === 'true' ? url.replace(/^https:\/\/[^/]+/, FAKE) : url;
const returnTo = (env: GoogleEnv) =>
  new URL('/connect-calendar', env.WEB_BASE_URL).href;

export function connectUrl(env: GoogleEnv): string {
  const url = new URL(at(env, 'https://accounts.google.com/o/oauth2/v2/auth'));
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CALENDAR_CLIENT_ID,
    redirect_uri: returnTo(env),
    response_type: 'code',
    scope: SCOPES.join(' '),
    // Google gives lasting access only when it asks
    access_type: 'offline',
    prompt: 'consent',
  }).toString();
  return url.href;
}

interface Tokens {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
}

async function requestTokens(
  env: GoogleEnv,
  fields: Record<string, string>
): Promise<Tokens> {
  const response = await fetch(at(env, 'https://oauth2.googleapis.com/token'), {
    method: 'POST',
    body: new URLSearchParams({
      client_id: env.GOOGLE_CALENDAR_CLIENT_ID,
      client_secret: secretOf(env)!,
      ...fields,
    }),
  });
  if (response.ok) return response.json();
  const text = await response.text();
  if (text.includes('invalid_grant')) throw new AccessEndedError();
  throw new Error(`Google answered ${response.status} to the sign-in`);
}

export interface Access {
  token: string;
  /** In milliseconds, a little before it really ends. */
  until: number;
}

const toAccess = ({ access_token, expires_in }: Tokens): Access => ({
  token: access_token,
  until: Date.now() + (expires_in - 120) * 1000,
});

export async function tradeCode(env: GoogleEnv, code: string) {
  const tokens = await requestTokens(env, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: returnTo(env),
  });
  const granted = tokens.scope.split(' ');
  if (!tokens.refresh_token || !SCOPES.every((one) => granted.includes(one))) {
    await revoke(env, tokens.refresh_token ?? tokens.access_token);
    throw new MissingScopeError();
  }
  return { refreshToken: tokens.refresh_token, access: toAccess(tokens) };
}

export const renew = async (env: GoogleEnv, refreshToken: string) =>
  toAccess(
    await requestTokens(env, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    })
  );

/** Google may say that it already ended, which is just as good. */
export async function revoke(env: GoogleEnv, token: string): Promise<void> {
  const response = await fetch(
    at(env, 'https://oauth2.googleapis.com/revoke'),
    { method: 'POST', body: new URLSearchParams({ token }) }
  );
  if (!response.ok && response.status !== 400)
    throw new Error(`Google answered ${response.status} to the revocation`);
}

async function read<T>(
  env: GoogleEnv,
  { token }: Access,
  path: string,
  params: [string, string][] | Record<string, string>
): Promise<T | null> {
  const response = await fetch(
    at(
      env,
      `https://www.googleapis.com/calendar/v3/${path}?${new URLSearchParams(params)}`
    ),
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (response.status === 401) throw new AccessEndedError();
  // The person left this calendar, or its owner deleted it
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok)
    throw new Error(`Google Calendar answered ${response.status}`);
  return response.json();
}

export interface GoogleCalendar {
  id: string;
  summary: string;
  summaryOverride?: string;
  backgroundColor?: string;
  selected?: boolean;
  primary?: boolean;
}

export async function listCalendars(
  env: GoogleEnv,
  access: Access
): Promise<GoogleCalendar[]> {
  const fields =
    'items(id,summary,summaryOverride,backgroundColor,selected,primary)';
  const page = await read<{ items?: GoogleCalendar[] }>(
    env,
    access,
    'users/me/calendarList',
    { maxResults: '100', fields }
  );
  return (page?.items ?? []).sort(
    (a, b) => Number(!!b.primary) - Number(!!a.primary)
  );
}

interface When {
  date?: string;
  dateTime?: string;
}
interface GoogleEvent {
  id: string;
  iCalUID: string;
  /** Only in those that repeat. */
  recurringEventId?: string;
  status: string;
  summary?: string;
  htmlLink?: string;
  start: When;
  end: When;
  attendees?: { self?: boolean; responseStatus?: string }[];
}

/**
 * The same for all repeats, in all calendars. Google adds `_R` and a date when
 * "this and following events" are changed, and those are still the same thing.
 */
async function seriesOf(iCalUID: string): Promise<string> {
  const name = iCalUID.replace(/_R\d{8}(T\d{6}Z?)?(?=@|$)/, '');
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(name)
  );
  return [...new Uint8Array(hash).slice(0, 20)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

const toTime = ({ date, dateTime }: When) =>
  date ?? new Date(dateTime!).getTime();

/** What happens between two instants, in one calendar. */
export async function listEvents(
  env: GoogleEnv,
  access: Access,
  calendar: string,
  color: string,
  from: number,
  to: number
): Promise<CalendarEvent[]> {
  const page = await read<{ items?: GoogleEvent[] }>(
    env,
    access,
    `calendars/${encodeURIComponent(calendar)}/events`,
    [
      ['timeMin', new Date(from).toISOString()],
      ['timeMax', new Date(to).toISOString()],
      ['singleEvents', 'true'],
      ['orderBy', 'startTime'],
      ['maxResults', '250'],
      // All but where someone works from, which isn't an event
      ...['default', 'birthday', 'fromGmail', 'focusTime', 'outOfOffice'].map(
        (type): [string, string] => ['eventTypes', type]
      ),
      [
        'fields',
        'items(id,iCalUID,recurringEventId,status,summary,htmlLink,start(date,dateTime),end(date,dateTime),attendees(self,responseStatus))',
      ],
    ]
  );
  const events = (page?.items ?? []).filter(
    ({ status, attendees }) =>
      status !== 'cancelled' &&
      !attendees?.some(
        ({ self, responseStatus }) => self && responseStatus === 'declined'
      )
  );
  return Promise.all(
    events.map(
      async ({ iCalUID, recurringEventId, summary, htmlLink, start, end }) => ({
        // The same in all calendars that have this event
        id: `${iCalUID} ${start.date ?? start.dateTime}`,
        series: await seriesOf(iCalUID),
        repeats: !!recurringEventId,
        title: summary?.trim() || '(No title)',
        color,
        link: htmlLink?.startsWith('https://') ? htmlLink : '',
        start: toTime(start),
        end: toTime(end),
      })
    )
  );
}
