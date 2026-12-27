import { dayKeyOf, dayNumber, toDayKey, weekdayOf } from './dates';
import type { Monthly, Routine } from './types';

type Planned = Pick<Routine, 'days' | 'doneDays'> &
  Partial<Pick<Routine, 'monthly'>>;

/** Months are counted from year 0. Day 31 is the last one of a shorter month. */
function turnStart(month: number, day: number): string {
  const year = Math.floor(month / 12);
  const lastDay = Date.UTC(year, (month % 12) + 1, 0);
  const last = new Date(lastDay).getUTCDate();
  return toDayKey(new Date(year, month % 12, Math.min(day, last)));
}

/** The month in which the turn that is open on `today` started. */
function turnOf(today: string, { day }: Monthly): number {
  const [year, month] = today.split('-').map(Number);
  const index = year * 12 + month - 1;
  return turnStart(index, day) <= today ? index : index - 1;
}

const isDoneIn = (doneDays: string[], month: number, day: number): boolean =>
  doneDays.some(
    (done) => done >= turnStart(month, day) && done < turnStart(month + 1, day)
  );

/** A monthly one stays from the start of its turn until the day it is done. */
export function isRoutineDay(
  { days, doneDays, monthly }: Planned,
  day: string
): boolean {
  if (!monthly) return days.includes(weekdayOf(dayNumber(day)));
  const start = turnStart(turnOf(day, monthly), monthly.day);
  return (
    start >= monthly.from &&
    !doneDays.some((done) => done >= start && done < day)
  );
}

/** The turns that start in a year. There are none when it isn't monthly. */
export function monthsDone(
  { doneDays, monthly }: Planned,
  year: number
): { done: number; total: number } {
  if (!monthly) return { done: 0, total: 0 };
  const turns = Array.from({ length: 12 }, (_, i) => year * 12 + i).filter(
    (month) => turnStart(month, monthly.day) >= monthly.from
  );
  return {
    done: turns.filter((month) => isDoneIn(doneDays, month, monthly.day))
      .length,
    total: turns.length,
  };
}

function monthlyStreak(
  doneDays: string[],
  monthly: Monthly,
  today: string
): number {
  let month = turnOf(today, monthly);
  if (!isDoneIn(doneDays, month, monthly.day)) month--;
  let count = 0;
  while (
    turnStart(month, monthly.day) >= monthly.from &&
    isDoneIn(doneDays, month, monthly.day)
  ) {
    count++;
    month--;
  }
  return count;
}

/**
 * How many of its days in a row a routine was done, up to today. Other
 * weekdays are skipped, and so is today while it isn't done yet. A monthly one
 * counts months.
 */
export function routineStreak(routine: Planned, today: string): number {
  if (routine.monthly)
    return monthlyStreak(routine.doneDays, routine.monthly, today);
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
