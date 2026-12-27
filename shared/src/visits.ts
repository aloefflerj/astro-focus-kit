import {
  Bytes,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore/lite';
import type { Db } from './firestore';
import {
  getPicture,
  MAX_FENCES,
  MAX_SHEEP,
  type Fence,
  type Sheep,
  type World,
} from './world';

// Only the web app loads this file, and scripts/extension-changed.mjs counts on it

/** The rules refuse more than 120,000. */
export const MAX_SHARED_BYTES = 100_000;

const DELETES = 200;
const UPLOADS = 5;

/** What visitors get to see. The sheep have no note or day until they are opened. */
export interface SharedPlanet {
  id: string;
  world: World;
}
export interface SharedPicture {
  image: Uint8Array;
  note: string;
  day: string;
}

interface SharedSheep {
  key: string;
  plot: number;
}
interface Shared {
  random: number;
  fences: { plot: number; name: string }[];
  sheep: SharedSheep[];
}

/** An id can be used again after a sheep is deleted, but never at the same time. */
const keyOf = ({ id, createdAt }: Sheep) => `${id}-${createdAt}`;

const mineRef = (db: Db, uid: string) =>
  doc(db, 'users', uid, 'planet', 'mine');
const planetRef = (db: Db, planet: string) => doc(db, 'planets', planet);
const pictureRef = (db: Db, planet: string, key: string) =>
  doc(db, 'planets', planet, 'pictures', key);

const isDenied = (error: unknown) =>
  (error as { code?: string }).code === 'permission-denied';

async function createPlanet(db: Db, uid: string): Promise<string> {
  const { id } = doc(collection(db, 'planets'));
  const batch = writeBatch(db);
  batch.set(mineRef(db, uid), { id });
  batch.set(doc(db, 'planets', id, 'private', 'owner'), { uid });
  await batch.commit();
  return id;
}

/**
 * Makes what visitors see the same as the open fences. `shrink` gets a picture
 * and gives back one of at most MAX_SHARED_BYTES.
 */
export async function shareWorld(
  db: Db,
  uid: string,
  { fences, sheep }: World,
  shrink: (picture: Uint8Array) => Promise<Uint8Array>
): Promise<void> {
  const open = new Set(fences.filter((f) => f.open).map(({ plot }) => plot));
  const wanted = new Map(
    sheep.filter(({ plot }) => open.has(plot)).map((one) => [keyOf(one), one])
  );
  const mine = (await getDoc(mineRef(db, uid))).data()?.id as
    string | undefined;
  if (mine === undefined && wanted.size === 0) return;
  const planet = mine ?? (await createPlanet(db, uid));
  const ref = planetRef(db, planet);

  /** Changes the list and the pictures at once, so that they always agree. */
  const change = (added: Map<string, SharedPicture>) =>
    runTransaction(db, async (transaction) => {
      const before = (await transaction.get(ref)).data() as Shared | undefined;
      const shown = new Set(before?.sheep.map(({ key }) => key));
      const gone = [...shown].filter((key) => !wanted.has(key));
      const removed = new Set(gone.slice(0, DELETES));
      for (const key of removed)
        transaction.delete(pictureRef(db, planet, key));
      for (const [key, { image, note, day }] of added)
        transaction.set(pictureRef(db, planet, key), {
          image: Bytes.fromUint8Array(image),
          note,
          day,
        });

      const list = [
        ...(before?.sheep ?? []).filter(
          ({ key }) => !wanted.has(key) && !removed.has(key)
        ),
        ...[...wanted]
          .filter(([key]) => shown.has(key) || added.has(key))
          .map(([key, { plot }]) => ({ key, plot })),
      ];
      const after: Shared = {
        random: before?.random ?? Math.random(),
        fences: fences
          .filter(({ plot }) => list.some((one) => one.plot === plot))
          .filter(({ plot }) => open.has(plot))
          .map(({ plot, name }) => ({ plot, name })),
        sheep: list,
      };
      if (after.fences.length === 0) {
        // Also when some are left to remove: nobody visits it meanwhile
        if (before && list.length === 0) transaction.delete(ref);
        else if (before) transaction.set(ref, { ...after, random: -1 });
      } else if (!before || !isSame(before, after)) {
        transaction.set(ref, {
          ...after,
          random: after.random < 0 ? Math.random() : after.random,
        });
      }
      return {
        more: gone.length > removed.size,
        missing: [...wanted.keys()].filter(
          (key) => !shown.has(key) && !added.has(key)
        ),
      };
    });

  let { more, missing } = await change(new Map());
  while (more) ({ more, missing } = await change(new Map()));

  for (let start = 0; start < missing.length; start += UPLOADS) {
    const added = new Map<string, SharedPicture>();
    for (const key of missing.slice(start, start + UPLOADS)) {
      const { id, note, day } = wanted.get(key)!;
      const picture = await getPicture(db, uid, id);
      if (picture) added.set(key, { image: await shrink(picture), note, day });
    }
    if (added.size > 0) await change(added);
  }
}

function isSame(before: Shared, after: Shared): boolean {
  const text = ({ fences, sheep }: Shared) =>
    JSON.stringify([
      fences.map(({ plot, name }) => [plot, name]),
      sheep.map(({ key, plot }) => [key, plot]),
    ]);
  return text(before) === text(after);
}

/** Someone else wrote this, and the rules can't look inside lists. */
function toWorld({ fences, sheep }: Partial<Record<keyof Shared, unknown>>) {
  const list = (value: unknown, most: number) =>
    (Array.isArray(value) ? value.slice(0, most) : []).filter(
      (one) => typeof one === 'object' && one !== null
    );
  const names = new Map<number, string>();
  for (const { plot, name } of list(fences, MAX_FENCES))
    if (Number.isInteger(plot) && plot >= 0 && plot < MAX_FENCES)
      names.set(plot, String(name).slice(0, 40));
  const seen = new Map<string, Sheep>();
  for (const { key, plot } of list(sheep, MAX_SHEEP)) {
    const [, id, createdAt] = /^(\d{1,3})-(\d{1,15})$/.exec(String(key)) ?? [];
    if (id !== undefined && names.has(plot))
      seen.set(String(key), {
        id: Number(id),
        createdAt: Number(createdAt),
        plot,
        note: '',
        day: '',
      });
  }
  return {
    fences: [...names].map(([plot, name]): Fence => ({
      plot,
      name,
      open: true,
    })),
    sheep: [...seen.values()],
  };
}

/**
 * A random planet of someone else, or null when there are none. `last` only
 * comes again when it is the only one.
 */
export async function visitPlanet(
  db: Db,
  uid: string,
  last: string | null,
  random: number
): Promise<SharedPlanet | null> {
  // With your own and the last one there is still room for another
  const after = async (start: number) =>
    (
      await getDocs(
        query(
          collection(db, 'planets'),
          where('random', '>=', start),
          orderBy('random'),
          limit(3)
        )
      )
    ).docs;
  const mine = (await getDoc(mineRef(db, uid))).data()?.id;
  let found = (await after(random)).filter(({ id }) => id !== mine);
  if (!found.some(({ id }) => id !== last))
    found = [...(await after(0)).filter(({ id }) => id !== mine), ...found];
  const planet = found.find(({ id }) => id !== last) ?? found[0];
  return planet ? { id: planet.id, world: toWorld(planet.data()) } : null;
}

/** Null when it was reported, or when its owner closed the fence meanwhile. */
export async function getSharedPicture(
  db: Db,
  planet: string,
  sheep: Sheep
): Promise<SharedPicture | null> {
  try {
    const data = (await getDoc(pictureRef(db, planet, keyOf(sheep)))).data();
    if (!(data?.image instanceof Bytes)) return null;
    return { image: data.image.toUint8Array(), note: data.note, day: data.day };
  } catch (error) {
    if (isDenied(error)) return null;
    throw error;
  }
}

/** Hides a picture from all visitors, until someone removes this in the console. */
export async function reportPicture(
  db: Db,
  uid: string,
  planet: string,
  sheep: Sheep,
  now: Date
): Promise<void> {
  const picture = keyOf(sheep);
  const batch = writeBatch(db);
  batch.set(doc(db, 'reports', `${planet}_${picture}`), {
    planet,
    picture,
    by: uid,
    createdAt: Timestamp.fromDate(now),
  });
  try {
    await batch.commit();
  } catch (error) {
    // Someone else was faster, or it is gone
    if (!isDenied(error)) throw error;
  }
}
