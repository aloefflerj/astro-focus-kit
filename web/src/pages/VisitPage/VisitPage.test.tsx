import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { VisitPage } from './VisitPage';

const mocks = vi.hoisted(() => ({
    visitPlanet: vi.fn(),
    getSharedPicture: vi.fn(),
    reportPicture: vi.fn(),
}));
const getTeam = vi.hoisted(() => vi.fn());

vi.mock('../../config/firebase', () => ({ auth: {}, db: 'db' }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: 'u1' }) }));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));
vi.mock('../../elements/Sidebar/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('@afk/shared/team', async importOriginal => ({
    ...(await importOriginal<object>()),
    getTeam,
}));
vi.mock('@afk/shared/visits', async importOriginal => ({
    ...(await importOriginal<object>()),
    ...mocks,
}));

const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
const sheep = { id: 4, plot: 3, note: '', day: '', createdAt: 5 };
const planet = (id: string, name: string) => ({
    id,
    world: { fences: [{ plot: 3, name, open: true }], sheep: [sheep] },
});

const show = () =>
    render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <VisitPage />
            </MemoryRouter>
        </QueryClientProvider>
    );

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('confirm', vi.fn(() => true));
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    URL.createObjectURL = () => 'blob:picture';
    URL.revokeObjectURL = () => undefined;
    HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
        this.open = false;
    };
    queryClient.clear();
    getTeam.mockResolvedValue({ partner: 'starik', xp: {} });
});

it('lands in front of an open fence, and goes to another planet', async () => {
    mocks.visitPlanet.mockResolvedValueOnce(planet('p1', 'Drawings'));
    mocks.visitPlanet.mockResolvedValueOnce(planet('p2', 'Songs'));
    show();
    await screen.findByRole('heading', { name: 'Drawings' });
    expect(screen.queryByRole('button', { name: 'Empty plot' })).toBeNull();
    click('Another planet');
    await screen.findByRole('heading', { name: 'Songs' });
    expect(mocks.visitPlanet.mock.calls.map(call => call[2])).toEqual([null, 'p1']);
});

it('shows a picture and reports it only after asking', async () => {
    mocks.visitPlanet.mockResolvedValue(planet('p1', 'Drawings'));
    mocks.getSharedPicture.mockResolvedValue({
        image: new Uint8Array([255]),
        note: 'A hand',
        day: '2026-12-20',
    });
    show();
    await screen.findByRole('heading', { name: 'Drawings' });
    click('Picture');
    await screen.findByText('20 December 2026');
    vi.mocked(confirm).mockReturnValueOnce(false);
    click('Report');
    expect(mocks.reportPicture).not.toHaveBeenCalled();
    click('Report');
    await screen.findByText(/Nobody who visits can see this picture now/);
    expect(mocks.reportPicture).toHaveBeenCalledWith('db', 'u1', 'p1', sheep, expect.any(Date));
    expect(screen.queryByText('A hand')).toBeNull();
});

it('says when a picture was reported or taken back', async () => {
    mocks.visitPlanet.mockResolvedValue(planet('p1', 'Drawings'));
    mocks.getSharedPicture.mockResolvedValue(null);
    show();
    await screen.findByRole('heading', { name: 'Drawings' });
    click('Picture');
    await screen.findByText(/not here any more/);
    expect(screen.queryByRole('button', { name: 'Report' })).toBeNull();
});

it('says when there is nobody to visit', async () => {
    mocks.visitPlanet.mockResolvedValue(null);
    show();
    await waitFor(() => screen.getByText(/Nobody else has opened a fence yet/));
});

it('takes the partner along', async () => {
    mocks.visitPlanet.mockResolvedValue(planet('p1', 'Drawings'));
    show();
    await screen.findByRole('heading', { name: 'Drawings' });
    await waitFor(() =>
        expect(document.querySelector('image[href*="standing/starik"]')).not.toBeNull()
    );
});
