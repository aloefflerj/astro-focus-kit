import type { Routine, Task, Track } from '@afk/shared';
import type { CalendarEvent } from '@afk/shared/calendar';
import type { Device } from '@afk/shared/notifications';
import { beforeEach, expect, it, vi } from 'vitest';
import { SignedOutError } from './firebase';
import { Reminders, type AlarmStorage } from './reminders';

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  send: vi.fn(),
  listRoutines: vi.fn(),
  listTasksBetween: vi.fn(),
  listTracks: vi.fn(),
  listAppointments: vi.fn(),
}));
vi.mock('./firebase', async (original) => ({
  ...(await original<object>()),
  signIn: mocks.signIn,
  dbFor: () => 'db',
}));
vi.mock('./push', async (original) => ({
  ...(await original<object>()),
  send: mocks.send,
}));
vi.mock('@afk/shared', async (original) => ({
  ...(await original<object>()),
  listRoutines: mocks.listRoutines,
  listTasksBetween: mocks.listTasksBetween,
  listTracks: mocks.listTracks,
}));

vi.mock('@afk/shared/appointments', async (original) => ({
  ...(await original<object>()),
  listAppointments: mocks.listAppointments,
}));

const ZONE = 'America/Sao_Paulo';
const phone: Device = { endpoint: 'phone', keys: { p256dh: '', auth: '' } };
const laptop: Device = { ...phone, endpoint: 'laptop' };
const at = (text: string) => Date.parse(`${text}-03:00`);
const env = {
  USE_EMULATORS: 'true',
  FIREBASE_API_KEY: 'demo',
  FIREBASE_PROJECT_ID: 'demo',
  WEB_BASE_URL: 'https://astro.example',
};

let now: number;
let alarm: number | null;
let stored: Map<string, unknown>;
let events: CalendarEvent[];
let getEvents: ReturnType<typeof vi.fn>;
let reminders: Reminders;

const routine = (name: string, time: string, more = {}): Routine => ({
  id: name,
  name,
  time,
  days: [0, 1, 2, 3, 4, 5, 6],
  monthly: null,
  doneDays: [],
  ...more,
});
const task = (title: string, status = 'onCourse') =>
  ({ id: title, title, status }) as Task;
const event = (title: string, start: string): CalendarEvent => ({
  id: `${title} ${start}`,
  series: title,
  repeats: false,
  title,
  color: '',
  link: '',
  start: at(start),
  end: at(start) + 3_600_000,
});

/** Lets time pass, with the alarms that Cloudflare would ring. */
async function until(text: string) {
  const end = at(text);
  let rings = 0;
  while (alarm !== null && alarm <= end) {
    now = Math.max(now, alarm);
    alarm = null;
    await reminders.wake();
    if (++rings > 200) throw new Error('It never sleeps');
  }
  now = end;
  return rings;
}
const sent = () =>
  mocks.send.mock.calls.map(([, device, text]) => {
    const { title, body } = JSON.parse(text);
    return `${device.endpoint}: ${title} | ${body}`;
  });
const turnOn = (device = phone) =>
  reminders.turnOn('u1', device, 'refresh', ZONE);
const change = async (more: object) =>
  reminders.change({ ...(await reminders.status()).settings!, ...more });

beforeEach(() => {
  vi.resetAllMocks();
  now = at('2027-01-04T06:00');
  alarm = null;
  stored = new Map();
  events = [];
  getEvents = vi.fn(async () => events);
  const storage: AlarmStorage = {
    get: async <T>(key: string) => structuredClone(stored.get(key)) as T,
    put: async (key, value) => void stored.set(key, structuredClone(value)),
    delete: async (key) => stored.delete(key),
    setAlarm: async (instant) => void (alarm = instant),
    deleteAlarm: async () => void (alarm = null),
  };
  reminders = new Reminders(storage, env, getEvents as never, () => now);
  mocks.signIn.mockResolvedValue({ uid: 'u1', idToken: 'id' });
  mocks.send.mockResolvedValue(true);
  mocks.listRoutines.mockResolvedValue([]);
  mocks.listTasksBetween.mockResolvedValue([]);
  mocks.listTracks.mockResolvedValue([]);
  mocks.listAppointments.mockResolvedValue([]);
});

