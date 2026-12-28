import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
  Timestamp,
  type Firestore,
  updateDoc,
} from 'firebase/firestore/lite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addListItem,
  addSite,
  addToInbox,
  askToOpen,
  createGoal,
  createList,
  createProject,
  createRoutine,
  createTask,
  createTrack,
  DEFAULT_SITES,
  deleteGoal,
  deleteInboxItem,
  deleteList,
  deleteListItems,
  deleteProject,
  deleteRoutine,
  deleteTask,
  deleteTrack,
  ensureProfile,
  finishStep,
  getProfile,
  getRemote,
  InvalidSiteError,
  inboxToList,
  inboxToTask,
  listGoals,
  listInbox,
  listLists,
  listProjects,
  listReasons,
  listRoutines,
  listTasks,
  listTasksBetween,
  listTracks,
  loadProfilePart,
  loadSnapshot,
  logTrack,
  moveTasks,
  procrastinate,
  removeSite,
  renameList,
  setGoalDone,
  setListItemDone,
  setProcrastinationMinutes,
  setRoutineDone,
  setTaskDone,
  stopProcrastinating,
  updateGoal,
  updateProject,
  updateRoutine,
  updateSite,
  updateTask,
  updateTrack,
} from '../src';

const now = new Date(2026, 11, 25, 15, 0, 0);
const TODAY = '2026-12-25';

let app: FirebaseApp;
let db: Firestore;
let uid: string;

// Every test is a new user, checked against the real rules in firebase.json.
beforeEach(() => {
  uid = randomUUID();
  app = initializeApp(
    { projectId: 'demo-astro-focus-kit', apiKey: 'demo' },
    uid
  );
  db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080, {
    mockUserToken: { sub: uid },
  });
});
afterEach(() => deleteApp(app));

const newTask = (title: string, day = TODAY, order = 0) =>
  createTask(db, uid, { title, description: '', day, order });

describe('profile', () => {
  it('is created with the defaults', async () => {
    const expected = {
      name: 'Ana',
      sites: DEFAULT_SITES,
      procrastinationMinutes: 20,
      procrastinatingUntil: null,
      focusUntil: null,
    };
    expect(await getProfile(db, uid)).toBeNull();
    expect(await ensureProfile(db, uid, 'Ana')).toEqual(expected);
    expect(await getProfile(db, uid)).toEqual(expected);
  });

  it('is left alone when it already exists', async () => {
    await ensureProfile(db, uid, 'Ana');
    await setProcrastinationMinutes(db, uid, 5);
    const profile = await ensureProfile(db, uid, 'Other');
    expect(profile).toMatchObject({ name: 'Ana', procrastinationMinutes: 5 });
    expect(await getProfile(db, uid)).toEqual(profile);
  });

  it('gets its name later when it was created without one', async () => {
    await ensureProfile(db, uid, '');
    expect((await ensureProfile(db, uid, 'Ana')).name).toBe('Ana');
    expect((await getProfile(db, uid))?.name).toBe('Ana');
  });

  it('ignores site entries that are not text', async () => {
    await setDoc(doc(db, 'users', uid), {
      name: '',
      sites: { good: 'a.com', bad: 42 },
      procrastinationMinutes: 20,
      procrastinatingUntil: null,
    });
    expect((await getProfile(db, uid))?.sites).toEqual({ good: 'a.com' });
  });
});

describe('sites', () => {
  beforeEach(() => ensureProfile(db, uid, 'Ana'));
  const sites = async () => (await getProfile(db, uid))!.sites;

  it('adds a site in its normal form', async () => {
    const id = await addSite(db, uid, 'https://www.example.com/');
    expect(await sites()).toEqual({ ...DEFAULT_SITES, [id]: 'example.com' });
  });

  it('changes and removes one site without touching the others', async () => {
    await updateSite(db, uid, 'twitch-tv', 'https://kick.com');
    expect(await sites()).toEqual({
      ...DEFAULT_SITES,
      'twitch-tv': 'kick.com',
    });

    await removeSite(db, uid, 'twitch-tv');
    const others: Record<string, string> = { ...DEFAULT_SITES };
    delete others['twitch-tv'];
    expect(await sites()).toEqual(others);
  });

  it('rejects something that is not a site', async () => {
    await expect(addSite(db, uid, '')).rejects.toThrow(InvalidSiteError);
    await expect(updateSite(db, uid, 'youtube', 'nope')).rejects.toThrow(
      InvalidSiteError
    );
    expect(await sites()).toEqual(DEFAULT_SITES);
  });
});

