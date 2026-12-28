import { useSearchParams } from 'react-router-dom';
import { auth } from '../../config/firebase';
import { useAuth } from '../../hooks/useAuth';
import { CommonLayoutPage } from '../CommonLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../ConnectWizardPage/ConnectWizardPage.module.scss';

/**
 * The connector (see connector/) sends the user here when they connect Claude.
 * The sign-in is only ever sent to the connector, and only after a click.
 */
export function ConnectClaudePage() {
    const { email } = useAuth();
    const [params] = useSearchParams();
    const connector = import.meta.env.VITE_CONNECTOR_URL;
    const request = params.get('request');
    const refreshToken = auth.currentUser?.refreshToken;

    if (!connector || !refreshToken) {
        return (
            <CommonLayoutPage>
                <p className={style.text}>Claude can't be connected here yet.</p>
            </CommonLayoutPage>
        );
    }

    if (!request) {
        return (
            <CommonLayoutPage>
                <form
                    className={`${forms.panel} ${style.text}`}
                    method='post'
                    action={`${connector}/disconnect`}
                >
                    <h2>Claude</h2>
                    {params.has('disconnected') && (
                        <p role='status'>Claude is disconnected.</p>
                    )}
                    <p>
                        Ask Claude to add things to Astro. In Claude's settings,
                        add a custom connector with this address:
                    </p>
                    <p>
                        <strong>{connector}/mcp</strong>
                    </p>
                    <p>
                        Disconnecting takes away Claude's access to the Astro
                        data of <strong>{email}</strong>.
                    </p>
                    <input type='hidden' name='refreshToken' value={refreshToken} />
                    <button className={`${forms.button} ${forms.plain}`}>
                        Disconnect Claude
                    </button>
                </form>
            </CommonLayoutPage>
        );
    }

    const fields = {
        request,
        refreshToken,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };

    return (
        <CommonLayoutPage>
            <form
                className={`${forms.panel} ${style.text}`}
                method='post'
                action={`${connector}/approve`}
            >
                <h2>Let Claude use Astro?</h2>
                <p>
                    Claude will be able to see your tasks, lists, notes,
                    routines, tracks, goals, projects and study as{' '}
                    <strong>{email}</strong>, add new ones and check them off.
                </p>
                <p>
                    It can't delete anything or change your blocked sites. An
                    encrypted copy of your sign-in is kept so that it works
                    while Astro is closed.
                </p>
                <p>Only continue if you have just asked Claude to connect.</p>
                {Object.entries(fields).map(([name, value]) => (
                    <input key={name} type='hidden' name={name} value={value} />
                ))}
                <button className={forms.button}>Allow Claude</button>
            </form>
        </CommonLayoutPage>
    );
}