it('says what the day has, reminds of routines and of what is left', async () => {
  events = [event('Dentist', '2027-01-04T09:30')];
  mocks.listRoutines.mockResolvedValue([
    routine('Meditate', '07:00'),
    routine('Read', '21:30'),
    routine('Stretch', '21:30'),
    routine('Swim', '21:30', { doneDays: ['2027-01-04'] }),
    routine('Only on Sundays', '10:00', { days: [0] }),
  ]);
  mocks.listTasksBetween.mockResolvedValue([
    task('Pay rent'),
    task('Call Bia'),
    task('Done one', 'done'),
  ]);
  await turnOn();
  const rings = await until('2027-01-04T23:00');
  expect(sent()).toEqual([
    'phone: Meditate | Planned for 07:00.',
    'phone: Your day | 1 event, 2 tasks, 3 routines. First, at 09:30: Dentist.',
    'phone: 2 tasks still open | Pay rent, Call Bia',
    'phone: Read, Stretch | Planned for 21:30.',
  ]);
  // It only wakes up when something may be due
  expect(rings).toBe(5);
});

it('asks to fill in the day at night, also when all of it is done', async () => {
  const track = {
    total: 100,
    done: 20,
    dueDay: '2027-01-31',
    studyDays: [0, 1, 2, 3, 4, 5, 6],
    weekTarget: null,
    logDay: '',
    logAmount: 0,
  } as unknown as Track;
  mocks.listTracks.mockResolvedValue([track, { ...track, done: 100 }]);
  mocks.listTasksBetween.mockResolvedValue([task('Pay rent')]);
  await turnOn();
  await change({ morning: '', evening: '', review: '23:00' });
  await until('2027-01-04T23:59');
  mocks.listTracks.mockResolvedValue([]);
  mocks.listTasksBetween.mockResolvedValue([task('Pay rent', 'done')]);
  await until('2027-01-05T23:59');
  expect(sent()).toEqual([
    'phone: Fill in your day | Still open: 1 task, 1 study target. Did you do any of it?',
    'phone: Fill in your day | Everything is ticked. Anything to write down for tomorrow?',
  ]);
});

it('asks about checkable events that are over and were not ticked', async () => {
  const appointment = { checkable: true, doneDays: [] };
  mocks.listAppointments.mockResolvedValue([
    { ...appointment, id: 'Therapy', doneDays: ['2026-12-28'] },
    { ...appointment, id: 'Gym', doneDays: ['2027-01-04'] },
    { ...appointment, id: 'Dentist', checkable: false },
    { ...appointment, id: 'Choir' },
  ]);
  events = [
    event('Therapy', '2027-01-04T09:30'),
    event('Gym', '2027-01-04T11:00'),
    event('Dentist', '2027-01-04T12:00'),
    event('Lunch', '2027-01-04T13:00'),
    event('Choir', '2027-01-04T21:00'),
  ];
  mocks.listTasksBetween.mockResolvedValue([task('Pay rent')]);
  await turnOn();
  await change({ morning: '', review: '23:00' });
  await until('2027-01-04T23:30');
  expect(sent()).toEqual([
    'phone: 1 task and 1 event still open | Pay rent, Therapy',
    'phone: Fill in your day | Still open: 1 task, 2 events. Did you do any of it?',
  ]);
});

it('understands settings from before there was a night reminder', async () => {
  await turnOn();
  const state = stored.get('reminders') as { settings: { review?: string } };
  delete state.settings.review;
  expect((await reminders.status()).settings?.review).toBe('');
  await until('2027-01-05T03:00');
  expect(sent()).toHaveLength(1);
});

it('goes on every day', async () => {
  await turnOn();
  await until('2027-01-07T07:00');
  expect(sent()).toEqual(
    Array(3).fill(
      'phone: Your day | Nothing planned yet. What matters most today?'
    )
  );
});

it('leaves names out when asked', async () => {
  events = [event('Dentist', '2027-01-04T09:30')];
  mocks.listRoutines.mockResolvedValue([routine('Medicine', '07:00')]);
  mocks.listTasksBetween.mockResolvedValue([task('Therapy')]);
  await turnOn();
  await change({ hideDetails: true, events: true });
  await until('2027-01-04T21:00');
  expect(sent()).toHaveLength(4);
  expect(sent().join()).not.toMatch(/Dentist|Medicine|Therapy/);
});

