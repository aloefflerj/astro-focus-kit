import { act, fireEvent, render, screen } from '@testing-library/react';
import { FirebaseError } from 'firebase/app';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PageLayoutProvider } from '../contexts/PageLayoutProvider';
import { LoginPage } from './LoginPage';
import { RegisterPage } from './RegisterPage';

const authenticateWithGoogle = vi.hoisted(() => vi.fn());
vi.mock('../config/firebase', () => ({ auth: {}, db: {} }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ authenticateWithGoogle }) }));

beforeEach(() => {
    authenticateWithGoogle.mockReset();
    vi.stubGlobal('alert', vi.fn());
});

describe.each([
    ['login', LoginPage],
    ['register', RegisterPage],
])('Google button on the %s page', (_, Page) => {
    const click = async () => {
        render(
            <PageLayoutProvider>
                <Page />
            </PageLayoutProvider>
        );
        await act(
            async () => void fireEvent.click(screen.getByText('CONTINUE WITH GOOGLE'))
        );
    };

    it('signs in', async () => {
        authenticateWithGoogle.mockResolvedValue(undefined);
        await click();
        expect(authenticateWithGoogle).toHaveBeenCalledTimes(1);
        expect(alert).not.toHaveBeenCalled();
    });

    it('stays quiet and usable when the popup is closed', async () => {
        authenticateWithGoogle.mockRejectedValue(
            new FirebaseError('auth/popup-closed-by-user', 'raw')
        );
        await click();
        expect(alert).not.toHaveBeenCalled();
        expect(document.querySelector('.loading')).toBeNull();
    });

    it('explains other errors', async () => {
        authenticateWithGoogle.mockRejectedValue(
            new FirebaseError('auth/popup-blocked', 'raw')
        );
        await click();
        expect(alert).toHaveBeenCalledWith('Allow pop-ups for this site and try again.');
    });
});
