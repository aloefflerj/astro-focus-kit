import { randomUUID } from 'node:crypto';
import {
  addListItem,
  addToInbox,
  createList,
  createTrack,
  deleteList,
  inboxToList,
  listInbox,
  listLists,
  listTracks,
  logTrack,
  type Db,
} from '@afk/shared';
import { beforeEach, expect, it } from 'vitest';
import { dbFor } from '../src/firebase';
import { doc, getDoc } from '../src/firestoreLite';

const base64 = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');
const NOW = new Date('2027-01-01T12:00:00Z');

let uid: string;
let db: Db;
beforeEach(() => {
  uid = randomUUID();
  const claims = { sub: uid, user_id: uid, iat: 1, exp: 9_999_999_999 };
  db = dbFor(
    {
      USE_EMULATORS: 'true',
      FIREBASE_API_KEY: 'demo',
      FIREBASE_PROJECT_ID: 'demo-astro-focus-kit',
    },
    { uid, idToken: `${base64({ alg: 'none' })}.${base64(claims)}.` }
  );
});

it('counts everything that is logged at the same time', async () => {
  const id = await createTrack(db, uid, {
    name: 'Book',
    unit: 'pages',
    total: 100,
    done: 0,
    dueDay: '2027-02-01',
    studyDays: [1],
    weekTarget: null,
  });
  await Promise.all(
    [1, 2, 3].map((amount) => logTrack(db, uid, id, amount, '2027-01-01'))
  );
  const [track] = await listTracks(db, uid);
  expect(track).toMatchObject({ done: 6, logAmount: 6 });
});

it('saves several changes together, or none', async () => {
  const list = await createList(db, uid, 'Compras', NOW);
  await addListItem(db, uid, list, 'Leite', NOW);
  const note = await addToInbox(db, uid, 'Pão', NOW);
  await expect(inboxToList(db, uid, note, 'gone', NOW)).rejects.toThrow();
  expect(await listInbox(db, uid)).toHaveLength(1);

  await inboxToList(db, uid, note, list, new Date(+NOW + 1));
  expect(await listInbox(db, uid)).toEqual([]);
  const [{ items }] = await listLists(db, uid);
  expect(items.map(({ text }) => text)).toEqual(['Leite', 'Pão']);

  await deleteList(db, uid, list);
  expect(await listLists(db, uid)).toEqual([]);
});

it('says when there is nothing, and refuses what is not an id', async () => {
  const lite = db as never;
  expect((await getDoc(doc(lite, 'users', uid))).exists()).toBe(false);
  for (const id of ['a/b', '..', '', 'a?b', 'a#b'])
    expect(() => doc(lite, 'users', uid, 'lists', id)).toThrow('not an id');
});
