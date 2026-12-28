import {
  addListItem,
  addToInbox,
  createGoal,
  createList,
  createRoutine,
  createTask,
  createTrack,
  dayKeyOf,
  dayNumber,
  isRoutineDay,
  listGoals,
  listInbox,
  listLists,
  listProjects,
  listRoutines,
  listTasksBetween,
  listTracks,
  logTrack,
  planTrack,
  setGoalDone,
  setListItemDone,
  setRoutineDone,
  setTaskDone,
  type Db,
} from '@afk/shared';
import { earn, metToday, nameOfSwamper, type Finished } from '@afk/shared/team';
import { z } from 'zod';
import { SignedOutError } from './firebase';
import { isRealDay, simplify, todayIn } from './names';

export interface ToolDeps {
  timeZone: string;
  now(): Date;
  /** Runs `work` signed in as the user. */
  withUser<T>(work: (db: Db, uid: string) => Promise<T>): Promise<T>;
  /** The reminders need to know. */
  onNewRoutine?(): void;
}

// It writes code to go faster, which Workers don't allow
z.config({ jitless: true });

/** Something Claude can fix or ask the user about. Its text is shown to Claude. */
class Problem extends Error {}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const text = (max: number) => z.string().trim().min(1).max(max);
const day = z.string().refine(isRealDay, 'Use a real day as YYYY-MM-DD');
const weekdays = z
  .array(z.int().min(0).max(6))
  .min(1)
  .transform((days) => [...new Set(days)].sort())
  .describe('0 is Sunday, 6 is Saturday');

const ADDS = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
} as const;
const READS = { readOnlyHint: true, openWorldHint: false } as const;

export const instructions = (timeZone: string, now: Date) =>
  `Astro Focus Kit is where the user keeps tasks, lists, notes, routines, tracks and goals.
Today is ${todayIn(timeZone, now)} (${timeZone}).
Keep names in the user's own language and words. Read before changing something that exists, to get its id.
Where things go: shopping and similar go on a list; something to do on a day is a task; a habit is a routine; an amount to finish by a date (a book, a course) is a track; something for a whole year is a goal; anything unclear is a note for the inbox.
Websites are blocked for the user while today has unfinished tasks. Only check off what the user says is done.`;

interface Context {
  db: Db;
  uid: string;
  today: string;
  now: Date;
}

interface Tool {
  name: string;
  title: string;
  description: string;
  schema: z.ZodType;
  annotations: object;
  run(context: Context, args: never): Promise<object>;
}

/** Only so that `args` gets its type from the schema. */
const tool = <S extends z.ZodType>(
  definition: Omit<Tool, 'schema' | 'run'> & {
    schema: S;
    run(context: Context, args: z.output<S>): Promise<object>;
  }
): Tool => definition;

/** One that is gone or was never there: Claude must not invent ids. */
function known<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find((other) => other.id === id);
  if (!item) throw new Problem(`Nothing has the id ${id}. Read again first.`);
  return item;
}

