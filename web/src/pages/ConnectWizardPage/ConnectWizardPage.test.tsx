import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { ConnectWizardPage } from './ConnectWizardPage';

vi.mock('../../config/firebase', () => ({
    auth: {
        currentUser: { uid: 'u1', refreshToken: 'token' },
        app: { options: { apiKey: 'key', projectId: 'astro' } },
    },
}));
vi.mock('../../hooks/useAuth', () => ({
    useAuth: () => ({ email: 'ana@example.com' }),
}));
vi.mock('../../hooks/usePageLayout', () => ({
    usePageLayout: () => ({ setLayout: () => undefined }),
}));

const open = (search: string) =>
    render(
        <MemoryRouter initialEntries={[`/connect${search}`]}>
            <ConnectWizardPage />
        </MemoryRouter>
    );

it('sends the sign-in only to this computer, after a click', () => {
    open('?port=50123&state=abc');
    screen.getByText('ana@example.com');
    const form = screen.getByRole<HTMLButtonElement>('button', {
        name: 'Connect the wizard',
    }).form!;
    expect(form.action).toBe('http://127.0.0.1:50123/connect');
    expect(form.method).toBe('post');
    expect(Object.fromEntries(new FormData(form))).toEqual({
        state: 'abc',
        refreshToken: 'token',
        uid: 'u1',
        apiKey: 'key',
        projectId: 'astro',
    });
});

it.each([
    '',
    '?port=50123',
    '?state=abc',
    '?port=80&state=abc',
    '?port=70000&state=abc',
    '?port=1234@evil.example&state=abc',
])('offers nothing to send with "%s"', search => {
    open(search);
    expect(screen.queryByRole('button')).toBeNull();
    screen.getByText(/right-click him/);
});
