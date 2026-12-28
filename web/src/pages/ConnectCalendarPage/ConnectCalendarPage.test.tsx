import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { ConnectCalendarPage } from './ConnectCalendarPage';

const api = vi.hoisted(() => ({
    getCalendar: vi.fn(),
    connectCalendar: vi.fn(),
    showCalendars: vi.fn(),
    disconnectCalendar: vi.fn(),
}));
vi.mock('../../services/calendar/calendarApi', () => ({ calendarApi: api }));
vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../CommonLayoutPage', () => ({
    CommonLayoutPage: ({ children }: { children: JSX.Element }) => children,
}));

const status = (more = {}) => ({
    available: true,
    connected: false,
    ended: false,
    connectUrl: 'https://google.example/auth?client_id=a',
    calendars: [],
    ...more,
});
const calendars = [
    { id: 'a', name: 'Ana', color: '', shown: true },
    { id: 'b', name: 'Family', color: '', shown: false },
];
const show = (path = '/connect-calendar') =>
    render(
        <StrictMode>
            <QueryClientProvider client={queryClient}>
                <MemoryRouter initialEntries={[path]}>
                    <ConnectCalendarPage />
                </MemoryRouter>
            </QueryClientProvider>
        </StrictMode>
    );

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('VITE_CONNECTOR_URL', 'https://server.example');
    sessionStorage.clear();
    queryClient.clear();
    api.getCalendar.mockResolvedValue(status());
});

it('sends the person to Google with something only this tab knows', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    show();
    fireEvent.click(await screen.findByText('Connect Google Calendar'));
    const state = sessionStorage.getItem('calendar-state');
    expect(state).toMatch(/^[\w-]{36}$/);
    expect(assign).toHaveBeenCalledWith(
        `https://google.example/auth?client_id=a&state=${state}`
    );
    vi.unstubAllGlobals();
});

it('connects once with what Google sent back', async () => {
    sessionStorage.setItem('calendar-state', 's');
    api.connectCalendar.mockResolvedValue('connected');
    api.getCalendar.mockResolvedValue(status({ connected: true, calendars }));
    show('/connect-calendar?state=s&code=c');
    await screen.findByText('Your calendar is connected.');
    await screen.findByLabelText('Ana');
    expect(api.connectCalendar.mock.calls).toEqual([['c']]);
    expect(sessionStorage.length).toBe(0);
});

it.each([
    ['?state=other&code=c', 's', /Could not connect/],
    ['?state=s&code=c', null, /Could not connect/],
    ['?state=s&error=access_denied', 's', /You did not give access/],
])('does not connect with %s', async (query, state, message) => {
    if (state) sessionStorage.setItem('calendar-state', state);
    show(`/connect-calendar${query}`);
    await screen.findByText(message);
    expect(api.connectCalendar).not.toHaveBeenCalled();
});

it('chooses calendars and disconnects', async () => {
    api.getCalendar.mockResolvedValue(status({ connected: true, calendars }));
    show();
    fireEvent.click(await screen.findByLabelText('Family'));
    await waitFor(() =>
        expect(api.showCalendars.mock.calls[0][0]).toEqual(['a', 'b'])
    );
    const button = screen.getByText<HTMLButtonElement>('Disconnect');
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(api.disconnectCalendar).toHaveBeenCalled());
});

it('says when Google ended it, and when it is not set up', async () => {
    api.getCalendar.mockResolvedValue(status({ ended: true }));
    show();
    await screen.findByText(/Google ended the connection/);
    api.getCalendar.mockResolvedValue(status({ available: false }));
    await queryClient.invalidateQueries(['calendar']);
    await screen.findByText(/can’t be connected here yet/);
});
