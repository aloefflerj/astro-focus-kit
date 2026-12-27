/**
 * Stands in for `firebase/firestore/lite` in the connector, so that shared/ runs
 * here unchanged (see `alias` in wrangler.jsonc). Starting Firebase's own takes
 * more than the 10 ms of processor time that Cloudflare's free plan allows.
 *
 * It has only what the tools need. Changing blocked sites or breaks isn't part
 * of that, so it isn't possible from here.
 */

const TRIES = 5;

export interface Db {
  /** Up to and including `/documents`. */
  url: string;
  /** The same, as Firestore names it. */
  root: string;
  idToken: string;
}

export const openDb = (host: string, projectId: string, idToken: string) => {
  const root = `projects/${projectId}/databases/(default)/documents`;
  return { url: `${host}/v1/${root}`, root, idToken };
};

export class FirestoreError extends Error {
  constructor(
    /** As in Firebase: "not-found", "permission-denied"... */
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

async function send<T>(db: Db, path: string, body?: object): Promise<T> {
  const response = await fetch(db.url + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${db.idToken}` },
    body: body && JSON.stringify(body),
  });
  if (response.ok) return (await response.json()) as T;
  const answer = (await response.json().catch(() => null)) as {
    error?: { status?: string; message?: string };
  } | null;
  const error = (Array.isArray(answer) ? answer[0] : answer)?.error;
  throw new FirestoreError(
    (error?.status ?? 'unknown').toLowerCase().replaceAll('_', '-'),
    error?.message ?? `Firestore answered ${response.status}`
  );
}

// Values

export class Timestamp {
  private constructor(private readonly iso: string) {}
  static fromDate = (date: Date) => new Timestamp(date.toISOString());
  static parse = (iso: string) => new Timestamp(iso);
  toMillis = () => Date.parse(this.iso);
  toJSON = () => this.iso;
}

/** Changes a list on the server, without reading it first. */
class ListChange {
  constructor(
    readonly kind: 'appendMissingElements' | 'removeAllFromArray',
    readonly values: unknown[]
  ) {}
}
export const arrayUnion = (...values: unknown[]) =>
  new ListChange('appendMissingElements', values);
export const arrayRemove = (...values: unknown[]) =>
  new ListChange('removeAllFromArray', values);

type Fields = Record<string, unknown>;
type Value = Record<string, unknown>;

function encode(value: unknown): Value {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number')
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  if (value instanceof Timestamp) return { timestampValue: value.toJSON() };
  if (Array.isArray(value))
    return { arrayValue: { values: value.map(encode) } };
  if (typeof value === 'object')
    return { mapValue: { fields: encodeFields(value as Fields) } };
  throw new Error(`Can't save ${typeof value}`);
}
const encodeFields = (data: Fields): Record<string, Value> =>
  Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, encode(value)])
  );

function decode(value: Value): unknown {
  const [[type, content]] = Object.entries(value);
  switch (type) {
    case 'nullValue':
      return null;
    case 'integerValue':
      return Number(content);
    case 'timestampValue':
      return Timestamp.parse(content as string);
    case 'arrayValue':
      return ((content as { values?: Value[] }).values ?? []).map(decode);
    case 'mapValue':
      return decodeFields(
        (content as { fields?: Record<string, Value> }).fields
      );
    default:
      return content;
  }
}
const decodeFields = (fields: Record<string, Value> = {}): Fields =>
  Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, decode(value)])
  );

// Where things are

interface CollectionRef {
  db: Db;
  path: string;
}
export interface DocumentReference extends CollectionRef {
  id: string;
}

const LETTERS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function newId(): string {
  let id = '';
  while (id.length < 20)
    for (const byte of crypto.getRandomValues(new Uint8Array(32)))
      // 248 is the largest multiple of 62, so every letter is as likely
      if (byte < 248 && id.length < 20) id += LETTERS[byte % 62];
  return id;
}

