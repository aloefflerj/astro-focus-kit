import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  arrayUnion,
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const profile = {
  name: 'Alice',
  sites: { youtube: 'youtube.com' },
  procrastinationMinutes: 20,
  procrastinatingUntil: null,
};
const task = {
  title: 'Write the report',
  description: '',
  type: 'binary',
  status: 'onCourse',
  urgent: false,
  important: false,
  order: 0,
  day: '2026-12-25',
  conclusionDate: null,
};
const reason = {
  content: 'I need a break',
  siteId: 'youtube',
  siteUrl: 'youtube.com',
  createdAt: Timestamp.now(),
};

const track = {
  name: 'Operating systems',
  unit: 'topics',
  total: 14,
  done: 5,
  dueDay: '2027-01-10',
  studyDays: [1, 3, 5],
  logDay: null,
  logAmount: 0,
};

const project = {
  name: 'colony-assault',
  next: 'fix ant pathfinding',
  last: '',
  repoUrl: 'https://github.com/alice/colony-assault',
  notionUrl: '',
  updatedAt: Timestamp.now(),
};

const routine = {
  name: 'Exercise',
  time: '20:00',
  days: [1, 3, 5],
  doneDays: ['2026-12-23', '2026-12-25'],
};

const list = { name: 'Shopping', createdAt: Timestamp.now() };
const listItem = {
  listId: 'l1',
  text: 'Bread',
  done: false,
  createdAt: Timestamp.now(),
};

const ID = 'abcdefghij0123456789';
const goal = {
  name: 'Publish a game',
  year: 2027,
  next: 'Finish the demo',
  done: false,
  projectIds: [ID],
  trackIds: [],
  routineIds: [ID, ID.toUpperCase()],
};

const inboxItem = { text: 'Call the dentist', createdAt: Timestamp.now() };

const remote = {
  computer: 'c1',
  name: 'DESKTOP',
  projectId: 'p1',
  status: 'asked',
  askedAt: Timestamp.now(),
};

const PROFILE = 'users/alice';
const REMOTE = 'users/alice/remote/computer';
const INBOX_ITEM = 'users/alice/inbox/n1';
const GOAL = 'users/alice/goals/g1';
const LIST = 'users/alice/lists/l1';
const LIST_ITEM = 'users/alice/listItems/i1';
const ROUTINE = 'users/alice/routines/h1';
const PROJECT = 'users/alice/projects/p1';
const TRACK = 'users/alice/tracks/k1';
const TASK = 'users/alice/tasks/t1';
const REASON = 'users/alice/reasons/r1';

const fence = { name: 'Drawings', createdAt: Timestamp.now() };
const sheep = {
  plot: 0,
  note: 'A hand',
  day: '2026-12-27',
  createdAt: Timestamp.now(),
};
const picture = (size: number) => ({
  image: Bytes.fromUint8Array(new Uint8Array(size)),
});

let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore();
const signedOut = () => env.unauthenticatedContext().firestore();
const without = (data: object, key: string) =>
  Object.fromEntries(Object.entries(data).filter(([name]) => name !== key));

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-afk-rules',
    firestore: { rules: readFileSync('firebase/firestore.rules', 'utf8') },
  });
});
afterAll(() => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, PROFILE), profile);
    await setDoc(doc(db, TASK), task);
    await setDoc(doc(db, REASON), reason);
    await setDoc(doc(db, TRACK), track);
    await setDoc(doc(db, PROJECT), project);
    await setDoc(doc(db, REMOTE), remote);
    await setDoc(doc(db, ROUTINE), routine);
    await setDoc(doc(db, LIST), list);
    await setDoc(doc(db, INBOX_ITEM), inboxItem);
    await setDoc(doc(db, GOAL), goal);
    await setDoc(doc(db, LIST_ITEM), listItem);
  });
});

