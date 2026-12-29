import { Appointment } from '@afk/shared/appointments';
import {
    dayKeyOf,
    dayNumber,
    normalizeSite,
    Reason,
    Routine,
    routineStreak,
    Task,
    toDayKey,
    weekdayOf,
} from '@afk/shared';

/** As in the Week page, weeks start on Sunday. */
export const weekStart = (day: string) =>
    dayNumber(day) - weekdayOf(dayNumber(day));

const isDone = ({ status }: Task) => status === 'done';

export interface Star {
    day: string;
    tasks: number;
    routines: number;
    events: number;
    /** From 0, nothing finished, to 3, as good as the best days. */
    level: number;
}

/** One for each day of the last weeks, up to today. */
export function sky(
    tasks: Task[],
    routines: Routine[],
    appointments: Appointment[],
    today: string,
    weeks: number
): Star[] {
    const count = (days: string[]) => {
        const counted = new Map<string, number>();
        days.forEach(day => counted.set(day, (counted.get(day) ?? 0) + 1));
        return counted;
    };
    const taskDays = count(tasks.filter(isDone).map(({ day }) => day));
    const routineDays = count(routines.flatMap(({ doneDays }) => doneDays));

    const eventDays = count(appointments.flatMap(({ doneDays }) => doneDays));

    const from = weekStart(today) - 7 * (weeks - 1);
    const stars = Array.from({ length: dayNumber(today) - from + 1 }, (_, i) => {
        const day = dayKeyOf(from + i);
        return {
            day,
            tasks: taskDays.get(day) ?? 0,
            routines: routineDays.get(day) ?? 0,
            events: eventDays.get(day) ?? 0,
        };
    });
    // One thing on a day must not shine as the best day while there is little
    const finished = (star: Omit<Star, 'level'>) =>
        star.tasks + star.routines + star.events;
    const best = Math.max(3, ...stars.map(finished));
    return stars.map(star => ({
        ...star,
        level: Math.ceil((3 * finished(star)) / best),
    }));
}

/** Null when it wasn't planned, or can still be done. */
type Kept = boolean | null;

/**
 * When a routine was created isn't saved, so it counts from the first day it
 * was done.
 */
function keptOn({ days, doneDays }: Routine, day: string, today: string): Kept {
    if (doneDays.includes(day)) return true;
    const planned = days.includes(weekdayOf(dayNumber(day)));
    const started = doneDays.some(done => done < day);
    return planned && started && day < today ? false : null;
}

const percentage = (all: Kept[]): number | null => {
    const counted = all.filter(kept => kept !== null);
    if (counted.length === 0) return null;
    return Math.round((100 * counted.filter(Boolean).length) / counted.length);
};

/** How many of the planned turns were kept on these days, from 0 to 100. */
export const routinesKept = (
    routines: Routine[],
    days: string[],
    today: string
): number | null =>
    percentage(
        routines
            .filter(({ monthly }) => !monthly)
            .flatMap(routine => days.map(day => keptOn(routine, day, today)))
    );

export interface RoutineWeeks {
    id: string;
    name: string;
    /** The last four weeks, up to today. */
    days: { day: string; kept: Kept }[];
    percentage: number | null;
}

/** Without the monthly ones: they would have a single day. */
export function routineWeeks(routines: Routine[], today: string): RoutineWeeks[] {
    return routines
        .filter(({ monthly }) => !monthly)
        .map(routine => {
            const days = Array.from({ length: 28 }, (_, i) => {
                const day = dayKeyOf(dayNumber(today) - 27 + i);
                return { day, kept: keptOn(routine, day, today) };
            });
            return {
                id: routine.id,
                name: routine.name,
                days,
                percentage: percentage(days.map(({ kept }) => kept)),
            };
        });
}

interface Compared {
    now: number;
    /** In the same days of last week. */
    before: number;
}

export interface WeekSummary {
    tasks: Compared;
    gaveIn: Compared;
    routines: { now: number | null; before: number | null };
    /** The longest one that is still going. */
    streak: { name: string; count: number } | null;
}

export function weekSummary(
    tasks: Task[],
    routines: Routine[],
    reasons: Reason[],
    today: string
): WeekSummary {
    const start = weekStart(today);
    const days = Array.from({ length: dayNumber(today) - start + 1 }, (_, i) =>
        dayKeyOf(start + i)
    );
    const daysBefore = days.map(day => dayKeyOf(dayNumber(day) - 7));
    const compare = (all: string[]): Compared => ({
        now: all.filter(day => days.includes(day)).length,
        before: all.filter(day => daysBefore.includes(day)).length,
    });
    const weekly = routines.filter(({ monthly }) => !monthly);
    const streaks = weekly
        .map(routine => ({
            name: routine.name,
            count: routineStreak(routine, today),
        }))
        .sort((a, b) => b.count - a.count);

    return {
        tasks: compare(tasks.filter(isDone).map(({ day }) => day)),
        gaveIn: compare(
            reasons.map(({ createdAt }) => toDayKey(new Date(createdAt)))
        ),
        routines: {
            now: routinesKept(routines, days, today),
            before: routinesKept(routines, daysBefore, today),
        },
        streak: streaks[0]?.count >= 2 ? streaks[0] : null,
    };
}

export interface Hour {
    finished: number;
    gaveIn: number;
}

/** The 24 hours of the day, over everything saved. */
export function hours(tasks: Task[], reasons: Reason[]): Hour[] {
    const all = Array.from({ length: 24 }, () => ({ finished: 0, gaveIn: 0 }));
    tasks.filter(isDone).forEach(({ conclusionDate }) => {
        if (conclusionDate !== null)
            all[new Date(conclusionDate).getHours()].finished++;
    });
    reasons.forEach(({ createdAt }) => {
        all[new Date(createdAt).getHours()].gaveIn++;
    });
    return all;
}

/** With only a few, the hour that has most says nothing. */
const ENOUGH = 5;

/** The hour with most, or null when it is too soon to tell. */
export function peak(all: Hour[], kind: keyof Hour): number | null {
    const values = all.map(hour => hour[kind]);
    const total = values.reduce((sum, value) => sum + value, 0);
    return total < ENOUGH ? null : values.indexOf(Math.max(...values));
}

/** Those given in to most, first. */
export function topSites(
    reasons: Reason[],
    limit = 5
): { site: string; times: number }[] {
    const times = new Map<string, number>();
    reasons.forEach(({ siteUrl }) => {
        const site = normalizeSite(siteUrl) ?? siteUrl;
        times.set(site, (times.get(site) ?? 0) + 1);
    });
    return [...times]
        .map(([site, count]) => ({ site, times: count }))
        .sort((a, b) => b.times - a.times || a.site.localeCompare(b.site))
        .slice(0, limit);
}