describe('tasks', () => {
  it('are created with the default state', async () => {
    const id = await createTask(db, uid, {
      title: 'Report',
      description: 'Two pages',
      day: TODAY,
      order: 3,
    });
    expect(await listTasks(db, uid)).toEqual([
      {
        id,
        title: 'Report',
        description: 'Two pages',
        type: 'binary',
        status: 'onCourse',
        urgent: false,
        important: false,
        order: 3,
        day: TODAY,
        conclusionDate: null,
      },
    ]);
  });

  it('can be edited, finished, reopened and deleted', async () => {
    const id = await newTask('Report');
    const only = async () => (await listTasks(db, uid))[0];

    await updateTask(db, uid, id, {
      title: 'Final report',
      description: 'Soon',
    });
    expect(await only()).toMatchObject({
      title: 'Final report',
      description: 'Soon',
    });

    await setTaskDone(db, uid, id, true, now);
    expect(await only()).toMatchObject({
      status: 'done',
      conclusionDate: +now,
    });

    await setTaskDone(db, uid, id, false, now);
    expect(await only()).toMatchObject({
      status: 'todo',
      conclusionDate: null,
    });

    await deleteTask(db, uid, id);
    expect(await listTasks(db, uid)).toEqual([]);
  });

  it('are listed by day and order, including both ends of a range', async () => {
    await newTask('after', '2026-12-28');
    await newTask('last', '2026-12-27');
    await newTask('second', '2026-12-21', 1);
    await newTask('first', '2026-12-21', 0);
    await newTask('before', '2026-12-20');

    const titles = (tasks: { title: string }[]) =>
      tasks.map(({ title }) => title);
    expect(
      titles(await listTasksBetween(db, uid, '2026-12-21', '2026-12-27'))
    ).toEqual(['first', 'second', 'last']);
    expect(titles(await listTasks(db, uid))).toEqual([
      'before',
      'first',
      'second',
      'last',
      'after',
    ]);
  });

  it('move together or not at all', async () => {
    const a = await newTask('a', TODAY, 0);
    const b = await newTask('b', TODAY, 1);

    await moveTasks(db, uid, [
      { id: b, day: TODAY, order: 0 },
      { id: a, day: '2026-12-26', order: 4 },
    ]);
    const moved = await listTasks(db, uid);
    expect(moved.map(({ id, day, order }) => ({ id, day, order }))).toEqual([
      { id: b, day: TODAY, order: 0 },
      { id: a, day: '2026-12-26', order: 4 },
    ]);

    await expect(
      moveTasks(db, uid, [
        { id: a, day: TODAY, order: 9 },
        { id: 'missing', day: TODAY, order: 0 },
      ])
    ).rejects.toThrow();
    expect(await listTasks(db, uid)).toEqual(moved);
  });
});

