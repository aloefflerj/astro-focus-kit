import { describe, expect, it } from 'vitest';
import cases from '../../test-cases/plan.json';
import { isRoutineDay, routineStreak } from '../routineStreak';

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
