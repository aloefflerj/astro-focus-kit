import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { ConnectClaudePage } from './ConnectClaudePage';

vi.mock('../../config/firebase', () => ({
    auth: { currentUser: { refreshToken: 'token' } },
}));
vi.mock('../../hooks/useAuth', () => ({
    useAuth: () => ({ email: 'ana@example.com' }),
}));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));

const open = (search = '') =>
    render(
        <MemoryRouter initialEntries={[`/connect-claude${search}`]}>
            <ConnectClaudePage />
        </MemoryRouter>
    );
const formOf = (button: string) =>
    screen.getByRole<HTMLButtonElement>('button', { name: button }).form!;

beforeEach(() => vi.stubEnv('VITE_CONNECTOR_URL', 'https://claude.example'));

it('sends the sign-in only to the connector, after a click', () => {
    open(`?request=${encodeURIComponent('?client_id=c&state=s')}`);
    screen.getByText('ana@example.com');
    const form = formOf('Allow Claude');
    expect(form.action).toBe('https://claude.example/approve');
    expect(form.method).toBe('post');
    expect(Object.fromEntries(new FormData(form))).toEqual({
        request: '?client_id=c&state=s',
        refreshToken: 'token',
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
});

it('shows the address and disconnects when nothing was asked', () => {
    open('?disconnected=1');
    screen.getByText('https://claude.example/mcp');
    screen.getByText('Claude is disconnected.');
    const form = formOf('Disconnect Claude');
    expect(form.action).toBe('https://claude.example/disconnect');
    expect(Object.fromEntries(new FormData(form))).toEqual({
        refreshToken: 'token',
    });
});

it('sends nothing when there is no connector', () => {
    vi.stubEnv('VITE_CONNECTOR_URL', '');
    open('?request=x');
    expect(screen.queryByRole('button')).toBeNull();
});
