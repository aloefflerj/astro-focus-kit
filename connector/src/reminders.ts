import {
  isRoutineDay,
  listRoutines,
  listTasksBetween,
  listTracks,
  planTrack,
  type Db,
  type Routine,
  type Task,
} from '@afk/shared';
import { leftUnticked, listAppointments } from '@afk/shared/appointments';
import {
  eventsOn,
  isAllDay,
  type CalendarEvent,
  type CalendarEvents,
} from '@afk/shared/calendar';
import {
  DEFAULT_REMINDERS,
  type Device,
  type NotificationStatus,
  type PushMessage,
  type ReminderSettings,
} from '@afk/shared/notifications';
import type { Storage } from './calendar';
import type { FirebaseEnv, PushEnv } from './env';
import { dbFor, signIn, SignedOutError } from './firebase';
import { todayIn } from './names';
import { keysOf, publicKeyOf, send } from './push';
import { seal, unseal, type Sealed } from './seal';
import { daysBetween, instantOf, timeIn } from './times';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Later than this, for example after a failure, a reminder only confuses. */
const TOO_LATE = HOUR;
const BEFORE_EVENT = 10 * MINUTE;
/** How often to look for new events. This doesn't read Firestore. */
const LOOK_FOR_EVENTS = 30 * MINUTE;
/** Reads the routines again every day, in case something was missed. */
const PLANNING = '04:00';
const MAX_DEVICES = 10;

export interface AlarmStorage extends Storage {
  setAlarm(instant: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}

interface State {
  account: Sealed;
  settings: ReminderSettings;
  devices: Device[];
  /** When the routines have reminders, as HH:MM. */
  routineTimes: string[];
  /** Everything up to this instant was sent. */
  until: number;
  /** Events that were sent, with when they start. */
  sentEvents: Record<string, number>;
}

const KEY = 'reminders';

type Moment =
  | {
      kind: 'planning' | 'morning' | 'evening' | 'review';
      day: string;
      at: number;
    }
  | { kind: 'routine'; day: string; time: string; at: number };

type Message = PushMessage & { seconds: number; urgent: boolean };

function momentsOf(
  { settings, routineTimes }: Pick<State, 'settings' | 'routineTimes'>,
  day: string
): Moment[] {
  const { timeZone, morning, evening, review, routines } = settings;
  const at = (time: string) => instantOf(day, time, timeZone);
  const moments: Moment[] = [{ kind: 'planning', day, at: at(PLANNING) }];
  if (morning) moments.push({ kind: 'morning', day, at: at(morning) });
  if (evening) moments.push({ kind: 'evening', day, at: at(evening) });
  if (review) moments.push({ kind: 'review', day, at: at(review) });
  if (routines)
    for (const time of routineTimes)
      moments.push({ kind: 'routine', day, time, at: at(time) });
  return moments;
}

const timesOf = (routines: Routine[]) => [
  ...new Set(routines.map(({ time }) => time).filter(Boolean)),
];

const count = (amount: number, one: string, many = `${one}s`) =>
  `${amount} ${amount === 1 ? one : many}`;

/** "Read, Swim and 2 more" */
function names(list: string[]): string {
  const shown = list.slice(0, list.length > 4 ? 3 : 4);
  const more = list.length - shown.length;
  return more > 0 ? `${shown.join(', ')} and ${more} more` : shown.join(', ');
}

const URL_TODAY = '/today';

export function morningMessage(
  events: CalendarEvent[],
  tasks: number,
  routines: number,
  { hideDetails, timeZone }: ReminderSettings
): Message {
  const parts = [
    events.length > 0 && count(events.length, 'event'),
    tasks > 0 && count(tasks, 'task'),
    routines > 0 && count(routines, 'routine'),
  ].filter(Boolean);
  const first = events.find((event) => !isAllDay(event));
  const detail =
    first && !hideDetails
      ? ` First, at ${timeIn(timeZone, Number(first.start))}: ${first.title}.`
      : '';
  return {
    title: 'Your day',
    body:
      parts.length > 0
        ? `${parts.join(', ')}.${detail}`
        : 'Nothing planned yet. What matters most today?',
    tag: 'morning',
    url: URL_TODAY,
    seconds: (6 * HOUR) / 1000,
    urgent: false,
  };
}

export function routineMessage(
  routines: string[],
  time: string,
  { hideDetails }: ReminderSettings
): Message | null {
  if (routines.length === 0) return null;
  return {
    title: hideDetails
      ? `Time for ${count(routines.length, 'routine')}`
      : names(routines),
    body: `Planned for ${time}.`,
    tag: `routine-${time}`,
    url: URL_TODAY,
    seconds: HOUR / 1000,
    urgent: true,
  };
}

export function eveningMessage(
  tasks: string[],
  events: string[],
  { hideDetails }: ReminderSettings
): Message | null {
  const open = [...tasks, ...events];
  if (open.length === 0) return null;
  const parts = [
    tasks.length > 0 && count(tasks.length, 'task'),
    events.length > 0 && count(events.length, 'event'),
  ].filter(Boolean);
  return {
    title: `${parts.join(' and ')} still open`,
    body: hideDetails ? 'See what is left for today.' : names(open),
    tag: 'evening',
    url: URL_TODAY,
    seconds: (3 * HOUR) / 1000,
    urgent: false,
  };
}

export function reviewMessage(
  tasks: number,
  events: number,
  routines: number,
  tracks: number
): Message {
  const open = [
    tasks > 0 && count(tasks, 'task'),
    events > 0 && count(events, 'event'),
    routines > 0 && count(routines, 'routine'),
    tracks > 0 && count(tracks, 'study target'),
  ].filter(Boolean);
  return {
    title: 'Fill in your day',
    body:
      open.length > 0
        ? `Still open: ${open.join(', ')}. Did you do any of it?`
        : 'Everything is ticked. Anything to write down for tomorrow?',
    tag: 'review',
    url: URL_TODAY,
    seconds: HOUR / 1000,
    urgent: false,
  };
}

export function eventMessage(
  { title, start }: CalendarEvent,
  now: number,
  { hideDetails, timeZone }: ReminderSettings
): Message {
  const minutes = Math.max(1, Math.round((Number(start) - now) / MINUTE));
  return {
    title: hideDetails ? 'An event is about to start' : title,
    body: `In ${count(minutes, 'minute')}, at ${timeIn(timeZone, Number(start))}.`,
    tag: `event-${start}`,
    url: URL_TODAY,
    seconds: BEFORE_EVENT / 1000,
    urgent: true,
  };
}

/** Reminds one person. It sleeps until the next moment that matters. */
export class Reminders {
  constructor(
    private readonly storage: AlarmStorage,
    private readonly env: FirebaseEnv & PushEnv,
    private readonly getEvents: (
      from: number,
      to: number
    ) => Promise<CalendarEvents>,
    private readonly now: () => number = Date.now
  ) {}

