import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { MetricsPage } from './MetricsPage';

const mocks = vi.hoisted(() => ({
    listTasks: vi.fn(),
    listReasons: vi.fn(),
    listRoutines: vi.fn(),
    listAppointments: vi.fn(),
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

vi.mock('@afk/shared/appointments', async importOriginal => ({
    ...(await importOriginal<object>()),
    listAppointments: mocks.listAppointments,
}));

const open = () =>
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <MetricsPage />
            </MemoryRouter>
        </QueryClientProvider>
    );

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30, 9) });
    queryClient.clear();
    queryClient.setDefaultOptions({ queries: { retry: false } });
    Object.values(mocks).forEach(mock => mock.mockResolvedValue([]));
});
afterEach(() => vi.useRealTimers());

it('says what is missing while there is nothing yet', async () => {
    open();
    await screen.findByText(/No stars yet/);
    screen.getByText(/Finish a task, and the hour/);
    screen.getByText(/given in to any site/);
    expect(
        screen.getByRole('link', { name: 'Add your first one' }).getAttribute('href')
    ).toBe('/routines');
});

it('shows the week, the hours, and what a star is about', async () => {
    const task = (day: string, i: number) => ({
        id: `${day}${i}`, status: 'done', day,
        conclusionDate: +new Date(`${day}T10:20`),
    });
    mocks.listTasks.mockResolvedValue([0, 1, 2, 3, 4].map(i => task('2026-12-29', i)));
    mocks.listReasons.mockResolvedValue([
        { id: 'r', siteUrl: 'youtube.com', createdAt: +new Date('2026-12-30T08:00') },
    ]);
    mocks.listRoutines.mockResolvedValue([
        {
            id: 'w', name: 'Water', time: '', days: [0, 1, 2, 3, 4, 5, 6], monthly: null,
            doneDays: ['2026-12-28', '2026-12-29'],
        },
    ]);
    mocks.listAppointments.mockResolvedValue([
        { id: 'therapy', checkable: true, doneDays: ['2026-12-29'] },
    ]);
    open();
    await screen.findByText('5 more than last week by this day');
    screen.getByText('2 in a row');
    screen.getByText('Once');
    screen.getByText('You finish most at 10:00.');
    screen.getByText('youtube.com');
    screen.getByText('2 days shining in the last 26 weeks');

    const stars = screen.getByRole('slider', { name: 'Your sky, day by day' });
    fireEvent.keyDown(stars, { key: 'ArrowUp' });
    screen.getByText('Tuesday, 29 December: 5 tasks, 1 event and 1 routine');
    fireEvent.keyDown(stars, { key: 'ArrowLeft' });
    expect(stars.getAttribute('aria-valuetext')).toBe(
        'Tuesday, 22 December: nothing finished'
    );
});

it('says so when something could not be loaded', async () => {
    mocks.listReasons.mockRejectedValue(new Error('offline'));
    open();
    await screen.findByText(/Could not load your metrics/);
});
