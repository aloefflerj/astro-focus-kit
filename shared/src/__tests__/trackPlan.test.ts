import { describe, expect, it } from 'vitest';
import cases from '../../test-cases/plan.json';
import { countStudyDays, planTrack, weeklyPace } from '../trackPlan';

// The desktop wizard runs the same cases against its own Python version
describe('countStudyDays', () => {
  it.each(cases.countStudyDays)('$name', (c) => {
    expect(countStudyDays(c.from, c.to, c.studyDays)).toBe(c.expected);
  });
});

describe('planTrack', () => {
  it.each(cases.planTrack)('$name', ({ track, today, expected }) => {
    expect(planTrack(track, today)).toMatchObject(expected);
  });
});

describe('weeklyPace', () => {
  const track = {
    total: 151,
    done: 20,
    dueDay: '2027-04-30',
    studyDays: [1],
    weekTarget: 10,
    logDay: null,
    logAmount: 0,
  };
  const MONDAY = '2026-12-28';

  it('ends on the Sunday of its last week', () => {
    expect(weeklyPace(track, MONDAY)).toEqual({
      ends: '2027-04-04',
      late: false,
      needed: 8,
    });
  });

  it('stays the same while the week is being done', () => {
    const logged = { ...track, done: 26, logDay: MONDAY, logAmount: 6 };
    expect(weeklyPace(logged, '2026-12-31')).toEqual(weeklyPace(track, MONDAY));
  });

  it('ends on the due day when that is in the last week', () => {
    // 8 a week take 17 weeks, up to the one of 26 April
    const pace = weeklyPace({ ...track, weekTarget: 8 }, MONDAY);
    expect(pace).toEqual({ ends: '2027-04-25', late: false, needed: 8 });
    const tight = { ...track, weekTarget: 8, dueDay: '2027-04-23' };
    expect(weeklyPace(tight, MONDAY)).toMatchObject({
      ends: '2027-04-23',
      late: false,
    });
  });

  it('says when it ends too late', () => {
    const slow = { ...track, weekTarget: 5 };
    expect(weeklyPace(slow, MONDAY)).toMatchObject({ late: true, needed: 8 });
  });

  it('works when the due day has passed', () => {
    const past = { ...track, dueDay: '2026-12-01' };
    expect(weeklyPace(past, MONDAY)).toMatchObject({ late: true, needed: 131 });
  });

  it('has nothing to say when it is finished or planned per day', () => {
    expect(weeklyPace({ ...track, done: 151 }, MONDAY)).toBeNull();
    expect(weeklyPace({ ...track, weekTarget: null }, MONDAY)).toBeNull();
  });
});
