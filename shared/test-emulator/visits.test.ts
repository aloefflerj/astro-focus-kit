import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  setDoc,
  type Firestore,
} from 'firebase/firestore/lite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  getSharedPicture,
  reportPicture,
  shareWorld,
  visitPlanet,
} from '../src/visits';
import {
  addFence,
  addSheep,
  deleteFence,
  deleteSheep,
  getWorld,
  openFence,
  renameFence,
} from '../src/world';

const PROJECT = 'demo-afk-visits';
const apps: FirebaseApp[] = [];
const now = new Date();

async function person() {
  const uid = randomUUID();
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo' }, uid);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080, {
    mockUserToken: { sub: uid },
  });
  const shrink = vi.fn(async (picture: Uint8Array) => picture.slice(0, 1));
  return {
    uid,
    db,
    shrink,
    share: async () => shareWorld(db, uid, await getWorld(db, uid), shrink),
    visit: (random = 0.5, last: string | null = null) =>
      visitPlanet(db, uid, last, random),
    add: (plot: number, note: string, second = 0) =>
      addSheep(
        db,
        uid,
        { plot, note, day: '2026-12-27', picture: new Uint8Array([plot, 9]) },
        new Date(now.getTime() + second * 1000)
      ),
  };
}
type Person = Awaited<ReturnType<typeof person>>;

/** A planet with an open fence (Drawings) and a closed one (Diary). */
async function owner(): Promise<Person> {
  const one = await person();
  await addFence(one.db, one.uid, { plot: 2, name: 'Drawings' }, now);
  await addFence(one.db, one.uid, { plot: 5, name: 'Diary' }, now);
  await one.add(2, 'A hand', 1);
  await one.add(5, 'Secret', 2);
  await openFence(one.db, one.uid, 2, true);
  await one.share();
  return one;
}

const clear = (db: Firestore) =>
  fetch(
    `http://127.0.0.1:8080/emulator/v1/projects/${db.app.options.projectId}/databases/(default)/documents`,
    { method: 'DELETE' }
  );

let visitor: Person;
beforeEach(async () => {
  visitor = await person();
  await clear(visitor.db);
});
afterEach(async () => {
  await Promise.all(apps.splice(0).map(deleteApp));
});

it('shows visitors the open fences and nothing else', async () => {
  const alice = await owner();
  const planet = (await visitor.visit())!;
  expect(planet.world.fences).toEqual([
    { plot: 2, name: 'Drawings', open: true },
  ]);
  expect(planet.world.sheep.map(({ id, plot }) => [id, plot])).toEqual([
    [0, 2],
  ]);
  const picture = await getSharedPicture(
    visitor.db,
    planet.id,
    planet.world.sheep[0]
  );
  expect(picture).toEqual({
    image: new Uint8Array([2]),
    note: 'A hand',
    day: '2026-12-27',
  });

  const all = JSON.stringify(planet);
  expect(all).not.toContain('Diary');
  expect(all).not.toContain(alice.uid);
  const at = (...path: string[]) => getDoc(doc(visitor.db, path.join('/')));
  await expect(at('planets', planet.id, 'private', 'owner')).rejects.toThrow();
  await expect(at('users', alice.uid, 'pictures', '0')).rejects.toThrow();
  await expect(at('users', alice.uid, 'planet', 'mine')).rejects.toThrow();
});

it('follows what the owner does, without sending pictures again', async () => {
  const alice = await owner();
  const { db, uid } = alice;
  const [first] = (await visitor.visit())!.world.sheep;
  await alice.share();
  expect(alice.shrink).toHaveBeenCalledTimes(1);

  await alice.add(2, 'A foot', 3);
  await renameFence(db, uid, { plot: 2, name: 'Art' });
  await alice.share();
  expect(alice.shrink).toHaveBeenCalledTimes(2);
  let planet = (await visitor.visit())!;
  expect(planet.world.fences[0].name).toBe('Art');
  expect(planet.world.sheep).toHaveLength(2);

  // The new one gets the same id, and is still another picture
  await deleteSheep(db, uid, [0]);
  await alice.add(2, 'Another hand', 4);
  await alice.share();
  planet = (await visitor.visit())!;
  expect(await getSharedPicture(visitor.db, planet.id, first)).toBeNull();
  const notes = await Promise.all(
    planet.world.sheep.map(
      async (sheep) =>
        (await getSharedPicture(visitor.db, planet.id, sheep))?.note
    )
  );
  expect(notes).toEqual(['A foot', 'Another hand']);
});

