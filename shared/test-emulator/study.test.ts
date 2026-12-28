import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from 'firebase/firestore/lite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addLesson,
  createSubject,
  deleteSubject,
  getLesson,
  getStudyProfile,
  giveVerdict,
  listLessons,
  listSubjects,
  listTodoLessons,
  planSubject,
  saveAnswers,
  saveStudyProfile,
  StudyError,
  updateSubject,
  type Verdict,
} from '../src/study';

const TODAY = '2026-12-28';
const PLAN = ['First', 'Second', 'Third'];
const questions = [
  { ask: 'Why?', code: false },
  { ask: 'Show it', code: true },
];
const feedback = { right: 'The reason', missing: '', example: '' };
let clock: number;
let app: FirebaseApp;
let db: Firestore;
let uid: string;
let subjectId: string;

const now = () => new Date((clock += 1000));

beforeEach(async () => {
  clock = +new Date('2026-12-28T12:00:00Z');
  uid = randomUUID();
  app = initializeApp({ projectId: 'demo-astro-focus-kit', apiKey: 'x' }, uid);
  db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080, {
    mockUserToken: { sub: uid },
  });
  subjectId = await createSubject(db, uid, { name: 'Testing', why: '' }, now());
});
afterEach(() => deleteApp(app));

const add = (kind: 'check' | 'lesson' = 'lesson') =>
  addLesson(
    db,
    uid,
    {
      subjectId,
      kind,
      title: 'Starting check',
      minutes: 10,
      reading: kind === 'check' ? '' : 'Read this.',
      sources: [{ title: 'A book', url: 'https://a.example' }],
      questions,
    },
    TODAY,
    now()
  );
const answer = (id: string, ready = true, answers = ['Because', 'x = 1']) =>
  saveAnswers(db, uid, id, answers, ready, now());
const get = async (id: string) => (await getLesson(db, uid, id))!;
const subject = async () => (await listSubjects(db, uid))[0];

async function verdict(id: string, change: Partial<Verdict> = {}) {
  const { sheet } = await get(id);
  const answeredAt = sheet.answeredAt!;
  return giveVerdict(
    db,
    uid,
    id,
    { answeredAt, passed: true, feedback, review: null, ...change },
    TODAY,
    now()
  );
}
/** A subject that is being learned, with its plan. */
async function start() {
  const check = await add('check');
  await answer(check);
  await verdict(check, { passed: false });
  await planSubject(db, uid, subjectId, PLAN);
}
async function finish() {
  const id = await add();
  await answer(id);
  return { id, ...(await verdict(id)) };
}

it('keeps the profile', async () => {
  expect(await getStudyProfile(db, uid)).toBeNull();
  const profile = {
    role: 'My first role leading a team',
    expectations: '',
    gaps: 'Estimating',
    weekMinutes: 120,
    language: 'English',
  };
  await saveStudyProfile(db, uid, profile);
  await saveStudyProfile(db, uid, { ...profile, gaps: '' });
  expect(await getStudyProfile(db, uid)).toEqual({ ...profile, gaps: '' });
});

it('goes from a check to a finished subject', async () => {
  const check = await add('check');
  expect((await get(check)).lesson).toMatchObject({
    kind: 'check',
    title: 'Starting check',
    step: null,
    status: 'todo',
    openDay: TODAY,
  });
  expect(await subject()).toMatchObject({ status: 'new', plan: [] });
  await answer(check);
  expect(await verdict(check, { passed: false })).toEqual({
    kind: 'check',
    subjectId,
    done: true,
    subjectDone: false,
    reviewId: null,
  });
  expect((await get(check)).lesson).toMatchObject({ status: 'done' });
  expect((await subject()).status).toBe('learning');

  await planSubject(db, uid, subjectId, PLAN);
  const first = await finish();
  expect(first).toMatchObject({ kind: 'lesson', subjectDone: false });
  expect((await get(first.id)).lesson).toMatchObject({
    title: 'First',
    step: 0,
    doneDay: TODAY,
  });
  expect(await finish()).toMatchObject({ done: true, subjectDone: false });
  expect(await finish()).toMatchObject({ done: true, subjectDone: true });
  expect((await subject()).status).toBe('done');
});