  private readonly state = () => this.storage.get<State>(KEY);

  async status(): Promise<NotificationStatus> {
    const keys = keysOf(this.env);
    const state = await this.state();
    return {
      available: keys !== null,
      publicKey: keys ? publicKeyOf(keys) : '',
      // Older ones don't have every reminder
      settings: state ? { ...DEFAULT_REMINDERS, ...state.settings } : null,
      devices: state?.devices.map(({ endpoint }) => endpoint) ?? [],
    };
  }

  /** False when the sign-in isn't of this person. */
  async turnOn(
    uid: string,
    device: Device,
    refreshToken: string,
    timeZone: string
  ): Promise<boolean> {
    const keys = keysOf(this.env);
    if (!keys) return false;
    const session = await signIn(this.env, refreshToken);
    if (session.uid !== uid) return false;
    const routines = await listRoutines(dbFor(this.env, session), uid);

    const account = await seal(keys.d, refreshToken);
    const before = await this.state();
    const others = (before?.devices ?? []).filter(
      ({ endpoint }) => endpoint !== device.endpoint
    );
    await this.plan({
      settings: { ...DEFAULT_REMINDERS, ...before?.settings, timeZone },
      until: this.now(),
      sentEvents: before?.sentEvents ?? {},
      account,
      routineTimes: timesOf(routines),
      devices: [...others, device].slice(-MAX_DEVICES),
    });
    return true;
  }

  async turnOff(endpoint: string): Promise<void> {
    const state = await this.state();
    if (!state) return;
    await this.withoutDevices(state, [endpoint]);
  }

