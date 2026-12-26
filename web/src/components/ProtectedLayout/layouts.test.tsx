import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthProvider';
import type { IContext } from '../../contexts/AuthProvider/types';
import { ProtectedLayout } from './ProtectedLayout';
import { WebLayout } from './WebLayout';

vi.mock('../../config/firebase', () => ({ auth: {}, db: {} }));

function open(path: string, state: Partial<IContext>) {
    return render(
        <AuthContext.Provider value={state as IContext}>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route
                        path='/today'
                        element={
                            <ProtectedLayout>
                                <p>today page</p>
                            </ProtectedLayout>
                        }
                    />
                    <Route
                        path='/login'
                        element={
                            <WebLayout>
                                <p>login page</p>
                            </WebLayout>
                        }
                    />
                </Routes>
            </MemoryRouter>
        </AuthContext.Provider>
    );
}

it.each(['/today', '/login'])('%s shows nothing until sign-in is known', path => {
    const { container } = open(path, { ready: false, email: null });
    expect(container.textContent).toBe('');
});

it.each([
    ['/today', 'ana@example.com', 'today page'],
    ['/login', 'ana@example.com', 'today page'],
    ['/today', null, 'login page'],
    ['/login', null, 'login page'],
])('%s as %s shows the %s', (path, email, expected) => {
    open(path, { ready: true, email });
    screen.getByText(expected);
});
