import {
  doc,
  getDoc,
  runTransaction,
  type DocumentData,
} from 'firebase/firestore/lite';
import type { Db } from './firestore';
import { planTrack } from './trackPlan';
import type { Track } from './types';

export const SWAMPERS = [
  'astrowizzy',
  'axocat',
  'bearish',
  'climzy',
  'monaut',
  'pantuck',
  'saevil',
  'starik',
] as const;
export type Swamper = (typeof SWAMPERS)[number];

// desktop/astro_wizard/team.py has the same numbers
export const XP = {
  task: 20,
  routine: 10,
  track: 20,
  goal: 200,
  lesson: 20,
  review: 20,
  subject: 200,
};
export const MAX_TASKS_A_DAY = 10;
export const FIRST_LEVEL = 5;
export const LAST_LEVEL = 100;

export interface Team {
  partner: Swamper;
  /** What each one earned. Those that never did are missing. */
  xp: Partial<Record<Swamper, number>>;
}

export interface Level {
  level: number;
  /** XP since this level began, and how much this level takes. */
  into: number;
  size: number;
}

/** Level n needs n³ XP in total. Everyone starts at level 5. */
export function levelOf(earned: number): Level {
  const total = FIRST_LEVEL ** 3 + earned;
  let level = FIRST_LEVEL;
  while (level < LAST_LEVEL && (level + 1) ** 3 <= total) level++;
  if (level === LAST_LEVEL) return { level, into: 1, size: 1 };
  const start = level ** 3;
  return { level, into: total - start, size: (level + 1) ** 3 - start };
}

export const nameOfSwamper = (swamper: Swamper): string =>
  swamper[0].toUpperCase() + swamper.slice(1);

const teamRef = (db: Db, uid: string) => doc(db, 'users', uid, 'team', 'mine');

const toTeam = ({ partner, xp }: DocumentData): Team => ({ partner, xp });

export async function getTeam(db: Db, uid: string): Promise<Team | null> {
  const snapshot = await getDoc(teamRef(db, uid));
  return snapshot.exists() ? toTeam(snapshot.data()!) : null;
}

export async function choosePartner(
  db: Db,
  uid: string,
  partner: Swamper
): Promise<void> {
  const ref = teamRef(db, uid);
  await runTransaction(db, async (transaction) => {
    if ((await transaction.get(ref)).exists())
      transaction.update(ref, { partner });
    else transaction.set(ref, { partner, xp: {}, taskDay: '', taskCount: 0 });
  });
}

/** `day` is today. Routines and tracks can be finished once on each day. */
export interface Finished {
  kind: keyof typeof XP;
  id: string;
  day: string;
}

export interface Earned {
  swamper: Swamper;
  /** Negative when it was taken back. */
  amount: number;
  level: number;
  grew: boolean;
}

/**
 * Gives the partner the XP for something that was finished, or takes it back
 * from whoever got it. Null when nothing changes: no partner yet, already
 * given, or enough tasks for a day.
 */
export async function earn(
  db: Db,
  uid: string,
  { kind, id, day }: Finished,
  done: boolean
): Promise<Earned | null> {
  const key =
    kind === 'routine' || kind === 'track'
      ? `${kind}-${id}-${day}`
      : `${kind}-${id}`;
  const awardRef = doc(db, 'users', uid, 'xp', key);

  return runTransaction(db, async (transaction) => {
    const saved = await transaction.get(teamRef(db, uid));
    if (!saved.exists()) return null;
    const award = await transaction.get(awardRef);
    if (award.exists() === done) return null;

    const { partner, xp, taskDay, taskCount } = saved.data()!;
    const given = award.data();
    const swamper: Swamper = given?.to ?? partner;
    const amount = given ? -given.amount : XP[kind];
    const tasks: DocumentData = {};
    if (kind === 'task') {
      const count = taskDay === day ? taskCount : 0;
      if (done && count >= MAX_TASKS_A_DAY) return null;
      if (done) Object.assign(tasks, { taskDay: day, taskCount: count + 1 });
      else if (given?.day === taskDay)
        tasks.taskCount = Math.max(0, taskCount - 1);
    }

    if (done) transaction.set(awardRef, { to: swamper, amount, day });
    else transaction.delete(awardRef);
    const before: number = xp[swamper] ?? 0;
    const after = Math.max(0, before + amount);
    transaction.update(teamRef(db, uid), {
      xp: { ...xp, [swamper]: after },
      ...tasks,
    });
    const { level } = levelOf(after);
    return { swamper, amount, level, grew: level > levelOf(before).level };
  });
}

/** A track planned per week has no target for the day, so any amount counts. */
export function metToday(track: Track, today: string): boolean {
  const { logged, left, week } = planTrack(track, today);
  return logged > 0 && (week !== null || left === 0);
}
