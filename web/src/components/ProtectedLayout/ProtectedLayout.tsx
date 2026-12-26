import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

interface Props {
    children: JSX.Element;
    /** After signing in, open this page again instead of Today. */
    comeBack?: boolean;
}

export const ProtectedLayout = ({ children, comeBack = false }: Props) => {
    const auth = useAuth();
    const { pathname, search } = useLocation();

    if (!auth.ready) return null;

    if (!auth.email) {
        return (
            <Navigate
                to='/login'
                state={comeBack ? { comeBack: pathname + search } : null}
            />
        );
    }

    return children;
};
