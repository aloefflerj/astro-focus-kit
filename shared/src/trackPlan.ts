import { dayKeyOf, dayNumber, weekdayOf } from './dates';
import type { Track } from './types';

export type TrackStatus = 'finished' | 'rest' | 'late' | 'study';

export interface TrackPlan {
  status: TrackStatus;
  /** Study days from today to the due day, both included. */
  daysLeft: number;
  /** Today's whole share. It stays the same while it is being logged. */
  target: number;
  logged: number;
  /** Done this week, when it is planned per week: `target` and `left` are the week's. */
  week: number | null;
  left: number;
}

type Weekly = Pick<Track, 'weekTarget' | 'weekAmount'>;
type Plannable = Omit<Track, 'id' | 'name' | 'unit' | keyof Weekly> &
  Partial<Weekly>;

const mondayOf = (number: number): number =>
  number - ((weekdayOf(number) + 6) % 7);

export const isSameWeek = (one: string, other: string): boolean =>
  mondayOf(dayNumber(one)) === mondayOf(dayNumber(other));

/** Then what is logged on `day` can't be kept apart. */
export const loggedAfter = (
  { logDay, logAmount }: Pick<Plannable, 'logDay' | 'logAmount'>,
  day: string
): boolean => logDay !== null && logDay > day && logAmount > 0;

export function loggedInWeek(
  {
    logDay,
    logAmount,
    weekAmount = logAmount,
  }: Pick<Plannable, 'logDay' | 'logAmount' | 'weekAmount'>,
  today: string
): number {
  return logDay && isSameWeek(logDay, today) ? weekAmount : 0;
}

export function countStudyDays(
  fromDay: string,
  toDay: string,
  studyDays: number[]
): number {
  const from = dayNumber(fromDay);
  const length = dayNumber(toDay) - from + 1;
  if (length <= 0) return 0;

  let count = Math.floor(length / 7) * studyDays.length;
  for (let offset = 0; offset < length % 7; offset++) {
    if (studyDays.includes(weekdayOf(from + offset))) count++;
  }
  return count;
}

export function planTrack(track: Plannable, today: string): TrackPlan {
  const logged = track.logDay === today ? track.logAmount : 0;
  const daysLeft = countStudyDays(today, track.dueDay, track.studyDays);
  const plan = { daysLeft, target: 0, logged, week: null, left: 0 };

  if (track.done >= track.total) return { ...plan, status: 'finished' };

  if (track.weekTarget) {
    const week = loggedInWeek(track, today);
    const target = Math.min(track.weekTarget, track.total - track.done + week);
    const left = Math.max(0, target - week);
    return { ...plan, status: 'study', target, week, left };
  }

  const late = track.dueDay < today;
  // With no study day left before the due day, every remaining day counts.
  const isStudyDay =
    daysLeft === 0 || track.studyDays.includes(weekdayOf(dayNumber(today)));
  if (!late && !isStudyDay) return { ...plan, status: 'rest' };

  const remainingThisMorning = track.total - track.done + logged;
  const target = Math.ceil(remainingThisMorning / Math.max(1, daysLeft));
  return {
    ...plan,
    status: late ? 'late' : 'study',
    target,
    left: Math.max(0, target - logged),
  };
}

export interface WeeklyPace {
  /** The last day of the week in which it ends, or the due day in that week. */
  ends: string;
  late: boolean;
  /** How much a week it takes to finish in time. */
  needed: number;
}

/** Counts on meeting this week's target. Null when there is no pace to follow. */
export function weeklyPace(track: Plannable, today: string): WeeklyPace | null {
  const { status, left } = planTrack(track, today);
  if (!track.weekTarget || status === 'finished') return null;

  const remaining = track.total - track.done;
  const thisWeek = mondayOf(dayNumber(today));
  const dueWeek = mondayOf(dayNumber(track.dueDay));
  const weeksMore = Math.ceil((remaining - left) / track.weekTarget);
  const endWeek = thisWeek + 7 * weeksMore;
  const lastDay = dayKeyOf(endWeek + 6);
  const weeksToDue = Math.max(1, (dueWeek - thisWeek) / 7 + 1);
  const thisWeekToo = remaining + loggedInWeek(track, today);
  return {
    ends:
      endWeek === dueWeek && track.dueDay < lastDay ? track.dueDay : lastDay,
    late: endWeek > dueWeek,
    needed: Math.ceil(thisWeekToo / weeksToDue),
  };
}
