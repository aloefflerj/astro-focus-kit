import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { ModalProvider } from '../../contexts/ModalProvider';
import { PageLayoutProvider } from '../../contexts/PageLayoutProvider';
import { LandingPage } from './LandingPage';

const mocks = vi.hoisted(() => ({
    getProfile: vi.fn(),
    procrastinate: vi.fn(),
    stopProcrastinating: vi.fn(),
    notifyExtension: vi.fn(),
    openSite: vi.fn(),
    getTeam: vi.fn(),
    useAuth: vi.fn(),
}));

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: mocks.useAuth }));
vi.mock('../../services/extensionBridge', () => ({
    notifyExtension: mocks.notifyExtension,
}));
vi.mock('../../common/utils/openSite', () => ({ openSite: mocks.openSite }));
vi.mock('@afk/shared', async importOriginal => ({
    ...(await importOriginal<object>()),
    getProfile: mocks.getProfile,
    procrastinate: mocks.procrastinate,
    stopProcrastinating: mocks.stopProcrastinating,
}));
vi.mock('@afk/shared/team', async importOriginal => ({
    ...(await importOriginal<object>()),
    getTeam: mocks.getTeam,
}));

const alert = vi.fn();

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('alert', alert);
    queryClient.clear();
    mocks.useAuth.mockReturnValue({ ready: true, uid: 'u1' });
    mocks.getTeam.mockResolvedValue(null);
    mocks.getProfile.mockResolvedValue({
        name: '',
        sites: { yt: 'youtube.com' },
        procrastinationMinutes: 7,
        procrastinatingUntil: null,
        focusUntil: null,
    });
    mocks.procrastinate.mockResolvedValue(1);
    mocks.notifyExtension.mockResolvedValue(undefined);
});

function open(path = '/block/yt') {
    render(
        <QueryClientProvider client={queryClient}>
            <ModalProvider>
                <PageLayoutProvider>
                    <MemoryRouter initialEntries={[path]}>
                        <Routes>
                            <Route path='/' element={<p>tasks page</p>} />
                            <Route
                                path='/block/:siteId'
                                element={<LandingPage block={true} />}
                            />
                            <Route
                                path='/quotes'
                                element={<LandingPage block={false} />}
                            />
                        </Routes>
                    </MemoryRouter>
                </PageLayoutProvider>
            </ModalProvider>
        </QueryClientProvider>
    );
}

async function openReasonForm(reason: string) {
    open();
    await screen.findByText('youtube.com blocked.');
    fireEvent.click(screen.getByText('I Want to Go Anyway'));
    const input = screen.getByPlaceholderText<HTMLTextAreaElement>(
        'do you have any reason to go procrastinate?'
    );
    fireEvent.change(input, { target: { value: reason } });
    return input;
}

it('asks for a reason before letting the user go', async () => {
    await openReasonForm('   ');
    fireEvent.click(screen.getByText('GO'));
    expect(alert).toHaveBeenCalledWith('Write a reason first');
    expect(mocks.procrastinate).not.toHaveBeenCalled();
});

it('saves one reason when GO is clicked twice', async () => {
    await openReasonForm('Tired');
    fireEvent.click(screen.getByText('GO'));
    fireEvent.click(screen.getByText('GO'));
    await waitFor(() => expect(mocks.openSite).toHaveBeenCalledWith('youtube.com'));
    expect(mocks.procrastinate).toHaveBeenCalledTimes(1);
    expect(mocks.procrastinate).toHaveBeenCalledWith(
        'db',
        'u1',
        { content: 'Tired', siteId: 'yt', siteUrl: 'youtube.com' },
        7,
        expect.any(Date)
    );
});

it('ignores GO while the site is still opening', async () => {
    await openReasonForm('Tired');
    fireEvent.click(screen.getByText('GO'));
    await waitFor(() => expect(mocks.openSite).toHaveBeenCalled());
    await act(async () => {});
    fireEvent.click(screen.getByText('GO'));
    expect(mocks.procrastinate).toHaveBeenCalledTimes(1);
});

