import { toDayKey } from './dates';
import type { Db } from './firestore';
import { ensureProfile, getProfile } from './profile';
import { effectiveSites } from './sites';
import { listTasksBetween } from './tasks';
import type { Snapshot } from './types';

export async function loadSnapshot(
  db: Db,
  uid: string,
  now: Date
): Promise<Snapshot> {
  const day = toDayKey(now);
  const [stored, tasks] = await Promise.all([
    getProfile(db, uid),
    listTasksBetween(db, uid, day, day),
  ]);
  const profile = stored ?? (await ensureProfile(db, uid, ''));

  return {
    day,
    fetchedAt: +now,
    sites: effectiveSites(profile.sites),
    tasksTotal: tasks.length,
    tasksDone: tasks.filter(({ status }) => status === 'done').length,
    procrastinationMinutes: profile.procrastinationMinutes,
    procrastinatingUntil: profile.procrastinatingUntil,
  };
}
