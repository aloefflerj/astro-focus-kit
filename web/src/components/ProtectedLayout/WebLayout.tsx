import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export const WebLayout = ({ children }: { children: JSX.Element }) => {
    const auth = useAuth();
    const { state } = useLocation();

    if (!auth.ready) return null;

    if (auth.email) {
        return <Navigate to={state?.comeBack ?? '/today'} />;
    }

    return children;
};
