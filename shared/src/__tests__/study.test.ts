import { describe, expect, it } from 'vitest';
import {
  nextStep,
  openNow,
  progressOf,
  type Lesson,
  type Subject,
} from '../study';

const TODAY = '2026-12-28';
const subject: Subject = {
  id: 's1',
  name: 'Testing',
  why: '',
  status: 'learning',
  plan: ['First', 'Second', 'Third'],
  createdAt: 0,
};
const lesson = (change: Partial<Lesson>): Lesson => ({
  id: 'l1',
  subjectId: 's1',
  kind: 'lesson',
  title: 'First',
  minutes: 10,
  step: 0,
  status: 'todo',
  openDay: TODAY,
  doneDay: null,
  createdAt: 0,
  ...change,
});
const done = { status: 'done', doneDay: TODAY } as const;
const review = { kind: 'review', step: null } as const;

it('counts only the planned lessons of the subject', () => {
  const lessons = [
    lesson(done),
    lesson({ ...review, ...done }),
    lesson({ ...done, subjectId: 's2', step: 1 }),
    lesson({ step: 1 }),
  ];
  expect(progressOf(subject, lessons)).toEqual({ done: 1, total: 3 });
});

it('shows what can be done now, the oldest first', () => {
  const lessons = [
    lesson({ id: 'new', createdAt: 5 }),
    lesson({ id: 'waiting', status: 'waiting' }),
    lesson({ id: 'done', ...done }),
    lesson({ id: 'tomorrow', ...review, openDay: '2026-12-29' }),
    lesson({ id: 'last week', ...review, openDay: '2026-12-21', createdAt: 1 }),
  ];
  expect(openNow(lessons, TODAY).map(({ id }) => id)).toEqual([
    'last week',
    'new',
  ]);
});

describe('the next step to write', () => {
  it('is the first one, then the one after what is done', () => {
    expect(nextStep(subject, [])).toBe(0);
    expect(nextStep(subject, [lesson(done)])).toBe(1);
  });

  it('waits for the lesson that is open, but not for a review', () => {
    expect(nextStep(subject, [lesson({})])).toBeNull();
    expect(nextStep(subject, [lesson({ status: 'waiting' })])).toBeNull();
    expect(nextStep(subject, [lesson(done), lesson(review)])).toBe(1);
  });

  it('is none without a plan, or at its end', () => {
    expect(nextStep({ ...subject, plan: [] }, [])).toBeNull();
    const all = [0, 1, 2].map((step) => lesson({ ...done, step }));
    expect(nextStep(subject, all)).toBeNull();
  });
});
