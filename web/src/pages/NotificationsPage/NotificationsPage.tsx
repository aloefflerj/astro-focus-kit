import { NotificationStatus, ReminderSettings } from '@afk/shared/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { hasServer } from '../../services/callServer';
import { notificationsApi } from '../../services/notifications/notificationsApi';
import {
    canNotify,
    getEndpoint,
    needsHomeScreen,
    subscribe,
    unsubscribe,
} from '../../services/notifications/thisDevice';
import { CommonLayoutPage } from '../CommonLayoutPage';
import forms from '../../common/css/forms.module.scss';
import text from '../ConnectWizardPage/ConnectWizardPage.module.scss';
import style from './NotificationsPage.module.scss';

const KEY = ['notifications'];

/** A reminder at a time that can be chosen. Empty is off. */
function TimeSetting({
    label,
    value,
    initial,
    onChange,
}: {
    label: string;
    value: string;
    initial: string;
    onChange: (value: string) => void;
}) {
    return (
        <div className={style.time}>
            <label className={forms.check}>
                <input
                    type='checkbox'
                    checked={value !== ''}
                    onChange={() => onChange(value === '' ? initial : '')}
                />
                {label}
            </label>
            {value !== '' && (
                <span className={forms.field}>
                    <input
                        // Saved when the person is done, and not at each number
                        key={value}
                        type='time'
                        aria-label={`Time of “${label}”`}
                        defaultValue={value}
                        onBlur={({ target }) =>
                            target.value !== value &&
                            target.value !== '' &&
                            onChange(target.value)
                        }
                    />
                </span>
            )}
        </div>
    );
}

function Settings({ settings }: { settings: ReminderSettings }) {
    const queryClient = useQueryClient();
    const changing = useMutation(notificationsApi.change, {
        onMutate: next =>
            queryClient.setQueryData<NotificationStatus>(
                KEY,
                status => status && { ...status, settings: next }
            ),
        onSettled: () => queryClient.invalidateQueries(KEY),
    });
    const change = (more: Partial<ReminderSettings>) =>
        changing.mutate({
            ...settings,
            ...more,
            // Reminders follow the person when they travel
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
    const check = (
        name: 'routines' | 'events' | 'hideDetails',
        label: string
    ) => (
        <label className={forms.check}>
            <input
                type='checkbox'
                checked={settings[name]}
                onChange={() => change({ [name]: !settings[name] })}
            />
            {label}
        </label>
    );

    return (
        <fieldset className={style.settings}>
            <legend>On all your devices, remind me of:</legend>
            <TimeSetting
                label='My day'
                value={settings.morning}
                initial='08:00'
                onChange={morning => change({ morning })}
            />
            {check('routines', 'Routines, at their time')}
            <TimeSetting
                label='Tasks still open'
                value={settings.evening}
                initial='20:00'
                onChange={evening => change({ evening })}
            />
            <TimeSetting
                label='Fill in my day'
                value={settings.review}
                initial='23:00'
                onChange={review => change({ review })}
            />
            {check('events', 'Events, 10 minutes before')}
            {settings.events && (
                <p>
                    You need <Link to='/connect-calendar'>Google Calendar</Link>{' '}
                    connected. One created less than half an hour before may be
                    missed.
                </p>
            )}
            {check('hideDetails', 'Hide details, such as names')}
        </fieldset>
    );
}

export function NotificationsPage() {
    const queryClient = useQueryClient();
    const [message, setMessage] = useState('');
    const { data: status, isError } = useQuery(
        KEY,
        notificationsApi.getStatus,
        { enabled: hasServer(), retry: 1 }
    );
    const { data: endpoint = null, isLoading } = useQuery(
        [...KEY, 'endpoint'],
        getEndpoint
    );
    const onSettled = () => queryClient.invalidateQueries(KEY);

    const turningOn = useMutation(
        async (publicKey: string) => {
            const device = await subscribe(publicKey);
            if (!device) return 'refused';
            return (await notificationsApi.turnOn(device)) ? 'on' : 'failed';
        },
        {
            onMutate: () => setMessage(''),
            onSuccess: result =>
                setMessage(
                    {
                        on: 'Reminders are on for this device.',
                        refused:
                            'This device doesn’t allow it. Allow notifications for Astro in its settings, and try again.',
                        failed: 'This browser can’t get reminders from Astro.',
                    }[result]
                ),
            onSettled,
        }
    );
    const turningOff = useMutation(
        async (current: string) => {
            await notificationsApi.turnOff(current);
            await unsubscribe();
        },
        { onMutate: () => setMessage(''), onSettled }
    );
    const testing = useMutation(notificationsApi.test, {
        onSuccess: () => setMessage('Sent. It should arrive in a moment.'),
    });

    const off = !hasServer() || status?.available === false;
    const isOn = !!endpoint && !!status?.devices.includes(endpoint);
    const busy = turningOn.isLoading || turningOff.isLoading;

    const renderDevice = ({ publicKey }: NotificationStatus) => {
        if (needsHomeScreen())
            return (
                <p>
                    On an iPhone, first add Astro to the Home Screen: in Safari,
                    tap Share, then “Add to Home Screen”. Open Astro from there
                    and come back to this page.
                </p>
            );
        if (!canNotify()) return <p>This browser can’t get reminders.</p>;
        if (!isOn)
            return (
                <>
                    <p>
                        Reminders reach this device even with Astro closed. For
                        that, an encrypted copy of your sign-in is kept on
                        Astro’s server until you turn them off.
                    </p>
                    <button
                        className={forms.button}
                        disabled={busy}
                        onClick={() => turningOn.mutate(publicKey)}
                    >
                        Turn on for this device
                    </button>
                </>
            );
        return (
            <div className={forms.row}>
                <button
                    className={forms.button}
                    disabled={testing.isLoading}
                    onClick={() => testing.mutate()}
                >
                    Send a test
                </button>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    disabled={busy}
                    onClick={() => turningOff.mutate(endpoint)}
                >
                    Turn off for this device
                </button>
            </div>
        );
    };

    return (
        <CommonLayoutPage>
            <section className={`${forms.panel} ${text.text}`}>
                <h2>Notifications</h2>
                {message && <p role='status'>{message}</p>}
                {off && <p>Reminders can’t be sent from here yet.</p>}
                {isError && (
                    <p>Could not load this. Refresh the page to try again.</p>
                )}
                {!off && !isError && (!status || isLoading) && <p>Loading…</p>}
                {!off && status && !isLoading && (
                    <>
                        {status.settings && (
                            <Settings settings={status.settings} />
                        )}
                        {renderDevice(status)}
                    </>
                )}
                <p>
                    <Link to='/today'>Go to Today</Link>
                </p>
            </section>
        </CommonLayoutPage>
    );
}
