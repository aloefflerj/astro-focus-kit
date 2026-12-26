import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  Timestamp,
  updateDoc,
  type QueryDocumentSnapshot,
} from 'firebase/firestore/lite';
import { toMillis, type Db } from './firestore';
import type { Project, ProjectInput } from './types';

const projectsRef = (db: Db, uid: string) =>
  collection(db, 'users', uid, 'projects');
const projectRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'projects', id);

function toProject(snapshot: QueryDocumentSnapshot): Project {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    name: data.name,
    next: data.next,
    last: data.last,
    repoUrl: data.repoUrl,
    notionUrl: data.notionUrl,
    updatedAt: toMillis(data.updatedAt) ?? 0,
  };
}

const toData = (
  { name, next, last, repoUrl, notionUrl }: ProjectInput,
  now: Date
) => ({
  name,
  next,
  last,
  repoUrl,
  notionUrl,
  updatedAt: Timestamp.fromDate(now),
});

/** The project that was updated last comes first. */
export async function listProjects(db: Db, uid: string): Promise<Project[]> {
  const { docs } = await getDocs(projectsRef(db, uid));
  return docs.map(toProject).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function createProject(
  db: Db,
  uid: string,
  input: ProjectInput,
  now: Date
): Promise<string> {
  return (await addDoc(projectsRef(db, uid), toData(input, now))).id;
}

export async function updateProject(
  db: Db,
  uid: string,
  id: string,
  input: ProjectInput,
  now: Date
): Promise<void> {
  await updateDoc(projectRef(db, uid, id), toData(input, now));
}

/**
 * Saves the step that was on screen as the last thing done, so that doing it
 * twice changes nothing. With nothing finished, the last thing done is kept.
 */
export async function finishStep(
  db: Db,
  uid: string,
  id: string,
  { finished, next }: { finished: string; next: string },
  now: Date
): Promise<void> {
  await updateDoc(projectRef(db, uid, id), {
    ...(finished && { last: finished }),
    next,
    updatedAt: Timestamp.fromDate(now),
  });
}

export async function deleteProject(
  db: Db,
  uid: string,
  id: string
): Promise<void> {
  await deleteDoc(projectRef(db, uid, id));
}
