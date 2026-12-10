const PENDING_SAVES_CACHE = 'chillipick-pending-saves';
const PENDING_SAVES_URL = '/pending-saves.json';

self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames
                    .filter((cache) => cache !== PENDING_SAVES_CACHE)
                    .map((cache) => caches.delete(cache))
            );
        }).then(() => self.clients.claim())
    );
});

async function queuePendingSave(movie) {
    if (!movie || !movie.title) return;
    const cache = await caches.open(PENDING_SAVES_CACHE);
    let existing = [];
    try {
        const res = await cache.match(PENDING_SAVES_URL);
        if (res) existing = await res.json();
    } catch (e) {
        existing = [];
    }
    if (!existing.some((m) => m && m.title === movie.title)) {
        existing.push(movie);
        await cache.put(
            PENDING_SAVES_URL,
            new Response(JSON.stringify(existing), {
                headers: { 'Content-Type': 'application/json' }
            })
        );
    }
}

self.addEventListener('push', (event) => {
    let data = { title: 'ChilliPick', body: 'Hey, got some movies for you! Wanna see?' };
    if (event.data) {
        try {
            data = event.data.json();
        } catch (e) {
            data.body = event.data.text();
        }
    }

    const options = {
        body: data.body || 'Hey, got some movies for you! Wanna see?',
        icon: 'icons/icon-192.png',
        badge: 'icons/badge-96.png',
        vibrate: [200, 100, 200],
        data: {
            movie: data.movie || null,
            url: data.url || '?view=recs'
        }
    };

    if (data.movie && data.movie.title) {
        options.actions = [
            { action: 'save', title: '★ Save' }
        ];
    }

    event.waitUntil(
        self.registration.showNotification(data.title || 'ChilliPick', options)
    );
});

self.addEventListener('notificationclick', (event) => {
    const notifData = event.notification.data || {};
    const movie = notifData.movie || null;
    event.notification.close();

    if (event.action === 'save' && movie && movie.title) {
        event.waitUntil(
            (async () => {
                const clientList = await clients.matchAll({ type: 'window', includeUncontrolled: true });
                if (clientList.length > 0) {
                    clientList.forEach((client) => {
                        client.postMessage({ type: 'SAVE_FROM_NOTIF', movie });
                    });
                } else {
                    await queuePendingSave(movie);
                }
            })()
        );
        return;
    }

    const targetUrl = new URL(notifData.url || '?view=recs', self.registration.scope).href;
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if ('focus' in client) {
                    client.postMessage({ type: 'FOCUS_RECS' });
                    return client.focus();
                }
            }
            if (clients.openWindow) return clients.openWindow(targetUrl);
        })
    );
});
