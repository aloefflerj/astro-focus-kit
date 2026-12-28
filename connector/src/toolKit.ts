import type { Db } from '@afk/shared';
import { earn, nameOfSwamper, type Finished } from '@afk/shared/team';
import { z } from 'zod';
import { isRealDay } from './names';

// It writes code to go faster, which Workers don't allow. Here, because it has
// to come before any schema is made.
z.config({ jitless: true });

/** Something Claude can fix or ask the user about. Its text is shown to Claude. */
export class Problem extends Error {}

export const text = (max: number) => z.string().trim().min(1).max(max);
export const day = z.string().refine(isRealDay, 'Use a real day as YYYY-MM-DD');

export const ADDS = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
} as const;
export const READS = { readOnlyHint: true, openWorldHint: false } as const;

export interface Context {
  db: Db;
  uid: string;
  today: string;
  now: Date;
}

export interface Tool {
  name: string;
  title: string;
  description: string;
  schema: z.ZodType;
  annotations: object;
  run(context: Context, args: never): Promise<object>;
}

/** Only so that `args` gets its type from the schema. */
export const tool = <S extends z.ZodType>(
  definition: Omit<Tool, 'schema' | 'run'> & {
    schema: S;
    run(context: Context, args: z.output<S>): Promise<object>;
  }
): Tool => definition;

/** One that is gone or was never there: Claude must not invent ids. */
export function known<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find((other) => other.id === id);
  if (!item) throw new Problem(`Nothing has the id ${id}. Read again first.`);
  return item;
}

interface Partner {
  name: string;
  xp: number;
  level: number;
  leveledUp: boolean;
}

/** The XP that finishing it gave, to tell the user. Without it, the tick still counts. */
export async function reward(
  db: Db,
  uid: string,
  finished: Finished,
  done: boolean
): Promise<{ partner?: Partner }> {
  const earned = await earn(db, uid, finished, done).catch(() => null);
  if (!earned) return {};
  const { swamper, amount, level, grew } = earned;
  return {
    partner: {
      name: nameOfSwamper(swamper),
      xp: amount,
      level,
      leveledUp: grew,
    },
  };
}