describe('the owner', () => {
  it('can create, read and update their profile', async () => {
    await assertSucceeds(setDoc(doc(as('carol'), 'users/carol'), profile));
    await assertSucceeds(getDoc(doc(as('alice'), PROFILE)));
    await assertSucceeds(
      updateDoc(doc(as('alice'), PROFILE), {
        procrastinatingUntil: Timestamp.now(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(as('alice'), PROFILE), { focusUntil: Timestamp.now() })
    );
    await assertSucceeds(
      updateDoc(doc(as('alice'), PROFILE), { focusUntil: null })
    );
  });

  it('can check for a profile that does not exist yet', async () => {
    await assertSucceeds(getDoc(doc(as('carol'), 'users/carol')));
  });

  it('can create, list, update and delete tasks', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, 'users/alice/tasks/t2'), task));
    await assertSucceeds(getDocs(collection(db, 'users/alice/tasks')));
    await assertSucceeds(
      updateDoc(doc(db, TASK), {
        status: 'done',
        conclusionDate: Timestamp.now(),
      })
    );
    await assertSucceeds(deleteDoc(doc(db, TASK)));
  });

  it('can create, list, update and delete tracks', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, 'users/alice/tracks/k2'), track));
    await assertSucceeds(getDocs(collection(db, 'users/alice/tracks')));
    await assertSucceeds(
      updateDoc(doc(db, TRACK), {
        done: 14,
        logDay: '2026-12-26',
        logAmount: 9,
      })
    );
    await assertSucceeds(deleteDoc(doc(db, TRACK)));
  });

  it('can save a track with a weekly target', async () => {
    const ref = doc(as('alice'), TRACK);
    for (const weekTarget of [null, 1, 100_000])
      await assertSucceeds(
        setDoc(ref, { ...track, weekTarget, weekAmount: 3 })
      );
  });

  it.each([
    { weekTarget: 0 },
    { weekTarget: 1.5 },
    { weekTarget: '10' },
    { weekTarget: 100_001 },
    { weekAmount: -1 },
    { weekAmount: null },
    { weekAmount: 100_001 },
  ])('cannot save a track with %o', async (changes) => {
    await assertFails(
      setDoc(doc(as('alice'), TRACK), { ...track, ...changes })
    );
  });

  it('can create, list, update and delete projects', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, 'users/alice/projects/p2'), project));
    await assertSucceeds(getDocs(collection(db, 'users/alice/projects')));
    await assertSucceeds(
      updateDoc(doc(db, PROJECT), {
        next: '',
        last: 'fix ant pathfinding',
        updatedAt: Timestamp.now(),
      })
    );
    await assertSucceeds(deleteDoc(doc(db, PROJECT)));
  });

  it('can create, list, update and delete routines', async () => {
    const db = as('alice');
    const empty = { ...routine, time: '', doneDays: [] };
    await assertSucceeds(setDoc(doc(db, 'users/alice/routines/h2'), empty));
    await assertSucceeds(getDocs(collection(db, 'users/alice/routines')));
    await assertSucceeds(
      updateDoc(doc(db, ROUTINE), { doneDays: arrayUnion('2026-12-26') })
    );
    await assertSucceeds(deleteDoc(doc(db, ROUTINE)));
  });

  it.each([
    null,
    { day: 1, from: '2026-12-26' },
    { day: 31, from: '2026-12-26' },
  ])('can save a routine with monthly as %o', async (monthly) => {
    const ref = doc(as('alice'), ROUTINE);
    await assertSucceeds(setDoc(ref, { ...routine, monthly }));
    await assertSucceeds(
      updateDoc(ref, { doneDays: arrayUnion('2026-12-26') })
    );
  });

  it.each([
    5,
    { day: 0, from: '2026-12-26' },
    { day: 32, from: '2026-12-26' },
    { day: 1.5, from: '2026-12-26' },
    { day: 5, from: 'today' },
    { day: 5 },
    { day: 5, from: '2026-12-26', extra: 1 },
  ])('cannot save a routine with monthly as %o', async (monthly) => {
    await assertFails(
      setDoc(doc(as('alice'), ROUTINE), { ...routine, monthly })
    );
  });

  it('can keep ten years of a routine', async () => {
    const day = (n: number) =>
      new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
    const doneDays = Array.from({ length: 4000 }, (_, n) => day(n));
    const ref = doc(as('alice'), ROUTINE);
    await assertSucceeds(setDoc(ref, { ...routine, doneDays }));
    await assertFails(
      setDoc(ref, { ...routine, doneDays: [...doneDays, day(4000)] })
    );
  });

  it('can create, list, update and delete lists and their items', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, 'users/alice/lists/l2'), list));
    await assertSucceeds(setDoc(doc(db, 'users/alice/listItems/i2'), listItem));
    await assertSucceeds(getDocs(collection(db, 'users/alice/lists')));
    await assertSucceeds(getDocs(collection(db, 'users/alice/listItems')));
    await assertSucceeds(updateDoc(doc(db, LIST), { name: 'Food' }));
    await assertSucceeds(updateDoc(doc(db, LIST_ITEM), { done: true }));
    await assertSucceeds(deleteDoc(doc(db, LIST_ITEM)));
    await assertSucceeds(deleteDoc(doc(db, LIST)));
  });

  it('can create, list, update and delete goals', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, 'users/alice/goals/g2'), goal));
    await assertSucceeds(getDocs(collection(db, 'users/alice/goals')));
    await assertSucceeds(updateDoc(doc(db, GOAL), { done: true, next: '' }));
    await assertSucceeds(
      updateDoc(doc(db, GOAL), { projectIds: Array(50).fill(ID) })
    );
    await assertSucceeds(deleteDoc(doc(db, GOAL)));
  });

  it('can add, list and delete what is in the inbox', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, 'users/alice/inbox/n2'), inboxItem));
    await assertSucceeds(getDocs(collection(db, 'users/alice/inbox')));
    await assertSucceeds(deleteDoc(doc(db, INBOX_ITEM)));
  });

  it('can choose a computer, ask it for a project and forget it', async () => {
    const db = as('alice');
    await assertSucceeds(
      setDoc(doc(db, REMOTE), {
        ...remote,
        projectId: '',
        status: 'idle',
        askedAt: null,
      })
    );
    await assertSucceeds(getDoc(doc(db, REMOTE)));
    await assertSucceeds(updateDoc(doc(db, REMOTE), { status: 'opened' }));
    await assertSucceeds(deleteDoc(doc(db, REMOTE)));
    await assertFails(setDoc(doc(db, 'users/alice/remote/other'), remote));
  });

  it.each([
    ['a path', { path: 'C:\\Windows' }],
    ['a command', { command: 'calc.exe' }],
    ['another status', { status: 'run' }],
    ['a long project', { projectId: 'x'.repeat(41) }],
    ['no name', { name: '' }],
    ['a time as text', { askedAt: 'now' }],
  ])('cannot send the computer %s', async (_, change) => {
    await assertFails(
      setDoc(doc(as('alice'), REMOTE), { ...remote, ...change })
    );
  });

  it('can create and list reasons', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, 'users/alice/reasons/r2'), reason));
    await assertSucceeds(getDocs(collection(db, 'users/alice/reasons')));
  });

  it('cannot change or delete reasons, or delete the profile', async () => {
    const db = as('alice');
    await assertFails(updateDoc(doc(db, REASON), { content: 'changed' }));
    await assertFails(deleteDoc(doc(db, REASON)));
    await assertFails(deleteDoc(doc(db, PROFILE)));
  });

  it('cannot use documents outside the known collections', async () => {
    await assertFails(getDoc(doc(as('alice'), 'other/doc')));
    await assertFails(
      setDoc(doc(as('alice'), 'users/alice/other/doc'), { a: 1 })
    );
  });
});

