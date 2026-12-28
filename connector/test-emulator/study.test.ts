import { randomUUID } from 'node:crypto';
import type { Db } from '@afk/shared';
import { deleteSubject, getLesson, saveAnswers } from '@afk/shared/study';
import { choosePartner, getTeam } from '@afk/shared/team';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { dbFor } from '../src/firebase';
import { handleMcp } from '../src/mcp';

const env = {
  USE_EMULATORS: 'true',
  FIREBASE_API_KEY: 'demo',
  FIREBASE_PROJECT_ID: 'demo-astro-focus-kit',
};
const TODAY = '2026-12-28';
const PLAN = ['First', 'Second', 'Third'];
const READING = 'Begin with what would hurt the most.';
const questions = [{ ask: 'Why?' }, { ask: 'Show it', code: true }];
const base64 = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

let clock: number;
let uid: string;
let client: Client;

/** The emulator accepts a token that isn't signed. */
const asUser = <T>(work: (db: Db, uid: string) => Promise<T>) => {
  const idToken = `${base64({ alg: 'none' })}.${base64({
    sub: uid,
    user_id: uid,
    aud: env.FIREBASE_PROJECT_ID,
    iss: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
    iat: 1,
    exp: 9_999_999_999,
  })}.`;
  return work(dbFor(env, { uid, idToken }), uid);
};
const now = () => new Date((clock += 1000));

beforeEach(async () => {
  clock = +new Date(`${TODAY}T15:00:00Z`);
  uid = randomUUID();
  const deps = { timeZone: 'America/Sao_Paulo', now, withUser: asUser };
  const url = new URL('https://connector.example/mcp');
  const transport = new StreamableHTTPClientTransport(url, {
    fetch: (input, init) => handleMcp(new Request(input, init), deps),
  });
  client = new Client({ name: 'test', version: '1' });
  await client.connect(transport);
});

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const [{ text }] = result.content as { text: string }[];
  return { failed: !!result.isError, text };
}
async function ok(name: string, args?: Record<string, unknown>) {
  const { failed, text } = await call(name, args);
  expect(failed, text).toBe(false);
  return JSON.parse(text);
}
async function refused(name: string, args?: Record<string, unknown>) {
  const { failed, text } = await call(name, args);
  expect(failed, text).toBe(true);
  return text;
}

const addSubject = async (): Promise<string> =>
  (await ok('add_study_subject', { name: 'Testing' })).id;
const addLesson = async (subject_id: string, kind = 'lesson') =>
  (
    await ok('add_study_lesson', {
      subject_id,
      kind,
      minutes: 10,
      questions,
      ...(kind === 'lesson' && {
        reading: READING,
        sources: [{ title: 'A book', url: 'https://a.example/book' }],
      }),
    })
  ).id as string;
/** What the page does. */
const answer = (id: string) =>
  asUser((db, me) =>
    saveAnswers(db, me, id, ['Because', 'x = 1'], true, now())
  );
/** Reads the lesson first, as Claude has to. */
async function feedback(lesson_id: string, args: Record<string, unknown>) {
  const { answered_at } = await ok('read_study', { lesson_id });
  return { lesson_id, answered_at, right: 'The reason', ...args };
}
const give = async (id: string, args: Record<string, unknown>) =>
  ok('give_study_feedback', await feedback(id, args));

/** A subject that is being learned, with its plan. */
async function start() {
  const subject = await addSubject();
  const check = await addLesson(subject, 'check');
  await answer(check);
  await give(check, { known: false });
  await ok('plan_study_subject', { subject_id: subject, lessons: PLAN });
  return subject;
}

it('goes through the whole path', async () => {
  await asUser((db, me) => choosePartner(db, me, 'monaut'));
  await ok('set_study_profile', {
    role: 'My first role leading a team',
    week_minutes: 120,
    language: 'English',
  });
  const subject = await start();
  const first = await addLesson(subject);
  await answer(first);
  expect(await give(first, { passed: true })).toMatchObject({
    done: true,
    subjectDone: false,
    partner: { name: 'Monaut', xp: 20, level: 5, leveledUp: false },
  });
  const second = await addLesson(subject);
  await answer(second);
  await give(second, { passed: true });
  const third = await addLesson(subject);
  await answer(third);
  expect(await give(third, { passed: true })).toMatchObject({
    subjectDone: true,
    partner: { name: 'Monaut', xp: 220, level: 7, leveledUp: true },
  });
  expect((await asUser(getTeam))?.xp).toEqual({ monaut: 260 });
}, 20_000);

it('gives nothing for a check or a try that needs more', async () => {
  await asUser((db, me) => choosePartner(db, me, 'monaut'));
  const subject = await start();
  const id = await addLesson(subject);
  await answer(id);
  const result = await give(id, { passed: false, missing: 'The limits' });
  expect(result).toMatchObject({ done: false });
  expect(result.partner).toBeUndefined();
  expect((await asUser(getTeam))?.xp).toEqual({});
});

