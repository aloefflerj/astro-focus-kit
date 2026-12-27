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
  focusUntil: null,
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

  it.each<[string, Partial<Snapshot>]>([
    ['all tasks are done', { tasksDone: 2 }],
    ['there are no tasks', { tasksTotal: 0, tasksDone: 0 }],
    ['it began before midnight', { day: '2026-12-24' }],
  ])('blocks during focus when %s', (_, change) => {
    const snapshot = { ...base, ...change, focusUntil: +now + 1 };
    expect(decide(yt, snapshot, now).action).toBe('block');
    expect(decide('https://example.com', snapshot, now).action).toBe('allow');
    expect(decide(yt, { ...snapshot, focusUntil: +now }, now).action).toBe(
      'allow'
    );
  });

  it('allows a break with a reason during focus', () => {
    const until = +now + 1;
    const snapshot = {
      ...base,
      focusUntil: until,
      procrastinatingUntil: until,
    };
    expect(decide(yt, snapshot, now).action).toBe('allow');
  });

  it('understands a copy from before focus existed', () => {
    const old: Partial<Snapshot> = { ...base, tasksDone: 2 };
    delete old.focusUntil;
    expect(decide(yt, old as Snapshot, now).action).toBe('allow');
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
