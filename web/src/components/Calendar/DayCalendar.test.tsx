import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { DayCalendar } from './DayCalendar';

const getEvents = vi.hoisted(() => vi.fn());
vi.mock('../../services/calendar/calendarApi', () => ({
    calendarApi: { getEvents },
}));
const mocks = vi.hoisted(() => ({
    listAppointments: vi.fn(),
    setAppointmentDone: vi.fn(),
    setCheckable: vi.fn(),
    earn: vi.fn(),
}));
vi.mock('@afk/shared/appointments', async importOriginal => ({
    ...(await importOriginal<object>()),
    listAppointments: mocks.listAppointments,
    setAppointmentDone: mocks.setAppointmentDone,
    setCheckable: mocks.setCheckable,
}));
vi.mock('@afk/shared/team', async importOriginal => ({
    ...(await importOriginal<object>()),
    earn: mocks.earn,
}));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));

const DAY = '2027-01-04';
const at = (text: string) => +new Date(text);
const event = (title: string, start: number | string, end: number | string) => ({
    id: title,
    series: title,
    repeats: title === 'Therapy',
    title,
    color: '#000',
    link: '',
    start,
    end,
});
const show = () =>
    render(
        <QueryClientProvider client={queryClient}>
            <DayCalendar day={DAY} />
        </QueryClientProvider>
    );

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('VITE_CONNECTOR_URL', 'https://server.example');
    queryClient.clear();
    mocks.listAppointments.mockResolvedValue([]);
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

it('makes an event checkable, with all its repeats', async () => {
    getEvents.mockResolvedValue([
        event('Therapy', at('2027-01-04T09:30'), at('2027-01-04T10:00')),
    ]);
    show();
    fireEvent.click(
        await screen.findByRole('button', { name: 'Options for Therapy' })
    );
    // It closes without doing anything
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText(/Make it checkable/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Options for Therapy' }));
    fireEvent.click(screen.getByText('Make it checkable, with all its repeats'));
    await waitFor(() =>
        expect(mocks.setCheckable).toHaveBeenCalledWith('db', 'u1', 'Therapy', true)
    );
    expect(screen.queryByRole('checkbox')).toBeNull();

    // Another Monday was ticked, and that says nothing about this one
    mocks.listAppointments.mockResolvedValue([
        { id: 'Therapy', checkable: true, doneDays: ['2026-12-28'] },
    ]);
    await queryClient.invalidateQueries(['appointments']);
    const box = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Therapy' });
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    await waitFor(() => expect(mocks.earn).toHaveBeenCalled());
    expect(mocks.setAppointmentDone).toHaveBeenCalledWith(
        'db', 'u1', 'Therapy', DAY, true
    );
    expect(mocks.earn).toHaveBeenCalledWith(
        'db', 'u1', expect.objectContaining({ kind: 'task', id: `Therapy-${DAY}` }), true
    );
});

it('ticks a long event on the day it began, and can make it normal again', async () => {
    getEvents.mockResolvedValue([event('Trip', '2027-01-03', '2027-01-06')]);
    mocks.listAppointments.mockResolvedValue([
        { id: 'Trip', checkable: true, doneDays: ['2027-01-03'] },
    ]);
    show();
    const box = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Trip' });
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    await waitFor(() =>
        expect(mocks.setAppointmentDone).toHaveBeenCalledWith(
            'db', 'u1', 'Trip', '2027-01-03', false
        )
    );
    fireEvent.click(screen.getByRole('button', { name: 'Options for Trip' }));
    const change = screen.getByRole<HTMLButtonElement>('button', {
        name: 'Make it a normal event',
    });
    await waitFor(() => expect(change.disabled).toBe(false));
    fireEvent.click(change);
    await waitFor(() =>
        expect(mocks.setCheckable).toHaveBeenCalledWith('db', 'u1', 'Trip', false)
    );
});

it('has nothing to tick while the server does not say what repeats', async () => {
    const old = event('Dentist', at('2027-01-04T09:30'), at('2027-01-04T10:00'));
    getEvents.mockResolvedValue([{ ...old, series: undefined }]);
    show();
    await screen.findByText('Dentist');
    await waitFor(() => expect(mocks.listAppointments).toHaveBeenCalled());
    expect(screen.queryByRole('button')).toBeNull();
});
