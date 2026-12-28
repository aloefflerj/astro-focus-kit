import { useQuery } from '@tanstack/react-query';
import moment from 'moment';
import { calendarApi } from '../../services/calendar/calendarApi';
import { hasServer } from '../../services/callServer';

/** The events from one day to another, both included. Null when no calendar is connected. */
export const useEvents = (fromDay: string, toDay: string) =>
    useQuery(
        ['calendar', 'events', fromDay, toDay],
        () =>
            calendarApi.getEvents(
                +moment(fromDay),
                +moment(toDay).add(1, 'day')
            ),
        { enabled: hasServer(), staleTime: 5 * 60_000, retry: 1 }
    );
