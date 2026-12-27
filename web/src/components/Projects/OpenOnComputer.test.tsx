import type { Project, RemoteStatus } from '@afk/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { OpenOnComputer } from './OpenOnComputer';

const mocks = vi.hoisted(() => ({ getRemote: vi.fn(), askToOpen: vi.fn() }));
vi.mock('../../config/firebase', () => ({ db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('@afk/shared', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

const ants = { id: 'p1', name: 'ants' } as Project;
const remote = (status: RemoteStatus, projectId = 'p1') => ({
    name: 'DESKTOP',
    projectId,
    status,
});
const wait = (time: number) =>
    act(async () => {
        await vi.advanceTimersByTimeAsync(time);
    });
const open = async () => {
    render(
        <QueryClientProvider client={queryClient}>
            <OpenOnComputer project={ants} />
        </QueryClientProvider>
    );
    await wait(10);
};
const button = () =>
    screen.getByRole<HTMLButtonElement>('button', { name: 'Open ants on DESKTOP' });
const ask = async () => {
    fireEvent.click(button());
    await wait(10);
};

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.stubGlobal('alert', vi.fn());
    queryClient.clear();
    mocks.askToOpen.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

it('shows nothing until a computer is chosen', async () => {
    mocks.getRemote.mockResolvedValue(null);
    await open();
    expect(screen.queryByRole('button')).toBeNull();
});

it('asks and shows the answer, not the one from last time', async () => {
    mocks.getRemote.mockResolvedValue(remote('opened'));
    await open();
    expect(screen.getByRole('status').textContent).toBe('');
    mocks.getRemote.mockResolvedValue(remote('opening'));
    await ask();
    expect(mocks.askToOpen).toHaveBeenCalledWith('db', 'u1', 'p1');
    expect(button().disabled).toBe(true);
    await wait(4_100);
    expect(screen.getByRole('status').textContent).toBe('');
    mocks.getRemote.mockResolvedValue(remote('opened'));
    await wait(4_100);
    screen.getByText('Opened on DESKTOP.');
    expect(button().disabled).toBe(false);
    const reads = mocks.getRemote.mock.calls.length;
    await wait(30_000);
    expect(mocks.getRemote).toHaveBeenCalledTimes(reads);
});

it.each<[RemoteStatus, RegExp]>([
    ['noApps', /Choose this project's apps/],
    ['failed', /did not open/],
])('explains %s', async (status, text) => {
    mocks.getRemote.mockResolvedValue(remote('idle', ''));
    await open();
    mocks.getRemote.mockResolvedValue(remote(status));
    await ask();
    await wait(4_100);
    screen.getByText(text);
});

it('gives up after a minute without an answer', async () => {
    mocks.getRemote.mockResolvedValue(remote('idle', ''));
    await open();
    mocks.getRemote.mockResolvedValue(remote('asked'));
    await ask();
    await wait(61_000);
    screen.getByText(/DESKTOP did not answer/);
    expect(button().disabled).toBe(false);
});

it('stops waiting when another project is asked for', async () => {
    mocks.getRemote.mockResolvedValue(remote('idle', ''));
    await open();
    mocks.getRemote.mockResolvedValue(remote('asked', 'p2'));
    await ask();
    await wait(4_100);
    expect(button().disabled).toBe(false);
});

it('can be pressed again when asking fails', async () => {
    mocks.getRemote.mockResolvedValue(remote('idle', ''));
    mocks.askToOpen.mockRejectedValue(new Error('offline'));
    await open();
    await ask();
    expect(alert).toHaveBeenCalled();
    expect(button().disabled).toBe(false);
});
