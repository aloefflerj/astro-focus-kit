import {
    Device,
    NotificationStatus,
    ReminderSettings,
} from '@afk/shared/notifications';
import { auth } from '../../config/firebase';
import { callServer, hasServer } from '../callServer';

export const notificationsApi = {
    getStatus: () => callServer<NotificationStatus>('GET', 'notifications'),
    turnOn: (device: Device) =>
        callServer<boolean>('POST', 'notifications', {
            device,
            refreshToken: auth.currentUser?.refreshToken,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
    turnOff: (endpoint: string) =>
        callServer<null>('DELETE', 'notifications', { endpoint }),
    change: (settings: ReminderSettings) =>
        callServer<null>('PUT', 'notifications', settings),
    test: () => callServer<null>('POST', 'notifications/test'),
};

/** The server learns when to remind. Without this it only does the next morning. */
export function routinesChanged(): void {
    if (!hasServer()) return;
    callServer('POST', 'notifications/refresh').catch(error =>
        console.warn('Could not tell the server about the routines', error)
    );
}
