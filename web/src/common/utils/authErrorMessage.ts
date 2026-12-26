import { FirebaseError } from 'firebase/app';

const messages: Record<string, string | null> = {
    'auth/invalid-credential': 'Invalid email or password',
    'auth/wrong-password': 'Invalid email or password',
    'auth/user-not-found': 'Invalid email or password',
    'auth/invalid-email': 'Invalid email or password',
    'auth/missing-password': 'Invalid email or password',
    'auth/email-already-in-use': 'This email is already registered',
    'auth/network-request-failed': 'Could not connect. Try again.',
    'auth/too-many-requests': 'Too many attempts. Try again later.',
    'auth/popup-blocked': 'Allow pop-ups for this site and try again.',
    'auth/account-exists-with-different-credential':
        'This email already has a password login. Use that instead.',
    'auth/popup-closed-by-user': null,
    'auth/cancelled-popup-request': null,
};

/** What to tell the user, or null if they cancelled and know already. */
export function authErrorMessage(error: unknown): string | null {
    const code = error instanceof FirebaseError ? error.code : '';
    if (code in messages) return messages[code];
    return 'Something went wrong. Try again.';
}
