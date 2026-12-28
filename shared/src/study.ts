import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore/lite';
import { toMillis, type Db } from './firestore';

// The types are here, and not in types.ts, so that changing them doesn't send
// the extension to the store again. See scripts/extension-changed.mjs.

export interface StudyProfile {
  /** What the person is studying for. */
  role: string;
  expectations: string;
  gaps: string;
  weekMinutes: number;
  /** The one that lessons are written in. */
  language: string;
}

export type SubjectStatus = 'new' | 'learning' | 'known' | 'done';

export interface SubjectInput {
  name: string;
  why: string;
}

export interface Subject extends SubjectInput {
  id: string;
  status: SubjectStatus;
  /** The titles of its lessons, also of those that aren't written yet. */
  plan: string[];
  createdAt: number;
}

export type LessonKind = 'check' | 'lesson' | 'review';
export type LessonStatus = 'todo' | 'waiting' | 'done';

/** What lists need. Its texts are in its sheet. */
export interface Lesson {
  id: string;
  subjectId: string;
  kind: LessonKind;
  title: string;
  minutes: number;
  /** Its place in the plan. Checks and reviews have none. */
  step: number | null;
  status: LessonStatus;
  /** It doesn't show before this day. */
  openDay: string;
  doneDay: string | null;
  createdAt: number;
}

export interface Question {
  ask: string;
  /** The answer is code. */
  code: boolean;
}

export interface Source {
  title: string;
  url: string;
}

export interface Feedback {
  right: string;
  missing: string;
  example: string;
}

export interface Sheet {
  reading: string;
  sources: Source[];
  questions: Question[];
  /** One for each question. */
  answers: string[];
  answeredAt: number | null;
  /** On one that is still to do, it is from the last try. */
  feedback: Feedback | null;
}

export interface NewLesson {
  subjectId: string;
  kind: 'check' | 'lesson';
  /** Only for a check. A lesson has the one in the plan. */
  title: string;
  minutes: number;
  reading: string;
  sources: Source[];
  questions: Question[];
}

export interface Verdict {
  /** From the sheet that was read, to notice answers that changed since. */
  answeredAt: number;
  /** For a check: the subject is already known. */
  passed: boolean;
  feedback: Feedback;
  review: { day: string; minutes: number; questions: Question[] } | null;
}

export interface VerdictResult {
  kind: LessonKind;
  subjectId: string;
  done: boolean;
  subjectDone: boolean;
  reviewId: string | null;
}

export const MIN_STEPS = 3;
export const MAX_STEPS = 12;
export const MAX_ANSWER = 10_000;
const MAX_TITLE = 150;

/** Its message can be shown to the user and to Claude. */
export class StudyError extends Error {}

const GONE = "This lesson isn't here anymore.";

// What to do next

const lessonsOf = ({ id }: Subject, lessons: Lesson[]) =>
  lessons.filter((lesson) => lesson.subjectId === id);

const isOpen = ({ kind, status }: Lesson) =>
  kind !== 'review' && status !== 'done';

const doneSteps = (subject: Subject, lessons: Lesson[]) =>
  new Set(
    lessonsOf(subject, lessons)
      .filter(({ step, status }) => step !== null && status === 'done')
      .map(({ step }) => step)
  );

export const progressOf = (subject: Subject, lessons: Lesson[]) => ({
  done: doneSteps(subject, lessons).size,
  total: subject.plan.length,
});

export const openNow = (lessons: Lesson[], today: string): Lesson[] =>
  lessons
    .filter(({ status, openDay }) => status === 'todo' && openDay <= today)
    .sort((a, b) => a.createdAt - b.createdAt);

/** The place in the plan of the lesson to write. Null when there is none to write now. */
export function nextStep(subject: Subject, lessons: Lesson[]): number | null {
  if (lessonsOf(subject, lessons).some(isOpen)) return null;
  const done = doneSteps(subject, lessons);
  const step = subject.plan.findIndex((_, index) => !done.has(index));
  return step === -1 ? null : step;
}

/** What comes next in a subject: Claude writes a check, a plan or a lesson, or gives a verdict. */
export type Move = 'check' | 'plan' | 'lesson' | 'answer' | 'verdict';

