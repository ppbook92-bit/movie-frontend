self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(cacheNames.map((cache) => caches.delete(cache)));
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('push', (event) => {
    let data = { title: 'WatchWorthy', body: 'Hey, got some movies for you! Wanna see?' };
    if (event.data) {
        try {
            data = event.data.json();
        } catch (e) {
            data.body = event.data.text();
        }
    }
    event.waitUntil(
        self.registration.showNotification(data.title || 'WatchWorthy', {
            body: data.body || 'Hey, got some movies for you! Wanna see?',
            icon: 'https://cdn-icons-png.flaticon.com/512/771/771221.png',
            badge: 'https://cdn-icons-png.flaticon.com/512/771/771221.png',
            vibrate: [200, 100, 200]
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if ('focus' in client) return client.focus();
            }
            if (clients.openWindow) return clients.openWindow('/');
        })
    );
});
