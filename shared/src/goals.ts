import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  updateDoc,
} from 'firebase/firestore/lite';
import type { Db } from './firestore';
import type { Goal, GoalInput } from './types';

const goalsRef = (db: Db, uid: string) => collection(db, 'users', uid, 'goals');
const goalRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'goals', id);

const toData = (input: GoalInput): GoalInput => ({
  name: input.name,
  year: input.year,
  next: input.next,
  projectIds: input.projectIds,
  trackIds: input.trackIds,
  routineIds: input.routineIds,
});

/** By year, and in each year the finished ones come last. */
export async function listGoals(db: Db, uid: string): Promise<Goal[]> {
  const { docs } = await getDocs(goalsRef(db, uid));
  return docs
    .map((goal) => ({
      id: goal.id,
      ...toData(goal.data() as GoalInput),
      done: goal.data().done as boolean,
    }))
    .sort(
      (a, b) =>
        a.year - b.year ||
        Number(a.done) - Number(b.done) ||
        a.name.localeCompare(b.name)
    );
}

export async function createGoal(
  db: Db,
  uid: string,
  input: GoalInput
): Promise<string> {
  return (await addDoc(goalsRef(db, uid), { ...toData(input), done: false }))
    .id;
}

export async function updateGoal(
  db: Db,
  uid: string,
  id: string,
  input: GoalInput
): Promise<void> {
  await updateDoc(goalRef(db, uid, id), { ...toData(input) });
}

export async function setGoalDone(
  db: Db,
  uid: string,
  id: string,
  done: boolean
): Promise<void> {
  await updateDoc(goalRef(db, uid, id), { done });
}

export async function deleteGoal(
  db: Db,
  uid: string,
  id: string
): Promise<void> {
  await deleteDoc(goalRef(db, uid, id));
}
