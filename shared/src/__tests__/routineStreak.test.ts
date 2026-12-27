import { describe, expect, it } from 'vitest';
import cases from '../../test-cases/plan.json';
import { isRoutineDay, monthsDone, routineStreak } from '../routineStreak';

// The desktop wizard runs the same cases against its own Python version
describe('isRoutineDay', () => {
  it.each(cases.isRoutineDay)('$name', (c) => {
    expect(isRoutineDay(c, c.day)).toBe(c.expected);
  });
});

describe('routineStreak', () => {
  it.each(cases.routineStreak)('$name', (c) => {
    expect(routineStreak(c, c.today)).toBe(c.expected);
  });
});

describe('monthsDone', () => {
  const doneDays = ['2026-12-31', '2027-01-24', '2027-01-30', '2028-01-03'];
  const monthly = { day: 24, from: '2026-12-26' };

  it('counts each turn of the year once, by when it starts', () => {
    // The last one was the turn of December 2027
    expect(monthsDone({ days: [], doneDays, monthly }, 2027)).toEqual({
      done: 2,
      total: 12,
    });
  });

  it('leaves out the turns before it became monthly', () => {
    const later = { ...monthly, from: '2027-06-25' };
    expect(monthsDone({ days: [], doneDays, monthly: later }, 2027)).toEqual({
      done: 1,
      total: 6,
    });
  });

  it('has none when it comes back on weekdays', () => {
    expect(monthsDone({ days: [1], doneDays, monthly: null }, 2027)).toEqual({
      done: 0,
      total: 0,
    });
  });
});
