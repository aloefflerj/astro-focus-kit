import type { Track } from './types';

export type TrackStatus = 'finished' | 'rest' | 'late' | 'study';

export interface TrackPlan {
  status: TrackStatus;
  /** Study days from today to the due day, both included. */
  daysLeft: number;
  /** Today's whole share. It stays the same while today is being logged. */
  target: number;
  logged: number;
  left: number;
}

type Plannable = Omit<Track, 'id' | 'name' | 'unit'>;

// In UTC, so that daylight saving time never makes a day shorter or longer.
function dayNumber(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  return Date.UTC(year, month - 1, date) / 86_400_000;
}
const weekday = (number: number) => new Date(number * 86_400_000).getUTCDay();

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
    if (studyDays.includes(weekday(from + offset))) count++;
  }
  return count;
}

export function planTrack(track: Plannable, today: string): TrackPlan {
  const logged = track.logDay === today ? track.logAmount : 0;
  const daysLeft = countStudyDays(today, track.dueDay, track.studyDays);
  const plan = { daysLeft, target: 0, logged, left: 0 };

  if (track.done >= track.total) return { ...plan, status: 'finished' };

  const late = track.dueDay < today;
  // With no study day left before the due day, every remaining day counts.
  const isStudyDay =
    daysLeft === 0 || track.studyDays.includes(weekday(dayNumber(today)));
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