/** An id that isn't one could otherwise point somewhere else. */
function join(segments: string[]): string {
  if (segments.some((segment) => !segment || /[/?#]|^\.\.?$/.test(segment)))
    throw new FirestoreError('not-found', 'This is not an id');
  return segments.map((segment) => `/${segment}`).join('');
}

export const collection = (db: Db, ...segments: string[]): CollectionRef => ({
  db,
  path: join(segments),
});

export function doc(
  parent: Db | CollectionRef,
  ...segments: string[]
): DocumentReference {
  const [db, start] =
    'path' in parent ? [parent.db, parent.path] : [parent, ''];
  const ids = segments.length > 0 ? segments : [newId()];
  return { db, path: start + join(ids), id: ids.at(-1)! };
}

// Reading

interface Found {
  name: string;
  fields?: Record<string, Value>;
  updateTime: string;
}

const toSnapshot = (ref: DocumentReference, found: Found | null) => ({
  id: ref.id,
  ref,
  exists: () => found !== null,
  data: () => (found ? decodeFields(found.fields) : undefined),
});

const nameOf = ({ db, path }: CollectionRef) => db.root + path;
async function find({ db, path }: DocumentReference): Promise<Found | null> {
  try {
    return await send<Found>(
      db,
      path.split('/').map(encodeURIComponent).join('/')
    );
  } catch (error) {
    if (error instanceof FirestoreError && error.code === 'not-found')
      return null;
    throw error;
  }
}
export const getDoc = async (ref: DocumentReference) =>
  toSnapshot(ref, await find(ref));

const OPERATORS = {
  '==': 'EQUAL',
  '>=': 'GREATER_THAN_OR_EQUAL',
  '<=': 'LESS_THAN_OR_EQUAL',
} as const;
type Condition = { where: object } | { orderBy: object };

export const where = (
  fieldPath: string,
  operator: keyof typeof OPERATORS,
  value: unknown
): Condition => ({
  where: {
    fieldFilter: {
      field: { fieldPath },
      op: OPERATORS[operator],
      value: encode(value),
    },
  },
});
export const orderBy = (fieldPath: string): Condition => ({
  orderBy: { field: { fieldPath }, direction: 'ASCENDING' },
});

export interface Query extends CollectionRef {
  conditions?: Condition[];
}
export const query = (
  { db, path }: CollectionRef,
  ...conditions: Condition[]
): Query => ({ db, path, conditions });

export async function getDocs({ db, path, conditions = [] }: Query) {
  const split = path.lastIndexOf('/');
  const filters = conditions.flatMap((c) => ('where' in c ? [c.where] : []));
  const orders = conditions.flatMap((c) => ('orderBy' in c ? [c.orderBy] : []));
  const rows = await send<{ document?: Found }[]>(
    db,
    `${path.slice(0, split)}:runQuery`,
    {
      structuredQuery: {
        from: [{ collectionId: path.slice(split + 1) }],
        where: filters.length
          ? { compositeFilter: { op: 'AND', filters } }
          : undefined,
        orderBy: orders,
      },
    }
  );
  const docs = rows.flatMap(({ document }) => {
    if (!document) return []; // only says when it was read
    const id = document.name.slice(document.name.lastIndexOf('/') + 1);
    return [toSnapshot({ db, path: `${path}/${id}`, id }, document)];
  });
  return { docs };
}

// Writing

interface Write {
  update?: { name: string; fields: Record<string, Value> };
  updateMask?: { fieldPaths: string[] };
  updateTransforms?: object[];
  delete?: string;
  /** Only checks `currentDocument`. */
  verify?: string;
  /** What must be true to save anything. */
  currentDocument?: { exists: boolean } | { updateTime: string };
}

const toCreate = (ref: DocumentReference, data: Fields): Write => ({
  update: { name: nameOf(ref), fields: encodeFields(data) },
});

function toUpdate(ref: DocumentReference, data: Fields): Write {
  const plain: Fields = {};
  const updateTransforms: object[] = [];
  for (const [fieldPath, value] of Object.entries(data)) {
    if (value instanceof ListChange)
      updateTransforms.push({
        fieldPath,
        [value.kind]: { values: value.values.map(encode) },
      });
    else plain[fieldPath] = value;
  }
  return {
    ...toCreate(ref, plain),
    updateMask: { fieldPaths: Object.keys(plain) },
    updateTransforms,
    currentDocument: { exists: true },
  };
}

const toDelete = (ref: DocumentReference): Write => ({ delete: nameOf(ref) });

const commit = (db: Db, writes: Write[]) => send(db, ':commit', { writes });

export async function addDoc(parent: CollectionRef, data: Fields) {
  const ref = doc(parent);
  const write = { ...toCreate(ref, data), currentDocument: { exists: false } };
  await commit(ref.db, [write]);
  return ref;
}
export const updateDoc = (ref: DocumentReference, data: Fields) =>
  commit(ref.db, [toUpdate(ref, data)]);
export const deleteDoc = (ref: DocumentReference) =>
  commit(ref.db, [toDelete(ref)]);

/** Collects changes, to save them all or none. */
class Writes {
  protected readonly writes: Write[] = [];
  set = (ref: DocumentReference, data: Fields) =>
    void this.writes.push(toCreate(ref, data));
  update = (ref: DocumentReference, data: Fields) =>
    void this.writes.push(toUpdate(ref, data));
  delete = (ref: DocumentReference) => void this.writes.push(toDelete(ref));
}

class Batch extends Writes {
  constructor(private readonly db: Db) {
    super();
  }
  commit = () => commit(this.db, this.writes);
}
export const writeBatch = (db: Db) => new Batch(db);

/**
 * Nothing is locked: it saves only if what was read is still the same. That is
 * how Firebase's own does it too.
 */
class Transaction extends Writes {
  private readonly seen = new Map<string, Write['currentDocument']>();
  constructor(private readonly db: Db) {
    super();
  }
  get = async (ref: DocumentReference) => {
    const found = await find(ref);
    const { updateTime } = found ?? {};
    this.seen.set(nameOf(ref), updateTime ? { updateTime } : { exists: false });
    return toSnapshot(ref, found);
  };
  finish = async () => {
    for (const write of this.writes) {
      const name = write.update?.name ?? write.delete!;
      const currentDocument = this.seen.get(name);
      if (currentDocument) write.currentDocument = currentDocument;
      this.seen.delete(name);
    }
    if (this.writes.length === 0) return;
    for (const [verify, currentDocument] of this.seen)
      this.writes.push({ verify, currentDocument });
    await commit(this.db, this.writes);
  };
}

/** Runs again when something else changed what it read. */
export async function runTransaction<T>(
  db: Db,
  work: (transaction: Transaction) => Promise<T>
): Promise<T> {
  for (let left = TRIES - 1; ; left--) {
    const transaction = new Transaction(db);
    const result = await work(transaction);
    try {
      await transaction.finish();
      return result;
    } catch (error) {
      const changed =
        error instanceof FirestoreError &&
        ['aborted', 'failed-precondition'].includes(error.code);
      if (!changed || left === 0) throw error;
    }
  }
}

// What shared/ also imports, for things that the tools don't do

const notHere = (): never => {
  throw new Error('This is not available in the connector');
};
export const getFirestore = notHere;
export const connectFirestoreEmulator = notHere;
export const deleteField = notHere;
export const serverTimestamp = notHere;
export const FieldPath = notHere;
