import { Project, RemoteStatus } from '@afk/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useRemoteApi } from '../../services/remote/useRemoteApi';
import forms from '../../common/css/forms.module.scss';
import style from './Projects.module.scss';

const ASK_AGAIN = 4_000;
/** The wizard looks every 15 seconds, and WSL can take a while to start. */
const GIVE_UP = 60_000;

const answer = (status: RemoteStatus, computer: string) => {
    if (status === 'opened') return `Opened on ${computer}.`;
    if (status === 'noApps')
        return `Choose this project's apps in the wizard on ${computer} first.`;
    if (status === 'failed')
        return `Something did not open on ${computer}. The wizard there says what.`;
    return null;
};

/** Asks the wizard on the chosen computer to open the project there. */
export function OpenOnComputer({ project }: { project: Project }) {
    const { id, name } = project;
    const queryClient = useQueryClient();
    const { getRemote, askToOpen } = useRemoteApi();
    const [waiting, setWaiting] = useState(false);
    const [message, setMessage] = useState('');

    const { data: remote } = useQuery(['remote'], getRemote, {
        refetchInterval: waiting && ASK_AGAIN,
    });
    const asking = useMutation(() => askToOpen(id), {
        onMutate: async () => {
            setMessage('');
            // A read that started before this would bring the last answer
            await queryClient.cancelQueries(['remote']);
        },
        onSuccess: () => {
            // Until the next read, the last answer would look like the new one
            queryClient.setQueryData(['remote'], {
                ...remote,
                projectId: id,
                status: 'asked',
            });
            setWaiting(true);
        },
        // Not onError, which would replace the usual "Could not save"
        onSettled: (_, error) =>
            error && queryClient.invalidateQueries(['remote']),
    });

    useEffect(() => {
        if (!waiting || !remote) return;
        if (remote.projectId !== id) {
            setWaiting(false); // another project was asked for since then
            return;
        }
        const text = answer(remote.status, remote.name);
        if (!text) return;
        setWaiting(false);
        setMessage(text);
    }, [waiting, remote, id]);

    const computer = remote?.name;
    useEffect(() => {
        if (!waiting) return;
        const timer = setTimeout(() => {
            setWaiting(false);
            setMessage(
                `${computer} did not answer. Is it on, with the wizard running?`
            );
        }, GIVE_UP);
        return () => clearTimeout(timer);
    }, [waiting, computer]);

    if (!remote) return null;

    const busy = waiting || asking.isLoading;
    return (
        <div className={style.open}>
            <button
                className={`${forms.button} ${forms.plain}`}
                aria-label={`Open ${name} on ${computer}`}
                disabled={busy}
                onClick={() => asking.mutate()}
            >
                {busy ? `Asking ${computer}...` : `Open on ${computer}`}
            </button>
            <p className={style.answer} role='status'>
                {message}
            </p>
        </div>
    );
}
