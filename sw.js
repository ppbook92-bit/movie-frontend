const CACHE_NAME = 'watchworthy-cache-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/style.css',
  '/manifest.json'
];

// --- INSTALL & CACHE APP FILES ---
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            return cache.addAll(urlsToCache);
        })
    );
});

// --- SERVE CACHED FILES OFFLINE ---
self.addEventListener('fetch', event => {
    event.respondWith(
        caches.match(event.request).then(response => {
            return response || fetch(event.request);
        })
    );
});

// --- LISTEN FOR PUSH NOTIFICATIONS ---
self.addEventListener('push', function(event) {
    let pushData = { title: 'WatchWorthy', body: 'Your next movie drop is ready!' };
    
    if (event.data) {
        try {
            pushData = event.data.json();
        } catch (e) {
            pushData.body = event.data.text();
        }
    }

    const options = {
        body: pushData.body,
        icon: '/icon-192x192.png',
        badge: '/icon-192x192.png',
        vibrate: [200, 100, 200],
        data: {
            dateOfArrival: Date.now(),
            primaryKey: '2'
        },
        actions: [
            {action: 'explore', title: 'Open Vault'}
        ]
    };

    event.waitUntil(
        self.registration.showNotification(pushData.title, options)
    );
});

// --- OPEN APP WHEN NOTIFICATION IS CLICKED ---
self.addEventListener('notificationclick', function(event) {
    event.notification.close();
    event.waitUntil(
        clients.matchAll({ type: 'window' }).then(function(clientList) {
            for (let i = 0; i < clientList.length; i++) {
                let client = clientList[i];
                if (client.url.includes('/') && 'focus' in client) {
                    return client.focus();
                }
            }
            if (clients.openWindow) {
                return clients.openWindow('/');
            }
        })
    );
});