describe('tracks', () => {
  const input = {
    name: 'Book',
    unit: 'pages',
    total: 100,
    done: 10,
    dueDay: '2027-01-10',
    studyDays: [1, 3],
    weekTarget: null,
  };
  const only = async () => (await listTracks(db, uid))[0];

  it('add up the week, from Monday to Sunday', async () => {
    const id = await createTrack(db, uid, { ...input, weekTarget: 10 });
    const log = async (amount: number, day: string) => {
      await logTrack(db, uid, id, amount, day);
      const { logAmount, weekAmount } = await only();
      return [logAmount, weekAmount];
    };
    expect(await log(3, '2026-12-28')).toEqual([3, 3]);
    expect(await log(4, '2027-01-03')).toEqual([4, 7]);
    expect(await log(-4, '2027-01-03')).toEqual([0, 3]);
    expect(await log(2, '2027-01-04')).toEqual([2, 2]);
    expect(await only()).toMatchObject({ weekTarget: 10, done: 15 });
  });

  it('can be created, edited and deleted', async () => {
    const id = await createTrack(db, uid, input);
    expect(await only()).toEqual({
      id,
      ...input,
      logDay: null,
      logAmount: 0,
      weekAmount: 0,
    });

    await updateTrack(db, uid, id, { ...input, name: 'Other', total: 90 });
    expect(await only()).toMatchObject({ name: 'Other', total: 90, done: 10 });

    await deleteTrack(db, uid, id);
    expect(await listTracks(db, uid)).toEqual([]);
  });

  it('are listed by due day', async () => {
    await createTrack(db, uid, { ...input, name: 'later' });
    await createTrack(db, uid, {
      ...input,
      name: 'sooner',
      dueDay: '2027-01-02',
    });
    const names = (await listTracks(db, uid)).map(({ name }) => name);
    expect(names).toEqual(['sooner', 'later']);
  });

  it('add up what is logged on one day and start again on the next', async () => {
    const id = await createTrack(db, uid, input);
    await logTrack(db, uid, id, 5, TODAY);
    await logTrack(db, uid, id, 3, TODAY);
    expect(await only()).toMatchObject({
      done: 18,
      logDay: TODAY,
      logAmount: 8,
    });

    await logTrack(db, uid, id, 2, '2026-12-26');
    expect(await only()).toMatchObject({
      done: 20,
      logDay: '2026-12-26',
      logAmount: 2,
    });
  });

  it('keep what was logged later when an earlier day is filled in', async () => {
    const id = await createTrack(db, uid, { ...input, weekTarget: 10 });
    // A Monday, and then the Sunday before it
    await logTrack(db, uid, id, 5, '2026-12-28');
    await logTrack(db, uid, id, 3, '2026-12-27');
    const monday = { logDay: '2026-12-28', logAmount: 5 };
    expect(await only()).toMatchObject({ ...monday, done: 18, weekAmount: 5 });

    await logTrack(db, uid, id, 2, '2026-12-29');
    await logTrack(db, uid, id, 4, '2026-12-28');
    expect(await only()).toMatchObject({
      done: 24,
      logDay: '2026-12-29',
      logAmount: 2,
      weekAmount: 11,
    });
  });

  it('count both when two devices log at once', async () => {
    const id = await createTrack(db, uid, input);
    await Promise.all([
      logTrack(db, uid, id, 5, TODAY),
      logTrack(db, uid, id, 3, TODAY),
    ]);
    expect(await only()).toMatchObject({ done: 18, logAmount: 8 });
  });

  it('stop at the total, and can be undone exactly', async () => {
    const id = await createTrack(db, uid, input);
    await logTrack(db, uid, id, 500, TODAY);
    expect(await only()).toMatchObject({ done: 100, logAmount: 90 });
    await logTrack(db, uid, id, -90, TODAY);
    expect(await only()).toMatchObject({ done: 10, logAmount: 0 });
  });
});

describe('the computer that opens projects', () => {
  const ref = () => doc(db, 'users', uid, 'remote', 'computer');

  it('is asked for a project', async () => {
    expect(await getRemote(db, uid)).toBeNull();
    await expect(askToOpen(db, uid, 'p1')).rejects.toThrow();

    const chosen = { computer: 'c1', name: 'DESKTOP' };
    const idle = { projectId: '', status: 'idle', askedAt: null };
    await setDoc(ref(), { ...chosen, ...idle });
    await askToOpen(db, uid, 'p1');
    expect(await getRemote(db, uid)).toEqual({
      name: 'DESKTOP',
      projectId: 'p1',
      status: 'asked',
    });
    const askedAt = (await getDoc(ref())).data()?.askedAt.toMillis();
    expect(Math.abs(askedAt - Date.now())).toBeLessThan(60_000);
  });
});