describe.each([
  ['another user', () => as('bob')],
  ['a signed-out visitor', () => signedOut()],
])('%s', (_, getDb) => {
  it("cannot read any of Alice's data", async () => {
    const db = getDb();
    await assertFails(getDoc(doc(db, PROFILE)));
    await assertFails(getDoc(doc(db, TASK)));
    await assertFails(getDoc(doc(db, REASON)));
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(getDocs(collection(db, 'users/alice/tasks')));
    await assertFails(getDocs(collection(db, 'users/alice/reasons')));
    await assertFails(getDoc(doc(db, TRACK)));
    await assertFails(getDocs(collection(db, 'users/alice/tracks')));
    await assertFails(getDoc(doc(db, PROJECT)));
    await assertFails(getDoc(doc(db, REMOTE)));
    await assertFails(getDocs(collection(db, 'users/alice/projects')));
    await assertFails(getDoc(doc(db, ROUTINE)));
    await assertFails(getDocs(collection(db, 'users/alice/routines')));
    await assertFails(getDocs(collection(db, 'users/alice/lists')));
    await assertFails(getDocs(collection(db, 'users/alice/inbox')));
    await assertFails(getDocs(collection(db, 'users/alice/goals')));
    await assertFails(getDocs(collection(db, 'users/alice/listItems')));
  });

  it("cannot write any of Alice's data", async () => {
    const db = getDb();
    await assertFails(updateDoc(doc(db, PROFILE), { name: 'Mallory' }));
    await assertFails(setDoc(doc(db, 'users/alice/tasks/new'), task));
    await assertFails(updateDoc(doc(db, TASK), { title: 'changed' }));
    await assertFails(deleteDoc(doc(db, TASK)));
    await assertFails(setDoc(doc(db, 'users/alice/reasons/new'), reason));
    await assertFails(setDoc(doc(db, 'users/alice/tracks/new'), track));
    await assertFails(updateDoc(doc(db, TRACK), { done: 6 }));
    await assertFails(deleteDoc(doc(db, TRACK)));
    await assertFails(setDoc(doc(db, 'users/alice/projects/new'), project));
    await assertFails(updateDoc(doc(db, PROJECT), { next: 'changed' }));
    await assertFails(updateDoc(doc(db, REMOTE), { status: 'asked' }));
    await assertFails(deleteDoc(doc(db, PROJECT)));
    await assertFails(setDoc(doc(db, 'users/alice/routines/new'), routine));
    await assertFails(updateDoc(doc(db, ROUTINE), { name: 'changed' }));
    await assertFails(deleteDoc(doc(db, ROUTINE)));
    await assertFails(updateDoc(doc(db, LIST), { name: 'changed' }));
    await assertFails(deleteDoc(doc(db, LIST)));
    await assertFails(setDoc(doc(db, 'users/alice/inbox/new'), inboxItem));
    await assertFails(deleteDoc(doc(db, INBOX_ITEM)));
    await assertFails(setDoc(doc(db, 'users/alice/goals/new'), goal));
    await assertFails(updateDoc(doc(db, GOAL), { done: true }));
    await assertFails(deleteDoc(doc(db, GOAL)));
    await assertFails(setDoc(doc(db, 'users/alice/listItems/new'), listItem));
    await assertFails(updateDoc(doc(db, LIST_ITEM), { done: true }));
    await assertFails(deleteDoc(doc(db, LIST_ITEM)));
  });
});