  async change(settings: ReminderSettings): Promise<void> {
    const state = await this.state();
    // A time earlier today that is chosen now is for tomorrow
    if (state) await this.plan({ ...state, settings, until: this.now() });
  }

  /** The routines have changed. */
  async refresh(): Promise<void> {
    const state = await this.state();
    if (!state) return;
    const routineTimes = await this.withUser(state, async (db, uid) =>
      timesOf(await listRoutines(db, uid))
    );
    if (!routineTimes) return;
    const latest = await this.state();
    // One planned for earlier today begins tomorrow
    if (latest) await this.plan({ ...latest, routineTimes, until: this.now() });
  }

  async test(): Promise<void> {
    const state = await this.state();
    if (!state) return;
    await this.sendAll(state, [
      {
        title: 'It works',
        body: 'Astro will remind you here.',
        tag: 'test',
        url: URL_TODAY,
        seconds: 60,
        urgent: true,
      },
    ]);
  }

  /** Never throws: after a few failures Cloudflare would stop calling it. */
  async wake(): Promise<void> {
    try {
      await this.remind();
    } catch (error) {
      console.error('Could not remind', error);
      await this.storage.setAlarm(this.now() + 5 * MINUTE);
    }
  }

  private async remind(): Promise<void> {
    let state = await this.state();
    if (!state) return;
    const now = this.now();
    const since = Math.max(state.until, now - TOO_LATE);
    const due = daysBetween(since, now, state.settings.timeZone)
      .flatMap((day) => momentsOf(state!, day))
      .filter(({ at }) => since < at && at <= now)
      .sort((a, b) => a.at - b.at);

    const messages: Message[] = [];
    if (due.length > 0) {
      const found = await this.withUser(state, (db, uid) =>
        this.messagesFor(db, uid, due, state!.settings)
      );
      if (!found) return;
      messages.push(...found.messages);
      state = { ...state, routineTimes: found.routineTimes };
    }

    const sentEvents = Object.fromEntries(
      Object.entries(state.sentEvents).filter(([, start]) => start > now)
    );
    let nextEvent = Infinity;
    if (state.settings.events) {
      for (const event of await this.eventsAhead(now)) {
        const start = Number(event.start);
        if (event.id in sentEvents) continue;
        // An alarm may come a little early
        if (start - BEFORE_EVENT <= now + 1000) {
          messages.push(eventMessage(event, now, state.settings));
          sentEvents[event.id] = start;
        } else nextEvent = Math.min(nextEvent, start - BEFORE_EVENT);
      }
    }

    // Saved before sending: missing one is better than repeating it. What
    // changed in the meantime stays.
    const latest = await this.state();
    if (!latest) return;
    const { routineTimes } = state;
    const until = Math.max(latest.until, now);
    const saved = { ...latest, routineTimes, sentEvents, until };
    await this.plan(saved, nextEvent);
    await this.sendAll(saved, messages);
  }

  private async eventsAhead(now: number): Promise<CalendarEvent[]> {
    try {
      const events = await this.getEvents(
        now,
        now + LOOK_FOR_EVENTS + BEFORE_EVENT
      );
      return (events ?? []).filter(
        (event) => !isAllDay(event) && Number(event.start) > now
      );
    } catch (error) {
      // The other reminders don't need Google
      console.error('Could not read the calendar', error);
      return [];
    }
  }

