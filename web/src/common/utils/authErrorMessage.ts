import { FirebaseError } from 'firebase/app';

const messages: Record<string, string> = {
    'auth/invalid-credential': 'Invalid email or password',
    'auth/wrong-password': 'Invalid email or password',
    'auth/user-not-found': 'Invalid email or password',
    'auth/invalid-email': 'Invalid email or password',
    'auth/missing-password': 'Invalid email or password',
    'auth/email-already-in-use': 'This email is already registered',
    'auth/network-request-failed': 'Could not connect. Try again.',
    'auth/too-many-requests': 'Too many attempts. Try again later.',
};

export function authErrorMessage(error: unknown): string {
    const code = error instanceof FirebaseError ? error.code : '';
    return messages[code] ?? 'Something went wrong. Try again.';
}
