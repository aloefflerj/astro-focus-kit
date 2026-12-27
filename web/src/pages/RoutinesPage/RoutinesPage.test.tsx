import type { Routine } from '@afk/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { RoutinesPage } from './RoutinesPage';

const mocks = vi.hoisted(() => ({
    listRoutines: vi.fn(),
    createRoutine: vi.fn(),
    updateRoutine: vi.fn(),
    deleteRoutine: vi.fn(),
}));

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));
vi.mock('../../elements/Sidebar/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('@afk/shared', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const routine = (changes: Partial<Routine> = {}): Routine => ({
    id: 'r1',
    name: 'Exercise',
    time: '20:00',
    days: EVERY_DAY,
    monthly: null,
    doneDays: ['2026-12-24', '2026-12-25'],
    ...changes,
});

const open = async () => {
    render(
        <QueryClientProvider client={queryClient}>
            <RoutinesPage />
        </QueryClientProvider>
    );
    await screen.findByRole('heading', { name: 'Exercise' });
};
const button = (name: string) =>
    screen.getByRole<HTMLButtonElement>('button', { name });
const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 9) });
    vi.stubGlobal('alert', vi.fn());
    vi.stubGlobal('confirm', vi.fn(() => true));
    queryClient.clear();
    mocks.listRoutines.mockResolvedValue([routine()]);
});
afterEach(() => vi.useRealTimers());

it.each<[string, Partial<Routine>]>([
    ['Every day at 20:00', {}],
    ['Every day', { time: '' }],
    ['Weekdays at 20:00', { days: [1, 2, 3, 4, 5] }],
    ['Sun, Wed at 20:00', { days: [0, 3] }],
    ['Every month from day 24 at 20:00', { monthly: { day: 24, from: '2026-12-26' } }],
])('shows "%s"', async (text, changes) => {
    mocks.listRoutines.mockResolvedValue([routine(changes)]);
    await open();
    screen.getByText(text);
});

it('shows a streak', async () => {
    await open();
    screen.getByText('2 in a row');
});

it('adds a routine on the chosen weekdays', async () => {
    await open();
    expect(button('Save').disabled).toBe(true);
    type('Name', ' Read ');
    type('Time (optional)', '21:30');
    for (const day of ['Sat', 'Sun']) fireEvent.click(screen.getByLabelText(day));
    fireEvent.click(button('Save'));
    await waitFor(() =>
        expect(mocks.createRoutine).toHaveBeenCalledWith('db', 'u1', {
            name: 'Read',
            time: '21:30',
            days: [1, 2, 3, 4, 5],
            monthly: null,
        })
    );
});

it('needs at least one weekday', async () => {
    await open();
    type('Name', 'Read');
    for (const day of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
        fireEvent.click(screen.getByLabelText(day));
    screen.getByText('Choose at least one weekday.');
    expect(button('Save').disabled).toBe(true);
});

it('adds one that comes back every month', async () => {
    await open();
    type('Name', 'Rent');
    type('Comes back', 'monthly');
    expect(screen.queryByLabelText('Sat')).toBeNull();
    for (const day of ['', '0', '32', '1.5']) {
        type('From day', day);
        screen.getByText('Choose a day from 1 to 31.');
        expect(button('Save').disabled).toBe(true);
    }
    type('From day', '24');
    fireEvent.click(button('Save'));
    await waitFor(() =>
        expect(mocks.createRoutine).toHaveBeenCalledWith('db', 'u1', {
            name: 'Rent',
            time: '',
            days: EVERY_DAY,
            monthly: { day: 24, from: '2026-12-26' },
        })
    );
});

it('keeps when a monthly one started while editing it', async () => {
    const monthly = { day: 5, from: '2026-01-01' };
    mocks.listRoutines.mockResolvedValue([routine({ monthly })]);
    await open();
    fireEvent.click(button('Edit Exercise'));
    fireEvent.change(screen.getByLabelText('From day'), { target: { value: '8' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0]);
    await waitFor(() =>
        expect(mocks.updateRoutine).toHaveBeenCalledWith('db', 'u1', 'r1', {
            name: 'Exercise',
            time: '20:00',
            days: EVERY_DAY,
            monthly: { day: 8, from: '2026-01-01' },
        })
    );
});

it('edits a routine', async () => {
    await open();
    fireEvent.click(button('Edit Exercise'));
    fireEvent.change(screen.getAllByLabelText('Name')[0], {
        target: { value: 'Run' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0]);
    await waitFor(() =>
        expect(mocks.updateRoutine).toHaveBeenCalledWith('db', 'u1', 'r1', {
            name: 'Run',
            time: '20:00',
            days: EVERY_DAY,
            monthly: null,
        })
    );
});

it('deletes a routine only after asking', async () => {
    vi.mocked(confirm).mockReturnValueOnce(false);
    await open();
    fireEvent.click(button('Delete Exercise'));
    expect(mocks.deleteRoutine).not.toHaveBeenCalled();
    fireEvent.click(button('Delete Exercise'));
    expect(confirm).toHaveBeenCalledWith('Delete "Exercise" and its history?');
    await waitFor(() =>
        expect(mocks.deleteRoutine).toHaveBeenCalledWith('db', 'u1', 'r1')
    );
});