export function nextMove(subject: Subject, lessons: Lesson[]): Move | null {
  const open = lessonsOf(subject, lessons).find(isOpen);
  if (open) return open.status === 'waiting' ? 'verdict' : 'answer';
  if (subject.status === 'new') return 'check';
  if (subject.status !== 'learning') return null;
  return nextStep(subject, lessons) === null ? 'plan' : 'lesson';
}

// Firestore

const profileRef = (db: Db, uid: string) =>
  doc(db, 'users', uid, 'study', 'mine');
const subjectsRef = (db: Db, uid: string) =>
  collection(db, 'users', uid, 'studySubjects');
const subjectRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'studySubjects', id);
const lessonsRef = (db: Db, uid: string) =>
  collection(db, 'users', uid, 'studyLessons');
const lessonRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'studyLessons', id);
const sheetRef = (db: Db, uid: string, id: string) =>
  doc(db, 'users', uid, 'studySheets', id);

const toSubject = (id: string, data: DocumentData): Subject => ({
  id,
  name: data.name,
  why: data.why,
  status: data.status,
  plan: data.plan,
  createdAt: toMillis(data.createdAt) ?? 0,
});

const toLesson = (id: string, data: DocumentData): Lesson => ({
  id,
  subjectId: data.subjectId,
  kind: data.kind,
  title: data.title,
  minutes: data.minutes,
  step: data.step,
  status: data.status,
  openDay: data.openDay,
  doneDay: data.doneDay,
  createdAt: toMillis(data.createdAt) ?? 0,
});

const toSheet = (data: DocumentData): Sheet => ({
  reading: data.reading,
  sources: data.sources,
  questions: data.questions,
  answers: data.answers,
  answeredAt: toMillis(data.answeredAt),
  feedback: data.feedback,
});

export async function getStudyProfile(
  db: Db,
  uid: string
): Promise<StudyProfile | null> {
  const snapshot = await getDoc(profileRef(db, uid));
  if (!snapshot.exists()) return null;
  const { role, expectations, gaps, weekMinutes, language } = snapshot.data()!;
  return { role, expectations, gaps, weekMinutes, language };
}

export async function saveStudyProfile(
  db: Db,
  uid: string,
  { role, expectations, gaps, weekMinutes, language }: StudyProfile
): Promise<void> {
  const batch = writeBatch(db); // the connector has no setDoc
  batch.set(profileRef(db, uid), {
    role,
    expectations,
    gaps,
    weekMinutes,
    language,
  });
  await batch.commit();
}

