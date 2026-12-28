import { WeekSummary } from '../../services/metrics/metrics';
import forms from '../../common/css/forms.module.scss';
import style from './Metrics.module.scss';

function compared(now: number, before: number): string {
    if (now === before) return 'The same as last week by this day';
    const difference = Math.abs(now - before);
    return `${difference} ${now > before ? 'more' : 'fewer'} than last week by this day`;
}

export function ThisWeek({ summary }: { summary: WeekSummary }) {
    const { tasks, gaveIn, routines, streak } = summary;
    const tiles = [
        {
            name: 'Tasks this week',
            value: tasks.now,
            note: compared(tasks.now, tasks.before),
            color: style.yellow,
        },
        {
            name: 'Routines kept this week',
            value: routines.now === null ? '–' : `${routines.now}%`,
            note:
                routines.before === null
                    ? 'Nothing to compare with yet'
                    : `${routines.before}% last week by this day`,
            color: style.green,
        },
        {
            name: 'Best streak now',
            value: streak ? `${streak.count} in a row` : '–',
            note: streak?.name ?? 'Do a routine twice in a row to start one',
            color: '',
        },
        {
            name: 'Gave in to a site',
            value: gaveIn.now === 1 ? 'Once' : `${gaveIn.now} times`,
            note: compared(gaveIn.now, gaveIn.before),
            color: style.coral,
        },
    ];

    return (
        <ul className={style.tiles}>
            {tiles.map(({ name, value, note, color }) => (
                <li key={name} className={`${forms.panel} ${color}`}>
                    <span>{name}</span>
                    <strong>{value}</strong>
                    <span>{note}</span>
                </li>
            ))}
        </ul>
    );
}
