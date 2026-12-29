import {
    dayKeyOf,
    dayNumber,
    normalizeSite,
    Reason,
    Routine,
    Task,
    toDayKey,
} from '@afk/shared';
import type { Appointment } from '@afk/shared/appointments';
import type { Lesson } from '@afk/shared/study';
import moment from 'moment';
import { plural } from '../../components/Metrics/plural';
import { routinesKept, weekStart } from '../metrics/metrics';

/** More than these on one day are only counted. */
const TASKS_A_DAY = 8;

export interface JournalData {
    /** Of the week and of the one before. */
    tasks: Task[];
    lessons: Lesson[];
    routines: Routine[];
    reasons: Reason[];
    appointments: Appointment[];
}

export interface JournalDay {
    day: string;
    tasks: Task[];
    more: number;
    /** From the calendar, whose titles aren't saved. */
    events: number;
}

export interface JournalWeek {
    headline: string;
    note: string;
    /** Only days with something. */
    finished: JournalDay[];
    open: Task[];
    lessons: Lesson[];
    /** From 0 to 100, or null when none was planned. */
    routines: number | null;
    reasons: { id: string; content: string; site: string }[];
}

/** Moves a day by some weeks. */
export const addWeeks = (day: string, weeks: number) =>
    dayKeyOf(dayNumber(day) + 7 * weeks);

/** The last day of the week that begins on `start`. */
export const weekEnd = (start: string) => dayKeyOf(dayNumber(start) + 6);

/** The first day of the week in the address, or of this one when it makes no sense. */
export function weekFrom(param: string | null, today: string): string {
    const current = weekStart(today);
    const real = moment(param, 'YYYY-MM-DD', true).isValid();
    return dayKeyOf(real ? Math.min(weekStart(param!), current) : current);
}

export function weekTitle(start: string, today: string): string {
    const from = moment(start);
    const to = moment(start).add(6, 'days');
    const thisYear = moment(today).year();
    if (from.year() !== to.year())
        return `${from.format('D MMMM YYYY')} – ${to.format('D MMMM YYYY')}`;
    const first = from.format(from.month() === to.month() ? 'D' : 'D MMMM');
    const last = to.format(to.year() === thisYear ? 'D MMMM' : 'D MMMM YYYY');
    return `${first} – ${last}`;
}

function toHeadline(tasks: number, lessons: number, events: number, turns: number) {
    const parts = [
        tasks && plural(tasks, 'task'),
        lessons && plural(lessons, 'lesson'),
        events && plural(events, 'event'),
    ].filter(Boolean);
    if (parts.length > 0) {
        const last = parts.pop();
        return `${parts.length ? `${parts.join(', ')} and ` : ''}${last} done`;
    }
    if (turns === 1) return 'A routine kept once';
    return turns > 1 ? `Routines kept ${turns} times` : 'A quiet week';
}

function toNote(now: number, before: number, ended: boolean): string {
    if (now === 0 && before === 0) return '';
    const than = `the week before${ended ? '' : ', by the same day'}.`;
    if (now === before) return `As many tasks as ${than}`;
    const difference = Math.abs(now - before);
    const tasks = difference === 1 ? 'task' : 'tasks';
    return `${difference} ${now > before ? 'more' : 'fewer'} ${tasks} than ${than}`;
}

export function journalWeek(
    { tasks, lessons, routines, reasons, appointments }: JournalData,
    start: string,
    today: string
): JournalWeek {
    const all = Array.from({ length: 7 }, (_, i) => dayKeyOf(dayNumber(start) + i));
    const days = all.filter(day => day <= today);
    const daysBefore = days.map(day => addWeeks(day, -1));

    const done = tasks.filter(({ status }) => status === 'done');
    // Also those done ahead of their day
    const ofWeek = done.filter(({ day }) => all.includes(day));
    const finished = all.map(day => {
        const ofDay = ofWeek.filter(task => task.day === day);
        return {
            day,
            tasks: ofDay.slice(0, TASKS_A_DAY),
            more: Math.max(0, ofDay.length - TASKS_A_DAY),
            events: appointments.filter(({ doneDays }) => doneDays.includes(day))
                .length,
        };
    });
    const learned = lessons.filter(
        ({ doneDay }) => doneDay !== null && all.includes(doneDay)
    );
    const events = finished.reduce((sum, day) => sum + day.events, 0);
    const turns = routines
        .flatMap(({ doneDays }) => doneDays)
        .filter(day => all.includes(day)).length;
    const doneOn = (some: string[]) =>
        done.filter(({ day }) => some.includes(day)).length;

    return {
        headline: toHeadline(ofWeek.length, learned.length, events, turns),
        note: toNote(doneOn(days), doneOn(daysBefore), all[6] < today),
        finished: finished.filter(day => day.tasks.length + day.events > 0),
        open: tasks.filter(
            ({ day, status }) => status !== 'done' && days.includes(day)
        ),
        lessons: learned,
        routines: routinesKept(routines, days, today),
        reasons: reasons
            .filter(({ createdAt }) =>
                all.includes(toDayKey(new Date(createdAt)))
            )
            .map(({ id, content, siteUrl }) => ({
                id,
                content,
                site: normalizeSite(siteUrl) ?? siteUrl,
            })),
    };
}
