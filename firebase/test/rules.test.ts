import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  Timestamp,
  updateDoc,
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

const PROFILE = 'users/alice';
const TASK = 'users/alice/tasks/t1';
const REASON = 'users/alice/reasons/r1';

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
  });

  it("cannot write any of Alice's data", async () => {
    const db = getDb();
    await assertFails(updateDoc(doc(db, PROFILE), { name: 'Mallory' }));
    await assertFails(setDoc(doc(db, 'users/alice/tasks/new'), task));
    await assertFails(updateDoc(doc(db, TASK), { title: 'changed' }));
    await assertFails(deleteDoc(doc(db, TASK)));
    await assertFails(setDoc(doc(db, 'users/alice/reasons/new'), reason));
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
