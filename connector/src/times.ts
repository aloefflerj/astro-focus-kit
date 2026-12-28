import { dayKeyOf, dayNumber } from '@afk/shared';
import { todayIn } from './names';

/** The date and time on the wall, read as if it was UTC. */
function wallClock(instant: number, timeZone: string): number {
  const text = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(instant);
  return Date.parse(`${text.replace(' ', 'T')}Z`);
}

/** When it is this time on this day. A time that a clock change skips comes later. */
export function instantOf(day: string, time: string, timeZone: string): number {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  let instant = wanted;
  // Once for the time zone, and once more if its clocks change in between
  for (let i = 0; i < 2; i++) instant += wanted - wallClock(instant, timeZone);
  return instant;
}

export const timeIn = (timeZone: string, instant: number): string =>
  new Date(wallClock(instant, timeZone)).toISOString().slice(11, 16);

/** The days from one instant to another, both included. */
export function daysBetween(
  from: number,
  to: number,
  timeZone: string
): string[] {
  const first = dayNumber(todayIn(timeZone, new Date(from)));
  const last = dayNumber(todayIn(timeZone, new Date(to)));
  return Array.from({ length: last - first + 1 }, (_, i) =>
    dayKeyOf(first + i)
  );
}
