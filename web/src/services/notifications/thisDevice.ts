import { Device } from '@afk/shared/notifications';

export const canNotify = () =>
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

/** iPhones only allow it once Astro is on the Home Screen. */
export const needsHomeScreen = () =>
    !canNotify() && /iPhone|iPad|iPod/.test(navigator.userAgent);

const current = async () =>
    (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

export const getEndpoint = async (): Promise<string | null> =>
    canNotify() ? (await current())?.endpoint ?? null : null;

/** Asks the person, so it has to start with a click. Null when they refuse. */
export async function subscribe(publicKey: string): Promise<Device | null> {
    if ((await Notification.requestPermission()) !== 'granted') return null;
    await navigator.serviceWorker.register('/sw.js');
    const { pushManager } = await navigator.serviceWorker.ready;
    const options = {
        userVisibleOnly: true,
        applicationServerKey: publicKey,
    };
    // One for another key can't be used, and gets in the way
    const subscription = await pushManager.subscribe(options).catch(async () => {
        await (await pushManager.getSubscription())?.unsubscribe();
        return pushManager.subscribe(options);
    });
    const { endpoint, keys } = subscription.toJSON();
    return {
        endpoint: endpoint!,
        keys: { p256dh: keys!.p256dh, auth: keys!.auth },
    };
}

/** From then on the server can't reach this device, and forgets it. */
export async function unsubscribe(): Promise<void> {
    if (canNotify()) await (await current())?.unsubscribe();
}
