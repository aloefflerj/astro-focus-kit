import { toDayKey } from '@afk/shared';
import { CalendarEvent, eventsOn, isAllDay } from '@afk/shared/calendar';
import moment from 'moment';
import { CSSProperties } from 'react';
import style from './EventList.module.scss';

const dayOf = (instant: number) => toDayKey(new Date(instant));

function timeOn(day: string, event: CalendarEvent): string {
    if (isAllDay(event)) return 'All day';
    // One that began on another day
    if (dayOf(Number(event.start)) < day) {
        const ends = dayOf(Number(event.end)) === day;
        return ends ? `Until ${moment(event.end).format('HH:mm')}` : 'All day';
    }
    return moment(event.start).format('HH:mm');
}

/** The events of a day. The past ones are dimmed. */
export function EventList({
    events,
    day,
    narrow = false,
}: {
    events: CalendarEvent[];
    day: string;
    narrow?: boolean;
}) {
    const shown = eventsOn(events, day, dayOf);
    if (shown.length === 0) return null;
    const now = Date.now();
    const isOver = ({ end }: CalendarEvent) =>
        typeof end === 'number' && end < now;

    return (
        <ul className={`${style.events} ${narrow ? style.narrow : ''}`}>
            {shown.map(event => (
                <li
                    key={event.id}
                    className={isOver(event) ? style.over : ''}
                    style={{ '--event-color': event.color } as CSSProperties}
                >
                    <span className={style.time}>{timeOn(day, event)}</span>
                    {event.link ? (
                        <a href={event.link} target='_blank' rel='noreferrer'>
                            {event.title}
                        </a>
                    ) : (
                        <span>{event.title}</span>
                    )}
                </li>
            ))}
        </ul>
    );
}