/** The XP that finishing it gave, to tell the user. Without it, the tick still counts. */
async function reward(db: Db, uid: string, finished: Finished, done: boolean) {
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

const tools: Tool[] = [
  tool({
    name: 'get_today',
    title: 'See today',
    description:
      "Today's tasks, the routines and tracks for today, and how much of each track to do.",
    schema: z.object({}),
    annotations: READS,
    run: async ({ db, uid, today }) => {
      const [tasks, routines, tracks] = await Promise.all([
        listTasksBetween(db, uid, today, today),
        listRoutines(db, uid),
        listTracks(db, uid),
      ]);
      return {
        today,
        tasks: tasks.map(({ id, title, status }) => ({
          id,
          title,
          done: status === 'done',
        })),
        routines: routines
          .filter((routine) => isRoutineDay(routine, today))
          .map(({ id, name, time, doneDays }) => ({
            id,
            name,
            time,
            done: doneDays.includes(today),
          })),
        tracks: tracks
          .map((track) => ({ track, plan: planTrack(track, today) }))
          .filter(({ plan }) => ['study', 'late'].includes(plan.status))
          .map(({ track, plan }) => ({
            id: track.id,
            name: track.name,
            unit: track.unit,
            dueDay: track.dueDay,
            late: plan.status === 'late',
            [track.weekTarget ? 'leftThisWeek' : 'leftToday']: plan.left,
          })),
      };
    },
  }),

  tool({
    name: 'read',
    title: 'Read from Astro',
    description:
      'Everything of one kind, with ids. Tasks come between two days, by default from today to six days later.',
    schema: z.object({
      kind: z.enum([
        'lists',
        'tasks',
        'inbox',
        'routines',
        'tracks',
        'goals',
        'projects',
      ]),
      from: day.optional().describe('Only for tasks'),
      to: day.optional().describe('Only for tasks'),
    }),
    annotations: READS,
    run: async ({ db, uid, today }, { kind, from = today, to }) => {
      switch (kind) {
        case 'lists':
          return listLists(db, uid);
        case 'inbox':
          return listInbox(db, uid);
        case 'tracks':
          return listTracks(db, uid);
        case 'goals':
          return listGoals(db, uid);
        case 'routines':
          // Years of days would only be noise
          return (await listRoutines(db, uid)).map(
            ({ doneDays, ...routine }) => ({
              ...routine,
              lastDone: [...doneDays].sort().at(-1) ?? null,
            })
          );
        case 'projects':
          return (await listProjects(db, uid)).map(
            ({ id, name, next, last }) => ({ id, name, next, last })
          );
        case 'tasks': {
          const until = to ?? dayKeyOf(dayNumber(from) + 6);
          const tasks = await listTasksBetween(db, uid, from, until);
          return tasks.map(({ id, title, description, day, status }) => ({
            id,
            title,
            description,
            day,
            done: status === 'done',
          }));
        }
      }
    },
  }),

  tool({
    name: 'add_to_list',
    title: 'Add to a list',
    description:
      'Adds one or more items to a list, found by its name. If there is no such list, ask the user before calling again with create_list.',
    schema: z.object({
      list: text(60).describe('The name of the list'),
      items: z.array(text(200)).min(1).max(50),
      create_list: z
        .boolean()
        .default(false)
        .describe('Only after the user agreed to a new list'),
    }),
    annotations: ADDS,
    run: async ({ db, uid, now }, { list: name, items, create_list }) => {
      const lists = await listLists(db, uid);
      let list = lists.find((l) => simplify(l.name) === simplify(name));
      if (!list) {
        const names = lists.map((l) => `"${l.name}"`).join(', ') || 'none';
        if (!create_list)
          throw new Problem(
            `There is no list called "${name}". The lists are: ${names}. Ask the user whether to use one of them or create it.`
          );
        const id = await createList(db, uid, name, now);
        list = { id, name, items: [] };
      }

      const start = +now;
      const added: string[] = [];
      const already: string[] = [];
      const seen = new Map(list.items.map((i) => [simplify(i.text), i]));
      for (const item of items) {
        const key = simplify(item);
        const same = seen.get(key);
        if (same && !same.done) {
          already.push(item);
          continue;
        }
        let id = same?.id;
        if (id) await setListItemDone(db, uid, id, false);
        else
          id = await addListItem(
            db,
            uid,
            list.id,
            item,
            new Date(start + added.length) // lists are sorted by it
          );
        seen.set(key, { id, text: item, done: false });
        added.push(item);
      }
      return { list: list.name, added, alreadyThere: already };
    },
  }),

  tool({
    name: 'add_task',
    title: 'Add a task',
    description:
      'Adds a task to a day, today if none is given. A task for today blocks websites until it is done.',
    schema: z.object({
      title: text(200),
      description: z.string().trim().max(5000).default(''),
      day: day.optional(),
    }),
    annotations: ADDS,
    run: async ({ db, uid, today }, { title, description, day = today }) => {
      if (day < today) throw new Problem(`${day} is over. Today is ${today}.`);
      const tasks = await listTasksBetween(db, uid, day, day);
      const order = Math.max(-1, ...tasks.map((task) => task.order)) + 1;
      const task = { title, description, day, order };
      return { id: await createTask(db, uid, task), title, day };
    },
  }),

  tool({
    name: 'add_note',
    title: 'Add a note',
    description: 'Writes something down in the inbox, to be sorted later.',
    schema: z.object({ text: text(200) }),
    annotations: ADDS,
    run: async ({ db, uid, now }, { text }) => ({
      id: await addToInbox(db, uid, text, now),
      text,
    }),
  }),

  tool({
    name: 'add_routine',
    title: 'Add a routine',
    description:
      'Adds a habit that comes back on some weekdays, or every month on a day. It never blocks websites.',
    schema: z.object({
      name: text(100),
      time: z
        .string()
        .regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/)
        .default('')
        .describe('HH:MM, or empty for any time'),
      weekdays: weekdays.optional().describe('0 is Sunday. All by default'),
      day_of_month: z
        .int()
        .min(1)
        .max(31)
        .optional()
        .describe('For a monthly one, instead of weekdays'),
    }),
    annotations: ADDS,
    run: async ({ db, uid, today }, { name, time, weekdays, day_of_month }) => {
      if (weekdays && day_of_month)
        throw new Problem('Use weekdays or day_of_month, not both.');
      const monthly = day_of_month ? { day: day_of_month, from: today } : null;
      const routine = { name, time, days: weekdays ?? ALL_DAYS, monthly };
      return { id: await createRoutine(db, uid, routine), ...routine };
    },
  }),

  tool({
    name: 'add_track',
    title: 'Add a track',
    description:
      'Adds something with an amount to finish by a day: a book, a course. It is planned per day, or per week with per_week.',
    schema: z.object({
      name: text(200),
      unit: text(40).describe('In the plural: pages, lessons'),
      total: z.int().min(1).max(100_000),
      done: z.int().min(0).default(0).describe('Already done'),
      due: day,
      weekdays: weekdays.optional().describe('0 is Sunday. All by default'),
      per_week: z.int().min(1).max(100_000).optional(),
    }),
    annotations: ADDS,
    run: async (
      { db, uid, today },
      { name, unit, total, done, due, weekdays, per_week }
    ) => {
      if (done > total) throw new Problem('More is done than the total.');
      if (due < today) throw new Problem(`${due} is over. Today is ${today}.`);
      const track = {
        name,
        unit,
        total,
        done,
        dueDay: due,
        studyDays: weekdays ?? ALL_DAYS,
        weekTarget: per_week ?? null,
      };
      const id = await createTrack(db, uid, track);
      const log = { logDay: null, logAmount: 0, weekAmount: 0 };
      const { target } = planTrack({ ...track, ...log }, today);
      return { id, ...track, [per_week ? 'perWeek' : 'today']: target };
    },
  }),

  tool({
    name: 'add_goal',
    title: 'Add a goal',
    description: 'Adds something for a whole year.',
    schema: z.object({
      name: text(100),
      year: z.int().min(2000).max(2100),
      next: z.string().trim().max(130).default('').describe('The next step'),
    }),
    annotations: ADDS,
    run: async ({ db, uid }, { name, year, next }) => {
      const links = { projectIds: [], trackIds: [], routineIds: [] };
      const id = await createGoal(db, uid, { name, year, next, ...links });
      return { id, name, year, next };
    },
  }),

  tool({
    name: 'set_done',
    title: 'Check something off',
    description:
      "Checks something off, or back on. For a routine it is today's turn. Use an id from reading.",
    schema: z.object({
      kind: z.enum(['list_item', 'task', 'routine', 'goal']),
      id: z.string(),
      done: z.boolean().default(true),
    }),
    annotations: { ...ADDS, idempotentHint: true },
    run: async ({ db, uid, today, now }, { kind, id, done }) => {
      switch (kind) {
        case 'list_item': {
          const lists = await listLists(db, uid);
          const item = known(
            lists.flatMap((list) => list.items),
            id
          );
          await setListItemDone(db, uid, id, done);
          return { name: item.text, done };
        }
        case 'task': {
          // A task can be from any day, so they aren't all read to find it.
          // The rules refuse one that doesn't exist.
          await setTaskDone(db, uid, id, done, now).catch((error) => {
            if (!['not-found', 'permission-denied'].includes(error?.code))
              throw error;
            known([], id);
          });
          return {
            id,
            done,
            ...(await reward(db, uid, { kind, id, day: today }, done)),
          };
        }
        case 'routine': {
          const { name } = known(await listRoutines(db, uid), id);
          await setRoutineDone(db, uid, id, today, done);
          return {
            name,
            day: today,
            done,
            ...(await reward(db, uid, { kind, id, day: today }, done)),
          };
        }
        case 'goal': {
          const { name } = known(await listGoals(db, uid), id);
          await setGoalDone(db, uid, id, done);
          return {
            name,
            done,
            ...(await reward(db, uid, { kind, id, day: today }, done)),
          };
        }
      }
    },
  }),

  tool({
    name: 'log_progress',
    title: 'Log progress',
    description:
      'Adds to what is done today on a track. It is how much was done, not the page the user is on: subtract what is already done. A negative amount takes it back.',
    schema: z.object({
      track_id: z.string(),
      amount: z.int().min(-100_000).max(100_000),
    }),
    annotations: ADDS,
    run: async ({ db, uid, today }, { track_id, amount }) => {
      known(await listTracks(db, uid), track_id);
      await logTrack(db, uid, track_id, amount, today);
      const track = known(await listTracks(db, uid), track_id);
      const { name, done, total, unit } = track;
      const xp = await reward(
        db,
        uid,
        { kind: 'track', id: track_id, day: today },
        metToday(track, today)
      );
      return {
        name,
        done,
        total,
        unit,
        left: planTrack(track, today).left,
        ...xp,
      };
    },
  }),
];

