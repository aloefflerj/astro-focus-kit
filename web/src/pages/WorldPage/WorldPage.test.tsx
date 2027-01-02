import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { WorldPage } from './WorldPage';

const mocks = vi.hoisted(() => ({
    getWorld: vi.fn(),
    addFence: vi.fn(),
    renameFence: vi.fn(),
    openFence: vi.fn(),
    deleteFence: vi.fn(),
    addSheep: vi.fn(),
    getPicture: vi.fn(),
    deleteSheep: vi.fn(),
}));
const shareWorld = vi.hoisted(() => vi.fn());
const shrinkPicture = vi.hoisted(() => vi.fn());
const getTeam = vi.hoisted(() => vi.fn());

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));
vi.mock('../../elements/Sidebar/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('../../common/utils/shrinkPicture', () => ({ shrinkPicture }));
vi.mock('@afk/shared/team', async importOriginal => ({
    ...(await importOriginal<object>()),
    getTeam,
}));
vi.mock('@afk/shared/visits', async importOriginal => ({
    ...(await importOriginal<object>()),
    shareWorld,
}));
vi.mock('@afk/shared/world', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));
const sheep = { id: 4, plot: 0, note: 'A hand', day: '2026-12-20', createdAt: 5 };

beforeEach(async () => {
    vi.resetAllMocks();
    vi.stubGlobal('alert', vi.fn());
    vi.stubGlobal('confirm', vi.fn(() => true));
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    URL.createObjectURL = () => 'blob:picture';
    URL.revokeObjectURL = () => undefined;
    // jsdom doesn't have these two
    HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
        this.open = false;
    };
    queryClient.clear();
    getTeam.mockResolvedValue({ partner: 'starik', xp: {} });
    mocks.getWorld.mockResolvedValue({
        fences: [{ plot: 0, name: 'Drawings', open: false }],
        sheep: [sheep],
    });
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <WorldPage />
            </MemoryRouter>
        </QueryClientProvider>
    );
    await screen.findByText('1 picture');
});

it('builds a fence on the empty plot that faces the person', async () => {
    click('Turn left');
    screen.getByRole('heading', { name: 'Empty plot' });
    fireEvent.change(screen.getByLabelText(/Put a fence here/), {
        target: { value: ' Music ' },
    });
    click('Build');
    await waitFor(() =>
        expect(mocks.addFence).toHaveBeenCalledWith(
            'db', 'u1', { plot: 11, name: 'Music' }, expect.any(Date)
        )
    );
});

it('opens the picture of a sheep, and then closer', async () => {
    mocks.getPicture.mockResolvedValue(new Uint8Array([255]));
    click('A hand, 2026-12-20');
    fireEvent.click(await screen.findByRole('button', { name: 'See it closer' }));
    click('Go closer');
    button('Show all of it');
    screen.getByText('20 December 2026');
    expect(mocks.getPicture).toHaveBeenCalledWith('db', 'u1', 4);
});

it('deletes a picture only after asking', async () => {
    mocks.getPicture.mockResolvedValue(new Uint8Array([255]));
    click('A hand, 2026-12-20');
    const [remove] = screen.getAllByRole('button', { name: 'Delete' }).slice(-1);
    vi.mocked(confirm).mockReturnValueOnce(false);
    fireEvent.click(remove);
    expect(mocks.deleteSheep).not.toHaveBeenCalled();
    fireEvent.click(remove);
    await waitFor(() => expect(mocks.deleteSheep).toHaveBeenCalledWith('db', 'u1', [4]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('makes a picture smaller and puts it in the fence', async () => {
    // jsdom can't read a Blob
    shrinkPicture.mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(2) });
    mocks.addSheep.mockResolvedValue(5);
    click('Add picture');
    const file = new File(['big'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Picture'), { target: { files: [file] } });
    await screen.findByAltText('What you chose');
    fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: ' Hands ' } });
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-12-24' } });
    click('Add');
    await waitFor(() => expect(mocks.addSheep).toHaveBeenCalled());
    const [, , added] = mocks.addSheep.mock.calls[0];
    expect({ ...added, picture: added.picture.length }).toEqual({
        plot: 0, note: 'Hands', day: '2026-12-24', picture: 2,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('says when a file is not a picture', async () => {
    shrinkPicture.mockRejectedValue(new Error());
    click('Add picture');
    fireEvent.change(screen.getByLabelText('Picture'), { target: { files: [new File(['a'], 'a.txt')] } });
    await screen.findByText(/could not open that file/);
    expect((button('Add') as HTMLButtonElement).disabled).toBe(true);
});

it('opens a fence to visitors only after saying what they will see', async () => {
    const box = screen.getByLabelText<HTMLInputElement>('Open to visitors');
    expect(box.checked).toBe(false);
    vi.mocked(confirm).mockReturnValueOnce(false);
    fireEvent.click(box);
    expect(mocks.openFence).not.toHaveBeenCalled();

    const opened = { fences: [{ plot: 0, name: 'Drawings', open: true }], sheep: [sheep] };
    mocks.getWorld.mockResolvedValue(opened);
    fireEvent.click(box);
    await waitFor(() => expect(mocks.openFence).toHaveBeenCalledWith('db', 'u1', 0, true));
    await waitFor(() =>
        expect(shareWorld).toHaveBeenLastCalledWith('db', 'u1', opened, expect.any(Function))
    );

    // Closing doesn't need a question
    vi.mocked(confirm).mockClear();
    await waitFor(() => expect(box.checked).toBe(true));
    fireEvent.click(box);
    await waitFor(() => expect(mocks.openFence).toHaveBeenLastCalledWith('db', 'u1', 0, false));
    expect(confirm).not.toHaveBeenCalled();
});

it('says when visitors may see something old, and tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    shareWorld.mockRejectedValueOnce(new Error('offline'));
    await queryClient.setQueryData(['world'], { fences: [], sheep: [] });
    await screen.findByText(/Could not update what visitors see/);
    click('Try again');
    await waitFor(() => expect(screen.queryByText(/Could not update/)).toBeNull());
});

it('has the partner standing on the planet', async () => {
    await waitFor(() =>
        expect(document.querySelector('image[href*="standing/starik"]')).not.toBeNull()
    );
    expect(document.querySelector('image[href*="wizard"]')).toBeNull();
});
