import type { Project, Routine, Task, Track } from '@afk/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { TodayPage } from './TodayPage';

const mocks = vi.hoisted(() => ({
    getRemote: vi.fn(),
    listTasksBetween: vi.fn(),
    setTaskDone: vi.fn(),
    createTask: vi.fn(),
    listTracks: vi.fn(),
    logTrack: vi.fn(),
    listProjects: vi.fn(),
    listRoutines: vi.fn(),
    listInbox: vi.fn(),
    addToInbox: vi.fn(),
    setRoutineDone: vi.fn(),
}));

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));
vi.mock('../../services/extensionBridge', () => ({ notifyExtension: vi.fn() }));
vi.mock('@afk/shared', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

const listTodoLessons = vi.hoisted(() => vi.fn());
vi.mock('@afk/shared/study', async importOriginal => ({
    ...(await importOriginal<object>()),
    listTodoLessons,
}));

const TODAY = '2026-12-26';
const task = (id: string, order: number, status: Task['status']): Task => ({
    id,
    order,
    status,
    day: TODAY,
    title: `task ${id}`,
    description: '',
    type: 'binary',
    urgent: false,
    important: false,
    conclusionDate: null,
});
const track = (name: string, changes: Partial<Track> = {}): Track => ({
    id: name,
    name,
    unit: 'pages',
    total: 600,
    done: 200,
    dueDay: '2027-01-14',
    studyDays: [0, 1, 2, 3, 4, 5, 6],
    weekTarget: null,
    logDay: null,
    logAmount: 0,
    weekAmount: 0,
    ...changes,
});

const project = (name: string): Project => ({
    id: name,
    name,
    next: `next in ${name}`,
    last: '',
    repoUrl: '',
    notionUrl: '',
    updatedAt: 1,
});

const routine = (name: string, changes: Partial<Routine> = {}): Routine => ({
    id: name,
    name,
    time: '',
    days: [0, 1, 2, 3, 4, 5, 6],
    monthly: null,
    doneDays: [],
    ...changes,
});

const open = (yesterday = false) =>
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <TodayPage yesterday={yesterday} />
            </MemoryRouter>
        </QueryClientProvider>
    );

const team = vi.hoisted(() => ({ getTeam: vi.fn(), earn: vi.fn() }));
vi.mock('@afk/shared/team', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...team,
}));
vi.mock('../../elements/Sidebar/Sidebar', () => ({ Sidebar: () => null }));

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 9) });
    vi.stubGlobal('alert', vi.fn());
    queryClient.clear();
    mocks.getRemote.mockResolvedValue(null);
    mocks.listTasksBetween.mockResolvedValue([
        task('a', 0, 'onCourse'),
        task('b', 4, 'done'),
    ]);
    listTodoLessons.mockResolvedValue([]);
    mocks.listTracks.mockResolvedValue([track('Book')]);
    mocks.listProjects.mockResolvedValue([]);
    mocks.listRoutines.mockResolvedValue([]);
    mocks.listInbox.mockResolvedValue([]);
    team.getTeam.mockResolvedValue(null);
    team.earn.mockResolvedValue(null);
});
afterEach(() => vi.useRealTimers());

it('shows the partner, and gives it XP for each thing finished', async () => {
    team.getTeam.mockResolvedValue({ partner: 'monaut', xp: { monaut: 91 } });
    mocks.listRoutines.mockResolvedValue([routine('Water')]);
    mocks.listTracks.mockResolvedValue([
        track('Book', { logDay: TODAY, logAmount: 30, done: 230 }),
    ]);
    open();
    await screen.findByText('Lv 6');
    const gave = (kind: string, id: string, done: boolean) =>
        waitFor(() =>
            expect(team.earn).toHaveBeenLastCalledWith(
                'db',
                'u1',
                { kind, id, day: TODAY },
                done
            )
        );
    fireEvent.click(await screen.findByLabelText('task b'));
    await gave('task', 'b', false);
    fireEvent.click(await screen.findByLabelText(/Water/));
    await gave('routine', 'Water', true);
    fireEvent.click(await screen.findByRole('button', { name: 'Undo today' }));
    // What was read back says it is still met
    await gave('track', 'Book', true);
});

