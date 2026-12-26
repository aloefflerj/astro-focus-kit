import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  Timestamp,
  type DocumentReference,
} from 'firebase/firestore/lite';
import type { Db } from './firestore';
import { newListItem } from './lists';
import { listTasksBetween, newTask } from './tasks';
import type { InboxItem } from './types';

const userCollection = (db: Db, uid: string, name: string) =>
  collection(db, 'users', uid, name);
const itemRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'inbox', id);

/** What was written first comes first. */
export async function listInbox(db: Db, uid: string): Promise<InboxItem[]> {
  const { docs } = await getDocs(
    query(userCollection(db, uid, 'inbox'), orderBy('createdAt'))
  );
  return docs.map((item) => ({ id: item.id, text: item.data().text }));
}

export async function addToInbox(
  db: Db,
  uid: string,
  text: string,
  now: Date
): Promise<string> {
  const item = { text, createdAt: Timestamp.fromDate(now) };
  return (await addDoc(userCollection(db, uid, 'inbox'), item)).id;
}

/**
 * Creates the new document and takes the item out of the inbox in one write.
 * Does nothing when the item is gone, so that it is never moved twice.
 */
async function moveOut(
  db: Db,
  uid: string,
  id: string,
  toCollection: string,
  toData: (text: string) => object,
  needed?: DocumentReference
): Promise<void> {
  const target = doc(userCollection(db, uid, toCollection));
  await runTransaction(db, async (transaction) => {
    const item = await transaction.get(itemRef(db, uid, id));
    if (!item.exists()) return;
    if (needed && !(await transaction.get(needed)).exists())
      throw new Error('This list was deleted');
    transaction.set(target, toData(item.data().text));
    transaction.delete(item.ref);
  });
}

/** The task goes after the ones that the day already has. */
export async function inboxToTask(
  db: Db,
  uid: string,
  id: string,
  day: string
): Promise<void> {
  const tasks = await listTasksBetween(db, uid, day, day);
  const order = Math.max(-1, ...tasks.map((task) => task.order)) + 1;
  await moveOut(db, uid, id, 'tasks', (title) =>
    newTask({ title, description: '', day, order })
  );
}

export async function inboxToList(
  db: Db,
  uid: string,
  id: string,
  listId: string,
  now: Date
): Promise<void> {
  await moveOut(
    db,
    uid,
    id,
    'listItems',
    (text) => newListItem(listId, text, now),
    doc(db, 'users', uid, 'lists', listId)
  );
}

export async function deleteInboxItem(
  db: Db,
  uid: string,
  id: string
): Promise<void> {
  await deleteDoc(itemRef(db, uid, id));
}
