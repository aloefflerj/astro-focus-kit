import {
  addDoc,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore/lite';
import type { Db } from './firestore';
import type { List } from './types';

const BATCH_SIZE = 500;

const listsRef = (db: Db, uid: string) => collection(db, 'users', uid, 'lists');
const listRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'lists', id);
const itemsRef = (db: Db, uid: string) =>
  collection(db, 'users', uid, 'listItems');
const itemRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'listItems', id);

/** Lists and items come in the order they were added. */
export async function listLists(db: Db, uid: string): Promise<List[]> {
  const [lists, items] = await Promise.all([
    getDocs(query(listsRef(db, uid), orderBy('createdAt'))),
    getDocs(query(itemsRef(db, uid), orderBy('createdAt'))),
  ]);
  return lists.docs.map((list) => ({
    id: list.id,
    name: list.data().name,
    items: items.docs
      .filter((item) => item.data().listId === list.id)
      .map((item) => ({
        id: item.id,
        text: item.data().text,
        done: item.data().done,
      })),
  }));
}

export async function createList(
  db: Db,
  uid: string,
  name: string,
  now: Date
): Promise<string> {
  const list = { name, createdAt: Timestamp.fromDate(now) };
  return (await addDoc(listsRef(db, uid), list)).id;
}

export async function renameList(
  db: Db,
  uid: string,
  id: string,
  name: string
): Promise<void> {
  await updateDoc(listRef(db, uid, id), { name });
}

export const newListItem = (listId: string, text: string, now: Date) => ({
  listId,
  text,
  done: false,
  createdAt: Timestamp.fromDate(now),
});

export async function addListItem(
  db: Db,
  uid: string,
  listId: string,
  text: string,
  now: Date
): Promise<string> {
  return (await addDoc(itemsRef(db, uid), newListItem(listId, text, now))).id;
}

export async function setListItemDone(
  db: Db,
  uid: string,
  id: string,
  done: boolean
): Promise<void> {
  await updateDoc(itemRef(db, uid, id), { done });
}

export async function deleteListItems(
  db: Db,
  uid: string,
  ids: string[]
): Promise<void> {
  for (let start = 0; start < ids.length; start += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const id of ids.slice(start, start + BATCH_SIZE))
      batch.delete(itemRef(db, uid, id));
    await batch.commit();
  }
}

/** The list goes last, so that it can be deleted again if this fails. */
export async function deleteList(
  db: Db,
  uid: string,
  id: string
): Promise<void> {
  const items = await getDocs(
    query(itemsRef(db, uid), where('listId', '==', id))
  );
  await deleteListItems(
    db,
    uid,
    items.docs.map((item) => item.id)
  );
  const batch = writeBatch(db);
  batch.delete(listRef(db, uid, id));
  await batch.commit();
}
