import {
  deleteField,
  doc,
  FieldPath,
  getDoc,
  runTransaction,
  updateDoc,
  type DocumentData,
} from 'firebase/firestore/lite';
import { DEFAULT_PROCRASTINATION_MINUTES, DEFAULT_SITES } from './defaults';
import { toMillis, type Db } from './firestore';
import { normalizeSite } from './sites';
import type { Profile } from './types';

export class InvalidSiteError extends Error {
  constructor(input: string) {
    super(`Not a website address: "${input}"`);
    this.name = 'InvalidSiteError';
  }
}

export const profileRef = (db: Db, uid: string) => doc(db, 'users', uid);

function toProfile(data: DocumentData): Profile {
  const sites = Object.entries(data.sites ?? {}).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string'
  );
  return {
    name: data.name,
    sites: Object.fromEntries(sites),
    procrastinationMinutes: data.procrastinationMinutes,
    procrastinatingUntil: toMillis(data.procrastinatingUntil),
    focusUntil: toMillis(data.focusUntil), // older profiles don't have it
  };
}

function siteOrThrow(input: string): string {
  const site = normalizeSite(input);
  if (!site) throw new InvalidSiteError(input);
  return site;
}

export async function getProfile(db: Db, uid: string): Promise<Profile | null> {
  const snapshot = await getDoc(profileRef(db, uid));
  return snapshot.exists() ? toProfile(snapshot.data()) : null;
}

/** Creates the profile if it is missing, and fills in a name it did not have yet. */
export async function ensureProfile(
  db: Db,
  uid: string,
  name: string
): Promise<Profile> {
  const ref = profileRef(db, uid);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) {
      const created: Profile = {
        name,
        sites: DEFAULT_SITES,
        procrastinationMinutes: DEFAULT_PROCRASTINATION_MINUTES,
        procrastinatingUntil: null,
        focusUntil: null,
      };
      transaction.set(ref, created);
      return created;
    }

    const profile = toProfile(snapshot.data());
    if (profile.name || !name) return profile;
    transaction.update(ref, { name });
    return { ...profile, name };
  });
}

export async function addSite(
  db: Db,
  uid: string,
  url: string
): Promise<string> {
  const site = siteOrThrow(url);
  const id = crypto.randomUUID();
  await updateDoc(profileRef(db, uid), new FieldPath('sites', id), site);
  return id;
}

export async function updateSite(
  db: Db,
  uid: string,
  siteId: string,
  url: string
): Promise<void> {
  await updateDoc(
    profileRef(db, uid),
    new FieldPath('sites', siteId),
    siteOrThrow(url)
  );
}

export async function removeSite(
  db: Db,
  uid: string,
  siteId: string
): Promise<void> {
  await updateDoc(
    profileRef(db, uid),
    new FieldPath('sites', siteId),
    deleteField()
  );
}

export async function setProcrastinationMinutes(
  db: Db,
  uid: string,
  minutes: number
): Promise<void> {
  await updateDoc(profileRef(db, uid), { procrastinationMinutes: minutes });
}

export async function stopProcrastinating(db: Db, uid: string): Promise<void> {
  await updateDoc(profileRef(db, uid), { procrastinatingUntil: null });
}