describe('invalid data is denied', () => {
  const tooManySites = Object.fromEntries(
    Array.from({ length: 201 }, (_, index) => [`s${index}`, 'a.com'])
  );

  it.each<[string, object]>([
    ['an extra field', { ...profile, admin: true }],
    ['a missing field', without(profile, 'sites')],
    ['a name of 101 characters', { ...profile, name: 'a'.repeat(101) }],
    ['0 minutes', { ...profile, procrastinationMinutes: 0 }],
    ['60 minutes', { ...profile, procrastinationMinutes: 60 }],
    ['fractional minutes', { ...profile, procrastinationMinutes: 1.5 }],
    ['a list of sites', { ...profile, sites: ['youtube.com'] }],
    ['201 sites', { ...profile, sites: tooManySites }],
    ['text as the end of focus', { ...profile, focusUntil: 'soon' }],
    ['text as an end time', { ...profile, procrastinatingUntil: 'soon' }],
  ])('profile with %s', async (_, data) => {
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), data));
    await assertFails(setDoc(doc(as('alice'), PROFILE), data));
  });

  it.each<[string, object]>([
    ['an extra field', { ...task, owner: 'bob' }],
    ['a missing field', without(task, 'day')],
    ['an unknown status', { ...task, status: 'x' }],
    ['an unknown type', { ...task, type: 'x' }],
    ['an empty title', { ...task, title: '' }],
    ['a title of 201 characters', { ...task, title: 'a'.repeat(201) }],
    [
      'a description of 5001 characters',
      { ...task, description: 'a'.repeat(5001) },
    ],
    ['a negative order', { ...task, order: -1 }],
    ['another date format', { ...task, day: '25/12/2026' }],
    ['text as urgent', { ...task, urgent: 'yes' }],
    ['text as a conclusion date', { ...task, conclusionDate: 'today' }],
  ])('task with %s', async (_, data) => {
    await assertFails(setDoc(doc(as('alice'), 'users/alice/tasks/new'), data));
    await assertFails(setDoc(doc(as('alice'), TASK), data));
  });

  it.each<[string, object]>([
    ['an extra field', { ...track, owner: 'bob' }],
    ['a missing field', without(track, 'unit')],
    ['an empty name', { ...track, name: '' }],
    ['a total of 0', { ...track, total: 0, done: 0 }],
    ['more done than the total', { ...track, done: 15 }],
    ['a negative amount done', { ...track, done: -1 }],
    ['half a topic', { ...track, done: 1.5 }],
    ['another date format', { ...track, dueDay: '10/01/2027' }],
    ['no study days', { ...track, studyDays: [] }],
    ['a repeated study day', { ...track, studyDays: [1, 1] }],
    ['an unknown study day', { ...track, studyDays: [7] }],
    ['text as a log day', { ...track, logDay: 'today' }],
    ['a negative log', { ...track, logAmount: -1 }],
  ])('track with %s', async (_, data) => {
    await assertFails(setDoc(doc(as('alice'), 'users/alice/tracks/new'), data));
    await assertFails(setDoc(doc(as('alice'), TRACK), data));
  });

  it.each<[string, object]>([
    ['an extra field', { ...project, command: 'code .' }],
    ['a missing field', without(project, 'last')],
    ['an empty name', { ...project, name: '' }],
    ['a name that is too long', { ...project, name: 'a'.repeat(61) }],
    ['a step that is too long', { ...project, next: 'a'.repeat(131) }],
    ['a script as a link', { ...project, repoUrl: 'javascript:alert(1)' }],
    ['a link without https', { ...project, notionUrl: 'http://notion.so' }],
    ['a number as the update time', { ...project, updatedAt: 1 }],
  ])('project with %s', async (_, data) => {
    await assertFails(
      setDoc(doc(as('alice'), 'users/alice/projects/new'), data)
    );
    await assertFails(setDoc(doc(as('alice'), PROJECT), data));
  });

  it.each<[string, object]>([
    ['an extra field', { ...routine, xp: 10 }],
    ['a missing field', without(routine, 'time')],
    ['an empty name', { ...routine, name: '' }],
    ['a time that does not exist', { ...routine, time: '24:00' }],
    ['another time format', { ...routine, time: '8pm' }],
    ['no weekdays', { ...routine, days: [] }],
    ['a repeated weekday', { ...routine, days: [1, 1] }],
    ['an unknown weekday', { ...routine, days: [7] }],
    ['text as a day done', { ...routine, doneDays: ['2026-12-23', 'x'] }],
    ['two days in one', { ...routine, doneDays: ['2026-12-23,2026-12-24'] }],
    ['a number as a day done', { ...routine, doneDays: [20261223] }],
    ['an object as a day done', { ...routine, doneDays: [{ a: 1 }] }],
  ])('routine with %s', async (_, data) => {
    await assertFails(
      setDoc(doc(as('alice'), 'users/alice/routines/new'), data)
    );
    await assertFails(setDoc(doc(as('alice'), ROUTINE), data));
  });

  it.each<[string, string, object]>([
    ['goal with an extra field', GOAL, { ...goal, color: 'red' }],
    ['goal without a field', GOAL, without(goal, 'next')],
    ['goal with an empty name', GOAL, { ...goal, name: '' }],
    ['goal with a long name', GOAL, { ...goal, name: 'a'.repeat(101) }],
    ['goal with a year as text', GOAL, { ...goal, year: '2027' }],
    ['goal with an odd year', GOAL, { ...goal, year: 20270 }],
    ['goal with a long next step', GOAL, { ...goal, next: 'a'.repeat(131) }],
    ['goal linked to a path', GOAL, { ...goal, projectIds: ['C:/game.exe'] }],
    ['goal with two ids in one', GOAL, { ...goal, trackIds: [`${ID},${ID}`] }],
    ['goal with 51 links', GOAL, { ...goal, trackIds: Array(51).fill(ID) }],
    ['goal with links as text', GOAL, { ...goal, routineIds: ID }],
    ['inbox extra field', INBOX_ITEM, { ...inboxItem, day: '2026-12-26' }],
    ['inbox empty text', INBOX_ITEM, { ...inboxItem, text: '' }],
    ['inbox long text', INBOX_ITEM, { ...inboxItem, text: 'a'.repeat(201) }],
    ['inbox without its date', INBOX_ITEM, without(inboxItem, 'createdAt')],
    ['list with an extra field', LIST, { ...list, color: 'red' }],
    ['list with an empty name', LIST, { ...list, name: '' }],
    ['list with a long name', LIST, { ...list, name: 'a'.repeat(61) }],
    ['item with an extra field', LIST_ITEM, { ...listItem, price: 1 }],
    ['item without its list', LIST_ITEM, without(listItem, 'listId')],
    ['item with an empty text', LIST_ITEM, { ...listItem, text: '' }],
    [
      'item with a long text',
      LIST_ITEM,
      { ...listItem, text: 'a'.repeat(201) },
    ],
    ['item ticked with text', LIST_ITEM, { ...listItem, done: 'yes' }],
  ])('%s', async (_, path, data) => {
    await assertFails(setDoc(doc(as('alice'), path), data));
  });

  it.each<[string, object]>([
    ['an extra field', { ...reason, mood: 'bad' }],
    ['a missing field', without(reason, 'siteUrl')],
    ['empty content', { ...reason, content: '' }],
    ['content of 2001 characters', { ...reason, content: 'a'.repeat(2001) }],
    ['text as a creation date', { ...reason, createdAt: 'now' }],
  ])('reason with %s', async (_, data) => {
    await assertFails(
      setDoc(doc(as('alice'), 'users/alice/reasons/new'), data)
    );
  });

  it('a partial update that breaks the document', async () => {
    await assertFails(updateDoc(doc(as('alice'), TASK), { title: '' }));
    await assertFails(
      updateDoc(doc(as('alice'), PROFILE), { procrastinationMinutes: 90 })
    );
  });
});

