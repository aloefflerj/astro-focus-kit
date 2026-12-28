// Stands in for Google Calendar while developing: npm run google -w @afk/connector.
// Everyone gets the same two calendars. The Durable Object keeps the connection.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const HOUR = 3_600_000;
const day = (time) => new Date(time).toLocaleDateString('sv-SE');

export const calendars = [
  {
    id: 'ana@example.com',
    summary: 'Ana',
    backgroundColor: '#7986cb',
    selected: true,
    primary: true,
  },
  {
    id: 'family#1',
    summary: 'Family',
    backgroundColor: '#33b679',
    selected: true,
  },
  { id: 'holidays', summary: 'Holidays', backgroundColor: '#f6bf26' },
];

function eventsOf(calendar) {
  const midnight = new Date().setHours(0, 0, 0, 0);
  const event = (id, summary, start, end, more = {}) => ({
    id,
    iCalUID: id,
    status: 'confirmed',
    summary,
    htmlLink: `https://www.google.com/calendar/event?eid=${id}`,
    start,
    end,
    ...more,
  });
  const at = (hours) => ({
    dateTime: new Date(midnight + hours * HOUR).toISOString(),
  });
  const whole = (days) => ({ date: day(midnight + days * 24 * HOUR + HOUR) });
  const lunch = event('lunch', 'Lunch with Bia', at(12), at(13));
  return {
    'ana@example.com': [
      event('team', 'Team meeting', at(14), at(15)),
      event('dentist', 'Dentist', at(9.5), at(10)),
      event('no', 'Declined meeting', at(16), at(17), {
        attendees: [{ self: true, responseStatus: 'declined' }],
      }),
      lunch,
      // Every week. The next one was changed with "this and following events"
      event('therapy_1', 'Therapy', at(8), at(9), {
        iCalUID: 'therapy@google.com',
        recurringEventId: 'therapy',
      }),
      event('therapy_2', 'Therapy', at(7 * 24 + 8), at(7 * 24 + 9), {
        iCalUID: 'therapy_R20270104T110000@google.com',
        recurringEventId: 'therapy_R20270104T110000',
      }),
      event('later', 'Swimming', at(24 + 7), at(24 + 8)),
    ],
    'family#1': [
      event('birthday', "Mom's birthday", whole(0), whole(1)),
      lunch,
    ],
    holidays: [event('holiday', 'Holiday', whole(1), whole(2))],
  }[calendar];
}

export function createFakeGoogle() {
  const refreshTokens = new Set();
  const codes = new Map();
  let count = 0;

  const handle = async (request, body) => {
    const url = new URL(request.url, 'http://localhost');
    const form = new URLSearchParams(body);
    const tokens = (scope) => ({
      access_token: 'access',
      expires_in: 3600,
      scope,
    });

    if (url.pathname === '/o/oauth2/v2/auth') {
      const code = `code-${++count}`;
      codes.set(code, url.searchParams.get('scope'));
      const back = new URL(url.searchParams.get('redirect_uri'));
      back.searchParams.set('state', url.searchParams.get('state'));
      const no = new URL(back);
      back.searchParams.set('code', code);
      no.searchParams.set('error', 'access_denied');
      return `<title>Fake Google</title><h1>Fake Google</h1>
        <a href="${back.href.replaceAll('&', '&amp;')}">Allow</a>
        <a href="${no.href.replaceAll('&', '&amp;')}">Cancel</a>`;
    }
    if (url.pathname === '/token') {
      if (form.get('client_secret') !== 'demo') return [401, {}];
      if (form.get('grant_type') === 'refresh_token')
        return refreshTokens.has(form.get('refresh_token'))
          ? [200, tokens('')]
          : [400, { error: 'invalid_grant' }];
      const scope = codes.get(form.get('code'));
      if (!codes.delete(form.get('code')))
        return [400, { error: 'invalid_grant' }];
      const token = `refresh-${++count}`;
      refreshTokens.add(token);
      return [200, { ...tokens(scope), refresh_token: token }];
    }
    if (url.pathname === '/revoke')
      return [refreshTokens.delete(form.get('token')) ? 200 : 400, {}];
    if (request.headers.authorization !== 'Bearer access') return [401, {}];
    if (url.pathname === '/calendar/v3/users/me/calendarList')
      return [200, { items: calendars }];
    const [, id] =
      /^\/calendar\/v3\/calendars\/([^/]+)\/events$/.exec(url.pathname) ?? [];
    const events = id && eventsOf(decodeURIComponent(id));
    if (!events) return [404, {}];
    const time = ({ date, dateTime }) =>
      +new Date(dateTime ?? `${date}T00:00:00`);
    const from = +new Date(url.searchParams.get('timeMin'));
    const to = +new Date(url.searchParams.get('timeMax'));
    return [
      200,
      { items: events.filter((e) => time(e.end) > from && time(e.start) < to) },
    ];
  };

  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const answer = await handle(request, body);
    if (typeof answer === 'string') {
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      return response.end(answer);
    }
    response.writeHead(answer[0], { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(answer[1]));
  });
  /** What a person does when they remove Astro in their Google account. */
  return { server, endAll: () => refreshTokens.clear() };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  createFakeGoogle().server.listen(9098, '127.0.0.1', () =>
    console.log('Fake Google on http://127.0.0.1:9098')
  );
