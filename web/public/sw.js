// Shows the reminders that the server sends (connector/src/reminders.ts), also
// with Astro closed. It keeps nothing: the pages always come from the network.

self.addEventListener('push', event => {
    const { title, body, tag, url } = event.data.json();
    event.waitUntil(
        self.registration.showNotification(title, {
            body,
            tag,
            icon: '/icon-192.png',
            data: { url },
        })
    );
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const url = new URL(event.notification.data.url, self.location.origin).href;
    event.waitUntil(
        (async () => {
            const [open] = await self.clients.matchAll({
                type: 'window',
                includeUncontrolled: true,
            });
            if (!open) return self.clients.openWindow(url);
            await open.focus();
            // Only possible in pages that this file controls
            return open.navigate(url).catch(() => undefined);
        })()
    );
});
