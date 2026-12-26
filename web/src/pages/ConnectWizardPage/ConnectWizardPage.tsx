import { useSearchParams } from 'react-router-dom';
import { auth } from '../../config/firebase';
import { useAuth } from '../../hooks/useAuth';
import { CommonLayoutPage } from '../CommonLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from './ConnectWizardPage.module.scss';

const isPort = (value: string) =>
    /^\d{4,5}$/.test(value) && Number(value) >= 1024 && Number(value) <= 65535;

/**
 * The desktop wizard opens this page and waits on a port of the same computer.
 * The sign-in is only ever sent to that computer, and only after a click.
 */
export function ConnectWizardPage() {
    const { email } = useAuth();
    const [params] = useSearchParams();
    const port = params.get('port') ?? '';
    const state = params.get('state') ?? '';
    const user = auth.currentUser;

    if (!user || !isPort(port) || !state) {
        return (
            <CommonLayoutPage>
                <p className={style.text}>
                    To connect the desktop wizard, right-click him and choose
                    “Connect to Astro”.
                </p>
            </CommonLayoutPage>
        );
    }

    const fields = {
        state,
        refreshToken: user.refreshToken,
        uid: user.uid,
        apiKey: auth.app.options.apiKey,
        projectId: auth.app.options.projectId,
    };

    return (
        <CommonLayoutPage>
            <form
                className={`${forms.panel} ${style.text}`}
                method='post'
                action={`http://127.0.0.1:${port}/connect`}
            >
                <h2>Connect the desktop wizard?</h2>
                <p>
                    He will be able to read and change the Astro data of{' '}
                    <strong>{email}</strong> from this computer.
                </p>
                <p>
                    Only continue if you have just chosen “Connect to Astro” in
                    the wizard.
                </p>
                {Object.entries(fields).map(([name, value]) => (
                    <input key={name} type='hidden' name={name} value={value} />
                ))}
                <button className={forms.button}>Connect the wizard</button>
            </form>
        </CommonLayoutPage>
    );
}
