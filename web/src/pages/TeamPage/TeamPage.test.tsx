import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { XpNews } from '../../components/Team/XpNews';
import { reward, xpNews } from '../../services/team/reward';
import { TeamPage } from './TeamPage';

const mocks = vi.hoisted(() => ({
    getTeam: vi.fn(),
    choosePartner: vi.fn(),
    earn: vi.fn(),
}));

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));
vi.mock('../../elements/Sidebar/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('@afk/shared/team', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

beforeEach(() => {
    vi.resetAllMocks();
    queryClient.clear();
    xpNews.clear();
});
afterEach(() => vi.useRealTimers());

const open = () =>
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <TeamPage />
            </MemoryRouter>
        </QueryClientProvider>
    );
const task = { kind: 'task', id: 'a', day: '2026-12-27' } as const;

it('chooses the first partner', async () => {
    mocks.getTeam.mockResolvedValue(null);
    open();
    await screen.findByText('Choose your partner to start.');
    expect(screen.getAllByText('Lv 5')).toHaveLength(7);
    mocks.getTeam.mockResolvedValue({ partner: 'monaut', xp: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Choose Monaut' }));
    await screen.findByText('Your partner');
    expect(mocks.choosePartner).toHaveBeenCalledWith('db', 'u1', 'monaut');
    expect(screen.queryByRole('button', { name: 'Choose Monaut' })).toBeNull();
});

it('shows how far each one is', async () => {
    mocks.getTeam.mockResolvedValue({ partner: 'saevil', xp: { saevil: 100 } });
    open();
    await screen.findByText('Lv 6');
    expect(screen.getByText('118 XP to level 7')).toBeTruthy();
    expect(screen.getAllByText('91 XP to level 6')).toHaveLength(6);
});

it('tells what was gained, and goes away', async () => {
    vi.useFakeTimers();
    render(<XpNews />);
    mocks.earn.mockResolvedValue({ swamper: 'monaut', amount: 20, level: 6, grew: true });
    await act(() => reward('u1', task, true));
    expect(screen.getByRole('status').textContent).toBe(
        'Monaut gained 20 XP!Monaut grew to level 6!'
    );
    mocks.earn.mockResolvedValue({ swamper: 'monaut', amount: -20, level: 5, grew: false });
    await act(() => reward('u1', task, false));
    expect(screen.getByRole('status').textContent).toBe('Monaut gave back 20 XP.');
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.getByRole('status').textContent).toBe('');
});

it('keeps the order, and goes on after a failure', async () => {
    vi.spyOn(console, 'error').mockReturnValue();
    const order: boolean[] = [];
    mocks.earn.mockImplementationOnce(async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
        order.push(true);
        throw new Error('offline');
    });
    mocks.earn.mockImplementationOnce(async () => {
        order.push(false);
        return null;
    });
    reward('u1', task, true);
    await reward('u1', task, false);
    await waitFor(() => expect(order).toEqual([true, false]));
    expect(xpNews.get()).toBeNull();
});
