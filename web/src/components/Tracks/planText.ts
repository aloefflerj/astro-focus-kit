import type { Track, TrackPlan } from '@afk/shared';

// The unit goes before the number, so "1" never needs a singular
export function planText({ unit }: Track, plan: TrackPlan): string {
    const { status, target, logged, left, daysLeft } = plan;

    if (status === 'finished') return 'Finished';
    if (status === 'rest') return 'Nothing planned for today';
    if (left === 0) return `Done for today, ${unit}: ${logged}`;
    if (status === 'late') return `Past the due date, ${unit} left: ${left}`;
    if (daysLeft <= 1) return `Last day, ${unit} left: ${left}`;
    return logged > 0
        ? `Today, ${unit}: ${logged} of ${target}`
        : `Today, ${unit}: ${target}`;
}