/** The oldest first. */
export async function listSubjects(db: Db, uid: string): Promise<Subject[]> {
  const { docs } = await getDocs(subjectsRef(db, uid));
  return docs
    .map((snapshot) => toSubject(snapshot.id, snapshot.data()!))
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function createSubject(
  db: Db,
  uid: string,
  { name, why }: SubjectInput,
  now: Date
): Promise<string> {
  const subject = {
    name,
    why,
    status: 'new',
    plan: [],
    createdAt: Timestamp.fromDate(now),
  };
  return (await addDoc(subjectsRef(db, uid), subject)).id;
}

export async function updateSubject(
  db: Db,
  uid: string,
  id: string,
  { name, why }: SubjectInput
): Promise<void> {
  await updateDoc(subjectRef(db, uid, id), { name, why });
}

const toLessons = (docs: QueryDocumentSnapshot[]) =>
  docs.map((snapshot) => toLesson(snapshot.id, snapshot.data()!));

export async function listLessons(db: Db, uid: string): Promise<Lesson[]> {
  const { docs } = await getDocs(lessonsRef(db, uid));
  return toLessons(docs);
}

/** Few, however much was studied: what is done isn't read. */
export async function listTodoLessons(db: Db, uid: string): Promise<Lesson[]> {
  const todo = query(lessonsRef(db, uid), where('status', '==', 'todo'));
  return toLessons((await getDocs(todo)).docs);
}

async function lessonsOfSubject(db: Db, uid: string, id: string) {
  const mine = query(lessonsRef(db, uid), where('subjectId', '==', id));
  return toLessons((await getDocs(mine)).docs);
}

export async function getLesson(
  db: Db,
  uid: string,
  id: string
): Promise<{ lesson: Lesson; sheet: Sheet } | null> {
  const [lesson, sheet] = await Promise.all([
    getDoc(lessonRef(db, uid, id)),
    getDoc(sheetRef(db, uid, id)),
  ]);
  if (!lesson.exists() || !sheet.exists()) return null;
  return {
    lesson: toLesson(id, lesson.data()!),
    sheet: toSheet(sheet.data()!),
  };
}

async function getSubject(db: Db, uid: string, id: string): Promise<Subject> {
  const snapshot = await getDoc(subjectRef(db, uid, id));
  if (!snapshot.exists())
    throw new StudyError("This subject isn't here anymore.");
  return toSubject(id, snapshot.data()!);
}

/** What is written keeps its place and title, so that progress stays true. */
export async function planSubject(
  db: Db,
  uid: string,
  id: string,
  plan: string[]
): Promise<void> {
  const [subject, lessons] = await Promise.all([
    getSubject(db, uid, id),
    lessonsOfSubject(db, uid, id),
  ]);
  if (subject.status === 'new')
    throw new StudyError('The starting check comes before the plan.');
  if (subject.status === 'done')
    throw new StudyError('This subject is finished. Add a new one instead.');
  if (plan.length < MIN_STEPS || plan.length > MAX_STEPS)
    throw new StudyError(`A plan has ${MIN_STEPS} to ${MAX_STEPS} lessons.`);
  for (const { step, title } of lessons)
    if (step !== null && plan[step] !== title)
      throw new StudyError(
        `Lesson ${step + 1} is already written: keep it as "${title}".`
      );
  if (doneSteps(subject, lessons).size >= plan.length)
    throw new StudyError('Leave at least one lesson still to do.');
  await updateDoc(subjectRef(db, uid, id), { plan, status: 'learning' });
}

const newSheet = (
  reading: string,
  sources: Source[],
  questions: Question[]
) => ({
  reading,
  sources,
  questions,
  answers: questions.map(() => ''),
  answeredAt: null,
  feedback: null,
});

const ONE_OPEN =
  'This subject already has a check or a lesson that is not done.';

/** The next lesson of the plan, or the starting check. */
export async function addLesson(
  db: Db,
  uid: string,
  input: NewLesson,
  today: string,
  now: Date
): Promise<string> {
  const { subjectId, kind, minutes, reading, sources, questions } = input;
  return runTransaction(db, async (transaction) => {
    const [found, lessons] = await Promise.all([
      transaction.get(subjectRef(db, uid, subjectId)),
      lessonsOfSubject(db, uid, subjectId),
    ]);
    if (!found.exists())
      throw new StudyError("This subject isn't here anymore.");
    const subject = toSubject(subjectId, found.data()!);
    if (lessons.some(isOpen)) throw new StudyError(ONE_OPEN);
    if (kind === 'check' && subject.status !== 'new')
      throw new StudyError('This subject already had its starting check.');
    const step = kind === 'check' ? null : nextStep(subject, lessons);
    if (kind === 'lesson' && step === null)
      throw new StudyError(
        'There is no planned lesson to write. Plan it first.'
      );

    // One id for each place: two at the same time can't both be saved
    const id = `${subjectId}-${step ?? kind}`;
    const ref = lessonRef(db, uid, id);
    if ((await transaction.get(ref)).exists()) throw new StudyError(ONE_OPEN);
    transaction.set(ref, {
      subjectId,
      kind,
      title: step === null ? input.title : subject.plan[step],
      minutes,
      step,
      status: 'todo',
      openDay: today,
      doneDay: null,
      createdAt: Timestamp.fromDate(now),
    });
    transaction.set(
      sheetRef(db, uid, id),
      newSheet(reading, sources, questions)
    );
    return id;
  });
}

/** With `ready`, it waits for Claude. Without it, a waiting one is taken back. */
export async function saveAnswers(
  db: Db,
  uid: string,
  id: string,
  answers: string[],
  ready: boolean,
  now: Date
): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const lesson = await transaction.get(lessonRef(db, uid, id));
    const sheet = await transaction.get(sheetRef(db, uid, id));
    if (!lesson.exists() || !sheet.exists()) throw new StudyError(GONE);
    if (lesson.data()!.status === 'done')
      throw new StudyError('This lesson is already done.');
    if (answers.length !== sheet.data()!.questions.length)
      throw new StudyError('Each question needs its own answer.');
    if (ready && answers.some((answer) => answer.trim() === ''))
      throw new StudyError('Answer every question first.');

    transaction.update(lessonRef(db, uid, id), {
      status: ready ? 'waiting' : 'todo',
    });
    transaction.update(sheetRef(db, uid, id), {
      answers,
      answeredAt: ready ? Timestamp.fromDate(now) : null,
    });
  });
}

