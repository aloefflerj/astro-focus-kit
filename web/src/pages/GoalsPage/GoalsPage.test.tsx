import type { Goal } from '@afk/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { GoalsPage } from './GoalsPage';

const mocks = vi.hoisted(() => ({
    listGoals: vi.fn(),
    createGoal: vi.fn(),
    updateGoal: vi.fn(),
    setGoalDone: vi.fn(),
    deleteGoal: vi.fn(),
    listProjects: vi.fn(),
    listTracks: vi.fn(),
    listRoutines: vi.fn(),
}));

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));
vi.mock('../../services/extensionBridge', () => ({ notifyExtension: vi.fn() }));
vi.mock('../../elements/Sidebar/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('@afk/shared', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

const input = {
    name: 'Publish a game',
    year: 2027,
    next: 'Finish the demo',
    projectIds: ['p1', 'deleted'],
    trackIds: ['t1'],
    routineIds: ['r1'],
};
const goal: Goal = { id: 'g1', done: false, ...input };

const open = async () => {
    render(
        <QueryClientProvider client={queryClient}>
            <GoalsPage />
        </QueryClientProvider>
    );
    await screen.findByText('Next: Finish the demo');
    await screen.findByLabelText('Exercise');
};
const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 9) });
    vi.stubGlobal('alert', vi.fn());
    vi.stubGlobal('confirm', vi.fn(() => true));
    queryClient.clear();
    mocks.listGoals.mockResolvedValue([goal]);
    mocks.listProjects.mockResolvedValue([
        { id: 'p1', name: 'Lamparina', next: 'Draw the map' },
        { id: 'p2', name: 'Site', next: '' },
    ]);
    mocks.listTracks.mockResolvedValue([
        { id: 't1', name: 'Book', done: 200, total: 600, unit: 'pages' },
    ]);
    mocks.listRoutines.mockResolvedValue([
        {
            id: 'r1',
            name: 'Exercise',
            days: [0, 1, 2, 3, 4, 5, 6],
            doneDays: ['2026-12-24', '2026-12-25'],
        },
    ]);
});
afterEach(() => vi.useRealTimers());

it('shows how what it links to is going, without what was deleted', async () => {
    await open();
    screen.getByRole('heading', { name: '2027' });
    const card = screen.getByText('Publish a game').closest('section')!;
    expect([...card.querySelectorAll('li')].map(li => li.textContent)).toEqual([
        'Lamparina: Draw the map',
        'Book: 200 of 600 pages, 33%',
        'Exercise: 2 in a row',
    ]);
});

it('shows a percentage bar for tracks and monthly routines', async () => {
    mocks.listTracks.mockResolvedValue([
        { id: 't1', name: 'Drawing', done: 35, total: 100, unit: '%' },
    ]);
    mocks.listRoutines.mockResolvedValue([
        {
            id: 'r1',
            name: 'Exercise',
            days: [0, 1, 2, 3, 4, 5, 6],
            monthly: { day: 1, from: '2026-12-26' },
            doneDays: ['2027-01-09', '2027-02-01', '2027-03-20'],
        },
    ]);
    await open();
    const bar = (name: string) =>
        screen.getByRole<HTMLProgressElement>('progressbar', { name }).value;
    expect(bar('Drawing: 35%')).toBe(35);
    expect(bar('Exercise: 3 of 12 months, 25%')).toBe(25);
    expect(screen.getAllByRole('progressbar')).toHaveLength(2);
});

it('adds a goal, for the next year when it is December', async () => {
    await open();
    type('Goal', ' Run 10 km ');
    fireEvent.click(screen.getByLabelText('Exercise'));
    click('Save');
    await waitFor(() =>
        expect(mocks.createGoal).toHaveBeenCalledWith('db', 'u1', {
            name: 'Run 10 km',
            year: 2027,
            next: '',
            projectIds: [],
            trackIds: [],
            routineIds: ['r1'],
        })
    );
});

it.each(['', '27', '1999', 'soon'])('does not take "%s" as a year', async year => {
    await open();
    type('Goal', 'Run');
    type('Year', year);
    expect(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled
    ).toBe(true);
});

it('edits a goal and keeps its links', async () => {
    await open();
    click('Edit Publish a game');
    fireEvent.change(screen.getAllByLabelText('Next step (optional)')[0], {
        target: { value: 'Record the trailer' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0]);
    await waitFor(() =>
        expect(mocks.updateGoal).toHaveBeenCalledWith('db', 'u1', 'g1', {
            ...input,
            next: 'Record the trailer',
        })
    );
});

it('marks a goal as done', async () => {
    await open();
    click('Mark as done: Publish a game');
    await waitFor(() =>
        expect(mocks.setGoalDone).toHaveBeenCalledWith('db', 'u1', 'g1', true)
    );
});

it('deletes a goal only after asking', async () => {
    vi.mocked(confirm).mockReturnValueOnce(false);
    await open();
    click('Delete Publish a game');
    expect(mocks.deleteGoal).not.toHaveBeenCalled();
    click('Delete Publish a game');
    await waitFor(() =>
        expect(mocks.deleteGoal).toHaveBeenCalledWith('db', 'u1', 'g1')
    );
});
