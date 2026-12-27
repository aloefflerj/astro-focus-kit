import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { it, vi } from 'vitest';
import { AuthContext } from '../../contexts/AuthProvider';
import type { IContext } from '../../contexts/AuthProvider/types';
import { ProtectedLayout } from './ProtectedLayout';
import { WebLayout } from './WebLayout';

vi.mock('../../config/firebase', () => ({ auth: {}, db: {} }));

const Address = () => {
    const { pathname, search } = useLocation();
    return <p>{pathname + search}</p>;
};

it('opens the page that asked to sign in, with its address, after signing in', () => {
    const page = (email: string | null) => (
        <AuthContext.Provider value={{ ready: true, email } as IContext}>
            <MemoryRouter initialEntries={['/connect?port=5000&state=abc']}>
                <Routes>
                    <Route
                        path='/connect'
                        element={
                            <ProtectedLayout comeBack>
                                <Address />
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
    const { rerender } = render(page(null));
    screen.getByText('login page');
    rerender(page('ana@example.com'));
    screen.getByText('/connect?port=5000&state=abc');
});
