import type { Project, Task } from '@afk/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { ProjectsPage } from './ProjectsPage';

const mocks = vi.hoisted(() => ({
    getRemote: vi.fn(),
    listProjects: vi.fn(),
    createProject: vi.fn(),
    updateProject: vi.fn(),
    finishStep: vi.fn(),
    deleteProject: vi.fn(),
    listTasksBetween: vi.fn(),
    createTask: vi.fn(),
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

const TODAY = '2026-12-26';
const ants: Project = {
    id: 'p1',
    name: 'colony-assault',
    next: 'fix ant pathfinding',
    last: 'added the tunnel tiles',
    repoUrl: 'https://github.com/ana/colony-assault',
    notionUrl: '',
    updatedAt: 1,
};

const open = () =>
    render(
        <QueryClientProvider client={queryClient}>
            <ProjectsPage />
        </QueryClientProvider>
    );
const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
const button = (name: string) =>
    screen.getByRole<HTMLButtonElement>('button', { name });

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 9) });
    vi.stubGlobal('alert', vi.fn());
    vi.stubGlobal('confirm', vi.fn(() => true));
    queryClient.clear();
    mocks.getRemote.mockResolvedValue(null);
    mocks.listProjects.mockResolvedValue([ants]);
    mocks.listTasksBetween.mockResolvedValue([{ title: 'other', order: 4 } as Task]);
});
afterEach(() => vi.useRealTimers());

it('shows where each project stopped, with only the links it has', async () => {
    open();
    await screen.findByText('fix ant pathfinding');
    screen.getByText('added the tunnel tiles');
    expect(screen.getByRole('link', { name: /Repo/ }).getAttribute('href')).toBe(
        'https://github.com/ana/colony-assault'
    );
    expect(screen.queryByRole('link', { name: /Notion/ })).toBeNull();
});

it('adds a project', async () => {
    open();
    await screen.findByText('fix ant pathfinding');
    type('Name', ' moonroot ');
    type('Next step', 'draw the roots');
    click('Save');
    await waitFor(() =>
        expect(mocks.createProject).toHaveBeenCalledWith(
            'db',
            'u1',
            {
                name: 'moonroot',
                next: 'draw the roots',
                last: '',
                repoUrl: '',
                notionUrl: '',
            },
            expect.any(Date)
        )
    );
});

it.each(['javascript:alert(1)', 'http://github.com', 'github.com/ana', 'https://a b'])(
    'refuses %s as a link',
    async link => {
        open();
        await screen.findByText('fix ant pathfinding');
        type('Name', 'moonroot');
        expect(button('Save').disabled).toBe(false);
        type('Repo link', link);
        screen.getByText('Links must start with https://');
        expect(button('Save').disabled).toBe(true);
    }
);

it('finishes a step and asks for the next one', async () => {
    open();
    await screen.findByText('fix ant pathfinding');
    click('Step done: colony-assault');
    type("What's next?", ' test with 50 ants ');
    click('Save next step');
    await waitFor(() =>
        expect(mocks.finishStep).toHaveBeenCalledWith(
            'db',
            'u1',
            'p1',
            { finished: 'fix ant pathfinding', next: 'test with 50 ants' },
            expect.any(Date)
        )
    );
    await waitFor(() => expect(screen.queryByLabelText("What's next?")).toBeNull());
});

it('can finish a step without knowing the next one', async () => {
    open();
    await screen.findByText('fix ant pathfinding');
    click('Step done: colony-assault');
    click('Save next step');
    await waitFor(() =>
        expect(mocks.finishStep).toHaveBeenCalledWith(
            'db',
            'u1',
            'p1',
            { finished: 'fix ant pathfinding', next: '' },
            expect.any(Date)
        )
    );
});

it('sets a next step when there is none', async () => {
    mocks.listProjects.mockResolvedValue([{ ...ants, next: '' }]);
    open();
    await screen.findByText('Not decided yet');
    expect(screen.queryByRole('button', { name: /Add to today/ })).toBeNull();
    click('Set next step: colony-assault');
    expect(button('Save next step').disabled).toBe(true);
    type("What's next?", 'draw a queen');
    click('Save next step');
    await waitFor(() =>
        expect(mocks.finishStep).toHaveBeenCalledWith(
            'db',
            'u1',
            'p1',
            { finished: '', next: 'draw a queen' },
            expect.any(Date)
        )
    );
});

it('adds the step after the last task of today', async () => {
    open();
    await screen.findByText('fix ant pathfinding');
    await waitFor(() =>
        expect(button('Add to today: colony-assault').disabled).toBe(false)
    );
    click('Add to today: colony-assault');
    await waitFor(() =>
        expect(mocks.createTask).toHaveBeenCalledWith('db', 'u1', {
            title: 'colony-assault: fix ant pathfinding',
            description: '',
            day: TODAY,
            order: 5,
        })
    );
});

it('does not add the same step twice', async () => {
    mocks.listTasksBetween.mockResolvedValue([
        { title: 'colony-assault: fix ant pathfinding', order: 0 } as Task,
    ]);
    open();
    const added = await screen.findByRole<HTMLButtonElement>('button', {
        name: 'Added to today: colony-assault',
    });
    expect(added.disabled).toBe(true);
});

it('edits a project', async () => {
    open();
    await screen.findByText('fix ant pathfinding');
    click('Edit colony-assault');
    fireEvent.change(screen.getAllByLabelText('Name')[0], {
        target: { value: 'ants' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0]);
    await waitFor(() =>
        expect(mocks.updateProject).toHaveBeenCalledWith(
            'db',
            'u1',
            'p1',
            {
                name: 'ants',
                next: ants.next,
                last: ants.last,
                repoUrl: ants.repoUrl,
                notionUrl: '',
            },
            expect.any(Date)
        )
    );
});

it('deletes a project only after asking', async () => {
    vi.mocked(confirm).mockReturnValueOnce(false);
    open();
    await screen.findByText('fix ant pathfinding');
    click('Delete colony-assault');
    expect(mocks.deleteProject).not.toHaveBeenCalled();
    click('Delete colony-assault');
    await waitFor(() =>
        expect(mocks.deleteProject).toHaveBeenCalledWith('db', 'u1', 'p1')
    );
});

it('keeps what was typed when saving fails', async () => {
    mocks.finishStep.mockRejectedValue(new Error('offline'));
    open();
    await screen.findByText('fix ant pathfinding');
    click('Step done: colony-assault');
    type("What's next?", 'test with 50 ants');
    click('Save next step');
    await waitFor(() =>
        expect(alert).toHaveBeenCalledWith('Could not save. Try again.')
    );
    expect(screen.getByLabelText<HTMLInputElement>("What's next?").value).toBe(
        'test with 50 ants'
    );
});
