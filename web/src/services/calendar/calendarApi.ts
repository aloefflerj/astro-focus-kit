import { CalendarEvents, CalendarStatus } from '@afk/shared/calendar';
import { callServer } from '../callServer';

type Result = 'connected' | 'missing-scope' | 'expired';

/** Google Calendar, through the server in connector/. */
export const calendarApi = {
    getCalendar: () => callServer<CalendarStatus>('GET', 'calendar'),
    connectCalendar: (code: string) =>
        callServer<Result>('POST', 'calendar', { code }),
    showCalendars: (ids: string[]) =>
        callServer<null>('PUT', 'calendar', { ids }),
    disconnectCalendar: () => callServer<null>('DELETE', 'calendar'),
    getEvents: (from: number, to: number) =>
        callServer<CalendarEvents>(
            'GET',
            `calendar/events?from=${from}&to=${to}`
        ),
};
