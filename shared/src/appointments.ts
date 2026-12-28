// Like calendar.ts, the extension doesn't load this file:
// scripts/extension-changed.mjs counts on it
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDocs,
  runTransaction,
  updateDoc,
} from 'firebase/firestore/lite';
import { eventsOn, isAllDay, type CalendarEvent } from './calendar';
import { dayNumber } from './dates';
import type { Db } from './firestore';

/**
 * A calendar event that can be ticked, with all its repeats. Nothing that says
 * what the event is gets saved.
 */
export interface Appointment {
  /** The `series` of the events. */
  id: string;
  /** False when it is a normal event again. The ticks are kept. */
  checkable: boolean;
  /** When the events that were done began. */
  doneDays: string[];
}

type DayOf = (instant: number) => string;

/** The day that is ticked, also for events that go on for longer. */
export const firstDay = ({ start }: CalendarEvent, dayOf: DayOf): string =>
  typeof start === 'string' ? start : dayOf(start);

export const appointmentOf = (
  { series }: CalendarEvent,
  appointments: Appointment[]
): Appointment | undefined =>
  appointments.find(({ id, checkable }) => checkable && id === series);

/** Those of a day that are over by `now` and weren't ticked. */
export function leftUnticked(
  events: CalendarEvent[],
  appointments: Appointment[],
  day: string,
  dayOf: DayOf,
  now: number
): CalendarEvent[] {
  return eventsOn(events, day, dayOf).filter((event) => {
    const appointment = appointmentOf(event, appointments);
    const isOver = isAllDay(event)
      ? dayNumber(String(event.end)) === dayNumber(day) + 1
      : Number(event.end) <= now;
    return (
      isOver &&
      appointment &&
      !appointment.doneDays.includes(firstDay(event, dayOf))
    );
  });
}

const appointmentRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'appointments', id);

export async function listAppointments(
  db: Db,
  uid: string
): Promise<Appointment[]> {
  const { docs } = await getDocs(collection(db, 'users', uid, 'appointments'));
  return docs.map((snapshot) => {
    const { checkable, doneDays } = snapshot.data();
    return { id: snapshot.id, checkable, doneDays };
  });
}

export async function setCheckable(
  db: Db,
  uid: string,
  series: string,
  checkable: boolean
): Promise<void> {
  const ref = appointmentRef(db, uid, series);
  await runTransaction(db, async (transaction) => {
    if ((await transaction.get(ref)).exists())
      transaction.update(ref, { checkable });
    else transaction.set(ref, { checkable, doneDays: [] });
  });
}

export async function setAppointmentDone(
  db: Db,
  uid: string,
  id: string,
  day: string,
  done: boolean
): Promise<void> {
  await updateDoc(appointmentRef(db, uid, id), {
    doneDays: done ? arrayUnion(day) : arrayRemove(day),
  });
}