it('reminds of an event once, also of one created late', async () => {
  await turnOn();
  await change({ morning: '', evening: '', events: true });
  events = [event('Dentist', '2027-01-04T09:30')];
  await until('2027-01-04T09:19');
  expect(sent()).toEqual([]);
  await until('2027-01-04T09:25');
  expect(sent()).toEqual(['phone: Dentist | In 10 minutes, at 09:30.']);
  events.push(event('Surprise', '2027-01-04T10:00'));
  await until('2027-01-04T12:00');
  expect(sent()).toHaveLength(2);
  // Looking for events doesn't use the quota of Firestore
  expect(mocks.listTasksBetween).not.toHaveBeenCalled();
  expect(mocks.listRoutines).toHaveBeenCalledTimes(1);
});

it('does not look at the calendar for nothing', async () => {
  await turnOn();
  await change({ morning: '' });
  await until('2027-01-05T03:00');
  expect(getEvents).not.toHaveBeenCalled();
});

it('learns of new routines, but not of a time that passed today', async () => {
  await turnOn();
  await change({ morning: '', evening: '' });
  await until('2027-01-04T10:00');
  mocks.listRoutines.mockResolvedValue([
    routine('Early', '09:30'),
    routine('Late', '11:00'),
  ]);
  await reminders.refresh();
  await until('2027-01-04T12:00');
  expect(sent()).toEqual(['phone: Late | Planned for 11:00.']);
  await until('2027-01-05T10:00');
  expect(sent()).toHaveLength(2);
});

it('tries again after a failure, without repeating or being very late', async () => {
  vi.spyOn(console, 'error').mockReturnValue();
  await turnOn();
  mocks.signIn.mockRejectedValue(new Error('Firebase is down'));
  await until('2027-01-04T08:12');
  expect(sent()).toEqual([]);
  mocks.signIn.mockResolvedValue({ uid: 'u1', idToken: 'id' });
  await until('2027-01-04T12:00');
  expect(sent()).toHaveLength(1);

  mocks.signIn.mockRejectedValue(new Error('Firebase is down'));
  await until('2027-01-04T22:00');
  mocks.signIn.mockResolvedValue({ uid: 'u1', idToken: 'id' });
  await until('2027-01-05T03:00');
  expect(sent()).toHaveLength(1);
});

it('reminds without the calendar when Google fails', async () => {
  vi.spyOn(console, 'error').mockReturnValue();
  getEvents.mockRejectedValue(new Error('Google is down'));
  await turnOn();
  await until('2027-01-04T09:00');
  expect(sent()).toHaveLength(1);
});

it('sends to each device, and forgets everything with the last one', async () => {
  await turnOn();
  await turnOn(laptop);
  await turnOn(phone);
  expect((await reminders.status()).devices).toEqual(['laptop', 'phone']);
  mocks.send.mockImplementation(
    async (_env, { endpoint }) => endpoint !== 'laptop'
  );
  await until('2027-01-04T09:00');
  expect(sent()).toHaveLength(2);
  expect((await reminders.status()).devices).toEqual(['phone']);

  await reminders.turnOff('phone');
  expect(stored.size).toBe(0);
  expect(alarm).toBeNull();
});

it('keeps the sign-in encrypted, and only of its own person', async () => {
  await turnOn();
  const { account } = stored.get('reminders') as {
    account: { data: ArrayBuffer };
  };
  expect(new TextDecoder().decode(account.data)).not.toContain('refresh');
  expect(await reminders.turnOn('u2', laptop, 'refresh', ZONE)).toBe(false);
  expect((await reminders.status()).devices).toEqual(['phone']);
});

it('stops when the sign-in ends, and says so', async () => {
  await turnOn();
  mocks.signIn.mockRejectedValue(new SignedOutError());
  await until('2027-01-06T09:00');
  expect(sent()).toEqual([
    'phone: Reminders are off | Your sign-in to Astro ended. Turn them on again in Settings.',
  ]);
  expect(stored.size).toBe(0);
});
