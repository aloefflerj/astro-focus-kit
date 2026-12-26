/** In the order of Date.getDay(). */
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function weekdaysText(days: number[]): string {
    if (days.length === 7) return 'Every day';
    if (days.length === 5 && !days.includes(0) && !days.includes(6))
        return 'Weekdays';
    return days.map(day => WEEKDAYS[day]).join(', ');
}
