import { expect, it } from 'vitest';
import { reorder } from '../reorder';
import type { Task } from '../types';

const task = (id: string, day: string, order: number): Task => ({
  id,
  day,
  order,
  title: id,
  description: '',
  type: 'binary',
  status: 'onCourse',
  urgent: false,
  important: false,
  conclusionDate: null,
});

const D1 = '2026-12-21';
const D2 = '2026-12-22';
const tasks = [
  task('a', D1, 0),
  task('b', D1, 1),
  task('c', D1, 2),
  task('x', D2, 0),
  task('y', D2, 1),
];

it('moves a task within a day', () => {
  expect(reorder(tasks, 'c', D1, 0)).toEqual([
    { id: 'c', day: D1, order: 0 },
    { id: 'a', day: D1, order: 1 },
    { id: 'b', day: D1, order: 2 },
  ]);
});

it('moves a task down within a day', () => {
  expect(reorder(tasks, 'a', D1, 2)).toEqual([
    { id: 'b', day: D1, order: 0 },
    { id: 'c', day: D1, order: 1 },
    { id: 'a', day: D1, order: 2 },
  ]);
});

it('moves a task to another day and renumbers both days', () => {
  expect(reorder(tasks, 'a', D2, 1)).toEqual([
    { id: 'b', day: D1, order: 0 },
    { id: 'c', day: D1, order: 1 },
    { id: 'a', day: D2, order: 1 },
    { id: 'y', day: D2, order: 2 },
  ]);
});

it('moves a task to an empty day', () => {
  expect(reorder([task('a', D1, 0)], 'a', D2, 0)).toEqual([
    { id: 'a', day: D2, order: 0 },
  ]);
});

it('returns nothing when the task is dropped where it was', () => {
  expect(reorder(tasks, 'a', D1, 0)).toEqual([]);
});

it('closes gaps left by deleted tasks', () => {
  const gaps = [task('a', D1, 0), task('b', D1, 2), task('c', D1, 5)];
  expect(reorder(gaps, 'c', D1, 1)).toEqual([{ id: 'c', day: D1, order: 1 }]);
});

it('returns nothing for an unknown task', () => {
  expect(reorder(tasks, 'zzz', D1, 0)).toEqual([]);
});
