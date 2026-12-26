import { describe, expect, it } from 'vitest';
import { decide, isStale } from '../blocking';
import type { Snapshot } from '../types';

const now = new Date(2026, 11, 25, 15, 0, 0);
const yt = 'https://youtube.com/';
const base: Snapshot = {
  day: '2026-12-25',
  fetchedAt: +now,
  sites: { yt: 'youtube.com' },
  tasksTotal: 2,
  tasksDone: 1,
  procrastinationMinutes: 20,
  procrastinatingUntil: null,
};

describe('decide', () => {
  it('blocks a listed site while a task is unfinished', () => {
    expect(decide(yt, base, now)).toEqual({ action: 'block', siteId: 'yt' });
  });

  it.each<[string, Snapshot | null]>([
    ['all tasks are done', { ...base, tasksDone: 2 }],
    ['there are no tasks', { ...base, tasksTotal: 0, tasksDone: 0 }],
    [
      'procrastination time is left',
      { ...base, procrastinatingUntil: +now + 1 },
    ],
    ['the snapshot is from another day', { ...base, day: '2026-12-24' }],
    ['there is no snapshot', null],
  ])('allows when %s', (_, snapshot) => {
    expect(decide(yt, snapshot, now)).toEqual({ action: 'allow' });
  });

  it('allows a site that is not listed', () => {
    expect(decide('https://example.com', base, now)).toEqual({
      action: 'allow',
    });
  });

  it('blocks again at the moment procrastination time ends', () => {
    expect(decide(yt, { ...base, procrastinatingUntil: +now }, now)).toEqual({
      action: 'block',
      siteId: 'yt',
    });
  });
});

describe('isStale', () => {
  it.each<[string, Snapshot | null, boolean]>([
    ['older than 5 minutes', { ...base, fetchedAt: +now - 300_001 }, true],
    ['younger than 5 minutes', { ...base, fetchedAt: +now - 299_999 }, false],
    ['from another day', { ...base, day: '2026-12-24' }, true],
    ['missing', null, true],
  ])('%s', (_, snapshot, expected) => {
    expect(isStale(snapshot, now)).toBe(expected);
  });
});
