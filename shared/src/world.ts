import {
  Bytes,
  collection,
  doc,
  getDoc,
  getDocs,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore/lite';
import type { Db } from './firestore';

// Only the web app loads this file, and scripts/extension-changed.mjs counts on it

/** Fences are 0 to 11, which is also the plot where they stand. */
export const MAX_FENCES = 12;
/** Sheep are 0 to 499, so that the rules can keep the limit. */
export const MAX_SHEEP = 500;
/** The rules refuse more than 300,000. */
export const MAX_PICTURE_BYTES = 250_000;

const BATCH_SIZE = 200;

export interface Fence {
  plot: number;
  name: string;
  /** Whether visitors can see it. See visits.ts. */
  open: boolean;
}
export interface Sheep {
  id: number;
  plot: number;
  note: string;
  day: string;
  createdAt: number;
}
export interface World {
  fences: Fence[];
  /** In the order they were added. */
  sheep: Sheep[];
}

export class WorldFullError extends Error {}

const world = (db: Db, uid: string, name: 'fences' | 'sheep') =>
  collection(db, 'users', uid, name);
const at = (
  db: Db,
  uid: string,
  name: 'fences' | 'sheep' | 'pictures',
  id: number
) => doc(db, 'users', uid, name, String(id));

export async function getWorld(db: Db, uid: string): Promise<World> {
  const [fences, sheep] = await Promise.all([
    getDocs(world(db, uid, 'fences')),
    getDocs(world(db, uid, 'sheep')),
  ]);
  return {
    fences: fences.docs.map((fence) => ({
      plot: Number(fence.id),
      name: fence.data().name,
      open: fence.data().open === true,
    })),
    sheep: sheep.docs
      .map((one) => {
        const { plot, note, day, createdAt } = one.data();
        return {
          id: Number(one.id),
          plot,
          note,
          day,
          createdAt: createdAt.toMillis(),
        };
      })
      .sort((a, b) => a.createdAt - b.createdAt),
  };
}

/** Fails when the plot is taken, for example from another device. */
export async function addFence(
  db: Db,
  uid: string,
  { plot, name }: Pick<Fence, 'plot' | 'name'>,
  now: Date
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(at(db, uid, 'fences', plot), {
    name,
    createdAt: Timestamp.fromDate(now),
  });
  await batch.commit();
}

export async function renameFence(
  db: Db,
  uid: string,
  { plot, name }: Pick<Fence, 'plot' | 'name'>
): Promise<void> {
  await updateDoc(at(db, uid, 'fences', plot), { name });
}

export async function openFence(
  db: Db,
  uid: string,
  plot: number,
  open: boolean
): Promise<void> {
  await updateDoc(at(db, uid, 'fences', plot), { open });
}

export interface NewSheep {
  plot: number;
  note: string;
  day: string;
  picture: Uint8Array;
}

/** The rules refuse an id that is taken, so nothing is ever replaced. */
export async function addSheep(
  db: Db,
  uid: string,
  { picture, ...sheep }: NewSheep,
  now: Date
): Promise<number> {
  const taken = new Set(
    (await getDocs(world(db, uid, 'sheep'))).docs.map((one) => Number(one.id))
  );
  let id = 0;
  while (taken.has(id)) id++;
  if (id >= MAX_SHEEP) throw new WorldFullError();

  const batch = writeBatch(db);
  batch.set(at(db, uid, 'sheep', id), {
    ...sheep,
    createdAt: Timestamp.fromDate(now),
  });
  batch.set(at(db, uid, 'pictures', id), {
    image: Bytes.fromUint8Array(picture),
  });
  await batch.commit();
  return id;
}

export async function getPicture(
  db: Db,
  uid: string,
  id: number
): Promise<Uint8Array | null> {
  const image = (await getDoc(at(db, uid, 'pictures', id))).data()?.image;
  return image instanceof Bytes ? image.toUint8Array() : null;
}

export async function deleteSheep(
  db: Db,
  uid: string,
  ids: number[]
): Promise<void> {
  for (let start = 0; start < ids.length; start += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const id of ids.slice(start, start + BATCH_SIZE)) {
      batch.delete(at(db, uid, 'sheep', id));
      batch.delete(at(db, uid, 'pictures', id));
    }
    await batch.commit();
  }
}

/** The fence goes last, so that it can be deleted again if this fails. */
export async function deleteFence(
  db: Db,
  uid: string,
  plot: number
): Promise<void> {
  const { sheep } = await getWorld(db, uid);
  await deleteSheep(
    db,
    uid,
    sheep.filter((one) => one.plot === plot).map(({ id }) => id)
  );
  const batch = writeBatch(db);
  batch.delete(at(db, uid, 'fences', plot));
  await batch.commit();
}
