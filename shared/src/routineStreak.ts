import { dayKeyOf, dayNumber, weekdayOf } from './dates';
import type { Routine } from './types';

export const isRoutineDay = (
  { days }: Pick<Routine, 'days'>,
  day: string
): boolean => days.includes(weekdayOf(dayNumber(day)));

/**
 * How many of its days in a row a routine was done, up to today. Other
 * weekdays are skipped, and so is today while it isn't done yet.
 */
export function routineStreak(
  routine: Pick<Routine, 'days' | 'doneDays'>,
  today: string
): number {
  const done = new Set(routine.doneDays);
  const start = dayNumber(today);
  let count = 0;
  // Going back over as many weeks as days done always finds a missed day
  for (let back = 0; back <= 7 * (done.size + 1); back++) {
    if (!routine.days.includes(weekdayOf(start - back))) continue;
    if (done.has(dayKeyOf(start - back))) count++;
    else if (back > 0) break;
  }
  return count;
}
