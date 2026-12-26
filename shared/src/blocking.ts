import { toDayKey } from './dates';
import { matchSite } from './sites';
import type { Decision, Snapshot } from './types';

export const SNAPSHOT_MAX_AGE_MS = 300_000;

export function decide(
  url: string,
  snapshot: Snapshot | null,
  now: Date
): Decision {
  if (!snapshot || snapshot.day !== toDayKey(now)) return { action: 'allow' };
  if (snapshot.tasksDone >= snapshot.tasksTotal) return { action: 'allow' };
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
