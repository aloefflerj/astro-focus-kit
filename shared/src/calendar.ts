// The web app and the connector load this file, and the extension doesn't:
// scripts/extension-changed.mjs counts on it

export const MAX_CALENDARS = 10;

export interface Calendar {
  id: string;
  name: string;
  color: string;
  shown: boolean;
}

export interface CalendarStatus {
  /** False when the server has no keys for Google. */
  available: boolean;
  connected: boolean;
  /** Google took the access away, for example because it wasn't used. */
  ended: boolean;
  /** Where to ask for access. The page that opens it adds a `state`. */
  connectUrl: string;
  calendars: Calendar[];
}

export interface CalendarEvent {
  id: string;
  /** The same for all repeats. It doesn't say which event it is in Google. */
  series: string;
  repeats: boolean;
  title: string;
  color: string;
  /** The event in Google Calendar. */
  link: string;
  /** YYYY-MM-DD for events of whole days, with `end` the day after the last. */
  start: number | string;
  end: number | string;
}

/** Null when no calendar is connected. */
export type CalendarEvents = CalendarEvent[] | null;

export const isAllDay = ({ start }: CalendarEvent) => typeof start === 'string';

/** Those of a day: first the ones of the whole day, then by time. */
export function eventsOn(
  events: CalendarEvent[],
  day: string,
  dayOf: (instant: number) => string
): CalendarEvent[] {
  const isOn = ({ start, end }: CalendarEvent) => {
    if (typeof start === 'string' || typeof end === 'string')
      return String(start) <= day && day < String(end);
    // One that ends at midnight isn't on the next day
    return dayOf(start) <= day && day <= dayOf(Math.max(start, end - 1));
  };
  const order = (one: CalendarEvent) => (isAllDay(one) ? 0 : Number(one.start));
  return events
    .filter(isOn)
    .sort((a, b) => order(a) - order(b) || a.title.localeCompare(b.title));
}
