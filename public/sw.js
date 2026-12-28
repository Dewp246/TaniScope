self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
    let data = {
        title: 'Peringatan Cuaca TaniScope',
        body: 'Ada pembaruan kondisi cuaca atau lahan yang perlu Anda periksa.',
        url: '/map',
        tag: 'taniscope-alert',
        icon: '/favicon.png',
        badge: '/favicon.png',
    };

    if (event.data) {
        try {
            const parsed = event.data.json();
            data = {
                ...data,
                ...(parsed && typeof parsed === 'object' ? parsed : {}),
            };
        } catch {
            const fallbackText = event.data.text();
            if (fallbackText) {
                data.body = fallbackText;
            }
        }
    }

    event.waitUntil(
        self.registration.showNotification(data.title, {
            body: data.body,
            icon: data.icon || '/favicon.png',
            badge: data.badge || '/favicon.png',
            tag: data.tag || 'taniscope-alert',
            renotify: true,
            vibrate: [200, 100, 200],
            data: {
                url: data.url || '/map',
            },
        }),
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = (event.notification.data && event.notification.data.url) || '/map';

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            for (const client of windowClients) {
                if ('focus' in client) {
                    if ('navigate' in client && !client.url.endsWith(targetUrl)) {
                        client.navigate(targetUrl).catch(() => undefined);
                    }
                    return client.focus();
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
            return undefined;
        }),
    );
});
