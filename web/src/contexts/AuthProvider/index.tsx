import { ensureProfile } from '@afk/shared';
import {
    createUserWithEmailAndPassword,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
} from 'firebase/auth';
import { createContext, useEffect, useMemo, useRef, useState } from 'react';
import { queryClient } from '../../common/utils/queryClient';
import { auth, db } from '../../config/firebase';
import { IAuthProvider, IAuthState, IContext } from './types';

export const AuthContext = createContext<IContext>({} as IContext);

export const AuthProvider = ({ children }: IAuthProvider) => {
    const [state, setState] = useState<IAuthState>({
        ready: false,
        uid: null,
        email: null,
    });
    // Firebase signs a new user in before register() gets control back
    const newUserName = useRef('');

    useEffect(
        () =>
            onAuthStateChanged(auth, async user => {
                if (!user) {
                    queryClient.clear();
                    setState({ ready: true, uid: null, email: null });
                    return;
                }

                try {
                    await ensureProfile(db, user.uid, newUserName.current);
                } catch (error) {
                    console.error('Could not check the user profile', error);
                }
                if (auth.currentUser?.uid !== user.uid) return;
                setState({ ready: true, uid: user.uid, email: user.email });
            }),
        []
    );

    const value = useMemo(
        () => ({
            ...state,
            authenticate: async (email: string, password: string) => {
                await signInWithEmailAndPassword(auth, email, password);
            },
            register: async (name: string, email: string, password: string) => {
                newUserName.current = name;
                try {
                    await createUserWithEmailAndPassword(auth, email, password);
                } finally {
                    newUserName.current = '';
                }
            },
            logout: () => signOut(auth),
        }),
        [state]
    );

    return (
        <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    );
};
