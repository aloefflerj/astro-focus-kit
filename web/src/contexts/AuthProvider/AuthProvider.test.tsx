import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '../../common/utils/queryClient';
import { useAuth } from '../../hooks/useAuth';
import { AuthProvider } from '.';
import type { IContext } from './types';

type FakeUser = { uid: string; email: string; displayName?: string } | null;

const firebase = vi.hoisted(() => ({
    auth: { currentUser: null as { uid: string; email: string } | null },
    listener: (() => undefined) as (user: unknown) => unknown,
    createUser: vi.fn(),
    signIn: vi.fn(),
    signInWithPopup: vi.fn(),
    signOut: vi.fn(),
    ensureProfile: vi.fn(),
}));

vi.mock('../../config/firebase', () => ({ auth: firebase.auth, db: 'db' }));
vi.mock('@afk/shared', () => ({ ensureProfile: firebase.ensureProfile }));
vi.mock('firebase/auth', () => ({
    onAuthStateChanged: (_auth: unknown, listener: (user: unknown) => unknown) => {
        firebase.listener = listener;
        return () => undefined;
    },
    createUserWithEmailAndPassword: firebase.createUser,
    signInWithEmailAndPassword: firebase.signIn,
    signOut: firebase.signOut,
    signInWithPopup: firebase.signInWithPopup,
    GoogleAuthProvider: class {
        providerId = 'google.com';
    },
}));

const ana = { uid: 'u1', email: 'ana@example.com' };

let context: IContext;
function Probe() {
    context = useAuth();
    return <p>{context.ready ? `ready ${context.email}` : 'waiting'}</p>;
}

async function emit(user: FakeUser) {
    firebase.auth.currentUser = user;
    await act(async () => {
        await firebase.listener(user);
    });
}

beforeEach(() => {
    vi.resetAllMocks();
    firebase.auth.currentUser = null;
    firebase.ensureProfile.mockResolvedValue({});
    render(
        <AuthProvider>
            <Probe />
        </AuthProvider>
    );
});

describe('AuthProvider', () => {
    it('is not ready before Firebase reports who is signed in', async () => {
        screen.getByText('waiting');
        await emit(null);
        screen.getByText('ready null');
    });

    it('makes sure the profile exists before becoming ready', async () => {
        let finish = () => {};
        firebase.ensureProfile.mockReturnValue(
            new Promise<void>(resolve => (finish = resolve))
        );
        firebase.auth.currentUser = ana;
        act(() => void firebase.listener(ana));
        screen.getByText('waiting');
        expect(firebase.ensureProfile).toHaveBeenCalledWith('db', 'u1', '');

        await act(async () => finish());
        screen.getByText('ready ana@example.com');
        expect(context.uid).toBe('u1');
    });

    it('still becomes ready when the profile cannot be checked', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        firebase.ensureProfile.mockRejectedValue(new Error('offline'));
        await emit(ana);
        screen.getByText('ready ana@example.com');
        expect(log).toHaveBeenCalled();
    });

    it('ignores a slow profile check from a user who has signed out', async () => {
        let finish = () => {};
        firebase.ensureProfile.mockReturnValue(
            new Promise<void>(resolve => (finish = resolve))
        );
        firebase.auth.currentUser = ana;
        act(() => void firebase.listener(ana));
        await emit(null);
        await act(async () => finish());
        screen.getByText('ready null');
    });

    it('gives a new account its name', async () => {
        firebase.createUser.mockImplementation(async () => {
            firebase.auth.currentUser = ana;
            void firebase.listener(ana);
        });
        await act(() => context.register('Ana', ana.email, 'secret'));
        expect(firebase.createUser).toHaveBeenCalledWith(
            firebase.auth,
            ana.email,
            'secret'
        );
        expect(firebase.ensureProfile).toHaveBeenCalledWith('db', 'u1', 'Ana');
    });

    it('signs in with Google', async () => {
        await act(() => context.authenticateWithGoogle());
        expect(firebase.signInWithPopup).toHaveBeenCalledWith(
            firebase.auth,
            expect.objectContaining({ providerId: 'google.com' })
        );
    });

    it('uses the Google name for a new profile, within the allowed length', async () => {
        await emit({ ...ana, displayName: 'A'.repeat(150) });
        expect(firebase.ensureProfile).toHaveBeenCalledWith('db', 'u1', 'A'.repeat(100));
    });

    it('forgets cached data on sign-out', async () => {
        await emit(ana);
        queryClient.setQueryData(['tasks'], ['private']);
        firebase.signOut.mockImplementation(() => emit(null));
        await act(() => context.logout());
        expect(queryClient.getQueryData(['tasks'])).toBeUndefined();
        screen.getByText('ready null');
    });
});
