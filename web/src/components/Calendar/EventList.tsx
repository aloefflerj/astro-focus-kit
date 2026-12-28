import { faEllipsis } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { toDayKey } from '@afk/shared';
import { appointmentOf, firstDay } from '@afk/shared/appointments';
import { CalendarEvent, eventsOn, isAllDay } from '@afk/shared/calendar';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import moment from 'moment';
import { CSSProperties, useEffect, useRef, useState } from 'react';
import { useAppointmentsApi } from '../../services/calendar/useAppointmentsApi';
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

/**
 * The events of a day. The past ones are dimmed, but not those that still have
 * to be ticked.
 */
export function EventList({
    events,
    day,
    narrow = false,
}: {
    events: CalendarEvent[];
    day: string;
    narrow?: boolean;
}) {
    const queryClient = useQueryClient();
    const { getAppointments, setAppointmentDone, setCheckable } =
        useAppointmentsApi();
    const shown = eventsOn(events, day, dayOf);
    const { data: appointments } = useQuery(['appointments'], getAppointments, {
        enabled: shown.length > 0,
    });
    const saving = useMutation((save: () => Promise<void>) => save(), {
        onSettled: () => queryClient.invalidateQueries(['appointments']),
    });

    const [open, setOpen] = useState<string | null>(null);
    const opened = useRef<HTMLLIElement>(null);
    useEffect(() => {
        if (!open) return;
        const press = ({ target }: PointerEvent) => {
            if (!opened.current?.contains(target as Node)) setOpen(null);
        };
        const key = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(null);
        };
        document.addEventListener('pointerdown', press);
        document.addEventListener('keydown', key);
        return () => {
            document.removeEventListener('pointerdown', press);
            document.removeEventListener('keydown', key);
        };
    }, [open]);

    if (shown.length === 0) return null;
    const now = Date.now();
    const isOver = ({ end }: CalendarEvent) =>
        typeof end === 'number' && end < now;

    return (
        <ul className={`${style.events} ${narrow ? style.narrow : ''}`}>
            {shown.map(event => {
                const { id, series, repeats, title, color, link } = event;
                const appointment = appointmentOf(event, appointments ?? []);
                const began = firstDay(event, dayOf);
                const done = !!appointment?.doneDays.includes(began);
                const dimmed = appointment ? done : isOver(event);
                return (
                    <li key={id} ref={open === id ? opened : undefined}>
                        <div
                            className={`${style.card} ${
                                dimmed ? style.over : ''
                            } ${done ? style.done : ''}`}
                            style={{ '--event-color': color } as CSSProperties}
                        >
                            {appointment && (
                                <label className={style.check}>
                                    <input
                                        type='checkbox'
                                        aria-label={title}
                                        checked={done}
                                        disabled={saving.isLoading}
                                        onChange={() =>
                                            saving.mutate(() =>
                                                setAppointmentDone(
                                                    series,
                                                    began,
                                                    !done
                                                )
                                            )
                                        }
                                    />
                                </label>
                            )}
                            <span className={style.time}>
                                {timeOn(day, event)}
                            </span>
                            {link ? (
                                <a
                                    className={style.title}
                                    href={link}
                                    target='_blank'
                                    rel='noreferrer'
                                >
                                    {title}
                                </a>
                            ) : (
                                <span className={style.title}>{title}</span>
                            )}
                            {/* A server from before this doesn't send the series */}
                            {appointments && series && (
                                <button
                                    type='button'
                                    className={style.more}
                                    aria-label={`Options for ${title}`}
                                    aria-expanded={open === id}
                                    onClick={() =>
                                        setOpen(open === id ? null : id)
                                    }
                                >
                                    <FontAwesomeIcon icon={faEllipsis} />
                                </button>
                            )}
                        </div>
                        {open === id && (
                            <button
                                type='button'
                                className={style.option}
                                disabled={saving.isLoading}
                                onClick={() => {
                                    setOpen(null);
                                    saving.mutate(() =>
                                        setCheckable(series, !appointment)
                                    );
                                }}
                            >
                                {appointment
                                    ? 'Make it a normal event'
                                    : 'Make it checkable'}
                                {repeats && ', with all its repeats'}
                            </button>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
