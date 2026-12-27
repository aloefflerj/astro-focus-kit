import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  runTransaction,
  updateDoc,
  type QueryDocumentSnapshot,
} from 'firebase/firestore/lite';
import type { Db } from './firestore';
import { loggedInWeek } from './trackPlan';
import type { Track, TrackInput } from './types';

const tracksRef = (db: Db, uid: string) =>
  collection(db, 'users', uid, 'tracks');
const trackRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'tracks', id);

function toTrack(snapshot: QueryDocumentSnapshot): Track {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    name: data.name,
    unit: data.unit,
    total: data.total,
    done: data.done,
    dueDay: data.dueDay,
    studyDays: data.studyDays,
    weekTarget: data.weekTarget ?? null, // older tracks don't have these two
    logDay: data.logDay,
    logAmount: data.logAmount,
    weekAmount: data.weekAmount ?? data.logAmount,
  };
}

/** The tracks that are due first come first. */
export async function listTracks(db: Db, uid: string): Promise<Track[]> {
  const { docs } = await getDocs(tracksRef(db, uid));
  return docs
    .map(toTrack)
    .sort(
      (a, b) => a.dueDay.localeCompare(b.dueDay) || a.name.localeCompare(b.name)
    );
}

export async function createTrack(
  db: Db,
  uid: string,
  { name, unit, total, done, dueDay, studyDays, weekTarget }: TrackInput
): Promise<string> {
  const track: Omit<Track, 'id'> = {
    name,
    unit,
    total,
    done,
    dueDay,
    studyDays,
    weekTarget,
    logDay: null,
    logAmount: 0,
    weekAmount: 0,
  };
  return (await addDoc(tracksRef(db, uid), track)).id;
}

export async function updateTrack(
  db: Db,
  uid: string,
  id: string,
  { name, unit, total, done, dueDay, studyDays, weekTarget }: TrackInput
): Promise<void> {
  await updateDoc(trackRef(db, uid, id), {
    name,
    unit,
    total,
    done,
    dueDay,
    studyDays,
    weekTarget,
  });
}

/**
 * Adds to what is done; a negative amount takes it back. It never goes below
 * zero or above the total. In a transaction, so that logging on two devices
 * counts both.
 */
export async function logTrack(
  db: Db,
  uid: string,
  id: string,
  amount: number,
  today: string
): Promise<void> {
  const ref = trackRef(db, uid, id);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('This track was deleted');

    const track = toTrack(snapshot);
    const done = Math.min(track.total, Math.max(0, track.done + amount));
    const before = track.logDay === today ? track.logAmount : 0;
    transaction.update(ref, {
      done,
      logDay: today,
      logAmount: Math.max(0, before + done - track.done),
      weekAmount: Math.max(0, loggedInWeek(track, today) + done - track.done),
    });
  });
}

export async function deleteTrack(
  db: Db,
  uid: string,
  id: string
): Promise<void> {
  await deleteDoc(trackRef(db, uid, id));
}
