import { toDayKey } from './dates';
import { matchSite } from './sites';
import type { Decision, Snapshot } from './types';

export const SNAPSHOT_MAX_AGE_MS = 300_000;

export const hasTasksLeft = (snapshot: Snapshot, now: Date): boolean =>
  snapshot.day === toDayKey(now) && snapshot.tasksDone < snapshot.tasksTotal;

/** Copies stored by older versions of the extension don't have `focusUntil`. */
export const isFocusing = (snapshot: Snapshot, now: Date): boolean =>
  (snapshot.focusUntil ?? 0) > +now;

export function decide(
  url: string,
  snapshot: Snapshot | null,
  now: Date
): Decision {
  if (!snapshot) return { action: 'allow' };
  if (!hasTasksLeft(snapshot, now) && !isFocusing(snapshot, now))
    return { action: 'allow' };
  if (
    snapshot.procrastinatingUntil !== null &&
    snapshot.procrastinatingUntil > +now
  ) {
    return { action: 'allow' };
  }

  const siteId = matchSite(url, snapshot.sites);
  return siteId === null ? { action: 'allow' } : { action: 'block', siteId };
}

export function isStale(snapshot: Snapshot | null, now: Date): boolean {
  return (
    !snapshot ||
    snapshot.day !== toDayKey(now) ||
    +now - snapshot.fetchedAt > SNAPSHOT_MAX_AGE_MS
  );
}