it.each(['closing', 'deleting'])(
  'takes everything back after %s the fence',
  async (how) => {
    const alice = await owner();
    for (let i = 0; i < 7; i++) await alice.add(2, `${i}`, 10 + i);
    await alice.share();
    const planet = (await visitor.visit())!;
    expect(planet.world.sheep).toHaveLength(8);

    if (how === 'closing') await openFence(alice.db, alice.uid, 2, false);
    else await deleteFence(alice.db, alice.uid, 2);
    await alice.share();
    expect(await visitor.visit()).toBeNull();
    for (const sheep of planet.world.sheep)
      expect(await getSharedPicture(visitor.db, planet.id, sheep)).toBeNull();

    // And it can be opened again
    await openFence(alice.db, alice.uid, 5, true);
    await alice.share();
    expect((await visitor.visit())!.world.fences[0].name).toBe('Diary');
  }
);

it('finds others from any number, and never your own', async () => {
  const [alice, bob] = [await owner(), await owner()];
  const fromAlice = (await alice.visit())!;
  const fromBob = (await bob.visit())!;
  expect(fromAlice.id).not.toBe(fromBob.id);
  for (const random of [0, 0.3, 0.6, 0.9999]) {
    expect((await alice.visit(random))!.id).toBe(fromAlice.id);
    // The only other one, even when it was the last
    expect((await alice.visit(random, fromAlice.id))!.id).toBe(fromAlice.id);
    const first = (await visitor.visit(random))!;
    expect((await visitor.visit(random, first.id))!.id).not.toBe(first.id);
  }
});

it('hides a reported picture from everyone', async () => {
  await owner();
  const other = await person();
  const { id, world } = (await visitor.visit())!;
  const report = (who: Person) =>
    reportPicture(who.db, who.uid, id, world.sheep[0], now);
  await report(visitor);
  await report(other);
  for (const who of [visitor, other])
    expect(await getSharedPicture(who.db, id, world.sheep[0])).toBeNull();
  await expect(
    getDocs(query(collection(visitor.db, 'reports'), limit(1)))
  ).rejects.toThrow();
});

it('lets nobody touch the planet of someone else', async () => {
  await owner();
  const { id, world } = (await visitor.visit())!;
  const { db, uid } = visitor;
  const key = `${world.sheep[0].id}-${world.sheep[0].createdAt}`;
  const planet = doc(db, 'planets', id);
  const picture = doc(db, 'planets', id, 'pictures', key);
  await expect(
    setDoc(planet, { random: 0, fences: [], sheep: [] })
  ).rejects.toThrow();
  await expect(deleteDoc(planet)).rejects.toThrow();
  await expect(deleteDoc(picture)).rejects.toThrow();
  await expect(
    setDoc(doc(db, 'planets', id, 'private', 'owner'), { uid })
  ).rejects.toThrow();
  // Nor get a list of everyone
  await expect(getDocs(collection(db, 'planets'))).rejects.toThrow();
  // Nor report in the name of someone else, or what doesn't exist
  const report = { planet: id, picture: key, by: 'someone', createdAt: now };
  await expect(
    setDoc(doc(db, 'reports', `${id}_${key}`), report)
  ).rejects.toThrow();
  await expect(
    setDoc(doc(db, 'reports', `${id}_9-9`), {
      ...report,
      by: uid,
      picture: '9-9',
    })
  ).rejects.toThrow();
});

it('leaves out strange things that a planet says', async () => {
  const mallory = await owner();
  const { id } = (await visitor.visit())!;
  await setDoc(doc(mallory.db, 'planets', id), {
    random: 0.5,
    fences: [{ plot: 99, name: 'x' }, null, { plot: 1, name: 'y'.repeat(900) }],
    sheep: [
      { key: '../../users', plot: 1 },
      { key: '1-2', plot: 7 },
      'text',
      { key: '1-2', plot: 1 },
    ],
  });
  const { world } = (await visitor.visit())!;
  expect(world.fences).toEqual([{ plot: 1, name: 'y'.repeat(40), open: true }]);
  expect(world.sheep).toEqual([
    { id: 1, createdAt: 2, plot: 1, note: '', day: '' },
  ]);
});
