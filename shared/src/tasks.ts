import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase/firestore/lite';
import { toMillis, type Db } from './firestore';
import type { Task, TaskMove } from './types';

const tasksRef = (db: Db, uid: string) => collection(db, 'users', uid, 'tasks');
const taskRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'tasks', id);

function toTask(snapshot: QueryDocumentSnapshot): Task {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    title: data.title,
    description: data.description,
    type: data.type,
    status: data.status,
    urgent: data.urgent,
    important: data.important,
    order: data.order,
    day: data.day,
    conclusionDate: toMillis(data.conclusionDate),
  };
}

// Sorted here so that no query needs a composite index.
async function fetchTasks(source: Query): Promise<Task[]> {
  const { docs } = await getDocs(source);
  return docs
    .map(toTask)
    .sort((a, b) => a.day.localeCompare(b.day) || a.order - b.order);
}

export function listTasks(db: Db, uid: string): Promise<Task[]> {
  return fetchTasks(tasksRef(db, uid));
}

export function listTasksBetween(
  db: Db,
  uid: string,
  fromDay: string,
  toDay: string
): Promise<Task[]> {
  return fetchTasks(
    query(
      tasksRef(db, uid),
      where('day', '>=', fromDay),
      where('day', '<=', toDay)
    )
  );
}

export interface TaskInput {
  title: string;
  description: string;
  day: string;
  order: number;
}

export const newTask = (input: TaskInput): Omit<Task, 'id'> => ({
  title: input.title,
  description: input.description,
  type: 'binary',
  status: 'onCourse',
  urgent: false,
  important: false,
  order: input.order,
  day: input.day,
  conclusionDate: null,
});

export async function createTask(
  db: Db,
  uid: string,
  input: TaskInput
): Promise<string> {
  return (await addDoc(tasksRef(db, uid), newTask(input))).id;
}

export async function updateTask(
  db: Db,
  uid: string,
  id: string,
  input: { title: string; description: string }
): Promise<void> {
  const { title, description } = input;
  await updateDoc(taskRef(db, uid, id), { title, description });
}

export async function setTaskDone(
  db: Db,
  uid: string,
  id: string,
  done: boolean,
  now: Date
): Promise<void> {
  await updateDoc(
    taskRef(db, uid, id),
    done
      ? { status: 'done', conclusionDate: Timestamp.fromDate(now) }
      : { status: 'todo', conclusionDate: null }
  );
}

export async function deleteTask(
  db: Db,
  uid: string,
  id: string
): Promise<void> {
  await deleteDoc(taskRef(db, uid, id));
}

/** Applies every move, or none if any of them fails. */
export async function moveTasks(
  db: Db,
  uid: string,
  moves: TaskMove[]
): Promise<void> {
  const batch = writeBatch(db);
  for (const { id, day, order } of moves)
    batch.update(taskRef(db, uid, id), { day, order });
  await batch.commit();
}
