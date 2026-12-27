import { toDayKey } from './dates';
import type { Db } from './firestore';
import { ensureProfile, getProfile } from './profile';
import { effectiveSites } from './sites';
import { listTasksBetween } from './tasks';
import type { Profile, Snapshot } from './types';

export type ProfilePart = Pick<
  Snapshot,
  'sites' | 'procrastinationMinutes' | 'procrastinatingUntil' | 'focusUntil'
>;

const fromProfile = (profile: Profile): ProfilePart => ({
  sites: effectiveSites(profile.sites),
  procrastinationMinutes: profile.procrastinationMinutes,
  procrastinatingUntil: profile.procrastinatingUntil,
  focusUntil: profile.focusUntil,
});

/** What the profile says now, in a single read. The tasks stay as they were. */
export async function loadProfilePart(
  db: Db,
  uid: string
): Promise<ProfilePart | null> {
  const profile = await getProfile(db, uid);
  return profile && fromProfile(profile);
}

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
    ...fromProfile(profile),
    tasksTotal: tasks.length,
    tasksDone: tasks.filter(({ status }) => status === 'done').length,
  };
}