describe('data at the limits is accepted', () => {
  it('task, reason and profile', async () => {
    const db = as('alice');
    await assertSucceeds(
      setDoc(doc(db, TASK), {
        ...task,
        title: 'a'.repeat(200),
        description: 'a'.repeat(5000),
      })
    );
    await assertSucceeds(
      setDoc(doc(db, 'users/alice/reasons/r2'), {
        ...reason,
        content: 'a'.repeat(2000),
      })
    );
    await assertSucceeds(
      setDoc(doc(db, PROFILE), {
        ...profile,
        name: '',
        procrastinationMinutes: 59,
      })
    );
  });
});

describe('the world', () => {
  const at = (uid: string, path: string) => doc(as(uid), `users/alice/${path}`);

  it('lets its owner add, rename and delete', async () => {
    await assertSucceeds(setDoc(at('alice', 'fences/11'), fence));
    await assertSucceeds(updateDoc(at('alice', 'fences/11'), { name: 'Art' }));
    await assertSucceeds(setDoc(at('alice', 'sheep/499'), sheep));
    await assertSucceeds(setDoc(at('alice', 'pictures/499'), picture(300_000)));
    for (const name of ['fences', 'sheep'])
      await assertSucceeds(
        getDocs(collection(as('alice'), `users/alice/${name}`))
      );
    await assertSucceeds(getDoc(at('alice', 'pictures/499')));
    for (const path of ['fences/11', 'sheep/499', 'pictures/499'])
      await assertSucceeds(deleteDoc(at('alice', path)));
  });

  it('is closed to everyone else', async () => {
    const data = {
      'fences/1': fence,
      'sheep/1': sheep,
      'pictures/1': picture(9),
    };
    for (const [path, value] of Object.entries(data)) {
      await assertFails(setDoc(at('mallory', path), value));
      await assertSucceeds(setDoc(at('alice', path), value));
      await assertFails(getDoc(at('mallory', path)));
      await assertFails(deleteDoc(at('mallory', path)));
      await assertFails(getDoc(doc(signedOut(), `users/alice/${path}`)));
    }
  });

  it('has room for 12 fences and 500 pictures', async () => {
    for (const id of ['12', '01', '-1', 'x'])
      await assertFails(setDoc(at('alice', `fences/${id}`), fence));
    for (const id of ['500', '1000', '01', 'x']) {
      await assertFails(setDoc(at('alice', `sheep/${id}`), sheep));
      await assertFails(setDoc(at('alice', `pictures/${id}`), picture(9)));
    }
  });

  it('refuses big pictures and anything that is not one', async () => {
    const ref = at('alice', 'pictures/0');
    await assertFails(setDoc(ref, picture(300_001)));
    await assertFails(setDoc(ref, picture(0)));
    await assertFails(setDoc(ref, { image: 'text' }));
    await assertFails(setDoc(ref, { ...picture(9), extra: 1 }));
  });

  it('never replaces a sheep or a picture', async () => {
    await setDoc(at('alice', 'sheep/0'), sheep);
    await setDoc(at('alice', 'pictures/0'), picture(9));
    await assertFails(setDoc(at('alice', 'sheep/0'), { ...sheep, note: '' }));
    await assertFails(setDoc(at('alice', 'pictures/0'), picture(10)));
  });

  it('refuses wrong values', async () => {
    const ref = at('alice', 'sheep/0');
    for (const wrong of [
      { plot: 12 },
      { plot: -1 },
      { day: 'today' },
      { note: 'a'.repeat(201) },
    ])
      await assertFails(setDoc(ref, { ...sheep, ...wrong }));
    await assertFails(setDoc(at('alice', 'fences/0'), { ...fence, name: '' }));
    await assertFails(
      setDoc(at('alice', 'fences/0'), { ...fence, name: 'a'.repeat(41) })
    );
  });
});

