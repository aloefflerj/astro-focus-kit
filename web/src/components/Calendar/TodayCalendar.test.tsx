import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { TodayCalendar } from './TodayCalendar';

const getEvents = vi.hoisted(() => vi.fn());
vi.mock('../../services/calendar/calendarApi', () => ({
    calendarApi: { getEvents },
}));
vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));

const DAY = '2027-01-04';
const at = (text: string) => +new Date(text);
const event = (title: string, start: number | string, end: number | string) => ({
    id: title,
    title,
    color: '#000',
    link: '',
    start,
    end,
});
const show = () =>
    render(
        <QueryClientProvider client={queryClient}>
            <TodayCalendar today={DAY} />
        </QueryClientProvider>
    );

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('VITE_CONNECTOR_URL', 'https://server.example');
    queryClient.clear();
});

it('shows the events of the local day, in order', async () => {
    getEvents.mockResolvedValue([
        event('Dentist', at('2027-01-04T09:30'), at('2027-01-04T10:00')),
        event('Birthday', DAY, '2027-01-05'),
        event('Party', at('2027-01-03T22:00'), at('2027-01-04T02:00')),
    ]);
    show();
    await screen.findByText('Dentist');
    expect(getEvents).toHaveBeenCalledWith(
        at('2027-01-04T00:00'),
        at('2027-01-05T00:00')
    );
    expect(screen.getAllByRole('listitem').map(one => one.textContent)).toEqual([
        'All dayBirthday',
        'Until 02:00Party',
        '09:30Dentist',
    ]);
});

it('says when the day is free', async () => {
    getEvents.mockResolvedValue([]);
    show();
    await screen.findByText('No events today.');
});

it('is not there without a calendar or a server', async () => {
    getEvents.mockResolvedValue(null);
    const { container, unmount } = show();
    await waitFor(() => expect(getEvents).toHaveBeenCalled());
    expect(container.innerHTML).toBe('');
    unmount();

    getEvents.mockClear();
    queryClient.clear();
    vi.stubEnv('VITE_CONNECTOR_URL', '');
    show();
    expect(getEvents).not.toHaveBeenCalled();
});
