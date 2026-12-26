import { describe, expect, it } from 'vitest';
import cases from '../../test-cases/plan.json';
import { countStudyDays, planTrack } from '../trackPlan';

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