const byName = new Map(tools.map((tool) => [tool.name, tool]));

/** What Claude is told about each tool. */
export const toolList = tools.map(
  ({ name, title, description, schema, annotations }) => ({
    name,
    title,
    description,
    inputSchema: z.toJSONSchema(schema, { io: 'input' }),
    annotations,
  })
);

export interface ToolResult {
  content: [{ type: 'text'; text: string }];
  isError: boolean;
}

const answer = (text: string, isError = false): ToolResult => ({
  content: [{ type: 'text', text }],
  isError,
});

/** Null when there is no such tool. */
export async function runTool(
  { timeZone, now, withUser, onNewRoutine }: ToolDeps,
  name: string,
  input: unknown
): Promise<ToolResult | null> {
  const tool = byName.get(name);
  if (!tool) return null;
  const parsed = tool.schema.safeParse(input ?? {});
  if (!parsed.success) return answer(z.prettifyError(parsed.error), true);

  const at = now();
  const today = todayIn(timeZone, at);
  try {
    const result = await withUser((db, uid) =>
      tool.run({ db, uid, today, now: at }, parsed.data as never)
    );
    if (name === 'add_routine') onNewRoutine?.();
    return answer(JSON.stringify(result));
  } catch (error) {
    if (error instanceof Problem) return answer(error.message, true);
    if (error instanceof SignedOutError)
      return answer(
        "Astro's sign-in ended. The user needs to disconnect and connect Astro again in Claude's connector settings.",
        true
      );
    console.error(error);
    return answer(
      'Astro could not do this. Some of it may have been saved: read again before retrying.',
      true
    );
  }
}