describe('checkable events', () => {
  const APPOINTMENT = `users/alice/appointments/${'0a'.repeat(20)}`;
  const appointment = { checkable: true, doneDays: ['2026-12-28'] };

  it('belong to their owner', async () => {
    const alice = as('alice');
    await assertSucceeds(setDoc(doc(alice, APPOINTMENT), appointment));
    await assertSucceeds(
      updateDoc(doc(alice, APPOINTMENT), { doneDays: arrayUnion('2027-01-04') })
    );
    await assertSucceeds(
      getDocs(collection(alice, 'users/alice/appointments'))
    );
    for (const other of [as('bob'), signedOut()]) {
      await assertFails(getDoc(doc(other, APPOINTMENT)));
      await assertFails(getDocs(collection(other, 'users/alice/appointments')));
      await assertFails(setDoc(doc(other, APPOINTMENT), appointment));
      await assertFails(deleteDoc(doc(other, APPOINTMENT)));
    }
    await assertSucceeds(deleteDoc(doc(alice, APPOINTMENT)));
  });

  it.each([
    { title: 'Therapy' },
    { checkable: 'yes' },
    { doneDays: ['Monday'] },
    { doneDays: '2026-12-28' },
  ])('refuses one with %j', async (change) => {
    const wrong = { ...appointment, ...change };
    await assertFails(setDoc(doc(as('alice'), APPOINTMENT), wrong));
  });

  it('refuses an id that could say which event it is', async () => {
    const ref = doc(as('alice'), 'users/alice/appointments/therapy@google.com');
    await assertFails(setDoc(ref, appointment));
  });
});