it('reads what there is, and the texts of one lesson', async () => {
  expect(await ok('read_study')).toEqual({ profile: null, subjects: [] });
  const subject = await start();
  const planned = await ok('read_study');
  expect(planned.subjects[0]).toMatchObject({
    id: subject,
    status: 'learning',
    plan: PLAN,
    progress: { done: 0, total: 3 },
    next: 'Write the lesson "First"',
  });
  const id = await addLesson(subject);
  await answer(id);
  const { text } = await call('read_study');
  expect(text).not.toContain(READING);
  const [{ lessons, next }] = JSON.parse(text).subjects;
  expect(lessons).toContainEqual({
    id,
    kind: 'lesson',
    title: 'First',
    status: 'waiting',
    openDay: TODAY,
  });
  expect(next).toBe('Check the answers of "First"');
  expect(await ok('read_study', { lesson_id: id })).toMatchObject({
    title: 'First',
    status: 'waiting',
    reading: READING,
    questions: [
      { ask: 'Why?', code: false, answer: 'Because' },
      { ask: 'Show it', code: true, answer: 'x = 1' },
    ],
    answered_at: expect.any(Number),
    feedback: null,
  });
  expect(await refused('read_study', { lesson_id: 'gone' })).toContain('gone');
});

it('says what comes next', async () => {
  const next = async () => (await ok('read_study')).subjects[0].next;
  const subject = await addSubject();
  expect(await next()).toBe('Write the starting check');
  const check = await addLesson(subject, 'check');
  expect(await next()).toBe('The user answers "Starting check: Testing"');
  await answer(check);
  await give(check, { known: false });
  expect(await next()).toBe('Plan the lessons');
});

it('keeps what is not given in the profile', async () => {
  expect(await refused('set_study_profile', { gaps: 'All' })).toContain('role');
  await ok('set_study_profile', {
    role: 'Lead',
    week_minutes: 60,
    language: 'English',
  });
  await ok('set_study_profile', { gaps: 'Estimating' });
  expect((await ok('read_study')).profile).toEqual({
    role: 'Lead',
    expectations: '',
    gaps: 'Estimating',
    weekMinutes: 60,
    language: 'English',
  });
});

it('adds a subject once', async () => {
  const { id } = await ok('add_study_subject', { name: 'Estimação' });
  expect(await ok('add_study_subject', { name: ' estimacao' })).toMatchObject({
    id,
    alreadyThere: true,
  });
  expect((await ok('read_study')).subjects).toHaveLength(1);
});

it('leaves a review for another day', async () => {
  const subject = await start();
  const id = await addLesson(subject);
  await answer(id);
  const review = (day: string) => ({
    passed: true,
    review: { day, minutes: 3, questions: [{ ask: 'And now?' }] },
  });
  for (const day of ['2026-12-28', '2026-12-29', '2027-01-28'])
    expect(
      await refused('give_study_feedback', await feedback(id, review(day)))
    ).toContain('2 to 30 days');
  const { reviewId } = await give(id, review('2026-12-30'));
  expect(await ok('read_study', { lesson_id: reviewId })).toMatchObject({
    kind: 'review',
    openDay: '2026-12-30',
    questions: [{ ask: 'And now?', code: false, answer: '' }],
  });
});

describe('feedback', () => {
  it('needs the right word for the kind', async () => {
    const subject = await addSubject();
    const check = await addLesson(subject, 'check');
    await answer(check);
    for (const wrong of [{ passed: true }, {}, { known: true, passed: true }])
      expect(
        await refused('give_study_feedback', await feedback(check, wrong))
      ).toContain('known');
    await give(check, { known: true });
    await ok('plan_study_subject', { subject_id: subject, lessons: PLAN });
    const id = await addLesson(subject);
    await answer(id);
    expect(
      await refused('give_study_feedback', await feedback(id, { known: true }))
    ).toContain('passed');
  });

  it('is refused when the answers changed', async () => {
    const check = await addLesson(await addSubject(), 'check');
    await answer(check);
    const old = await feedback(check, { known: true });
    await answer(check);
    expect(await refused('give_study_feedback', old)).toContain('Read');
  });

  it('says when the lesson is gone', async () => {
    const subject = await addSubject();
    const check = await addLesson(subject, 'check');
    await answer(check);
    const args = await feedback(check, { known: true });
    await asUser((db, me) => deleteSubject(db, me, subject));
    expect(await refused('give_study_feedback', args)).toContain("isn't here");
    expect(await asUser((db, me) => getLesson(db, me, check))).toBeNull();
    expect((await ok('read_study')).subjects).toEqual([]);
  });
});

it('passes on why something was refused', async () => {
  const subject = await addSubject();
  const lessons = { subject_id: subject, lessons: PLAN };
  expect(await refused('plan_study_subject', lessons)).toContain('check');
  expect(
    await refused('add_study_lesson', {
      subject_id: subject,
      kind: 'lesson',
      minutes: 10,
      reading: READING,
      questions,
    })
  ).toContain('Plan it first');
});
