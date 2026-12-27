import {
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore/lite';
import type { Db } from './firestore';
import type { Remote } from './types';

const remoteRef = (db: Db, uid: string) =>
  doc(db, 'users', uid, 'remote', 'computer');

/** The computer whose wizard opens projects for the phone, if one was chosen. */
export async function getRemote(db: Db, uid: string): Promise<Remote | null> {
  const data = (await getDoc(remoteRef(db, uid))).data();
  if (!data) return null;
  return { name: data.name, projectId: data.projectId, status: data.status };
}

/**
 * Asks that computer to open a project. It only gets the project's id: what
 * the project opens is chosen on the computer and never stored here.
 */
export async function askToOpen(
  db: Db,
  uid: string,
  projectId: string
): Promise<void> {
  await updateDoc(remoteRef(db, uid), {
    projectId,
    status: 'asked',
    askedAt: serverTimestamp(),
  });
}
