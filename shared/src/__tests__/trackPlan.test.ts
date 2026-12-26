import { describe, expect, it } from 'vitest';
import { countStudyDays, planTrack } from '../trackPlan';

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const SATURDAY = '2026-12-26';
const MONDAY = '2026-12-28';

const book = {
  total: 600,
  done: 200,
  dueDay: '2027-01-14', // 20 days from SATURDAY, both included
  studyDays: EVERY_DAY,
  logDay: null as string | null,
  logAmount: 0,
};

describe('countStudyDays', () => {
  it.each([
    ['the same day', SATURDAY, SATURDAY, EVERY_DAY, 1],
    ['a past day', SATURDAY, '2026-12-25', EVERY_DAY, 0],
    ['a whole week', MONDAY, '2027-01-03', WEEKDAYS, 5],
    ['a week and a weekend', SATURDAY, '2027-01-03', WEEKDAYS, 5],
    ['a leap day', '2028-02-28', '2028-03-01', EVERY_DAY, 3],
    ['a far away day', SATURDAY, '9999-12-31', [0], 416_012],
  ])('%s', (_, from, to, days, expected) => {
    expect(countStudyDays(from, to, days)).toBe(expected);
  });
});

describe('planTrack', () => {
  it('splits what is left over the study days', () => {
    expect(planTrack(book, SATURDAY)).toEqual({
      status: 'study',
      daysLeft: 20,
      target: 20,
      logged: 0,
      left: 20,
    });
  });

  it('rounds up, so the last day is never bigger', () => {
    expect(planTrack({ ...book, done: 199 }, SATURDAY).target).toBe(21);
  });

  it("keeps today's target while today is logged", () => {
    const logged = { ...book, logDay: SATURDAY };
    expect(
      planTrack({ ...logged, done: 212, logAmount: 12 }, SATURDAY)
    ).toMatchObject({ target: 20, logged: 12, left: 8 });
    expect(
      planTrack({ ...logged, done: 230, logAmount: 30 }, SATURDAY)
    ).toMatchObject({ target: 20, logged: 30, left: 0 });
  });

  it('spreads a missed day over the next ones', () => {
    expect(planTrack(book, '2026-12-27').target).toBe(22); // 400 over 19 days
  });

  it("does not count yesterday's log as today's", () => {
    const yesterday = { ...book, logDay: '2026-12-25', logAmount: 50 };
    expect(planTrack(yesterday, SATURDAY)).toMatchObject({
      logged: 0,
      left: 20,
    });
  });

  it('rests on other weekdays', () => {
    const plan = planTrack({ ...book, studyDays: WEEKDAYS }, SATURDAY);
    expect(plan).toMatchObject({ status: 'rest', target: 0, left: 0 });
  });

  it('asks for everything when no study day is left before the due day', () => {
    const sunday = { ...book, studyDays: WEEKDAYS, dueDay: '2026-12-27' };
    expect(planTrack(sunday, SATURDAY)).toMatchObject({
      status: 'study',
      target: 400,
    });
  });

  it('asks for everything after the due day', () => {
    const late = { ...book, studyDays: WEEKDAYS, dueDay: '2026-12-25' };
    expect(planTrack(late, SATURDAY)).toMatchObject({
      status: 'late',
      target: 400,
    });
  });

  it('has nothing left when finished, even if it is late', () => {
    const finished = { ...book, done: 600, dueDay: '2026-12-01' };
    expect(planTrack(finished, SATURDAY)).toMatchObject({
      status: 'finished',
      left: 0,
    });
  });
});
