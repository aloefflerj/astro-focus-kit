import type { Reason, Routine, Task } from '@afk/shared';
import type { Appointment } from '@afk/shared/appointments';
import type { Lesson } from '@afk/shared/study';
import { describe, expect, it } from 'vitest';
import { journalWeek, JournalData, weekFrom, weekTitle } from './week';

// A Wednesday. Its week starts on Sunday the 27th.
const TODAY = '2026-12-30';
const THIS = '2026-12-27';
const LAST = '2026-12-20';

let ids = 0;
const task = (day: string, title = 'x', done = true): Task => ({
    id: `${ids++}`,
    order: 0,
    status: done ? 'done' : 'onCourse',
    day,
    title,
    description: '',
    type: 'binary',
    urgent: false,
    important: false,
    conclusionDate: null,
});
const tasks = (day: string, count: number) =>
    Array.from({ length: count }, () => task(day));
const lesson = (doneDay: string | null, title = 'Risk'): Lesson => ({
    id: `${ids++}`,
    subjectId: 's',
    kind: 'lesson',
    title,
    minutes: 10,
    step: 0,
    status: doneDay ? 'done' : 'todo',
    openDay: LAST,
    doneDay,
    createdAt: 0,
});
const routine = (doneDays: string[]): Routine => ({
    id: `${ids++}`,
    name: 'Water',
    time: '',
    days: [0, 1, 2, 3, 4, 5, 6],
    monthly: null,
    doneDays,
});
const event = (doneDays: string[]): Appointment => ({
    id: `${ids++}`,
    checkable: true,
    doneDays,
});
const week = (data: Partial<JournalData>, start = THIS) =>
    journalWeek(
        { tasks: [], lessons: [], routines: [], reasons: [], appointments: [], ...data },
        start,
        TODAY
    );

describe('the week of an address', () => {
    it.each([
        [null, THIS],
        ['2026-12-27', THIS],
        ['2026-12-30', THIS],
        ['2026-12-26', LAST],
        ['2027-01-02', THIS], // later in this week
        ['2027-01-03', THIS], // not here yet
        ['2026-02-30', THIS],
        ['tomorrow', THIS],
        ['2024-01-01', '2023-12-31'],
    ])('%s is %s', (param, start) => {
        expect(weekFrom(param, TODAY)).toBe(start);
    });
});

it('has the year only when it is needed', () => {
    expect(weekTitle(LAST, TODAY)).toBe('20 – 26 December');
    expect(weekTitle('2026-11-29', TODAY)).toBe('29 November – 5 December');
    expect(weekTitle(THIS, TODAY)).toBe('27 December 2026 – 2 January 2027');
    expect(weekTitle('2025-03-02', TODAY)).toBe('2 – 8 March 2025');
});

describe('the headline', () => {
    it.each([
        [{ tasks: tasks(THIS, 1) }, '1 task done'],
        [{ tasks: tasks(THIS, 12), lessons: [lesson(THIS), lesson(TODAY)] }, '12 tasks and 2 lessons done'],
        [
            { tasks: tasks(THIS, 2), lessons: [lesson(THIS)], appointments: [event([THIS])] },
            '2 tasks, 1 lesson and 1 event done',
        ],
        [{ routines: [routine([THIS, '2026-12-28'])] }, 'Routines kept 2 times'],
        [{ routines: [routine([THIS])] }, 'A routine kept once'],
        [{ tasks: [task(THIS, 'x', false)], lessons: [lesson(null)] }, 'A quiet week'],
    ])('%#: %s', (data, headline) => {
        expect(week(data).headline).toBe(headline);
    });

    it('compares with the same days of the week before', () => {
        const compared = [
            ...tasks('2026-12-21', 2),
            ...tasks('2026-12-26', 5), // after a Wednesday
        ];
        expect(week({ tasks: [...compared, ...tasks(TODAY, 3)] }).note).toBe(
            '1 more task than the week before, by the same day.'
        );
        expect(week({ tasks: [...compared, ...tasks(TODAY, 2)] }).note).toBe(
            'As many tasks as the week before, by the same day.'
        );
    });

    it('compares a week that ended with all of the one before', () => {
        const all = [...tasks('2026-12-19', 4), ...tasks('2026-12-26', 1)];
        expect(week({ tasks: all }, LAST).note).toBe(
            '3 fewer tasks than the week before.'
        );
        expect(week({}, LAST).note).toBe('');
    });
});

it('has what was finished on each day', () => {
    const { finished } = week({
        tasks: [
            task('2026-12-28', 'Paint'),
            task('2026-12-27', 'Read'),
            task('2026-12-27', 'Open', false),
            task('2026-12-26', 'Before'),
            ...tasks('2026-12-29', 10),
        ],
        appointments: [event(['2026-12-28', '2026-12-30', '2026-12-20'])],
    });
    expect(finished.map(({ day, events, more }) => [day, events, more])).toEqual([
        ['2026-12-27', 0, 0],
        ['2026-12-28', 1, 0],
        ['2026-12-29', 0, 2],
        ['2026-12-30', 1, 0],
    ]);
    expect(finished[1].tasks.map(({ title }) => title)).toEqual(['Paint']);
    expect(finished[2].tasks).toHaveLength(8);
});

it('has what is still open, but not what is for the days to come', () => {
    const all = [
        task(THIS, 'Old', false),
        task(TODAY, 'Now', false),
        task('2026-12-31', 'Later', false),
        task('2026-12-26', 'Last week', false),
    ];
    expect(week({ tasks: all }).open.map(({ title }) => title)).toEqual(['Old', 'Now']);
    expect(week({ tasks: all }, LAST).open.map(({ title }) => title)).toEqual(['Last week']);
});

it('has the lessons, the routines and the reasons of that week', () => {
    const reason = (day: string, content: string): Reason => ({
        id: content,
        content,
        siteId: 's',
        siteUrl: 'https://www.site.example/page',
        createdAt: +new Date(`${day}T23:30`),
    });
    const data = {
        lessons: [lesson(LAST, 'Before'), lesson(THIS, 'Now'), lesson(null)],
        routines: [routine([LAST, THIS, '2026-12-28'])],
        reasons: [reason('2026-12-26', 'tired'), reason('2026-12-27', 'bored')],
    };
    const now = week(data);
    expect(now.lessons.map(({ title }) => title)).toEqual(['Now']);
    // Kept on two of three days: today can still be done
    expect(now.routines).toBe(67);
    expect(now.reasons).toEqual([{ id: 'bored', content: 'bored', site: 'site.example/page' }]);
    expect(week(data, LAST).reasons.map(({ content }) => content)).toEqual(['tired']);
    expect(week({}).routines).toBeNull();
});
