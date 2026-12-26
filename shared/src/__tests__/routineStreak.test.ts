import { describe, expect, it } from 'vitest';
import { isRoutineDay, routineStreak } from '../routineStreak';

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const SATURDAY = '2026-12-26';

describe('isRoutineDay', () => {
  it.each([
    [SATURDAY, [6], true],
    [SATURDAY, [1, 2, 3, 4, 5], false],
    ['2026-12-27', [0], true],
  ])('%s with %j is %s', (day, days, expected) => {
    expect(isRoutineDay({ days }, day)).toBe(expected);
  });
});

describe('routineStreak', () => {
  it.each<[string, number[], string[], number]>([
    ['nothing done', EVERY_DAY, [], 0],
    ['only today', EVERY_DAY, ['2026-12-26'], 1],
    ['today not done yet', EVERY_DAY, ['2026-12-24', '2026-12-25'], 2],
    ['yesterday missed', EVERY_DAY, ['2026-12-24', '2026-12-26'], 1],
    ['out of order', EVERY_DAY, ['2026-12-26', '2026-12-24', '2026-12-25'], 3],
    [
      'rest days between',
      [1, 4],
      ['2026-12-17', '2026-12-21', '2026-12-24'],
      3,
    ],
    ['a missed Monday', [1, 4], ['2026-12-17', '2026-12-24'], 1],
    ['a day that is no longer chosen', [4], ['2026-12-23', '2026-12-24'], 1],
    ['a future day', EVERY_DAY, ['2026-12-26', '2026-12-27'], 1],
  ])('%s', (_, days, doneDays, expected) => {
    expect(routineStreak({ days, doneDays }, SATURDAY)).toBe(expected);
  });

  it('goes on across a new year', () => {
    const doneDays = ['2026-12-30', '2026-12-31', '2027-01-01'];
    expect(routineStreak({ days: EVERY_DAY, doneDays }, '2027-01-01')).toBe(3);
  });
});