describe('projects', () => {
  const input = {
    name: 'colony-assault',
    next: 'fix ant pathfinding',
    last: 'added the tunnel tiles',
    repoUrl: 'https://github.com/ana/colony-assault',
    notionUrl: '',
  };
  const later = new Date(now.getTime() + 60_000);
  const only = async () => (await listProjects(db, uid))[0];

  it('can be created, edited and deleted', async () => {
    const id = await createProject(db, uid, input, now);
    expect(await only()).toEqual({ id, ...input, updatedAt: now.getTime() });

    const edited = { ...input, name: 'ants', repoUrl: '' };
    await updateProject(db, uid, id, edited, later);
    expect(await only()).toEqual({ id, ...edited, updatedAt: later.getTime() });

    await deleteProject(db, uid, id);
    expect(await listProjects(db, uid)).toEqual([]);
  });

  it('are listed with the last one updated first', async () => {
    const id = await createProject(db, uid, { ...input, name: 'old' }, now);
    await createProject(db, uid, { ...input, name: 'new' }, later);
    const names = async () =>
      (await listProjects(db, uid)).map(({ name }) => name);
    expect(await names()).toEqual(['new', 'old']);

    const evenLater = new Date(later.getTime() + 1);
    await finishStep(db, uid, id, { finished: '', next: 'go' }, evenLater);
    expect(await names()).toEqual(['old', 'new']);
  });

  it('keep the finished step, even when it is saved twice', async () => {
    const id = await createProject(db, uid, input, now);
    const step = { finished: input.next, next: 'test with 50 ants' };
    await finishStep(db, uid, id, step, later);
    await finishStep(db, uid, id, step, later);
    expect(await only()).toMatchObject({
      last: 'fix ant pathfinding',
      next: 'test with 50 ants',
      updatedAt: later.getTime(),
    });
  });

  it('keep the last thing done when there was no step to finish', async () => {
    const id = await createProject(db, uid, { ...input, next: '' }, now);
    await finishStep(
      db,
      uid,
      id,
      { finished: '', next: 'draw a queen' },
      later
    );
    expect(await only()).toMatchObject({
      last: 'added the tunnel tiles',
      next: 'draw a queen',
    });
  });
});

describe('routines', () => {
  const input = {
    name: 'Exercise',
    time: '20:00',
    days: [1, 3, 5],
    monthly: null,
  };
  const only = async () => (await listRoutines(db, uid))[0];

  it('can be created, edited without losing history, and deleted', async () => {
    const id = await createRoutine(db, uid, input);
    expect(await only()).toEqual({ id, ...input, doneDays: [] });

    await setRoutineDone(db, uid, id, TODAY, true);
    const edited = {
      name: 'Run',
      time: '',
      days: [6],
      monthly: { day: 24, from: TODAY },
    };
    await updateRoutine(db, uid, id, edited);
    expect(await only()).toEqual({ id, ...edited, doneDays: [TODAY] });

    await deleteRoutine(db, uid, id);
    expect(await listRoutines(db, uid)).toEqual([]);
  });

  it('are listed by time, then those without one by name', async () => {
    for (const [name, time] of [
      ['Water', ''],
      ['Read', '20:00'],
      ['Meditate', ''],
      ['Plan', '09:00'],
    ])
      await createRoutine(db, uid, { ...input, name, time });
    const names = (await listRoutines(db, uid)).map(({ name }) => name);
    expect(names).toEqual(['Plan', 'Read', 'Meditate', 'Water']);
  });

  it('save a day once when two devices tick it, and can untick it', async () => {
    const id = await createRoutine(db, uid, input);
    await setRoutineDone(db, uid, id, '2026-12-23', true);
    await Promise.all([
      setRoutineDone(db, uid, id, TODAY, true),
      setRoutineDone(db, uid, id, TODAY, true),
    ]);
    expect((await only()).doneDays).toEqual(['2026-12-23', TODAY]);

    await setRoutineDone(db, uid, id, TODAY, false);
    expect((await only()).doneDays).toEqual(['2026-12-23']);
  });

  it('do not count as tasks that block sites', async () => {
    await ensureProfile(db, uid, 'Ana');
    await createRoutine(db, uid, { ...input, days: [0, 1, 2, 3, 4, 5, 6] });
    expect((await loadSnapshot(db, uid, now)).tasksTotal).toBe(0);
  });
});