it('works again when the browser brings the page back', async () => {
    await openReasonForm('Tired');
    fireEvent.click(screen.getByText('GO'));
    await waitFor(() => expect(mocks.openSite).toHaveBeenCalled());
    act(() => {
        const event = new Event('pageshow');
        Object.assign(event, { persisted: true });
        window.dispatchEvent(event);
    });
    fireEvent.click(screen.getByText('GO'));
    expect(mocks.procrastinate).toHaveBeenCalledTimes(2);
});

it('waits for the extension before going to the site', async () => {
    let answer = () => {};
    mocks.notifyExtension.mockReturnValue(
        new Promise<void>(resolve => (answer = resolve))
    );
    await openReasonForm('Tired');
    fireEvent.click(screen.getByText('GO'));
    await waitFor(() => expect(mocks.notifyExtension).toHaveBeenCalled());
    expect(mocks.openSite).not.toHaveBeenCalled();
    answer();
    await waitFor(() => expect(mocks.openSite).toHaveBeenCalled());
});

it('keeps the text and can be retried when saving fails', async () => {
    mocks.procrastinate.mockRejectedValueOnce(new Error('offline'));
    const input = await openReasonForm('Tired');
    fireEvent.click(screen.getByText('GO'));
    await waitFor(() =>
        expect(alert).toHaveBeenCalledWith('Could not save. Try again.')
    );
    expect(input.value).toBe('Tired');
    expect(mocks.openSite).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('GO'));
    await waitFor(() => expect(mocks.openSite).toHaveBeenCalled());
});

it('says when focus time is the reason', async () => {
    const profile = await mocks.getProfile();
    mocks.getProfile.mockResolvedValue({
        ...profile,
        focusUntil: Date.now() + 60_000,
    });
    open();
    await screen.findByText(/You are focusing until/);
    screen.getByText('I Want to Go Anyway');
});

it('offers only the way back when the site is not on the list', async () => {
    open('/block/unknown');
    await screen.findByText('Site blocked.');
    expect(screen.queryByText('I Want to Go Anyway')).toBeNull();
});

it('ends procrastination when going back to the tasks', async () => {
    open();
    await screen.findByText('youtube.com blocked.');
    fireEvent.click(screen.getByText('Go Back to Tasks'));
    await screen.findByText('tasks page');
    expect(mocks.stopProcrastinating).toHaveBeenCalledWith('db', 'u1');
    expect(mocks.notifyExtension).toHaveBeenCalled();
});

const character = () => document.querySelector<HTMLImageElement>('.landingPage img')?.src;

it.each(['/quotes', '/block/yt'])('draws the partner at %s', async path => {
    mocks.getTeam.mockResolvedValue({ partner: 'starik', xp: {} });
    open(path);
    // Nobody yet, instead of the wizard first
    expect(character()).toBeUndefined();
    await waitFor(() => expect(character()).toContain('standing/starik'));
});

it('draws the wizard without a partner', async () => {
    open('/quotes');
    await waitFor(() => expect(character()).toContain('wizard'));
});

it('draws the wizard when the team cannot be read', async () => {
    vi.spyOn(console, 'error').mockReturnValue();
    queryClient.setQueryDefaults(['team'], { retry: false });
    mocks.getTeam.mockRejectedValue(new Error('offline'));
    open('/quotes');
    await waitFor(() => expect(character()).toContain('wizard'));
});

it('draws the wizard signed out, once that is known', async () => {
    mocks.useAuth.mockReturnValue({ ready: false, uid: null });
    open('/quotes');
    expect(character()).toBeUndefined();
    cleanup();
    mocks.useAuth.mockReturnValue({ ready: true, uid: null });
    open('/quotes');
    expect(character()).toContain('wizard');
    expect(mocks.getTeam).not.toHaveBeenCalled();
});
