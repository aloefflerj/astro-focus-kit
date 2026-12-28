import { expect, it } from 'vitest';
import { levelOf, metToday } from '../team';
import type { Track } from '../types';

it.each([
  [0, 5, 0, 91],
  [90, 5, 90, 91],
  [91, 6, 0, 127],
  [875, 10, 0, 331], // 125 at the start, and 10³ = 1000
  [100 ** 3 - 126, 99, 29700, 29701],
  [100 ** 3 - 125, 100, 1, 1],
  [9_000_000, 100, 1, 1],
])('puts %i XP on level %i', (earned, level, into, size) => {
  expect(levelOf(earned)).toEqual({ level, into, size });
});

const track = (changes: Partial<Track>): Track => ({
  id: 'k',
  name: 'Book',
  unit: 'pages',
  total: 100,
  done: 50,
  dueDay: '2026-12-31',
  studyDays: [0, 1, 2, 3, 4, 5, 6],
  weekTarget: null,
  logDay: '2026-12-27',
  logAmount: 0,
  weekAmount: 0,
  ...changes,
});

it.each([
  ['nothing logged', {}, false],
  ['less than the day needs', { logAmount: 5 }, false],
  ['the whole share', { logAmount: 15 }, true],
  ['logged on another day', { logAmount: 50, logDay: '2026-12-26' }, false],
  ['extra on a day off', { logAmount: 1, studyDays: [1] }, true],
  ['the end of it', { logAmount: 1, done: 100 }, true],
  ['a little of the week', { logAmount: 1, weekTarget: 10 }, true],
])('knows if the study target was met: %s', (_, changes, met) => {
  expect(metToday(track(changes), '2026-12-27')).toBe(met);
});
