import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from 'firebase/firestore/lite';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  listAppointments,
  setAppointmentDone,
  setCheckable,
} from '../src/appointments';
import { choosePartner, earn } from '../src/team';

const SERIES = '0a'.repeat(20);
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

it('keeps what was ticked when an event is normal for a while', async () => {
  await setCheckable(db, uid, SERIES, true);
  await setAppointmentDone(db, uid, SERIES, '2026-12-28', true);
  await setAppointmentDone(db, uid, SERIES, '2027-01-04', true);
  await setAppointmentDone(db, uid, SERIES, '2027-01-04', false);
  const appointment = { id: SERIES, doneDays: ['2026-12-28'] };
  await setCheckable(db, uid, SERIES, false);
  expect(await listAppointments(db, uid)).toEqual([
    { ...appointment, checkable: false },
  ]);
  await setCheckable(db, uid, SERIES, true);
  expect(await listAppointments(db, uid)).toEqual([
    { ...appointment, checkable: true },
  ]);
});

it('gives XP for each repeat', async () => {
  await choosePartner(db, uid, 'monaut');
  const tick = (day: string) =>
    earn(db, uid, { kind: 'task', id: `${SERIES}-${day}`, day }, true);
  expect(await tick('2026-12-28')).toMatchObject({ amount: 20 });
  expect(await tick('2026-12-28')).toBeNull();
  expect(await tick('2027-01-04')).toMatchObject({ amount: 20 });
});