describe('goals', () => {
  const input = {
    name: 'Publish a game',
    year: 2027,
    next: 'Finish the demo',
    projectIds: [],
    trackIds: [],
    routineIds: [],
  };

  it('are kept by year and name, with the finished ones last', async () => {
    const run = await createGoal(db, uid, { ...input, name: 'Run 10 km' });
    const game = await createGoal(db, uid, input);
    const old = await createGoal(db, uid, { ...input, year: 2026 });
    const read = await createGoal(db, uid, { ...input, name: 'Read' });
    await setGoalDone(db, uid, game, true);
    const ids = (await listGoals(db, uid)).map(({ id }) => id);
    expect(ids).toEqual([old, read, run, game]);
  });

  it('can be edited without losing whether they are done', async () => {
    const id = await createGoal(db, uid, input);
    await setGoalDone(db, uid, id, true);
    const changed = { ...input, next: '', projectIds: ['a'.repeat(20)] };
    await updateGoal(db, uid, id, changed);
    expect(await listGoals(db, uid)).toEqual([{ id, ...changed, done: true }]);
    await deleteGoal(db, uid, id);
    expect(await listGoals(db, uid)).toEqual([]);
  });
});

describe('inbox', () => {
  const later = new Date(now.getTime() + 1000);
  const today = '2026-12-26';

  it('keeps things in the order they were written', async () => {
    const first = await addToInbox(db, uid, 'Call the dentist', now);
    const second = await addToInbox(db, uid, 'Bread', later);
    expect(await listInbox(db, uid)).toEqual([
      { id: first, text: 'Call the dentist' },
      { id: second, text: 'Bread' },
    ]);
    await deleteInboxItem(db, uid, first);
    expect(await listInbox(db, uid)).toHaveLength(1);
  });

  it('makes one task, after the others, even when asked twice', async () => {
    await createTask(db, uid, {
      title: 'Run',
      description: '',
      day: today,
      order: 4,
    });
    const id = await addToInbox(db, uid, 'Call the dentist', now);
    await inboxToTask(db, uid, id, today);
    await inboxToTask(db, uid, id, today);
    expect(await listInbox(db, uid)).toEqual([]);
    const tasks = await listTasksBetween(db, uid, today, today);
    expect(tasks.map(({ title, order }) => [title, order])).toEqual([
      ['Run', 4],
      ['Call the dentist', 5],
    ]);
  });

  it('moves to a list once, even when asked twice', async () => {
    const list = await createList(db, uid, 'Shopping', now);
    const id = await addToInbox(db, uid, 'Bread', now);
    await inboxToList(db, uid, id, list, later);
    await inboxToList(db, uid, id, list, later);
    expect(await listInbox(db, uid)).toEqual([]);
    expect((await listLists(db, uid))[0].items).toMatchObject([
      { text: 'Bread', done: false },
    ]);
  });

  it('stays in the inbox when the list was deleted', async () => {
    const list = await createList(db, uid, 'Shopping', now);
    const id = await addToInbox(db, uid, 'Bread', now);
    await deleteList(db, uid, list);
    await expect(inboxToList(db, uid, id, list, later)).rejects.toThrow();
    expect(await listInbox(db, uid)).toHaveLength(1);
  });
});

