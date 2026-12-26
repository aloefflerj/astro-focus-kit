import {
  collection,
  doc,
  getDocs,
  Timestamp,
  writeBatch,
} from 'firebase/firestore/lite';
import { toMillis, type Db } from './firestore';
import { profileRef } from './profile';
import type { Reason } from './types';

const reasonsRef = (db: Db, uid: string) =>
  collection(db, 'users', uid, 'reasons');

export async function listReasons(db: Db, uid: string): Promise<Reason[]> {
  const { docs } = await getDocs(reasonsRef(db, uid));
  return docs
    .map((snapshot) => {
      const data = snapshot.data();
      return {
        id: snapshot.id,
        content: data.content,
        siteId: data.siteId,
        siteUrl: data.siteUrl,
        createdAt: toMillis(data.createdAt) ?? 0,
      };
    })
    .sort((a, b) => a.createdAt - b.createdAt);
}

/** Saves why the user is procrastinating and until when. Returns the end time. */
export async function procrastinate(
  db: Db,
  uid: string,
  input: { content: string; siteId: string; siteUrl: string },
  minutes: number,
  now: Date
): Promise<number> {
  const until = +now + minutes * 60_000;
  const { content, siteId, siteUrl } = input;

  const batch = writeBatch(db);
  batch.set(doc(reasonsRef(db, uid)), {
    content,
    siteId,
    siteUrl,
    createdAt: Timestamp.fromDate(now),
  });
  batch.update(profileRef(db, uid), {
    procrastinatingUntil: Timestamp.fromMillis(until),
  });
  await batch.commit();
  return until;
}
