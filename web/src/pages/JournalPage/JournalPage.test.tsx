import { News, NewsItem } from '@afk/shared/news';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { JournalPage } from './JournalPage';

const mocks = vi.hoisted(() => ({
    listTasksBetween: vi.fn(),
    listReasons: vi.fn(),
    listRoutines: vi.fn(),
    listAppointments: vi.fn(),
    listLessons: vi.fn(),
    getTeam: vi.fn(),
    callServer: vi.fn(),
    hasServer: vi.fn(),
}));
vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));
vi.mock('../../elements/Sidebar/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('../../services/callServer', () => mocks);
vi.mock('@afk/shared', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));
vi.mock('@afk/shared/appointments', async importOriginal => ({
    ...(await importOriginal<object>()),
    listAppointments: mocks.listAppointments,
}));
vi.mock('@afk/shared/study', async importOriginal => ({
    ...(await importOriginal<object>()),
    listLessons: mocks.listLessons,
}));
vi.mock('@afk/shared/team', async importOriginal => ({
    ...(await importOriginal<object>()),
    getTeam: mocks.getTeam,
}));

const NOW = new Date(2026, 11, 30, 9);
const item = (title: string, change: Partial<NewsItem> = {}): NewsItem => ({
    title,
    url: 'https://news.example/1',
    source: 'OpenAI',
    at: +NOW - 2 * 3_600_000,
    ...change,
});
const news = (columns: Partial<News['columns']> = {}): News => ({
    readAt: +NOW - 60_000,
    columns: { ai: [], tech: [], security: [], people: [], ...columns },
});
const task = (day: string, title: string, status = 'done') => ({
    id: title, title, status, day, conclusionDate: null,
});

const open = (address = '/journal') =>
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[address]}>
                <JournalPage />
            </MemoryRouter>
        </QueryClientProvider>
    );
const region = (name: string) => within(screen.getByRole('region', { name }));

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    queryClient.clear();
    queryClient.setDefaultOptions({ queries: { retry: false } });
    Object.values(mocks).forEach(mock => mock.mockResolvedValue([]));
    mocks.getTeam.mockResolvedValue(null);
    mocks.hasServer.mockReturnValue(true);
    mocks.callServer.mockResolvedValue(news());
});
afterEach(() => vi.useRealTimers());

it('tells about this week', async () => {
    mocks.listTasksBetween.mockResolvedValue([
        task('2026-12-28', 'Paint the wall'),
        task('2026-12-29', 'Call Ana', 'onCourse'),
    ]);
    mocks.listLessons.mockResolvedValue([
        { id: 'l1', title: 'Risk', status: 'done', doneDay: '2026-12-29' },
    ]);
    mocks.listReasons.mockResolvedValue([
        { id: 'r', content: 'tired', siteUrl: 'site.example', createdAt: +NOW },
    ]);
    mocks.getTeam.mockResolvedValue({ partner: 'monaut', xp: {} });
    open();
    await screen.findByRole('heading', { name: '1 task and 1 lesson done' });
    screen.getByText('27 December 2026 – 2 January 2027');
    expect(mocks.listTasksBetween).toHaveBeenCalledWith(
        'db', 'u1', '2026-12-20', '2027-01-02'
    );
    region('Finished').getByText('Paint the wall');
    region('Finished').getByText('Mon 28');
    region('Still open').getByText('Call Ana');
    expect(
        region('Learned').getByRole('link', { name: 'Risk' }).getAttribute('href')
    ).toBe('/study/l1');
    region('Gave in once').getByText(/tired/);
    await screen.findByRole('img', { name: 'Monaut' });
});

it('makes sense with nothing in it', async () => {
    open();
    await screen.findByRole('heading', { name: 'A quiet week' });
    for (const name of ['Finished', 'Still open', 'Learned', 'Routines'])
        expect(screen.queryByRole('region', { name })).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
});

it('goes through the weeks, without news in the old ones', async () => {
    open();
    await screen.findByRole('region', { name: 'The world' });
    expect(screen.queryByRole('link', { name: 'Week after' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'This week' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Week before' }));
    await screen.findByText('20 – 26 December');
    expect(screen.queryByRole('region', { name: 'The world' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Week before' }));
    await screen.findByText('13 – 19 December');
    fireEvent.click(screen.getByRole('link', { name: 'Week after' }));
    await screen.findByText('20 – 26 December');
    fireEvent.click(screen.getByRole('link', { name: 'This week' }));
    await screen.findByText('27 December 2026 – 2 January 2027');
});

it('opens the week in the address', async () => {
    open('/journal?week=2026-12-23');
    await screen.findByText('20 – 26 December');
});

it('shows the news, to read or to study', async () => {
    mocks.callServer.mockResolvedValue(
        news({
            ai: [item('A "new" model')],
            people: [item('Tests are good', { source: 'Martin Fowler' })],
        })
    );
    open();
    const link = await screen.findByRole('link', { name: 'A "new" model' });
    expect(mocks.callServer).toHaveBeenCalledWith('GET', 'news');
    expect(link.getAttribute('href')).toBe('https://news.example/1');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer');
    region('AI').getByText('OpenAI · 2 hours ago');
    region('People').getByText(/Martin Fowler/);
    // Nothing recent there
    expect(screen.queryByRole('region', { name: 'Security' })).toBeNull();

    fireEvent.click(region('AI').getByRole('button', { name: /Study this/ }));
    screen.getByText(
        'Help me study this in Astro: "A new model" (https://news.example/1)'
    );
    fireEvent.click(region('AI').getByRole('button', { name: /Study this/ }));
    expect(screen.queryByText(/Help me study this/)).toBeNull();
});

it.each([
    ['fail', () => mocks.callServer.mockRejectedValue(new Error('offline'))],
    ['were never read', () => mocks.callServer.mockResolvedValue({ ...news(), readAt: null })],
    ['have no server', () => mocks.hasServer.mockReturnValue(false)],
])('keeps your week when the news %s', async (_, prepare) => {
    prepare();
    open();
    await screen.findByText(/The news could not be loaded/);
    screen.getByRole('heading', { name: 'A quiet week' });
});

it('does not wait for the news', async () => {
    mocks.callServer.mockReturnValue(new Promise(() => {}));
    open();
    await screen.findByRole('heading', { name: 'A quiet week' });
    screen.getByText('Reading the news…');
});

it('says when the week could not be loaded', async () => {
    mocks.listTasksBetween.mockRejectedValue(new Error('offline'));
    open();
    await screen.findByText(/Could not load your week/);
    await screen.findByRole('region', { name: 'The world' });
});
