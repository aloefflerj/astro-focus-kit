import { toDayKey } from '@afk/shared';
import { eventsOn } from '@afk/shared/calendar';
import forms from '../../common/css/forms.module.scss';
import { EventList } from './EventList';
import { useEvents } from './useEvents';

/** Only there when a calendar is connected. */
export function TodayCalendar({ today }: { today: string }) {
    const { data: events, isError } = useEvents(today, today);

    if (!events && !isError) return null;
    const none =
        events &&
        eventsOn(events, today, instant => toDayKey(new Date(instant)))
            .length === 0;

    return (
        <section className={forms.panel}>
            <h2>Calendar</h2>
            {isError && (
                <p>Could not load your calendar. Refresh the page to try again.</p>
            )}
            {none && <p>No events today.</p>}
            {events && <EventList events={events} day={today} />}
        </section>
    );
}