/** What Claude thought of the answers. It is the only way to finish anything. */
export async function giveVerdict(
  db: Db,
  uid: string,
  id: string,
  { answeredAt, passed, feedback, review }: Verdict,
  today: string,
  now: Date
): Promise<VerdictResult> {
  const found = await getDoc(lessonRef(db, uid, id));
  if (!found.exists()) throw new StudyError(GONE);
  const { subjectId } = toLesson(id, found.data()!);
  // A transaction can't search. Reading these before is safe: a subject has
  // only one check or lesson open, so no other can finish meanwhile.
  const lessons = await lessonsOfSubject(db, uid, subjectId);

  return runTransaction(db, async (transaction) => {
    const lessonNow = await transaction.get(lessonRef(db, uid, id));
    const sheetNow = await transaction.get(sheetRef(db, uid, id));
    const subjectNow = await transaction.get(subjectRef(db, uid, subjectId));
    if (!lessonNow.exists() || !sheetNow.exists() || !subjectNow.exists())
      throw new StudyError(GONE);
    const lesson = toLesson(id, lessonNow.data()!);
    const subject = toSubject(subjectId, subjectNow.data()!);
    const { kind, step } = lesson;

    if (lesson.status !== 'waiting')
      throw new StudyError('This lesson has no answers waiting for a check.');
    if (toSheet(sheetNow.data()!).answeredAt !== answeredAt)
      throw new StudyError(
        'The answers changed after they were read. Read the lesson again.'
      );
    if (review && (kind !== 'lesson' || !passed))
      throw new StudyError('Only a lesson that is done can leave a review.');

    const done = kind === 'check' || passed;
    transaction.update(lessonRef(db, uid, id), {
      status: done ? 'done' : 'todo',
      doneDay: done ? today : null,
    });
    transaction.update(sheetRef(db, uid, id), { feedback });

    const steps = doneSteps(subject, lessons);
    const subjectDone =
      kind === 'lesson' && done && steps.add(step).size === subject.plan.length;
    if (kind === 'check')
      transaction.update(subjectRef(db, uid, subjectId), {
        status: passed ? 'known' : 'learning',
      });
    else if (subjectDone)
      transaction.update(subjectRef(db, uid, subjectId), { status: 'done' });

    let reviewId: string | null = null;
    if (review) {
      const ref = doc(lessonsRef(db, uid));
      reviewId = ref.id;
      transaction.set(ref, {
        subjectId,
        kind: 'review',
        title: `Review: ${lesson.title}`.slice(0, MAX_TITLE),
        minutes: review.minutes,
        step: null,
        status: 'todo',
        openDay: review.day,
        doneDay: null,
        createdAt: Timestamp.fromDate(now),
      });
      transaction.set(
        sheetRef(db, uid, reviewId),
        newSheet('', [], review.questions)
      );
    }
    return { kind, subjectId, done, subjectDone, reviewId };
  });
}

/** With its lessons. The XP that they gave stays. */
export async function deleteSubject(
  db: Db,
  uid: string,
  id: string
): Promise<void> {
  // One check, and at most 12 lessons with a review each: it fits in one batch
  const lessons = await lessonsOfSubject(db, uid, id);
  const batch = writeBatch(db);
  for (const lesson of lessons) {
    batch.delete(lessonRef(db, uid, lesson.id));
    batch.delete(sheetRef(db, uid, lesson.id));
  }
  batch.delete(subjectRef(db, uid, id));
  await batch.commit();
}
