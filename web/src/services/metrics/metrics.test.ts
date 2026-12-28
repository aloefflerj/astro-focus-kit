import type { Reason, Routine, Task } from '@afk/shared';
import { expect, it } from 'vitest';
import { hours, peak, routineWeeks, sky, topSites, weekSummary } from './metrics';

// A Wednesday
const TODAY = '2026-12-30';

const at = (day: string, hour: number) => +new Date(`${day}T${String(hour).padStart(2, '0')}:30`);
const task = (day: string, hour: number | null = 10): Task => ({
    id: `${day}-${hour}`,
    order: 0,
    status: hour === null ? 'onCourse' : 'done',
    day,
    title: 'x',
    description: '',
    type: 'binary',
    urgent: false,
    important: false,
    conclusionDate: hour === null ? null : at(day, hour),
});
const routine = (name: string, changes: Partial<Routine> = {}): Routine => ({
    id: name,
    name,
    time: '',
    days: [0, 1, 2, 3, 4, 5, 6],
    monthly: null,
    doneDays: [],
    ...changes,
});
const reason = (day: string, hour: number, siteUrl = 'youtube.com'): Reason => ({
    id: `${day}-${hour}`,
    content: 'x',
    siteId: 's',
    siteUrl,
    createdAt: at(day, hour),
});

it('has a star for each day, from a Sunday up to today', () => {
    const stars = sky([], [], [], TODAY, 2);
    expect(stars.map(({ day }) => day)).toEqual([
        '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25',
        '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30',
    ]);
    expect(stars.every(({ level }) => level === 0)).toBe(true);
});

it('shines more on the days with more finished', () => {
    const stars = sky(
        [task('2026-12-27'), task('2026-12-28'), task('2026-12-28', 11), task('2026-12-29', null)],
        [routine('a', { doneDays: ['2026-12-28', '2026-12-30'] })],
        [{ id: 'therapy', checkable: true, doneDays: ['2026-12-29'] }],
        TODAY,
        1
    );
    expect(stars).toEqual([
        { day: '2026-12-27', tasks: 1, routines: 0, events: 0, level: 1 },
        { day: '2026-12-28', tasks: 2, routines: 1, events: 0, level: 3 },
        { day: '2026-12-29', tasks: 0, routines: 0, events: 1, level: 1 },
        { day: '2026-12-30', tasks: 0, routines: 1, events: 0, level: 1 },
    ]);
});

it('compares the week with the same days of the last one', () => {
    const { tasks, gaveIn } = weekSummary(
        [
            // Ticked late, it counts on its own day
            { ...task('2026-12-26'), conclusionDate: at('2026-12-27', 9) },
            task('2026-12-27'),
            task('2026-12-30'),
            task('2026-12-23'),
            task('2026-12-24'),
        ],
        [],
        [reason('2026-12-28', 23), reason('2026-12-19', 9), reason('2026-12-20', 0)],
        TODAY
    );
    expect(tasks).toEqual({ now: 2, before: 1 });
    expect(gaveIn).toEqual({ now: 1, before: 1 });
});

it('counts a routine from its first day, and today only once it is done', () => {
    const doneDays = ['2026-12-27', '2026-12-29'];
    const { routines, streak } = weekSummary([], [routine('Water', { doneDays })], [], TODAY);
    expect(routines).toEqual({ now: 67, before: null });
    expect(streak).toBeNull();

    const [water] = routineWeeks([routine('Water', { doneDays })], TODAY);
    expect(water.days).toHaveLength(28);
    expect(water.days.slice(-5).map(({ kept }) => kept)).toEqual([null, true, false, true, null]);
    expect(water.percentage).toBe(67);
});

it('leaves other weekdays out, unless it was done on them', () => {
    const doneDays = ['2026-12-22', '2026-12-26', '2026-12-29'];
    const [plan] = routineWeeks([routine('Plan', { days: [2], doneDays })], TODAY);
    expect(plan.days.filter(({ kept }) => kept !== null).map(({ day }) => day)).toEqual(doneDays);
    expect(plan.percentage).toBe(100);
});

it('leaves monthly routines out, and finds the longest streak', () => {
    const three = ['2026-12-27', '2026-12-28', '2026-12-29'];
    const all = [
        routine('Rent', { monthly: { day: 5, from: '2020-01-01' }, doneDays: three }),
        routine('Water', { doneDays: three.slice(1) }),
        routine('Exercise', { doneDays: three }),
        routine('New'),
    ];
    expect(weekSummary([], all, [], TODAY).streak).toEqual({ name: 'Exercise', count: 3 });
    const weeks = routineWeeks(all, TODAY);
    expect(weeks.map(({ name }) => name)).toEqual(['Water', 'Exercise', 'New']);
    expect(weeks[2].percentage).toBeNull();
});

it('puts both on the same hours, and waits for enough to name one', () => {
    const tasks = [0, 10, 10, 23].map(hour => task(TODAY, hour));
    const reasons = [15, 15, 9, 15, 20].map(hour => reason(TODAY, hour));
    const all = hours([...tasks, task(TODAY, null)], reasons);
    expect(all).toHaveLength(24);
    expect([all[0], all[10], all[23], all[15]]).toEqual([
        { finished: 1, gaveIn: 0 },
        { finished: 2, gaveIn: 0 },
        { finished: 1, gaveIn: 0 },
        { finished: 0, gaveIn: 3 },
    ]);
    expect(peak(all, 'finished')).toBeNull();
    expect(peak(all, 'gaveIn')).toBe(15);
});

it('adds up the same site written in different ways', () => {
    const urls = ['https://www.youtube.com/', 'youtube.com', 'reddit.com', 'not a site'];
    expect(topSites(urls.map((url, i) => reason(TODAY, i, url)), 2)).toEqual([
        { site: 'youtube.com', times: 2 },
        { site: 'not a site', times: 1 },
    ]);
});