describe('the team', () => {
  const TEAM = 'users/alice/team/mine';
  const AWARD = 'users/alice/xp/task-t1';
  const team = {
    partner: 'monaut',
    xp: { monaut: 20 },
    taskDay: '2026-12-27',
    taskCount: 1,
  };
  const award = { to: 'monaut', amount: 20, day: '2026-12-27' };

  it('belongs to its owner', async () => {
    const alice = as('alice');
    await assertSucceeds(getDoc(doc(alice, TEAM)));
    await assertSucceeds(setDoc(doc(alice, TEAM), team));
    await assertSucceeds(updateDoc(doc(alice, TEAM), { partner: 'saevil' }));
    await assertSucceeds(setDoc(doc(alice, AWARD), award));
    await assertSucceeds(
      updateDoc(doc(alice, TEAM), { partner: 'starik', 'xp.starik': 20 })
    );
    await assertSucceeds(
      setDoc(doc(alice, 'users/alice/xp/task-t2'), { ...award, to: 'starik' })
    );
    for (const other of [as('bob'), signedOut()]) {
      await assertFails(getDoc(doc(other, TEAM)));
      await assertFails(getDoc(doc(other, AWARD)));
      await assertFails(setDoc(doc(other, TEAM), team));
      await assertFails(deleteDoc(doc(other, AWARD)));
    }
    await assertSucceeds(deleteDoc(doc(alice, AWARD)));
  });

  it.each([
    { partner: 'pikachu' },
    { xp: { pikachu: 1 } },
    { xp: { monaut: -1 } },
    { xp: { saevil: 1.5 } },
    { xp: { axocat: 'x' } },
    { xp: { starik: -1 } },
    { xp: null },
    { taskDay: 'today' },
    { taskCount: 11 },
    { extra: 1 },
  ])('refuses a team with %j', async (change) => {
    await assertFails(setDoc(doc(as('alice'), TEAM), { ...team, ...change }));
  });

  it.each([{ to: 'pikachu' }, { amount: 5000 }, { day: '' }, { extra: 1 }])(
    'refuses an award with %j',
    async (change) => {
      const wrong = { ...award, ...change };
      await assertFails(setDoc(doc(as('alice'), AWARD), wrong));
    }
  );

  it('refuses an award for anything else, or a changed one', async () => {
    const alice = as('alice');
    await assertFails(setDoc(doc(alice, 'users/alice/xp/nap-t1'), award));
    await assertSucceeds(setDoc(doc(alice, AWARD), award));
    await assertFails(updateDoc(doc(alice, AWARD), { to: 'saevil' }));
  });
});