describe('lists', () => {
  const at = (seconds: number) => new Date(now.getTime() + seconds * 1000);

  it('keep their items, in the order they were added', async () => {
    const food = await createList(db, uid, 'Food', at(0));
    const shop = await createList(db, uid, 'Shopping', at(1));
    const bread = await addListItem(db, uid, shop, 'Bread', at(2));
    const soup = await addListItem(db, uid, food, 'Soup', at(3));
    const coffee = await addListItem(db, uid, shop, 'Coffee', at(4));
    await setListItemDone(db, uid, bread, true);
    await renameList(db, uid, shop, 'Market');

    expect(await listLists(db, uid)).toEqual([
      {
        id: food,
        name: 'Food',
        items: [{ id: soup, text: 'Soup', done: false }],
      },
      {
        id: shop,
        name: 'Market',
        items: [
          { id: bread, text: 'Bread', done: true },
          { id: coffee, text: 'Coffee', done: false },
        ],
      },
    ]);

    await deleteListItems(db, uid, [bread]);
    expect((await listLists(db, uid))[1].items).toHaveLength(1);
  });

  it('are deleted with their items, and only theirs', async () => {
    const food = await createList(db, uid, 'Food', at(0));
    const shop = await createList(db, uid, 'Shopping', at(1));
    await addListItem(db, uid, food, 'Soup', at(2));
    await addListItem(db, uid, shop, 'Bread', at(3));
    await deleteList(db, uid, shop);
    expect((await listLists(db, uid)).map(({ name }) => name)).toEqual([
      'Food',
    ]);
    const left = await getDocs(collection(db, 'users', uid, 'listItems'));
    expect(left.docs.map((item) => item.data().text)).toEqual(['Soup']);
  });
});

describe('procrastination', () => {
  beforeEach(() => ensureProfile(db, uid, 'Ana'));
  const input = { content: 'Tired', siteId: 'youtube', siteUrl: 'youtube.com' };

  it('saves the reason and the end time together', async () => {
    const until = await procrastinate(db, uid, input, 20, now);
    expect(until).toBe(+now + 1_200_000);
    expect((await getProfile(db, uid))?.procrastinatingUntil).toBe(until);
    expect(await listReasons(db, uid)).toEqual([
      { id: expect.any(String), ...input, createdAt: +now },
    ]);
  });

  it('changes nothing when the reason is invalid', async () => {
    await expect(
      procrastinate(db, uid, { ...input, content: '' }, 20, now)
    ).rejects.toThrow();
    expect((await getProfile(db, uid))?.procrastinatingUntil).toBeNull();
    expect(await listReasons(db, uid)).toEqual([]);
  });

  it('can be stopped early', async () => {
    await procrastinate(db, uid, input, 20, now);
    await stopProcrastinating(db, uid);
    expect((await getProfile(db, uid))?.procrastinatingUntil).toBeNull();
  });
});

describe('loadSnapshot', () => {
  it("counts only today's tasks", async () => {
    await ensureProfile(db, uid, 'Ana');
    const done = await newTask('done');
    await setTaskDone(db, uid, done, true, now);
    await newTask('open');
    await newTask('yesterday', '2026-12-24');
    await newTask('tomorrow', '2026-12-26');

    expect(await loadSnapshot(db, uid, now)).toEqual({
      day: TODAY,
      fetchedAt: +now,
      sites: DEFAULT_SITES,
      tasksTotal: 2,
      tasksDone: 1,
      procrastinationMinutes: 20,
      procrastinatingUntil: null,
      focusUntil: null,
    });
  });

  it('can read only the profile again', async () => {
    expect(await loadProfilePart(db, uid)).toBeNull();
    await ensureProfile(db, uid, 'Ana');
    const focusUntil = +now + 60_000;
    await updateDoc(doc(db, 'users', uid), {
      focusUntil: Timestamp.fromMillis(focusUntil),
    });
    expect(await loadProfilePart(db, uid)).toEqual({
      sites: DEFAULT_SITES,
      procrastinationMinutes: 20,
      procrastinatingUntil: null,
      focusUntil,
    });
  });

  it('creates a missing profile', async () => {
    expect((await loadSnapshot(db, uid, now)).sites).toEqual(DEFAULT_SITES);
    expect(await getProfile(db, uid)).not.toBeNull();
  });

  it('uses the default sites when the user removed all of theirs', async () => {
    await setDoc(doc(db, 'users', uid), {
      name: '',
      sites: {},
      procrastinationMinutes: 20,
      procrastinatingUntil: null,
    });
    expect((await loadSnapshot(db, uid, now)).sites).toEqual(DEFAULT_SITES);
  });
});
