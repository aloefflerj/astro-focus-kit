import type { FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  getFirestore,
  Timestamp,
  type Firestore,
} from 'firebase/firestore/lite';

export type Db = Firestore;

export function createDb(app: FirebaseApp, useEmulator: boolean): Db {
  const db = getFirestore(app);
  if (useEmulator) connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return db;
}

export const toMillis = (value: unknown): number | null =>
  value instanceof Timestamp ? value.toMillis() : null;
