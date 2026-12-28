import { DEFAULT_REMINDERS } from '@afk/shared/notifications';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { NotificationsPage } from './NotificationsPage';

const api = vi.hoisted(() => ({
    getStatus: vi.fn(),
    turnOn: vi.fn(),
    turnOff: vi.fn(),
    change: vi.fn(),
    test: vi.fn(),
}));
const device = vi.hoisted(() => ({
    canNotify: vi.fn(),
    needsHomeScreen: vi.fn(),
    getEndpoint: vi.fn(),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
}));
vi.mock('../../services/notifications/notificationsApi', () => ({
    notificationsApi: api,
}));
vi.mock('../../services/notifications/thisDevice', () => device);
vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../CommonLayoutPage', () => ({
    CommonLayoutPage: ({ children }: { children: JSX.Element }) => children,
}));

const settings = { ...DEFAULT_REMINDERS, timeZone: 'Asia/Tokyo' };
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const status = (devices: string[] = []) => ({
    available: true,
    publicKey: 'key',
    settings: devices.length > 0 ? settings : null,
    devices,
});
const show = () =>
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <NotificationsPage />
            </MemoryRouter>
        </QueryClientProvider>
    );

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('VITE_CONNECTOR_URL', 'https://server.example');
    queryClient.clear();
    device.canNotify.mockReturnValue(true);
    device.getEndpoint.mockResolvedValue(null);
    api.getStatus.mockResolvedValue(status());
});

it('turns this device on', async () => {
    device.subscribe.mockResolvedValue({ endpoint: 'here' });
    api.turnOn.mockResolvedValue(true);
    show();
    const button = await screen.findByText('Turn on for this device');
    api.getStatus.mockResolvedValue(status(['here']));
    device.getEndpoint.mockResolvedValue('here');
    fireEvent.click(button);
    await screen.findByText('Send a test');
    expect(device.subscribe).toHaveBeenCalledWith('key');
    expect(api.turnOn).toHaveBeenCalledWith({ endpoint: 'here' });
});

it('says what to do when the device refuses', async () => {
    device.subscribe.mockResolvedValue(null);
    show();
    fireEvent.click(await screen.findByText('Turn on for this device'));
    await screen.findByText(/This device doesn’t allow it/);
    expect(api.turnOn).not.toHaveBeenCalled();
});

it('does not take another device for this one', async () => {
    api.getStatus.mockResolvedValue(status(['phone']));
    device.getEndpoint.mockResolvedValue('here');
    show();
    await screen.findByText('Turn on for this device');
    expect(screen.queryByText('Send a test')).toBeNull();
});

it('changes the reminders, in the time zone of now', async () => {
    api.getStatus.mockResolvedValue(status(['here']));
    device.getEndpoint.mockResolvedValue('here');
    show();
    fireEvent.click(await screen.findByLabelText('Tasks still open'));
    await waitFor(() =>
        expect(api.change.mock.calls[0][0]).toEqual({
            ...settings,
            evening: '',
            timeZone,
        })
    );
    const time = await screen.findByLabelText('Time of “My day”');
    fireEvent.change(time, { target: { value: '07:15' } });
    fireEvent.blur(time);
    await waitFor(() =>
        expect(api.change.mock.lastCall![0]).toMatchObject({ morning: '07:15' })
    );
});

it('turns on the one at night, at 23:00 at first', async () => {
    api.getStatus.mockResolvedValue(status(['here']));
    show();
    fireEvent.click(await screen.findByLabelText('Fill in my day'));
    await waitFor(() =>
        expect(api.change.mock.calls[0][0]).toMatchObject({ review: '23:00' })
    );
});

it('turns this device off, on both sides', async () => {
    api.getStatus.mockResolvedValue(status(['here']));
    device.getEndpoint.mockResolvedValue('here');
    show();
    fireEvent.click(await screen.findByText('Turn off for this device'));
    await waitFor(() => expect(device.unsubscribe).toHaveBeenCalled());
    expect(api.turnOff).toHaveBeenCalledWith('here');
});

it('explains the Home Screen on an iPhone', async () => {
    device.canNotify.mockReturnValue(false);
    device.needsHomeScreen.mockReturnValue(true);
    show();
    await screen.findByText(/first add Astro to the Home Screen/);
});
