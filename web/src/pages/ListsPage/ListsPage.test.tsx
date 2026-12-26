import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { ListsPage } from './ListsPage';

const mocks = vi.hoisted(() => ({
    listLists: vi.fn(),
    createList: vi.fn(),
    renameList: vi.fn(),
    deleteList: vi.fn(),
    addListItem: vi.fn(),
    setListItemDone: vi.fn(),
    deleteListItems: vi.fn(),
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

const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
const box = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

beforeEach(async () => {
    vi.resetAllMocks();
    vi.stubGlobal('alert', vi.fn());
    vi.stubGlobal('confirm', vi.fn(() => true));
    queryClient.clear();
    mocks.listLists.mockResolvedValue([
        {
            id: 'l1',
            name: 'Shopping',
            items: [
                { id: 'i1', text: 'Bread', done: true },
                { id: 'i2', text: 'Coffee', done: false },
            ],
        },
        { id: 'l2', name: 'Food', items: [] },
    ]);
    render(
        <QueryClientProvider client={queryClient}>
            <ListsPage />
        </QueryClientProvider>
    );
    await screen.findByText('Shopping');
});

it('shows each list with its items', () => {
    expect([box('Bread').checked, box('Coffee').checked]).toEqual([true, false]);
    screen.getByText('Nothing here yet.');
});

it('adds a list and an item', async () => {
    type('New list', ' Films ');
    click('Add list');
    await waitFor(() =>
        expect(mocks.createList).toHaveBeenCalledWith(
            'db', 'u1', 'Films', expect.any(Date)
        )
    );
    type('Add to Food', 'Soup');
    fireEvent.submit(screen.getByLabelText('Add to Food'));
    await waitFor(() =>
        expect(mocks.addListItem).toHaveBeenCalledWith(
            'db', 'u1', 'l2', 'Soup', expect.any(Date)
        )
    );
    await waitFor(() => expect(box('Add to Food').value).toBe(''));
});

it('shows a tick before it is saved, and takes it back if that fails', async () => {
    let fail = (_: Error) => {};
    mocks.setListItemDone.mockReturnValue(
        new Promise((_, reject) => (fail = reject))
    );
    fireEvent.click(box('Coffee'));
    await waitFor(() => expect(box('Coffee').checked).toBe(true));
    expect(mocks.setListItemDone).toHaveBeenCalledWith('db', 'u1', 'i2', true);
    fail(new Error('offline'));
    await waitFor(() => expect(box('Coffee').checked).toBe(false));
    expect(alert).toHaveBeenCalledWith('Could not save. Try again.');
});

it('clears only what is ticked', async () => {
    expect(screen.queryByRole('button', { name: 'Clear ticked in Food' })).toBeNull();
    click('Clear ticked in Shopping');
    await waitFor(() =>
        expect(mocks.deleteListItems).toHaveBeenCalledWith('db', 'u1', ['i1'])
    );
});

it('renames a list', async () => {
    click('Rename Food');
    expect(box('New name').value).toBe('Food');
    type('New name', 'Dinner');
    click('Rename');
    await waitFor(() =>
        expect(mocks.renameList).toHaveBeenCalledWith('db', 'u1', 'l2', 'Dinner')
    );
    await waitFor(() => expect(screen.queryByLabelText('New name')).toBeNull());
});

it('deletes a list only after asking', async () => {
    vi.mocked(confirm).mockReturnValueOnce(false);
    click('Delete Shopping');
    expect(mocks.deleteList).not.toHaveBeenCalled();
    click('Delete Shopping');
    await waitFor(() =>
        expect(mocks.deleteList).toHaveBeenCalledWith('db', 'u1', 'l1')
    );
});
