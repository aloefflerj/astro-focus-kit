import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from 'firebase/firestore/lite';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  addFence,
  addSheep,
  deleteFence,
  deleteSheep,
  getPicture,
  getWorld,
  renameFence,
} from '../src/world';

let app: FirebaseApp;
let db: Firestore;
let uid: string;

const now = (second: number) => new Date(Date.UTC(2026, 11, 27, 12, 0, second));
const sheep = (plot: number, note: string) => ({
  plot,
  note,
  day: '2026-12-27',
  picture: new Uint8Array([1, 2, plot]),
});

beforeEach(() => {
  uid = randomUUID();
  app = initializeApp({ projectId: 'demo-afk-data', apiKey: 'demo' }, uid);
  db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080, {
    mockUserToken: { sub: uid },
  });
});
afterEach(() => deleteApp(app));

it('keeps fences, and sheep in the order they came', async () => {
  await addFence(db, uid, { plot: 3, name: 'Drawings' }, now(0));
  await renameFence(db, uid, { plot: 3, name: 'Art' });
  expect(await addSheep(db, uid, sheep(3, 'first'), now(1))).toBe(0);
  expect(await addSheep(db, uid, sheep(3, 'second'), now(2))).toBe(1);
  await deleteSheep(db, uid, [0]);
  // The free number is used again
  expect(await addSheep(db, uid, sheep(3, 'third'), now(3))).toBe(0);

  const world = await getWorld(db, uid);
  expect(world.fences).toEqual([{ plot: 3, name: 'Art', open: false }]);
  expect(world.sheep.map(({ id, note }) => [id, note])).toEqual([
    [1, 'second'],
    [0, 'third'],
  ]);
  expect(await getPicture(db, uid, 1)).toEqual(new Uint8Array([1, 2, 3]));
  expect(await getPicture(db, uid, 9)).toBeNull();
});

it('deletes a fence with its pictures and nothing else', async () => {
  await addFence(db, uid, { plot: 0, name: 'Drawings' }, now(0));
  await addFence(db, uid, { plot: 1, name: 'Music' }, now(1));
  await addSheep(db, uid, sheep(0, 'gone'), now(2));
  await addSheep(db, uid, sheep(1, 'stays'), now(3));
  await deleteFence(db, uid, 0);

  const world = await getWorld(db, uid);
  expect(world.fences.map(({ name }) => name)).toEqual(['Music']);
  expect(world.sheep.map(({ note }) => note)).toEqual(['stays']);
  expect(await getPicture(db, uid, 0)).toBeNull();
  expect(await getPicture(db, uid, 1)).not.toBeNull();
});
