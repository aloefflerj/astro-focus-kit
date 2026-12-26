import { authErrorMessage } from '../../common/utils/authErrorMessage';
import { useAuth } from '../../hooks/useAuth';
import { Option } from '../Sidebar/Option';

export function GoogleButton({
    className,
    setLoading,
}: {
    className: string;
    setLoading: (loading: boolean) => void;
}) {
    const auth = useAuth();

    const handleClick = async () => {
        setLoading(true);
        try {
            // WebLayout leaves the page once the user is signed in
            await auth.authenticateWithGoogle();
        } catch (error) {
            const message = authErrorMessage(error);
            if (message) alert(message);
            setLoading(false);
        }
    };

    return (
        <button onClick={handleClick} className={className}>
            <Option type='small' title='CONTINUE WITH GOOGLE' />
        </button>
    );
}
