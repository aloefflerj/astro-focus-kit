import { FirebaseError } from 'firebase/app';
import { expect, it } from 'vitest';
import { authErrorMessage } from './authErrorMessage';

it.each([
    ['auth/invalid-credential', 'Invalid email or password'],
    ['auth/wrong-password', 'Invalid email or password'],
    ['auth/user-not-found', 'Invalid email or password'],
    ['auth/invalid-email', 'Invalid email or password'],
    ['auth/missing-password', 'Invalid email or password'],
    ['auth/email-already-in-use', 'This email is already registered'],
    ['auth/network-request-failed', 'Could not connect. Try again.'],
    ['auth/too-many-requests', 'Too many attempts. Try again later.'],
    ['auth/popup-blocked', 'Allow pop-ups for this site and try again.'],
    [
        'auth/account-exists-with-different-credential',
        'This email already has a password login. Use that instead.',
    ],
    ['auth/internal-error', 'Something went wrong. Try again.'],
])('%s', (code, message) => {
    expect(authErrorMessage(new FirebaseError(code, 'raw'))).toBe(message);
});

it.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request'])(
    'says nothing when the user changed their mind (%s)',
    code => {
        expect(authErrorMessage(new FirebaseError(code, 'raw'))).toBeNull();
    }
);
