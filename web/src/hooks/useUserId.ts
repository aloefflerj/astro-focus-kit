import { useAuth } from './useAuth';

/** For pages behind ProtectedLayout, where someone is always signed in. */
export function useUserId(): string {
    const { uid } = useAuth();
    if (!uid) throw new Error('This page needs a signed-in user');
    return uid;
}
