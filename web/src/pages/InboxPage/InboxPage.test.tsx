import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { InboxPage } from './InboxPage';

const mocks = vi.hoisted(() => ({
    listInbox: vi.fn(),
    addToInbox: vi.fn(),
    inboxToTask: vi.fn(),
    inboxToList: vi.fn(),
    deleteInboxItem: vi.fn(),
    listLists: vi.fn(),
}));
const notifyExtension = vi.hoisted(() => vi.fn());

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));
vi.mock('../../services/extensionBridge', () => ({ notifyExtension }));
vi.mock('../../elements/Sidebar/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('@afk/shared', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

const open = async () => {
    render(
        <QueryClientProvider client={queryClient}>
            <InboxPage />
        </QueryClientProvider>
    );
    await screen.findByText('Call the dentist');
};
const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 9) });
    vi.stubGlobal('alert', vi.fn());
    vi.stubGlobal('confirm', vi.fn(() => true));
    queryClient.clear();
    mocks.listInbox.mockResolvedValue([{ id: 'n1', text: 'Call the dentist' }]);
    mocks.listLists.mockResolvedValue([
        { id: 'l1', name: 'Shopping', items: [] },
        { id: 'l2', name: 'Health', items: [] },
    ]);
});
afterEach(() => vi.useRealTimers());

it('makes a task for today and tells the extension', async () => {
    await open();
    click('Do today: Call the dentist');
    await waitFor(() => expect(notifyExtension).toHaveBeenCalled());
    expect(mocks.inboxToTask).toHaveBeenCalledWith(
        'db', 'u1', 'n1', '2026-12-26'
    );
});

it('moves to the chosen list, and the first one when none is chosen', async () => {
    await open();
    const select = await screen.findByLabelText<HTMLSelectElement>(
        'List for: Call the dentist'
    );
    expect(select.value).toBe('l1');
    fireEvent.change(select, { target: { value: 'l2' } });
    click('Add to list: Call the dentist');
    await waitFor(() =>
        expect(mocks.inboxToList).toHaveBeenCalledWith(
            'db', 'u1', 'n1', 'l2', expect.any(Date)
        )
    );
    expect(notifyExtension).not.toHaveBeenCalled();
});

it('offers no list when there is none', async () => {
    mocks.listLists.mockResolvedValue([]);
    await open();
    expect(screen.queryByRole('button', { name: /Add to list/ })).toBeNull();
});

it('deletes only after asking', async () => {
    vi.mocked(confirm).mockReturnValueOnce(false);
    await open();
    click('Delete: Call the dentist');
    expect(mocks.deleteInboxItem).not.toHaveBeenCalled();
    click('Delete: Call the dentist');
    await waitFor(() =>
        expect(mocks.deleteInboxItem).toHaveBeenCalledWith('db', 'u1', 'n1')
    );
});