it('marks a subject as known, that can still be studied', async () => {
  const check = await add('check');
  await answer(check);
  await verdict(check);
  expect((await subject()).status).toBe('known');
  await planSubject(db, uid, subjectId, PLAN);
  expect(await subject()).toMatchObject({ status: 'learning', plan: PLAN });
});

it('lets you try again', async () => {
  await start();
  const id = await add();
  await answer(id);
  const missing = { ...feedback, missing: 'The limits' };
  expect(await verdict(id, { passed: false, feedback: missing })).toMatchObject(
    { done: false, subjectDone: false }
  );
  expect(await get(id)).toMatchObject({
    lesson: { status: 'todo', doneDay: null },
    sheet: { feedback: missing, answers: ['Because', 'x = 1'] },
  });
  await answer(id, true, ['Because, up to a limit', 'x = 1']);
  await verdict(id);
  expect(await get(id)).toMatchObject({
    lesson: { status: 'done', doneDay: TODAY },
    sheet: { feedback },
  });
});

it('leaves one review', async () => {
  await start();
  const id = await add();
  await answer(id);
  const review = { day: '2027-01-04', minutes: 3, questions: [questions[0]] };
  const { reviewId } = await verdict(id, { review });
  expect(await get(reviewId!)).toMatchObject({
    lesson: {
      kind: 'review',
      title: 'Review: First',
      step: null,
      status: 'todo',
      openDay: '2027-01-04',
      minutes: 3,
      subjectId,
    },
    sheet: { reading: '', answers: [''], answeredAt: null, feedback: null },
  });
  await answer(reviewId!, true, ['Again']);
  await expect(verdict(reviewId!, { review })).rejects.toThrow(StudyError);
  expect(await verdict(reviewId!)).toMatchObject({
    kind: 'review',
    done: true,
    subjectDone: false,
  });
});

it('has no review for a check, nor for a lesson to try again', async () => {
  const review = { day: '2027-01-04', minutes: 3, questions };
  const check = await add('check');
  await answer(check);
  await expect(verdict(check, { review })).rejects.toThrow(StudyError);
  await verdict(check, { passed: false });
  await planSubject(db, uid, subjectId, PLAN);
  const id = await add();
  await answer(id);
  await expect(verdict(id, { passed: false, review })).rejects.toThrow(
    StudyError
  );
});

it('refuses a verdict on old answers', async () => {
  await start();
  const id = await add();
  await answer(id);
  const { answeredAt } = (await get(id)).sheet;
  await answer(id, true, ['Something else', 'x = 2']);
  const before = await get(id);
  await expect(verdict(id, { answeredAt: answeredAt! })).rejects.toThrow(
    StudyError
  );
  expect(await get(id)).toEqual(before);
});

it('checks only what is waiting', async () => {
  const id = await add('check');
  await answer(id);
  const { answeredAt } = (await get(id)).sheet;
  await answer(id, false);
  expect((await get(id)).lesson.status).toBe('todo');
  await expect(verdict(id, { answeredAt: answeredAt! })).rejects.toThrow(
    StudyError
  );
});

it('keeps a finished lesson as it is', async () => {
  const id = await add('check');
  await answer(id);
  await verdict(id);
  const before = await get(id);
  await expect(answer(id)).rejects.toThrow(StudyError);
  await expect(answer(id, false)).rejects.toThrow(StudyError);
  expect(await get(id)).toEqual(before);
});

it('needs every answer to be ready, but not to save', async () => {
  const id = await add('check');
  await expect(answer(id, true, ['Because', ' \n'])).rejects.toThrow(
    StudyError
  );
  await expect(answer(id, false, ['Only one'])).rejects.toThrow(StudyError);
  await answer(id, false, ['Because', '']);
  expect((await get(id)).sheet.answers).toEqual(['Because', '']);
});

