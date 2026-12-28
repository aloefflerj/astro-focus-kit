import { auth } from '../config/firebase';

/** False when this deployment has no server (connector/). */
export const hasServer = () => !!import.meta.env.VITE_CONNECTOR_URL;

/** Asks Astro's server for something, as whoever is signed in. */
export async function callServer<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: unknown
): Promise<T> {
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch(
        `${import.meta.env.VITE_CONNECTOR_URL}/api/${path}`,
        {
            method,
            headers: {
                Authorization: `Bearer ${token}`,
                ...(body !== undefined && { 'Content-Type': 'application/json' }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        }
    );
    if (!response.ok) throw new Error(`The server answered ${response.status}`);
    return response.json();
}
