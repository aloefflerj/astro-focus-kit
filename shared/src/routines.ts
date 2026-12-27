import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  updateDoc,
  type QueryDocumentSnapshot,
} from 'firebase/firestore/lite';
import type { Db } from './firestore';
import type { Routine, RoutineInput } from './types';

const routinesRef = (db: Db, uid: string) =>
  collection(db, 'users', uid, 'routines');
const routineRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'routines', id);

function toRoutine(snapshot: QueryDocumentSnapshot): Routine {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    name: data.name,
    time: data.time,
    days: data.days,
    monthly: data.monthly ?? null, // older routines don't have it
    doneDays: data.doneDays,
  };
}

/** Those with a time come first, in the order of the day. */
export async function listRoutines(db: Db, uid: string): Promise<Routine[]> {
  const { docs } = await getDocs(routinesRef(db, uid));
  const timeOf = ({ time }: Routine) => time || '99:99';
  return docs
    .map(toRoutine)
    .sort(
      (a, b) =>
        timeOf(a).localeCompare(timeOf(b)) || a.name.localeCompare(b.name)
    );
}

export async function createRoutine(
  db: Db,
  uid: string,
  { name, time, days, monthly }: RoutineInput
): Promise<string> {
  const routine: Omit<Routine, 'id'> = {
    name,
    time,
    days,
    monthly,
    doneDays: [],
  };
  return (await addDoc(routinesRef(db, uid), routine)).id;
}

/** The days already done are kept. */
export async function updateRoutine(
  db: Db,
  uid: string,
  id: string,
  { name, time, days, monthly }: RoutineInput
): Promise<void> {
  await updateDoc(routineRef(db, uid, id), { name, time, days, monthly });
}

export async function setRoutineDone(
  db: Db,
  uid: string,
  id: string,
  day: string,
  done: boolean
): Promise<void> {
  await updateDoc(routineRef(db, uid, id), {
    doneDays: done ? arrayUnion(day) : arrayRemove(day),
  });
}

export async function deleteRoutine(
  db: Db,
  uid: string,
  id: string
): Promise<void> {
  await deleteDoc(routineRef(db, uid, id));
}