describe('study', () => {
  const MINE = 'users/alice/study/mine';
  const SUBJECT = 'users/alice/studySubjects/s1';
  const LESSON = 'users/alice/studyLessons/l1';
  const SHEET = 'users/alice/studySheets/l1';
  const long = (size: number) => 'a'.repeat(size);
  const link = (size: number) => 'https://a.example/'.padEnd(size, 'a');

  const mine = {
    role: 'My first role leading a team',
    expectations: '',
    gaps: '',
    weekMinutes: 120,
    language: 'English',
  };
  const subject = {
    name: 'Testing',
    why: '',
    status: 'learning',
    plan: Array.from({ length: 12 }, (_, i) => `Lesson ${i}`),
    createdAt: Timestamp.now(),
  };
  const lesson = {
    subjectId: 's1',
    kind: 'lesson',
    title: 'What to test first',
    minutes: 10,
    step: 0,
    status: 'waiting',
    openDay: '2026-12-28',
    doneDay: null,
    createdAt: Timestamp.now(),
  };
  const source = { title: 'A book', url: 'https://a.example/book' };
  const question = { ask: 'Why?', code: false };
  const feedback = { right: 'Most', missing: 'Limits', example: '' };
  const sheet = {
    reading: 'Start with what would hurt most.',
    sources: Array(5).fill(source),
    questions: Array(5).fill(question),
    answers: Array(5).fill('Because'),
    answeredAt: Timestamp.now(),
    feedback,
  };
  const good: [string, object][] = [
    [MINE, mine],
    [SUBJECT, subject],
    [LESSON, lesson],
    [SHEET, sheet],
  ];

  it.each(good)('belongs to its owner: %s', async (path, data) => {
    const alice = as('alice');
    await assertSucceeds(getDoc(doc(alice, path)));
    await assertSucceeds(setDoc(doc(alice, path), data));
    for (const other of [as('bob'), signedOut()]) {
      await assertFails(getDoc(doc(other, path)));
      await assertFails(setDoc(doc(other, path), data));
      await assertFails(deleteDoc(doc(other, path)));
    }
  });

  it.each(good.slice(1))(
    'can be listed and deleted: %s',
    async (path, data) => {
      const alice = as('alice');
      await assertSucceeds(setDoc(doc(alice, path), data));
      const parent = path.slice(0, path.lastIndexOf('/'));
      await assertSucceeds(getDocs(collection(alice, parent)));
      await assertFails(getDocs(collection(as('bob'), parent)));
      await assertSucceeds(deleteDoc(doc(alice, path)));
    }
  );

  it.each(good)('needs exactly its fields: %s', async (path, data) => {
    const ref = doc(as('alice'), path);
    await assertFails(setDoc(ref, { ...data, extra: 1 }));
    for (const field of Object.keys(data))
      await assertFails(setDoc(ref, without(data, field)));
  });

  it.each<[string, string, object]>([
    ['too few minutes', MINE, { ...mine, weekMinutes: 9 }],
    ['too many minutes', MINE, { ...mine, weekMinutes: 3001 }],
    ['half a minute', MINE, { ...mine, weekMinutes: 10.5 }],
    ['no role', MINE, { ...mine, role: '' }],
    ['a long role', MINE, { ...mine, role: long(201) }],
    ['a long expectation', MINE, { ...mine, expectations: long(3001) }],
    ['long gaps', MINE, { ...mine, gaps: long(3001) }],
    ['no language', MINE, { ...mine, language: '' }],
    ['no name', SUBJECT, { ...subject, name: '' }],
    ['a long name', SUBJECT, { ...subject, name: long(101) }],
    ['a long why', SUBJECT, { ...subject, why: long(501) }],
    ['an unknown state', SUBJECT, { ...subject, status: 'late' }],
    ['13 steps', SUBJECT, { ...subject, plan: Array(13).fill('x') }],
    ['a step as a number', SUBJECT, { ...subject, plan: ['a', 'b', 3] }],
    ['a long step', SUBJECT, { ...subject, plan: [long(151)] }],
    ['an unknown state', LESSON, { ...lesson, status: 'late' }],
    ['an unknown kind', LESSON, { ...lesson, kind: 'exam' }],
    ['a step before the first', LESSON, { ...lesson, step: -1 }],
    ['a day as a word', LESSON, { ...lesson, openDay: 'today' }],
    ['a done day as a word', LESSON, { ...lesson, doneDay: 'today' }],
    ['no minutes', LESSON, { ...lesson, minutes: 0 }],
    ['61 minutes', LESSON, { ...lesson, minutes: 61 }],
    ['no title', LESSON, { ...lesson, title: '' }],
    ['a long reading', SHEET, { ...sheet, reading: long(20_001) }],
    ['6 sources', SHEET, { ...sheet, sources: Array(6).fill(source) }],
    ...['http://a.example', 'javascript:alert(1)', link(501)].map(
      (url): [string, string, object] => [
        `the link ${url.slice(0, 20)}`,
        SHEET,
        { ...sheet, sources: [source, { ...source, url }] },
      ]
    ),
    ['no questions', SHEET, { ...sheet, questions: [], answers: [] }],
    [
      '6 questions',
      SHEET,
      {
        ...sheet,
        questions: Array(6).fill(question),
        answers: Array(6).fill(''),
      },
    ],
    [
      'a question with an extra field',
      SHEET,
      {
        ...sheet,
        questions: [...Array(4).fill(question), { ...question, a: 1 }],
      },
    ],
    ['a missing answer', SHEET, { ...sheet, answers: Array(4).fill('x') }],
    [
      'a long answer',
      SHEET,
      { ...sheet, answers: [...Array(4).fill('x'), long(10_001)] },
    ],
    [
      'half a feedback',
      SHEET,
      { ...sheet, feedback: without(feedback, 'missing') },
    ],
    [
      'a long feedback',
      SHEET,
      { ...sheet, feedback: { ...feedback, example: long(4001) } },
    ],
  ])('refuses %s in %s', async (_, path, data) => {
    await assertFails(setDoc(doc(as('alice'), path), data));
  });

  it('accepts everything at its largest, saved at once', async () => {
    const alice = as('alice');
    const largest = {
      reading: long(20_000),
      sources: Array(5).fill({ title: long(200), url: link(500) }),
      questions: Array(5).fill({ ask: long(2000), code: true }),
      answers: Array(5).fill(long(10_000)),
      answeredAt: Timestamp.now(),
      feedback: {
        right: long(4000),
        missing: long(4000),
        example: long(4000),
      },
    };
    const full = { ...lesson, title: long(150), minutes: 60, step: 11 };
    const batch = writeBatch(alice);
    batch.set(doc(alice, SUBJECT), {
      ...subject,
      name: long(100),
      why: long(500),
      plan: Array(12).fill(long(150)),
    });
    batch.set(doc(alice, LESSON), { ...full, doneDay: '2026-12-28' });
    batch.set(doc(alice, SHEET), largest);
    batch.set(doc(alice, 'users/alice/studyLessons/l2'), {
      ...full,
      kind: 'review',
      step: null,
    });
    batch.set(doc(alice, 'users/alice/studySheets/l2'), {
      ...largest,
      answeredAt: null,
      feedback: null,
    });
    await assertSucceeds(batch.commit());
    await assertSucceeds(
      setDoc(doc(alice, MINE), {
        role: long(200),
        expectations: long(3000),
        gaps: long(3000),
        weekMinutes: 3000,
        language: long(40),
      })
    );
  });

  it('gives XP for lessons, reviews and subjects, not for checks', async () => {
    const alice = as('alice');
    const award = { to: 'monaut', amount: 20, day: '2026-12-28' };
    for (const id of ['lesson-l1', 'review-l1', 'subject-s1'])
      await assertSucceeds(setDoc(doc(alice, `users/alice/xp/${id}`), award));
    await assertFails(setDoc(doc(alice, 'users/alice/xp/check-l1'), award));
  });
});
