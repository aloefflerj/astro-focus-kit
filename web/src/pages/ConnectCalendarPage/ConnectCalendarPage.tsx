import { CalendarStatus, MAX_CALENDARS } from '@afk/shared/calendar';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { calendarApi } from '../../services/calendar/calendarApi';
import { hasServer } from '../../services/callServer';
import { CommonLayoutPage } from '../CommonLayoutPage';
import forms from '../../common/css/forms.module.scss';
import style from '../ConnectWizardPage/ConnectWizardPage.module.scss';

const STATE = 'calendar-state';

const messages = {
    connected: 'Your calendar is connected.',
    'missing-scope':
        'Astro needs both boxes on Google’s page: to see your events and your list of calendars. Connect again and tick them.',
    expired: 'That took too long. Connect again.',
    cancelled: 'You did not give access, so nothing changed.',
    failed: 'Could not connect. Try again.',
};

/** What Google sent back, if this tab asked for it. Works only once. */
function takeAnswer(params: URLSearchParams) {
    const expected = sessionStorage.getItem(STATE);
    sessionStorage.removeItem(STATE);
    // Otherwise a link could connect the calendar of someone else
    const isOurs = expected !== null && params.get('state') === expected;
    return { code: isOurs ? params.get('code') : null, isOurs };
}

function Connected({ calendars }: { calendars: CalendarStatus['calendars'] }) {
    const queryClient = useQueryClient();
    const onSettled = () => queryClient.invalidateQueries(['calendar']);
    const showing = useMutation(calendarApi.showCalendars, { onSettled });
    const disconnecting = useMutation(calendarApi.disconnectCalendar, {
        onSettled,
    });
    const shown = calendars.filter(one => one.shown).map(({ id }) => id);
    const busy = showing.isLoading || disconnecting.isLoading;

    return (
        <>
            <p>Shown in Today and Week:</p>
            {calendars.map(({ id, name, shown: isShown }) => (
                <label key={id} className={forms.check}>
                    <input
                        type='checkbox'
                        checked={isShown}
                        disabled={
                            busy || (!isShown && shown.length >= MAX_CALENDARS)
                        }
                        onChange={() =>
                            showing.mutate(
                                isShown
                                    ? shown.filter(one => one !== id)
                                    : [...shown, id]
                            )
                        }
                    />
                    {name}
                </label>
            ))}
            {shown.length >= MAX_CALENDARS && (
                <p>That is the most that Astro can show.</p>
            )}
            <p>
                <button
                    className={`${forms.button} ${forms.plain}`}
                    disabled={busy}
                    onClick={() => disconnecting.mutate()}
                >
                    Disconnect
                </button>
            </p>
        </>
    );
}

function Disconnected({ status }: { status: CalendarStatus }) {
    const connect = () => {
        const state = crypto.randomUUID();
        sessionStorage.setItem(STATE, state);
        const url = new URL(status.connectUrl);
        url.searchParams.set('state', state);
        window.location.assign(url.href);
    };

    return (
        <>
            {status.ended && (
                <p>
                    Google ended the connection. Connect again to see your
                    events.
                </p>
            )}
            <p>
                See your events in Today and Week. Astro can only read them: it
                never changes your calendar, and events don’t block sites.
            </p>
            <p>
                An encrypted key to your calendar is kept on Astro’s server
                until you disconnect.
            </p>
            <button className={forms.button} onClick={connect}>
                Connect Google Calendar
            </button>
        </>
    );
}

/** Also where Google sends the person back to. */
export function ConnectCalendarPage() {
    const [params, setParams] = useSearchParams();
    const queryClient = useQueryClient();
    const [message, setMessage] = useState<keyof typeof messages>();
    const hasAnswer = params.has('code') || params.has('error');
    // Each answer is used once, also when React runs the effect twice
    const taken = useRef('');
    const { data: status, isError } = useQuery(
        ['calendar', 'status'],
        calendarApi.getCalendar,
        { enabled: hasServer() && !hasAnswer, retry: 1 }
    );

    useEffect(() => {
        if (!hasAnswer || taken.current === params.toString()) return;
        taken.current = params.toString();
        const { code, isOurs } = takeAnswer(params);
        const finish = (result: keyof typeof messages) => {
            setMessage(result);
            // The code doesn't stay in the address
            setParams({}, { replace: true });
            void queryClient.invalidateQueries(['calendar']);
        };
        if (code === null) finish(isOurs ? 'cancelled' : 'failed');
        else
            calendarApi
                .connectCalendar(code)
                .then(finish, () => finish('failed'));
    }, [hasAnswer]);

    const off = !hasServer() || status?.available === false;

    return (
        <CommonLayoutPage>
            <section className={`${forms.panel} ${style.text}`}>
                <h2>Google Calendar</h2>
                {message && <p role='status'>{messages[message]}</p>}
                {off && <p>Google Calendar can’t be connected here yet.</p>}
                {isError && (
                    <p>Could not load this. Refresh the page to try again.</p>
                )}
                {!off && !isError && !status && (
                    <p>{hasAnswer ? 'Connecting…' : 'Loading…'}</p>
                )}
                {!off &&
                    status &&
                    (status.connected ? (
                        <Connected calendars={status.calendars} />
                    ) : (
                        <Disconnected status={status} />
                    ))}
                <p>
                    <Link to='/today'>Go to Today</Link>
                </p>
            </section>
        </CommonLayoutPage>
    );
}
