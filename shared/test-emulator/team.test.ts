import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from 'firebase/firestore/lite';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { choosePartner, earn, getTeam, type Finished } from '../src/team';

const DAY = '2026-12-27';
const NEXT = '2026-12-28';
let app: FirebaseApp;
let db: Firestore;
let uid: string;

beforeEach(() => {
  uid = randomUUID();
  app = initializeApp({ projectId: 'demo-astro-focus-kit', apiKey: 'x' }, uid);
  db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080, {
    mockUserToken: { sub: uid },
  });
});
afterEach(() => deleteApp(app));

const finish = (kind: Finished['kind'], id: string, day = DAY) =>
  earn(db, uid, { kind, id, day }, true);
const undo = (kind: Finished['kind'], id: string, day = DAY) =>
  earn(db, uid, { kind, id, day }, false);
const xp = async () => (await getTeam(db, uid))?.xp;

it('gives nothing before there is a partner', async () => {
  expect(await finish('task', 'a')).toBeNull();
  expect(await getTeam(db, uid)).toBeNull();
  await choosePartner(db, uid, 'monaut');
  expect(await getTeam(db, uid)).toEqual({ partner: 'monaut', xp: {} });
  expect(await undo('task', 'a')).toBeNull();
});

it('gives the same thing once, and says when the level goes up', async () => {
  await choosePartner(db, uid, 'monaut');
  expect(await finish('task', 'a')).toEqual({
    swamper: 'monaut',
    amount: 20,
    level: 5,
    grew: false,
  });
  expect(await finish('task', 'a')).toBeNull();
  expect(await finish('goal', 'a')).toMatchObject({ level: 7, grew: true });
  expect(await xp()).toEqual({ monaut: 220 });
});

it('takes back from whoever got it', async () => {
  await choosePartner(db, uid, 'monaut');
  await finish('task', 'a');
  await choosePartner(db, uid, 'saevil');
  await finish('track', 'b');
  expect(await undo('task', 'a')).toMatchObject({
    swamper: 'monaut',
    amount: -20,
  });
  expect(await undo('task', 'a')).toBeNull();
  expect(await getTeam(db, uid)).toEqual({
    partner: 'saevil',
    xp: { monaut: 0, saevil: 20 },
  });
});

it('gives for a routine once on each day', async () => {
  await choosePartner(db, uid, 'climzy');
  await finish('routine', 'a');
  await finish('routine', 'a');
  await finish('routine', 'a', NEXT);
  expect(await xp()).toEqual({ climzy: 20 });
});

it('stops at ten tasks a day', async () => {
  await choosePartner(db, uid, 'axocat');
  for (let i = 0; i < 10; i++)
    expect(await finish('task', `t${i}`)).toBeTruthy();
  expect(await finish('task', 'more')).toBeNull();
  expect(await finish('routine', 'more')).toBeTruthy();
  await undo('task', 't0');
  expect(await finish('task', 'more')).toBeTruthy();
  expect(await finish('task', 't0')).toBeNull();
  expect(await finish('task', 't0', NEXT)).toBeTruthy();
  // One from the day before doesn't make room today
  await undo('task', 't1', NEXT);
  expect(await xp()).toEqual({ axocat: 210 });
});

it('counts everything that is ticked at the same time', async () => {
  await choosePartner(db, uid, 'pantuck');
  await Promise.all(['a', 'b', 'c'].map((id) => finish('routine', id)));
  expect(await xp()).toEqual({ pantuck: 30 });
});

it('gives for a lesson, a review and a subject only once', async () => {
  await choosePartner(db, uid, 'bearish');
  for (const [kind, amount] of [
    ['lesson', 20],
    ['review', 20],
    ['subject', 200],
  ] as const) {
    expect(await finish(kind, 'a')).toMatchObject({ amount });
    expect(await finish(kind, 'a')).toBeNull();
    expect(await finish(kind, 'a', NEXT)).toBeNull();
  }
  expect(await xp()).toEqual({ bearish: 240 });
});