it("loads and ticks today's tasks", async () => {
    open();
    const first = await screen.findByLabelText('task a');
    expect(mocks.listTasksBetween).toHaveBeenCalledWith('db', 'u1', TODAY, TODAY);
    expect(screen.getByLabelText<HTMLInputElement>('task b').checked).toBe(true);

    fireEvent.click(first);
    await waitFor(() =>
        expect(mocks.setTaskDone).toHaveBeenCalledWith(
            'db',
            'u1',
            'a',
            true,
            expect.any(Date)
        )
    );
});

it('adds a task after the last one', async () => {
    open();
    await screen.findByLabelText('task a');
    const input = screen.getByLabelText<HTMLInputElement>('New task for today');
    fireEvent.change(input, { target: { value: '  Buy ink ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
        expect(mocks.createTask).toHaveBeenCalledWith('db', 'u1', {
            title: 'Buy ink',
            description: '',
            day: TODAY,
            order: 5,
        })
    );
    await waitFor(() => expect(input.value).toBe(''));
});

it('suggests what is left today and logs another amount', async () => {
    open();
    await screen.findByText(/Today, pages: 20/);
    const input = screen.getByLabelText<HTMLInputElement>('pages done in Book');
    expect(input.value).toBe('20');

    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log' }));
    await waitFor(() =>
        expect(mocks.logTrack).toHaveBeenCalledWith('db', 'u1', 'Book', 12, TODAY)
    );
});

it('undoes everything logged today', async () => {
    mocks.listTracks.mockResolvedValue([
        track('Book', { done: 212, logDay: TODAY, logAmount: 12 }),
    ]);
    open();
    await screen.findByText(/Today, pages: 12 of 20/);
    fireEvent.click(screen.getByRole('button', { name: 'Undo today' }));
    await waitFor(() =>
        expect(mocks.logTrack).toHaveBeenCalledWith('db', 'u1', 'Book', -12, TODAY)
    );
});

it('shows how a weekly target is going, and suggests one', async () => {
    const week = { weekTarget: 10, logDay: '2026-12-24', logAmount: 1 };
    mocks.listTracks.mockResolvedValue([
        track('Drawings', { ...week, weekAmount: 3 }),
        track('Songs', { ...week, weekAmount: 10 }),
    ]);
    open();
    await screen.findByText(/This week, pages: 3 of 10/);
    screen.getByText(/Done for this week, pages: 10/);
    expect(
        screen.getAllByRole<HTMLInputElement>('spinbutton').map(({ value }) => value)
    ).toEqual(['1', '']);
    expect(screen.queryByText('Undo today')).toBeNull();
});

it('leaves out tracks with nothing to do today', async () => {
    mocks.listTracks.mockResolvedValue([
        track('Weekday course', { studyDays: [1, 2, 3, 4, 5] }),
        track('Old book', { done: 600 }),
        track('Finished today', { done: 600, logDay: TODAY, logAmount: 5 }),
        track('Late', { dueDay: '2026-12-20' }),
    ]);
    open();
    const section = (await screen.findByText('Late')).closest('section')!;
    const names = within(section)
        .getAllByRole('listitem')
        .map(item => item.querySelector('strong')!.textContent);
    expect(names).toEqual(['Finished today', 'Late']);
    screen.getByText(/Past the due date, pages left: 400/);
});

it('says so when saving fails, and keeps what was typed', async () => {
    mocks.logTrack.mockRejectedValue(new Error('offline'));
    open();
    const input = await screen.findByLabelText<HTMLInputElement>('pages done in Book');
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log' }));
    await waitFor(() =>
        expect(alert).toHaveBeenCalledWith('Could not save. Try again.')
    );
    expect(input.value).toBe('12');
});

it('shows only the project updated last, and can add its step to today', async () => {
    mocks.listProjects.mockResolvedValue([project('newest'), project('older')]);
    open();
    await screen.findByText('next in newest');
    expect(screen.queryByText('next in older')).toBeNull();
    expect(
        screen.getByRole('link', { name: 'See all projects' }).getAttribute('href')
    ).toBe('/projects');

    await screen.findByLabelText('task a');
    fireEvent.click(screen.getByRole('button', { name: 'Add to today: newest' }));
    await waitFor(() =>
        expect(mocks.createTask).toHaveBeenCalledWith(
            'db',
            'u1',
            expect.objectContaining({ title: 'newest: next in newest', order: 5 })
        )
    );
});

it('offers to add the first project when there is none', async () => {
    open();
    const link = await screen.findByRole('link', { name: 'Add your first project' });
    expect(link.getAttribute('href')).toBe('/projects');
});

it("shows and ticks only today's routines", async () => {
    mocks.listRoutines.mockResolvedValue([
        routine('Exercise', {
            time: '20:00',
            doneDays: ['2026-12-24', '2026-12-25'],
        }),
        routine('Water', { doneDays: [TODAY] }),
        routine('Plan', { days: [1, 2, 3, 4, 5] }),
        routine('Rent', { monthly: { day: 24, from: '2026-01-01' } }),
        routine('Phone', {
            monthly: { day: 5, from: '2026-01-01' },
            doneDays: ['2026-12-06'],
        }),
    ]);
    open();
    const exercise = await screen.findByLabelText<HTMLInputElement>(/Exercise/);
    const water = screen.getByLabelText<HTMLInputElement>(/Water/);
    expect([exercise.checked, water.checked]).toEqual([false, true]);
    expect(screen.queryByLabelText(/Plan/)).toBeNull();
    screen.getByLabelText(/Rent/);
    expect(screen.queryByLabelText(/Phone/)).toBeNull();
    screen.getByText('20:00');
    screen.getByText('2 in a row');
    expect(screen.queryByText('1 in a row')).toBeNull();

    fireEvent.click(exercise);
    await waitFor(() =>
        expect(mocks.setRoutineDone).toHaveBeenLastCalledWith(
            'db', 'u1', 'Exercise', TODAY, true
        )
    );
    await waitFor(() => expect(water.disabled).toBe(false));
    fireEvent.click(water);
    await waitFor(() =>
        expect(mocks.setRoutineDone).toHaveBeenLastCalledWith(
            'db', 'u1', 'Water', TODAY, false
        )
    );
});

it.each([
    ['See all routines', [routine('Plan', { days: [1] })]],
    ['Add your first routine', []],
])('says there are no routines today: %s', async (link, routines) => {
    mocks.listRoutines.mockResolvedValue(routines);
    open();
    await screen.findByText('No routines for today.');
    expect(
        screen.getByRole('link', { name: link }).getAttribute('href')
    ).toBe('/routines');
});

it('leaves a routine unticked when saving fails', async () => {
    mocks.listRoutines.mockResolvedValue([routine('Water')]);
    mocks.setRoutineDone.mockRejectedValue(new Error('offline'));
    open();
    const water = await screen.findByLabelText<HTMLInputElement>(/Water/);
    fireEvent.click(water);
    await waitFor(() =>
        expect(alert).toHaveBeenCalledWith('Could not save. Try again.')
    );
    expect(water.checked).toBe(false);
});

it('writes something down for later', async () => {
    open();
    await screen.findByRole('link', { name: 'Inbox: empty' });
    const input = screen.getByLabelText<HTMLInputElement>('Write it down for later');
    fireEvent.change(input, { target: { value: ' Call the dentist ' } });
    mocks.listInbox.mockResolvedValue([{ id: 'n1', text: 'Call the dentist' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
        expect(mocks.addToInbox).toHaveBeenCalledWith(
            'db', 'u1', 'Call the dentist', expect.any(Date)
        )
    );
    const link = await screen.findByRole('link', { name: 'Inbox: 1 to sort' });
    expect(link.getAttribute('href')).toBe('/inbox');
    expect(input.value).toBe('');
});

const YESTERDAY = '2026-12-25';

it('fills in yesterday, and goes back to today', async () => {
    mocks.listTasksBetween.mockResolvedValue([
        { ...task('a', 0, 'onCourse'), day: YESTERDAY },
    ]);
    mocks.listRoutines.mockResolvedValue([
        routine('Water', { doneDays: [TODAY] }),
        // It was a Friday
        routine('Saturdays', { days: [6] }),
        routine('Rent', {
            monthly: { day: 5, from: '2026-01-01' },
            doneDays: [TODAY],
        }),
    ]);
    open(true);
    screen.getByRole('heading', { name: 'Yesterday' });
    screen.getByText('Friday, 25 December');
    expect(screen.queryByLabelText('Write it down for later')).toBeNull();
    expect(screen.queryByText('Pick up where you left off')).toBeNull();
    expect(
        screen.getByRole('link', { name: /Back to today/ }).getAttribute('href')
    ).toBe('/today');

    fireEvent.click(await screen.findByLabelText('task a'));
    expect(mocks.listTasksBetween).toHaveBeenCalledWith('db', 'u1', YESTERDAY, YESTERDAY);
    // Late ticks count in the limit of the day they are ticked
    await waitFor(() =>
        expect(team.earn).toHaveBeenLastCalledWith(
            'db', 'u1', { kind: 'task', id: 'a', day: TODAY }, true
        )
    );

    const water = await screen.findByLabelText<HTMLInputElement>(/Water/);
    expect(water.checked).toBe(false);
    expect(screen.queryByLabelText(/Saturdays|Rent/)).toBeNull();
    fireEvent.click(water);
    await waitFor(() =>
        expect(mocks.setRoutineDone).toHaveBeenCalledWith(
            'db', 'u1', 'Water', YESTERDAY, true
        )
    );
    await waitFor(() =>
        expect(team.earn).toHaveBeenLastCalledWith(
            'db', 'u1', { kind: 'routine', id: 'Water', day: YESTERDAY }, true
        )
    );
});

it('adds what was done yesterday to yesterday', async () => {
    mocks.listTasksBetween.mockResolvedValue([]);
    open(true);
    await screen.findByText('There were no tasks yesterday.');
    fireEvent.change(screen.getByLabelText('Something else you did yesterday'), {
        target: { value: 'Buy ink' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
        expect(mocks.createTask).toHaveBeenCalledWith(
            'db', 'u1', expect.objectContaining({ day: YESTERDAY })
        )
    );
});

it('logs and undoes what was studied yesterday', async () => {
    mocks.listTracks.mockResolvedValue([track('Book', { dueDay: '2027-01-13' })]);
    open(true);
    await screen.findByText(/Yesterday, pages: 20/);
    mocks.listTracks.mockResolvedValue([
        track('Book', { done: 220, logDay: YESTERDAY, logAmount: 20, dueDay: '2027-01-13' }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Log' }));
    await waitFor(() =>
        expect(mocks.logTrack).toHaveBeenCalledWith('db', 'u1', 'Book', 20, YESTERDAY)
    );
    await waitFor(() =>
        expect(team.earn).toHaveBeenLastCalledWith(
            'db', 'u1', { kind: 'track', id: 'Book', day: YESTERDAY }, true
        )
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Undo yesterday' }));
    await waitFor(() =>
        expect(mocks.logTrack).toHaveBeenCalledWith('db', 'u1', 'Book', -20, YESTERDAY)
    );
});

it('only adds to the total when something was logged today, and keeps the XP', async () => {
    mocks.listTracks.mockResolvedValue([
        track('Book', { done: 220, logDay: TODAY, logAmount: 20 }),
    ]);
    open(true);
    await screen.findByText(/Total, pages: 220 of 600. You already logged/);
    const input = screen.getByLabelText<HTMLInputElement>('pages done in Book');
    expect(input.value).toBe('');
    fireEvent.change(input, { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log' }));
    await waitFor(() =>
        expect(mocks.logTrack).toHaveBeenCalledWith('db', 'u1', 'Book', 7, YESTERDAY)
    );
    await waitFor(() => expect(input.value).toBe(''));
    expect(team.earn).not.toHaveBeenCalled();
});

it('shows study only today, and works without it', async () => {
    listTodoLessons.mockResolvedValue([
        { id: 'l1', title: 'A lesson', status: 'todo', openDay: TODAY, minutes: 5 },
    ]);
    const { unmount } = open();
    await screen.findByRole('link', { name: /A lesson/ });
    unmount();
    queryClient.clear();
    listTodoLessons.mockRejectedValue(new Error('offline'));
    open();
    await screen.findByText('task a');
    expect(screen.queryByText('Study')).toBeNull();
});
