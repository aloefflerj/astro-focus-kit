export interface IAuthState {
    /** False until Firebase has reported whether someone is signed in. */
    ready: boolean;
    uid: string | null;
    email: string | null;
}

export interface IContext extends IAuthState {
    authenticate: (email: string, password: string) => Promise<void>;
    authenticateWithGoogle: () => Promise<void>;
    register: (name: string, email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
}

export interface IAuthProvider {
    children: JSX.Element;
}
