import { Track, TrackPlan, weeklyPace } from '@afk/shared';
import moment from 'moment';

// The unit goes before the number, so "1" never needs a singular
export function planText({ unit }: Track, plan: TrackPlan): string {
    const { status, target, logged, week, left, daysLeft } = plan;

    if (status === 'finished') return 'Finished';
    if (week !== null) {
        return left === 0
            ? `Done for this week, ${unit}: ${week}`
            : `This week, ${unit}: ${week} of ${target}`;
    }
    if (status === 'rest') return 'Nothing planned for today';
    if (left === 0) return `Done for today, ${unit}: ${logged}`;
    if (status === 'late') return `Past the due date, ${unit} left: ${left}`;
    if (daysLeft <= 1) return `Last day, ${unit} left: ${left}`;
    return logged > 0
        ? `Today, ${unit}: ${logged} of ${target}`
        : `Today, ${unit}: ${target}`;
}

/** Empty when there is no weekly target to follow. */
export function paceText(
    track: Parameters<typeof weeklyPace>[0],
    today: string
): string {
    const pace = weeklyPace(track, today);
    if (!pace) return '';
    const ends = `At this pace it ends by ${moment(pace.ends).format('D MMM YYYY')}`;
    return pace.late
        ? `${ends}, after the due date. To finish in time: ${pace.needed} a week.`
        : `${ends}.`;
}
