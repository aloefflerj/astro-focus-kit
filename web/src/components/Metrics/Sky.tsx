import { dayNumber, Routine, Task } from '@afk/shared';
import { Appointment } from '@afk/shared/appointments';
import moment from 'moment';
import { useSyncExternalStore } from 'react';
import { sky } from '../../services/metrics/metrics';
import { plural } from './plural';
import { usePick } from './usePick';
import forms from '../../common/css/forms.module.scss';
import style from './Metrics.module.scss';

const narrow = window.matchMedia?.('(max-width: 760px)');
const subscribe = (changed: () => void) => {
    narrow?.addEventListener('change', changed);
    return () => narrow?.removeEventListener('change', changed);
};

const LABELS = 20;
const SIZES = [1.6, 5, 7, 9.5];

function starPath(x: number, y: number, radius: number): string {
    const points = Array.from({ length: 10 }, (_, i) => {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const from = i % 2 ? radius / 2 : radius;
        const px = x + from * Math.cos(angle);
        const py = y + from * Math.sin(angle);
        return `${px.toFixed(1)} ${py.toFixed(1)}`;
    });
    return `M${points.join('L')}Z`;
}

interface Props {
    tasks: Task[];
    routines: Routine[];
    appointments: Appointment[];
    today: string;
}

export function Sky({ tasks, routines, appointments, today }: Props) {
    const isNarrow = useSyncExternalStore(
        subscribe,
        () => narrow?.matches ?? false
    );
    // Wide enough for a finger on a phone
    const [weeks, width, height] = isNarrow ? [13, 24, 24] : [26, 40, 23];
    const stars = sky(tasks, routines, appointments, today, weeks);
    const { picked, setPicked, text, slider } = usePick(
        stars.length,
        index => {
            const { day, tasks: done, routines: kept, events } = stars[index];
            const parts = [
                done > 0 && plural(done, 'task'),
                events > 0 && plural(events, 'event'),
                kept > 0 && plural(kept, 'routine'),
            ].filter(Boolean);
            const list = parts.join(', ').replace(/, (?=[^,]*$)/, ' and ');
            const date = moment(day).format('dddd, D MMMM');
            return `${date}: ${list || 'nothing finished'}`;
        },
        7
    );
    const shining = stars.filter(({ level }) => level > 0).length;

    return (
        <section className={`${forms.panel} ${style.sky}`}>
            <h2>Your sky</h2>
            <p>
                Each day is a star. The more tasks, events and routines you
                finish, the brighter it is.
            </p>
            <svg
                {...slider}
                aria-label='Your sky, day by day'
                viewBox={`0 0 ${weeks * width} ${7 * height + LABELS}`}
                onPointerLeave={() => setPicked(null)}
            >
                {stars.map(({ day, level }, index) => {
                    const x = Math.floor(index / 7) * width;
                    const y = (index % 7) * height + LABELS;
                    const cx = x + width / 2;
                    const cy = y + height / 2;
                    // Scattered a little, and always in the same way
                    const seed = dayNumber(day);
                    const dx = level ? ((seed * 7) % 5) - 2 : 0;
                    const dy = level ? ((seed * 11) % 3) - 1 : 0;
                    return (
                        <g key={day} data-day={day}>
                            {day.endsWith('-01') && (
                                <text x={cx} y={13} textAnchor='middle'>
                                    {moment(day).format('MMM')}
                                </text>
                            )}
                            {level === 0 ? (
                                <circle
                                    className={style.dust}
                                    cx={cx}
                                    cy={cy}
                                    r={SIZES[0]}
                                />
                            ) : (
                                <path
                                    className={style[`level${level}`]}
                                    style={{ animationDelay: `${-((seed * 37) % 70) / 10}s` }}
                                    d={starPath(cx + dx, cy + dy, SIZES[level])}
                                />
                            )}
                            {index === picked && (
                                <circle
                                    className={style.ring}
                                    cx={cx}
                                    cy={cy}
                                    r={11}
                                />
                            )}
                            <rect
                                x={x}
                                y={y}
                                width={width}
                                height={height}
                                fill='transparent'
                                onPointerEnter={() => setPicked(index)}
                                onClick={() => setPicked(index)}
                            />
                        </g>
                    );
                })}
            </svg>
            <p className={style.picked}>
                {text ??
                    (shining === 0
                        ? 'No stars yet. Finish something to light the first one.'
                        : `${plural(shining, 'day')} shining in the last ${weeks} weeks`)}
            </p>
        </section>
    );
}