it('says when the lesson is gone', async () => {
  await expect(answer('gone')).rejects.toThrow(StudyError);
  expect(await getLesson(db, uid, 'gone')).toBeNull();
});

describe('one lesson at a time', () => {
  it('has one check, before any lesson', async () => {
    await expect(add('lesson')).rejects.toThrow(StudyError);
    const check = await add('check');
    await expect(add('check')).rejects.toThrow(StudyError);
    await answer(check);
    await verdict(check, { passed: false });
    await expect(add('check')).rejects.toThrow(StudyError);
    await expect(add('lesson')).rejects.toThrow(StudyError); // no plan yet
  });

  it('waits for the open one, but not for a review', async () => {
    await start();
    const id = await add();
    await expect(add()).rejects.toThrow(StudyError);
    await answer(id);
    await expect(add()).rejects.toThrow(StudyError);
    await verdict(id, {
      review: { day: '2027-01-04', minutes: 3, questions },
    });
    expect((await get(await add())).lesson.step).toBe(1);
  });

  it('is written once, even when asked for twice at the same time', async () => {
    const twice = async (kind: 'check' | 'lesson') => {
      const results = await Promise.allSettled([add(kind), add(kind)]);
      const refused = results.filter(({ status }) => status === 'rejected');
      expect(refused).toMatchObject([{ reason: expect.any(StudyError) }]);
    };
    await twice('check');
    const [{ id }] = await listLessons(db, uid);
    await answer(id);
    await verdict(id, { passed: false });
    await planSubject(db, uid, subjectId, PLAN);
    await twice('lesson');
    expect(await listLessons(db, uid)).toHaveLength(2);
  });

  it('needs a subject that is there', async () => {
    await deleteSubject(db, uid, subjectId);
    await expect(add('check')).rejects.toThrow(StudyError);
  });
});

describe('the plan', () => {
  const plan = (titles: string[]) => planSubject(db, uid, subjectId, titles);

  it('comes after the check', async () => {
    await expect(plan(PLAN)).rejects.toThrow(StudyError);
  });

  it('has 3 to 12 lessons', async () => {
    await start();
    await expect(plan(['a', 'b'])).rejects.toThrow(StudyError);
    await expect(plan(Array(13).fill('a'))).rejects.toThrow(StudyError);
    await plan(Array(12).fill('a'));
  });

  it('keeps what is written, and something left to do', async () => {
    await start();
    await finish();
    await plan(['First', 'Other', 'Third', 'Fourth']);
    await expect(plan(['Changed', 'Other', 'Third'])).rejects.toThrow(
      StudyError
    );
    await finish();
    await finish();
    await expect(plan(['First', 'Other', 'Third'])).rejects.toThrow(StudyError);
    expect((await subject()).plan).toHaveLength(4);
    expect((await subject()).status).toBe('learning');
  });
});

it('lists what is to do without the rest', async () => {
  await start();
  const id = await add();
  expect(await listLessons(db, uid)).toHaveLength(2);
  expect((await listTodoLessons(db, uid)).map((one) => one.id)).toEqual([id]);
});

it('changes a subject, and deletes it with its lessons', async () => {
  await updateSubject(db, uid, subjectId, { name: 'Tests', why: 'To sleep' });
  expect(await subject()).toMatchObject({ name: 'Tests', why: 'To sleep' });
  const id = await add('check');
  const other = await createSubject(
    db,
    uid,
    { name: 'Security', why: '' },
    now()
  );
  await deleteSubject(db, uid, subjectId);
  expect(await listLessons(db, uid)).toEqual([]);
  expect(await getLesson(db, uid, id)).toBeNull();
  expect((await listSubjects(db, uid)).map((one) => one.id)).toEqual([other]);
});