  private async messagesFor(
    db: Db,
    uid: string,
    due: Moment[],
    settings: ReminderSettings
  ): Promise<{ messages: Message[]; routineTimes: string[] }> {
    const { timeZone } = settings;
    const routines = await listRoutines(db, uid);
    const messages: (Message | null)[] = [];

    const openTasks = async (day: string): Promise<Task[]> =>
      (await listTasksBetween(db, uid, day, day)).filter(
        ({ status }) => status !== 'done'
      );
    const openRoutines = (day: string) =>
      routines.filter(
        (routine) =>
          isRoutineDay(routine, day) && !routine.doneDays.includes(day)
      );

    const dayOf = (instant: number) => todayIn(timeZone, new Date(instant));
    const eventsOf = async (day: string): Promise<CalendarEvent[]> => {
      const start = instantOf(day, '00:00', timeZone);
      try {
        return (await this.getEvents(start, start + DAY)) ?? [];
      } catch (error) {
        console.error('Could not read the calendar', error);
        return [];
      }
    };
    const openEvents = async ({ day, at }: Moment) => {
      const appointments = await listAppointments(db, uid);
      if (!appointments.some(({ checkable }) => checkable)) return [];
      const events = await eventsOf(day);
      return leftUnticked(events, appointments, day, dayOf, at);
    };

    for (const moment of due) {
      const { kind, day } = moment;
      if (kind === 'morning') {
        messages.push(
          morningMessage(
            eventsOn(await eventsOf(day), day, dayOf),
            (await openTasks(day)).length,
            openRoutines(day).length,
            settings
          )
        );
      }
      if (kind === 'evening')
        messages.push(
          eveningMessage(
            (await openTasks(day)).map(({ title }) => title),
            (await openEvents(moment)).map(({ title }) => title),
            settings
          )
        );
      if (kind === 'review') {
        const left = (await listTracks(db, uid)).filter(
          (track) => planTrack(track, day).left > 0
        );
        messages.push(
          reviewMessage(
            (await openTasks(day)).length,
            (await openEvents(moment)).length,
            openRoutines(day).length,
            left.length
          )
        );
      }
      if (kind === 'routine')
        messages.push(
          routineMessage(
            openRoutines(day)
              .filter(({ time }) => time === moment.time)
              .map(({ name }) => name),
            moment.time,
            settings
          )
        );
    }
    return {
      messages: messages.filter((message) => message !== null),
      routineTimes: timesOf(routines),
    };
  }

  /** Null when the sign-in ended, and then the reminders end too. */
  private async withUser<T>(
    state: State,
    work: (db: Db, uid: string) => Promise<T>
  ): Promise<T | null> {
    const keys = keysOf(this.env);
    const token = keys && (await unseal(keys.d, state.account));
    try {
      if (!token) throw new SignedOutError();
      const session = await signIn(this.env, token);
      return await work(dbFor(this.env, session), session.uid);
    } catch (error) {
      if (!(error instanceof SignedOutError)) throw error;
      await this.storage.delete(KEY);
      await this.storage.deleteAlarm();
      if (keys)
        await this.sendTo(state.devices, {
          title: 'Reminders are off',
          body: 'Your sign-in to Astro ended. Turn them on again in Settings.',
          tag: 'signed-out',
          url: '/notifications',
          seconds: DAY / 1000,
          urgent: false,
        });
      return null;
    }
  }

  /** Saves, and sets the alarm for the next moment. */
  private async plan(state: State, nextEvent = Infinity): Promise<void> {
    const now = this.now();
    const { settings } = state;
    // What has just become due is not lost
    const from = Math.max(state.until, now - TOO_LATE);
    const next = daysBetween(from, now + DAY, settings.timeZone)
      .flatMap((day) => momentsOf(state, day))
      .map(({ at }) => at)
      .filter((at) => at > from);
    const look = settings.events ? state.until + LOOK_FOR_EVENTS : Infinity;
    await this.storage.put(KEY, state);
    await this.storage.setAlarm(Math.min(...next, look, nextEvent));
  }

  private async sendTo(
    devices: Device[],
    { seconds, urgent, ...message }: Message
  ): Promise<string[]> {
    const gone: string[] = [];
    await Promise.all(
      devices.map(async (device) => {
        try {
          const text = JSON.stringify(message satisfies PushMessage);
          if (!(await send(this.env, device, text, { seconds, urgent })))
            gone.push(device.endpoint);
        } catch (error) {
          console.error('Could not send to a device', error);
        }
      })
    );
    return gone;
  }

  private async sendAll(state: State, messages: Message[]): Promise<void> {
    const gone = new Set<string>();
    for (const message of messages)
      for (const endpoint of await this.sendTo(state.devices, message))
        gone.add(endpoint);
    const latest = gone.size > 0 && (await this.state());
    if (latest) await this.withoutDevices(latest, [...gone]);
  }

  /** The last one takes the access to the account with it. */
  private async withoutDevices(state: State, gone: string[]): Promise<void> {
    const devices = state.devices.filter(
      ({ endpoint }) => !gone.includes(endpoint)
    );
    if (devices.length > 0) {
      await this.storage.put(KEY, { ...state, devices });
      return;
    }
    await this.storage.delete(KEY);
    await this.storage.deleteAlarm();
  }
}
